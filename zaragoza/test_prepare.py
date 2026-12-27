"""Pruebas locales con datos sintéticos, sin peticiones de red."""
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from prepare import active_points, BUS, STOPS, bus_rows, BIZI, RACKS, WFS_URL, build_cycleways, build_points, municipal, refresh


def row(code, lon=-0.9):
    return {"id": code, "title": "Parada", "geometry": {"coordinates": [lon, 41.6]}}


def page(*rows, total=2):
    return {"start": 0, "totalCount": total, "result": rows}


def source(url):
    if url.startswith(BUS):
        return page(dict(row("tuzsa-1"), gtfsId="1"), row("tuzsa-2"))
    if url == STOPS:
        return {"totalFeatures": 1, "features": [{"properties": {"cod_poste": 2}}]}
    if url == BIZI:
        station = {"station_id": "1", "name": "1-Test", "lat": 41.6, "lon": -0.8}
        return {"data": {"stations": [station]}}
    if url == WFS_URL:
        return {"totalFeatures": 1, "features": []}
    if url.startswith(RACKS):
        return page(row(1), row(1), row(1, -0.8), total=3)
    return page(row(2), row(1))


class PrepareTests(unittest.TestCase):
    def test_pagination_uses_actual_length_despite_zero_offset(self):
        fetch = Mock(side_effect=[page(row(1)), page(row(2))])
        self.assertEqual(list(municipal(RACKS, fetch)), [row(1), row(2)])
        fetch.assert_called_with(RACKS + "?rows=500&start=1")

    def test_incomplete_repeated_and_changed_pages(self):
        for second in (page(), page(row(1)), page(row(2), total=3)):
            with self.subTest(second=second), self.assertRaises(ValueError):
                list(municipal(RACKS, Mock(side_effect=[page(row(1)), second])))

    def test_deduplicate_only_same_rack_at_same_location(self):
        points = build_points(source)
        self.assertEqual([p[1] for p in points if p[0] == 1], ["1", "2"])
        self.assertEqual([p[4] for p in points if p[0] == 3], [-0.9, -0.8])

    def test_bus_requires_service_evidence_only_for_urban_stops(self):
        rows = [dict(row("tuzsa-1"), gtfsId="123"), row("tuzsa-2"),
                row("tuzsa-3"), dict(row("other-3"), gtfsId="3")]
        self.assertEqual([x["id"] for x in bus_rows(rows, source(STOPS))],
                         ["tuzsa-1", "tuzsa-2"])
        with self.assertRaisesRegex(ValueError, "GTFS"):
            list(bus_rows(rows[1:], source(STOPS)))

    def test_retired_lines_keep_shared_stops(self):
        def stop(lines):
            return [0, "1", "Centro", 41.65, -0.88, lines]

        data = [stop("ESP"), stop("TRA"), stop("24, ESP"), stop("Ci1, 024, esp, tra, 35"), stop("124"), stop("")]
        self.assertEqual(list(active_points(data)), [stop("Ci1, 35"), stop("124"), stop("")])

    def test_only_numeric_bus_ids_survive_refresh(self):
        stop = [0, "other-1", "Centro", 41.65, -0.88, "35"]
        self.assertEqual(list(active_points([stop])), [])

    def test_invalid_location(self):
        with self.assertRaises(ValueError):
            build_points(lambda url: source(url) if url in (BIZI, STOPS) else page(row(1, 23), total=1))

    def test_unknown_cycleway(self):
        feature = {"properties": {"tipo_carri": "nuevo"}}
        with self.assertRaisesRegex(ValueError, "desconocido"):
            build_cycleways({"features": [feature], "totalFeatures": 1})

    @patch("prepare.build_transit", return_value={"L1": []})
    def test_check_and_failed_download_preserve_files(self, transit):
        with TemporaryDirectory() as folder:
            dist = Path(folder)
            target = dist / "data.js"
            target.write_bytes(b"original")
            routes = dist / "transit.js"
            routes.write_bytes(b"previous")
            refresh("points", check=True, fetch=source, dist=dist)
            self.assertEqual(routes.read_bytes(), b"previous")
            self.assertEqual(target.read_bytes(), b"original")
            with self.assertRaises(ValueError):
                refresh(fetch=source, dist=dist)
            self.assertEqual(target.read_bytes(), b"original")
            transit.side_effect = ValueError("Recorrido incompleto")
            with self.assertRaises(ValueError):
                refresh("points", fetch=source, dist=dist)
            self.assertEqual(target.read_bytes(), b"original")
            self.assertEqual(routes.read_bytes(), b"previous")
            transit.side_effect = None
            refresh("points", fetch=source, dist=dist)
            transit.assert_called_with(build_points(source), source, source(STOPS))
            self.assertTrue(routes.read_bytes().startswith(b"const transit = "))
            transit.reset_mock()
            refresh("transit", fetch=source, dist=dist)
            transit.assert_called_once_with(build_points(source), source, source(STOPS))
            self.assertTrue(target.read_bytes().startswith(b"const points = "))

    def test_only_official_limit_30(self):
        from prepare_cycleways import build_streets

        geometry = {"type": "MultiLineString", "coordinates": [[[-0.9, 41.6], [-0.8, 41.6]]]}
        features = [{"properties": {"limite_vel": speed}, "geometry": geometry}
                    for speed in [30, 50, 0, None]]
        self.assertEqual(build_streets({"totalFeatures": 4, "features": features}),
                         [[[41.6, -0.9], [41.6, -0.8]]])
