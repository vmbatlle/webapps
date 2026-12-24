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
  const next = { getBounds() {} };
  const state = {
    track: old, ends: original, alternatives: {}, report: "anterior",
    detailsOpen: true, showingSafe: false, bikePercent: 50,
    ref: original[0], located: true,
    clearPin() {}, locateIfGranted() {}, home() {},
    $: () => ({ classList: { add() {} } }),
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
  const { plan, displayRoute } = runInNewContext(
    code.slice(code.indexOf("let previousRoute"), code.indexOf("function setEnd(")) +
      code.slice(code.indexOf("function displayRoute("), code.indexOf("async function calculate(")) +
      "\n({ plan, displayRoute })",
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
});
