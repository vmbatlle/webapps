import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = (file) => readFileSync(new URL("../dist/" + file, import.meta.url), "utf8");
const { transit, points } = runInNewContext(
  read("data.js") + read("transit.js") + "({transit, points})",
);
const app = read("app.js");

test("El cambio de opacidad mantiene el trazado continuo entre vértices", () => {
  const split = runInNewContext(
    app.slice(app.indexOf("function lineParts("), app.indexOf("function selectLine(")) +
      "\nlineParts",
  );
  const path = [[0, 0], [1, 0], [1, 4]];
  for (const index of [0, 1, 1.25, 2]) {
    const [before, after] = split(path, index);
    assert.deepEqual(before.at(-1), after[0]);
    assert.deepEqual(before[0], path[0]);
    assert.deepEqual(after.at(-1), path.at(-1));
    if (index === 1.25) assert.deepEqual([...after[0]], [1, 1]);
  }
});

test("Cada parada del recorrido anuncia la línea y pertenece al trazado", () => {
  const stops = new Map(points.map(([type, id, , , , info]) => [type + "-" + id, info]));
  for (const [line, routes] of Object.entries(transit)) {
    for (const { path, stops: positions } of routes) {
      assert.ok(path.length > 1 && Object.keys(positions).length > 1);
      for (const [id, at] of Object.entries(positions)) {
        const key = (line === "L1" ? "1-" : "0-") + id;
        assert.ok(stops.has(key), key);
        if (line !== "L1")
          assert.ok(stops.get(key).toUpperCase().split(/,\s*/).includes(line), key);
        assert.ok(at >= 0 && at <= path.length - 1);
      }
    }
  }
});

test("Cada andén del tranvía aparece solo en su sentido", () => {
  assert.equal(transit.L1.length, 2);
  for (const [type, id] of points) {
    if (type !== 1) continue;
    const matches = transit.L1.filter((r) => id in r.stops);
    assert.equal(matches.length, 1);
    const { path } = matches[0];
    assert.equal(path[0][0] > path.at(-1)[0], id.endsWith("1"));
  }
});

test("Ci1 y Ci2 continúan desde cada mitad sin mezclar sus paradas", () => {
  const routeForStop = runInNewContext(
    app.slice(app.indexOf("function routeForStop("), app.indexOf("function addDirectionArrows(")) +
      "\nrouteForStop",
  );
  for (const line of ["CI1", "CI2"]) {
    const routes = transit[line];
    assert.equal(routes.length, 2);
    for (const first of routes) {
      const second = routes.find((r) => r !== first);
      const id = Object.keys(first.stops)[0];
      const route = routeForStop(line, routes, id);
      assert.ok(route.circular);
      assert.deepEqual(route.path[0], route.path.at(-1));
      assert.equal(route.path.length, first.path.length + second.path.length - 1);
      assert.equal(route.stops[id], first.stops[id]);
      for (const [code, at] of Object.entries(second.stops))
        assert.equal(route.stops[code], first.path.length - 1 + at);
    }
  }
  const bus = transit["25"][0];
  assert.equal(routeForStop("25", transit["25"], Object.keys(bus.stops)[0]), bus);
});

const compareArrivals = runInNewContext(
  app.slice(app.indexOf("function lineKey("), app.indexOf("function busStyle(")) +
    app.slice(app.indexOf("function arrivalMinutes("), app.indexOf("function arrivals(")) +
    "\ncompareArrivals",
);

test("Bus ordena por espera y desempata por número de línea", () => {
  const arrivals = [
    { linea: "12", tiempo: "2 min." },
    { linea: "1", tiempo: "12 min." },
    { linea: "35", tiempo: "En la parada." },
    { linea: "Ci2", tiempo: "2 minutos" },
    { linea: "03", tiempo: "2" },
    { linea: "Ci1", tiempo: "2 min" },
    { linea: "9", tiempo: "0" },
  ];
  assert.deepEqual(arrivals.sort(compareArrivals).map((a) => a.linea),
    ["9", "35", "03", "12", "Ci1", "Ci2", "1"]);
});

test("Tranvía ordena minutos numéricos y deja al final las esperas desconocidas", () => {
  const arrivals = [{ minutos: "10" }, { minutos: "—" }, { minutos: 0 }, { minutos: 3 }];
  assert.deepEqual(arrivals.sort(compareArrivals).map((a) => a.minutos), [0, 3, "10", "—"]);
});

test("El listado de bus ordena cada sentido y une las mitades de las circulares", () => {
  const transitStops = new Map(points.map(([t, id]) => [t + "-" + id, { id }]));
  const { busDirections, orderedBusStops } = runInNewContext(
    app.slice(app.indexOf("function routeForStop("), app.indexOf("function addDirectionArrows(")) +
      app.slice(app.indexOf("function busDirections("), app.indexOf("const busLines =")) +
      "\n({ busDirections, orderedBusStops })",
    { transitStops },
  );
  for (const [line, routes] of Object.entries(transit)) {
    if (line === "L1") continue;
    const directions = busDirections(line, routes);
    const joined = ["CI1", "CI2"].includes(line);
    assert.equal(directions.length, joined ? 1 : routes.length);
    for (const route of directions) {
      const ids = orderedBusStops(route).map((stop) => stop.id);
      assert.equal(ids.length, Object.keys(route.stops).length);
      assert.ok(ids.every((id, i) => !i || route.stops[ids[i - 1]] <= route.stops[id]));
      if (joined) assert.equal(ids.length, routes.reduce((n, r) => n + Object.keys(r.stops).length, 0));
      if (line.startsWith("CI")) assert.ok(route.circular);
    }
  }
  assert.equal(busDirections("34", transit["34"]).length, 4);
  assert.equal(busDirections("101", undefined).length, 0);
});

test("Los sentidos de Avanza se asignan por poste y distinguen las prolongaciones", () => {
  const transitStops = new Map(points.map(([t, id]) => [t + "-" + id, { id }]));
  const { busDirections, orderedBusStops, busDirectionName } = runInNewContext(
    app.slice(app.indexOf("function routeForStop("), app.indexOf("function addDirectionArrows(")) +
      app.slice(app.indexOf("function busDirections("), app.indexOf("const busLines =")) +
      "\n({ busDirections, orderedBusStops, busDirectionName })",
    { transitStops },
  );
  for (const [line, routes] of Object.entries(transit)) {
    if (line === "L1") continue;
    const names = busDirections(line, routes).map((r) => busDirectionName(line, orderedBusStops(r)));
    assert.equal(new Set(names).size, names.length, line);
    assert.ok(names.every((name) => !name.includes("undefined")), line);
  }
  assert.equal(busDirectionName("32", [{ id: "857" }]), "Bombarda → Santa Isabel");
  assert.equal(busDirectionName("34", [{ id: "1097" }, { id: "888" }]), "Estación Delicias → Cementerio");
  assert.equal(busDirectionName("34", [{ id: "1097" }, { id: "617" }]), "Estación Delicias → Parque de Atracciones");
});

test("Las circulares muestran Ci sin alterar la clave de sus recorridos", () => {
  const { lineLabel, lineKey } = runInNewContext(
    app.slice(app.indexOf("function lineKey("), app.indexOf("function busStyle(")) +
      "\n({ lineLabel, lineKey })",
  );
  for (const [label, expected] of [["CI1", "Ci1"], ["ci2", "Ci2"], ["Ci3", "Ci3"], [" CI4 ", "Ci4"], ["C1", "C1"]]) {
    assert.equal(lineLabel(label), expected);
    assert.equal(lineKey(expected), expected.toUpperCase());
  }
});

test("Los transbordos omiten la propia línea y las nocturnas desde una diurna", () => {
  const transfers = runInNewContext(
    app.slice(app.indexOf("function lineKey("), app.indexOf("function busStyle(")) +
      app.slice(app.indexOf("function transferLines("), app.indexOf("const transferLayout")) +
      "\ntransferLines",
  );
  assert.deepEqual([...transfers("Ci2, 102, 35, 21, Ci1, N2, 22", "35")],
    ["21", "22", "102", "CI1", "CI2"]);
  const info = "35, N2, Ci1, 035, N7, Ci1";
  assert.deepEqual([...transfers(info, "35")], ["CI1"]);
  assert.deepEqual([...transfers(info, "CI1")], ["35"]);
  assert.deepEqual([...transfers(info, "N2")], ["35", "CI1", "N7"]);
  assert.deepEqual([...transfers("35, N2", "35")], []);
});

test("Las líneas de la ficha se ordenan y agrupan al incorporar nuevas llegadas", () => {
  const sortedLines = runInNewContext(
    app.slice(app.indexOf("function lineKey("), app.indexOf("function busStyle(")) +
      "\nsortedLines",
  );
  assert.deepEqual([...sortedLines(["N7", "Ci2", "102", "35", "N2", "021", "21", "Ci1", ""])],
    ["21", "35", "102", "CI1", "CI2", "N2", "N7"]);
});

test("El listado de paradas ordena también los distintivos de Valle de Broto", () => {
  const meta = runInNewContext(
    app.slice(app.indexOf("function lineKey("), app.indexOf("const map = L.map(")) +
      app.slice(app.indexOf("function meta("), app.indexOf("function rows(")) +
      "\nmeta",
    { busStyles: new Map(), defaultLineColor: "#475569", esc: String },
  );
  const html = meta({ t: 0, info: "29, N7, 60, Ci1, 50" });
  assert.deepEqual([...html.matchAll(/>([^<]+)<\/b>/g)].map((m) => m[1]),
    ["29", "50", "60", "Ci1", "N7"]);
});
