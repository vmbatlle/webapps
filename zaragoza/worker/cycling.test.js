import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code = readFileSync(
  new URL("../dist/cycling.js", import.meta.url),
  "utf8",
);
const pos = (x) => [41.65, -0.88 + x / 83100];
const network = {
  lane: [[pos(0), pos(30)]],
  side: [[pos(60), pos(30)]],
  path: [[pos(60), pos(90)]],
  calm: [[pos(90), pos(120)]],
};
const cycling = runInNewContext(code + "\ncycling", { cycleways: network });

test("Clasifica por metros en ambos sentidos y excluye la vía pacificada del total ciclista", () => {
  for (const line of [
    [pos(0), pos(120)],
    [pos(120), pos(0)],
  ]) {
    const result = cycling.analyze(line, 121);
    assert.equal(result.percent, 75);
    assert.equal(result.rows.find((r) => r.type === "calm").percent, 25);
    assert.equal(
      result.rows.reduce((n, r) => n + r.distance, 0),
      121,
    );
    assert.equal(
      result.rows.reduce((n, r) => n + r.percent, 0),
      100,
    );
    assert.equal(result.parts.length, 4);
  }
});

test("Un cruce perpendicular no cuenta como carril bici", () => {
  const line = [
    [41.6499, -0.88],
    [41.6501, -0.88],
  ];
  assert.equal(cycling.analyze(line, 22).rows[0].type, "other");
  const messages = [
    ["Longitude", "Latitude", "WayTags"],
    [-880000, 41650100, "highway=footway"],
  ];
  assert.equal(cycling.analyze(line, 22, messages).rows[0].type, "walk");
});

test("Una calle paralela fuera de tolerancia queda sin identificar", () => {
  const line = [pos(0), pos(60)].map(([lat, lon]) => [lat + 0.00015, lon]);
  assert.equal(cycling.analyze(line, 60).percent, 0);
});

test("Salvador Allende a Delicias Salidas prioriza vías ciclistas con un desvío moderado", () => {
  function sample(length, seconds, percent, road, walk) {
    return {
      length,
      seconds,
      analysis: {
        percent,
        rows: [
          { type: "road", distance: road },
          { type: "walk", distance: walk },
        ],
      },
    };
  }
  const base = sample(4478, 816, 71, 828, 68);
  const better = sample(4713, 842, 79, 446, 114);
  assert.ok(cycling.shouldCompare(base));
  assert.ok(cycling.preferAlternative(base, better));
  assert.ok(!cycling.preferAlternative(base, sample(4317, 804, 77, 0, 330)));
  assert.ok(!cycling.preferAlternative(base, { ...better, length: 5000 }));
  assert.ok(!cycling.preferAlternative(base, { ...better, seconds: 1000 }));
  assert.ok(!cycling.shouldCompare(sample(1200, 240, 94, 72, 0)));
});

test("Busca el carril paralelo sin reclasificar la calzada original", () => {
  const offset = (x) => [pos(x)[0] + 30 / 111100, pos(x)[1]];
  const graph = {
    lane: [
      [pos(-30), pos(0)],
      [pos(180), pos(210)],
    ],
    side: [[offset(0), offset(180)]],
    calm: [[pos(0), pos(180)]],
  };
  function analyze(graph) {
    const engine = runInNewContext(code + "\ncycling", { cycleways: graph });
    const analysis = engine.analyze([pos(-30), pos(210)], 240, [
      ["Longitude", "Latitude", "WayTags"],
      [pos(210)[1] * 1e6, pos(210)[0] * 1e6, "highway=primary"],
    ]);
    return engine.parallelPoint({ analysis });
  }
  assert.equal(analyze(graph), null);
  const via = analyze({ ...graph, calm: [] });
  assert.ok(Math.abs(via[0] - offset(90)[0]) < 0.000001);
  assert.ok(Math.abs(via[1] - offset(90)[1]) < 0.000001);
  assert.equal(analyze({ ...graph, calm: [], side: [] }), null);
});
