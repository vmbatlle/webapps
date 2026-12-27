import test from "node:test";
import assert from "node:assert/strict";
import worker, { lookup, municipal } from "./src/index.js";

test("Conserva las dos llegadas, el cero y las líneas alfanuméricas", () => {
  const destinos = [
    { linea: "Ci1", destino: "Centro", primero: 0, segundo: "12 min." },
    { linea: "N2", destino: "Norte", primero: "-", segundo: "Sin estimación" },
  ];
  assert.deepEqual(
    municipal({ destinos }).map((d) => [d.linea, d.tiempo]),
    [
      ["Ci1", "0"],
      ["Ci1", "12 min."],
    ],
  );
  assert.deepEqual(municipal({ status: 400, destinos }), []);
  assert.deepEqual(municipal("<html>bloqueado</html>"), []);
});

test("Prueba los proveedores en orden y reutiliza únicamente los datos de ese poste", async () => {
  const calls = [];
  const sources = {
    avanza_web: async (id) => {
      calls.push(id);
      throw Error("Fallo");
    },
    pasobus: async () => [],
    zaragoza_open_data: async () => [
      { linea: "35", destino: "Centro", tiempo: "En la parada." },
    ],
  };
  for (const id of ["1", "1", "2"]) {
    const data = await lookup(id, sources);
    assert.equal(data.source, "zaragoza_open_data");
    assert.equal(data.destinos.length, 1);
  }
  assert.deepEqual(calls, ["1", "2"]);
});

test("Conserva la primera fuente válida y no inventa tiempos si fallan todas", async () => {
  let called = false;
  const data = await lookup("3", {
    avanza_web: async () => [{ linea: "42", destino: "Sur", tiempo: "2 min." }],
    pasobus: async () => {
      called = true;
      return [];
    },
  });
  assert.equal(data.source, "avanza_web");
  assert.equal(called, false);
  assert.deepEqual(await lookup("4", { pasobus: async () => [] }), {
    source: null,
    destinos: [],
  });
});

test("Rechaza identificadores y parámetros externos antes de consultar", async () => {
  for (const path of ["other-1", "1?url=otro", "-2", "123456", "1/2"]) {
    assert.equal(
      (await worker.fetch(new Request("https://example.test/api/bus/" + path)))
        .status,
      404,
    );
  }
  assert.equal(
    (
      await worker.fetch(
        new Request("https://example.test/api/bus/1", { method: "POST" }),
      )
    ).status,
    405,
  );
});

test("Las llegadas excluyen servicios retirados sin afectar a otras líneas", () => {
  const destinos = ["24", "024", "Esp", "TRA", "tra", "124", "Ci3"].map(
    (linea) => ({ linea, destino: "Centro", tiempo: "3 min" }),
  );
  assert.deepEqual(municipal({ destinos }).map((row) => row.linea), ["124", "Ci3"]);
});
