#!/usr/bin/env python3
"""Read-only answer visibility audit. Standard library only."""
import argparse
import csv
from html.parser import HTMLParser
from http.client import HTTPException
import json
from pathlib import Path
import re
import sys
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from api.lib.aeo_panel import PANEL

BOTS = ("Googlebot", "bingbot", "OAI-SearchBot", "GPTBot")
AUDITOR = "AiToolsVisibilityAudit"
LIMIT = 768 * 1024
HOSTS = {"synergiai.io", "synergiai.com", "www.collaborativecapitalism.guide",
         "collaborativecapitalism.guide"}
TRUTH = {"yes": True, "no": False}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def safe_url(url):
    u = urlsplit(url)
    if (u.scheme != "https" or u.netloc not in HOSTS or u.fragment or u.query
            or not u.path.startswith("/")):
        raise ValueError(f"URL outside the prototype's approved HTTPS pages: {url}")
    return u


def request(url):
    safe_url(url)
    try:
        opener = build_opener(ProxyHandler({}), NoRedirect())
        with opener.open(Request(url, headers={"User-Agent": AUDITOR + "/0.1",
                                               "Accept-Encoding": "identity"}), timeout=8) as res:
            data = res.read(LIMIT + 1)
            return res.status, res.headers, data[:LIMIT], len(data) > LIMIT, ""
    except HTTPError as exc:
        with exc:
            return exc.code, exc.headers, b"", False, ""
    except (URLError, TimeoutError, OSError, HTTPException) as exc:
        return 0, {}, b"", False, type(exc).__name__


def robot_rules(source):
    """Parse common REP groups; no inference from Sitemap or Crawl-delay."""
    groups = []
    names, rules = [], []
    has_records = False
    for line in source.splitlines():
        key, sep, val = line.split("#", 1)[0].partition(":")
        if not sep:
            continue
        key, val = key.strip().lower(), val.strip()
        if key == "user-agent" and val:
            if has_records:
                groups.append((names, rules))
                names, rules, has_records = [], [], False
            names.append(val.lower())
        elif key in ("allow", "disallow") and names:
            has_records = True
            if val.startswith("/"):
                rules.append((key == "allow", val))
    if names:
        groups.append((names, rules))
    return groups


def normalized(path):
    # Decode percent-encoded unreserved ASCII only; reserved slashes stay escaped.
    def replace(m):
        char = chr(int(m[0][1:], 16))
        return char if char in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~" else m[0].upper()
    return re.sub(r"%[0-9a-fA-F]{2}", replace, path)


def robots_match(groups, agent, path):
    agent = agent.lower()
    selected = [rules for names, rules in groups if agent in names]
    if not selected:
        selected = [rules for names, rules in groups if "*" in names]
    # Match path prefixes and supported wildcard/end anchor; longest wins;
    # allow wins ties. Bound work to actual files and selected page paths.
    matches = []
    candidate = normalized(path)
    for rules in selected:
        for allow, raw in rules:
            token = normalized(raw)
            anchored = token.endswith("$")
            token = token[:-1] if anchored else token
            # A simple ordered wildcard search avoids recursive pattern matching.
            parts = token.split("*")
            last = parts.pop() if len(parts) > 1 else None
            first = parts.pop(0)
            if not candidate.startswith(first):
                continue
            remaining = candidate[len(first):]
            if last is None:
                matched = not anchored or not remaining
            else:
                matched = True
                if anchored and last:
                    matched = remaining.endswith(last)
                    remaining = remaining[:-len(last)]
                elif last:
                    parts.append(last)
                for part in parts:
                    offset = remaining.find(part)
                    if offset < 0:
                        matched = False
                        break
                    remaining = remaining[offset + len(part):]
            if matched:
                matches.append((len(token.replace("*", "").encode()), allow, raw))
    if not matches:
        return True, ""
    _, allow, rule = max(matches)
    return allow, ("Allow: " if allow else "Disallow: ") + rule[:180]


def robots_allows(groups, agent, path):
    return robots_match(groups, agent, path)[0]


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.content = {"title": [], "h1": [], "text": []}
        self.hidden = []
        self.in_title = self.in_h1 = self.in_body = False
        self.canonicals = []
        self.links = []
        self.directives = {}
        self.description = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("script", "style", "template", "noscript"):
            self.hidden.append(tag)
        if self.hidden:
            return
        if tag == "a" and a.get("href") and len(self.links) < 250:
            self.links.append(a["href"])
        if tag == "title":
            self.in_title = True
        if tag == "h1":
            self.in_h1 = True
            self.content["h1"].append([])
        if tag == "body":
            self.in_body = True
        if tag == "link" and "canonical" in (a.get("rel") or "").lower().split() and a.get("href"):
            self.canonicals.append(a["href"])
        if tag == "meta":
            key = (a.get("name") or "").lower()
            if key == "description":
                self.description |= bool((a.get("content") or "").strip())
            if key in ("robots", "googlebot", "bingbot", "oai-searchbot"):
                self.directives.setdefault(key, []).append(a.get("content") or "")

    def handle_endtag(self, tag):
        if self.hidden:
            if self.hidden[-1] == tag:
                self.hidden.pop()
            return
        if tag == "title":
            self.in_title = False
        if tag == "h1":
            self.in_h1 = False
        if tag == "body":
            self.in_body = False

    def handle_data(self, data):
        if self.hidden or not data.strip():
            return
        if self.in_title:
            self.content["title"].append(data.strip())
        if self.in_h1:
            self.content["h1"][-1].append(data.strip())
        if self.in_body:
            self.content["text"].append(data.strip())


def robots_advice(status, kind):
    if kind == "HTML instead of robots text":
        return ("Serve /robots.txt as a UTF-8 text/plain file with your intended crawler rules. "
                "Exclude this path from homepage rewrites and HTML challenge pages.")
    if kind == "response exceeds byte budget":
        return "Reduce /robots.txt to under 768 KiB by removing duplicate rules and comments."
    if status in (401, 403):
        return "Check whether authentication or a firewall prevents public access to /robots.txt."
    if status == 429:
        return "Wait before retrying. Check rate limits for /robots.txt if this persists."
    if 300 <= status < 400:
        return "Serve /robots.txt directly on this host or check the redirect destination for loops."
    if status >= 500:
        return "Check server and CDN logs for errors serving /robots.txt, then retry when service recovers."
    return "Check HTTPS connectivity and confirm /robots.txt returns a readable text file, then retry."


def audit(site, fetch=request, validate=safe_url, *, allow_html_fallback=False):
    cache = {}
    findings = []
    for url in site["pages"]:
        u = validate(url)
        origin = f"https://{u.netloc}"
        if origin not in cache:
            status, headers, content, truncated, error = fetch(origin + "/robots.txt")
            prefix = content.removeprefix(b"\xef\xbb\xbf").lstrip()[:1]
            mime = headers.get("Content-Type", "").lower()
            fallback = False
            if truncated:
                groups, robots_kind = None, "response exceeds byte budget"
            elif status == 200 and ("html" in mime or prefix == b"<"):
                groups, robots_kind = None, "HTML instead of robots text"
                # A homepage rewrite can return HTML with no policy. Never
                # override possible rules, even when served with the wrong MIME type.
                fallback = (allow_html_fallback and not re.search(
                    rb"(?i)\b(?:user-agent|disallow|allow)\s*:", content))
            elif status == 200:
                groups = robot_rules(content.decode("utf-8-sig", errors="replace"))
                robots_kind = "parsed rules" if groups else "no parsed rules"
            elif status in (404, 410):
                groups, robots_kind = [], "absent (no rules)"
            elif 300 <= status < 400:
                groups, robots_kind = None, "redirect not followed"
            else:
                groups, robots_kind = None, "unverified"
            cache[origin] = (status, groups, error, robots_kind, headers.get("Location", ""), fallback)
        status, groups, robots_error, robots_kind, robots_redirect, fallback = cache[origin]
        decisions = {name: (None, "") if groups is None else robots_match(groups, name, u.path)
                     for name in (*BOTS, AUDITOR)}
        policy = {name: decision[0] for name, decision in decisions.items()}
        row = {"page": url, "robots_status": status, "robots_error": robots_error,
               "robots_kind": robots_kind, "robots_redirect": robots_redirect,
               "robots_allows": policy, "robots_rules": {k: rule for k, (_, rule) in decisions.items() if rule},
               "status": None, "notes": []}
        findings.append(row)
        if policy[AUDITOR] is False:
            row["notes"].append("Page not fetched. Review the rule blocking AiToolsVisibilityAudit if unintended.")
            continue
        if policy[AUDITOR] is None:
            row["robots_url"] = origin + "/robots.txt"
            row["notes"].append(robots_advice(status, robots_kind))
            if not fallback:
                row["notes"].append("Page not fetched because the crawler policy could not be verified.")
                continue
        status, headers, content, truncated, error = fetch(url)
        row.update(status=status, error=error)
        if 300 <= status < 400:
            row["redirect_location"] = headers.get("Location", "")
            row["notes"].append("Redirect not followed; check the destination as a separate page.")
        if status != 200:
            if not 300 <= status < 400:
                row["notes"].append("Check that the page URL loads publicly over HTTPS and returns HTTP 200.")
            continue
        mime = headers.get("Content-Type", "").lower()
        if truncated or not ("text/html" in mime or "application/xhtml+xml" in mime):
            row["notes"].append("HTML checks skipped: response is non-HTML or exceeds the byte budget.")
            continue
        metadata = Page()
        match = re.search(r"charset\s*=\s*([-a-z0-9_]+)", mime)
        encoding = match[1] if match else "utf-8"
        try:
            decoded = content.decode(encoding, errors="replace")
        except (LookupError, UnicodeError):
            decoded = content.decode("utf-8", errors="replace")
        metadata.feed(decoded)
        metadata.close()
        if allow_html_fallback:
            row["_links"] = metadata.links
            row["_excerpt"] = " ".join(metadata.content["text"])[:5500]
        canonicals = [urljoin(url, value) for value in metadata.canonicals]
        values = headers.get_all("X-Robots-Tag", []) if hasattr(headers, "get_all") else (
            [headers["X-Robots-Tag"]] if "X-Robots-Tag" in headers else [])
        fragments = values + [s for v in metadata.directives.values() for s in v]
        signals = sorted(set(re.findall(r"(?i)\b(?:noindex|nosnippet|none|noarchive)\b",
                                       " ".join(fragments).lower())))
        row.update(title=" ".join(metadata.content["title"])[:240],
                   h1=[" ".join(h)[:160] for h in metadata.content["h1"]],
                   visible_words=len(" ".join(metadata.content["text"]).split()),
                   meta_description=metadata.description, canonicals=canonicals,
                   meta_robots=metadata.directives, x_robots_tag=values,
                   directive_signals=signals)
        if not row["title"] or not any(row["h1"]):
            row["notes"].append("Missing a nonempty title or H1 in initial HTML.")
        if len(canonicals) != 1 or canonicals[0] != url:
            row["notes"].append("Review canonical; missing, multiple or points elsewhere (an alias may be intentional).")
        if row["visible_words"] < 100:
            row["notes"].append("Initial HTML has under 100 text words; verify critical copy, not a ranking threshold.")
        if signals:
            row["notes"].append("Inspect restrictive directives and their bot scope; not an indexing verdict.")
    return findings


def rate(n, d):
    return f"{n}/{d}" if d else "not measured"


def reviewed_prompts(path, prompts):
    definitions = {p["id"]: p for p in prompts}
    data, keys = {}, set()
    with path.open(newline="", encoding="utf-8-sig") as reader:
        for row in csv.DictReader(reader):
            run, prompt_key = row["run_id"].strip(), row["prompt_id"].strip()
            platform, surface, locale = (row[x].strip() for x in ("platform", "surface", "locale"))
            if not all((run, platform, surface, locale)) or surface not in ("consumer", "api"):
                raise ValueError("Each row needs run_id, platform, surface (consumer/api) and locale.")
            prompt = definitions[prompt_key]
            k = (run, prompt_key, platform.casefold(), surface, locale.casefold())
            if k in keys:
                raise ValueError(f"Duplicate observation: {k}")
            keys.add(k)
            if row["status"] in ("error", "skipped"):
                group = data.setdefault((run, platform.casefold(), surface, locale.casefold(),
                                          prompt["brand"], prompt["mode"]), [0] * 6)
                group[5] += 1
                continue
            if row["status"] != "ok":
                raise ValueError("Invalid observation status.")
            flags = [TRUTH[row[x].lower()] for x in ("mentioned", "cited_owned_url", "recommended", "material_error")]
            if flags[2] and not flags[0]:
                raise ValueError("A recommendation must also be a mention.")
            group = data.setdefault((run, platform.casefold(), surface, locale.casefold(),
                                      prompt["brand"], prompt["mode"]), [0] * 6)
            group[0] += 1
            for i, flag in enumerate(flags, 1):
                group[i] += int(flag)
    names = ("measured", "mentions", "owned_citations", "recommendations", "material_errors", "not_measured")
    return [dict(zip(("run", "platform", "surface", "locale", "brand", "mode"), key)) |
            dict(zip(names, values)) for key, values in sorted(data.items())]


def md(value):
    return str(value).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("|", "&#124;").replace("\n", " ")


def markdown(report):
    lines = ["# Answer visibility audit", "", report["created_utc"], "",
             "Crawl indicators and reviewed answers are separate. Neither predicts ranking, indexing, or referrals."]
    for site in report["sites"]:
        lines += ["", f"## {md(site['brand'])}"]
        for row in site["pages"]:
            rules = ", ".join(f"{b}: " + {None:"unknown",True:"allowed",False:"blocked"}[v]
                              for b, v in row["robots_allows"].items() if b != AUDITOR)
            lines += ["", f"### {md(row['page'])}",
                      f"- Page HTTP: {row['status'] or 'not verified'}; robots HTTP: {row['robots_status'] or 'not verified'} ({md(row['robots_kind'])}).",
                      f"- robots.txt for this URL: {rules}."]
            if "title" in row:
                lines.append(f"- Title: {md(row['title']) or '(empty)'}. Initial HTML: {row['visible_words']} text words.")
                lines.append("- Canonical: " + (", ".join(md(x) for x in row["canonicals"]) or "missing") + ".")
                if row["directive_signals"]:
                    lines.append("- Restrictive directives to inspect: " + ", ".join(row["directive_signals"]) + ".")
            if row.get("error") or row.get("robots_error"):
                lines.append(f"- Fetch error: {md(row.get('error') or row['robots_error'])}.")
            if row["robots_redirect"]:
                lines.append(f"- robots.txt redirect target: {md(row['robots_redirect'])}.")
            if "redirect_location" in row:
                lines.append(f"- Redirect target: {md(row['redirect_location'])}.")
            lines += [f"- {md(note)}" for note in row["notes"]]
    if not report["sites"]:
        lines += ["", "No live website requests (pass --live to audit the approved public pages)."]
    lines += ["", "## Reviewed answer panel"]
    for row in report["observations"]:
        d = row["measured"]
        measures = ", ".join(f"{k}: {rate(row[k],d)}" for k in
                             ("mentions","owned_citations","recommendations","material_errors"))
        label = " / ".join(md(row[k]) for k in ("run","brand","platform","surface","locale","mode"))
        lines.append(f"- {label}: {measures}; excluded: {row['not_measured']}.")
    if not report["observations"]:
        lines.append("Not measured. Use the prompt panel and import an independently reviewed CSV.")
    lines += ["", "## Prompt panel", ""]
    for p in report["prompts"]:
        lines.append(f"- {md(p['id'])} ({md(p['brand'])}, {md(p['mode'])}): {md(p['query'])}")
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="fetch the approved public HTTPS pages")
    parser.add_argument("--observations", type=Path, help="manually reviewed CSV; never sends prompts")
    parser.add_argument("--format", choices=("markdown","json"), default="markdown")
    args = parser.parse_args()
    panel = PANEL
    try:
        report = {
            "created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "sites": [{"brand": s["brand"], "pages": audit(s)} for s in panel["sites"]] if args.live else [],
            "observations": reviewed_prompts(args.observations, panel["prompts"]) if args.observations else [],
            "prompts": panel["prompts"],
        }
    except (ValueError, KeyError, OSError, csv.Error) as exc:
        parser.exit(2, f"Invalid audit input: {exc}\n")
    print(json.dumps(report, ensure_ascii=False, indent=2) if args.format == "json" else markdown(report))


if __name__ == "__main__":
    main()
