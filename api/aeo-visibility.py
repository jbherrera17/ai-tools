"""Serve the legacy benchmark and on-demand public website audits."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler
import json
import hmac
import os
import time

from api.lib.aeo_public import public_site
from api.lib.aeo_core import PANEL, audit

PATH = "/api/aeo-visibility"


def live_report():
    with ThreadPoolExecutor(max_workers=2) as pool:
        pages_by_site = list(pool.map(audit, PANEL["sites"]))
    return {
        "created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "sites": [
            {"brand": site["brand"], "pages": pages}
            for site, pages in zip(PANEL["sites"], pages_by_site)
        ],
    }


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if self.path != PATH:
            return self._send(404, {"error": "Unknown audit view."}, "")
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if self.headers.get_content_type() != "application/json" or not 0 < length <= 8192:
                raise ValueError
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError
        except (ValueError, RecursionError):
            return self._send(400, {"error": "Send a website URL as JSON."}, "")
        try:
            topic = data.get("topic")
            site = public_site(data.get("url"), include_excerpt=True,
                               topic=topic[:120] if isinstance(topic, str) and data.get("benchmark") is True else None)
        except ValueError:
            return self._send(400, {"error": "Enter a public domain or page URL without credentials or a port."}, "")
        except Exception:
            return self._send(502, {"error": "Could not check this website. Verify the address and try again."}, "")
        page = site["pages"][0]
        excerpt = page.pop("_excerpt", "")
        coverage = page.pop("_coverage", None)
        result = {"created_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                  "sites": [site]}
        key = os.getenv("AEO_SIGNING_SECRET") or os.getenv("CRON_SECRET")
        if key and data.get("benchmark") is True:
            # Only allow paid searches based on a recent server-verified public audit.
            evidence = json.dumps({"time": int(time.time()), "url": page["page"],
                                   "title": page.get("title", ""), "excerpt": excerpt,
                                   "coverage": coverage, "words": page.get("visible_words"), "notes": page["notes"],
                                   "rules": page["robots_rules"], "policy": page["robots_kind"], "bots": page["robots_allows"],
                                   "canonical": page.get("canonicals", [""])[0][:300] if page.get("canonicals") else "",
                                   "heading": next(iter(page.get("h1", [])), ""),
                                   "description": page.get("meta_description"),
                                   "directives": page.get("directive_signals", [])}, ensure_ascii=False)
            signature = hmac.digest(key.encode(), ("aeo-v2:" + evidence).encode(), "sha256").hex()
            result["ticket"] = {"evidence": evidence, "signature": signature}
        self._send(200, result, "")

    def do_GET(self):
        if self.path not in (PATH, PATH + "?view=live"):
            return self._send(404, {"error": "Unknown audit view."}, "")
        if self.path == PATH:
            return self._send(200, PANEL, "public, max-age=60, s-maxage=300")
        try:
            report = live_report()
        except Exception:
            return self._send(502, {"error": "The live audit could not complete. Try again shortly."}, "")
        self._send(200, report, "public, max-age=30, s-maxage=300, stale-while-revalidate=600")

    def _send(self, status, value, cache):
        payload = json.dumps(value, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", cache or "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Robots-Tag", "noindex")
        self.end_headers()
        self.wfile.write(payload)
