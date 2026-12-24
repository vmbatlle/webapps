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


if __name__ == "__main__":
    import sys
    from prepare import main

    main(["--only", "cycleways", *sys.argv[1:]])
