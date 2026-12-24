"""Public HTTPS audits with a validated, pinned destination."""
from http.client import HTTPSConnection, HTTPException
from ipaddress import ip_address, ip_network
import re
import socket
from urllib.parse import quote, urljoin, urlsplit

from api.lib.aeo_discovery import discover
from api.lib.aeo_core import AUDITOR, LIMIT, audit

INVALID = "Enter a public website such as example.com or https://example.com/about."
LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
SPECIAL = tuple(map(ip_network, ("64:ff9b::/96", "64:ff9b:1::/48", "2002::/16",
                                 "2001::/23", "192.0.0.0/24", "168.63.129.16/32")))


def website(value):
    if not isinstance(value, str) or not 0 < len(value) <= 2048:
        raise ValueError(INVALID)
    value = value.strip()
    if re.search(r"[\s\\\x00-\x1f\x7f]", value):
        raise ValueError(INVALID)
    try:
        u = urlsplit(value if "://" in value else "https://" + value)
        host = (u.hostname or "").encode("idna").decode().lower().rstrip(".")
        labels = host.split(".")
        if (u.scheme not in ("http", "https") or "@" in u.netloc or ":" in u.netloc
                or len(host) > 253 or len(labels) < 2 or not (labels[-1].isalpha() or labels[-1].startswith("xn--"))
                or any(not LABEL.fullmatch(label) for label in labels)
                or labels[-1] in ("localhost", "local", "internal", "home", "arpa", "onion")):
            raise ValueError
    except ValueError:
        raise ValueError(INVALID) from None
    path = quote(u.path or "/", safe="/%:@!$&'()*+,;=-._~")
    return "https://" + host + path


def resolve(host):
    addresses = socket.getaddrinfo(host + ".", 443, type=socket.SOCK_STREAM)
    for family, _, _, _, addr in addresses:
        ip = ip_address(addr[0])
        if (not ip.is_global or ip.is_multicast or ip.is_reserved
                or getattr(ip, "ipv4_mapped", None) or any(ip in net for net in SPECIAL)):
            raise ValueError(INVALID)
    return sorted(addresses, key=lambda item: item[0] != socket.AF_INET)[0]


class PublicConnection(HTTPSConnection):
    def __init__(self, host, destination):
        super().__init__(host, timeout=6)
        self.destination = destination

    def connect(self):
        # No second DNS lookup. Keep the original host for TLS verification and HTTP.
        family, kind, proto, _, address = self.destination
        with socket.socket(family, kind, proto) as sock:
            sock.settimeout(self.timeout)
            sock.connect(address)
            self.sock = self._context.wrap_socket(sock, server_hostname=self.host)


def audit_page(url, topic=None):
    host = urlsplit(url).hostname
    destination = resolve(host)

    def validate(target):
        parsed = urlsplit(target)
        if parsed.netloc != host or target != website(target):
            raise ValueError(INVALID)
        return parsed

    def fetch(target):
        path = validate(target).path
        conn = PublicConnection(host, destination)
        try:
            conn.request("GET", path, headers={"User-Agent": AUDITOR + "/0.1",
                                               "Accept-Encoding": "identity"})
            with conn.getresponse() as response:
                if response.getheader("Content-Encoding", "identity").lower() != "identity":
                    return 0, {}, b"", False, "Unsupported compression"
                data = response.read(LIMIT + 1) if response.status == 200 else b""
                return response.status, response.headers, data[:LIMIT], len(data) > LIMIT, ""
        except (OSError, HTTPException) as exc:
            return 0, {}, b"", False, type(exc).__name__
        finally:
            conn.close()

    policy = fetch("https://" + host + "/robots.txt")

    def cached(target):
        return policy if validate(target).path == "/robots.txt" else fetch(target)

    page = audit({"pages": [url]}, cached, validate, allow_html_fallback=True)[0]
    links = page.pop("_links", [])
    if topic:
        page["_coverage"] = discover(page, topic, links, policy[2], cached, validate)
    return page


def public_site(value, *, include_excerpt=False, topic=None):
    url = website(value)
    # Allow common www and trailing slash redirects. Recheck policy at each destination.
    visited = set()
    earlier_issues = []
    for attempt in range(3):
        visited.add(url)
        page = audit_page(url, topic) if topic else audit_page(url)
        host = urlsplit(url).hostname
        location = page.get("redirect_location") or page.get("robots_redirect")
        if not location or attempt == 2:
            break
        try:
            base = urljoin(url, "/robots.txt") if page.get("robots_redirect") else url
            target = website(urljoin(base, location))
        except ValueError:
            break
        alias = urlsplit(target).hostname
        if alias.removeprefix("www.") != host.removeprefix("www."):
            break
        if page.get("robots_redirect"):
            if urlsplit(target).path != "/robots.txt":
                break
            target = "https://" + alias + urlsplit(url).path
        if target in visited:
            break
        if page.get("robots_url") and not page.get("robots_redirect"):
            earlier_issues.append({"url": page["robots_url"], "advice": page["notes"][0]})
        url = target

    if not include_excerpt:
        page.pop("_excerpt", None)
    if earlier_issues:
        page["earlier_robots_issues"] = earlier_issues
    page["partial"] = bool(earlier_issues or page.get("robots_url") or "title" not in page)
    if page["robots_allows"]["OAI-SearchBot"] is False:
        page["notes"].append("OAI-SearchBot is blocked. Review this rule if you want ChatGPT search access.")
    if "title" in page and not page["meta_description"]:
        page["notes"].append("Add a short description that explains what this page offers.")
    return {"brand": host, "pages": [page]}
