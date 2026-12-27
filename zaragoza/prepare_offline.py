"""Versiona los recursos locales que usa la aplicación sin conexión."""
import argparse
import subprocess
import hashlib
import json
from pathlib import Path
import re

DIST = Path(__file__).resolve().parent / "dist"


def release_version():
    version = (DIST.parent / "VERSION").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"(?:0|[1-9][0-9]*)(?:[.](?:0|[1-9][0-9]*)){2}", version):
        raise ValueError("VERSION debe usar el formato X.Y.Z")
    return version


def offline_files(dist, pending):
    def content(name):
        path = dist / name
        return pending[path] if path in pending else path.read_bytes()

    def digest(name):
        return hashlib.sha256(content(name)).hexdigest()[:16]

    # Solo distribuir recursos conocidos. Nunca recorrer el directorio a ciegas.
    names = ("leaflet.js", "icons.js", "data.js", "cycleways.js", "streets.js",
             "transit.js", "cycling.js", "basemap.js", "local-map.js", "app.js", "leaflet.css",
             "app.css", "manifest.webmanifest")
    html = re.sub(r' data-build="\w+"', "", content("index.html").decode())
    html, count = re.subn(r'(<small id="app-version">)[^<]*(</small>)',
                          rf"\g<1>Versión {release_version()}\g<2>", html)
    if count != 1:
        raise ValueError("Falta la versión en Configuración")
    urls = []
    for name in names:
        url = name + "?v=" + digest(name)
        html, count = re.subn(r'(?<=")/?' + re.escape(name) + r'(?:\?v=\w+)?(?=")', url, html)
        if count != 1:
            raise ValueError(f"Referencia incorrecta a {name}")
        urls.append("/" + url)
    for weight in (400, 600, 700, 800, 900):
        name = f"{weight}.ttf"
        url = name + "?v=" + digest(name)[:10]
        if url not in content("app.css").decode():
            raise ValueError(f"Actualiza la versión de {name} en app.css")
        urls.append("/" + url)
    for icon in ("icon-192", "icon-512", "apple-touch-icon", "maskable-512"):
        urls.append(f"/icons/{icon}.png")
    script = content("sw.js").decode().split("\n", 1)[1]
    revision = hashlib.sha256(script.encode() + html.encode() + b"".join(
        content(url[1:].split("?")[0]) for url in urls
    )).hexdigest()[:16]
    html = re.sub(r'<html lang="es"(?: data-build="\w+")?>',
                  f'<html lang="es" data-build="{revision}">', html)
    # La página de reserva procede del repositorio, nunca de una respuesta con sesión.
    fallback = html.replace("<html ", "<html data-offline ", 1)
    manifest = json.dumps({"version": revision, "urls": urls, "fallback": fallback},
                          ensure_ascii=False, separators=(",", ":"))
    return {dist / "index.html": html.encode(),
            dist / "sw.js": f"const bundle = {manifest};\n{script}".encode()}


def tag_release():
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=DIST.parent, text=True).strip()

    if git("status", "--porcelain", "--", "."):
        raise SystemExit("Hay cambios en ZaraGo pendientes de commit.")
    if any(path.read_bytes() != data for path, data in offline_files(DIST, {}).items()):
        raise SystemExit("Actualiza la copia local antes de etiquetar.")
    tag = "zarago-v" + release_version()
    git("tag", "-a", tag, "-m", "ZaraGo " + release_version(), "HEAD")
    print("Etiqueta local creada:", tag)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--tag", action="store_true", help="Etiquetar el commit actual de ZaraGo")
    if parser.parse_args().tag:
        tag_release()
    else:
        for target, data in offline_files(DIST, {}).items():
            if target.read_bytes() != data:
                target.write_bytes(data)
                print(target.name, "actualizado")
