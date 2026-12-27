const bundle = {"version":"e4d58a9c2f66dc83","urls":["/leaflet.js?v=db49d009c841f5ca","/icons.js?v=3411692820cb8d47","/data.js?v=949ba7db8065471e","/cycleways.js?v=87c2ebc795f84de4","/streets.js?v=699339b8b62eda15","/transit.js?v=4ae90d4240058c54","/cycling.js?v=4b8ea9d5ebd05fbc","/basemap.js?v=357792d4b0b71039","/local-map.js?v=c14ca449e0adce93","/app.js?v=ca5d468f38b04f20","/leaflet.css?v=337bfca5cabd03b3","/app.css?v=947b28e754d472c1","/manifest.webmanifest?v=5e66354f212c9c29","/400.ttf?v=b0ae3e89a7","/600.ttf?v=b79a2ea7a3","/700.ttf?v=2a8e7f713e","/800.ttf?v=b00c1f73dd","/900.ttf?v=77358708aa","/icons/icon-192.png","/icons/icon-512.png","/icons/apple-touch-icon.png","/icons/maskable-512.png"],"fallback":"<!doctype html>\n<html data-offline lang=\"es\" data-build=\"e4d58a9c2f66dc83\">\n  <head>\n    <meta charset=\"utf-8\" />\n    <meta\n      name=\"viewport\"\n      content=\"width=device-width, initial-scale=1, viewport-fit=cover\"\n    />\n    <title>ZaraGo · Movilidad en Zaragoza</title>\n    <link\n      rel=\"manifest\"\n      href=\"manifest.webmanifest?v=5e66354f212c9c29\"\n      crossorigin=\"use-credentials\"\n    />\n    <link\n      rel=\"apple-touch-icon\"\n      sizes=\"180x180\"\n      href=\"/icons/apple-touch-icon.png\"\n    />\n    <link\n      rel=\"icon\"\n      type=\"image/png\"\n      sizes=\"192x192\"\n      href=\"/icons/icon-192.png\"\n    />\n    <meta name=\"apple-mobile-web-app-title\" content=\"ZaraGo\" />\n    <meta name=\"apple-mobile-web-app-capable\" content=\"yes\" />\n    <meta name=\"mobile-web-app-capable\" content=\"yes\" />\n    <meta name=\"theme-color\" content=\"#ffffff\" />\n    <script>\n      (() => {\n        const media = matchMedia(\"(prefers-color-scheme: dark)\");\n        let mode = \"system\";\n        try {\n          const saved = localStorage.getItem(\"zarago.theme\");\n          if (saved === \"dark\" || saved === \"light\") mode = saved;\n        } catch {}\n        function apply() {\n          const dark = mode === \"system\" ? media.matches : mode === \"dark\";\n          document.documentElement.dataset.theme = dark ? \"dark\" : \"light\";\n          document.documentElement.dataset.preference = mode;\n          document.querySelector('meta[name=\"theme-color\"]').content = dark\n            ? \"#151f31\"\n            : \"#ffffff\";\n        }\n        apply();\n        media.addEventListener(\"change\", apply);\n        document.addEventListener(\"DOMContentLoaded\", () => {\n          const picker = document.getElementById(\"theme\");\n          picker.value = mode;\n          picker.addEventListener(\"change\", () => {\n            mode = picker.value;\n            apply();\n            try {\n              localStorage.setItem(\"zarago.theme\", mode);\n            } catch {}\n          });\n        });\n      })();\n    </script>\n    <link rel=\"stylesheet\" href=\"leaflet.css?v=337bfca5cabd03b3\" />\n    <link rel=\"stylesheet\" href=\"app.css?v=947b28e754d472c1\" />\n  </head>\n  <body>\n    <div id=\"map\"></div>\n    <header>\n      <div class=\"brand\">\n        <svg width=\"37\" height=\"37\" viewBox=\"0 0 40 40\">\n          <rect width=\"40\" height=\"40\" rx=\"13\" fill=\"#2059ef\" />\n          <path\n            d=\"M10 12H29L11 28H30\"\n            stroke=\"white\"\n            fill=\"none\"\n            stroke-width=\"5\"\n            stroke-linejoin=\"round\"\n          />\n          <circle cx=\"30\" cy=\"28\" r=\"4\" fill=\"#7cf2cc\" /></svg\n        >Zara<span>Go</span><span class=\"beta\">BETA</span>\n        <small id=\"connection\" role=\"status\"></small>\n      </div>\n      <div class=\"city\"><i data-lucide=\"map-pin\"></i>Zaragoza</div>\n      <button id=\"settings\" aria-label=\"Configuración\">\n        <i data-lucide=\"settings\"></i>\n      </button>\n      <dialog id=\"preferences\" aria-labelledby=\"prefs-title\">\n        <form method=\"dialog\">\n          <h2 id=\"prefs-title\">Configuración</h2>\n          <button aria-label=\"Cerrar configuración\">\n            <i data-lucide=\"x\"></i>\n          </button>\n        </form>\n        <fieldset id=\"offline-options\">\n          <legend>Apariencia y conexión</legend>\n          <label>Tema\n            <select id=\"theme\" aria-label=\"Tema de la aplicación\">\n              <option value=\"system\">Sistema</option>\n              <option value=\"light\">Claro</option>\n              <option value=\"dark\">Oscuro</option>\n            </select>\n          </label>\n          <label>Mapa\n            <select id=\"base-map\" aria-describedby=\"offline-state\">\n              <option value=\"auto\">Automático</option>\n              <option value=\"local\">Mapa local</option>\n              <option value=\"osm\">OpenStreetMap (OSM)</option>\n            </select>\n          </label>\n          <small id=\"offline-state\" role=\"status\"></small>\n          <label><span>Ahorro de datos\n            <small id=\"save-data-help\">Consulta llegadas y bicicletas solo al pedirlo.</small>\n          </span><input id=\"save-data\" type=\"checkbox\" role=\"switch\" aria-label=\"Ahorro de datos\" aria-describedby=\"save-data-help\" /></label>\n        </fieldset>\n        <fieldset id=\"services\">\n          <legend>Mostrar en el mapa y las búsquedas</legend>\n        </fieldset>\n        <fieldset>\n          <legend>Ruta en bici</legend>\n          <label\n            >Ruta preferida\n            <select id=\"default-profile\">\n              <option value=\"shortest\">Más corta</option>\n              <option value=\"safety\">Segura</option>\n            </select>\n          </label>\n          <label\n            >Velocidad media\n            <select id=\"bike-speed\">\n              <option value=\"brouter\" selected>Auto (BRouter)</option>\n              <option value=\"10\">10 km/h</option>\n              <option value=\"12\">12 km/h</option>\n              <option value=\"15\">15 km/h</option>\n              <option value=\"18\">18 km/h</option>\n              <option value=\"20\">20 km/h</option>\n              <option value=\"25\">25 km/h</option>\n            </select>\n          </label>\n        </fieldset>\n        <details>\n          <summary>Aviso legal y privacidad</summary>\n          <p>\n            ZaraGo es una aplicación independiente en beta privada. Los tiempos,\n            la disponibilidad y los itinerarios son orientativos. Respeta la\n            señalización de cada vía.\n          </p>\n          <p>\n            Cloudflare gestiona el acceso y recibe datos técnicos como la IP y\n            el identificador de acceso. El navegador conserva la sesión, tus\n            favoritos, preferencias y si ya activaste la ubicación. Puedes\n            borrarlos en los ajustes del sitio. El dispositivo guarda una copia de\n            la aplicación, el plano municipal y los recorridos para su uso sin\n            conexión. Cualquiera con acceso a este dispositivo puede abrirla\n            sin red. La copia no incluye la sesión ni las consultas en directo.\n          </p>\n          <p>\n            Con tu permiso se consulta la ubicación mientras la aplicación está\n            visible. Puedes revocarlo en el dispositivo. ZaraGo no guarda tus\n            coordenadas. OpenStreetMap recibe las zonas visibles y BRouter\n            recibe los puntos al calcular una ruta.\n          </p>\n          <p>\n            Para las llegadas de bus, ZaraGo envía el número de poste a Avanza\n            y, si hace falta, al Ayuntamiento. El navegador consulta el tranvía\n            y Bizi directamente. Al abrir un enlace externo, el proveedor\n            recibe tu dirección IP.\n          </p>\n          <p>Fuentes y condiciones de uso</p>\n          <p>El plano local se ha elaborado con datos de la jerarquía viaria del Ayuntamiento de Zaragoza (IDEZar).</p>\n          <a href=\"https://www.zaragoza.es/sede/portal/aviso-legal#condiciones\"\n            >Ayuntamiento de Zaragoza</a\n          >\n          <a href=\"https://www.openstreetmap.org/copyright\"\n            >© OpenStreetMap y colaboradores</a\n          >\n          <a href=\"https://www.cloudflare.com/es-es/privacypolicy/\"\n            >Cloudflare</a\n          >\n          <a href=\"https://www.aepd.es/\"\n            >Agencia Española de Protección de Datos</a\n          >\n        </details>\n        <small id=\"app-version\">Versión 0.1.0</small>\n      </dialog>\n      <button id=\"fav\" aria-label=\"Favoritos\">\n        <i data-lucide=\"heart\"></i>Favoritos</button\n      ><button id=\"route\" class=\"primary\">\n        <i data-lucide=\"route\"></i><span>Ruta en bici</span>\n      </button>\n    </header>\n    <main>\n      <div id=\"top\"></div>\n      <div id=\"sheet-edge\" aria-hidden=\"true\"></div>\n      <section>\n        <button id=\"handle\" aria-label=\"Cambiar tamaño\"></button>\n        <div id=\"title\"></div>\n        <div id=\"list\"></div>\n      </section>\n    </main>\n    <div id=\"cycle-key\" hidden aria-label=\"Red ciclista municipal\"></div>\n    <aside>\n      <button id=\"bus-lines\" hidden aria-label=\"Líneas de bus\" title=\"Líneas de bus\">\n        <i data-lucide=\"list\"></i>\n      </button>\n      <button id=\"bizi-toggle\" hidden aria-label=\"Mostrar anclajes libres\" title=\"Mostrar anclajes libres\">\n        <i data-lucide=\"circle-parking\"></i>\n      </button>\n      <button id=\"gps\" aria-label=\"Mi ubicación\">\n        <i data-lucide=\"locate-fixed\"></i>\n      </button>\n      <div>\n        <button onclick=\"map.zoomIn()\" aria-label=\"Acercar\">+</button\n        ><button onclick=\"map.zoomOut()\" aria-label=\"Alejar\">−</button>\n      </div>\n    </aside>\n    <div id=\"toast\" role=\"status\"></div>\n    <script src=\"leaflet.js?v=db49d009c841f5ca\"></script>\n    <script src=\"icons.js?v=3411692820cb8d47\"></script>\n    <script src=\"data.js?v=949ba7db8065471e\"></script>\n    <script src=\"transit.js?v=4ae90d4240058c54\"></script>\n    <script src=\"cycleways.js?v=87c2ebc795f84de4\"></script>\n    <script src=\"streets.js?v=699339b8b62eda15\"></script>\n    <script src=\"basemap.js?v=357792d4b0b71039\"></script>\n    <script src=\"local-map.js?v=c14ca449e0adce93\"></script>\n    <script src=\"cycling.js?v=4b8ea9d5ebd05fbc\"></script>\n    <script src=\"app.js?v=ca5d468f38b04f20\"></script>\n    <script>\n      window.addEventListener(\"DOMContentLoaded\", async () => {\n        const status = document.getElementById(\"offline-state\");\n        const name = \"zarago-offline-\" + document.documentElement.dataset.build;\n        const check = async () => {\n          try {\n            if (await caches.match(\"/\", { cacheName: name })) {\n              status.textContent = \"Disponible sin conexión en este dispositivo.\";\n              return true;\n            }\n          } catch {\n            // El navegador puede impedir el acceso a la caché.\n          }\n          return false;\n        };\n        try {\n          const sw = navigator.serviceWorker;\n          sw.addEventListener(\"controllerchange\", check);\n          const offline = document.documentElement.hasAttribute(\"data-offline\");\n          const available = await check();\n          if (offline) return;\n          const registration = await sw.register(\"/sw.js\", { updateViaCache: \"none\" });\n          const watch = () => {\n            const worker = registration.installing;\n            if (!worker) return;\n            worker.addEventListener(\"statechange\", () => {\n              if (worker.state === \"installed\")\n                check();\n            });\n          };\n          registration.addEventListener(\"updatefound\", watch);\n          watch();\n          if (!available && registration.active && !registration.installing)\n            await registration.update();\n          await check();\n        } catch {\n          await check();\n        }\n      });\n    </script>\n  </body>\n</html>\n"};
// La primera línea se genera con prepare_offline.py.
const prefix = "zarago-offline-";
const current = prefix + bundle.version;
const allowed = new Set(bundle.urls);

async function download(url) {
  const response = await fetch(url, {
    credentials: "same-origin",
    redirect: "error",
    cache: url.includes("?v=") ? "force-cache" : "no-cache",
  });
  const type = response.headers.get("content-type") || "";
  if (response.status !== 200 || response.redirected ||
      type.includes("text/html"))
    throw Error("Respuesta inesperada");
  const body = await response.arrayBuffer();
  if (url.includes("?v=")) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", body));
    const hex = Array.from(hash, (n) => n.toString(16).padStart(2, "0")).join("");
    if (!hex.startsWith(url.split("?v=")[1])) throw Error("Recurso desactualizado");
  }
  // Descartar cabeceras de sesión y de la infraestructura.
  return new Response(body, { headers: { "Content-Type": type } });
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(current);
    const page = new Response(bundle.fallback, {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
    });
    const previous = (await caches.keys()).filter((key) => key.startsWith(prefix));
    for (const url of bundle.urls) {
      let response;
      if (url.includes("?v=")) {
        for (const key of previous) {
          response = await caches.match(url, { cacheName: key });
          if (response) break;
        }
      }
      await cache.put(url, response || await download(url));
    }
    await cache.put("/", page);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys())
      if (key.startsWith(prefix) && key !== current) await caches.delete(key);
    await self.clients.claim();
  })());
});

async function navigate(request) {
  try {
    // Devolver también redirecciones de Access y errores HTTP sin sustituirlos.
    return await fetch(request);
  } catch {
    const page = await caches.match("/", { cacheName: current });
    return page || Response.error();
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    if (url.pathname === "/" || url.pathname === "/index.html")
      event.respondWith(navigate(request));
    return;
  }
  if (allowed.has(url.pathname + url.search))
    event.respondWith(caches.match(request, { cacheName: current })
      .then((response) => response || fetch(request)));
});
