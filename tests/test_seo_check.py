# SPDX-License-Identifier: Apache-2.0
"""Tests of the search engine checks, on pages written for the test."""

import struct
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import seo_check  # noqa: E402

BASE = "https://example.com/docs"
URL = BASE + "/guides/x"


def page_html(**changes: str) -> str:
    parts = {
        "lang": "en-US",
        "title": "A page",
        "description": '<meta name="description" content="About the page">',
        "canonical": f'<link rel="canonical" href="{URL}">',
        "alternates": "".join(
            f'<link rel="alternate" hreflang="{code}" href="{BASE}/{code}/guides/x">'
            for code in ("en-US", "de-DE", "x-default")
        ),
        "og": "".join(
            f'<meta property="{key}" content="https://example.com/og.png">'
            for key in ("og:title", "og:description", "og:image", "og:url", "og:type")
        )
        + '<meta name="twitter:card" content="summary_large_image">',
        "body": "<h1>Page</h1>",
        **changes,
    }
    return (
        f'<html lang="{parts["lang"]}"><head><title>{parts["title"]}</title>{parts["description"]}'
        f"{parts['canonical']}{parts['alternates']}{parts['og']}</head><body>{parts['body']}</body></html>"
    )


def findings(**changes: str) -> list[str]:
    page = seo_check.parse_page(page_html(**changes))
    return seo_check.check_page(page, URL, "/docs", seo_check.LOCALES)


class CheckPage(unittest.TestCase):
    def test_a_complete_page_has_no_finding(self) -> None:
        self.assertEqual(findings(), [])

    def test_a_missing_title_is_found(self) -> None:
        self.assertIn("no title", findings(title=""))

    def test_a_missing_description_is_found(self) -> None:
        self.assertIn("no description", findings(description=""))

    def test_two_h1_are_found(self) -> None:
        self.assertIn("2 h1 elements, want 1", findings(body="<h1>A</h1><h1>B</h1>"))

    def test_a_canonical_link_to_another_page_is_found(self) -> None:
        other = '<link rel="canonical" href="https://example.com/other">'
        self.assertTrue(any("canonical link is" in item for item in findings(canonical=other)))

    def test_a_missing_alternate_is_found(self) -> None:
        only_english = '<link rel="alternate" hreflang="en-US" href="https://example.com/docs/x">'
        result = findings(alternates=only_english)
        self.assertIn("no alternate link for de-DE", result)
        self.assertIn("no alternate link for x-default", result)

    def test_an_alternate_outside_the_base_path_is_found(self) -> None:
        wrong = "".join(
            f'<link rel="alternate" hreflang="{code}" href="https://example.com/{code}">'
            for code in ("en-US", "de-DE", "x-default")
        )
        self.assertTrue(any("want it below" in item for item in findings(alternates=wrong)))

    def test_a_preview_picture_on_another_origin_is_found(self) -> None:
        other = (
            '<meta property="og:image" content="https://cdn.example.org/og.png">'
            '<meta property="og:title" content="t"><meta property="og:description" content="d">'
            '<meta property="og:url" content="u"><meta property="og:type" content="website">'
            '<meta name="twitter:card" content="summary">'
        )
        self.assertTrue(any("not on the origin" in item for item in findings(og=other)))

    def test_structured_data_must_be_json(self) -> None:
        bad = '<script type="application/ld+json">{nope</script>'
        self.assertIn("the structured data is no JSON", findings(body="<h1>x</h1>" + bad))


class Helpers(unittest.TestCase):
    def test_reads_the_addresses_of_a_sitemap(self) -> None:
        text = (
            "<urlset><url><loc>https://a/x</loc></url><url><loc> https://a/y </loc></url></urlset>"
        )
        self.assertEqual(seo_check.parse_sitemap(text), ["https://a/x", "https://a/y"])

    def test_reads_the_size_of_a_png(self) -> None:
        header = (
            b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", 1200, 630)
        )
        self.assertEqual(seo_check.png_size(header), (1200, 630))
        self.assertIsNone(seo_check.png_size(b"GIF89a" + bytes(30)))

    def test_titles_must_differ(self) -> None:
        result = seo_check.check_unique_titles(
            {"https://a/1": "Same", "https://a/2": "Same", "https://a/3": "Other"}
        )
        self.assertEqual(len(result), 1)
        self.assertIn("https://a/2", result[0])

    def test_the_language_of_an_address(self) -> None:
        self.assertEqual(seo_check.locale_of("https://a/docs/de-DE/x", "/docs"), "de-DE")
        self.assertEqual(seo_check.locale_of("https://a/docs/x", "/docs"), "en-US")


GIF = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"


class CheckSite(unittest.TestCase):
    def setUp(self) -> None:
        self.requests: list[str] = []
        self.types: dict[str, str] = {}

    def homes(self, base: str, english: str, german: str | None = None) -> list[str]:
        root = "https://example.com" + base
        sitemap = root + "/sitemap.xml"
        files = {
            root + "/robots.txt": (200, f"Sitemap: {sitemap}".encode()),
            root + "/og.png": (200, b""),
            **{url: (200, b"") for url in self.types},
        }
        locations = ""
        for path, images in [("/en-US", english), ("/de-DE/", german)]:
            if images is None:
                continue
            url = root + path
            locations += f"<loc>{url}</loc>"
            html = (
                page_html(
                    lang=path.strip("/"),
                    title=path,
                    canonical=f'<link rel="canonical" href="{url}">',
                    body="<h1>Home</h1>" + images,
                )
                .replace(BASE, root)
                .replace("https://example.com/og.png", root + "/og.png")
            )
            files[url] = (200, html.encode())
        files[sitemap] = (200, f"<urlset>{locations}</urlset>".encode())
        return seo_check.check_site(
            "s", "https://example.com", base, "/sitemap.xml", get=self.serve(files)
        )

    def test_home_images_in_both_layouts(self) -> None:
        for base in ("", "/site"):
            with self.subTest(base=base):
                self.requests.clear()
                root = "https://example.com" + base
                self.types = {
                    root + "/logos/kubernetes.svg": "image/svg+xml",
                    root + "/small.webp": "image/webp",
                    root + "/large.webp": "image/webp",
                    root + "/de-DE/local.png": "image/png",
                }
                logo = f'<img src="{base}/logos/kubernetes.svg">'
                english = (
                    '<picture><source srcset="small.webp 320w, large.webp 640w">'
                    f'<img src="logos/kubernetes.svg" srcset="{GIF}"></picture>'
                    '<video><source srcset="ignored.mp4"></video>'
                )
                german = logo + f'<img src="{GIF}" srcset="{GIF} 1x, local.png 2x">'
                self.assertEqual(self.homes(base, english, german), [])
                self.assertCountEqual(
                    self.requests,
                    [
                        root + "/robots.txt",
                        root + "/sitemap.xml",
                        root + "/en-US",
                        root + "/de-DE/",
                        root + "/og.png",
                        *self.types,
                    ],
                )

    def test_home_images_share_the_preview_request(self) -> None:
        preview = "https://example.com/site/og.png"
        self.types[preview] = "text/html"
        image = '<img src="/site/og.png">'
        result = self.homes("/site", image, image)
        self.assertEqual(self.requests.count(preview), 1)
        self.assertIn(f"s: the preview picture {preview} answers 200", result)
        for path in ("/en-US", "/de-DE/"):
            self.assertIn(
                f"s: https://example.com/site{path}: image {preview} answers 200 "
                "with Content-Type text/html",
                result,
            )

    def test_missing_base_reaches_the_server(self) -> None:
        logo = "/logos/kubernetes.svg"
        self.types["https://example.com/site" + logo] = "image/svg+xml"
        result = self.homes("/site", f'<img src="{logo}">', f'<img src="/site{logo}">')
        self.assertIn("https://example.com" + logo, self.requests)
        self.assertEqual(
            result,
            [
                "s: https://example.com/site/en-US: image https://example.com/logos/kubernetes.svg "
                "answers 404 with Content-Type text/html"
            ],
        )

    def test_html_fallback_and_broken_responsive_candidate(self) -> None:
        self.types["https://example.com/fallback.svg"] = "text/html"
        result = self.homes(
            "",
            '<img src="fallback.svg" srcset="fallback.svg 1x, lost.png 2x">',
            '<img src="/fallback.svg">',
        )
        self.assertEqual(len(result), 3)
        for path in ("/en-US", "/de-DE/"):
            self.assertIn(
                f"s: https://example.com{path}: image https://example.com/fallback.svg "
                "answers 200 with Content-Type text/html",
                result,
            )
        self.assertTrue(any("lost.png answers 404" in item for item in result))

    def test_missing_home_and_no_requestable_images(self) -> None:
        result = self.homes("/site", f'<img src="{GIF}"><svg></svg>')
        self.assertIn("s: https://example.com/site/en-US: no requestable images", result)
        self.assertIn("s: missing home page https://example.com/site/de-DE", result)

    def test_external_image_is_reported_without_a_request(self) -> None:
        result = self.homes("", '<img src="//example.com.other/logo.svg">')
        self.assertNotIn("https://example.com.other/logo.svg", self.requests)
        self.assertTrue(
            any("external image https://example.com.other/logo.svg" in item for item in result)
        )

    def serve(self, files: dict[str, tuple[int, bytes]]) -> seo_check.Fetch:
        def get(url: str) -> tuple[int, dict[str, str], bytes]:
            self.requests.append(url)
            status, body = files.get(url, (404, b""))
            default = "image/png" if url.endswith("/og.png") else "text/html"
            return status, {"Content-Type": self.types.get(url, default)}, body

        return get

    def test_a_site_whose_robots_names_no_sitemap_fails(self) -> None:
        get = self.serve({"https://a/robots.txt": (200, b"User-agent: *\n")})
        result = seo_check.check_site("s", "https://a", "", "/sitemap.xml", get=get)
        self.assertTrue(any("does not name" in item for item in result))

    def test_a_listed_page_that_answers_404_fails(self) -> None:
        get = self.serve(
            {
                "https://a/robots.txt": (200, b"Sitemap: https://a/sitemap.xml\n"),
                "https://a/sitemap.xml": (
                    200,
                    b"<urlset><url><loc>https://a/en-US</loc></url></urlset>",
                ),
            }
        )
        result = seo_check.check_site("s", "https://a", "", "/sitemap.xml", get=get)
        self.assertIn("s: https://a/en-US answers 404", result)

    def test_a_missing_extra_sitemap_in_robots_fails(self) -> None:
        get = self.serve(
            {
                "https://a/robots.txt": (200, b"Sitemap: https://a/sitemap.xml\n"),
                "https://a/sitemap.xml": (200, b"<urlset></urlset>"),
            }
        )
        result = seo_check.check_site(
            "s", "https://a", "", "/sitemap.xml", ["https://a/docs/sitemap_index.xml"], get=get
        )
        self.assertTrue(any("robots.txt does not name https://a/docs" in item for item in result))


if __name__ == "__main__":
    unittest.main()
