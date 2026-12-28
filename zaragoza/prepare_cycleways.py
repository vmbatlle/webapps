"""Convierte la capa municipal de vías ciclables a polilíneas Leaflet."""


URL = "https://idezar-sig.zaragoza.es/servicios/geoserver/movilidad/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=movilidad:MU2_carriles_bici&outputFormat=application%2Fjson&srsName=EPSG:4326"
TYPES = {
    "bidireccional calzada": "lane",
    "unidireccional calzada": "lane",
    "bidireccional acera": "side",
    "unidireccional acera": "side",
    "senda ciclable": "path",
    "calmado": "calm",
}

def build_cycleways(data):
    if len(data["features"]) != int(data["totalFeatures"]):
        raise ValueError("Descarga incompleta")
    lines = {k: [] for k in TYPES.values()}
    for feature in data["features"]:
        name = feature["properties"]["tipo_carri"].strip().lower()
        if name in {"en construcción", "no municipal"}:
            continue
        if name not in TYPES:
            raise ValueError(f"Tipo de vía desconocido {name!r}")
        lines[TYPES[name]].extend(segments(feature))
    if not all(lines.values()):
        raise ValueError("Faltan categorías")
    return lines


def segments(feature):
    geometry = feature["geometry"]
    if geometry["type"] != "MultiLineString":
        raise ValueError(geometry["type"])
    for segment in geometry["coordinates"]:
        points = []
        for lon, lat in segment:
            if not (41 < lat < 42 and -2 < lon < 0):
                raise ValueError("Coordenadas inesperadas")
            point = [round(lat, 6), round(lon, 6)]
            if not points or point != points[-1]:
                points.append(point)
        if len(points) > 1:
            yield points


STREETS_URL = URL.replace("MU2_carriles_bici", "MU1_jerarquia_viaria")


def build_streets(data):
    if len(data["features"]) != int(data["totalFeatures"]):
        raise ValueError("Jerarquía viaria incompleta")
    lines = []
    for feature in data["features"]:
        if feature["properties"]["limite_vel"] == 30:
            lines.extend(segments(feature))
    if not lines:
        raise ValueError("Faltan vías a 30 km/h")
    return lines


STREET_TYPES = {
    "AN": ("Andador", "And."), "AV": ("Avenida", "Av."),
    "BLV": ("Bulevar", "Blvr."), "CJ": ("Callejón", "Cjón."),
    "CL": ("Calle", "C."), "CN": ("Camino", "Cno."),
    "CR": ("Carrera", "Cra."), "CT": ("Carretera", "Ctra."),
    "GL": ("Glorieta", "Gta."), "JR": ("Jardines", "Jdnes."),
    "PJ": ("Pasaje", "Pje."), "PL": ("Plaza", "Pza."),
    "PQ": ("Parque", "Pque."), "PS": ("Paseo", "P.º"),
    "PT": ("Puente", "Pte."), "RD": ("Ronda", "Rda."),
    "RT": ("Rotonda", "Rta."), "TR": ("Travesía", "Tr.ª"),
    "VI": ("Vía", "Vía"),
}


def street_label(raw, street_type=None):
    """Pasar del orden de catálogo al de lectura en el plano."""
    name, _, prefix = (raw or "").partition(",")
    words = (prefix + " " + name).title().split()
    has_type = street_type in STREET_TYPES
    if words and has_type:
        full, short = STREET_TYPES[street_type]
        if words[0] in (full, short):
            words.pop(0)
        words.insert(0, short)
    for i, word in enumerate(words):
        if (i and word in {"De", "Del", "Y", "En", "Al"}) or (
            i > int(has_type) and word in {"La", "Las", "Los", "El"}
        ):
            words[i] = word.lower()
        elif set(word.upper()) <= set("IVX"):
            words[i] = word.upper()
    return " ".join(words)


def build_basemap(data):
    """Reutilizar por índice las geometrías de calles ya incluidas en streets30."""
    roads = []
    index = 0
    for feature in data["features"]:
        properties = feature["properties"]
        kind = int((properties.get("tipo") or "04")[:2])
        name = street_label(properties.get("direccion"), properties.get("tipo_via"))
        for path in segments(feature):
            if properties["limite_vel"] == 30:
                roads.append([kind, name, index])
                index += 1
            else:
                roads.append([kind, name, path])
    return roads


if __name__ == "__main__":
    import sys
    from prepare import main

    main(["--only", "cycleways", *sys.argv[1:]])
