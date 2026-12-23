"""Loopback-only preview of the static build with response headers enabled."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from site_security import HEADERS


class PreviewHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        for name, value in HEADERS.items():
            self.send_header(name, value)
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)
        return None


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8000)
    site = Path(__file__).resolve().parents[1] / "_site"
    if not (site / "index.html").is_file():
        parser.error("Сначала выполните python3 scripts/build_pages.py")
    handler = partial(PreviewHandler, directory=str(site))
    with ThreadingHTTPServer(("127.0.0.1", parser.parse_args().port), handler) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
