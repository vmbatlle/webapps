"""Servidor local de ZaraGo con respaldo de llegadas de Avanza."""
from html.parser import HTMLParser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
from urllib.request import urlopen

URL = "https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste="
DIST = Path(__file__).parent / "dist"


class Arrivals(HTMLParser):
    def __init__(self):
        super().__init__()
        self.rows = []
        self.cells = []
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.cells = []
        if tag == "td" and "digital" in dict(attrs).get("class", "").split():
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag == "td" and self.cell is not None:
            self.cells.append(" ".join("".join(self.cell).split()))
            self.cell = None
        if tag == "tr":
            if len(self.cells) >= 3 and all(self.cells[:3]):
                line, destination, time = self.cells[:3]
                time = re.sub(r"^(\d+)\s*min(?:utos?)?\.?$", r"\1 min", time, flags=re.I)
                self.rows.append(dict(linea=line, destino=destination, tiempo=time))
            self.cells = []


def parse(raw, stop):
    try:
        page = raw.decode("utf-8")
    except UnicodeDecodeError:
        page = raw.decode("latin-1")
    if not re.search(rf"POSTE:\s*{stop}\b", page, re.I):
        raise ValueError("Respuesta sin poste válido")
    parser = Arrivals()
    parser.feed(page)
    if not parser.rows:
        raise ValueError("Sin previsiones")
    return {"destinos": parser.rows}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def do_GET(self):
        match = re.fullmatch(r"/api/avanza/([0-9]{1,5})", self.path)
        if not match:
            return super().do_GET()
        stop = match[1]
        try:
            with urlopen(URL + stop, timeout=6) as response:
                data = parse(response.read(1000000), stop)
            code = 200
        except (ValueError, OSError):
            code, data = 502, {"error": "Sin datos de Avanza"}
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 8773), Handler).serve_forever()
