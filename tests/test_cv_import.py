# SPDX-License-Identifier: Apache-2.0
"""Tests of the CV import, on small documents in a temporary folder."""

import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import cv_import  # noqa: E402


def document(language: str, **changes: object) -> dict[str, object]:
    value: dict[str, object] = {
        "schema_version": 1,
        "language": language,
        "experience": [{"id": "e"}],
        "education": [],
        "engagements": [],
        "skills": [{"id": "s", "category": "c"}],
        "skill_categories": [{"id": "c", "name": "C", "order": None}],
        "projects": [
            {
                "id": "p",
                "github_repo": "o/p",
                "languages": [{"name": "Go", "bytes": 1}],
                "latest_release": {"tag": "v1"},
            }
        ],
        "languages": [{"id": "l"}],
        "contact": {
            "email": "someone@example.test",
            "address": {"street": "Example Street 1", "city": "Aachen"},
            "profiles": [],
        },
        "references": [{"id": "r", "name": "Someone"}],
        "volunteering": [{"id": "v"}],
        "tools": [],
    }
    value.update(changes)
    return value


class CvImportTest(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.source = Path(self.temp.name) / "source"
        self.target = Path(self.temp.name) / "target"
        self.source.mkdir()

    def write(self, language: str, value: object) -> None:
        (self.source / f"cv.{language}.json").write_text(json.dumps(value), encoding="utf-8")

    def run_main(self) -> int:
        with contextlib.redirect_stderr(io.StringIO()), contextlib.redirect_stdout(io.StringIO()):
            return cv_import.main([str(self.source)], self.target)

    def test_keeps_and_drops_the_right_keys(self) -> None:
        self.write("de", document("de"))
        self.write("en", document("en"))
        self.assertEqual(self.run_main(), 0)
        result = json.loads((self.target / "cv.en.json").read_text(encoding="utf-8"))
        self.assertEqual(sorted(result), sorted([*cv_import.KEPT, "contact"]))
        self.assertEqual(result["projects"], [{"id": "p", "github_repo": "o/p"}])
        self.assertEqual(result["language"], "en")

    def test_keeps_only_the_city_of_the_contact_data(self) -> None:
        self.write("de", document("de"))
        self.write("en", document("en"))
        self.run_main()
        for language in cv_import.LANGUAGES:
            text = (self.target / f"cv.{language}.json").read_text(encoding="utf-8")
            self.assertEqual(json.loads(text)["contact"], {"address": {"city": "Aachen"}})
            self.assertNotIn("Example Street", text)
            self.assertNotIn("someone@example.test", text)

    def test_fails_without_a_city_and_writes_nothing(self) -> None:
        self.write("de", document("de"))
        self.write("en", document("en", contact={"address": {"street": "Example Street 1"}}))
        self.assertEqual(self.run_main(), 1)
        self.assertFalse(self.target.exists())

    def test_output_is_sorted_indented_and_ends_with_a_newline(self) -> None:
        self.write("de", document("de"))
        self.write("en", document("en"))
        self.run_main()
        text = (self.target / "cv.de.json").read_text(encoding="utf-8")
        self.assertTrue(text.endswith("}\n"))
        self.assertIn('\n  "contact"', text)
        keys = list(json.loads(text))
        self.assertEqual(keys, sorted(keys))

    def test_runs_twice_with_the_same_result(self) -> None:
        self.write("de", document("de"))
        self.write("en", document("en"))
        self.run_main()
        first = (self.target / "cv.de.json").read_text(encoding="utf-8")
        self.run_main()
        self.assertEqual((self.target / "cv.de.json").read_text(encoding="utf-8"), first)

    def test_fails_on_a_wrong_schema_version_and_writes_nothing(self) -> None:
        self.write("de", document("de"))
        self.write("en", document("en", schema_version=2))
        self.assertEqual(self.run_main(), 1)
        self.assertFalse(self.target.exists())

    def test_fails_on_a_wrong_language_and_writes_nothing(self) -> None:
        self.write("de", document("de"))
        self.write("en", document("de"))
        self.assertEqual(self.run_main(), 1)
        self.assertFalse(self.target.exists())

    def test_fails_on_a_missing_file_and_writes_nothing(self) -> None:
        self.write("de", document("de"))
        self.assertEqual(self.run_main(), 1)
        self.assertFalse(self.target.exists())

    def test_fails_on_a_missing_section(self) -> None:
        broken = document("en")
        del broken["skills"]
        self.write("de", document("de"))
        self.write("en", broken)
        self.assertEqual(self.run_main(), 1)
        self.assertFalse(self.target.exists())

    def test_fails_on_the_wrong_number_of_arguments(self) -> None:
        with contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(cv_import.main([], self.target), 2)


if __name__ == "__main__":
    unittest.main()
