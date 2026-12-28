import unittest
from unittest.mock import patch
import bus


class BusTests(unittest.TestCase):
    def test_retired_services(self):
        for line in ("24", "024", "esp", "TRA", "tra"):
            self.assertEqual(list(bus.arrival(line, "Centro", "2 min")), [])

    def test_avanza(self):
        page = bus.Page('<input value="demo" id="avz_bus_ajax_nonce">')
        self.assertEqual(page.nonce, "demo")
        row = """<div class="container-llegadas-info"><div class="info-linea">CI1</div>
            <div class="info-sentido"><span> A &amp; B </span></div>
            <div class="info-tiempo ">En la parada.</div></div>"""
        self.assertEqual(bus.Page(row * 2).rows, [
            dict(linea="CI1", destino="A & B", tiempo="En la parada.")] * 2)

    def test_pasobus(self):
        row = """<tr><td>ignorar</td><td class="digital">35</td>
          <td class="digital">Centro</td><td class="digital">2 min.</td></tr>"""
        self.assertEqual(bus.Page(row, True).rows,
                         [dict(linea="35", destino="Centro", tiempo="2 min.")])
        self.assertEqual(bus.Page("<html>Access denied</html>", True).rows, [])

    @patch("bus.fetch")
    def test_fallback(self, fetch):
        with patch.dict(bus._cache, clear=True):
            fetch.side_effect = [TimeoutError(), [], [dict(linea="35", destino="A", tiempo="1")]]
            for _ in range(2):
                self.assertEqual(bus.lookup("864")["source"], "zaragoza_open_data")
            self.assertEqual(fetch.call_count, 3)

    @patch("bus._avanza_retry", 0)
    @patch("bus.monotonic")
    @patch("bus.build_opener")
    def test_form_pause(self, opener, clock):
        request = opener.return_value.open
        response = request.return_value.__enter__.return_value
        response.headers.get_content_charset.return_value = "utf-8"
        response.read.return_value = b"<html>Checking your browser</html>"
        clock.return_value = 10
        self.assertEqual(bus.fetch("avanza_web", "864"), [])
        clock.return_value = 69
        self.assertEqual(bus.fetch("avanza_web", "210"), [])
        self.assertEqual(request.call_count, 1)
        bus.fetch("pasobus", "210")
        self.assertEqual(request.call_count, 2)
        clock.return_value = 70
        bus.fetch("avanza_web", "210")
        self.assertEqual(request.call_count, 3)
