import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code = readFileSync(new URL("../dist/app.js", import.meta.url), "utf8");

test("Pide las rutas originales de ambos perfiles sin puntos intermedios", async () => {
  const calls = [];
  const request = runInNewContext(
    code.slice(
      code.indexOf("async function requestRoute("),
      code.indexOf("function displayRoute("),
    ) + "\nrequestRoute",
    {
      AbortSignal,
      cycling: { elevation: () => null, analyze: () => ({}) },
      fetch: async (url) => {
        calls.push(new URL(url).searchParams);
        return Response.json({
          features: [
            {
              geometry: {
                type: "LineString",
                coordinates: [
                  [-0.88, 41.65],
                  [-0.89, 41.65],
                ],
              },
              properties: { "track-length": 900, "total-time": 180 },
            },
          ],
        });
      },
    },
  );
  const ends = [
    [41.65, -0.88],
    [41.65, -0.89],
  ];
  assert.equal((await request(ends, "shortest")).seconds, 180);
  await request(ends, "safety");
  for (const q of calls)
    assert.equal(q.get("lonlats"), "-0.880000,41.650000|-0.890000,41.650000");
  assert.deepEqual(
    calls.map((q) => q.get("profile")),
    ["fastbike", "safety"],
  );
  assert.deepEqual(
    calls.map((q) => q.get("alternativeidx")),
    ["0", "0"],
  );
});

test("Conserva la ruta al cancelar y solo la retira tras dibujar la nueva", () => {
  const events = [];
  const original = [[41.65, -0.88], [41.66, -0.89]];
  const old = { remove: () => events.push("retirar") };
  const next = { getBounds() {}, remove() {} };
  const label = {};
  const button = {
    classList: { toggle(_, active) { button.active = active; } },
    querySelector: () => label,
  };
  const state = {
    track: old, ends: original, alternatives: {}, report: "anterior",
    detailsOpen: true, showingSafe: false, bikePercent: 50,
    ref: original[0], located: true,
    clearPin() {}, locateIfGranted() {}, home() {},
    $: () => button,
    cycling: { types: {} }, cycleReport: () => "",
    map: { distance: () => 0, flyToBounds() {} },
    L: {
      polyline() {},
      featureGroup: () => ({
        addTo() {
          events.push("dibujar");
          return next;
        },
      }),
    },
    showNetwork() {}, setSheetSwipedAway() {}, main: {},
    mobile: () => false, motion: () => ({}),
  };
  const { plan, displayRoute, finishRoute } = runInNewContext(
    code.slice(code.indexOf("let previousRoute"), code.indexOf("function setEnd(")) +
      code.slice(code.indexOf("function displayRoute("), code.indexOf("async function calculate(")) +
      "\n({ plan, displayRoute, finishRoute })",
    state,
  );
  const destination = { pos: original[1] };
  plan(destination);
  assert.equal(state.ends[1], destination);
  plan();
  assert.equal(state.track, old);
  assert.equal(state.ends, original);
  assert.equal(state.report, "anterior");
  plan(destination);
  assert.deepEqual(events, []);
  state.alternatives = {
    original,
    shortest: { line: original, analysis: { conflicts: [], percent: 30 } },
  };
  const layers = state.L.featureGroup;
  state.L.featureGroup = () => {
    throw Error("No se pudo crear la capa");
  };
  assert.throws(() => displayRoute(false), /crear la capa/);
  assert.deepEqual(events, []);
  state.L.featureGroup = layers;
  displayRoute(false);
  assert.deepEqual(events, ["dibujar", "retirar"]);
  assert.equal(state.track, next);
  assert.equal(button.active, true);
  assert.equal(label.textContent, "Ver ruta");
  finishRoute();
  assert.equal(button.active, false);
  assert.equal(label.textContent, "Ruta en bici");
});

test("Colocar el pin respeta el filtro y el botón superior prioriza la ruta en curso", () => {
  const button = {};
  const state = {
    $: (id) => id === "route" ? button : {},
    L: { marker: () => ({ addTo: () => ({ remove() {} }) }) },
    performance, map: {}, destinationIcon: {}, main: {}, panel() {},
    located: true, ref: [41.65, -0.88], version: 0, track: null,
    pin: null, locateIfGranted() {},
  };
  const dropPin = runInNewContext(
    code.slice(code.indexOf("function home("), code.indexOf("function tramBadge(")) +
      code.slice(code.indexOf("let previousRoute"), code.indexOf("function setEnd(")) +
      code.slice(code.indexOf('$("route").onclick'), code.indexOf('map.on("contextmenu"')) +
      "\ndropPin",
    state,
  );
  for (const filter of [0, 1, 2, 3, 4, null]) {
    state.filter = filter;
    dropPin({ lat: 41.66, lng: -0.89 });
    assert.equal(state.filter, filter);
    const pin = state.pin;
    button.onclick();
    assert.equal(state.ends[1], pin);
    assert.equal(state.filter, filter);
    assert.equal(state.pin, null);
  }
  const ends = state.ends;
  state.track = {};
  dropPin({ lat: 41.67, lng: -0.90 });
  button.onclick();
  assert.equal(state.ends, ends);
  assert.equal(state.mode, "route");
});

test("Cerrar fichas, abrir favoritos y elegir destinos conserva el filtro", () => {
  const state = {
    restoreRoute() {}, main: {}, panel() {}, version: 0, track: null, ends: [], field: 1,
  };
  const { home, setEnd } = runInNewContext(
    code.slice(code.indexOf("function home("), code.indexOf("function tramBadge(")) +
      code.slice(code.indexOf("function setEnd("), code.indexOf("function routeSummary(")) +
      "\n({ home, setEnd })",
    state,
  );
  for (const filter of [0, 1, 2, 3, 4, null]) {
    Object.assign(state, { filter, mode: "detail", selected: { t: filter } });
    home();
    assert.equal(state.filter, filter);
    assert.equal(state.selected, null);
    home("fav");
    assert.equal(state.filter, filter);
    home("route");
    setEnd({ pos: [41.66, -0.89] }, { recenter: false });
    assert.equal(state.filter, filter);
  }
});

test("Editar los extremos no modifica la ruta guardada aunque cambie la ubicación", () => {
  const original = [
    { name: "Mi ubicación", pos: [41.65, -0.88], followLocation: true },
    { name: "Destino", pos: [41.66, -0.89] },
  ];
  const track = {};
  const state = {
    track, ends: original, alternatives: {}, report: "anterior", detailsOpen: true,
    showingSafe: true, bikePercent: 60, main: {}, version: 0, routing: false,
    $: () => ({}), draw() {}, clearPin() {}, home() {}, panel() {},
    located: true, mode: "route", ref: [41.67, -0.90], pins() {},
  };
  const { editEnd, setEnd, updateRouteLocation, plan } = runInNewContext(
    code.slice(code.indexOf("let previousRoute"), code.indexOf("function routeSummary(")) +
      code.slice(code.indexOf("function updateRouteLocation("), code.indexOf("async function locate(")) +
      "\n({ editEnd, setEnd, updateRouteLocation, plan })",
    state,
  );
  editEnd(1);
  updateRouteLocation();
  assert.equal(state.ends[0].pos, state.ref);
  setEnd({ name: "Otro destino", pos: [41.68, -0.91] }, { recenter: false });
  assert.equal(state.ends[1].name, "Otro destino");
  plan();
  assert.equal(state.track, track);
  assert.equal(state.ends, original);
  assert.deepEqual(state.ends[0].pos, [41.65, -0.88]);
  assert.equal(state.ends[1].name, "Destino");
  assert.equal(state.report, "anterior");
});
