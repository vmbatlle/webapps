import unittest

from prepare_transit import features, join, project, validate_circular


class TransitTest(unittest.TestCase):
    def test_orders_reversed_tram_sections_from_origin(self):
        a, b, c = [41.65, -0.89], [41.66, -0.89], [41.67, -0.89]
        self.assertEqual(join([[c, b], [a, b]], c), [c, b, a])
        self.assertEqual(join([[c, b], [b, a]], a), [a, b, c])

    def test_rejects_gaps_and_partial_layers(self):
        with self.assertRaises(ValueError):
            join([[[41.61, -0.9], [41.62, -0.9]], [[41.63, -0.9], [41.64, -0.9]]])
        with self.assertRaises(ValueError):
            features({"totalFeatures": 2, "features": [{}]})

    def test_requires_both_halves_of_each_loop(self):
        a, b, c = [41.65, -0.89], [41.66, -0.89], [41.67, -0.89]
        first = {"path": [a, b]}
        for line in ("CI1", "CI2"):
            validate_circular(line, [first, {"path": [b, a]}])
            for broken in ([], [first], [first, {"path": [b, c]}], [first, first]):
                with self.assertRaises(ValueError):
                    validate_circular(line, broken)

    def test_projects_stop_between_vertices(self):
        path = [[41.65, -0.89], [41.66, -0.89], [41.66, -0.88]]
        distance, index = project(path, [41.6601, -0.885])
        self.assertAlmostEqual(distance, 11.1)
        self.assertEqual(index, 1.5)
