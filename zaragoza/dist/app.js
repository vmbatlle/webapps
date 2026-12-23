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
// Capas diurnas y leyenda nocturna de https://zaragoza.avanzagrupo.com/mapa-de-lineas/
const busColors = new Map(
  Object.entries({
    21: "#978585",
    22: "#008a92",
    23: "#508a32",
    25: "#e88c00",
    28: "#a97303",
    29: "#c8a900",
    30: "#13b7d4",
    31: "#d21d1d",
    32: "#e6659f",
    33: "#b0b607",
    34: "#7a1042",
    35: "#445c9f",
    36: "#0094d1",
    38: "#8ca813",
    39: "#6f58a0",
    40: "#a61364",
    41: "#cf9d48",
    42: "#14b5c1",
    43: "#ca8803",
    44: "#2ca737",
    50: "#c12d79",
    51: "#dd5350",
    52: "#0e6355",
    53: "#dc1067",
    54: "#d94418",
    55: "#553781",
    56: "#12a992",
    57: "#0a432c",
    58: "#008045",
    59: "#a5c711",
    60: "#472565",
    C1: "#91960c",
    C4: "#8c4896",
    CI1: "#ed6c13",
    CI2: "#702283",
    CI3: "#af1280",
    CI4: "#344887",
    N1: "#9dc41a",
    N2: "#ec6669",
    N3: "#009fe3",
    N4: "#e6007e",
    N5: "#eaa300",
    N6: "#51b47c",
    N7: "#ffed00",
  }),
);
const busStyles = new Map(
  Array.from(busColors, ([line, color]) => [line, badgeStyle(color)]),
);
function busStyle(line) {
  const key = String(line ?? "")
    .trim()
    .toUpperCase()
    .replace(/^0+(?=\d)/, "");
  return busStyles.get(key) ?? "";
}
function badgeStyle(bg) {
  // Elegir el texto de mayor contraste sin alterar el color de la línea.
  const [r, g, b] = bg
    .slice(1)
    .match(/../g)
    .map((hex) => {
      const v = parseInt(hex, 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return "--c:" + bg + ";color:" + (luminance > 0.179 ? "#000" : "#fff");
}
function busBadge(line) {
  const label = String(line ?? "").trim();
  const style = busStyle(label) || "--c:#475569;color:white";
  return (
    '<b class="line bus-line" style="' + style + '">' + esc(label) + "</b>"
  );
}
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
  if (mode === "detail") detailHeading(p);
  else rows();
  render();
}
function dist(p) {
  let d = map.distance(ref, p.pos);
  return d < 1000 ? Math.round(d) + " m" : (d / 1000).toFixed(1) + " km";
}
// La referencia solo cambia al recibir una posición nueva, no al desplazar el mapa.
let sortedFrom, nearest;
function sorted() {
  if (sortedFrom !== ref) {
    for (const p of all) p.distance = map.distance(ref, p.pos);
    nearest = [...all].sort((a, b) => a.distance - b.distance);
    sortedFrom = ref;
  }
  const words = norm(q).split(" ").filter(Boolean);
  if (mode !== "fav" && filter === 4 && !words.length) return nearest;
  return nearest.filter(
    (p) =>
      (filter === 4 || p.t === filter) &&
      (mode !== "fav" || saved(p)) &&
      words.every((word) => p.search.includes(word)),
  );
}
function biziAvailability(p) {
  const station = status[p.id];
  const count = (enabled, value) =>
    enabled && Number.isInteger(value) && value >= 0 ? value : "—";
  const bikes = count(station?.is_renting, station?.num_bikes_available);
  const docks = count(station?.is_returning, station?.num_docks_available);
  const label = station
    ? bikes + " bicis · " + docks + " anclajes libres"
    : "Bizi · Sin datos en directo";
  return { bikes, docks, label };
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
  if (selected) group = [selected, ...group.filter((p) => p !== selected)];
  if (filter === 4 && !q)
    group.sort((a, b) =>
      a === selected
        ? -1
        : b === selected
          ? 1
          : [2, 0, 1, 3][a.t] - [2, 0, 1, 3][b.t],
    );
  for (let p of group) {
    const wide = filter === 2 && p.t === 2;
    const width = wide ? 112 : 36;
    const point = map.latLngToContainerPoint(p.pos);
    const xy = point.clone();
    if (wide) {
      // Mantener las dos cifras visibles junto a los bordes y al punto de ubicación.
      const margin = width / 2 + 4;
      xy.x = Math.max(margin, Math.min(map.getSize().x - margin, point.x));
      if (
        Math.abs(xy.x - placed[0].x) < margin + 16 &&
        Math.abs(xy.y - placed[0].y) < 38
      ) {
        xy.y = placed[0].y + (point.y > placed[0].y ? 40 : -40);
      }
    }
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
      placed.some((v) =>
        wide
          ? v !== placed[0] &&
            Math.abs(xy.x - v.x) < width + 6 &&
            Math.abs(xy.y - v.y) < 44
          : xy.distanceTo(v) < (map.getZoom() > 17 ? 43 : mobile() ? 78 : 109),
      )
    )
      continue;
    placed.push(xy);
    const availability = wide ? biziAvailability(p) : null;
    const label = wide ? p.name + " · " + availability.label : p.name;
    L.marker(p.pos, {
      title: label,
      autoPanOnFocus: false,
      icon: L.divIcon({
        className: "",
        iconSize: [width, 36],
        iconAnchor: [width / 2 + point.x - xy.x, 18 + point.y - xy.y],
        html: wide
          ? '<div class="pin bizi-pin' +
            (p === selected ? " chosen" : "") +
            '">' +
            "<span>" +
            icon("bike") +
            availability.bikes +
            "</span>" +
            "<span>" +
            icon("circle-parking") +
            availability.docks +
            "</span></div>"
          : '<div style="--c:' +
            colors[p.t] +
            '" class="pin ' +
            (p === selected ? "chosen" : "") +
            '">' +
            icon(icons[p.t]) +
            "</div>",
      }),
    })
      .on("add", (e) => e.target.getElement().setAttribute("aria-label", label))
      .on("click", () => openPoint(p.i, { recenter: false }))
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
  routing = false;
  if (track) map.removeLayer(track);
  track = null;
  report = "";
  selected = null;
  q = "";
  filter = 4;
  mode = m;
  main.className = "";
  focus(ref, 16);
  panel();
}
function tramBadge() {
  return '<b class="line" style="--c:' + colors[1] + '">L1</b>';
}
function meta(p) {
  if (!p.t) return p.info.split(",").filter(Boolean).map(busBadge).join("");
  if (p.t === 1) return tramBadge() + esc(p.info);
  if (p.t === 2) return biziAvailability(p).label;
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
const cyclePane = map.createPane("cycleNetwork");
cyclePane.style.zIndex = "350";
cyclePane.style.pointerEvents = "none";
let network;
function showNetwork() {
  const active = mode === "route" || filter === 2 || filter === 3;
  $("cycle-key").hidden = !active;
  if (!active) {
    if (network) network.remove();
    return;
  }
  if (!network) {
    const renderer = L.canvas({ pane: "cycleNetwork" });
    network = L.layerGroup(
      Object.entries(cycleways).map(([type, paths]) =>
        L.polyline(paths, {
          renderer,
          interactive: false,
          smoothFactor: 0.6,
          color: cycling.types[type][1],
          weight: 3,
          opacity: 0.78,
        }),
      ),
    );
  }
  if (!map.hasLayer(network)) network.addTo(map);
  network.eachLayer((layer) => layer.setStyle({ opacity: track ? 0.32 : 0.8 }));
}
function cycleLabel(type, label) {
  return (
    '<span class="cycle-label"><i style="background:' +
    cycling.types[type][1] +
    '"></i>' +
    label +
    "</span>"
  );
}
$("cycle-key").innerHTML = ["Calzada", "Acera", "Senda", "Pacificada"]
  .map((label, i) => cycleLabel(Object.keys(cycling.types)[i], label))
  .join("");

let report = "",
  bikePercent = 0,
  summaryText = "",
  detailsOpen = false;
function cycleReport(analysis) {
  const { rows } = analysis;
  const bars = rows
    .map(
      (r) =>
        '<span style="flex:' +
        r.distance +
        ";background:" +
        cycling.types[r.type][1] +
        '"></span>',
    )
    .join("");
  return (
    '<div class="cycle-report"><div class="cycle-bar" aria-hidden="true">' +
    bars +
    "</div>" +
    rows
      .map(
        (r) =>
          '<div class="cycle-row">' +
          cycleLabel(r.type, cycling.types[r.type][0]) +
          "<span>" +
          r.distance.toLocaleString("es-ES") +
          " m</span><b>" +
          r.percent +
          "%</b></div>",
      )
      .join("") +
    (rows.some((r) => r.type === "walk")
      ? "<p>Tramos peatonales. Comprueba la señalización y desmonta si es necesario.</p>"
      : "") +
    "<details><summary>Cómo se calcula</summary><p>Estimación por distancia y dirección sobre la red municipal, completada con datos de OpenStreetMap cuando no hay coincidencia. Las vías pacificadas se cuentan aparte. Puede haber diferencias en calles paralelas y cruces. El tipo de vía no garantiza que esté permitido circular en bici.</p>" +
    '<a href="https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/3997" target="_blank" rel="noopener">Vías ciclables · Ayuntamiento de Zaragoza</a></details></div>'
  );
}
function toggleReport() {
  detailsOpen = !detailsOpen;
  if (mobile()) main.className = detailsOpen ? "large" : "mini";
  planner();
  $("list").scrollTop = 0;
}
function draw() {
  showNetwork();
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
function openPoint(i, { recenter = true } = {}) {
  let p = all[i];
  if (mode === "route") {
    setEnd(p, { recenter });
    return;
  }
  selected = p;
  mode = "detail";
  main.className = "";
  if (recenter) focus(p.pos, 17);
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
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
function placeName(p) {
  return esc(p.name.replace(/\bEspana\b/gi, "España"));
}
function detailHeading(p) {
  $("title").innerHTML =
    '<span class="badge" style="--c:' +
    colors[p.t] +
    '" role="img" aria-label="' +
    types[p.t] +
    '">' +
    icon(icons[p.t]) +
    "</span>" +
    '<h2 class="place">' +
    placeName(p) +
    "<small>" +
    dist(p) +
    "</small></h2>" +
    heart(p) +
    '<button aria-label="Cerrar" onclick="home()">' +
    icon("x") +
    "</button>";
}
function capacity(p) {
  const stat = (count, label) =>
    "<div><strong>" + esc(count) + "</strong><span>" + label + "</span></div>";
  if (p.t === 3)
    return (
      '<div class="capacity">' +
      stat(
        p.info ?? "—",
        Number(p.info) === 1 ? "plaza total" : "plazas totales",
      ) +
      "</div>"
    );
  const { bikes, docks } = biziAvailability(p);
  return (
    '<div class="capacity">' +
    stat(bikes, bikes === 1 ? "bici" : "bicis") +
    stat(docks, docks === 1 ? "anclaje libre" : "anclajes libres") +
    "</div>" +
    (!status[p.id] ? "<small>Sin datos en directo</small>" : "")
  );
}
function arrivals(p, destinations) {
  return (
    "<h3>Próximas llegadas</h3>" +
    destinations
      .map((a) => {
        const time = String(a.minutos ?? a.tiempo ?? "—").trim();
        return (
          '<div class="arrival">' +
          (p.t === 1 ? tramBadge() : busBadge(a.linea)) +
          "<span>" +
          esc(a.destino || p.info) +
          '</span><b class="time">' +
          esc(time) +
          (/^\d+$/.test(time) ? " min" : "") +
          "</b></div>"
        );
      })
      .join("")
  );
}
async function detail(update = false) {
  const p = selected,
    v = ++version;
  const urban = p.t === 0 && /^\d+$/.test(p.id);
  if (!update) {
    $("list").scrollTop = 0;
    detailHeading(p);
    $("list").innerHTML =
      (p.t > 1
        ? '<div id="capacity">' + capacity(p) + "</div>"
        : '<div id="times" aria-live="polite">' +
          (urban || p.t === 1 ? "Consultando llegadas…" : "Sin previsiones") +
          "</div>") +
      (urban
        ? '<a id="avanza" target="_blank" rel="noopener noreferrer" href="https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste=' +
          p.id +
          '">' +
          icon("external-link") +
          "Ver en Avanza</a>"
        : "") +
      '<button class="primary" onclick="plan(selected)">' +
      icon("bike") +
      "Ruta en bici</button>";
    render();
  } else if (p.t === 2) {
    $("capacity").innerHTML = capacity(p);
    render();
  }
  if (p.t > 1) return;
  if (!urban && p.t === 0) {
    $("times").innerHTML =
      '<div class="meta">' + meta(p) + " Sin previsiones</div>";
    return;
  }
  try {
    const endpoint = p.t ? "parada-tranvia/" : "poste-autobus/tuzsa-";
    const r = await get(api + endpoint + p.id + ".json");
    if (v !== version || selected !== p || mode !== "detail") return;
    if (!Array.isArray(r.destinos)) throw new Error("Sin previsiones");
    const destinations = r.destinos.flatMap((a) => {
      if (String(a?.minutos ?? "").trim()) return [a];
      if (String(a?.tiempo ?? "").trim()) return [{ ...a, minutos: null }];
      return [a?.primero, a?.segundo]
        .filter((t) => t != null && String(t).trim())
        .map((tiempo) => ({ ...a, minutos: null, tiempo }));
    });
    if (!destinations.length) throw new Error("Sin previsiones");
    $("times").innerHTML = arrivals(p, destinations);
    if (urban) $("avanza").hidden = true;
  } catch {
    if (v !== version || selected !== p || mode !== "detail") return;
    const times = $("times");
    if (urban) $("avanza").hidden = false;
    times.innerHTML =
      '<div class="meta">' +
      meta(p) +
      "</div>" +
      '<div class="controls"><small>Sin previsiones</small>' +
      '<button onclick="detail()">Reintentar</button></div>';
  }
}
let loadingBizi = false;
async function refresh() {
  if (mode === "detail" && selected.t < 2) detail(true);
  if (loadingBizi) return;
  loadingBizi = true;
  try {
    let r = await get(
      "https://zaragoza.publicbikesystem.net/customer/gbfs/v2/en/station_status",
    );
    if (
      !Number.isFinite(r.last_updated) ||
      Date.now() / 1000 - r.last_updated > 600
    )
      throw Error();
    status = Object.fromEntries(r.data.stations.map((s) => [s.station_id, s]));
  } catch {
    status = {};
  } finally {
    loadingBizi = false;
  }
  if (filter === 2) pins();
  if (mode === "detail") {
    if (selected.t === 2) detail(true);
  } else if ((filter === 2 || filter === 4) && (mode !== "route" || q)) rows();
}
function plan(p) {
  ends = [{ name: located ? "Mi ubicación" : "Plaza de España", pos: ref }, p];
  field = 1;
  result = "";
  home("route");
}
function setEnd(p, { recenter = true } = {}) {
  ends[field] = p;
  field = ends[0] ? (ends[1] ? 1 - field : 1) : 0;
  q = "";
  filter = 4;
  result = "";
  version++;
  routing = false;
  if (track) map.removeLayer(track);
  track = null;
  report = "";
  main.className = "";
  if (recenter) focus(p.pos);
  panel();
}
function planner() {
  heading(
    report
      ? summaryText +
          '<small class="bike-share">' +
          bikePercent +
          "% por vías ciclistas</small>"
      : "Ruta en bici",
    report
      ? '<button class="report-toggle" aria-expanded="' +
          detailsOpen +
          '" onclick="toggleReport()">' +
          (detailsOpen ? "Ocultar" : "Detalles") +
          "</button>"
      : "",
  );
  $("list").innerHTML =
    (detailsOpen && report ? report + result : "") +
    '<div class="route-fields"><div>' +
    ends
      .map(
        (p, i) =>
          '<button class="field ' +
          (field === i ? "current" : "") +
          '" onclick="field=' +
          i +
          ';planner()" aria-label="' +
          (i ? "Destino" : "Origen") +
          " · " +
          esc(p?.name || "Elegir punto") +
          '">' +
          icon(i ? "map-pin" : "circle-dot") +
          "<span>" +
          esc(p?.name || (i ? "Elige destino" : "Elige origen")) +
          "</span></button>",
      )
      .join("") +
    '</div><button aria-label="Intercambiar" onclick="swapEnds()">' +
    icon("arrow-down-up") +
    "</button></div>" +
    (report ? "" : result) +
    (!ends[0] || !ends[1]
      ? "<small>Toca el mapa o busca una parada.</small>"
      : "") +
    (!report && !routing
      ? '<button class="primary" onclick="calculate()">Calcular ruta</button>'
      : "");
  render();
}
function swapEnds() {
  ends.reverse();
  field = 0;
  result = report = "";
  routing = detailsOpen = false;
  version++;
  if (track) map.removeLayer(track);
  track = null;
  draw();
}
let routing = false;
function nearbyAccess(pos) {
  // Usar solo puntos conocidos de la red urbana como referencia de acceso.
  let nearest = pos,
    distance = 100;
  for (const point of all) {
    if (point.t === 1) continue;
    const d = map.distance(pos, point.pos);
    if (d >= 8 && d < distance) {
      nearest = point.pos;
      distance = d;
    }
  }
  return nearest;
}

async function requestRoute(positions, profile = "trekking") {
  const coords = positions
    .map(([lat, lon]) => lon.toFixed(6) + "," + lat.toFixed(6))
    .join("%7C");
  const url =
    "https://brouter.de/brouter?lonlats=" +
    coords +
    "&profile=" +
    profile +
    "&alternativeidx=0&format=geojson";
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(profile === "safety" ? 5000 : 16000),
  });
  const body = await response.text();
  if (response.status === 429) throw Error("busy");
  if (response.status >= 500) throw Error("server");
  if (
    /not found in map|no match|unmatched|position not found|not mapped|not connected/i.test(
      body.slice(0, 400),
    )
  ) {
    throw Error("access");
  }
  if (!response.ok) throw Error("invalid");
  const route = JSON.parse(body).features?.find(
    (f) => f.geometry?.type === "LineString",
  );
  if (!route?.geometry.coordinates?.length) throw Error("access");
  const coordinates = route.geometry.coordinates;
  if (coordinates.length < 2) throw Error("close");
  const length = Number(route.properties?.["track-length"]);
  const seconds = Number(route.properties?.["total-time"]);
  if (!Number.isFinite(length) || !Number.isFinite(seconds))
    throw Error("invalid");
  if (length <= 0) throw Error("close");
  const line = coordinates.map(([lon, lat]) => [lat, lon]);
  const analysis = cycling.analyze(line, length, route.properties.messages);
  return { line, length, seconds, analysis };
}

async function calculate() {
  if (routing) return;
  if (!ends[0] || !ends[1]) return notify("Selecciona el origen y el destino.");
  const original = ends.map((p) => p.pos);
  if (map.distance(...original) < 10)
    return notify("El origen y el destino están demasiado cerca.");
  const v = ++version;
  routing = true;
  if (track) map.removeLayer(track);
  track = null;
  report = "";
  showNetwork();
  result = "<p>Calculando…</p>";
  planner();
  try {
    let route,
      retried = false;
    try {
      route = await requestRoute(original);
    } catch (error) {
      if (v !== version) return;
      let positions = original;
      if (error.message === "access") {
        positions = original.map(nearbyAccess);
        if (positions.every((p, i) => p === original[i])) throw error;
        if (map.distance(...positions) < 10) throw error;
        result = "<p>Buscando accesos cercanos…</p>";
      } else if (
        error.name === "TimeoutError" ||
        error.message === "server" ||
        (error instanceof TypeError && navigator.onLine)
      ) {
        result = "<p>El servicio tarda en responder. Reintentando una vez…</p>";
        await new Promise((resolve) => setTimeout(resolve, 1200));
      } else throw error;
      if (v !== version) return;
      planner();
      retried = true;
      route = await requestRoute(positions);
    }
    if (v !== version) return;
    let comparison = "";
    // Usar el presupuesto del segundo intento solo si no fue necesario reintentar.
    if (!retried && cycling.shouldCompare(route)) {
      result = "<p>Comparando una alternativa con más carril bici…</p>";
      planner();
      let option;
      try {
        const via = cycling.parallelPoint(route);
        const positions = via ? [original[0], via, original[1]] : original;
        option = await requestRoute(positions, "safety");
      } catch {
        // La ruta inicial sigue siendo válida aunque el servicio no responda.
      }
      if (v !== version) return;
      if (option && cycling.preferAlternative(route, option)) {
        const gaps = (candidate) =>
          [candidate.line[0], candidate.line.at(-1)].map((point, i) =>
            map.distance(original[i], point),
          );
        const firstGaps = gaps(route);
        if (
          gaps(option).every(
            (gap, i) => gap <= Math.min(150, firstGaps[i] + 20),
          )
        ) {
          const saved =
            cycling.meters(route, "road") - cycling.meters(option, "road");
          const extra = Math.round(option.length - route.length);
          const time = Math.round(option.seconds - route.seconds);
          const signed = (n) => (n > 0 ? "+" : "") + n;
          comparison =
            "<p>Frente a la ruta inicial, " +
            saved +
            " m menos en otras calzadas. Diferencia de recorrido " +
            signed(extra) +
            " m · " +
            signed(time) +
            " s.</p>";
          route = option;
        }
      }
    }
    const { line, analysis } = route;
    const layers = [
      L.polyline(line, {
        color: "#fff",
        opacity: 0.94,
        weight: 10,
        interactive: false,
        smoothFactor: 0,
      }),
    ];
    for (const [type, [, color]] of Object.entries(cycling.types)) {
      const paths = analysis.parts
        .filter((p) => p.type === type)
        .map((p) => p.points);
      if (paths.length)
        layers.push(
          L.polyline(paths, {
            color,
            weight: 6,
            lineCap: "butt",
            smoothFactor: 0,
            interactive: false,
          }),
        );
    }
    const notes = [];
    for (const [i, access] of [line[0], line[line.length - 1]].entries()) {
      const gap = Math.round(map.distance(original[i], access));
      if (gap > 150) throw Error("access");
      if (gap < 10) continue;
      notes.push((i ? "Destino" : "Origen") + " a " + gap + " m de la ruta");
      layers.push(
        L.polyline([original[i], access], {
          color: "#1654ed",
          weight: 3,
          dashArray: "4 7",
          interactive: false,
        }),
      );
    }
    track = L.featureGroup(layers).addTo(map);
    bikePercent = analysis.percent;
    report =
      cycleReport(analysis) +
      comparison +
      "<small>BRouter · OpenStreetMap</small>";
    $("list").scrollTop = 0;
    showNetwork();
    detailsOpen = false;
    summaryText =
      Math.ceil(route.seconds / 60) +
      " min · " +
      (route.length / 1000).toFixed(2) +
      " km";
    result = notes.length
      ? "<p>" +
        notes.join(". ") +
        ". Las líneas discontinuas indican distancia en línea recta, sin recorrido verificado. El cálculo solo incluye el tramo en bici.</p>"
      : "";
    main.className = mobile() ? "mini" : "";
    map.fitBounds(track.getBounds(), {
      paddingTopLeft: mobile() ? [28, 188] : [490, 50],
      paddingBottomRight: mobile() ? [30, 115] : [75, 55],
      maxZoom: 18,
    });
    if (notes.length) notify(notes.join(" · "));
  } catch (error) {
    if (v !== version) return;
    const messages = {
      close: "Los puntos coinciden en la red ciclista. Sepáralos un poco más.",
      access:
        "No se encontró un acceso cercano. Marca una calle o camino junto al origen o destino.",
      busy: "El servicio ha recibido demasiadas consultas. Espera antes de volver a intentarlo.",
      server:
        "BRouter no está disponible. Conservamos los puntos para que puedas reintentar.",
      invalid: "BRouter no ha devuelto una ruta válida para estos puntos.",
    };
    const message =
      error.name === "TimeoutError"
        ? "BRouter no responde a tiempo. Prueba de nuevo en unos minutos."
        : messages[error.message] ||
          "No se pudo conectar con BRouter. Comprueba tu conexión e inténtalo de nuevo.";
    result = "<p role='alert'>" + message + "</p>";
  } finally {
    if (v === version) {
      routing = false;
      planner();
    }
  }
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
let locationRequest = 0;
function locate(automatic = false) {
  const request = ++locationRequest;
  if (!navigator.geolocation) {
    if (!automatic)
      notify("La ubicación no está disponible en este navegador.");
    return;
  }
  const initialCenter = map.getCenter();
  const initialZoom = map.getZoom();
  if (!automatic) notify("Buscando tu ubicación…");
  navigator.geolocation.getCurrentPosition(
    ({ coords: c }) => {
      if (request !== locationRequest) return;
      ref = [c.latitude, c.longitude];
      located = true;
      dot.setLatLng(ref);
      if (automatic) {
        // Una respuesta tardía no debe interrumpir una búsqueda o una ruta.
        if (
          mode === "home" &&
          !q &&
          map.getCenter().equals(initialCenter) &&
          map.getZoom() === initialZoom
        )
          focus(ref, 16);
        if (mode === "home" || mode === "fav") draw();
        return;
      }
      notify("Ubicación actualizada");
      if (mode === "route") setEnd({ name: "Mi ubicación", pos: ref });
      else {
        mode = "home";
        selected = null;
        focus(ref, 16);
        panel();
      }
    },
    (error) => {
      if (automatic || request !== locationRequest) return;
      notify(
        error.code === 1
          ? "No hay acceso a tu ubicación. Activa el permiso de ubicación."
          : "No se pudo obtener tu ubicación. Vuelve a intentarlo.",
      );
    },
    { timeout: 10000, maximumAge: 0 },
  );
}
$("gps").onclick = () => locate();

async function locateIfGranted() {
  let permission;
  try {
    permission = await navigator.permissions?.query({ name: "geolocation" });
  } catch {
    // Algunos navegadores solo permiten consultar la ubicación manualmente.
    return;
  }
  if (permission?.state === "granted" && !locationRequest) locate(true);
}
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
locateIfGranted();
refresh();
setInterval(() => {
  if (!document.hidden) refresh();
}, 45000);
