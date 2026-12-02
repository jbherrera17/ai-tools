"""Serve the public benchmark and audit only its predefined public URLs."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler
import json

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
