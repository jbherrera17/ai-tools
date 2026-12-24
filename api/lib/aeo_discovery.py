"""Bounded same-origin sampling for the confirmed benchmark topic."""
from concurrent.futures import ThreadPoolExecutor
import re
from urllib.parse import urljoin, urlsplit, unquote
from xml.etree import ElementTree

from api.lib.aeo_core import AUDITOR, audit, robot_rules, robots_allows

SKIP = re.compile(r"(?i)/(?:api|admin|wp-admin|login|logout|sign-out|account|cart|checkout|unsubscribe|delete|privacy|terms|assets|static)\b")
OFFER = re.compile(r"\b(?:services?|solutions?|products?|consulting|advisory|programs?|pricing|workshops?)\b")
PROOF = re.compile(r"\b(?:examples?|case stud(?:y|ies)|portfolio|success stories|customer stories|work samples?)\b")


def discover(page, topic, links, policy, fetch, validate):
    result = {"status": "Skipped because the page or crawler policy was unavailable", "count": 0, "pages": []}
    if "title" not in page or page["robots_allows"][AUDITOR] is not True:
        return result
    base = page["page"]
    rules = policy.decode("utf-8-sig", errors="replace")
    groups = robot_rules(rules)

    # Bound repeated policy matching on sites with very large robots files.
    remaining = min(3500, 8000000 // max(1, len(policy)))

    def internal(value):
        nonlocal remaining
        if remaining <= 0:
            return None
        remaining -= 1
        try:
            if not value.strip() or len(value) > 700 or "?" in value or "\\" in value:
                return None
            url = urljoin(base, value).split("#")[0]
            path = validate(url).path
            if (len(url) > 700 or SKIP.search(unquote(path)) or re.search(r"(?i)%2[ef]|%5c|%25", path)
                    or not robots_allows(groups, AUDITOR, path)):
                return None
            return url
        except ValueError:
            return None

    def sitemap(url):
        status, _, data, truncated, _ = fetch(url)
        if status != 200 or truncated or b"\x00" in data or re.search(br"<!DOCTYPE|<!ENTITY", data, re.I):
            return None, []
        try:
            root = ElementTree.fromstring(data.decode("utf-8-sig"))
        except (ValueError, ElementTree.ParseError, LookupError):
            return None, []
        kind = root.tag.split("}")[-1]
        if kind not in ("urlset", "sitemapindex"):
            return None, []
        return kind, [u for loc in root.findall("./{*}*/{*}loc")[:1500]
                      if loc.text and (u := internal(loc.text.strip()))]

    maps = re.findall(r"(?im)^[ \t]*sitemap:[ \t]*(\S+)", rules)[:3] + ["/sitemap.xml"]
    candidates = list(dict.fromkeys(u for m in maps if (u := internal(m))))
    listed = set()
    result["status"] = "Sitemap unavailable or restricted. Checked links on the submitted page"
    for url in candidates[:2]:
        kind, entries = sitemap(url)
        if kind == "sitemapindex":
            children = sorted(entries, key=lambda x: not re.search("page|product|service", x))[:2]
            for child in children:
                child_kind, urls = sitemap(child)
                if child_kind == "urlset":
                    listed.update(urls)
            if not listed:
                break
        elif kind == "urlset":
            listed.update(entries)
        else:
            continue
        result.update(status="Sitemap index sampled" if kind == "sitemapindex" else "Sitemap reviewed",
                      sitemap=url, count=len(listed))
        break

    linked = {u for link in links if (u := internal(link))}
    terms = set(re.findall(r"\w{2,}", topic.lower())) - {"for", "and", "the", "in", "of", "to"}
    def rank(url):
        path = re.sub(r"[^\w]+|_", " ", unquote(urlsplit(url).path).lower())
        relevance = 5 * len(terms.intersection(path.split()))
        return (relevance + 4 * bool(OFFER.search(path)) + 4 * bool(PROOF.search(path))
                + (url in linked) + bool(re.search(r"\b(about|faq|speaking|book|contact)\b", path)))

    urls = sorted((u for u in listed | linked if u.rstrip("/") != base.rstrip("/")
                   and not re.search(r"(?i)\.(?!html?$|php$|aspx?$)\w+$", u) and rank(u)),
                  key=lambda u: (-rank(u), len(u), u))[:4]

    def inspect(url):
        try:
            row = audit({"pages": [url]}, fetch, validate, allow_html_fallback=True)[0]
        except (ValueError, AssertionError, RecursionError):
            return None
        text = row.get("_excerpt", "").strip()
        if not text or text == page.get("_excerpt"):
            return None
        heading = next(iter(row["h1"]), "")
        label = (row["title"] + " " + heading + " " + urlsplit(url).path.replace("-", " ")).lower()
        example = bool(PROOF.search(label) or re.search(r"worked example|fictional example|case study", text[:250], re.I))
        match = terms.intersection(re.findall(r"\w+", label))
        role = "example" if example else "offer" if OFFER.search(label) or len(match) >= 2 else "other"
        return {"url": url, "title": row["title"], "heading": heading, "role": role,
                "excerpt": text[:3000], "directives": row["directive_signals"]}

    with ThreadPoolExecutor(max_workers=4) as pool:
        result["pages"] = [p for p in pool.map(inspect, urls) if p]
    return result
