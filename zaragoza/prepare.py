"""Actualiza los datos estáticos de ZaraGo sin depender del directorio actual."""
import argparse
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from bus import retired_line
from prepare_offline import offline_files
from prepare_transit import STOPS, build_transit, features
from prepare_cycleways import URL as WFS_URL, build_cycleways, STREETS_URL, build_streets, build_basemap

DIST = Path(__file__).resolve().parent / "dist"
BASE = "https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/"
BUS = BASE + "transporte-urbano/poste-autobus.json"
TRAM = BASE + "transporte-urbano/parada-tranvia.json"
RACKS = BASE + "equipamiento/aparcamiento-bicicleta.json"
BIZI = "https://zaragoza.publicbikesystem.net/customer/gbfs/v2/en/station_information"


def download(url):
    with urlopen(url, timeout=30) as response:
        return json.load(response)


def municipal(url, fetch):
    start = 0
    total = None
    seen = set()
    while total is None or start < total:
        page = fetch(f"{url}?rows=500&start={start}")
        if total is None:
            total = int(page["totalCount"])
        rows = page["result"]
        # Aparcabicis devuelve start=0 incluso en las páginas siguientes.
        offsets = (0, start) if url == RACKS else (start,)
        signature = tuple((row["id"], tuple(row["geometry"]["coordinates"])) for row in rows)
        if (total != int(page["totalCount"]) or int(page["start"]) not in offsets
                or signature in seen
                or not rows or start + len(rows) > total):
            raise ValueError(f"Paginación incompleta o inconsistente en {url}, inicio {start}")
        seen.add(signature)
        yield from rows
        start += len(rows)


def point(kind, row):
    if kind == 2:
        code = str(row["station_id"])
        name = row["name"].split("-", 1)[-1].strip()
        lat, lon = row["lat"], row["lon"]
        info = row.get("address") or ""
    else:
        lon, lat = row["geometry"]["coordinates"][:2]
        code = re.sub("^tuzsa-", "", str(row["id"])) if kind == 0 else str(row["id"])
        title, _, lines = row["title"].partition(" Líneas: ")
        name = title.split(") ", 1)[-1].split("---")[0].strip().title()
        name = name.replace(" De ", " de ").replace(" La ", " la ").replace("N.º ", "")
        if kind == 0:
            info = lines
        elif kind == 1:
            destination = (row.get("destinos") or [{}])[0]
            info = (destination.get("destino") or "").title()
        else:
            info = row.get("plazas")
            if info is not None and (type(info) is not int or info < 0):
                raise ValueError("Capacidad inválida")
    pattern = r"(?:rural-)?[0-9]+" if kind == 0 else r"[0-9]+"
    if not name or not re.fullmatch(pattern, code) or not (41 < lat < 42 and -2 < lon < 0):
        raise ValueError(f"Punto inválido del grupo {kind}, id {code!r}")
    return [kind, code, name, round(lat, 6), round(lon, 6), info]


def bus_rows(rows, stop_layer):
    # El directorio conserva postes antiguos junto a los que siguen en servicio.
    registered = {str(f["properties"]["cod_poste"]) for f in features(stop_layer)}
    rows = list(rows)
    urban = [row for row in rows if str(row["id"]).startswith("tuzsa-")]
    if urban and not any(row.get("gtfsId") for row in urban):
        raise ValueError("El directorio urbano ha dejado de indicar identificadores GTFS")
    for row in rows:
        code = str(row["id"])
        if (code.startswith("tuzsa-") and not row.get("gtfsId")
                and code.removeprefix("tuzsa-") not in registered):
            print("Poste sin GTFS ni registro en IDEZar, omitido:", code)
            continue
        yield row


def active_points(points):
    for item in points:
        if item[0] == 0 and item[5]:
            lines = [line.strip() for line in item[5].split(",") if line.strip()]
            active = [line for line in lines if not retired_line(line)]
            if not active:
                continue
            if len(active) != len(lines):
                item = [*item[:5], ", ".join(active)]
        yield item


def build_points(fetch, stop_layer=None):
    if stop_layer is None:
        stop_layer = fetch(STOPS)
    groups = (bus_rows(municipal(BUS, fetch), stop_layer), municipal(TRAM, fetch),
              fetch(BIZI)["data"]["stations"], municipal(RACKS, fetch))
    points = []
    for kind, rows in enumerate(groups):
        unique = {}
        for row in rows:
            item = point(kind, row)
            # El Ayuntamiento reutiliza algunos identificadores de aparcabicis.
            key = (item[1], *item[3:5]) if kind == 3 else item[1]
            if key in unique and kind != 3:
                raise ValueError(f"Identificador repetido en el grupo {kind}, id {key}")
            unique[key] = item
        if not unique:
            raise ValueError(f"Grupo vacío {kind}")
        points.extend(sorted(unique.values(), key=lambda p: (p[1], p[3], p[4])))
    return list(active_points(points))


def refresh(only="all", check=False, geojson=None, fetch=download, dist=DIST):
    outputs = {}
    stop_layer = fetch(STOPS) if only in ("all", "points", "transit") else None
    if only in ("all", "points"):
        points = build_points(fetch, stop_layer)
        print("Bus, tranvía, Bizi y aparcabicis", [sum(p[0] == k for p in points) for k in range(4)])
        outputs["data.js"] = ("points", points)
    if only in ("all", "cycleways"):
        data = json.loads(geojson.read_text(encoding="utf-8")) if geojson else fetch(WFS_URL)
        lines = build_cycleways(data)
        print("Polilíneas", {k: len(v) for k, v in lines.items()})
        outputs["cycleways.js"] = ("cycleways", lines)

    if only in ("all", "streets"):
        street_data = fetch(STREETS_URL)
        streets = build_streets(street_data)
        print("Tramos a 30 km/h", len(streets))
        outputs["streets.js"] = ("streets30", streets)
        outputs["basemap.js"] = ("cityRoads", build_basemap(street_data))

    if only in ("all", "points", "transit"):
        if only == "transit":
            raw = (dist / "data.js").read_text(encoding="utf-8")
            points = json.loads(raw.removeprefix("const points = ").strip().removesuffix(";"))
            cleaned = list(active_points(points))
            if cleaned != points:
                points = cleaned
                outputs["data.js"] = ("points", points)
        routes = build_transit(points, fetch, stop_layer)
        print("Líneas de bus y tranvía", len(routes))
        outputs["transit.js"] = ("transit", routes)

    # Validar y serializar el conjunto antes de sustituir cada archivo completo.
    pending = {}
    for filename, (name, value) in outputs.items():
        payload = json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        content = f"const {name} = {payload};\n".encode()
        target = dist / filename
        if target.exists() and target.read_bytes() == content:
            print(filename, "sin cambios")
        else:
            pending[target] = content
            print(filename, "cambios detectados")
    if (dist / "index.html").exists():
        for target, content in offline_files(dist, pending).items():
            if content != target.read_bytes():
                pending[target] = content
                print(target.name, "cambios detectados")
    if check or not pending:
        return
    with TemporaryDirectory(dir=dist.parent) as temp:
        for target, content in pending.items():
            (Path(temp) / target.name).write_bytes(content)
        for target in pending:
            (Path(temp) / target.name).replace(target)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="comparar sin escribir")
    parser.add_argument(
        "--only", choices=["all", "points", "cycleways", "streets", "transit"],
        default="all", help="points incluye recorridos, transit usa el directorio local",
    )
    parser.add_argument("geojson", nargs="?", type=Path, help="fichero WFS local para --only cycleways")
    args = parser.parse_args(argv)
    if args.geojson and args.only != "cycleways":
        parser.error("Usa --only cycleways con un fichero local")
    try:
        refresh(**vars(args))
    except (OSError, ValueError, KeyError, TypeError, IndexError, AttributeError) as error:
        parser.exit(1, f"No se pudo completar la actualización ({error})\n")


if __name__ == "__main__":
    main()
