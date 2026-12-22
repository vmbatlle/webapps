const endpoint =
  "https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste=";

async function arrivals(stop) {
  const response = await fetch(endpoint + stop, {
    signal: AbortSignal.timeout(6000),
    redirect: "manual",
  });
  if (!response.ok) throw Error("Avanza no disponible");
  const bytes = await response.arrayBuffer();
  let html;
  try {
    html = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    html = new TextDecoder("windows-1252").decode(bytes);
  }
  if (!new RegExp("POSTE:\\s*" + stop + "\\b", "i").test(html))
    throw Error("Poste incorrecto");

  const destinos = [];
  let cells;
  const parser = new HTMLRewriter()
    .on("tr", {
      element(row) {
        const values = [];
        cells = values;
        row.onEndTag(() => {
          const [linea, destino, time] = values.map((v) =>
            v.trim().replace(/\s+/g, " "),
          );
          if (linea && destino && time) {
            const tiempo = time.replace(
              /^(\d+)\s*min(?:utos?)?\.?$/i,
              "$1 min",
            );
            destinos.push({ linea, destino, tiempo });
          }
        });
      },
    })
    .on("td.digital", {
      element() {
        cells?.push("");
      },
      text(chunk) {
        if (cells?.length) cells[cells.length - 1] += chunk.text;
      },
    });
  await parser.transform(new Response(html)).arrayBuffer();
  if (!destinos.length) throw Error("Sin llegadas");
  return { destinos };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const match = /^\/api\/avanza\/(\d{1,5})$/.exec(url.pathname);
    if (!match) return new Response("No encontrado", { status: 404 });
    if (request.method !== "GET")
      return new Response(null, { status: 405, headers: { Allow: "GET" } });
    url.search = "";
    const cache = caches.default;
    const cached = await cache.match(url.href);
    if (cached) return cached;
    try {
      const result = Response.json(await arrivals(match[1]), {
        headers: { "Cache-Control": "public, max-age=0, s-maxage=15" },
      });
      ctx.waitUntil(cache.put(url.href, result.clone()));
      return result;
    } catch {
      return Response.json(
        { error: "Sin datos de Avanza" },
        {
          status: 502,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }
  },
};
