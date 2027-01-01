# SPDX-License-Identifier: Apache-2.0
"""Tests of the findings of the image check. They run without a container engine."""

import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import image_check  # noqa: E402

GOOD_CONFIG = {
    "User": "65532:65532",
    "Entrypoint": ["/static-server"],
    "Labels": {name: "x" for name in image_check.REQUIRED_LABELS},
}
GOOD_CONTAINER = {
    "HostConfig": {
        "ReadonlyRootfs": True,
        "SecurityOpt": ["no-new-privileges"],
        "NetworkMode": "none",
    },
    "EffectiveCaps": None,
    "BoundingCaps": None,
}
GOOD_HEADERS = {
    "Content-Security-Policy": "default-src 'self'; object-src 'none'; frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
}


class ImageFindings(unittest.TestCase):
    def test_a_good_image_has_none(self) -> None:
        self.assertEqual(image_check.image_findings(GOOD_CONFIG), [])

    def test_root_is_found(self) -> None:
        findings = image_check.image_findings({**GOOD_CONFIG, "User": ""})
        self.assertEqual(len(findings), 1)
        self.assertIn("runs as", findings[0])

    def test_a_shell_entrypoint_is_found(self) -> None:
        findings = image_check.image_findings({**GOOD_CONFIG, "Entrypoint": ["/bin/sh"]})
        self.assertIn("entrypoint", findings[0])

    def test_a_missing_label_is_found(self) -> None:
        labels = dict(GOOD_CONFIG["Labels"])
        del labels["org.opencontainers.image.licenses"]
        findings = image_check.image_findings({**GOOD_CONFIG, "Labels": labels})
        self.assertEqual(findings, ["the label org.opencontainers.image.licenses is missing"])


class ProjectFindings(unittest.TestCase):
    def test_a_page_with_a_card_has_none(self) -> None:
        body = '<li data-project="windkraft"></li>'
        self.assertEqual(image_check.project_findings(200, body), [])

    def test_a_missing_page_and_a_page_without_cards_are_found(self) -> None:
        self.assertEqual(image_check.project_findings(404, ""), ["/en-US/projects answers 404"])
        self.assertEqual(
            image_check.project_findings(200, "<ul></ul>"), ["/en-US/projects has no project card"]
        )


class ContainerFindings(unittest.TestCase):
    def test_a_hardened_container_has_none(self) -> None:
        self.assertEqual(image_check.container_findings(GOOD_CONTAINER, True), [])

    def test_a_writable_file_system_is_found(self) -> None:
        host = {**GOOD_CONTAINER["HostConfig"], "ReadonlyRootfs": False}
        findings = image_check.container_findings({**GOOD_CONTAINER, "HostConfig": host}, True)
        self.assertEqual(findings, ["the root file system is writable"])

    def test_capabilities_are_found(self) -> None:
        findings = image_check.container_findings(
            {**GOOD_CONTAINER, "BoundingCaps": ["CAP_KILL"]}, True
        )
        self.assertEqual(findings, ["the container holds capabilities"])

    def test_privilege_gain_is_found(self) -> None:
        host = {**GOOD_CONTAINER["HostConfig"], "SecurityOpt": []}
        findings = image_check.container_findings({**GOOD_CONTAINER, "HostConfig": host}, True)
        self.assertEqual(findings, ["the container may gain privileges"])

    def test_the_network_counts_only_for_an_isolated_run(self) -> None:
        host = {**GOOD_CONTAINER["HostConfig"], "NetworkMode": "bridge"}
        container = {**GOOD_CONTAINER, "HostConfig": host}
        self.assertEqual(len(image_check.container_findings(container, True)), 1)
        self.assertEqual(image_check.container_findings(container, False), [])


class HeaderFindings(unittest.TestCase):
    def test_good_headers_have_none(self) -> None:
        self.assertEqual(image_check.header_findings(GOOD_HEADERS), [])

    def test_header_names_are_case_insensitive(self) -> None:
        lowered = {key.lower(): value for key, value in GOOD_HEADERS.items()}
        self.assertEqual(image_check.header_findings(lowered), [])

    def test_unsafe_code_is_found(self) -> None:
        headers = {
            **GOOD_HEADERS,
            "Content-Security-Policy": GOOD_HEADERS["Content-Security-Policy"]
            + "; script-src 'unsafe-inline'",
        }
        self.assertEqual(image_check.header_findings(headers), ["the policy allows unsafe code"])

    def test_webassembly_is_no_unsafe_code(self) -> None:
        policy = GOOD_HEADERS["Content-Security-Policy"] + "; script-src 'self' 'wasm-unsafe-eval'"
        headers = {**GOOD_HEADERS, "Content-Security-Policy": policy}
        self.assertEqual(image_check.header_findings(headers), [])

    def test_a_missing_header_is_found(self) -> None:
        headers = {
            key: value for key, value in GOOD_HEADERS.items() if key != "X-Content-Type-Options"
        }
        self.assertEqual(len(image_check.header_findings(headers)), 1)


class ApiOriginFindings(unittest.TestCase):
    API = "https://api.example.com"

    def test_a_page_that_may_call_the_api_has_none(self) -> None:
        headers = {"Content-Security-Policy": f"connect-src 'self' {self.API}; font-src 'self'"}
        for body in (f'apiUrl:"{self.API}"', 'apiUrl:"https:\\u002F\\u002Fapi.example.com"'):
            self.assertEqual(image_check.api_origin_findings(headers, body, self.API), [])

    def test_a_policy_and_a_page_without_the_address_are_found(self) -> None:
        headers = {"Content-Security-Policy": f"connect-src 'self'; img-src {self.API}"}
        self.assertEqual(
            image_check.api_origin_findings(headers, "", self.API),
            [f"connect-src does not name {self.API}", f"the page does not hold {self.API}"],
        )


class Commands(unittest.TestCase):
    def test_the_hardened_run_has_every_flag(self) -> None:
        command = image_check.hardened_run_command("podman", "c", "i", {"A": "1"}, False)
        for flag in (
            "--read-only",
            "--cap-drop=ALL",
            "--security-opt=no-new-privileges",
            "--network=none",
        ):
            self.assertIn(flag, command)
        self.assertEqual(command[-1], "i")
        self.assertIn("A=1", command)

    def test_a_published_run_has_a_network_and_a_loopback_port(self) -> None:
        command = image_check.hardened_run_command("podman", "c", "i", {}, True)
        self.assertNotIn("--network=none", command)
        self.assertIn("127.0.0.1::3000", command)

    def test_the_api_runs_on_its_own_port_and_is_built_with_a_known_version(self) -> None:
        run = image_check.hardened_run_command("podman", "c", "i", {}, True, 8080)
        self.assertIn("127.0.0.1::8080", run)
        build = image_check.build_image_command("podman", "api", "img")
        self.assertIn(f"VERSION={image_check.API_VERSION}", build)
        self.assertIn("build/api/Containerfile", build)

    def test_a_site_image_is_built_from_the_root_on_the_base_of_its_containerfile(self) -> None:
        command = image_check.build_image_command("podman", "site", "img")
        self.assertEqual(command[-1], ".")
        self.assertNotIn("--build-arg", command)
        self.assertIn("build/site/Containerfile", command)

    def test_every_image_has_a_page_a_prefix_and_settings(self) -> None:
        for name in image_check.SITE_IMAGES:
            self.assertIn(name, image_check.PAGES)
            self.assertIn(name, image_check.PREFIXES)
            self.assertIn(name, image_check.EXAMPLE_ENV)
            self.assertTrue(image_check.PAGES[name].startswith(image_check.PREFIXES[name] or "/"))


class ApiFindings(unittest.TestCase):
    def test_an_unconfigured_api_answers_503_not_configured(self) -> None:
        body = '{"code":"not_configured"}'
        headers = {"X-Content-Type-Options": "nosniff"}
        self.assertEqual(image_check.api_findings(503, headers, body), [])

    def test_a_wrong_status_and_a_missing_code_are_found(self) -> None:
        findings = image_check.api_findings(200, {"X-Content-Type-Options": "nosniff"}, "{}")
        self.assertEqual(len(findings), 2)

    def test_the_finding_names_the_request(self) -> None:
        findings = image_check.api_findings(200, GOOD_HEADERS, "{}", "the project list")
        self.assertEqual(len(findings), 2)
        for finding in findings:
            self.assertIn("the project list", finding)

    def test_the_entrypoint_of_the_api_is_its_program(self) -> None:
        config = {**GOOD_CONFIG, "Entrypoint": ["/api"]}
        self.assertEqual(image_check.image_findings(config, "/api"), [])
        self.assertEqual(len(image_check.image_findings(config)), 1)

    def test_every_image_has_a_program_a_port_and_settings(self) -> None:
        for name in image_check.IMAGES:
            self.assertIn(name, image_check.ENTRYPOINTS)
            self.assertIn(name, image_check.PORTS)
            self.assertIn(name, image_check.EXAMPLE_ENV)


class LegalPages(unittest.TestCase):
    def test_checks_the_root_and_the_operator_in_both_languages(self) -> None:
        policy = {"Content-Security-Policy": "script-src 'self' 'sha256-" + "A" * 43 + "='"}
        pages = [(200, policy, ""), (200, {}, "Example Person"), (200, {}, "Example Person")]
        with mock.patch.object(image_check, "fetch", side_effect=pages) as fetch:
            self.assertEqual(image_check.legal_page_findings("/site", "Example Person"), [])
        self.assertEqual(
            fetch.call_args_list,
            [
                mock.call("/site/"),
                mock.call("/site/en-US/imprint"),
                mock.call("/site/de-DE/privacy"),
            ],
        )

    def test_a_style_hash_does_not_cover_the_script(self) -> None:
        policy = {
            "content-security-policy": "script-src 'self'; style-src 'sha256-" + "A" * 43 + "='"
        }
        pages = [(200, policy, ""), (404, {}, ""), (200, {}, "Example Person __ss_origin__")]
        with mock.patch.object(image_check, "fetch", side_effect=pages):
            self.assertEqual(
                image_check.legal_page_findings("", "Example Person"),
                [
                    "the policy of / lacks a script hash",
                    "/en-US/imprint answers 404",
                    "/en-US/imprint lacks the operator",
                    "/de-DE/privacy still has a placeholder",
                ],
            )


class Assets(unittest.TestCase):
    page = (
        '<link rel="icon" type="image/svg+xml" href="/docs/favicon.svg">'
        '<script src="/docs/_nuxt/a.js">'
    )

    def test_the_paths_of_the_favicon_and_a_nuxt_asset_are_read(self) -> None:
        self.assertEqual(
            image_check.asset_paths(self.page),
            {"favicon": "/docs/favicon.svg", "_nuxt asset": "/docs/_nuxt/a.js"},
        )

    def test_a_favicon_outside_the_base_path_is_found(self) -> None:
        page = self.page.replace('href="/docs/favicon.svg"', 'href="/favicon.svg"')
        with mock.patch.object(image_check, "fetch", return_value=(200, {}, "")):
            findings = image_check.asset_findings("site", page, "/docs", "http://127.0.0.1:1")
        self.assertEqual(len(findings), 1)
        self.assertIn("favicon /favicon.svg is not served below /docs", findings[0])

    def test_a_page_without_assets_is_found(self) -> None:
        findings = image_check.asset_findings("site", "<html>", "/docs", "http://127.0.0.1:1")
        self.assertEqual(len(findings), 2)


if __name__ == "__main__":
    unittest.main()
