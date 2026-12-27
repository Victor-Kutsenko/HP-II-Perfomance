"""Loopback-only preview of the static build with response headers enabled."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from build_pages import error_root
from site_security import HEADERS


class PreviewServer(ThreadingHTTPServer):
    # Allow simultaneous browser sessions while the offline copy is downloading.
    request_queue_size = 64


class PreviewHandler(SimpleHTTPRequestHandler):
    def translate_path(self, path):
        # CI also exercises the absolute links used on deep GitHub Pages errors.
        root = error_root()
        if path.startswith(root):
            path = "/" + path[len(root):]
        return super().translate_path(path)

    def send_error(self, code, message=None, explain=None):
        page = Path(self.directory) / "404.html"
        if code != 404 or not page.is_file():
            return super().send_error(code, message, explain)
        body = page.read_bytes()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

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
    with PreviewServer(("127.0.0.1", parser.parse_args().port), handler) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
