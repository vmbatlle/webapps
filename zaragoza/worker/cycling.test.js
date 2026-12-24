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
    assert.equal(result.parts.length, 3);
    assert.equal(result.rows.find((r) => r.type === "lane").percent, 50);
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

test("Las calles de 30 cuentan como pacificadas sin sustituir carriles ni aceras", () => {
  const line = [pos(0), pos(30)];
  const streets30 = [line];
  const local = runInNewContext(code + "\ncycling", {
    cycleways: {},
    streets30,
  });
  const route = local.analyze(line, 30);
  assert.equal(route.rows[0].type, "calm");
  assert.equal(route.percent, 0);
  const messages = [
    ["Longitude", "Latitude", "WayTags"],
    [line[1][1] * 1e6, line[1][0] * 1e6, "highway=footway"],
  ];
  assert.equal(local.analyze(line, 30, messages).rows[0].type, "walk");
  const overlap = runInNewContext(code + "\ncycling", {
    cycleways: network,
    streets30,
  });
  assert.equal(overlap.analyze(line, 30).rows[0].type, "lane");
});

test("Comprueba los sentidos de circulación y las excepciones ciclistas por tramo", () => {
  const wrong = (tags) =>
    cycling.againstTraffic([["WayTags"], ["highway=residential"], [tags]]);
  for (const way of [
    "cycleway",
    "residential",
    "living_street",
    "pedestrian",
  ]) {
    const tags = "highway=" + way + " oneway=yes";
    assert.equal(wrong(tags), false);
    assert.equal(wrong("reversedirection=yes " + tags), true);
    assert.equal(
      wrong("reversedirection=yes " + tags + " oneway:bicycle=no"),
      false,
    );
  }
  assert.equal(wrong("bicycle:forward=no"), true);
  assert.equal(
    wrong("oneway=yes reversedirection=yes bicycle:backward=yes"),
    false,
  );
  assert.equal(wrong("oneway=-1"), true);
  assert.equal(wrong("oneway=-1 reversedirection=yes"), false);
  assert.equal(wrong("junction=roundabout reversedirection=yes"), true);
  assert.equal(
    wrong("oneway=no oneway:bicycle=yes reversedirection=yes"),
    true,
  );
  assert.equal(
    wrong("oneway=yes reversedirection=yes cycleway=opposite_lane"),
    false,
  );
  assert.equal(
    wrong(
      "oneway=yes reversedirection=yes cycleway:left=lane cycleway:left:oneway=-1",
    ),
    false,
  );
  assert.equal(
    wrong("oneway=yes reversedirection=yes cycleway:right=shared_lane"),
    true,
  );
});

test("El aviso conserva solo los vértices del tramo en sentido contrario", () => {
  const line = [0, 1, 2, 3, 4].map((i) => [41.65, -0.88 + i / 10000]);
  const messages = [
    ["Longitude", "Latitude", "WayTags"],
    [-879900, 41650000, "highway=residential"],
    [-879700, 41650000, "highway=cycleway oneway=yes reversedirection=yes"],
    [-879600, 41650000, "highway=cycleway"],
  ];
  const result = cycling.analyze(line, 33, messages);
  assert.equal(result.wrongWay, true);
  assert.deepEqual(Array.from(result.conflicts[0]), line.slice(1, 4));
  messages[2][2] += " oneway:bicycle=no";
  assert.equal(cycling.analyze(line, 33, messages).wrongWay, false);
});

test("Desnivel acumulado con cotas, desnivel neto y datos ausentes", () => {
  const heights = [
    [0, 0, 205.75],
    [0, 0, 198],
  ];
  const e = cycling.elevation({ "filtered ascend": "1" }, heights);
  assert.equal(e.up, 1);
  assert.equal(e.down, 9);
  assert.equal(
    cycling.elevation({ "filtered ascend": "12", "plain-ascend": "5" }, [])
      .down,
    7,
  );
  assert.equal(cycling.elevation({ "filtered ascend": 0 }, []).down, null);
  assert.equal(cycling.elevation({}, heights), null);
});

test("Usa una media ciclista común y distingue los tramos a pie", () => {
  assert.equal(cycling.travelMinutes(3488, [], 15), 14);
  assert.equal(cycling.travelMinutes(4713, [], 15), 19);
  assert.equal(cycling.travelMinutes(4713, [], 20), 14);
  assert.equal(
    cycling.travelMinutes(1500, [{ type: "walk", distance: 500 }], 15),
    10,
  );
  assert.equal(cycling.travelMinutes(40, [], 15), 1);
});

test("Agrupa prioridad peatonal y 30 km/h sin mezclar tramos a pie", () => {
  const local = runInNewContext(code + "\ncycling", { cycleways: {} });
  const line = [pos(0), pos(30)];
  for (const [tags, expected] of [
    ["highway=living_street", "calm"],
    ["highway=residential maxspeed=30", "calm"],
    ["highway=pedestrian", "walk"],
    ["highway=primary", "other"],
    ["highway=cycleway", "lane"],
  ]) {
    const messages = [
      ["Longitude", "Latitude", "WayTags"],
      [line[1][1] * 1e6, 41650000, tags],
    ];
    assert.equal(local.analyze(line, 30, messages).rows[0].type, expected);
  }
});

test("Usa el tiempo del perfil salvo al elegir velocidad fija o faltar la duración", () => {
  assert.equal(cycling.travelMinutes(3000, [], "brouter", 842), 14);
  assert.equal(cycling.travelMinutes(3000, [], "brouter", 600), 10);
  assert.equal(cycling.travelMinutes(3000, [], "20", 842), 9);
  for (const seconds of [0, NaN, undefined, -1])
    assert.equal(cycling.travelMinutes(3000, [], "brouter", seconds), 12);
});
