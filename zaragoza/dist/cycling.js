// Coordenadas métricas locales para comparar segmentos dentro de Zaragoza.
const cycling = (() => {
  const types = {
    lane: ["Carril bici en calzada", "#008765"],
    side: ["Carril bici en acera", "#1861e8"],
    path: ["Senda ciclable", "#903acb"],
    calm: ["Vía pacificada", "#df7200"],
    bike: ["Vía ciclista OSM", "#008ba8"],
    living: ["Prioridad peatonal", "#ad4873"],
    walk: ["Tramo peatonal", "#cc3946"],
    road: ["Otra calzada", "#596477"],
    other: ["Sin identificar", "#8895a7"],
  };
  const cell = 64,
    tolerance = 8;
  const project = ([lat, lon]) => [
    (lon + 0.88) * 83100,
    (lat - 41.65) * 111100,
  ];
  const grid = new Map();
  function index() {
    for (const [type, lines] of Object.entries(cycleways)) {
      for (const line of lines) {
        let [x, y] = project(line[0]);
        for (let i = 1; i < line.length; i++) {
          const [u, v] = project(line[i]);
          const dx = u - x,
            dy = v - y;
          const len = Math.hypot(dx, dy);
          if (!len) continue;
          const segment = { x, y, ux: dx / len, uy: dy / len, len, type };
          for (
            let a = Math.floor((Math.min(x, u) - tolerance) / cell);
            a <= Math.floor((Math.max(x, u) + tolerance) / cell);
            a++
          ) {
            for (
              let b = Math.floor((Math.min(y, v) - tolerance) / cell);
              b <= Math.floor((Math.max(y, v) + tolerance) / cell);
              b++
            ) {
              const key = a + ":" + b;
              if (!grid.has(key)) grid.set(key, []);
              grid.get(key).push(segment);
            }
          }
          x = u;
          y = v;
        }
      }
    }
  }

  function nearest(x, y, ux, uy) {
    const candidates = grid.get(
      Math.floor(x / cell) + ":" + Math.floor(y / cell),
    );
    let best = Infinity,
      type = "other";
    for (const s of candidates || []) {
      const alignment = Math.abs(ux * s.ux + uy * s.uy);
      if (alignment < Math.cos(Math.PI / 6)) continue;
      const dx = x - s.x,
        dy = y - s.y;
      const along = dx * s.ux + dy * s.uy;
      if (along < -1 || along > s.len + 1) continue;
      const distance = Math.abs(dx * s.uy - dy * s.ux);
      const score = distance + 8 * (1 - alignment);
      if (distance <= tolerance && score < best) {
        type = s.type;
        best = score;
      }
    }
    return type;
  }

  // Cada mensaje de BRouter termina en un vértice de la geometría (microgrados).
  // Mantener el orden de los vértices incluso si el itinerario vuelve sobre sí.
  function wayTypes(line, messages) {
    const types = [];
    if (!Array.isArray(messages) || !Array.isArray(messages[0])) return types;
    const [lon, lat, tags] = ["Longitude", "Latitude", "WayTags"].map((k) =>
      messages[0].indexOf(k),
    );
    if (Math.min(lon, lat, tags) < 0) return types;
    let start = 1;
    for (const row of messages.slice(1)) {
      if (!Array.isArray(row)) break;
      let end = start;
      while (
        end < line.length &&
        (Math.abs(line[end][0] * 1e6 - row[lat]) > 0.5 ||
          Math.abs(line[end][1] * 1e6 - row[lon]) > 0.5)
      )
        end++;
      if (
        end === line.length ||
        !Number.isFinite(Number(row[lat])) ||
        !Number.isFinite(Number(row[lon]))
      )
        break;
      const way = String(row[tags]).match(/(?:^|\s)highway=(\w+)/)?.[1];
      let type = "other";
      if (
        way === "cycleway" ||
        (way === "path" && /\bbicycle=designated\b/.test(row[tags]))
      )
        type = "bike";
      else if (way === "living_street") type = "living";
      else if (["footway", "pedestrian", "steps"].includes(way)) type = "walk";
      else if (
        [
          "residential",
          "service",
          "primary",
          "secondary",
          "tertiary",
          "unclassified",
          "trunk",
        ].includes(way)
      )
        type = "road";
      for (; start <= end; start++) types[start] = type;
    }
    return types;
  }

  function analyze(line, meters, messages) {
    const osm = wayTypes(line, messages);
    if (!grid.size) index();
    const parts = [];
    const totals = Object.fromEntries(
      Object.keys(types).map((key) => [key, 0]),
    );
    let length = 0;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i];
      const [x, y] = project(a),
        [u, v] = project(b);
      const dx = u - x,
        dy = v - y,
        len = Math.hypot(dx, dy);
      if (!len) continue;
      const n = Math.max(1, Math.ceil(len / 3 - 1e-9));
      length += len;
      for (let j = 0; j < n; j++) {
        const f = (j + 0.5) / n;
        const local = nearest(x + dx * f, y + dy * f, dx / len, dy / len);
        const type = local === "other" ? osm[i] || "other" : local;
        totals[type] += len / n;
        if (parts.at(-1)?.type !== type) {
          const start = [
            a[0] + ((b[0] - a[0]) * j) / n,
            a[1] + ((b[1] - a[1]) * j) / n,
          ];
          if (j) parts.at(-1).points.push(start);
          parts.push({ type, points: [start] });
        }
      }
      parts.at(-1).points.push(b);
    }
    if (!length) throw Error("close");
    // Distribuir el redondeo entre los grupos para que los totales cuadren.
    function distribute(total) {
      const exact = Object.values(totals).map(
        (value) => (value / length) * total,
      );
      const values = exact.map(Math.floor);
      const order = values
        .map((_, i) => i)
        .sort((a, b) => exact[b] - values[b] - (exact[a] - values[a]));
      const missing = total - values.reduce((a, b) => a + b, 0);
      for (let i = 0; i < missing; i++) values[order[i]]++;
      return values;
    }
    const percents = distribute(100),
      distances = distribute(Math.round(meters));
    const rows = Object.keys(types).map((type, i) => ({
      type,
      percent: percents[i],
      distance: distances[i],
    }));
    const relevant = rows.filter((r) => totals[r.type] > 0);
    const percent = relevant.reduce(
      (n, r) =>
        n + (["lane", "side", "path", "bike"].includes(r.type) ? r.percent : 0),
      0,
    );
    return { parts, rows: relevant, percent };
  }
  function meters(route, type) {
    return route.analysis.rows.find((row) => row.type === type)?.distance ?? 0;
  }

  // Buscar una vía paralela en el tramo de calzada más largo entre vías
  // ciclistas. La sugerencia solo guía a BRouter, nunca altera la geometría.
  function parallelPoint(route) {
    const parts = route.analysis.parts;
    const isBike = (part) =>
      ["lane", "side", "path", "bike"].includes(part?.type);
    let best = null,
      longest = 80;
    for (let i = 1; i < parts.length - 1; i++) {
      if (
        parts[i].type !== "road" ||
        !isBike(parts[i - 1]) ||
        !isBike(parts[i + 1])
      )
        continue;
      const points = parts[i].points.map(project);
      let length = 0;
      const sections = [];
      for (let j = 1; j < points.length; j++) {
        const [x, y] = points[j - 1],
          [u, v] = points[j];
        const size = Math.hypot(u - x, v - y);
        if (!size) continue;
        sections.push({
          x,
          y,
          ux: (u - x) / size,
          uy: (v - y) / size,
          start: length,
          size,
        });
        length += size;
      }
      if (length <= longest) continue;
      let score = Infinity,
        candidate = null;
      for (const section of sections) {
        const { x, y, ux, uy, start, size } = section;
        const offset = Math.max(0, Math.min(size, length / 2 - start));
        const deviation = Math.abs(start + offset - length / 2);
        if (deviation > length * 0.25) continue;
        const cx = x + offset * ux,
          cy = y + offset * uy;
        const a = Math.floor(cx / cell),
          b = Math.floor(cy / cell);
        for (let m = a - 1; m <= a + 1; m++) {
          for (let n = b - 1; n <= b + 1; n++) {
            for (const s of grid.get(m + ":" + n) || []) {
              if (s.type === "calm") continue;
              const alignment = Math.abs(s.ux * ux + s.uy * uy);
              if (alignment < 0.8) continue;
              const along = (cx - s.x) * s.ux + (cy - s.y) * s.uy;
              if (along < -4 || along > s.len + 4) continue;
              const t = Math.max(0, Math.min(s.len, along));
              const px = s.x + s.ux * t,
                py = s.y + s.uy * t;
              const gap = Math.hypot(px - cx, py - cy);
              if (gap < tolerance || gap > 50) continue;
              const cost = gap + deviation + 20 * (1 - alignment);
              if (cost < score) {
                candidate = [41.65 + py / 111100, -0.88 + px / 83100];
                score = cost;
              }
            }
          }
        }
      }
      if (candidate) {
        best = candidate;
        longest = length;
      }
    }
    return best;
  }

  function shouldCompare(route) {
    return meters(route, "road") >= 100 && route.analysis.percent < 95;
  }

  function preferAlternative(base, option) {
    const saved = meters(base, "road") - meters(option, "road");
    if (
      option.length > base.length * 1.1 ||
      option.seconds > base.seconds + 180
    )
      return false;
    if (option.analysis.percent < base.analysis.percent + 3 || saved < 50)
      return false;
    if (meters(option, "walk") > meters(base, "walk") + 60) return false;
    return meters(option, "other") <= meters(base, "other") + 30;
  }

  return {
    types,
    analyze,
    meters,
    parallelPoint,
    shouldCompare,
    preferAlternative,
  };
})();
