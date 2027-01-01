# SPDX-License-Identifier: Apache-2.0
"""Installs the chart into a throwaway k3s cluster with the images built from this tree.

It builds the site image and the API image, starts k3s in a privileged container with its
NetworkPolicy controller on, imports the images, and installs the chart once for each layout of its
values (the site at the root of a host, the site below a path, the API on its own host with cvd
only, and the API with cvd and the contact form), with the NetworkPolicy of the chart on. The API
layouts run on Secrets with generated test values, and no cvd is reachable. It waits until
the pods and jobs are ready, runs `helm test`, and requests the pages of the site through its
Service from a pod of an allowed namespace; the API layouts also request the health paths of the
API Service. The cluster has no ingress controller, so a request
goes to the Service with the path that the host would send. The pages must carry the public
address of the layout and the settings of the values. A pod of another namespace must be refused.
The release is then upgraded and tested again. The cluster is deleted at the end, also after a
failure.

Usage:
    python scripts/chart_install.py [--engine podman]
"""

from __future__ import annotations

import argparse
import json
import os
import re
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CHART = ROOT / "charts" / "ostendorf-dev"
CLUSTER = "ostendorf-dev-ci"
NAMESPACE = "ostendorf-dev"
RELEASE = "site"
SITE = "localhost/ostendorf-dev-site:local"
API = "localhost/ostendorf-dev-api:local"
# The names of the Secrets of the API in ci/api-values.yaml and ci/cvd-values.yaml.
API_OBJECT = "ostendorf-dev-api"
CVD_OBJECT = "ostendorf-dev-cvd"
API_PORT = 8080
K3S_IMAGE = "docker.io/rancher/k3s:v1.37.4-k3s1@sha256:df13d70f3ae9f8b4fc60516ef6c78d6f7da7367e41016611ed9a7f2e9b804f9a"  # noqa: E501
# The namespace of the allowed client, and the namespace of a pod that the policy must refuse.
CLIENT_NAMESPACE = "ostendorf-dev-client"
OTHER_NAMESPACE = "ostendorf-dev-other"


@dataclass(frozen=True)
class Expectation:
    """A request to the Service and the text that the answer must hold."""

    path: str
    contains: str
    # The Service that answers: the site, or the API.
    target: str = "site"


# The first column is the path below the Service (the path the host would send), the second text
# that proves the page carries the address of the layout and the settings of its values.
LAYOUTS: dict[str, tuple[str, list[Expectation]]] = {
    "host": (
        "host-values.yaml",
        [
            Expectation("/en-US/", "https://example.com/en-US"),
            Expectation("/en-US/", 'href="mailto:me@example.com"'),
            Expectation("/en-US/", 'href="https://legal.example.com/imprint"'),
            Expectation("/en-US/", 'href="https://legal.example.com/privacy"'),
            Expectation("/robots.txt", "Sitemap: https://example.com/sitemap.xml"),
        ],
    ),
    "path": (
        "settings-values.yaml",
        [
            Expectation("/site/en-US/", "https://example.com/site/en-US"),
            Expectation("/site/en-US/", 'href="mailto:contact@example.com"'),
            Expectation("/site/en-US/", 'href="https://git.example.com/me/site"'),
            Expectation("/site/en-US/imprint/", "Example Person"),
            Expectation("/site/de-DE/privacy/", "Example Person"),
            Expectation("/site/robots.txt", "Sitemap: https://example.com/site/sitemap.xml"),
        ],
    ),
    # The API on a host of its own, with cvd only and no reachable cvd: /readyz stays 200, the site
    # answers and its page holds the address of the API.
    "cvd": (
        "cvd-values.yaml",
        [
            Expectation("/en-US/", "https://example.com/en-US"),
            Expectation("/en-US/", "https://api.example.com"),
            Expectation("/robots.txt", "Sitemap: https://example.com/sitemap.xml"),
            Expectation("/healthz", "", "api"),
            Expectation("/readyz", "", "api"),
        ],
    ),
    # The API answers its health paths on its own Service. `--fail` of the request makes any
    # answer but 2xx a failure, so the empty text proves no more than that.
    "api": (
        "api-values.yaml",
        [
            Expectation("/site/en-US/", "https://example.com/site/en-US"),
            Expectation("/site/robots.txt", "Sitemap: https://example.com/site/sitemap.xml"),
            Expectation("/healthz", "", "api"),
            Expectation("/readyz", "", "api"),
        ],
    ),
}


def build_commands(engine: str) -> list[list[str]]:
    """The build of the images, the site on the base image that its Containerfile pins."""
    return [
        [engine, "build", "-f", "build/site/Containerfile", "-t", SITE, "."],
        [engine, "build", "-f", "build/api/Containerfile", "-t", API, "."],
    ]


def install_command(values_file: str) -> list[str]:
    """The helm install of one layout, with the local images and no pull."""
    command = [
        "helm", "upgrade", "--install", RELEASE, str(CHART), "--namespace", NAMESPACE,
        "--create-namespace", "--wait", "--wait-for-jobs", "--rollback-on-failure",
        "--timeout", "180s",
        "--values", str(CHART / "ci" / values_file),
    ]  # fmt: skip
    # The cluster has no Gateway API CRDs. The HTTPRoutes are checked by the unit tests and by
    # kubeconform with the schemas of the CRDs.
    command += ["--set", "httpRouteEnabled=false"]
    # The policy is on in every layout, and only the client namespace may reach the Services.
    labels = {"kubernetes.io/metadata.name": CLIENT_NAMESPACE}
    source = {"namespaceSelector": {"matchLabels": labels}}
    command += [
        "--set", "networkPolicyEnabled=true",
        "--set-json", f"networkPolicyIngressFrom={json.dumps([source], separators=(',', ':'))}",
    ]  # fmt: skip
    repository, _, tag = SITE.rpartition(":")
    command += [
        "--set", f"site.imageRepository={repository}",
        "--set", f"site.imageTag={tag}",
        "--set", "site.imagePullPolicy=Never",
    ]  # fmt: skip
    repository, _, tag = API.rpartition(":")
    command += [
        "--set", f"api.imageRepository={repository}",
        "--set", f"api.imageTag={tag}",
        "--set", "api.imagePullPolicy=Never",
    ]  # fmt: skip
    return command


def service_name(target: str = "site") -> str:
    return f"{RELEASE}-ostendorf-dev" + ("-api" if target == "api" else "")


def diagnostic_commands(namespace: str) -> list[list[str]]:
    """What to print when `helm test` fails: the pods, their description with the events, the logs
    of every container and the events of the namespace."""
    base = ["kubectl", "--namespace", namespace]
    return [
        [*base, "get", "pods", "--output", "wide"],
        [*base, "describe", "pods"],
        [*base, "logs", "--selector", "app.kubernetes.io/instance=" + RELEASE,
         "--all-containers", "--prefix", "--ignore-errors", "--tail", "100"],
        [*base, "get", "events", "--sort-by", ".lastTimestamp"],
    ]  # fmt: skip


def diagnose() -> None:
    """Prints the state of the cluster. A command that fails is skipped."""
    for command in diagnostic_commands(NAMESPACE):
        print("== diagnosis:", " ".join(command), flush=True)
        print(run(command, check=False), flush=True)


def missing(expectations: Sequence[Expectation], answers: dict[Expectation, str]) -> list[str]:
    """The expectations that an answer does not meet."""
    return [
        f"{e.path}: the answer does not hold {e.contains!r}"
        for e in expectations
        if e.contains not in answers.get(e, "")
    ]


def run(command: Sequence[str], check: bool = True) -> str:
    print("+", " ".join(command), flush=True)
    result = subprocess.run(  # noqa: S603
        list(command),
        cwd=ROOT,
        check=False,
        text=True,
        capture_output=True,
    )
    if check and result.returncode != 0:
        raise RuntimeError(f"{command[0]} failed: {result.stdout}{result.stderr}")
    return result.stdout


def apply_secret(name: str, manifest: str) -> None:
    """Applies the manifest of a Secret from standard input. Neither the manifest nor an output
    is printed."""
    print("+ kubectl apply", name, flush=True)
    result = subprocess.run(  # noqa: S603, S607
        ["kubectl", "apply", "--filename", "-"],
        cwd=ROOT,
        check=False,
        text=True,
        input=manifest,
        capture_output=True,
    )
    if result.returncode != 0:
        raise RuntimeError(f"kubectl apply of the Secret failed with code {result.returncode}")


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def retry(command: Sequence[str], timeout: float = 120, until: Callable[[str], bool] = bool) -> str:
    """Runs a command until it succeeds and its output satisfies `until`. After the timeout it
    raises the last error, or says that the output never satisfied `until`."""
    deadline = time.monotonic() + timeout
    while True:
        try:
            output = run(command)
            if until(output.strip()):
                return output
            error = RuntimeError(f"{command[0]} gave no usable output: {output!r}")
        except RuntimeError as caught:
            error = caught
        if time.monotonic() > deadline:
            raise error
        time.sleep(2)


def cluster_command(engine: str, port: int) -> list[str]:
    """The container of k3s. It keeps the NetworkPolicy controller, and leaves out what the test
    does not need. The API answers on the loopback address only."""
    return [
        engine, "run", "--detach", "--name", CLUSTER, "--privileged",
        "--tmpfs", "/run", "--tmpfs", "/var/run",
        "--publish", f"127.0.0.1:{port}:6443", K3S_IMAGE,
        "server", "--disable", "traefik", "--disable", "servicelb",
        "--disable", "metrics-server", "--tls-san", "127.0.0.1",
    ]  # fmt: skip


def test_image() -> str:
    """The image of the client pods: the image of `helm test`, pinned in values.yaml."""
    values = (CHART / "values.yaml").read_text()
    block = re.search(r"^testImage:\n((?:[ \t]+.*\n|\n)+)", values, re.M)
    if block is None:
        raise RuntimeError("values.yaml has no testImage")

    def field(name: str) -> str:
        found = re.search(rf'^\s+{name}: "?([^"\s]+)"?\s*$', block.group(1), re.M)
        if found is None:
            raise RuntimeError(f"testImage.{name} is missing in values.yaml")
        return found.group(1)

    return f"{field('repository')}:{field('tag')}@{field('digest')}"


def start_cluster(engine: str, kubeconfig: Path) -> None:
    """Starts k3s and writes a kubeconfig that points at the published port."""
    port = free_port()
    run([engine, "rm", "--force", CLUSTER], check=False)
    run(cluster_command(engine, port))
    config = retry([engine, "exec", CLUSTER, "cat", "/etc/rancher/k3s/k3s.yaml"])
    kubeconfig.write_text(config.replace("https://127.0.0.1:6443", f"https://127.0.0.1:{port}"))
    kubeconfig.chmod(0o600)
    os.environ["KUBECONFIG"] = str(kubeconfig)
    # k3s writes the kubeconfig before the node registers and before CoreDNS exists, and a wait
    # on a missing object fails at once. So wait until they exist, then wait until they are ready.
    # `kubectl get node` exits 0 with no output while no node exists, so look at the output.
    retry(["kubectl", "get", "node", "--no-headers"])
    retry(["kubectl", "--namespace", "kube-system", "get", "deployment/coredns"])
    run(["kubectl", "wait", "--for=condition=Ready", "node", "--all", "--timeout", "120s"])
    run([
        "kubectl", "--namespace", "kube-system", "rollout", "status", "deployment/coredns",
        "--timeout", "120s",
    ])  # fmt: skip


def load_image(engine: str, image: str) -> None:
    """Imports an image into the containerd of k3s, through a pipe from `<engine> save`."""
    save = [engine, "save", image]
    load = [engine, "exec", "--interactive", CLUSTER, "ctr", "--namespace", "k8s.io",
            "images", "import", "-"]  # fmt: skip
    print("+", " ".join(save), "|", " ".join(load), flush=True)
    with subprocess.Popen(save, cwd=ROOT, stdout=subprocess.PIPE) as saver:  # noqa: S603
        loaded = subprocess.run(  # noqa: S603
            load, cwd=ROOT, check=False, stdin=saver.stdout, capture_output=True, text=True
        )
        if saver.stdout is not None:
            saver.stdout.close()
    if saver.returncode != 0 or loaded.returncode != 0:
        raise RuntimeError(f"importing {image} failed: {loaded.stdout}{loaded.stderr}")


def load_images(engine: str) -> None:
    """Imports the images of the site and the API."""
    for image in (SITE, API):
        load_image(engine, image)
    listed = run([engine, "exec", CLUSTER, "ctr", "--namespace", "k8s.io", "images", "list",
                  "--quiet"])  # fmt: skip
    for image in (SITE, API):
        if image not in listed.split():
            raise RuntimeError(f"the cluster does not list {image} after the import:\n{listed}")


def client_pod_commands(namespace: str) -> list[list[str]]:
    """Creates a namespace with a pod that holds `curl` and waits."""
    return [
        ["kubectl", "create", "namespace", namespace],
        # The service account is created a moment after the namespace, and a pod needs it.
        ["kubectl", "--namespace", namespace, "wait", "--for=create", "serviceaccount/default",
         "--timeout", "60s"],
        ["kubectl", "--namespace", namespace, "run", "client", "--image", test_image(),
         "--restart=Never", "--command", "--", "sleep", "3600"],
        ["kubectl", "--namespace", namespace, "wait", "--for=condition=Ready", "pod/client",
         "--timeout", "120s"],
    ]  # fmt: skip


def create_clients() -> None:
    for namespace in (CLIENT_NAMESPACE, OTHER_NAMESPACE):
        for command in client_pod_commands(namespace):
            run(command)


def service_url(path: str, target: str = "site") -> str:
    port = API_PORT if target == "api" else 3000
    return f"http://{service_name(target)}.{NAMESPACE}.svc:{port}{path}"


def fetch(namespace: str, path: str, target: str = "site") -> str:
    """The body of an answer to a request from the client pod of a namespace. Unlike a
    port-forward, which goes through the kubelet, a request from a pod meets the NetworkPolicy."""
    return run([
        "kubectl", "--namespace", namespace, "exec", "client", "--", "curl", "--silent",
        "--show-error", "--fail", "--max-time", "5", "--retry", "10", "--retry-delay", "2",
        "--retry-all-errors", service_url(path, target),
    ])  # fmt: skip


def check_policy(name: str, target: str = "site") -> list[str]:
    """A pod of another namespace must not reach the Service."""
    try:
        run([
            "kubectl", "--namespace", OTHER_NAMESPACE, "exec", "client", "--", "curl",
            "--silent", "--max-time", "5", service_url("/healthz", target),
        ])  # fmt: skip
    except RuntimeError as error:
        # curl exits with 7 when the connection is refused and with 28 on a timeout, which
        # is how a policy drops packets. Any other failure is a broken test, not a refusal.
        if not re.search(r"exit code (7|28)\b", str(error)):
            raise
        print(f"{name} policy: {OTHER_NAMESPACE} is refused, as it must")
        return []
    return [f"{name} policy: a pod of {OTHER_NAMESPACE} reached the {target} Service"]


def secret_manifest() -> str:
    """The Secret of the API as JSON, with generated values that are good for this cluster only.

    The values go to kubectl on its standard input, so they are in no command line.
    """
    return json.dumps(
        {
            "apiVersion": "v1",
            "kind": "Secret",
            "metadata": {"name": API_OBJECT, "namespace": NAMESPACE},
            "stringData": {
                "smtp-password": secrets.token_hex(16),
                "challenge-key": secrets.token_hex(32),
                "challenge-key-previous": secrets.token_hex(32),
            },
        }
    )


def cvd_secret_manifest() -> str:
    """The Secret of the cvd reader token as JSON, with a generated value for this cluster only."""
    return json.dumps(
        {
            "apiVersion": "v1",
            "kind": "Secret",
            "metadata": {"name": CVD_OBJECT, "namespace": NAMESPACE},
            "stringData": {"token": secrets.token_hex(32)},
        }
    )


def create_secret(name: str, manifest: str) -> None:
    """Creates the namespace and one Secret before the install."""
    run(["kubectl", "create", "namespace", NAMESPACE], check=False)
    run(["kubectl", "--namespace", NAMESPACE, "delete", "secret", name, "--ignore-not-found"])
    apply_secret(name, manifest)


def create_api_secret() -> None:
    """Creates the contact Secret that the pod of the API mounts, before the install."""
    create_secret(API_OBJECT, secret_manifest())


def create_cvd_secret() -> None:
    """Creates the cvd reader token Secret before the install."""
    create_secret(CVD_OBJECT, cvd_secret_manifest())


def install(values: str) -> None:
    """Installs or upgrades a layout. A failure prints the state of the cluster."""
    try:
        run(install_command(values))
    except RuntimeError:
        diagnose()
        raise


def helm_test(timeout: str = "120s") -> None:
    try:
        run(["helm", "test", RELEASE, "--namespace", NAMESPACE, "--timeout", timeout, "--logs"])
    except RuntimeError:
        diagnose()
        raise


def check_layout(name: str) -> list[str]:
    values, expectations = LAYOUTS[name]
    if name == "api":
        create_api_secret()
        create_cvd_secret()
    elif name == "cvd":
        create_cvd_secret()
    install(values)
    helm_test()
    answers: dict[Expectation, str] = {}
    for expectation in expectations:
        answers[expectation] = fetch(CLIENT_NAMESPACE, expectation.path, expectation.target)
    findings = [f"{name}: {finding}" for finding in missing(expectations, answers)]
    findings += check_policy(name)
    if name in ("api", "cvd"):
        findings += check_policy(name, "api")
    install(values)  # the upgrade
    helm_test()
    run(["helm", "uninstall", RELEASE, "--namespace", NAMESPACE, "--wait"])
    return findings


WRONG_PORT = 3999


def break_service_command() -> list[str]:
    """Points the Service at a port where nothing listens."""
    ports = [{"name": "http", "port": 3000, "protocol": "TCP", "targetPort": WRONG_PORT}]
    patch = json.dumps({"spec": {"ports": ports}}, separators=(",", ":"))
    return [
        "kubectl", "--namespace", NAMESPACE, "patch", "service", service_name(),
        "--type", "merge", "--patch", patch,
    ]  # fmt: skip


def check_negative() -> list[str]:
    """The test must fail when a Service points nowhere, or it proves nothing."""
    values, _ = LAYOUTS["host"]
    install(values)
    run(break_service_command())
    findings: list[str] = []
    try:
        run(["helm", "test", RELEASE, "--namespace", NAMESPACE, "--timeout", "180s", "--logs"])
        findings.append(
            "negative: helm test passed although the Service of the site points nowhere"
        )
    except RuntimeError as error:
        print(f"negative: helm test failed as it must:\n{error}")
    run(["helm", "uninstall", RELEASE, "--namespace", NAMESPACE, "--wait"])
    return findings


def main(argv: Sequence[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine", default="podman")
    args = parser.parse_args(argv)
    for command in build_commands(args.engine):
        run(command)
    findings: list[str] = []
    try:
        with tempfile.TemporaryDirectory() as tmp:
            start_cluster(args.engine, Path(tmp) / "kubeconfig")
            load_images(args.engine)
            create_clients()
            for layout in LAYOUTS:
                findings += check_layout(layout)
            findings += check_negative()
    finally:
        run([args.engine, "rm", "--force", CLUSTER], check=False)
    for finding in findings:
        print(f"chart install: {finding}", file=sys.stderr)
    print("chart install:", "failed" if findings else "ok")
    return 1 if findings else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
