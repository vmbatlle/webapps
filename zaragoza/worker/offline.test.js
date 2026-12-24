import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code = readFileSync(new URL("../dist/sw.js", import.meta.url), "utf8");
const origin = "https://example.invalid";

function worker(fetch) {
  const handlers = {};
  const cached = [];
  runInNewContext(code, {
    URL, Response, fetch,
    self: {
      location: { origin },
      addEventListener(type, fn) { handlers[type] = fn; },
    },
    caches: {
      async match(request) {
        cached.push(request);
        return new Response("local");
      },
    },
  });
  return {
    cached,
    request(path, mode = "navigate") {
      let response;
      handlers.fetch({
        request: { url: new URL(path, origin).href, mode, method: "GET" },
        respondWith(value) { response = value; },
      });
      return response;
    },
  };
}

test("La copia local no sustituye una respuesta de Access", async () => {
  for (const status of [302, 401, 403, 503]) {
    const sw = worker(async () => new Response(null, { status }));
    assert.equal((await sw.request("/")).status, status);
    assert.equal(sw.cached.length, 0);
  }
});

test("Al perder la red solo se recupera la aplicación y sus archivos conocidos", async () => {
  const sw = worker(async () => { throw TypeError("sin conexión"); });
  for (const path of ["/", "/index.html"])
    assert.equal(await (await sw.request(path)).text(), "local");
  for (const path of ["/cdn-cgi/access/login", "/api", "https://tile.openstreetmap.org/0/0/0.png"]) {
    assert.equal(sw.request(path), undefined);
    assert.equal(sw.request(path, "cors"), undefined);
  }
  assert.equal(sw.request("/app.js?v=antigua", "cors"), undefined);
  const asset = code.match(/\/app\.js\?v=[0-9a-f]+/)[0];
  assert.equal(await (await sw.request(asset, "cors")).text(), "local");
});
