const $ = (id) => document.getElementById(id),
  main = document.querySelector("main"),
  mobile = () => innerWidth <= 760 || (innerHeight <= 500 && matchMedia("(pointer: coarse)").matches);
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
const defaultLineColor = "#475569";
const busStyles = new Map(
  Array.from(busColors, ([line, color]) => [line, badgeStyle(color)]),
);
function lineKey(line) {
  return String(line ?? "")
    .trim()
    .toUpperCase()
    .replace(/^0+(?=\d)/, "");
}
function lineLabel(line) {
  return String(line ?? "").trim().replace(/^ci(?=\d+$)/i, "Ci");
}
const lineOrder = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
function sortedLines(lines) {
  return [...new Set(lines.map(lineKey).filter(Boolean))].sort(lineOrder.compare);
}
function busStyle(line) {
  return busStyles.get(lineKey(line)) ?? "";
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
  const label = lineLabel(line);
  const style = busStyle(label) || badgeStyle(defaultLineColor);
  return (
    '<b class="line bus-line" style="' + style + '">' + esc(label) + "</b>"
  );
}
const map = L.map("map", {
  minZoom: 2, maxZoom: 19,
  zoomControl: false,
  attributionControl: false,
}).setView([41.652, -0.881], 16);
L.control.attribution({ position: "topright", prefix: false }).addTo(map);
let offline = !navigator.onLine || document.documentElement.hasAttribute("data-offline");
const saver = $("save-data");
const savedDataMode = localStorage.getItem("zarago.saveData");
saver.checked = savedDataMode === "on" ||
  (savedDataMode === null && navigator.connection?.saveData === true);
const baseMap = $("base-map");
const savedMap = localStorage.getItem("zarago.baseMap");
baseMap.value = ["local", "osm"].includes(savedMap) ? savedMap : "auto";
baseMap.onchange = () => {
  localStorage.setItem("zarago.baseMap", baseMap.value);
  unavailableTiles = false;
  updateBase();
};
let streetMap, unavailableTiles = false;
const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution:
    '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
});
function updateBase() {
  const local = offline || unavailableTiles || baseMap.value === "local" ||
    (baseMap.value === "auto" && saver.checked);
  $("connection").textContent = offline ? "Sin conexión"
    : saver.checked ? "Ahorro de datos" : "";
  if (local) {
    streetMap ??= municipalMap();
    streetMap.addTo(map);
    tiles.remove();
  } else {
    tiles.addTo(map);
    streetMap?.remove();
  }
}
tiles.on("load", () => {
  const images = tiles.getContainer()?.querySelectorAll("img");
  if (images?.length && !Array.from(images).some((img) => img.naturalWidth)) {
    unavailableTiles = true;
    // Leaflet termina de procesar la última imagen antes de retirar la capa.
    queueMicrotask(updateBase);
  }
});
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
    zIndexOffset: 600,
    interactive: false,
    icon: L.divIcon({ className: "dot", iconSize: [21, 21] }),
  });
const motion = () => ({
  animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
  duration: 0.65,
});
function focus(pos, z = Math.round(map.getZoom()), initial = false) {
  let size = map.getSize();
  map.flyTo(
    map.unproject(
      map
        .project(pos, z)
        .subtract(mobile() ? [0, (130 - size.y * 0.42) / 2] : [220, 0]),
      z,
    ),
    z,
    initial ? { animate: false } : motion(),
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
  let d = map.distance(reference(), p.pos);
  return d < 1000 ? Math.round(d) + " m" : (d / 1000).toFixed(1) + " km";
}
// La referencia solo cambia al recibir una posición nueva, no al desplazar el mapa.
let sortedFrom,
  nearest,
  pin,
  keepNetwork = false;
const reference = () => pin?.pos || ref;
let hiddenTypes = new Set(JSON.parse(localStorage.zaraHidden || "[]"));
$("settings").onclick = () => $("preferences").showModal();
const bikeSpeed = $("bike-speed");
const savedSpeed = localStorage.getItem("zarago.bikeSpeed");
if (Array.from(bikeSpeed.options).some((o) => o.value === savedSpeed))
  bikeSpeed.value = savedSpeed;
bikeSpeed.onchange = () => {
  localStorage.setItem("zarago.bikeSpeed", bikeSpeed.value);
  if (track && mode === "route" && !q) planner();
};
const defaultProfile = $("default-profile");
const savedProfile = localStorage.getItem("zarago.defaultProfile");
const previousMode = localStorage.getItem("zarago.adaptRoute");
defaultProfile.value =
  savedProfile ??
  (["manual", "false"].includes(previousMode) ? "shortest" : "safety");
defaultProfile.onchange = () => {
  localStorage.setItem("zarago.defaultProfile", defaultProfile.value);
};
types.slice(0, 4).forEach((label, t) => {
  const row = document.createElement("label");
  row.textContent = label;
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = !hiddenTypes.has(t);
  box.onchange = () => {
    if (box.checked) hiddenTypes.delete(t);
    else hiddenTypes.add(t);
    localStorage.zaraHidden = JSON.stringify([...hiddenTypes]);
    if (hiddenTypes.has(filter)) {
      filter = null;
      keepNetwork = false;
    }
    if (hiddenTypes.has(selected?.t) || (mode === "lines" && filter !== 0)) home();
    else panel();
    if (t === 2 && box.checked) refresh();
  };
  row.append(box);
  $("services").append(row);
});
function sorted() {
  if (sortedFrom !== reference()) {
    for (const p of all) p.distance = map.distance(reference(), p.pos);
    nearest = [...all].sort((a, b) => a.distance - b.distance);
    sortedFrom = reference();
  }
  const words = norm(q).split(" ").filter(Boolean);
  if (!hiddenTypes.size && mode !== "fav" && filter === 4 && !words.length)
    return nearest;
  return nearest.filter(
    (p) =>
      !hiddenTypes.has(p.t) &&
      (filter === null || filter === 4 || p.t === filter) &&
      (mode !== "fav" || saved(p)) &&
      words.every((word) => p.search.includes(word)),
  );
}
let showDocks = false;
function biziAvailability(p) {
  const station = !offline && Date.now() - lastBizi < 90000 && status[p.id];
  const count = (enabled, value) =>
    enabled && Number.isInteger(value) && value >= 0 ? value : "—";
  const bikes = count(station?.is_renting, station?.num_bikes_available);
  const docks = count(station?.is_returning, station?.num_docks_available);
  const label = station
    ? bikes + " bicis · " + docks + " anclajes libres"
    : "Bizi · Sin datos en directo";
  return { bikes, docks, label };
}
const destinationIcon = L.divIcon({
  className: "route-end",
  iconSize: [22, 28],
  iconAnchor: [11, 27],
  html: '<svg viewBox="0 0 22 28" aria-hidden="true"><path d="M11 27C9 24 1 17 1 11a10 10 0 1 1 20 0c0 6-8 13-10 16Z" fill="#dc2438" stroke="white" stroke-width="1.5"/><circle cx="11" cy="11" r="3.5" fill="white"/></svg>',
});
let pointRenderer;
function usePointCanvas(visible) {
  // Retirar un canvas cancela el repintado pendiente de Leaflet. Conservarlo
  // al desplazar el mapa y descartar la instancia cuando cambie la vista.
  if (visible) pointRenderer ??= L.canvas({ tolerance: 2 }).addTo(map);
  else if (pointRenderer) {
    pointRenderer.remove();
    pointRenderer = null;
  }
}

// Agrupar solo para el mapa. Cada poste conserva su identidad y sus plazas.
function nearbyRacks(points, distance) {
  const streets = new Map(), groups = new Map();
  for (const p of points) {
    if (p.t !== 3) continue;
    const name = norm(p.name).trim().replace(/\s+/g, " ");
    if (!name) continue;
    if (!streets.has(name)) streets.set(name, []);
    const street = streets.get(name);
    let group = street.find((members) =>
      members.every((other) => distance(p.pos, other.pos) <= 15),
    );
    if (!group) {
      group = [];
      street.push(group);
    }
    group.push(p);
    groups.set(p.i, group);
  }
  return groups;
}
const rackGroups = nearbyRacks(all, (a, b) => map.distance(a, b));

function mapPoints(points) {
  const seen = new Set();
  return points.filter((p) => {
    const group = rackGroups.get(p.i);
    if (!group) return true;
    if (seen.has(group)) return false;
    seen.add(group);
    return true;
  });
}

function markerLayout(items, zoom, bounds, location) {
  const size = zoom >= 18 ? 34 : zoom >= 17 ? 28 : zoom >= 16 ? 22
    : zoom >= 15 ? 10 : zoom >= 14 ? 6 : zoom >= 13 ? 4 : zoom >= 12 ? 3 : 2;
  const gap = size + (zoom >= 14 ? 2 : 0);
  const clearance = Math.ceil(21 / 2 + size / 2) + 3;
  const cells = new Map();
  const key = (x, y) => Math.floor(x / gap) + ":" + Math.floor(y / gap);
  function fits(x, y) {
    if (x < 0 || x > bounds.x || y < 0 || y > bounds.y) return false;
    if (location && Math.hypot(x - location.x, y - location.y) < clearance) return false;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const other = cells.get(key(x + i * gap, y + j * gap));
        if (other && Math.hypot(x - other.x, y - other.y) < gap) return false;
      }
    }
    return true;
  }

  // Reservar primero el entorno del GPS. Solo cambia la posición dibujada.
  const near = [], rest = [];
  for (const item of items) {
    item.size = size;
    const distance = location ? Math.hypot(item.x - location.x, item.y - location.y) : Infinity;
    (distance < clearance + gap ? near : rest).push(item);
  }
  for (const item of near.concat(rest)) {
    const { x, y } = item;
    if (!fits(x, y)) {
      const byGPS = location && Math.hypot(x - location.x, y - location.y) < clearance + gap;
      const center = byGPS ? location : item;
      const angle = Math.atan2(y - center.y, x - center.x);
      const radius = byGPS ? clearance + 1 : gap + 1;
      // Buscar el hueco más próximo en ambas direcciones sin encoger el icono.
      const steps = byGPS ? 16 : 8;
      for (let i = 0; i < (byGPS ? 2 : 1) * steps; i++) {
        const n = i % steps;
        const a = angle + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 2 * Math.PI / steps;
        const r = i < steps ? radius : radius + gap;
        const px = Math.round(center.x + r * Math.cos(a));
        const py = Math.round(center.y + r * Math.sin(a));
        if (!fits(px, py)) continue;
        item.dx = px - x;
        item.dy = py - y;
        item.x = px;
        item.y = py;
        break;
      }
    }
    cells.set(key(item.x, item.y), item);
  }

  // Los óvalos se anclan a las coordenadas reales, sin el desplazamiento
  // que separa los iconos redondos. Se muestran todos o ninguno.
  if (zoom < 16 || bounds.x < 64) return;
  const stations = items.filter((item) => item.availability).map((item) => ({
    item, x: item.x - (item.dx || 0), y: item.y - (item.dy || 0),
  })).filter(({ x, y }) => x >= 0 && x <= bounds.x && y >= 0 && y <= bounds.y);
  if (!stations.some(({ item: { availability: a } }) => a.bikes !== "—" || a.docks !== "—")) return;
  // Colocar primero los óvalos del borde, que tienen menos huecos posibles.
  const margin = ({ x, y }) => Math.min(x, bounds.x - x, y, bounds.y - y);
  stations.sort((a, b) => margin(a) - margin(b));
  const labels = [];
  for (const station of stations) {
    const center = Math.max(32, Math.min(bounds.x - 32, station.x));
    const offsets = [0, -16, 16, -28, 28];
    for (const [shift, side] of offsets.flatMap((dx) => [[dx, -1], [dx, 1]])) {
      const x = center + shift;
      if (x < 32 || x > bounds.x - 32 || Math.abs(x - station.x) > 32) continue;
      const y = station.y + side * 24;
      if (y < 18 || y > bounds.y - 18) continue;
      if (location && Math.abs(location.x - x) < 42 && Math.abs(location.y - y) < 24) continue;
      if (stations.some((other) => other !== station &&
          Math.abs(other.x - x) < 32 && Math.abs(other.y - y) < 18)) continue;
      if (labels.some((label) =>
          Math.abs(label.x - x) < 60 && Math.abs(label.y - y) < 32)) continue;
      labels.push({ station, x, y });
      break;
    }
    if (labels.at(-1)?.station !== station) return;
  }
  for (const { station, x, y } of labels) {
    const { item } = station;
    item.x = station.x;
    item.y = station.y;
    item.dx = item.dy = 0;
    item.labelX = x;
    item.labelY = y;
  }
}

function pins() {
  $("bus-lines").hidden = filter !== 0;
  $("bizi-toggle").hidden = filter !== 2;
  markers.clearLayers();
  if (mode !== "detail" && mode !== "lines") clearLine();
  const routeVisible = mode === "route" && !q;
  const zoom = map.getZoom();
  const hideMarkers = filter === null || (filter === 4 && zoom < 16);
  usePointCanvas(!lineLayer && !routeVisible && !hideMarkers && zoom < 16);
  if (lineLayer) return;
  if (routeVisible) {
    ends.forEach((v, i) => {
      if (v)
        L.marker(v.pos, {
          title: i ? "Destino" : "Origen",
          interactive: false,
          keyboard: false,
          zIndexOffset: 500,
          icon: i
            ? destinationIcon
            : L.divIcon({
                className: "route-start",
                iconSize: [14, 14],
                iconAnchor: [7, 7],
              }),
        }).addTo(markers);
    });
    return;
  }
  if (hideMarkers) {
    render();
    return;
  }
  const bounds = map.getBounds();
  const group = activeLine ? [selected] : sorted().filter((p) => bounds.contains(p.pos));
  if (selected && !activeLine) {
    const i = group.indexOf(selected);
    if (i !== -1) group.splice(i, 1);
    group.unshift(selected);
  }
  const items = mapPoints(group).map((p) => {
    const { x, y } = map.latLngToContainerPoint(p.pos);
    const availability = filter === 2 && zoom >= 16 && p.t === 2 ? biziAvailability(p) : null;
    return { p, x, y, availability };
  });
  markerLayout(items, zoom, map.getSize(), located ? map.latLngToContainerPoint(ref) : null);
  for (const { p, x, y, dx, dy, size, labelX, labelY, availability } of items) {
    const pos = dx || dy ? map.containerPointToLatLng([x, y]) : p.pos;
    const open = () => openPoint(p.i, { recenter: false });
    if (pointRenderer) {
      L.circleMarker(pos, {
        renderer: pointRenderer,
        radius: size / 2,
        color: p === selected ? "#ffb000" : "white",
        weight: size >= 5 ? 1 : 0.5,
        fillColor: colors[p.t],
        fillOpacity: 1,
        bubblingMouseEvents: false,
      }).on("click", open).addTo(markers);
      continue;
    }
    const label = availability ? p.name + " · " + availability.label : p.name;
    const chosen = p === selected ? " chosen" : "";
    const oval = labelY != null;
    const anchorX = 28 + x - labelX;
    const above = labelY < y;
    const base = Math.max(16, Math.min(40, anchorX));
    const html = oval
      ? '<svg aria-hidden="true" class="bizi-tip ' + (above ? "" : "up") +
        '" width="56" height="12"><polygon fill="white" points="' +
        (base - 9) + ',0 ' + (base + 9) + ',0 ' + anchorX + ',12"/></svg>' +
        '<div class="bizi-pin' + (showDocks ? " docks" : "") + chosen + '">' +
        (showDocks ? icon("circle-parking") + availability.docks : icon("bike") + availability.bikes) +
        "</div>"
      : '<div class="pin' + chosen + '" style="--c:' + colors[p.t] + '">' +
        icon(icons[p.t]) + "</div>";
    L.marker(pos, {
      title: label,
      autoPanOnFocus: false,
      zIndexOffset: p === selected ? 400 : 0,
      icon: L.divIcon({
        className: oval ? "bizi-marker" : "",
        iconSize: oval ? [56, 28] : [size, size],
        iconAnchor: oval ? [anchorX, above ? 38 : -10] : [size / 2, size / 2],
        html,
      }),
    })
      .on("add", (e) => e.target.getElement().setAttribute("aria-label", label))
      .on("click", open)
      .addTo(markers);
  }
  render();
}
function heading(label, extra = "") {
  $("title").innerHTML =
    (mode === "home" && !q
      ? ""
      : mode === "route" && track
        ? '<button aria-label="Finalizar ruta" title="Finalizar ruta" onclick="finishRoute()">' +
          icon("x") +
          "</button>"
        : '<button aria-label="Cerrar" onclick="home()">' +
          icon("x") +
          "</button>") +
    "<h2>" +
    label +
    "</h2>" +
    extra;
}
function panel() {
  sheetSwipedAway = false;
  $("top").innerHTML =
    '<label class="search">' +
    icon("search") +
    '<input id="query" type="search" placeholder="Buscar parada, línea o estación" value="' +
    esc(q) +
    '"></label><div class="filters">' +
    [4, 0, 1, 2, 3]
      .filter((t) => !hiddenTypes.has(t))
      .map(
        (t) =>
          '<button style="--c:' +
          colors[t] +
          '" class="' +
          (filter === t ? "on" : "") +
          '" aria-pressed="' +
          (filter === t) +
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
    sheetSwipedAway = false;
    q = e.target.value;
    if (mode === "lines" || mode === "detail" || (track && mode === "route" && q)) {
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
  const deselect = filter === t;
  if (deselect) lastFilter = t;
  keepNetwork = deselect && !$("cycle-key").hidden;
  filter = deselect ? null : t;
  if (mode === "lines" || mode === "detail" || (track && mode === "route" && !deselect)) {
    mode = "home";
    selected = null;
  }
  if (deselect) {
    q = "";
    if (mode === "route" && !track && !routing) {
      restoreRoute();
      mode = "home";
    }
  } else if (mode === "route") q = t === 4 ? "" : " ";
  main.className =
    track && mode === "route" && mobile() && !detailsOpen ? "mini" : "";
  panel();
  if (filter === 2) refresh();
}
function home(m = "home", listState = null) {
  if (m !== "route") restoreRoute();
  version++;
  routing = false;
  selected = null;
  q = listState?.query ?? "";
  mode = m;
  main.className = listState?.size ?? "";
  panel();
  if (listState) $("list").scrollTop = listState.scroll;
}
function tramBadge() {
  return '<b class="line" style="--c:' + colors[1] + '">L1</b>';
}
function meta(p) {
  if (!p.t) return sortedLines(p.info.split(",")).map(busBadge).join("");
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
    (a.length
      ? ""
      : mode === "fav"
        ? "<p>Pulsa el corazón de una parada para guardarla.</p>"
        : "<p>Sin resultados. Prueba otra búsqueda.</p>");
  $("list").scrollTop = scroll;
  render();
}
const cyclePane = map.createPane("cycleNetwork");
cyclePane.style.zIndex = "350";
cyclePane.style.pointerEvents = "none";
let network;
function showNetwork() {
  const active =
    filter === null
      ? keepNetwork
      : mode === "route" || filter === 2 || filter === 3;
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
          color: cycling.types[cycling.category(type)][1],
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
$("cycle-key").innerHTML = ["lane", "path", "calm"]
  .map((type) => cycleLabel(type, cycling.types[type][0]))
  .join("");

let report = "",
  bikePercent = 0,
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
    "</div>"
  );
}
function toggleReport() {
  if (mobile()) {
    main.className = main.className === "large" ? "" : "large";
  } else {
    detailsOpen = !detailsOpen;
  }
  syncRouteSheet();
}
function draw() {
  showNetwork();
  const hideSheet =
    sheetSwipedAway || (filter === null && mode === "home" && !q && !pin);
  main.toggleAttribute("data-no-sheet", hideSheet);
  sheet.inert = hideSheet;
  if (hideSheet) {
    pins();
    return;
  }
  if (mode === "lines") {
    showBusLines();
    render();
  } else if (mode === "route" && !q) planner();
  else if (mode !== "detail") {
    heading(
      pin && mode === "home" && !q
        ? "Cerca del pin"
        : mode === "fav"
          ? "Favoritos"
          : q
            ? "Resultados"
            : filter === 4
              ? located
                ? "Cerca de ti"
                : "Cerca de Plaza de España"
              : types[filter] + " cerca",
      pin && mode === "home"
        ? '<button onclick="plan(pin)" class="pin-route">' +
            icon("route") +
            "Ruta aquí" +
            '</button><button onclick="clearPin();draw()" aria-label="Quitar pin">' +
            icon("x") +
            "</button>"
        : (mode === "home" && !q && filter === 0 ? linesButton() : "") +
            '<button aria-label="Actualizar" onclick="refresh(true)">' +
            icon("refresh-cw") +
            "</button>",
    );
    rows();
  }
  pins();
}
let favoriteListState = null;
function closePoint() {
  if (returnToBus) {
    const { line, direction, scroll } = returnToBus;
    returnToBus = null;
    browseBus(line, direction, scroll);
  } else if (favoriteListState) home("fav", favoriteListState);
  else home();
  favoriteListState = null;
}
function openPoint(i, { recenter = true } = {}) {
  let p = all[i];
  if (mode === "route") {
    setEnd(p, { recenter });
    return;
  }
  if (mode !== "detail") {
    returnToBus = mode === "lines" && busView.line
      ? { ...busView, scroll: $("list").scrollTop } : null;
    favoriteListState = mode === "fav"
      ? { query: q, size: main.className, scroll: $("list").scrollTop }
      : null;
  }
  clearLine();
  setSheetSwipedAway(false);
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
    '<button aria-label="Cerrar" onclick="closePoint()">' +
    icon("x") +
    "</button>";
}
function rackOptions(p) {
  const racks = rackGroups.get(p.i);
  if (!racks || racks.length < 2) return "";
  return '<div class="rack-options" role="group" aria-label="Aparcabicis cercanos">' +
    racks.map((rack) =>
      '<button aria-pressed="' + (rack === p) + '" onclick="openPoint(' +
      rack.i + ', {recenter:false})">N.º ' + esc(rack.id) + " · " +
      esc(rack.info ?? "—") + (rack.info === 1 ? " plaza" : " plazas") + "</button>",
    ).join("") + "</div>";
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
      "</div>" + rackOptions(p)
    );
  const { bikes, docks } = biziAvailability(p);
  return (
    '<div class="capacity">' +
    stat(bikes, bikes === 1 ? "bici" : "bicis") +
    stat(docks, docks === 1 ? "anclaje libre" : "anclajes libres") +
    "</div>" +
    (offline ? "<small>Conéctate para consultar la disponibilidad.</small>"
      : saver.checked ? '<button onclick="refresh(true)">Consultar disponibilidad</button>'
      : !status[p.id] ? "<small>Sin datos en directo</small>" : "")
  );
}
const transitStops = new Map(
  all.filter((p) => p.t < 2).map((p) => [p.key, p]),
);
let activeLine = "", lineLayer, predictions = null;

function clearLine() {
  transferLayout.disconnect();
  lineLayer?.remove();
  lineLayer = null;
  activeLine = "";
}

function lineParts(path, index) {
  const i = Math.floor(index);
  if (i === index) return [path.slice(0, i + 1), path.slice(i)];
  const cut = path[i].map((x, j) => x + (index - i) * (path[i + 1][j] - x));
  return [[...path.slice(0, i + 1), cut], [cut, ...path.slice(i + 1)]];
}

function routeForStop(line, routes, id) {
  const first = routes?.find((r) => r.stops[id] != null);
  if (!first || (line !== "CI1" && line !== "CI2")) return first;

  // Cada mitad continúa en la otra. Empezar por la de la parada elegida.
  const second = routes.find((r) => r !== first);
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  if (!second || !same(first.path.at(-1), second.path[0]) ||
      !same(second.path.at(-1), first.path[0])) return first;

  const stops = { ...first.stops };
  const offset = first.path.length - 1;
  for (const [code, at] of Object.entries(second.stops))
    stops[code] ??= offset + at;
  return {
    path: first.path.concat(second.path.slice(1)),
    stops,
    circular: true,
  };
}

function addDirectionArrows(path, color, opacity) {
  if (path.length < 2) return;
  const arrows = L.polyline([], {
    color, opacity, weight: 3, interactive: false, smoothFactor: 0,
  }).addTo(lineLayer);
  function drawArrows() {
    const shapes = [];
    const bounds = map.getPixelBounds().pad(0.1);
    let a = map.project(path[0]), remaining = 65;
    for (let i = 1; i < path.length; i++) {
      const b = map.project(path[i]);
      const length = a.distanceTo(b);
      if (!length) continue;
      const unit = b.subtract(a).divideBy(length);
      const side = L.point(-unit.y, unit.x).multiplyBy(5);
      while (remaining <= length) {
        const tip = a.add(unit.multiplyBy(remaining));
        if (bounds.contains(tip)) {
          const base = tip.subtract(unit.multiplyBy(7));
          shapes.push([base.add(side), tip, base.subtract(side)].map(
            (point) => map.unproject(point),
          ));
        }
        remaining += 130;
      }
      remaining -= length;
      a = b;
    }
    arrows.setLatLngs(shapes);
  }
  drawArrows();
  map.on("moveend", drawArrows);
  arrows.once("remove", () => map.off("moveend", drawArrows));
}

function selectLine(line, direction) {
  const previous = activeLine;
  clearLine();
  const p = selected;
  if (line !== previous) activeLine = line;
  const routes = typeof transit !== "undefined" ? transit[activeLine] : null;
  const route = direction && !direction.circular
    ? direction
    : routeForStop(activeLine, routes, p.id);
  if (route) {
    drawTransitRoute(line, route, p);
    if (mobile()) main.className = "";
  }
  pins();
  showArrivals(p);
}

function busDirections(line, routes) {
  if (!routes?.length) return [];
  if (line === "CI1" || line === "CI2") {
    const loop = routeForStop(line, routes, Object.keys(routes[0].stops)[0]);
    if (loop.circular) return [loop];
  }
  return routes.map((route) => ({
    ...route,
    circular: route.path[0].every((v, i) => v === route.path.at(-1)[i]),
  }));
}

function orderedBusStops(route) {
  return Object.keys(route.stops)
    .sort((a, b) => route.stops[a] - route.stops[b])
    .map((id) => transitStops.get("0-" + id))
    .filter(Boolean);
}

// Cabeceras de Avanza. Los postes de salida identifican los sentidos aunque
// cambie el orden de los recorridos en los datos municipales.
const busTerminals = {
  21: [3022, 3529, "Barrio Jesús", "Oliver – Miralbueno"],
  22: [755, 271, "Las Fuentes", "Bombarda"],
  23: [1300, 1254, "Parque Venecia", "Siglo XXI"],
  25: [26, 1228, "La Cartuja", "Puerta del Carmen"],
  28: [336, 1013, "Coso", "Montañana/Peñaflor"],
  29: [284, 529, "Camino de las Torres", "San Gregorio"],
  31: [1171, 3071, "Puerto Venecia", "Aljafería"],
  32: [3519, 857, "Santa Isabel", "Bombarda"],
  33: [858, 196, "Pinares de Venecia", "Delicias"],
  34: [1097, 706, "Estación Delicias", "Cementerio"],
  35: [986, 543, "Parque Goya", "Seminario"],
  36: [606, 3535, "Picarral", "Valdefierro"],
  38: [8000, 3539, "Bajo Aragón", "Valdefierro"],
  39: [46, 267, "Pinares de Venecia", "Vadorrey"],
  40: [1275, 1228, "San José", "Plaza Aragón"],
  41: [1274, 1037, "Puerta del Carmen", "Rosales del Canal"],
  42: [545, 1224, "La Paz", "Actur – Rey Fernando"],
  43: [873, 1226, "Juslibol", "Actur – Rey Fernando"],
  44: [1260, 491, "Estación Miraflores", "Actur Rey Fernando"],
  50: [911, 529, "Vadorrey", "San Gregorio"],
  51: [109, 1097, "Pabellón Príncipe Felipe", "Estación Delicias"],
  52: [299, 673, "Miralbueno", "Puerta del Carmen"],
  53: [1000, 299, "Plaza Emperador Carlos Quinto", "Miralbueno"],
  60: [1302, 1303, "Avda. Estudiantes", "Actur Rey Fernando"],
  C1: [730, 888, "Plaza de las Canteras", "Complejo Funerario"],
  C4: [1040, 1171, "Plaza de las Canteras", "Puerto Venecia"],
  N2: [710, 986, "Pza. Aragón", "La Almozara – Actur Rey F. – P. Goya – Arrabal"],
  N6: [669, 26, "Paseo Pamplona", "Plaza Roma – Vía Hispanidad – La Cartuja"],
};
const singleBusDirections = {
  30: "Las Fuentes → Plaza Aragón",
  54: "Rosales del Canal → Tranvía",
  55: "Montecanal → Tranvía",
  56: "Valdespartera → Tranvía",
  57: "Casablanca → Tranvía",
  58: "Fuente de la Junquera → Tranvía",
  59: "Arcosur → Tranvía",
  CI1: "Circular 1", CI2: "Circular 2", CI3: "Circular 3", CI4: "Circular 4",
  N1: "Plaza Aragón → La Jota – Vadorrey – Santa Isabel",
  N3: "Paseo Pamplona → Delicias – Valdefierro – Miralbueno",
  N4: "Paseo Pamplona → Romareda – Rosales del Canal – Arcosur",
  N5: "Pza. Aragón → Las Fuentes – S. José – La Paz – Parque Venecia",
  N7: "Plaza Aragón → Arrabal – San Gregorio – Peñaflor",
};
function busDirectionName(line, stops) {
  if (singleBusDirections[line]) return singleBusDirections[line];
  const first = Number(stops[0].id);
  if (line === "34") {
    if (first === 650) return "Parque de Atracciones → Estación Delicias";
    if (Number(stops.at(-1).id) === 617) return "Estación Delicias → Parque de Atracciones";
  }
  const [outward, inward, start, end] = busTerminals[line] ?? [];
  if (first === outward) return start + " → " + end;
  if (first === inward) return end + " → " + start;
  return stops[0].name + " → " + stops.at(-1).name;
}

const busLines = new Map();
for (const stop of transitStops.values()) {
  if (stop.t !== 0) continue;
  for (const line of new Set(stop.info.split(",").map(lineKey).filter(Boolean))) {
    if (!busLines.has(line)) busLines.set(line, []);
    busLines.get(line).push(stop);
  }
}
let busView = null, returnToBus = null;
function linesButton() {
  return '<button id="all-lines" onclick="browseBus()">' + icon("list") + 'Líneas</button>';
}
function browseBus(line = "", direction = 0, scroll = 0) {
  busView = { line, direction };
  home("lines");
  $("list").scrollTop = scroll;
}
$("bus-lines").onclick = () => {
  if (mode === "lines" && !busView.line) home();
  else browseBus();
};

function openTransitStop(stop, line, route, options) {
  openPoint(stop.i, options);
  selectLine(line, route);
}

function transferLines(info, line) {
  const keys = sortedLines(info.split(","));
  const night = /^N\d+$/.test(line);
  return keys.filter((key) => key !== line && (night || !/^N\d+$/.test(key)));
}

// El último hueco se reserva para el signo + solo cuando hay desbordamiento.
const transferLayout = new ResizeObserver((entries) => {
  for (const { target, contentRect } of entries) {
    const badges = target.children;
    const count = badges.length - 1;
    const capacity = Math.floor((contentRect.width + 4) / 32);
    const visible = capacity >= count ? count : Math.max(0, capacity - 1);
    for (let i = 0; i < count; i++) badges[i].hidden = i >= visible;
    target.lastElementChild.hidden = visible === count;
  }
});

function showBusLines() {
  clearLine();
  const { line, direction } = busView;
  const list = $("list");
  const routesFor = (key) => typeof transit === "undefined" ? null : transit[key];
  if (!line) {
    heading("Líneas de bus");
    const keys = [...busLines.keys()].sort(lineOrder.compare);
    list.innerHTML = "";
    for (const available of [true, false]) {
      const group = keys.filter((key) => !!routesFor(key)?.length === available);
      if (!group.length) continue;
      if (!available) list.insertAdjacentHTML("beforeend", "<h3>Solo paradas · sin trazado</h3>");
      const grid = document.createElement("div");
      grid.className = "bus-grid";
      for (const key of group) {
        const button = document.createElement("button");
        button.setAttribute("aria-label", "Línea " + lineLabel(key));
        button.innerHTML = busBadge(key);
        button.onclick = () => browseBus(key);
        grid.append(button);
      }
      list.append(grid);
    }
    return;
  }
  const routes = busDirections(line, routesFor(line));
  const route = routes[direction];
  const stops = route ? orderedBusStops(route) :
    [...busLines.get(line)].sort((a, b) => a.name.localeCompare(b.name, "es"));
  const color = busColors.get(line) ?? defaultLineColor;
  heading(busBadge(line) + " " + stops.length + " paradas",
    '<button id="fit-line" aria-label="Ver línea completa en el mapa" title="Ver línea completa en el mapa">' +
      icon("maximize") + '</button>' + linesButton());
  $("fit-line").onclick = () => {
    if (mobile()) main.className = "mini";
    map.fitBounds(lineLayer.getBounds(), {
      paddingTopLeft: mobile() ? [24, Math.min(155, map.getSize().y * 0.45)] : [490, 35],
      paddingBottomRight: mobile() ? [35, 100] : [70, 35],
      maxZoom: 17,
    });
  };
  list.innerHTML = "";
  const directionBar = document.createElement("div");
  directionBar.className = "bus-direction";
  if (routes.length > 1) {
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Sentido de la línea " + lineLabel(line));
    routes.forEach((r, i) => {
      select.add(new Option(busDirectionName(line, orderedBusStops(r)), i));
    });
    select.selectedIndex = direction;
    select.onchange = () => browseBus(line, select.selectedIndex);
    const label = document.createElement("span");
    label.textContent = select.options[direction].text;
    directionBar.append(label, select);
    directionBar.insertAdjacentHTML("beforeend", icon("chevron-down"));
  } else {
    directionBar.textContent = !route ? "Sin trazado · orden alfabético" :
      busDirectionName(line, stops);
  }
  list.append(directionBar);
  const items = document.createElement("ol");
  items.className = route ? "bus-stops" : "bus-stops unordered";
  items.style.setProperty("--line-color", color);
  for (const stop of stops) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const parts = stop.name.split(" / ");
    const last = document.createElement("span");
    last.className = "stop-end";
    const name = document.createElement("span");
    name.textContent = parts.pop();
    for (const part of parts) {
      const segment = document.createElement("span");
      segment.textContent = part + " /";
      button.append(segment);
    }
    last.append(name);
    button.append(last);
    const transfers = transferLines(stop.info, line);
    if (transfers.length) {
      const badges = document.createElement("span");
      badges.className = "transfers";
      badges.setAttribute("aria-hidden", "true");
      badges.innerHTML = transfers.map(busBadge).join("") + '<b hidden>+</b>';
      badges.title = "Transbordos: " + transfers.map(lineLabel).join(", ");
      button.setAttribute("aria-label", stop.name + ". " + badges.title);
      last.append(badges);
      transferLayout.observe(badges);
    }
    button.onclick = () => openTransitStop(stop, line, route);
    row.append(button);
    items.append(row);
  }
  list.append(items);
  if (route) drawTransitRoute(line, route);
  else {
    lineLayer = L.featureGroup().addTo(map);
    for (const stop of stops) addLineStop(stop, color, 1, line);
  }
}

function addLineStop(stop, color, opacity, line, route) {
  L.circleMarker(stop.pos, {
    radius: 5, weight: 3, color, opacity,
    fillColor: "white", fillOpacity: opacity, bubblingMouseEvents: false,
  })
    .bindTooltip(esc(stop.name))
    .on("click", () => openTransitStop(stop, line, route, { recenter: false }))
    .addTo(lineLayer);
}

function drawTransitRoute(line, route, p = null) {
  const color = p?.t ? colors[1] : busColors.get(line) ?? defaultLineColor;
  const index = p ? route.stops[p.id] : 0;
  lineLayer = L.featureGroup().addTo(map);
  lineParts(route.path, index).forEach((path, i) => {
    if (path.length < 2) return;
    const opacity = i ? 1 : 0.32;
    L.polyline(path, {
      color, opacity, weight: 5, interactive: false,
    }).addTo(lineLayer);
    if (!p || route.circular) addDirectionArrows(path, color, opacity);
  });
  for (const [id, at] of Object.entries(route.stops)) {
    const stop = transitStops.get((p?.t ?? 0) + "-" + id);
    if (!stop || stop === p) continue;
    addLineStop(stop, color, at < index ? 0.45 : 1, line, route);
  }
  if (p) L.circleMarker(p.pos, {
    radius: 9, weight: 4, color, fillColor: "white", fillOpacity: 1,
    interactive: false,
  }).addTo(lineLayer);
}

function showArrivals(p) {
  const lines = p.t ? ["L1"] : [
    ...p.info.split(","),
    ...(predictions ?? []).map((a) => a.linea),
    activeLine,
  ];
  const buttons = $("line-filter");
  const keys = sortedLines(lines);
  if (buttons.dataset.lines !== keys.join(",")) {
    buttons.dataset.lines = keys.join(",");
    buttons.replaceChildren();
    for (const key of keys) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.line = key;
      button.setAttribute("aria-label", "Filtrar línea " + lineLabel(key));
      button.innerHTML = p.t ? tramBadge() : busBadge(key);
      button.onclick = () => selectLine(key);
      buttons.append(button);
    }
  }
  for (const button of buttons.children)
    button.setAttribute("aria-pressed", String(button.dataset.line === activeLine));

  const missing = activeLine && !lineLayer
    ? "<small>Sin trazado disponible para esta parada.</small>"
    : "";
  if (offline) {
    $("times").innerHTML = missing + "<small>Conéctate para ver las próximas llegadas.</small>";
    return;
  }
  if (saver.checked && predictions === undefined) {
    $("times").innerHTML = missing;
    return;
  }
  if (arrivalFailures && !predictions?.length) {
    $("times").innerHTML = missing + "<small>No se han podido actualizar las llegadas.</small>";
    return;
  }
  const visible = predictions?.filter(
    (a) => !activeLine || p.t === 1 || lineKey(a.linea) === activeLine,
  );
  const warning = arrivalFailures
    ? "<small>Sin actualizar · " + new Date(lastArrivals).toLocaleTimeString("es-ES") + "</small>"
    : "";
  $("times").innerHTML = missing + warning + (visible?.length
    ? arrivals(p, visible)
    : predictions === null
      ? "Consultando llegadas…"
      : "<small>Sin previsiones" +
        (activeLine ? " para la línea " + esc(lineLabel(activeLine)) : "") +
        "</small>");
}

function arrivalMinutes(a) {
  const time = String(a.minutos ?? a.tiempo ?? "").trim();
  if (/^(?:en (?:la )?parada|llegando|inminente|ahora)\b/i.test(time)) return 0;
  const minutes = time.match(/^(?:en\s+)?(\d+)\s*(?:min(?:uto)?s?\.?)?$/i);
  return minutes ? Number(minutes[1]) : Infinity;
}
function compareArrivals(a, b) {
  return arrivalMinutes(a) - arrivalMinutes(b) ||
    lineOrder.compare(lineKey(a.linea), lineKey(b.linea));
}

function arrivals(p, destinations) {
  return (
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
let arrivalFailures = 0, arrivalExpiry;
function arrivalInterval() {
  return 30000 * 2 ** Math.min(arrivalFailures, 3);
}
let arrivalTimer, arrivalRequest = 0;
function scheduleArrivals() {
  clearTimeout(arrivalTimer);
  if (mode !== "detail" || !document.getElementById("refresh-arrivals") ||
      offline || saver.checked || document.hidden) return;
  arrivalTimer = setTimeout(() => refresh(), Math.max(0, arrivalInterval() - (Date.now() - arrivalRequest)));
}

async function detail(update = false, manual = false) {
  clearTimeout(arrivalTimer);
  const p = selected,
    v = ++version;
  if (!update || offline || (saver.checked && !manual)) {
    clearTimeout(arrivalExpiry);
    arrivalFailures = 0;
  }
  const urban = p.t === 0 && /^\d+$/.test(p.id);
  if (!update) {
    $("list").scrollTop = 0;
    predictions = null;
    detailHeading(p);
    $("list").innerHTML =
      (p.t > 1
        ? '<div id="capacity">' + capacity(p) + "</div>"
        : '<div id="line-filter" role="group" aria-label="Filtrar por línea"></div>' +
          (urban || p.t === 1
            ? '<div class="arrival-heading"><h3>Próximas llegadas</h3>' +
              '<button id="refresh-arrivals" aria-label="Actualizar llegadas" title="Actualizar llegadas" onclick="refresh(true)">' +
              icon("refresh-cw") + '<span></span></button></div>'
            : "") +
          '<div id="times" aria-live="polite"></div>') +
      (urban
        ? '<a id="avanza" hidden target="_blank" rel="noopener noreferrer" href="https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste=' +
          p.id +
          '">' +
          icon("external-link") +
          'Ver en Avanza</a>'
        : "") +
      '<button class="primary" onclick="plan(selected)">' +
      icon("bike") +
      "Ruta en bici" +
      "</button>";
    render();
  } else if (p.t === 2) {
    $("capacity").innerHTML = capacity(p);
    render();
  }
  if (p.t > 1) {
    if (!update && p.t === 2) refresh();
    return;
  }
  const button = $("refresh-arrivals");
  if (button) {
    button.disabled = offline;
    button.setAttribute("aria-busy", "false");
    button.querySelector("span").textContent = saver.checked && !manual ? "Consultar" : "";
  }
  if (offline || (saver.checked && !manual) || (!urban && p.t === 0)) {
    if (urban) $("avanza").hidden = true;
    predictions = saver.checked && (urban || p.t) ? undefined : [];
    showArrivals(p);
    return;
  }
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  arrivalRequest = Date.now();
  if (!predictions?.length) {
    predictions = null;
    showArrivals(p);
  }
  try {
    const endpoint = urban ? "/api/bus/" + p.id : api + "parada-tranvia/" + p.id + ".json";
    const r = await get(endpoint);
    if (v !== version || selected !== p || mode !== "detail") return;
    if (offline || !Array.isArray(r.destinos)) throw new Error("Sin previsiones");
    const destinations = r.destinos.flatMap((a) => {
      if (String(a?.minutos ?? "").trim()) return [a];
      if (String(a?.tiempo ?? "").trim()) return [{ ...a, minutos: null }];
      return [a?.primero, a?.segundo]
        .filter((t) => t != null && String(t).trim())
        .map((tiempo) => ({ ...a, minutos: null, tiempo }));
    });
    if (!destinations.length) throw new Error("Sin previsiones");
    predictions = destinations.sort(compareArrivals);
    clearTimeout(arrivalExpiry);
    arrivalFailures = 0;
    lastArrivals = Date.now();
    arrivalExpiry = setTimeout(expireArrivals, 45000);
    if (urban) $("avanza").hidden = true;
  } catch {
    if (v !== version || selected !== p || mode !== "detail") return;
    if (urban) $("avanza").hidden = offline;
    arrivalFailures++;
    if (!predictions?.length || Date.now() - lastArrivals >= 45000) predictions = [];
  }
  button.disabled = false;
  button.setAttribute("aria-busy", "false");
  showArrivals(p);
  scheduleArrivals();
}
let loadingBizi = false, lastBizi = 0, lastArrivals = 0;
async function refresh(manual = false) {
  if (offline) {
    if (manual && navigator.onLine) return connectionChanged();
    if (manual) notify("Sin conexión. Puedes consultar el plano y las líneas.");
    return;
  }
  if (!manual && (saver.checked || document.hidden)) return;
  if (mode === "detail" && selected.t < 2) {
    const button = $("refresh-arrivals");
    if (!button || button.disabled) return;
    if (manual || Date.now() - arrivalRequest >= arrivalInterval()) return detail(true, manual);
    return scheduleArrivals();
  }
  if (loadingBizi || hiddenTypes.has(2) ||
      (mode === "detail" ? selected.t !== 2 : ![2, 4].includes(filter)) ||
      (mode === "route" && !q) || (!manual && Date.now() - lastBizi < 30000)) return;
  loadingBizi = true;
  try {
    let r = await get(
      "https://zaragoza.publicbikesystem.net/customer/gbfs/v2/en/station_status",
    );
    if (
      offline || !Number.isFinite(r.last_updated) ||
      Date.now() / 1000 - r.last_updated > 600
    )
      throw Error();
    lastBizi = Date.now();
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
let alternatives = null,
  showingSafe = false;
function switchRoute(safe) {
  if (!alternatives || safe === showingSafe) return;
  displayRoute(safe);
  planner();
}
// La ruta guardada sigue en el mapa mientras se edita su sustituta.
let previousRoute = null;
function restoreRoute() {
  if (!previousRoute) return;
  ({ track, alternatives, ends, report, detailsOpen, showingSafe, bikePercent } =
    previousRoute);
  previousRoute = null;
  result = "";
}
function updateRouteButton() {
  const button = $("route");
  const active = Boolean(track || previousRoute);
  button.classList.toggle("active", active);
  button.querySelector("span").textContent = active ? "Ver ruta" : "Ruta en bici";
}
function finishRoute() {
  restoreRoute();
  track?.remove();
  track = alternatives = null;
  report = result = "";
  detailsOpen = false;
  ends = [];
  updateRouteButton();
  home();
}
function saveCurrentRoute(editing = false) {
  if (track) {
    previousRoute = {
      editing,
      track,
      alternatives,
      ends,
      report,
      detailsOpen,
      showingSafe,
      bikePercent,
    };
    track = alternatives = null;
  }
}
function editEnd(index) {
  if (routing) return;
  if (track) {
    saveCurrentRoute(true);
    ends = ends.map((end) => ({ ...end }));
    report = result = "";
    detailsOpen = false;
    main.className = "";
    $("list").scrollTop = 0;
  }
  field = index;
  draw();
}
function plan(p) {
  clearPin();
  if (!p) {
    restoreRoute();
    if (track) return home("route");
  }
  saveCurrentRoute();
  report = result = "";
  detailsOpen = false;
  ends = [
    {
      name: located ? "Mi ubicación" : "Plaza de España",
      pos: ref,
      followLocation: true,
    },
    p,
  ];
  field = 1;
  home("route");
  locateIfGranted();
}
function setEnd(p, { recenter = true } = {}) {
  if (track) return;
  ends[field] = p;
  field = ends[0] ? (ends[1] ? 1 - field : 1) : 0;
  q = "";
  result = "";
  version++;
  routing = false;
  report = "";
  main.className = "";
  if (recenter) focus(p.pos);
  panel();
}
function routeSummary(route) {
  const summaryText =
    cycling.travelMinutes(
      route.length,
      route.analysis.rows,
      bikeSpeed.value,
      route.seconds,
    ) +
    " min · " +
    (route.length / 1000).toFixed(2) +
    " km";
  return summaryText;
}
function routeOptions(route) {
  const buttons = ["Más corta", "Segura"].map((name, i) => {
    const safe = Boolean(i);
    const available = safe ? alternatives.safe : alternatives.shortest;
    return '<button aria-pressed="' + (safe === showingSafe) +
      '" onclick="switchRoute(' + safe + ')"' + (available ? "" : " disabled") +
      ">" + name + "</button>";
  });
  const elevation = route.elevation;
  return '<div class="switch-route" role="group" aria-label="Tipo de ruta">' +
    buttons.join("") + "</div>" +
    (elevation ? '<div class="elevation"><span>Desnivel</span><b aria-label="Subida de ' +
      elevation.up + ' metros">↑ ' + elevation.up + ' m</b>' +
      (elevation.down === null ? "" : '<b aria-label="Bajada de ' + elevation.down +
      ' metros">↓ ' + elevation.down + ' m</b>') + "</div>" : "");
}
function planner() {
  const route = track && (showingSafe ? alternatives.safe : alternatives.shortest);
  heading(
    route ? routeSummary(route) +
      '<small class="bike-share">' + (showingSafe ? "Segura" : "Más corta") +
      ' · ' + bikePercent + '% por vías ciclistas</small>' : "Ruta en bici",
    route ? '<button class="report-toggle" aria-controls="route-details" onclick="toggleReport()">' +
      (route.analysis.wrongWay ? icon("triangle-alert") : "") +
      '<span>Detalles</span></button>' : "",
  );
  const fields = ends.map((point, i) => {
    const label = i ? "Destino" : "Origen";
    const name = esc(point?.name || (i ? "Elige destino" : "Elige origen"));
    return '<button class="field' + (!track && field === i ? " current" : "") +
      '" onclick="editEnd(' + i + ')" aria-label="Editar ' + label.toLowerCase() +
      ' · ' + name + '"' + (routing ? " disabled" : "") + '>' +
      icon(i ? "map-pin" : "circle-dot") +
      '<span>' + name + '</span></button>';
  }).join("");
  const editor = '<div class="route-fields"><div>' + fields +
    '</div><button aria-label="Intercambiar" onclick="swapEnds()">' +
    icon("arrow-down-up") + "</button></div>";
  $("list").innerHTML = route
    ? '<div id="route-overview">' + routeOptions(route) + editor + '</div>' +
      '<div id="route-details"><h3>Tipos de vía</h3>' + report +
      '<button class="primary" onclick="finishRoute()">Finalizar ruta</button></div>'
    : editor + (result +
        (!routing && (previousRoute?.editing || !ends[0] || !ends[1])
          ? "<small>Toca el mapa o busca una parada.</small>"
          : "") +
        (routing ? "" : '<button class="primary" onclick="calculate()">' +
          (previousRoute?.editing ? "Recalcular ruta" : "Calcular ruta") + "</button>") +
        (previousRoute?.editing
          ? '<button class="cancel-edit" onclick="plan()">Cancelar edición</button>'
          : ""));
  render();
  routeLayout.disconnect();
  if (route) {
    for (const id of ["title", "route-overview", "route-details", "handle"]) {
      routeLayout.observe($(id));
    }
    syncRouteSheet();
  }
}
function swapEnds() {
  if (track) editEnd(0);
  ends.reverse();
  if (ends.some((p) => p?.followLocation)) locateIfGranted();
  field = 0;
  result = report = "";
  routing = detailsOpen = false;
  version++;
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

async function requestRoute(positions, choice) {
  // Conservamos los identificadores de las preferencias guardadas.
  const profile = choice === "safety" ? "safety" : "fastbike";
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
    signal: AbortSignal.timeout(16000),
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
  if (!Number.isFinite(length)) throw Error("invalid");
  if (length <= 0) throw Error("close");
  const line = coordinates.map(([lon, lat]) => [lat, lon]);

  const analysis = cycling.analyze(line, length, route.properties.messages);
  const elevation = cycling.elevation(route.properties, coordinates);
  const seconds = Number(route.properties["total-time"]);
  return { line, length, analysis, elevation, seconds };
}

function displayRoute(useSafe) {
  const { shortest, safe, original } = alternatives;
  const route = useSafe ? safe : shortest;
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
  if (analysis.conflicts.length) {
    const style = { interactive: false, smoothFactor: 0, lineCap: "butt" };
    layers.push(
      L.polyline(analysis.conflicts, {
        ...style,
        color: "#c50021",
        weight: 10,
      }),
      L.polyline(analysis.conflicts, {
        ...style,
        color: "#fff",
        weight: 4,
        dashArray: "6 6",
      }),
    );
  }
  for (const [i, access] of [line[0], line[line.length - 1]].entries()) {
    const gap = Math.round(map.distance(original[i], access));
    if (gap > 150) throw Error("access");
    if (gap < 10) continue;
    layers.push(
      L.polyline([original[i], access], {
        color: "#1654ed",
        weight: 3,
        dashArray: "4 7",
        interactive: false,
      }),
    );
  }
  const warning = analysis.wrongWay
    ? '<div class="direction-warning" role="note"><strong>Posible sentido contrario</strong> ' +
      (analysis.conflicts.length
        ? "En rojo con rayas blancas en el mapa."
        : "No se ha podido localizar el tramo exacto.") +
      " Comprueba las señales y evita circular en sentido contrario.</div>"
    : "";
  const nextReport =
    warning + cycleReport(analysis) + "<small>BRouter · OpenStreetMap</small>";
  const nextTrack = L.featureGroup(layers).addTo(map);
  (track ?? previousRoute?.track)?.remove();
  previousRoute = null;
  track = nextTrack;
  showingSafe = useSafe;
  report = nextReport;
  bikePercent = analysis.percent;
  updateRouteButton();
  $("list").scrollTop = 0;
  showNetwork();

  result = "";
  setSheetSwipedAway(false);
  if (!mobile() || !$("route-overview")) main.className = mobile() ? "mini" : "";
  map.flyToBounds(track.getBounds(), {
    ...motion(),
    paddingTopLeft: mobile() ? [28, Math.min(198, map.getSize().y * 0.53)] : [490, 50],
    paddingBottomRight: mobile()
      ? [30, Math.min(map.getSize().y * 0.36, (main.className === "mini" ? parseFloat(main.style.getPropertyValue("--route-mini")) || 100 : sheet.offsetHeight) + 22)]
      : [75, 55],
    maxZoom: 18,
  });
}

async function calculate() {
  if (routing || track) return;
  if (offline) return notify("Conéctate para calcular una nueva ruta en bici.");
  if (!ends[0] || !ends[1]) return notify("Selecciona el origen y el destino.");
  const preferSafe = previousRoute?.editing ? previousRoute.showingSafe : defaultProfile.value === "safety";
  const v = ++version;
  routing = true;
  report = "";
  showNetwork();
  result = "<p>Calculando…</p>";
  planner();
  try {
    if (ends.some((p) => p.followLocation)) {
      if (located || pendingFix) {
        try {
          await freshPosition();
        } catch {
          throw Error("location");
        }
      } else await locateIfGranted();
      if (v !== version) return;
      updateRouteLocation();
    }
    const original = ends.map((p) => p.pos);
    if (map.distance(...original) < 10) throw Error("close");
    let positions = original;
    let shortest = null,
      safe = null;
    const validAccess = (candidate) =>
      [candidate.line[0], candidate.line.at(-1)].every(
        (point, i) => map.distance(original[i], point) <= 150,
      );
    try {
      shortest = await requestRoute(positions, "shortest");
    } catch (error) {
      if (v !== version || error.message === "busy") throw error;
      if (error.message === "access") {
        const nearby = original.map(nearbyAccess);
        if (
          nearby.some((p, i) => p !== original[i]) &&
          map.distance(...nearby) >= 10
        )
          positions = nearby;
      }
      if (
        positions !== original ||
        error.name === "TimeoutError" ||
        error.message === "server" ||
        (error instanceof TypeError && navigator.onLine)
      ) {
        try {
          shortest = await requestRoute(positions, "shortest");
        } catch (retryError) {
          if (retryError.message === "busy") throw retryError;
        }
      }
    }
    if (v !== version) return;
    if (shortest && !validAccess(shortest)) shortest = null;
    result = "<p>Calculando la ruta segura…</p>";
    planner();
    try {
      safe = await requestRoute(positions, "safety");
      if (!validAccess(safe)) {
        safe = null;
        throw Error("access");
      }
    } catch (error) {
      if (!shortest) throw error;
    }
    if (v !== version) return;
    alternatives = { shortest, safe, original };
    detailsOpen = false;
    displayRoute(!shortest || (preferSafe && !!safe));
  } catch (error) {
    if (v !== version) return;
    const messages = {
      location:
        "No se pudo actualizar tu ubicación. Reintenta o elige un punto en el mapa.",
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
  if (performance.now() < ignoreTapUntil) return;
  const place = mode === "route" && !track && !routing;
  const onTap = () => {
    if (place)
      setEnd({
        pos: [e.latlng.lat, e.latlng.lng],
        name: "Punto del mapa " + (field ? "B" : "A"),
      });
    else if (mobile()) main.className = "mini";
  };
  if (lastTap && performance.now() - lastTap.time < doubleTapDelay) {
    const currentVersion = version;
    pendingTap = setTimeout(() => {
      if (currentVersion === version) onTap();
    }, doubleTapDelay);
  } else onTap();
});
$("fav").onclick = () => home(mode === "fav" ? "home" : "fav");
$("route").onclick = () => plan(track || previousRoute ? undefined : pin);
let ignoreTapUntil = 0;
function clearPin() {
  pin?.marker.remove();
  pin = null;
}
function dropPin(latlng) {
  clearPin();
  const pos = [latlng.lat, latlng.lng];
  const marker = L.marker(pos, {
    interactive: false,
    icon: destinationIcon,
  }).addTo(map);
  pin = { pos, marker, name: "Pin del mapa" };
  ignoreTapUntil = performance.now() + 700;
  home();
  $("list").scrollTop = 0;
}
map.on("contextmenu", (e) => {
  if (!zoomDrag) dropPin(e.latlng);
});
let hold;
const surface = $("map");
const doubleTapDelay = 300;
let firstTouch, lastTap, zoomDrag, pendingTap;
function zoomCenter(drag, zoom) {
  return map.unproject(map.project(drag.anchor, zoom).subtract(drag.offset), zoom);
}
// Usar el mismo ciclo de movimiento que el gesto de pinza de Leaflet.
// Solo se ajusta al nivel de las teselas al levantar el dedo.
function finishZoomDrag(cancelled) {
  const drag = zoomDrag;
  zoomDrag = null;
  if (!drag) return;
  cancelAnimationFrame(drag.frame);
  if (!drag.moved) {
    if (!cancelled) map.setZoomAround(drag.point, drag.zoom + 1);
    return;
  }
  const zoom = Math.round(drag.target);
  const center = zoomCenter(drag, zoom);
  if (!cancelled && map._zoomAnimated && motion().animate && zoom !== map.getZoom())
    map._animateZoom(center, zoom, true, map.options.zoomSnap);
  else {
    map._move(center, zoom);
    map._moveEnd(true);
  }
}
// Capturar el segundo toque antes de que Leaflet empiece a desplazar el mapa.
surface.addEventListener("touchstart", (event) => {
  const previous = lastTap;
  finishZoomDrag(true);
  lastTap = firstTouch = null;
  if (event.touches.length !== 1 ||
      event.target.closest(".leaflet-control,.leaflet-marker-icon")) return;
  const touch = event.touches[0];
  const point = map.mouseEventToContainerPoint(touch);
  const time = performance.now();
  if (!previous || time - previous.time > doubleTapDelay ||
      point.distanceTo(previous.point) > 32) {
    firstTouch = { point, time };
    return;
  }
  clearTimeout(pendingTap);
  clearTimeout(hold);
  event.preventDefault();
  event.stopImmediatePropagation();
  map._stop();
  zoomDrag = {
    point, zoom: map.getZoom(), moved: false,
    anchor: map.containerPointToLatLng(point),
    offset: point.subtract(map.getSize().divideBy(2)),
  };
}, { capture: true, passive: false });
surface.addEventListener("touchmove", (event) => {
  if (!firstTouch && !zoomDrag) return;
  const point = map.mouseEventToContainerPoint(event.touches[0]);
  if (firstTouch) {
    if (point.distanceTo(firstTouch.point) > 10) firstTouch = null;
    return;
  }
  event.preventDefault();
  const drag = zoomDrag;
  const dy = point.y - drag.point.y;
  if (!drag.moved) {
    if (Math.abs(dy) <= 5) return;
    drag.moved = true;
    map._moveStart(true, false);
  }
  const distance = Math.sign(dy) * Math.max(0, Math.abs(dy) - 5);
  drag.target = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(),
    drag.zoom + distance / 54));
  if (drag.frame != null) return;
  drag.frame = requestAnimationFrame(() => {
    drag.frame = null;
    if (drag.target !== map.getZoom())
      map._move(zoomCenter(drag, drag.target), drag.target, { pinch: true, round: false });
  });
}, { capture: true, passive: false });
surface.addEventListener("touchend", () => {
  const time = performance.now();
  if (firstTouch && time - firstTouch.time < doubleTapDelay)
    lastTap = { point: firstTouch.point, time };
  if (zoomDrag) {
    finishZoomDrag(false);
    ignoreTapUntil = time + 350;
  }
  firstTouch = null;
}, true);
surface.addEventListener("touchcancel", () => {
  finishZoomDrag(true);
  firstTouch = lastTap = null;
}, true);
surface.addEventListener("pointerdown", (e) => {
  clearTimeout(hold);
  if (
    e.pointerType === "mouse" ||
    !e.isPrimary ||
    e.target.closest(".leaflet-control,.leaflet-marker-icon")
  )
    return;
  const point = map.mouseEventToLatLng(e);
  hold = setTimeout(() => dropPin(point), 550);
});
for (const event of ["pointerup", "pointercancel", "pointerleave"])
  surface.addEventListener(event, () => clearTimeout(hold));
map.on("movestart", () => clearTimeout(hold));
let locationRequest = 0,
  lastFix = 0;
function updateDot() {
  dot.getElement()?.classList.toggle("stale", Date.now() - lastFix > 120000);
}
updateDot();
// Compartir únicamente la lectura en curso. Cada uso posterior pide una posición nueva.
let pendingFix;
function freshPosition() {
  if (!pendingFix) {
    pendingFix = new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        timeout: 10000,
        maximumAge: 0,
        enableHighAccuracy: true,
      });
    })
      .then(({ coords, timestamp }) => {
        if (document.hidden) throw Error("hidden");
        ref = [coords.latitude, coords.longitude];
        located = true;
        lastFix = timestamp || Date.now();
        localStorage.zaraLocation = "on";
        dot.setLatLng(ref).addTo(map);
        updateDot();
      })
      .finally(() => {
        pendingFix = null;
      });
  }
  return pendingFix;
}
function updateRouteLocation() {
  if (!located || track || mode !== "route") return;
  for (const end of ends) {
    if (end?.followLocation) {
      end.name = "Mi ubicación";
      end.pos = ref;
    }
  }
  pins();
}
async function locate(automatic = false) {
  const request = ++locationRequest;
  if (!navigator.geolocation) {
    if (!automatic)
      notify("La ubicación no está disponible en este navegador.");
    return;
  }
  const initialCenter = map.getCenter();
  const initialZoom = map.getZoom();
  const first = !located;
  const initialMode = mode,
    initialField = field,
    initialVersion = version;
  try {
    try {
      await freshPosition();
    } catch (error) {
      // El GPS puede tardar en estar disponible al arrancar.
      if (!automatic || !first || ![2, 3].includes(error.code)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (document.hidden || request !== locationRequest) return;
      await freshPosition();
    }
    if (request !== locationRequest) return;
    if (automatic) {
      if (
        mode === "route" &&
        !track &&
        !routing &&
        ends.some((p) => p?.followLocation)
      ) {
        updateRouteLocation();
        if (!q) planner();
      }
      // Una respuesta tardía no debe interrumpir una búsqueda o una ruta.
      if (
        first &&
        !pin &&
        !track &&
        mode === "home" &&
        !q &&
        map.getCenter().equals(initialCenter) &&
        map.getZoom() === initialZoom
      )
        focus(ref, 16, true);
      if (!pin && (mode === "home" || mode === "fav")) draw();
      if (!pin && mode === "detail") {
        detailHeading(selected);
        render();
      }
      return;
    }
    if (
      mode !== initialMode ||
      version !== initialVersion ||
      field !== initialField
    )
      return;
    clearPin();
    if (track) {
      focus(ref, 16);
      if (mode === "home") draw();
    } else if (mode === "route")
      setEnd({ name: "Mi ubicación", pos: ref, followLocation: true });
    else {
      mode = "home";
      selected = null;
      focus(ref, 16);
      panel();
    }
  } catch (error) {
    if (error.code === 1) localStorage.removeItem("zaraLocation");
    if (automatic || request !== locationRequest) return;
    notify(
      error.code === 1
        ? "No hay acceso a tu ubicación. Activa el permiso de ubicación."
        : "No se pudo obtener tu ubicación. Vuelve a intentarlo.",
    );
  }
}
$("bizi-toggle").onclick = function () {
  showDocks = !showDocks;
  this.title = showDocks ? "Mostrar bicis disponibles" : "Mostrar anclajes libres";
  this.setAttribute("aria-label", this.title);
  this.innerHTML = icon(showDocks ? "bike" : "circle-parking");
  pins();
};
$("gps").onclick = () => locate();

let triedOnResume = false;
async function locateIfGranted() {
  updateDot();
  if (document.hidden || !navigator.geolocation) return;
  if (pendingFix) return pendingFix.catch(() => {});
  const request = locationRequest;
  let permission;
  try {
    permission = await navigator.permissions?.query({ name: "geolocation" });
  } catch {}
  if (document.hidden || request !== locationRequest) return;
  const state = permission?.state;
  if (state === "denied") {
    localStorage.removeItem("zaraLocation");
    return;
  }
  // WebKit puede informar de "prompt" al reabrir una app ya autorizada.
  // Evitar que el temporizador repita una posible petición de permiso.
  if (state !== "granted" && localStorage.zaraLocation !== "on") return;
  if (state === "prompt" && triedOnResume) return;
  triedOnResume = true;
  return locate(true);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (!pendingFix) triedOnResume = false;
  } else locateIfGranted();
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted && !document.hidden && !triedOnResume) locateIfGranted();
});
setInterval(locateIfGranted, 45000);
const sheet = main.querySelector("section");
let gesture,
  sheetSwipedAway = false,
  lastFilter = 4;
function setSheetSwipedAway(hidden) {
  sheetSwipedAway = hidden;
  main.toggleAttribute("data-no-sheet", hidden);
  sheet.inert = hidden;
}
// Medir el contenido independiente del alto animado de la tarjeta.
const routeLayout = new ResizeObserver(measureRouteSheet);
function measureRouteSheet() {
  const overview = $("route-overview");
  if (!overview || !mobile()) return;
  const mini = $("handle").offsetHeight + $("title").offsetHeight +
    parseFloat(getComputedStyle(sheet).paddingBottom);
  document.body.style.setProperty("--route-offset", Math.ceil(mini) + "px");
  const medium = mini + overview.offsetHeight;
  const details = $("route-details");
  const sideBySide = getComputedStyle($("list")).display === "grid";
  const large = sideBySide
    ? mini + Math.max(overview.offsetHeight, details.offsetHeight)
    : medium + details.offsetHeight;
  for (const [key, size] of Object.entries({mini, medium, large})) {
    main.style.setProperty("--route-" + key, Math.ceil(size) + "px");
  }
}
function syncRouteSheet() {
  const details = $("route-details");
  if (!details) return;
  const mini = mobile() && main.classList.contains("mini");
  const expanded = mobile() ? main.classList.contains("large") : detailsOpen;
  const button = $("title").querySelector(".report-toggle");
  if (!button) return;
  button.setAttribute("aria-expanded", String(expanded));
  button.querySelector("span").textContent = expanded ? "Menos" : "Detalles";

  if (mini && $("list").contains(document.activeElement))
    $("handle").focus({preventScroll:true});
  $("route-overview").inert = mini;
  details.inert = !expanded;
  $("list").scrollTop = 0;
  measureRouteSheet();
}
new MutationObserver(syncRouteSheet).observe(main, {attributes:true, attributeFilter:["class"]});
window.addEventListener("resize", syncRouteSheet);
function stepRouteSheet(up) {
  const levels = ["mini", "", "large"];
  const index = levels.indexOf(main.className);
  main.className = levels[Math.max(0, Math.min(2, index + (up ? 1 : -1)))];
}

// En Android, Atrás pliega la tarjeta sin perder la selección ni la ruta.
function sheetExpanded() {
  return mobile() && !sheet.inert && !main.classList.contains("mini");
}
function collapseSheet() {
  if (!sheetExpanded()) return;
  main.className = "mini";
}

let sheetWatcher;
function syncSheetBack() {
  if ("CloseWatcher" in window) {
    if (!sheetExpanded()) {
      sheetWatcher?.destroy();
      sheetWatcher = null;
    } else if (!sheetWatcher) {
      sheetWatcher = new CloseWatcher();
      sheetWatcher.addEventListener("close", collapseSheet);
    }
    return;
  }
  // Navegadores sin CloseWatcher. Mantener como máximo una entrada adicional.
  if (sheetExpanded()) {
    if (!history.state?.zaraSheet)
      history.pushState({ zaraSheet: true }, "");
  } else if (history.state?.zaraSheet) history.back();
}
if (!("CloseWatcher" in window))
  window.addEventListener("popstate", (event) => {
    if (!event.state?.zaraSheet) collapseSheet();
    else syncSheetBack();
  });
new MutationObserver(syncSheetBack).observe(main, {
  attributes: true,
  attributeFilter: ["class", "data-no-sheet"],
});
matchMedia("(max-width: 760px), (max-height: 500px) and (pointer: coarse)").addEventListener("change", () => {
  if (!mobile() && sheetSwipedAway) setSheetSwipedAway(false);
  syncSheetBack();
});
const edge = $("sheet-edge");
function startDrag(e) {
  if (
    !mobile() ||
    (e.target === edge && !sheetSwipedAway && hiddenTypes.has(lastFilter)) ||
    !e.isPrimary ||
    e.button !== 0 ||
    !e.target.closest("#title,#handle,#sheet-edge")
  )
    return;
  gesture = {
    id: e.pointerId,
    y: e.clientY,
    height: sheet.getBoundingClientRect().height,
    fromEdge: e.target === edge,
    wasSwipedAway: sheetSwipedAway,
  };
}
function moveDrag(e) {
  if (gesture?.id !== e.pointerId) return;
  const dy = e.clientY - gesture.y;
  if (!gesture.dragged) {
    if (Math.abs(dy) < 7 || (gesture.fromEdge && dy > 0)) return;
    gesture.dragged = true;
    main.setPointerCapture(e.pointerId);
    sheet.style.transition = "none";
    if (gesture.fromEdge) {
      if (gesture.wasSwipedAway) setSheetSwipedAway(false);
      else choose(lastFilter);
    }
    main.setAttribute("data-dragging", "");
  }
  const height = Math.min(
    $("route-overview") ? main.clientHeight - 8 : main.clientHeight - 145,
    Math.max(0, gesture.height - dy),
  );
  sheet.style.height = height + "px";
}
function endDrag(e) {
  if (gesture?.id !== e.pointerId) return;
  const { dragged, fromEdge, wasSwipedAway, y, height } = gesture;
  gesture = null;
  if (!dragged) return;
  ignoreTapUntil = performance.now() + 350;
  const dy = e.clientY - y;
  const visible = height - dy;
  if (e.type === "pointercancel" || Math.abs(dy) < 24) {
    if (fromEdge) {
      if (wasSwipedAway) setSheetSwipedAway(true);
      else choose(filter);
    }
  } else if (visible < 40 && dy > 0 && !routing) {
    setSheetSwipedAway(true);
  } else if ($("route-overview")) {
    if (fromEdge) main.className = "mini";
    const medium = parseFloat(main.style.getPropertyValue("--route-medium"));
    if (dy < 0 && visible > medium + 45) main.className = "large";
    else if (fromEdge) main.className = visible < medium / 2 ? "mini" : "";
    else if (dy > 0 && visible < medium / 2) main.className = "mini";
    else stepRouteSheet(dy < 0);
  } else if (fromEdge) {
    main.className =
      visible > main.clientHeight * 0.55
        ? "large"
        : visible < 100
          ? "mini"
          : "";
  } else if (dy < 0) {
    main.className =
      main.className === "mini" && visible < main.clientHeight * 0.5
        ? ""
        : "large";
  } else {
    main.className =
      main.className === "large" && visible > main.clientHeight * 0.3
        ? ""
        : "mini";
  }
  sheet.getBoundingClientRect();
  main.removeAttribute("data-dragging");
  sheet.style.transition = "";
  sheet.style.height = "";
}
main.addEventListener("pointerdown", startDrag);
main.addEventListener("pointermove", moveDrag);
main.addEventListener("pointerup", endDrag);
main.addEventListener("pointercancel", endDrag);
document.addEventListener(
  "click",
  (e) => {
    if (e.detail && performance.now() < ignoreTapUntil) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);
$("handle").onclick = () => {
  if ($("route-overview")) stepRouteSheet(main.className !== "large");
  else main.className = main.className ? "" : "large";
};
function connectionChanged() {
  offline = !navigator.onLine;
  unavailableTiles = false;
  resetLiveData();
}
function resetLiveData() {
  updateBase();
  status = {};
  lastBizi = 0;
  if (mode === "detail") {
    detail(true);
    if (selected.t === 2) refresh();
  } else {
    draw();
    refresh();
  }
}
saver.onchange = () => {
  localStorage.setItem("zarago.saveData", saver.checked ? "on" : "off");
  resetLiveData();
};
window.addEventListener("offline", connectionChanged);
window.addEventListener("online", connectionChanged);
updateBase();
focus(ref, 16, true);
panel();
syncSheetBack();
locateIfGranted();
refresh();
setInterval(() => {
  if (document.hidden || offline) return;
  if (saver.checked) expireLiveData();
  else if (mode !== "detail" || selected.t > 1) refresh();
}, 45000);
function expireArrivals() {
  if (mode === "detail" && selected.t < 2 && predictions?.length &&
      Date.now() - lastArrivals >= 45000) {
    predictions = saver.checked ? undefined : [];
    showArrivals(selected);
  }
}
function expireLiveData() {
  expireArrivals();
  if (lastBizi && Date.now() - lastBizi >= 45000) {
    lastBizi = 0;
    status = {};
    if (mode === "detail" && selected.t === 2) detail(true);
    else if (mode !== "detail" && (filter === 2 || filter === 4)) draw();
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearTimeout(arrivalTimer);
  else {
    expireLiveData();
    refresh();
  }
});
