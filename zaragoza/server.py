"""Servidor estático local de ZaraGo."""
from fnmatch import fnmatchcase
from urllib.parse import urlsplit
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re

DIST = Path(__file__).parent / "dist"


# Compartir las reglas de caché del alojamiento estático con la vista local.
CACHE_RULES = [
    (pattern, policy.strip())
    for pattern, policy in re.findall(
        r"^(/\S*)\n +Cache-Control: ([^\n]+)", (DIST / "_headers").read_text(), re.M
    )
]


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".webmanifest": "application/manifest+json",
    }

    def end_headers(self):
        path = urlsplit(self.path).path
        for pattern, policy in CACHE_RULES:
            if fnmatchcase(path, pattern):
                self.send_header("Cache-Control", policy)
                break
        super().end_headers()

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8773), Handler).serve_forever()
