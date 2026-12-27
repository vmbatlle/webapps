"""Recorridos por sentido y posición de cada parada sobre su trazado."""
from collections import Counter, defaultdict

from bus import retired_line
from prepare_cycleways import URL, segments

LINES = URL.replace("MU2_carriles_bici", "MU3_lineas_bus")
STOPS = URL.replace("MU2_carriles_bici", "MU3_paradas_BUS")
TRAM = URL.replace("MU2_carriles_bici", "MU3_lineas_tranvia")
INDIVIDUAL = "https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/linea-autobus/{}.json"


def features(data):
    if not data["features"] or len(data["features"]) != int(data["totalFeatures"]):
        raise ValueError("Capa de transporte incompleta")
    return data["features"]


def distance2(a, b):
    return ((a[0] - b[0]) * 111000) ** 2 + ((a[1] - b[1]) * 83000) ** 2


def project(path, pos):
    """Distancia en metros y posición fraccionaria en el segmento más cercano."""
    best = (float("inf"), 0)
    for i, (a, b) in enumerate(zip(path, path[1:])):
        dy, dx = (b[0] - a[0]) * 111000, (b[1] - a[1]) * 83000
        dot = (pos[0] - a[0]) * 111000 * dy + (pos[1] - a[1]) * 83000 * dx
        t = min(1, max(0, dot / (dx * dx + dy * dy)))
        point = [a[j] + t * (b[j] - a[j]) for j in (0, 1)]
        best = min(best, (distance2(point, pos), i + t))
    return best[0] ** 0.5, round(best[1], 4)


def join(parts, origin=None):
    if origin is None:
        path = parts.pop(0)
    else:
        ends = Counter(tuple(v) for line in parts for v in (line[0], line[-1]))
        terminals = [v for v, count in ends.items() if count == 1]
        if len(terminals) != 2:
            raise ValueError("El trazado del tranvía debe tener dos extremos")
        path = [list(min(terminals, key=lambda v: distance2(v, origin)))]
    while parts:
        gap, _, i, reverse = min(
            (distance2(path[-1], line[end]), len(line), i, end == -1)
            for i, line in enumerate(parts) for end in (0, -1)
        )
        line = parts.pop(i)
        if reverse:
            line.reverse()
        if origin is not None and len(path) == 1:
            path = line
        elif gap > 25:
            raise ValueError("Tramos sin conexión")
        else:
            path.extend(line[1:] if line[0] == path[-1] else line)
    return path


def bus_path(row):
    # Descartar bucles residuales de pocos vértices en las juntas de la capa.
    return join([
        part for part in segments(row)
        if len(part) > 4 or distance2(part[0], part[-1]) > 25
    ])


def validate_circular(line, routes):
    if len(routes) != 2:
        raise ValueError(f"Se esperaban dos tramos de {line}")
    first, second = (route["path"] for route in routes)
    if first[-1] != second[0] or second[-1] != first[0]:
        raise ValueError(f"El recorrido de {line} no cierra")


def build_transit(points, fetch, stop_layer):
    paths = {}
    stops = defaultdict(set)
    # La capa general omite varios desvíos y el orden de algunos bucles.
    individual = ("32", "33", "34", "36", "52", "N3", "N4", "N7")
    for row in features(fetch(LINES)):
        p = row["properties"]
        line = p["rt_shrt_nm"].upper()
        if retired_line(line):
            continue
        if line == "34" and p["tipo"] == "Prolongación":
            paths[line, "extra" + str(p["direction_"])] = join(list(segments(row)))
        elif p["tipo"] in ("Línea habitual", "Prolongación") and line not in individual:
            if p["tipo"] == "Línea habitual" and (line, p["direction_"]) in paths:
                continue
            paths[line, p["direction_"]] = bus_path(row)
    for row in features(stop_layer):
        p = row["properties"]
        if retired_line(p["short_name"]):
            continue
        if p["short_name"] == "34":
            stops["34", "extra" + str(p["direction_"])].add(str(p["cod_poste"]))
        if p["short_name"].upper() in individual:
            continue
        stops[p["short_name"].upper(), p["direction_"]].add(str(p["cod_poste"]))
    for line in individual:
        data = fetch(INDIVIDUAL.format(line))
        if len(data["result"]) != int(data["totalCount"]):
            raise ValueError(f"Ficha incompleta de {line}")
        direction = -1
        for row in data["result"]:
            if row["geometry"]["type"] == "MultiLineString":
                direction += 1
                paths[line, direction] = bus_path(row)
            else:
                stops[line, direction].add(row["about"].split("tuzsa-")[-1])
        if direction != (0 if line.startswith("N") else 1):
            raise ValueError(f"Faltan sentidos de {line}")

    tracks = defaultdict(list)
    for row in features(fetch(TRAM)):
        direction = row["properties"]["direction"]
        if "→" in direction:
            tracks[direction].extend(segments(row))
    tram = {p[1]: p[3:5] for p in points if p[0] == 1}
    for direction, origin in [("Parque Goya → Valdespartera", "101"),
                              ("Valdespartera → Parque Goya", "2502")]:
        key = ("L1", origin[-1])
        paths[key] = join(tracks[direction], tram[origin])
        stops[key] = {code for code in tram if code.endswith(origin[-1])}

    variants = defaultdict(lambda: defaultdict(list))
    for (line, direction), path in paths.items():
        extended = str(direction).startswith("extra")
        variants[line][extended].append({
            "path": path, "stops": {}, "ids": stops[line, direction]
        })
    for kind, code, _, lat, lon, info in points:
        if kind > 1:
            continue
        for line in (["L1"] if kind else info.upper().replace(" ", "").split(",")):
            if line not in variants:
                continue
            # Una ficha por sentido. Si falta el poste solo se admite una
            # coincidencia próxima en una línea que el directorio sí anuncia.
            for group in variants[line].values():
                candidates = []
                for i, route in enumerate(group):
                    gap, index = project(route["path"], [lat, lon])
                    known = code in route["ids"]
                    if gap <= (100 if known else 20):
                        candidates.append((not known, gap, i, index))
                if candidates:
                    _, _, i, index = min(candidates)
                    group[i]["stops"][code] = index
    # Buscar primero el trayecto normal y después las prolongaciones.
    routes = {
        line: groups[False] + groups[True] for line, groups in variants.items()
    }
    for group in routes.values():
        for route in group:
            del route["ids"]
            if not route["stops"]:
                raise ValueError("Recorrido sin paradas")
    for line in ("CI1", "CI2"):
        validate_circular(line, routes.get(line, []))
    return routes


if __name__ == "__main__":
    import sys
    from prepare import main

    main(["--only", "transit", *sys.argv[1:]])
