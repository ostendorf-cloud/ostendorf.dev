# SPDX-License-Identifier: Apache-2.0
"""Builds the images and runs each as hardened as a user can.

The check fails when an image has a shell, runs as root, lacks a label, does not start
with a read-only file system, all capabilities dropped and no network, does not answer
its health check, or does not stop with exit code 0 on SIGTERM. A second run publishes
the port on the loopback address and reads real answers: the start page, the values that the
environment of the container sets, the security headers and `/healthz`.

The API image is checked the same way, with its own program: it runs as user 65532 from an image
that holds only the program, `version` prints the version that the build set, the health command
of the program passes, `/healthz` and `/readyz` answer 200, and the contact form and the project
data answer 503 `not_configured` while their settings are missing.

The images start from the base image that their Containerfiles pin. The check builds from the
root of the repository.

Usage:
    python scripts/image_check.py [--engine podman]
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from collections.abc import Mapping, Sequence
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_IMAGES = ("site",)
IMAGES = ("site", "api")
# The program of each image and the port it listens on in the container.
ENTRYPOINTS = {"site": "/static-server", "api": "/api"}
PORTS = {"site": 3000, "api": 8080}
API_VERSION = "check-1.2.3"
# The page that the published run of each image is asked for, and the path the site lives below.
PAGES = {"site": "/en-US"}
PREFIXES = {"site": ""}
EXAMPLE_ENV: Mapping[str, Mapping[str, str]] = {
    "site": {
        "STATIC_SERVER_PUBLIC_URL": "https://example.com",
        "STATIC_SERVER_VAR_IMPRINT_URL": "https://example.com/imprint",
        "STATIC_SERVER_VAR_PRIVACY_URL": "https://example.com/privacy",
        "STATIC_SERVER_VAR_OPERATOR_NAME": "Example Person",
        "STATIC_SERVER_VAR_OPERATOR_STREET": "Example Street 1",
        "STATIC_SERVER_VAR_OPERATOR_POSTAL_CODE": "12345",
        "STATIC_SERVER_VAR_OPERATOR_CITY": "Example City",
        "STATIC_SERVER_VAR_OPERATOR_EMAIL": "operator@example.com",
        "STATIC_SERVER_VAR_CONTACT_EMAIL": "me@example.com",
        "STATIC_SERVER_VAR_API_URL": "https://api.example.com",
    },
    "api": {"OSTENDORF_DEV_API_SITE_URL": "https://example.com"},
}
REQUIRED_LABELS = (
    "org.opencontainers.image.title",
    "org.opencontainers.image.source",
    "org.opencontainers.image.licenses",
    "org.opencontainers.image.version",
    "org.opencontainers.image.revision",
)
HEALTH_WAIT_SECONDS = 20


def build_image_command(engine: str, name: str, image: str) -> list[str]:
    """The build of an image, from the root of the repository. The API gets a known version."""
    command = [engine, "build", "--file", f"build/{name}/Containerfile", "--tag", image]
    if name == "api":
        command += ["--build-arg", f"VERSION={API_VERSION}"]
    return [*command, "."]


def hardened_run_command(
    engine: str,
    container: str,
    image: str,
    env: Mapping[str, str],
    publish: bool,
    port: int = 3000,
) -> list[str]:
    """Runs an image detached, read-only, without capabilities; without network unless published."""
    command = [
        engine, "run", "--detach", "--name", container, "--read-only", "--read-only-tmpfs=false",
        "--cap-drop=ALL", "--security-opt=no-new-privileges",
    ]  # fmt: skip
    command += ["--publish", f"127.0.0.1::{port}"] if publish else ["--network=none"]
    for key, value in sorted(env.items()):
        command += ["--env", f"{key}={value}"]
    return [*command, image]


def image_findings(config: Mapping[str, object], entrypoint: str = "/static-server") -> list[str]:
    """Findings in the configuration of an image, as `podman image inspect` shows it."""
    findings = []
    if config.get("User") != "65532:65532":
        findings.append(f"the image runs as {config.get('User')!r}, want '65532:65532'")
    if config.get("Entrypoint") != [entrypoint]:
        findings.append(f"the entrypoint is {config.get('Entrypoint')!r}, want [{entrypoint!r}]")
    labels = config.get("Labels") or {}
    assert isinstance(labels, dict)
    findings += [f"the label {name} is missing" for name in REQUIRED_LABELS if not labels.get(name)]
    return findings


def container_findings(inspect: Mapping[str, object], isolated: bool) -> list[str]:
    """Findings in the way a container was started. Dropped capabilities leave none in the sets."""
    host = inspect.get("HostConfig")
    assert isinstance(host, dict)
    findings = []
    if host.get("ReadonlyRootfs") is not True:
        findings.append("the root file system is writable")
    if inspect.get("EffectiveCaps") or inspect.get("BoundingCaps"):
        findings.append("the container holds capabilities")
    if "no-new-privileges" not in [
        str(option).split(":")[0] for option in host.get("SecurityOpt") or []
    ]:
        findings.append("the container may gain privileges")
    if isolated and host.get("NetworkMode") != "none":
        findings.append(f"the network mode is {host.get('NetworkMode')!r}, want 'none'")
    return findings


def header_findings(headers: Mapping[str, str]) -> list[str]:
    """Findings in the headers of an answer."""
    lowered = {key.lower(): value for key, value in headers.items()}
    findings = []
    policy = lowered.get("content-security-policy", "")
    for want in ("default-src 'self'", "object-src 'none'", "frame-ancestors 'none'"):
        if want not in policy:
            findings.append(f"the policy lacks {want}")
    # 'wasm-unsafe-eval' allows WebAssembly and never the evaluation of text.
    checked = policy.replace("wasm-unsafe-eval", "")
    if "unsafe-inline" in checked or "unsafe-eval" in checked:
        findings.append("the policy allows unsafe code")
    for name, want in (
        ("x-content-type-options", "nosniff"),
        ("referrer-policy", "same-origin"),
        ("cross-origin-opener-policy", "same-origin"),
    ):
        if lowered.get(name) != want:
            findings.append(f"{name} is {lowered.get(name)!r}, want {want!r}")
    return findings


def api_origin_findings(headers: Mapping[str, str], body: str, api: str) -> list[str]:
    """Findings when the page does not know the address of the API or its policy blocks it."""
    policy = {key.lower(): value for key, value in headers.items()}.get(
        "content-security-policy", ""
    )
    connect = re.search(r"(?:^|;)\s*connect-src\s+([^;]*)", policy)
    findings = []
    if connect is None or api not in connect.group(1).split():
        findings.append(f"connect-src does not name {api}")
    if api not in body.replace("\\u002F", "/"):
        findings.append(f"the page does not hold {api}")
    return findings


def run(command: Sequence[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    """Runs a command in the repository and returns its output."""
    print("+", " ".join(command), flush=True)
    result = subprocess.run(  # noqa: S603
        list(command), cwd=ROOT, check=False, text=True, capture_output=True
    )
    if check and result.returncode != 0:
        raise RuntimeError(f"{command[0]} failed ({result.returncode}): {result.stderr.strip()}")
    return result


def inspect_json(engine: str, kind: str, name: str) -> dict[str, object]:
    out = run([engine, kind, "inspect", name]).stdout
    data = json.loads(out)
    assert isinstance(data, list) and data
    return data[0]


def wait_healthy(engine: str, container: str, program: str = "/static-server") -> None:
    """Polls the health command of the binary inside the container."""
    deadline = time.monotonic() + HEALTH_WAIT_SECONDS
    while time.monotonic() < deadline:
        if run([engine, "exec", container, program, "healthcheck"], check=False).returncode == 0:
            return
        time.sleep(0.5)
    logs = run([engine, "logs", container], check=False)
    raise RuntimeError(
        f"{container} is not healthy after {HEALTH_WAIT_SECONDS}s\n{logs.stdout}{logs.stderr}"
    )


def fetch(url: str, method: str = "GET") -> tuple[int, dict[str, str], str]:
    request = urllib.request.Request(url, method=method)  # noqa: S310
    try:
        with urllib.request.urlopen(request, timeout=5) as response:  # noqa: S310
            return response.status, dict(response.headers), response.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, dict(error.headers), error.read().decode()


def published_address(engine: str, container: str, port: int = 3000) -> str:
    return run([engine, "port", container, f"{port}/tcp"]).stdout.split()[0]


def stop_and_check_exit(engine: str, container: str) -> list[str]:
    run([engine, "stop", "--time", "15", container])
    code = inspect_json(engine, "container", container)["State"]
    assert isinstance(code, dict)
    return (
        []
        if code.get("ExitCode") == 0
        else [f"{container} exited with {code.get('ExitCode')} on SIGTERM"]
    )


def asset_paths(body: str) -> dict[str, str]:
    """The path of the favicon and of the first `_nuxt` asset that a page links, when it has one."""
    found: dict[str, str] = {}
    icon = re.search(r'<link[^>]*rel="icon"[^>]*href="([^"]+)"', body)
    if icon:
        found["favicon"] = icon.group(1)
    asset = re.search(r'(?:href|src)="(/[^"]*_nuxt/[^"]+)"', body)
    if asset:
        found["_nuxt asset"] = asset.group(1)
    return found


def asset_findings(name: str, body: str, prefix: str, base: str) -> list[str]:
    """Findings when the favicon or a `_nuxt` asset is not below the base path and served."""
    found = asset_paths(body)
    findings = []
    for label in ("favicon", "_nuxt asset"):
        path = found.get(label)
        if path is None:
            findings.append(f"{name}: the start page links no {label}")
        elif not path.startswith(prefix + "/") or fetch(base + path)[0] != 200:
            findings.append(f"{name}: the {label} {path} is not served below {prefix or '/'}")
    return findings


def legal_page_findings(prefix: str, operator: str) -> list[str]:
    """Check the language selection script and both types of legal page."""
    findings = []
    for path in ("/", "/en-US/imprint", "/de-DE/privacy"):
        status, headers, body = fetch(prefix + path)
        if status != 200:
            findings.append(f"{path} answers {status}")
        if "__ss_" in body:
            findings.append(f"{path} still has a placeholder")
        if path == "/":
            policy = {key.lower(): value for key, value in headers.items()}.get(
                "content-security-policy", ""
            )
            if not re.search(r"(?:^|;)\s*script-src\s+[^;]*'sha256-[A-Za-z0-9+/]{43}='", policy):
                findings.append("the policy of / lacks a script hash")
        elif operator not in body:
            findings.append(f"{path} lacks the operator")
    return findings


def project_findings(status: int, body: str) -> list[str]:
    """Findings when the project page lacks the cards that the build renders from the data of cv."""
    if status != 200:
        return [f"/en-US/projects answers {status}"]
    if 'data-project="windkraft"' not in body:
        return ["/en-US/projects has no project card"]
    return []


def check_published(engine: str, name: str, container: str) -> list[str]:
    """Reads real answers from an image that publishes its port."""
    base = f"http://{published_address(engine, container)}"
    prefix = base + PREFIXES[name]
    findings = []
    status, headers, body = fetch(base + PAGES[name])
    if status != 200:
        findings.append(f"{name}: the start page answers {status}")
    findings += [f"{name}: {finding}" for finding in header_findings(headers)]
    if "__ss_" in body:
        findings.append(f"{name}: the start page still has a placeholder")
    public = EXAMPLE_ENV[name]["STATIC_SERVER_PUBLIC_URL"]
    if f'rel="canonical" href="{public}' not in body:
        findings.append(f"{name}: the canonical link does not carry {public}")
    # The settings of the container reach the page: the imprint link and the email link.
    for setting, want in (
        ("STATIC_SERVER_VAR_IMPRINT_URL", 'href="{}"'),
        ("STATIC_SERVER_VAR_CONTACT_EMAIL", 'href="mailto:{}"'),
    ):
        value = EXAMPLE_ENV[name][setting]
        if want.format(value) not in body:
            findings.append(f"{name}: {setting.lower()} is not in the page")
    api = EXAMPLE_ENV[name]["STATIC_SERVER_VAR_API_URL"]
    findings += [f"{name}: {item}" for item in api_origin_findings(headers, body, api)]
    findings += asset_findings(name, body, PREFIXES[name], base)
    operator = EXAMPLE_ENV[name]["STATIC_SERVER_VAR_OPERATOR_NAME"]
    findings += [f"{name}: {item}" for item in legal_page_findings(prefix, operator)]
    status, _, body = fetch(prefix + "/en-US/projects")
    findings += [f"{name}: {item}" for item in project_findings(status, body)]
    if fetch(prefix + "/healthz")[0] != 200:
        findings.append(f"{name}: /healthz does not answer 200")
    if fetch(prefix + "/.env")[0] != 404:
        findings.append(f"{name}: a dot file does not answer 404")
    if fetch(prefix + "/", "POST")[0] != 405:
        findings.append(f"{name}: POST does not answer 405")
    return findings


def api_findings(
    status: int, headers: Mapping[str, str], body: str, request: str = "a submission"
) -> list[str]:
    """Findings in the answer of the API to a request while the settings it needs are missing."""
    findings = []
    if status != 503:
        findings.append(f"api: {request} without settings answers {status}, want 503")
    if "not_configured" not in body:
        findings.append(f"api: the answer to {request} without settings lacks not_configured")
    lowered = {key.lower(): value for key, value in headers.items()}
    if lowered.get("x-content-type-options") != "nosniff":
        findings.append("api: x-content-type-options is not nosniff")
    return findings


def check_api_published(engine: str, container: str) -> list[str]:
    """Reads real answers from the API image that publishes its port."""
    base = f"http://{published_address(engine, container, PORTS['api'])}"
    findings = []
    for path in ("/healthz", "/readyz"):
        if fetch(base + path)[0] != 200:
            findings.append(f"api: {path} does not answer 200")
    request = urllib.request.Request(  # noqa: S310
        base + "/v1/contact-challenges", data=b"{}", method="POST"
    )
    request.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(request, timeout=5) as response:  # noqa: S310
            answer = (response.status, dict(response.headers), response.read().decode())
    except urllib.error.HTTPError as error:
        answer = (error.code, dict(error.headers), error.read().decode())
    findings += api_findings(*answer)
    findings += api_findings(*fetch(base + "/v1/projects?lang=en"), "the project list")
    return findings


def check_api_version(engine: str, image: str) -> list[str]:
    """The `version` command prints the version that the build set."""
    result = run([engine, "run", "--rm", "--network=none", image, "version"], check=False)
    if result.returncode != 0 or API_VERSION not in result.stdout:
        return [f"api: `version` printed {result.stdout.strip()!r}, want {API_VERSION!r}"]
    return []


def check_image(engine: str, name: str, image: str) -> list[str]:
    """Runs one image without network and then with a published port."""
    program = ENTRYPOINTS[name]
    findings = [
        f"{name}: {finding}"
        for finding in image_findings(inspect_json(engine, "image", image)["Config"], program)
    ]  # type: ignore[arg-type]
    if name == "api":
        findings += check_api_version(engine, image)
    shell = run(
        [engine, "run", "--rm", "--entrypoint", "/bin/sh", image, "-c", "true"], check=False
    )
    if shell.returncode == 0:
        findings.append(f"{name}: the image has a shell")
    for publish in (False, True):
        container = f"ostendorf-dev-check-{name}-{'published' if publish else 'isolated'}"
        run([engine, "rm", "--force", container], check=False)
        try:
            run(
                hardened_run_command(
                    engine, container, image, EXAMPLE_ENV[name], publish, PORTS[name]
                )
            )
            wait_healthy(engine, container, program)
            findings += [
                f"{name}: {f}"
                for f in container_findings(
                    inspect_json(engine, "container", container), not publish
                )
            ]
            if publish and name == "api":
                findings += check_api_published(engine, container)
            elif publish:
                findings += check_published(engine, name, container)
            findings += stop_and_check_exit(engine, container)
        finally:
            run([engine, "rm", "--force", container], check=False)
    return findings


def main(argv: Sequence[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", default="podman")
    args = parser.parse_args(argv)
    findings: list[str] = []
    for name in IMAGES:
        image = f"localhost/ostendorf-dev-{name}:check"
        run(build_image_command(args.engine, name, image))
        findings += check_image(args.engine, name, image)
    for finding in findings:
        print(f"image check: {finding}", file=sys.stderr)
    print("image check:", "failed" if findings else "ok")
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
