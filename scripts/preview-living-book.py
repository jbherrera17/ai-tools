"""Static preview using the app's Vercel page rewrites; no serverless API emulation."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
REWRITES = json.loads((ROOT / "vercel.json").read_text())["rewrites"]


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path.rstrip("/") or "/"
        for rule in REWRITES:
            source = rule["source"]
            if source == path or (source == "/living-book/sites/:book" and path.startswith("/living-book/sites/") and path.count("/") == 3) or (source == "/living-book/:book" and path.startswith("/living-book/") and path.count("/") == 2):
                self.path = rule["destination"]
                break
        super().do_GET()


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", 3000), partial(Handler, directory=str(ROOT / "public")))
    print("AI Tools static preview on port 3000. Serverless APIs are not emulated.", flush=True)
    server.serve_forever()
