const web = "https://zaragoza.avanzagrupo.com";
const pasobus =
  "https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste=";
const city =
  "https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/poste-autobus/tuzsa-";

function text(value) {
  return typeof value === "string" || typeof value === "number"
    ? String(value).replace(/\s+/g, " ").trim()
    : "";
}

function arrival(line, destination, time) {
  const linea = text(line),
    destino = text(destination),
    tiempo = text(time);
  if (
    /^0*(?:24|ESP|TRA)$/i.test(linea) ||
    !/^[\da-z]{1,10}$/i.test(linea) ||
    !destino ||
    destino.length > 150 ||
    !tiempo ||
    tiempo.length > 60 ||
    /^(?:[-–—]+|null|n\/?a|sin |no hay|no disponible)/i.test(tiempo)
  )
    return [];
  return [{ linea, destino, tiempo }];
}

export function municipal(data) {
  if (!Array.isArray(data?.destinos) || Number(data.status) >= 400) return [];
  return data.destinos.flatMap((d) =>
    [d?.primero, d?.segundo, d?.minutos ?? d?.tiempo].flatMap((t) =>
      arrival(d?.linea, d?.destino, t),
    ),
  );
}

async function load(url, signal, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal,
    redirect: "manual",
    cache: "no-store",
  });
  if (!response.ok) throw Error("Proveedor no disponible");
  return response;
}

async function parseTable(response, legacy) {
  const rows = [];
  let row;
  const container = legacy ? "tr" : "div.container-llegadas-info";
  const parser = new HTMLRewriter().on(container, {
    element(el) {
      row = [];
      el.onEndTag(() => {
        rows.push(...arrival(...row.slice(0, 3)));
        row = null;
      });
    },
  });
  const cells = legacy
    ? ["td.digital"]
    : ["div.info-linea", "div.info-sentido", "div.info-tiempo"];
  cells.forEach((selector, index) => {
    let slot;
    parser.on(container + " " + selector, {
      element() {
        if (!row) return;
        slot = legacy ? row.length : index;
        row[slot] = "";
      },
      text(chunk) {
        if (row && row[slot]?.length < 512) row[slot] += chunk.text;
      },
    });
  });
  await parser.transform(response).body.pipeTo(new WritableStream());
  return rows;
}

// La página del formulario es común a todos los postes.
let avanzaRetry = 0;
async function avanza(id, signal) {
  if (Date.now() < avanzaRetry) return [];
  const page = await load(web + "/lineas-y-horarios/", signal);
  const cookie = page.headers
    .getAll("Set-Cookie")
    .map((c) => c.split(";")[0])
    .join("; ");
  let nonce;
  await new HTMLRewriter()
    .on("input#avz_bus_ajax_nonce", {
      element(el) {
        nonce = el.getAttribute("value");
      },
    })
    .transform(page)
    .body.pipeTo(new WritableStream());
  if (!nonce) {
    avanzaRetry = Date.now() + 60000;
    return [];
  }
  const response = await load(web + "/wp-admin/admin-ajax.php", signal, {
    method: "POST",
    headers: cookie ? { cookie } : {},
    body: new URLSearchParams({
      action: "tiempos_de_llegada",
      selectPoste: id,
      nonce,
    }),
  });
  return parseTable(response, false);
}

const providers = {
  avanza_web: avanza,
  pasobus: async (id, signal) =>
    parseTable(await load(pasobus + id, signal), true),
  zaragoza_open_data: async (id, signal) =>
    municipal(await (await load(city + id + ".json", signal)).json()),
};

// Solo datos públicos ya normalizados. Nunca guardar la sesión de Avanza.
const recent = new Map();
export async function lookup(id, sources = providers) {
  const hit = recent.get(id);
  if (hit && Date.now() < hit.until) return hit.data;
  let data = { source: null, destinos: [] };
  for (const [source, query] of Object.entries(sources)) {
    try {
      const destinos = await query(
        id,
        AbortSignal.timeout(source === "avanza_web" ? 5000 : 2200),
      );
      if (destinos.length) {
        data = { source, destinos };
        break;
      }
    } catch {
      /* No exponer respuestas ni errores de terceros. */
    }
  }
  if (recent.size >= 256) recent.delete(recent.keys().next().value);
  recent.set(id, { data, until: Date.now() + (data.source ? 20000 : 5000) });
  return data;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const match = /^\/api\/bus\/([1-9]\d{0,4})$/.exec(url.pathname);
    if (!match || url.search) return new Response(null, { status: 404 });
    if (request.method !== "GET")
      return new Response(null, { status: 405, headers: { Allow: "GET" } });
    const data = await lookup(match[1]);
    return Response.json(data, {
      status: data.source ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    });
  },
};
