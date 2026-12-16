import socket
import unittest
from unittest.mock import patch, MagicMock

from api.lib.aeo_public import public_site, resolve, website


class PublicTests(unittest.TestCase):
    def test_normalize(self):
        self.assertEqual(website(" Example.COM "), "https://example.com/")
        self.assertEqual(website("http://example.com/café?q=test#title"), "https://example.com/caf%C3%A9")

    def test_reject_invalid(self):
        for value in [None, "file:///abc", "localhost", "127.0.0.1", "[::1]",
                      "foo.internal", "example.com:8080", "user@example.com",
                      "https://foo.com\\@example.com", "foo.com\r\nHost: test", "foo..com"]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                website(value)

    @patch("socket.getaddrinfo")
    def test_reject_mixed_dns(self, dns):
        for bad in ["127.0.0.1", "169.254.169.254", "10.0.0.1", "100.64.0.1",
                    "::1", "fc00::1", "::ffff:127.0.0.1", "ff02::1", "64:ff9b::a00:1"]:
            dns.return_value = [(socket.AF_INET, 1, 6, "", (ip, 443)) for ip in ["8.8.8.8", bad]]
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                resolve("example.com")

    @patch("api.lib.aeo_public.resolve")
    @patch("api.lib.aeo_public.PublicConnection")
    def test_alias_and_policy(self, connection, resolve_host):
        def response(status, headers, data=b""):
            result = MagicMock(status=status, headers=headers)
            result.getheader.return_value = "identity"
            result.read.return_value = data
            return result

        conn = connection.return_value
        conn.getresponse.return_value.__enter__.side_effect = [
            response(301, {"Location": "https://www.example.com/robots.txt"}),
            response(200, {}, b"User-agent: OAI-SearchBot\nDisallow: /"),
            response(200, {"Content-Type": "text/html"}, b"<title>Test</title><body>Example</body>"),
        ]
        site = public_site("example.com/about")
        self.assertEqual(site["brand"], "www.example.com")
        self.assertEqual(resolve_host.call_count, 2)
        self.assertEqual([c.args[1] for c in conn.request.call_args_list],
                         ["/robots.txt", "/robots.txt", "/about"])
        page = site["pages"][0]
        self.assertEqual(page["title"], "Test")
        self.assertFalse(page["robots_allows"]["OAI-SearchBot"])

    @patch("api.lib.aeo_public.audit_page")
    def test_stop_external_redirect(self, check):
        check.return_value = {"redirect_location": "https://other.example/",
                              "robots_allows": {"OAI-SearchBot": True}}
        public_site("example.com")
        check.assert_called_once_with("https://example.com/")
