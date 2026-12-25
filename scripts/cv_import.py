# SPDX-License-Identifier: Apache-2.0
"""Copies the website data of the CV into the site.

The project ostendorf-cloud/cv writes `cv.de.json` and `cv.en.json` with
`cv render json --dir data --out <dir>`. This script reads that folder and writes the part the
site shows to `apps/site/data/cv/`. The site reads the files at build time, so nothing is requested
from another service.

Kept: schema_version, language, experience, education, engagements, skills, skill_categories,
projects and languages. Of `contact` only `contact.address.city` is kept, so neither the street nor
a mail address reaches this repository. A project loses its `languages` and `latest_release`.
Everything else is dropped, among it `references`, so no name of another person arrives.

Nothing is written when a file is missing, schema_version is not 1 or language does not match the
file name.

Usage:
    python scripts/cv_import.py <folder with cv.de.json and cv.en.json>
"""

from __future__ import annotations

import json
import sys
from collections.abc import Sequence
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGET = ROOT / "apps" / "site" / "data" / "cv"
LANGUAGES = ("de", "en")
SCHEMA_VERSION = 1
KEPT = (
    "schema_version",
    "language",
    "experience",
    "education",
    "engagements",
    "skills",
    "skill_categories",
    "projects",
    "languages",
)
DROPPED_PROJECT_KEYS = ("languages", "latest_release")


class ImportFailed(Exception):
    """The data cannot be imported."""


def reduce(language: str, document: object) -> dict[str, object]:
    """Returns the part of one document that the site shows."""
    name = f"cv.{language}.json"
    if not isinstance(document, dict):
        raise ImportFailed(f"{name}: the document is not an object")
    if document.get("schema_version") != SCHEMA_VERSION:
        found = document.get("schema_version")
        raise ImportFailed(f"{name}: schema_version is {found!r}, expected {SCHEMA_VERSION}")
    if document.get("language") != language:
        found = document.get("language")
        raise ImportFailed(f"{name}: language is {found!r}, expected {language!r}")
    missing = [key for key in (*KEPT, "contact") if key not in document]
    if missing:
        raise ImportFailed(f"{name}: missing {', '.join(missing)}")
    kept = {key: document[key] for key in KEPT}
    kept["contact"] = {"address": {"city": city(name, document["contact"])}}
    projects = kept["projects"]
    if not isinstance(projects, list):
        raise ImportFailed(f"{name}: projects is not a list")
    kept["projects"] = [
        {key: value for key, value in project.items() if key not in DROPPED_PROJECT_KEYS}
        for project in projects
    ]
    return kept


def city(name: str, contact: object) -> str:
    """Returns contact.address.city, the only part of the contact data that the site keeps."""
    address = contact.get("address") if isinstance(contact, dict) else None
    value = address.get("city") if isinstance(address, dict) else None
    if not isinstance(value, str) or not value:
        raise ImportFailed(f"{name}: contact.address.city is missing")
    return value


def render(document: dict[str, object]) -> str:
    """Sorted, indented JSON with a final newline, so a diff shows real changes only."""
    return json.dumps(document, indent=2, sort_keys=True, ensure_ascii=False) + "\n"


def read_all(source: Path) -> dict[str, str]:
    """Returns the text of every output file, or raises before anything is written."""
    texts = {}
    for language in LANGUAGES:
        path = source / f"cv.{language}.json"
        if not path.is_file():
            raise ImportFailed(f"{path} not found")
        try:
            document = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as error:
            raise ImportFailed(f"{path.name}: not valid JSON: {error}") from error
        texts[f"cv.{language}.json"] = render(reduce(language, document))
    return texts


def main(argv: Sequence[str], target: Path = TARGET) -> int:
    if len(argv) != 1:
        print("usage: cv_import.py <folder with cv.de.json and cv.en.json>", file=sys.stderr)
        return 2
    try:
        texts = read_all(Path(argv[0]))
    except ImportFailed as error:
        print(f"cv_import: {error}", file=sys.stderr)
        return 1
    target.mkdir(parents=True, exist_ok=True)
    for name, text in texts.items():
        (target / name).write_text(text, encoding="utf-8")
        print(f"wrote {name}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
