// La navegación debe pasar siempre por Access. No guardar sesiones ni datos de movilidad.
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    !["/", "/index.html"].includes(url.pathname)
  )
    return;
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          `<!doctype html><html lang="es"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>ZaraGo · Sin conexión</title>
    <style>body{color-scheme:light dark;background:Canvas;color:CanvasText;font:1rem/1.5 system-ui;text-align:center;padding:18vh 1rem}a{display:inline-block;background:#2059ef;color:white;padding:.75rem 1.5rem;border-radius:1rem;text-decoration:none}</style>
    <h1>ZaraGo</h1><p>Comprueba tu conexión para consultar el mapa y las llegadas.</p>
    <a href="/">Reintentar</a></html>`,
          {
            status: 503,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  );
});
