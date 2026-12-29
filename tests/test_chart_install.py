# SPDX-License-Identifier: Apache-2.0
"""Tests of the pure parts of the chart install check."""

import contextlib
import io
import json
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import chart_install  # noqa: E402


class Layouts(unittest.TestCase):
    def test_every_layout_has_a_values_file_that_exists(self) -> None:
        for values, _ in chart_install.LAYOUTS.values():
            self.assertTrue((chart_install.CHART / "ci" / values).is_file(), values)

    def test_path_layout_checks_the_operator_and_the_separate_contact_link(self) -> None:
        _, expectations = chart_install.LAYOUTS["path"]
        self.assertIn(
            chart_install.Expectation("/site/en-US/", 'href="mailto:contact@example.com"'),
            expectations,
        )
        for path in ("/site/en-US/imprint/", "/site/de-DE/privacy/"):
            self.assertIn(chart_install.Expectation(path, "Example Person"), expectations)

    def test_every_layout_asks_for_the_page_and_robots_txt(self) -> None:
        for _, expectations in chart_install.LAYOUTS.values():
            paths = {e.path for e in expectations if e.target == "site"}
            self.assertTrue(any(path.endswith("/en-US/") for path in paths))
            self.assertTrue(any(path.endswith("/robots.txt") for path in paths))


class NegativeCase(unittest.TestCase):
    def test_the_patch_points_the_service_at_a_port_without_a_listener(self) -> None:
        command = chart_install.break_service_command()
        self.assertIn(chart_install.service_name(), command)
        self.assertIn(f'"targetPort":{chart_install.WRONG_PORT}', command[-1])
        self.assertNotEqual(chart_install.WRONG_PORT, 3000)


class Diagnosis(unittest.TestCase):
    def test_a_failed_test_prints_the_pods_their_description_and_their_logs(self) -> None:
        commands = [" ".join(c) for c in chart_install.diagnostic_commands("ns")]
        self.assertTrue(any(c.endswith("get pods --output wide") for c in commands))
        self.assertTrue(any("describe pods" in c for c in commands))
        self.assertTrue(any("logs" in c and "--all-containers" in c for c in commands))
        self.assertTrue(any("get events" in c for c in commands))
        self.assertTrue(all("--namespace ns" in c for c in commands))


class Commands(unittest.TestCase):
    def test_the_install_uses_the_local_images_and_never_pulls(self) -> None:
        command = chart_install.install_command("host-values.yaml")
        self.assertIn("site.imagePullPolicy=Never", command)
        self.assertIn("site.imageTag=local", command)
        self.assertIn("site.imageRepository=localhost/ostendorf-dev-site", command)

    def test_the_install_leaves_out_the_httproutes_that_the_cluster_cannot_hold(self) -> None:
        self.assertIn("httpRouteEnabled=false", chart_install.install_command("host-values.yaml"))

    def test_the_install_points_the_api_at_its_local_image(self) -> None:
        command = chart_install.install_command("api-values.yaml")
        self.assertIn("api.imagePullPolicy=Never", command)
        self.assertIn("api.imageRepository=localhost/ostendorf-dev-api", command)

    def test_the_secret_of_the_api_has_the_keys_of_the_chart_and_generated_values(self) -> None:
        manifest = json.loads(chart_install.secret_manifest())
        self.assertEqual(manifest["metadata"]["name"], chart_install.API_OBJECT)
        values = manifest["stringData"]
        self.assertEqual(
            sorted(values), ["challenge-key", "challenge-key-previous", "smtp-password"]
        )
        self.assertTrue(all(len(value) >= 32 for value in values.values()))
        self.assertNotEqual(manifest, json.loads(chart_install.secret_manifest()))

    def test_the_secret_reaches_kubectl_on_standard_input_and_is_never_printed(self) -> None:
        out = io.StringIO()
        with (
            contextlib.redirect_stdout(out),
            mock.patch.object(chart_install.subprocess, "run") as run,
        ):
            run.return_value = mock.Mock(returncode=0, stdout="", stderr="")
            chart_install.create_api_secret()
        applied = next(c for c in run.call_args_list if "input" in c.kwargs)
        values = json.loads(applied.kwargs["input"])["stringData"].values()
        self.assertEqual(len(values), 3)
        self.assertNotIn(applied.kwargs["input"], " ".join(applied.args[0]))
        for command in run.call_args_list:
            for value in values:
                self.assertNotIn(value, " ".join(command.args[0]))
        self.assertTrue(all(value not in out.getvalue() for value in values))

    def test_the_api_layout_asks_the_api_service_for_its_health_paths(self) -> None:
        for layout in ("api", "cvd"):
            _, expectations = chart_install.LAYOUTS[layout]
            paths = {e.path for e in expectations if e.target == "api"}
            self.assertEqual(paths, {"/healthz", "/readyz"}, layout)
        self.assertIn(":8080/healthz", chart_install.service_url("/healthz", "api"))
        self.assertTrue(
            chart_install.service_url("/", "api").startswith("http://site-ostendorf-dev-api.")
        )

    def test_the_cvd_secret_has_the_token_key(self) -> None:
        manifest = json.loads(chart_install.cvd_secret_manifest())
        self.assertEqual(manifest["metadata"]["name"], chart_install.CVD_OBJECT)
        self.assertEqual(list(manifest["stringData"]), ["token"])
        self.assertGreaterEqual(len(manifest["stringData"]["token"]), 32)

    def test_the_images_are_built_on_the_base_of_their_containerfiles(self) -> None:
        commands = chart_install.build_commands("podman")
        self.assertEqual(len(commands), 2)
        for command in commands:
            self.assertNotIn("--build-arg", command)
            self.assertEqual(command[-1], ".")


class Cluster(unittest.TestCase):
    def test_the_cluster_image_is_pinned_by_tag_and_digest(self) -> None:
        pattern = r"^docker\.io/rancher/k3s:v\d+\.\d+\.\d+-k3s\d+@sha256:[a-f0-9]{64}$"
        self.assertRegex(chart_install.K3S_IMAGE, pattern)

    def test_the_cluster_keeps_the_policy_controller_and_stays_on_the_loopback(self) -> None:
        command = chart_install.cluster_command("docker", 6500)
        self.assertIn("--privileged", command)
        self.assertIn("127.0.0.1:6500:6443", command)
        disabled = [command[i + 1] for i, c in enumerate(command) if c == "--disable"]
        self.assertIn("traefik", disabled)
        self.assertNotIn("--disable-network-policy", command)

    def test_the_install_waits_for_jobs_rolls_back_and_turns_the_policy_on(self) -> None:
        command = chart_install.install_command("host-values.yaml")
        for flag in ("--wait", "--wait-for-jobs", "--rollback-on-failure"):
            self.assertIn(flag, command)
        self.assertIn("networkPolicyEnabled=true", command)
        source = next(c for c in command if c.startswith("networkPolicyIngressFrom="))
        self.assertIn(chart_install.CLIENT_NAMESPACE, source)

    def test_the_test_image_is_the_pin_of_values_yaml(self) -> None:
        self.assertRegex(chart_install.test_image(), r"^[^:@\s]+:[^@\s]+@sha256:[a-f0-9]{64}$")

    def test_the_namespaces_differ(self) -> None:
        names = {
            chart_install.CLIENT_NAMESPACE,
            chart_install.OTHER_NAMESPACE,
            chart_install.NAMESPACE,
        }
        self.assertEqual(len(names), 3)

    def test_the_client_pods_use_the_test_image(self) -> None:
        commands = chart_install.client_pod_commands("ns")
        self.assertTrue(any(chart_install.test_image() in c for c in commands))
        joined = [" ".join(c) for c in commands]
        account = next(i for i, c in enumerate(joined) if "serviceaccount/default" in c)
        run_pod = next(i for i, c in enumerate(joined) if " run client " in c)
        self.assertLess(account, run_pod)
        self.assertTrue(all("ns" in c for c in commands))


class Retry(unittest.TestCase):
    def test_a_command_with_output_passes(self) -> None:
        self.assertEqual(chart_install.retry(["echo", "node"], timeout=0).strip(), "node")

    def test_a_command_that_succeeds_without_output_does_not_pass(self) -> None:
        with self.assertRaises(RuntimeError):
            chart_install.retry(["true"], timeout=0)

    def test_a_failing_command_raises_after_the_timeout(self) -> None:
        with self.assertRaises(RuntimeError):
            chart_install.retry(["false"], timeout=0)


class Missing(unittest.TestCase):
    def test_an_answer_without_the_text_is_reported(self) -> None:
        expectation = chart_install.Expectation("/x", "https://example.com/x")
        self.assertEqual(len(chart_install.missing([expectation], {expectation: "nothing"})), 1)
        self.assertEqual(
            chart_install.missing([expectation], {expectation: "see https://example.com/x"}), []
        )
        self.assertEqual(len(chart_install.missing([expectation], {})), 1)


if __name__ == "__main__":
    unittest.main()
