import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code = readFileSync(new URL("../dist/app.js", import.meta.url), "utf8");
const layout = runInNewContext(
  code.slice(code.indexOf("function markerLayout("), code.indexOf("function pins(")) +
    "\nmarkerLayout",
);
const viewport = { x: 390, y: 780 };
const station = (x, y = 300) => ({ x, y, availability: { bikes: 0, docks: 12 } });

test("Los iconos se reducen hasta ser puntos sin retirar sitios coincidentes", () => {
  let previous = 40;
  for (const zoom of [18, 17, 16, 15, 14, 13, 12, 11]) {
    const items = [{ x: 40, y: 50 }, { x: 200, y: 300 }, { x: 200, y: 300 }];
    layout(items, zoom, viewport);
    assert.ok(items[0].size < previous);
    previous = items[0].size;
    assert.equal(items.length, 3);
    assert.ok(items.every((point) => point.size === previous));
    assert.notEqual(items[1].x, items[2].x);
  }
  assert.ok(previous <= 3);
});

test("Bizi solo muestra cifras cuando caben, hay datos y el zoom es suficiente", () => {
  const close = [station(100), station(150)];
  layout(close, 17, viewport);
  assert.ok(close[0].labelY < 300 && close[1].labelY > 300);
  const spaced = [station(90), station(154)];
  layout(spaced, 16, viewport);
  assert.ok(spaced.every((item) => item.labelY === 276));
  for (const [item, zoom] of [[station(150), 15], [{x: 150, y: 300}, 18]]) {
    layout([item], zoom, viewport);
    assert.ok(!item.labelY);
  }
  const gps = station(160);
  layout([gps], 17, viewport, { x: 200, y: 300 });
  assert.ok(gps.labelY < gps.y);
  const coincident = station(195, 390);
  layout([coincident], 16, viewport, { x: 195, y: 390 });
  assert.equal(coincident.x, 195);
  assert.equal(coincident.y, 390);
  assert.equal(coincident.labelY, 366);
  const blocked = [station(100), station(100, 267), station(100, 333)];
  layout(blocked, 17, viewport);
  assert.ok(blocked.every((item) => item.labelY == null));
  const edge = [station(10), station(380)];
  edge[1].availability = { bikes: "—", docks: "—" };
  layout(edge, 16, viewport);
  assert.ok(edge.every((item) => item.labelY != null));
  assert.deepEqual(edge.map((item) => item.labelX), [32, 358]);
  const crowded = [station(300), ...blocked];
  layout(crowded, 17, viewport);
  assert.ok(crowded.every((item) => item.labelY == null));
  const offline = [{ x: 100, y: 200, availability: { bikes: "—", docks: "—" } }];
  layout(offline, 17, viewport);
  assert.equal(offline[0].labelY, undefined);
});

test("El GPS reserva espacio sin cambiar los diámetros del nivel de zoom", () => {
  const gps = { x: 190, y: 310 };
  for (const [zoom, size] of [[15, 10], [16, 22], [17, 28], [18, 34], [19, 34]]) {
    const items = [station(50), ...Array.from({ length: 6 }, () => ({ ...gps }))];
    layout(items, zoom, viewport, gps);
    for (const item of items) {
      assert.equal(item.size, size);
      assert.ok(Math.hypot(item.x - gps.x, item.y - gps.y) >= size / 2 + 11);
      for (const other of items)
        if (other !== item)
          assert.ok(Math.hypot(item.x - other.x, item.y - other.y) >= size);
    }
  }
});

test("Agrupa aparcabicis próximos de la misma calle sin encadenar calles ni distancias", () => {
  const all = ["Alegría", "Alegria", "Alegría", "Mayor", "Alegría"].map(
    (name, i) => ({ name, i, t: i === 4 ? 0 : 3, pos: [0, 10, 20, 1, 0][i] }),
  );
  const { rackGroups, mapPoints } = runInNewContext(
    code.slice(code.indexOf("function nearbyRacks("), code.indexOf("function markerLayout(")) +
      "\n({ rackGroups, mapPoints })",
    { all, norm: (s) => s.replace("í", "i"), map: { distance: (a, b) => Math.abs(a - b) } },
  );
  assert.equal(rackGroups.get(0), rackGroups.get(1));
  assert.equal(rackGroups.get(0).length, 2);
  assert.deepEqual(mapPoints(all), [all[0], all[2], all[3], all[4]]);
  assert.deepEqual(mapPoints([all[1], all[0]]), [all[1]]);
  assert.deepEqual(mapPoints([all[1]]), [all[1]]);
});

test("Al mover el mapa se conserva el lienzo y al volver desde iconos se crea uno nuevo", () => {
  const removed = [];
  const { toggle, current } = runInNewContext(
    code.slice(code.indexOf("let pointRenderer;"), code.indexOf("function nearbyRacks(")) +
      "\n({ toggle: usePointCanvas, current: () => pointRenderer })",
    {
      map: {},
      L: { canvas: () => ({
        addTo() { return this; },
        remove() { removed.push(this); },
      }) },
    },
  );
  toggle(true);
  const initial = current();
  toggle(true);
  assert.equal(current(), initial);
  assert.equal(removed.length, 0);
  toggle(false);
  assert.equal(current(), null);
  assert.deepEqual(removed, [initial]);
  toggle(true);
  assert.ok(current());
  assert.notEqual(current(), initial);
});

test("Todos oculta los puntos hasta el nivel 15 y mantiene los iconos desde el 16", () => {
  const state = {
    toggle: {}, $: () => state.toggle,
    mode: "home", q: "", lineLayer: null, activeLine: "", selected: null,
    markers: { clearLayers() {} }, clearLine() {}, render() {},
    usePointCanvas(enabled) { state.canvas = enabled; },
    map: { getZoom: () => state.zoom, getBounds() {}, getSize() {} },
    sorted() { state.drawn = true; return []; },
    mapPoints: (points) => points, markerLayout() {}, located: false,
  };
  const pins = runInNewContext(
    code.slice(code.indexOf("function pins("), code.indexOf("function heading(")) + "\npins",
    state,
  );
  for (const zoom of [15, 16, 13]) {
    for (const filter of [0, 1, 2, 3, 4]) {
      Object.assign(state, { zoom, filter, drawn: false });
      pins();
      assert.equal(state.toggle.hidden, filter !== 2);
      assert.equal(state.drawn, filter !== 4 || zoom >= 16);
      assert.equal(state.canvas, filter !== 4 && zoom < 16);
    }
  }
});

test("El zoom con una mano conserva el anclaje y solo redondea al soltar", () => {
  const events = {};
  let frame, zoom = 16, center;
  const point = (y) => ({
    y,
    distanceTo: (other) => Math.abs(y - other.y),
    subtract: (offset) => point(y - offset.y),
  });
  const map = {
    mouseEventToContainerPoint: (p) => p,
    containerPointToLatLng: (p) => p.y,
    getSize: () => ({ divideBy: () => point(200) }),
    project: (anchor, level) => point(anchor * 2 ** (level - 16)),
    unproject: (p, level) => p.y / 2 ** (level - 16),
    getZoom: () => zoom, getMinZoom: () => 2, getMaxZoom: () => 19,
    _stop() {}, _moveStart() {}, _moveEnd() {},
    _move(c, z) { center = c; zoom = z; },
  };
  runInNewContext(
    code.slice(code.indexOf("let hold;"), code.indexOf('surface.addEventListener("pointerdown"')),
    {
      map, performance, clearTimeout,
      $: () => ({ addEventListener(type, fn) { events[type] = fn; } }),
      requestAnimationFrame(fn) { frame = fn; return 1; },
      cancelAnimationFrame() {},
    },
  );
  const event = (y) => ({
    touches: [point(y)], target: { closest: () => null },
    preventDefault() {}, stopImmediatePropagation() {},
  });
  events.touchstart(event(100));
  events.touchend();
  events.touchstart(event(100));
  for (const [y, expected] of [[132, 16.5], [68, 15.5], [54.5, 15.25]]) {
    events.touchmove(event(y));
    frame();
    assert.equal(zoom, expected);
    assert.ok(Math.abs((100 - center) * 2 ** (zoom - 16) + 100) < 1e-6);
  }
  events.touchend();
  assert.equal(zoom, 15);
});
