"""Llegadas para el servidor local sin dependencias externas."""
from html.parser import HTMLParser
from http.cookiejar import CookieJar
import json
import re
from threading import Lock
from time import monotonic
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPCookieProcessor, HTTPRedirectHandler

WEB = "https://zaragoza.avanzagrupo.com"
PASOBUS = "https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste="
CITY = "https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/poste-autobus/tuzsa-"


# El directorio municipal todavía incluye estos servicios retirados.
def retired_line(line):
    return line.strip().upper().lstrip("0") in {"24", "ESP", "TRA"}


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def arrival(line, destination, time):
    def clean(value):
        return " ".join(str(value).split()) if type(value) in (str, int, float) else ""

    line, destination, time = map(clean, (line, destination, time))
    if retired_line(line):
        return
    if (re.fullmatch(r"[a-zA-Z0-9]{1,10}", line) and 0 < len(destination) <= 150
            and 0 < len(time) <= 60 and not re.match(
                r"^([-–—]+|null|n/?a|sin |no hay|no disponible)", time, re.I)):
        yield {"linea": line, "destino": destination, "tiempo": time}


class Page(HTMLParser):
    def __init__(self, html, legacy=False):
        super().__init__()
        self.nonce = None
        self.legacy = legacy
        self.rows = []
        self.depth = 0
        self.slot = None
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "input" and attrs.get("id") == "avz_bus_ajax_nonce":
            self.nonce = attrs.get("value")
        classes = (attrs.get("class") or "").split()
        if self.legacy:
            if tag == "tr":
                self.depth, self.row = 1, []
            elif self.depth and tag == "td" and "digital" in classes:
                self.slot = len(self.row)
                self.row.append("")
        elif tag == "div":
            if "container-llegadas-info" in classes:
                self.depth, self.row = 1, ["", "", ""]
            elif self.depth:
                self.depth += 1
                for index, name in enumerate(("info-linea", "info-sentido", "info-tiempo")):
                    if name in classes:
                        self.slot, self.cell_depth = index, self.depth

    def handle_data(self, data):
        if self.slot is not None:
            self.row[self.slot] += data

    def handle_endtag(self, tag):
        if not self.depth:
            return
        if self.legacy and tag == "td":
            self.slot = None
        if tag != ("tr" if self.legacy else "div"):
            return
        if self.slot is not None and (self.legacy or self.depth == self.cell_depth):
            self.slot = None
        self.depth -= 1
        if not self.depth and len(self.row) >= 3:
            self.rows.extend(arrival(*self.row[:3]))


_avanza_retry = 0


def fetch(source, stop):
    global _avanza_retry
    opener = build_opener(NoRedirect(), HTTPCookieProcessor(CookieJar()))

    def read(url, data=None):
        with opener.open(url, data, timeout=2.3) as response:
            return response.read(512_000).decode(response.headers.get_content_charset() or "utf-8")

    if source == "avanza_web":
        # La página del formulario es común a todos los postes.
        if monotonic() < _avanza_retry:
            return []
        nonce = Page(read(WEB + "/lineas-y-horarios/")).nonce
        if not nonce:
            _avanza_retry = monotonic() + 60
            return []
        body = urlencode(dict(action="tiempos_de_llegada", selectPoste=stop, nonce=nonce))
        return Page(read(WEB + "/wp-admin/admin-ajax.php", body.encode())).rows
    if source == "pasobus":
        return Page(read(PASOBUS + stop), legacy=True).rows
    data = json.loads(read(CITY + stop + ".json"))
    if int(data.get("status", 200)) >= 400:
        return []
    return [item for d in data["destinos"]
            for t in (d.get("primero"), d.get("segundo"), d.get("minutos", d.get("tiempo")))
            for item in arrival(d.get("linea"), d.get("destino"), t)]


_cache = {}
_lock = Lock()


def lookup(stop):
    with _lock:
        expiry, result = _cache.get(stop, (0, None))
        if monotonic() < expiry:
            return result
    for source in ("avanza_web", "pasobus", "zaragoza_open_data"):
        try:
            rows = fetch(source, stop)
        except Exception:
            continue
        if rows:
            break
    else:
        source, rows = None, []
    result = {"source": source, "destinos": rows}
    with _lock:
        if len(_cache) >= 256:
            del _cache[next(iter(_cache))]
        _cache[stop] = monotonic() + (20 if rows else 5), result
    return result
