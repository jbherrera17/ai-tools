from email.message import Message
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from audit import AUDITOR, audit, robot_rules, robots_allows, reviewed_prompts, safe_url

URL = "https://synergiai.io/"
SITE = {"pages": [URL]}


class AuditTests(unittest.TestCase):
    def test_specific_groups_override_wildcard_combine_and_allow_ties(self):
        rules = robot_rules("""User-agent: *
Disallow: /
User-agent: Googlebot
Disallow: /x*
Allow: /xy$
User-agent: googlebot
Disallow: /exact
Allow: /exact
""")
        self.assertTrue(robots_allows(rules, "Googlebot", "/xy"))
        self.assertFalse(robots_allows(rules, "Googlebot", "/xy/more"))
        self.assertTrue(robots_allows(rules, "Googlebot", "/exact"))
        self.assertTrue(robots_allows(rules, "Googlebot", "/"))
        self.assertFalse(robots_allows(rules, "OAI-SearchBot", "/"))
        self.assertFalse(robots_allows(rules, AUDITOR, "/"))

    def test_reports_effective_rule_for_each_crawler(self):
        def fetch(url):
            if url.endswith("robots.txt"):
                return 200, {}, b"User-agent: *\nAllow: /\nUser-agent: OAI-SearchBot\nDisallow: /", False, ""
            return 200, {"Content-Type": "text/html"}, b"<body>Text</body>", False, ""
        result = audit(SITE, fetch)[0]
        self.assertEqual(result["robots_rules"]["OAI-SearchBot"], "Disallow: /")
        self.assertEqual(result["robots_rules"]["bingbot"], "Allow: /")

    def test_literal_query_and_normalized_octets(self):
        groups = robot_rules("User-agent: *\nDisallow: /te%73t$" +
                             "\nDisallow: /search?q=hi\nDisallow: /x%2Fz")
        self.assertFalse(robots_allows(groups, "bingbot", "/test"))
        self.assertTrue(robots_allows(groups, "bingbot", "/test2"))
        self.assertTrue(robots_allows(groups, "bingbot", "/searchxq=hi"))
        self.assertFalse(robots_allows(groups, "bingbot", "/search?q=hi"))
        self.assertTrue(robots_allows(groups, "bingbot", "/x/z"))

    def test_url_scope(self):
        for url in ("http://synergiai.io/", "https://synergiai.io.evil.test/",
                    "https://synergiai.io@evil.test/", "https://synergiai.io:443/",
                    "https://127.0.0.1/", URL + "?x=1", URL + "#x"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                safe_url(url)

    def test_unavailable_robots_stops_page(self):
        for status in (0, 301, 403, 503):
            calls = []
            def fetch(url):
                calls.append(url)
                return status, {}, b"", False, ""
            result = audit(SITE, fetch)[0]
            self.assertEqual(calls, [URL + "robots.txt"])
            self.assertIsNone(result["robots_allows"]["Googlebot"])
            self.assertIsNone(result["status"])

    def test_html_robots_is_not_mistaken_for_permission(self):
        def fetch(url):
            self.assertEqual(url, URL + "robots.txt")
            return 200, {"Content-Type": "text/html"}, b"\xef\xbb\xbf  <html>fallback</html>", False, ""
        row = audit(SITE, fetch)[0]
        self.assertEqual(row["robots_kind"], "HTML instead of robots text")
        self.assertIsNone(row["status"])
        self.assertIsNone(row["robots_allows"]["OAI-SearchBot"])

    def test_partial_html_result_keeps_permissions_unknown(self):
        def fetch(url):
            data = (b"<html>Homepage</html>" if url.endswith("robots.txt") else
                    b"<title>Public</title><body><h1>Welcome</h1>Home</body>")
            return 200, {"Content-Type": "text/html"}, data, False, ""
        row = audit(SITE, fetch, allow_html_fallback=True)[0]
        self.assertEqual(row["title"], "Public")
        self.assertEqual(row["visible_words"], 2)
        self.assertEqual(row["robots_url"], URL + "robots.txt")
        self.assertTrue(all(v is None for v in row["robots_allows"].values()))
        self.assertIn("text/plain", row["notes"][0])

    def test_fallback_does_not_override_rules_or_errors(self):
        for status, mime, body, truncated, advice in [
                (200, "text/html", b"User-agent: *\nDisallow: /", False, "text/plain"),
                (200, "text/plain", b"User-agent: *\nDisallow: /", False, "blocking"),
                (200, "text/html", b"<html>", True, "768 KiB"),
                (403, "", b"", False, "firewall"),
                (429, "", b"", False, "rate limits"),
                (503, "", b"", False, "server"),
                (0, "", b"", False, "HTTPS")]:
            with self.subTest(status=status, advice=advice):
                def fetch(url):
                    self.assertEqual(url, URL + "robots.txt")
                    return status, {"Content-Type": mime}, body, truncated, ""
                row = audit(SITE, fetch, allow_html_fallback=True)[0]
                self.assertIsNone(row["status"])
                self.assertIn(advice, row["notes"][0])

    def test_disallow_prevents_visit_with_auditor(self):
        def fetch(url):
            self.assertEqual(url, URL + "robots.txt")
            return 200, {}, b"User-agent: *\nDisallow: /", False, ""
        self.assertIsNone(audit(SITE, fetch)[0]["status"])

    def test_redirect_is_only_reported(self):
        calls = []
        def fetch(url):
            calls.append(url)
            return ((404, {}, b"", False, "") if url.endswith("robots.txt") else
                    (308, {"Location":"https://evil.test/"}, b"", False, ""))
        row = audit(SITE, fetch)[0]
        self.assertEqual(calls, [URL + "robots.txt", URL])
        self.assertEqual(row["redirect_location"], "https://evil.test/")

    def test_parses_initial_html_and_headers(self):
        def fetch(url):
            if url.endswith("robots.txt"):
                return 404, {}, b"", False, ""
            headers = Message()
            headers["Content-Type"] = "text/html; charset=utf-8"
            headers["X-Robots-Tag"] = "googlebot: noindex"
            headers["X-Robots-Tag"] = "bingbot: nosnippet"
            return 200, headers, b"""<head><title>Sample title</title>
<link rel="canonical" href="/example"><meta name="description" content="Some description">
<meta name="oai-searchbot" content="noindex"></head><body><h1>Visible</h1>
<script>hidden code</script><template>hidden template</template> text here</body>""", False, ""
        row = audit(SITE, fetch)[0]
        self.assertEqual(row["visible_words"], 3)
        self.assertEqual(row["canonicals"], [URL + "example"])
        self.assertEqual(row["directive_signals"], ["noindex", "nosnippet"])
        self.assertTrue(row["meta_description"])
        self.assertEqual(row["h1"], ["Visible"])

    def test_observation_denominators_and_grouping(self):
        prompts = [{"id":"one", "brand":"brand", "mode":"discovery"},
                   {"id":"two", "brand":"brand", "mode":"branded"}]
        columns = "run_id,prompt_id,platform,surface,locale,status,mentioned,cited_owned_url,recommended,material_error\n"
        raw = ("baseline,one,ChatGPT,consumer,en-US,ok,yes,no,yes,no\n"
               "baseline,two,ChatGPT,consumer,en-US,error,,,,\n"
               "baseline,one,ChatGPT,api,en-US,ok,no,yes,no,no\n")
        with TemporaryDirectory() as directory:
            p = Path(directory) / "observed.csv"
            p.write_text(columns + raw)
            a, b, c = reviewed_prompts(p, prompts)
            self.assertEqual((a["surface"], a["owned_citations"]), ("api", 1))
            self.assertEqual((b["mode"], b["measured"], b["not_measured"]), ("branded", 0, 1))
            self.assertEqual((c["mode"], c["recommendations"]), ("discovery", 1))
            p.write_text(columns + raw + raw.splitlines()[0] + "\n")
            with self.assertRaises(ValueError):
                reviewed_prompts(p, prompts)


if __name__ == "__main__":
    unittest.main()
