import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const app = readFileSync(new URL("../dist/app.js", import.meta.url), "utf8");
const source = app.slice(app.indexOf("let locationRequest"), app.indexOf("const sheet ="));

function start(state, previous, failures = []) {
  const events = {};
  const view = { reads: 0, position: null, centers: 0 };
  const doc = {
    hidden: false,
    addEventListener(name, fn) { events[name] = fn; },
  };
  const context = {
    document: doc, window: doc, $: () => ({}), setInterval() {},
    setTimeout: (callback) => callback(),
    navigator: {
      permissions: { query: async () => ({ state }) },
      geolocation: {
        getCurrentPosition(resolve, reject) {
          view.reads++;
          if (failures.length) return reject({ code: failures.shift() });
          resolve({ coords: { latitude: 41.66, longitude: -0.91 } });
        },
      },
    },
    localStorage: {
      zaraLocation: previous ? "on" : undefined,
      removeItem(key) { delete this[key]; },
    },
    map: { getCenter: () => ({ equals: () => true }), getZoom: () => 16 },
    dot: {
      getElement() {},
      setLatLng(pos) { view.position = [...pos]; return this; },
      addTo() {},
    },
    focus(pos, zoom, initial) {
      view.centers++;
      view.initial = initial;
    },
    draw() {},
    mode: "home", field: 0, version: 0, located: false, q: "", pin: null, track: null,
  };
  const locate = runInNewContext(source + "\nlocateIfGranted", context);
  return { locate, view, doc, events };
}

test("Al reabrir con permiso previo y prompt se localiza sin repetir avisos", async () => {
  const { locate, view, doc, events } = start("prompt", true);
  await Promise.all([locate(), locate()]);
  await locate();
  assert.equal(view.reads, 1);
  assert.deepEqual(view.position, [41.66, -0.91]);
  assert.equal(view.initial, true);
  assert.equal(view.centers, 1);
  doc.hidden = true;
  events.visibilitychange();
  await locate();
  assert.equal(view.reads, 1);
  doc.hidden = false;
  await locate();
  assert.equal(view.reads, 2);
  assert.equal(view.centers, 1);
});

test("Respeta la primera visita y la denegación del permiso", async () => {
  for (const [state, previous] of [["prompt", false], ["denied", true]]) {
    const { locate, view } = start(state, previous);
    await locate();
    assert.equal(view.reads, 0);
    assert.equal(view.position, null);
  }
});

test("Solo reintenta una vez ante un fallo temporal inicial", async () => {
  for (const code of [2, 3]) {
    const { locate, view } = start("granted", false, [code]);
    await locate();
    assert.equal(view.reads, 2);
    assert.equal(view.centers, 1);
  }
  const { locate, view } = start("granted", true, [3, 3, 3]);
  await locate();
  assert.equal(view.reads, 2);
  assert.equal(view.position, null);
});
