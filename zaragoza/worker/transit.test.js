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
