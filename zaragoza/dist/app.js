const $ = (id) => document.getElementById(id),
  main = document.querySelector("main"),
  mobile = () => innerWidth <= 760;
const types = ["Bus", "Tranvía", "Bizi", "Aparcabicis", "Todos"],
  colors = ["#2360ed", "#933ee7", "#009c71", "#324766", "#2059ef"],
  icons = ["bus-front", "tram-front", "bike", "circle-parking", "layout-grid"];
const icon = (n) => '<i data-lucide="' + n + '"></i>',
  esc = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll('"', "&quot;"),
  norm = (s) =>
    String(s)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
const map = L.map("map", {
  zoomControl: false,
  attributionControl: false,
}).setView([41.652, -0.881], 16);
L.control.attribution({ position: "bottomleft", prefix: false }).addTo(map);
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution:
    '© <a href="https://osm.org/copyright">OpenStreetMap</a> · Ayto. Zaragoza',
}).addTo(map);
let ref = [41.652, -0.881],
  located = false,
  filter = 4,
  mode = "home",
  selected,
  q = "",
  favorites = JSON.parse(localStorage.zaraFav || "[]"),
  status = {},
  track,
  ends = [],
  field = 0,
  result = "",
  timer,
  version = 0;
const all = points.map(([t, id, name, y, x, info], i) => ({
  t,
  id,
  name,
  pos: [y, x],
  info,
  i,
  key: t + "-" + id + (t === 3 ? "-" + y + "-" + x : ""),
  search: norm([name, id, info].join(" ")),
}));
const markers = L.layerGroup().addTo(map),
  dot = L.marker(ref, {
    interactive: false,
    icon: L.divIcon({ className: "dot", iconSize: [21, 21] }),
  }).addTo(map);
function focus(pos, z = map.getZoom()) {
  let size = map.getSize();
  map.setView(
    map.unproject(
      map
        .project(pos, z)
        .subtract(mobile() ? [0, (130 - size.y * 0.42) / 2] : [220, 0]),
      z,
    ),
    z,
    { animate: false },
  );
}
function notify(msg) {
  $("toast").textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").textContent = ""), 4200);
}
const render = () => lucide.createIcons(),
  saved = (p) => favorites.includes(p.key),
  heart = (p) =>
    '<button aria-label="Favorito" aria-pressed="' +
    saved(p) +
    '" class="heart ' +
    (saved(p) ? "saved" : "") +
    '" onclick="star(' +
    p.i +
    ')">' +
    icon("heart") +
    "</button>";
function star(i) {
  let p = all[i];
  favorites = saved(p)
    ? favorites.filter((k) => k !== p.key)
    : [...favorites, p.key];
  localStorage.zaraFav = JSON.stringify(favorites);
  if (mode === "detail") heading(types[p.t], heart(p));
  else rows();
  render();
}
function dist(p) {
  let d = map.distance(ref, p.pos);
  return d < 1000 ? Math.round(d) + " m" : (d / 1000).toFixed(1) + " km";
}
function sorted() {
  return all
    .filter(
      (p) =>
        (mode !== "fav" || saved(p)) &&
        (filter === 4 || p.t === filter) &&
        norm(q)
          .split(" ")
          .every((w) => p.search.includes(w)),
    )
    .sort((a, b) => map.distance(ref, a.pos) - map.distance(ref, b.pos));
}
function pins() {
  markers.clearLayers();
  if (mode === "route" && !q) {
    ends.forEach((v, i) => {
      if (v)
        L.marker(v.pos, {
          icon: L.divIcon({
            className: "pin",
            iconSize: [36, 36],
            html:
              '<strong class="pin" style="--c:#2059ef">' +
              (i ? "B" : "A") +
              "</strong>",
          }),
        }).addTo(markers);
    });
    return;
  }
  let placed = [map.latLngToContainerPoint(ref)],
    bounds = map.getBounds(),
    group = sorted().filter((p) => bounds.contains(p.pos));
  if (selected) group.unshift(selected);
  if (filter === 4 && !q)
    group.sort((a, b) =>
      a === selected
        ? -1
        : b === selected
          ? 1
          : [2, 0, 1, 3][a.t] - [2, 0, 1, 3][b.t],
    );
  for (let p of group) {
    let xy = map.latLngToContainerPoint(p.pos);
    if (
      filter === 4 &&
      !q &&
      p.t === 3 &&
      p !== selected &&
      placed.some((v) => xy.distanceTo(v) < (mobile() ? 112 : 158))
    )
      continue;
    if (
      p !== selected &&
      placed.some(
        (v) =>
          xy.distanceTo(v) < (map.getZoom() > 17 ? 43 : mobile() ? 78 : 109),
      )
    )
      continue;
    placed.push(xy);
    L.marker(p.pos, {
      title: p.name,
      icon: L.divIcon({
        className: "",
        iconSize: [36, 36],
        html:
          '<div style="--c:' +
          colors[p.t] +
          '" class="pin ' +
          (p === selected ? "chosen" : "") +
          '">' +
          icon(icons[p.t]) +
          "</div>",
      }),
    })
      .on("click", () => openPoint(p.i))
      .addTo(markers);
  }
  render();
}
function heading(label, extra = "") {
  $("title").innerHTML =
    (mode === "home" && !q
      ? ""
      : '<button aria-label="Cerrar" onclick="home()">' +
        icon("x") +
        "</button>") +
    "<h2>" +
    label +
    "</h2>" +
    extra;
}
function panel() {
  $("top").innerHTML =
    '<label class="search">' +
    icon("search") +
    '<input id="query" type="search" placeholder="Buscar parada, línea o estación" value="' +
    esc(q) +
    '"></label><div class="filters">' +
    [4, 0, 1, 2, 3]
      .map(
        (t) =>
          '<button style="--c:' +
          colors[t] +
          '" class="' +
          (filter === t ? "on" : "") +
          '" onclick="choose(' +
          t +
          ')">' +
          icon(icons[t]) +
          types[t] +
          "</button>",
      )
      .join("") +
    "</div>";
  $("query").oninput = (e) => {
    q = e.target.value;
    if (mode === "detail") {
      mode = "home";
      selected = null;
    }
    main.className = q ? "large" : "";
    draw();
  };
  $("fav").classList.toggle("active", mode === "fav");
  draw();
}
function choose(t) {
  if (mode === "route") {
    if (t === 4) {
      q = "";
      panel();
      return;
    }
    q = " ";
  }
  filter = t;
  if (mode === "detail") {
    mode = "home";
    selected = null;
  }
  main.className = "";
  panel();
}
function home(m = "home") {
  version++;
  if (track) map.removeLayer(track);
  track = null;
  selected = null;
  q = "";
  filter = 4;
  mode = m;
  main.className = "";
  focus(ref, 16);
  panel();
}
function meta(p) {
  let s = status[p.id];
  if (!p.t)
    return p.info
      .split(",")
      .filter(Boolean)
      .map((l) => '<b class="line">' + esc(l.trim()) + "</b>")
      .join("");
  if (p.t === 1) return '<b class="line">L1</b>' + esc(p.info);
  if (p.t === 2)
    return s
      ? (s.is_renting ? s.num_bikes_available : "—") +
          " bicis · " +
          (s.is_returning ? s.num_docks_available : "—") +
          " anclajes libres"
      : "Bizi · Sin datos en directo";
  return p.info ? p.info + " plazas en total" : "Aparcabicis";
}
function rows() {
  let scroll = $("list").scrollTop;
  let a = sorted().slice(0, 100);
  $("list").innerHTML =
    a
      .map(
        (p) =>
          '<div class="row" style="--c:' +
          colors[p.t] +
          '"><button class="open" onclick="openPoint(' +
          p.i +
          ')"><span class="badge">' +
          icon(icons[p.t]) +
          '</span><span class="copy"><span class="name">' +
          esc(p.name) +
          '</span><span class="meta">' +
          dist(p) +
          " · " +
          meta(p) +
          "</span></span></button>" +
          heart(p) +
          "</div>",
      )
      .join("") +
    "<p>" +
    (a.length
      ? "Distancias en línea recta desde " +
        (located ? "tu ubicación" : "Plaza de España") +
        "."
      : mode === "fav"
        ? "Pulsa el corazón de una parada para guardarla."
        : "Sin resultados. Prueba otra búsqueda.") +
    "</p>";
  $("list").scrollTop = scroll;
  render();
}
function draw() {
  if (mode === "route" && !q) planner();
  else if (mode !== "detail") {
    heading(
      mode === "fav"
        ? "Favoritos"
        : q
          ? "Resultados"
          : filter === 4
            ? located
              ? "Cerca de ti"
              : "Cerca de Plaza de España"
            : types[filter] + " cerca",
      '<button aria-label="Actualizar" onclick="refresh()">' +
        icon("refresh-cw") +
        "</button>",
    );
    rows();
  }
  pins();
}
function openPoint(i) {
  let p = all[i];
  if (mode === "route") {
    setEnd(p);
    return;
  }
  selected = p;
  mode = "detail";
  main.className = "";
  focus(p.pos, 17);
  pins();
  detail();
}
const api =
  "https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/";
async function get(url, timeout = 10500) {
  let r = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
  });
  if (!r.ok) throw Error();
  return r.json();
}
async function detail() {
  let p = selected,
    v = ++version;
  $("list").scrollTop = 0;
  heading(types[p.t], heart(p));
  $("list").innerHTML =
    "<h3>" +
    esc(p.name) +
    '</h3><div class="meta" style="--c:' +
    colors[p.t] +
    '">' +
    dist(p) +
    " · " +
    meta(p) +
    "</div><p>" +
    (p.t === 0 ? "Poste " : p.t === 1 ? "Parada " : "Referencia ") +
    p.id +
    '</p><div id="times" aria-live="polite">' +
    (p.t < 2 ? "Consultando llegadas…" : "") +
    '</div><button class="primary" onclick="plan(selected)">' +
    icon("bike") +
    "Ruta en bici hasta aquí</button>";
  render();
  if (p.t > 1) return;
  try {
    let r, source = "Ayuntamiento de Zaragoza";
    try {
      r = await get(
        api + (p.t ? "parada-tranvia/" : "poste-autobus/tuzsa-") + p.id + ".json",
        p.t ? 10500 : 4000,
      );
      if (!Array.isArray(r.destinos) || !r.destinos.length) throw Error();
    } catch (error) {
      if (v !== version) return;
      if (p.t || !/^\d+$/.test(p.id)) throw error;
      $("times").textContent = "Consultando llegadas en Avanza…";
      r = await get("/api/avanza/" + p.id);
      if (!r.destinos?.length) throw Error();
      source = "Avanza Zaragoza";
    }
    if (v !== version || selected !== p || mode !== "detail") return;
    $("times").innerHTML =
      "<h3>Próximas llegadas</h3>" +
      r.destinos
        .map(
          (a) =>
            '<p class="controls"><strong>' +
            esc(a.linea) +
            " · " +
            esc(a.destino) +
            '</strong><b class="time">' +
            esc(a.minutos ?? a.tiempo ?? "—") +
            (isFinite(a.minutos) ? " min" : "") +
            "</b></p>",
        )
        .join("") +
      "<small>" +
      esc(source + (r.lastUpdated ? " · " + r.lastUpdated.replace("T", " ") : "")) +
      "</small>";
  } catch {
    if (v === version)
      $("times").innerHTML =
        '<p>No hay previsiones disponibles en este momento.</p><div class="controls"><button onclick="detail()">Reintentar</button>' +
        (!p.t
          ? '<a target="_blank" rel="noopener" href="https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste=' +
            p.id +
            '">Ver en Avanza</a>'
          : "") +
        "</div>";
  }
}
async function refresh() {
  try {
    let r = await get(
      "https://zaragoza.publicbikesystem.net/customer/gbfs/v2/en/station_status",
    );
    if (Date.now() / 1000 - r.last_updated > 600) throw Error();
    status = Object.fromEntries(r.data.stations.map((s) => [s.station_id, s]));
  } catch {
    status = {};
  }
  if (mode === "detail") detail();
  else if (mode !== "route") rows();
}
function plan(p) {
  ends = [{ name: located ? "Mi ubicación" : "Plaza de España", pos: ref }, p];
  field = 1;
  result = "";
  home("route");
}
function setEnd(p) {
  ends[field] = p;
  field = ends[0] ? (ends[1] ? 1 - field : 1) : 0;
  q = "";
  filter = 4;
  result = "";
  version++;
  if (track) map.removeLayer(track);
  track = null;
  main.className = "";
  focus(p.pos);
  panel();
}
function planner() {
  heading(
    track && result.startsWith("<h3>") ? result.slice(4, -5) : "Ruta en bici",
  );
  $("list").innerHTML =
    ends
      .map(
        (p, i) =>
          '<button class="field ' +
          (field === i ? "current" : "") +
          '" onclick="field=' +
          i +
          ';planner()">' +
          icon(i ? "map-pin" : "circle-dot") +
          (i ? "Hasta" : "Desde") +
          " · " +
          esc(p?.name || "Elige un punto") +
          "</button>",
      )
      .join("") +
    '<div class="controls"><small>Toca el mapa o busca una parada para cambiar el punto seleccionado.</small><button aria-label="Intercambiar" onclick="ends.reverse();field=0;result=\'\';version++;if(track)map.removeLayer(track);draw()">' +
    icon("arrow-down-up") +
    "</button></div>" +
    result +
    '<button class="primary" onclick="calculate()">Calcular ruta</button><p>Preferencia por vías ciclistas · BRouter / OpenStreetMap</p>';
  render();
}
async function calculate() {
  if (!ends[0] || !ends[1]) return notify("Selecciona el origen y el destino.");
  let v = ++version;
  result = "<p>Calculando…</p>";
  planner();
  try {
    let r = await get(
      "https://brouter.de/brouter?lonlats=" +
        ends.map((p) => p.pos.slice().reverse().join(",")).join("%7C") +
        "&profile=trekking&alternativeidx=0&format=geojson",
    );
    if (v !== version) return;
    let a = r.features[0].properties;
    if (track) map.removeLayer(track);
    track = L.geoJSON(r, { style: { color: "#1654ed", weight: 6 } }).addTo(map);
    result =
      "<h3>" +
      Math.ceil(a["total-time"] / 60) +
      " min · " +
      (a["track-length"] / 1000).toFixed(2) +
      " km</h3>";
    main.className = mobile() ? "mini" : "";
    map.fitBounds(track.getBounds(), {
      paddingTopLeft: mobile() ? [28, 165] : [490, 50],
      paddingBottomRight: mobile() ? [30, 115] : [75, 55],
      maxZoom: 18,
    });
    notify(result.slice(4, -5));
  } catch {
    if (v !== version) return;
    result =
      "<p>No se pudo calcular la ruta. Comprueba los puntos y vuelve a intentarlo.</p>";
  }
  planner();
}
map.on("moveend", pins).on("click", (e) => {
  if (mode === "route")
    setEnd({
      pos: [e.latlng.lat, e.latlng.lng],
      name: "Punto del mapa " + (field ? "B" : "A"),
    });
  else if (mobile()) main.className = "mini";
});
$("fav").onclick = () => home(mode === "fav" ? "home" : "fav");
$("route").onclick = () => plan();
$("gps").onclick = () => {
  notify("Buscando tu ubicación…");
  navigator.geolocation?.getCurrentPosition(
    ({ coords: c }) => {
      ref = [c.latitude, c.longitude];
      located = true;
      dot.setLatLng(ref);
      notify("Ubicación actualizada");
      if (mode === "route") setEnd({ name: "Mi ubicación", pos: ref });
      else {
        mode = "home";
        selected = null;
        focus(ref, 16);
        panel();
      }
    },
    () =>
      notify("No hay acceso a tu ubicación. Activa el permiso de ubicación."),
    { timeout: 10000 },
  );
};
let start;
$("handle").onpointerdown = (e) => {
  start = e.clientY;
  e.target.setPointerCapture(e.pointerId);
};
$("handle").onpointerup = (e) => {
  let d = e.clientY - start;
  main.className =
    d > 25 ? "mini" : d < -25 ? "large" : main.className ? "" : "large";
};
$("handle").onclick = (e) => {
  if (!e.detail) main.className = main.className ? "" : "large";
};
focus(ref);
panel();
refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 45000);
