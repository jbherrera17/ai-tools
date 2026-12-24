from unittest import TestCase
from urllib.parse import urlsplit

from api.lib.aeo_discovery import discover
from api.lib.aeo_core import AUDITOR


class DiscoveryTests(TestCase):
    def run_sample(self, xml, links=(), allowed=True):
        base = "https://example.com/"
        page = {"page": base, "title": "Example", "robots_allows": {AUDITOR: allowed}}
        rules = b"User-agent: *\nDisallow: /private\nSitemap: https://example.com/index.xml"
        self.calls = []

        def validate(url):
            parsed = urlsplit(url)
            if parsed.scheme != "https" or parsed.netloc != "example.com":
                raise ValueError
            return parsed

        def fetch(url):
            path = validate(url).path
            self.calls.append(path)
            if path == "/robots.txt":
                return 200, {}, rules, False, ""
            if path.endswith(".xml"):
                return 200, {}, xml.get(path, b""), False, ""
            body = "Worked example for pricing" if "quote" in path else "Consulting for teams"
            return 200, {"Content-Type": "text/html"}, f"<body>{body}</body>".encode(), False, ""

        return discover(page, "AI consulting", links, rules, fetch, validate)

    def test_index_and_boundaries(self):
        result = self.run_sample({
            "/index.xml": b'<sitemapindex xmlns="urn:test"><sitemap><loc>https://example.com/pages.xml</loc></sitemap></sitemapindex>',
            "/pages.xml": b"""<urlset xmlns="urn:test">
            <url><loc>https://example.com/ai-consulting</loc></url>
            <url><loc>https://example.com/ai-consulting/quote</loc></url>
            <url><loc>https://example.com/private/consulting</loc></url>
            <url><loc>https://external.example/consulting</loc></url>
            <url><loc>https://example.com/consulting?delete=1</loc></url>
            </urlset>"""}, ["/ai-consulting#top", "/admin/services"])
        self.assertEqual(result["count"], 2)
        self.assertEqual([p["role"] for p in result["pages"]], ["offer", "example"])
        self.assertNotIn("/private/consulting", self.calls)
        self.assertEqual(self.calls.count("/ai-consulting"), 1)

    def test_link_fallback_and_limit(self):
        for xml in [b"<html>", b'<!DOCTYPE foo [<!ENTITY a "test">]><urlset/>']:
            result = self.run_sample({"/index.xml": xml}, ["/services/"+str(n) for n in range(8)])
            self.assertIn("unavailable", result["status"])
            self.assertEqual(len(result["pages"]), 4)

    def test_unknown_policy(self):
        self.run_sample({}, ["/services"], None)
        self.assertEqual(self.calls, [])
