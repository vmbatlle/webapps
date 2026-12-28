"""Verifica que los datos y la interfaz se actualizan como una sola versión."""
import json
import unittest
from unittest.mock import patch

from prepare_cycleways import build_basemap, build_streets, street_label
from prepare_offline import DIST, offline_files


class OfflineTests(unittest.TestCase):
    def test_release_is_current_and_contains_only_local_assets(self):
        files = offline_files(DIST, {})
        for path, data in files.items():
            self.assertEqual(path.read_bytes(), data, "Ejecuta python3 prepare_offline.py")
        bundle = json.loads(files[DIST / "sw.js"].decode().splitlines()[0][15:-1])
        self.assertIn("<html data-offline ", bundle["fallback"])
        self.assertIn(bundle["version"], bundle["fallback"])
        for url in bundle["urls"]:
            self.assertTrue(url.startswith("/") and not url.startswith("//"))
            self.assertTrue((DIST / url[1:].split("?")[0]).is_file())

    def test_version_updates_settings_and_offline_copy(self):
        with patch("prepare_offline.release_version", return_value="12.34.56"):
            files = offline_files(DIST, {})
        for data in files.values():
            self.assertIn("Versión 12.34.56", data.decode())

    def test_new_data_changes_page_and_offline_version_without_writing(self):
        files = offline_files(DIST, {DIST / "data.js": b"const points = [];"})
        for path, data in files.items():
            self.assertNotEqual(data, path.read_bytes())

    def test_street_labels_follow_reading_order(self):
        for raw, expected in [
            ("COSTA, JOAQUÍN", "Joaquín Costa"),
            ("MOLINOS,  LOS", "Los Molinos"),
            ("SIRENA DEL MISSISSIPPI,LA", "La Sirena del Mississippi"),
            ("ARAGÓN, JUAN II DE", "Juan II de Aragón"),
            ("LEÓN XIII", "León XIII"),
            (None, ""),
        ]:
            self.assertEqual(street_label(raw), expected)

    def test_street_types(self):
        for raw, kind, expected in [
            ("ALIERTA, CESÁREO", "AV", "Av. Cesáreo Alierta"),
            ("COSTA, JOAQUÍN", "CL", "C. Joaquín Costa"),
            ("PIEDRA, DE", "PT", "Pte. de Piedra"),
            ("CALLE MAYOR", "CL", "C. Mayor"),
            ("MOLINOS, LOS", "CL", "C. Los Molinos"),
            ("MAYOR", None, "Mayor"),
            (None, "AV", ""),
        ]:
            self.assertEqual(street_label(raw, kind), expected)

    def test_map_reuses_only_speed_30_segments(self):
        paths = [[[-0.9, 41.6], [-0.8, 41.6]], [[-0.8, 41.6], [-0.7, 41.62]]]
        data = {"totalFeatures": 3, "features": [
            {"properties": {"limite_vel": speed, "direccion": "PRUEBA"},
             "geometry": {"type": "MultiLineString", "coordinates": paths}}
            for speed in [30, 50, 30]
        ]}
        streets = build_streets(data)
        roads = build_basemap(data)
        self.assertEqual([v for _, _, v in roads if isinstance(v, int)], list(range(len(streets))))
        self.assertEqual(roads[2][-1], streets[0])
