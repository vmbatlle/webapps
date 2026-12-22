import { test } from "node:test";
import assert from "node:assert/strict";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { readFileSync } from "node:fs";

test("Avanza valida el poste, procesa la tabla y reutiliza respuestas válidas", async (t) => {
  let calls = 0;
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      workers: [
        {
          name: "zarago",
          modules: true,
          scriptPath: "src/index.js",
          compatibilityDate: "2026-09-29",
          outboundService: async (request) => {
            calls++;
            if (request.url.endsWith("=720"))
              return new Response("Request Rejected");
            const sample = process.env.AVANZA_FIXTURE
              ? readFileSync(process.env.AVANZA_FIXTURE)
              : Buffer.from(
                  '<h4>POSTE: 688</h4><table><tr><td class="digital">58</td><td class="digital">ESPAÑA</td><td class="digital">24 minutos.</td></tr></table>',
                  "latin1",
                );
            return new Response(sample);
          },
        },
      ],
    }),
  );
  t.after(() => mf.dispose());
  const get = (id) =>
    mf.dispatchFetch("https://zarago.vmbatlle.com/api/avanza/" + id);
  assert.equal((await get("abc")).status, 404);
  assert.equal(calls, 0);
  assert.equal((await get("720")).status, 502);
  assert.equal((await get("719")).status, 502);
  const a = await (await get("688")).json();
  assert.equal(a.destinos[0].tiempo, "24 min");
  assert.equal(
    a.destinos[0].destino,
    process.env.AVANZA_FIXTURE ? "FUENTE JUNQUERA" : "ESPAÑA",
  );
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.deepEqual(await (await get("688?x=1")).json(), a);
  assert.equal(calls, 3);
});
