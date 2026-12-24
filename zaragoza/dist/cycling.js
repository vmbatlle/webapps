// Coordenadas métricas locales para comparar segmentos dentro de Zaragoza.
const cycling = (() => {
  const types = {
    lane: ["Carril bici", "#008765"],
    path: ["Senda ciclable", "#903acb"],
    calm: ["Pacificada", "#df7200"],
    walk: ["Peatonal", "#cc3946"],
    other: ["Otras o desconocidas", "#596477"],
  };
  // Conservar los tipos de la fuente y agruparlos antes de sumar distancias.
  const category = (type) => (type === "side" ? "lane" : type);
  const cell = 64,
    tolerance = 8;
  const project = ([lat, lon]) => [
    (lon + 0.88) * 83100,
    (lat - 41.65) * 111100,
  ];
  const grid = new Map();
  function index() {
    for (const [type, lines] of Object.entries({
      ...cycleways,
      street: typeof streets30 === "undefined" ? [] : streets30,
    })) {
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
      const score =
        distance + 8 * (1 - alignment) + (s.type === "street" ? 12 : 0);
      if (distance <= tolerance && score < best) {
        type = s.type;
        best = score;
      }
    }
    return type;
  }

  // BRouter expresa el sentido recorrido respecto al trazado de la vía OSM.
  function againstTraffic(messages) {
    const column = Array.isArray(messages?.[0])
      ? messages[0].indexOf("WayTags")
      : -1;
    if (column < 0) return false;
    return messages.slice(1).some((row) => {
      const tags = new Map(
        String(row?.[column] ?? "")
          .split(/\s+/)
          .map((pair) => pair.split("=")),
      );
      const reverse = tags.get("reversedirection") === "yes";
      const yes = ["yes", "true", "1"];
      const no = ["no", "false", "0"];
      const permission = tags.get(
        reverse ? "bicycle:backward" : "bicycle:forward",
      );
      if (permission === "no") return true;
      if (permission === "yes" || permission === "designated") return false;
      const bicycle = tags.get("oneway:bicycle");
      if (no.includes(bicycle)) return false;
      if (yes.includes(bicycle)) return reverse;
      if (bicycle === "-1") return !reverse;
      const oneway =
        tags.get("oneway") ??
        (tags.get("junction") === "roundabout" ? "yes" : "no");
      const wrong = reverse ? yes.includes(oneway) : oneway === "-1";
      if (!wrong) return false;
      // Un carril de contraflujo puede permitir el sentido contrario a los coches.
      for (const key of [
        "cycleway",
        "cycleway:left",
        "cycleway:right",
        "cycleway:both",
      ]) {
        const lane = tags.get(key);
        if (
          [
            "opposite",
            "opposite_lane",
            "opposite_track",
            "opposite_share_busway",
          ].includes(lane)
        )
          return false;
        const direction = tags.get(key + ":oneway");
        if (
          lane &&
          lane !== "no" &&
          (no.includes(direction) ||
            (reverse ? direction === "-1" : yes.includes(direction)))
        )
          return false;
      }
      return true;
    });
  }

  // Cada mensaje de BRouter termina en un vértice de la geometría (microgrados).
  // Mantener el orden de los vértices incluso si el itinerario vuelve sobre sí.
  function wayTypes(line, messages, conflicts) {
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
      if (againstTraffic([messages[0], row])) {
        conflicts.push(line.slice(start - 1, end + 1));
      }
      const way = String(row[tags]).match(/(?:^|\s)highway=(\w+)/)?.[1];
      let type = "other";
      if (way === "cycleway") type = "lane";
      else if (way === "path" && /\bbicycle=designated\b/.test(row[tags]))
        type = "path";
      else if (["footway", "pedestrian", "steps"].includes(way)) type = "walk";
      else if (
        way === "living_street" ||
        /(?:^|\s)maxspeed=30(?:\s|$)/.test(row[tags])
      )
        type = "calm";
      for (; start <= end; start++) types[start] = type;
    }
    return types;
  }

  function analyze(line, meters, messages) {
    const conflicts = [];
    const osm = wayTypes(line, messages, conflicts);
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
        const type =
          local === "street"
            ? !osm[i] || osm[i] === "other"
              ? "calm"
              : osm[i]
            : local === "other"
              ? osm[i] || "other"
              : category(local);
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
      (n, r) => n + (["lane", "path"].includes(r.type) ? r.percent : 0),
      0,
    );
    return {
      parts,
      rows: relevant,
      percent,
      conflicts,
      wrongWay: conflicts.length > 0 || againstTraffic(messages),
    };
  }
  function elevation(properties, coordinates) {
    const raw = properties["filtered ascend"] ?? properties["filtered-ascend"];
    if (
      raw == null ||
      !String(raw).trim() ||
      !Number.isFinite(+raw) ||
      +raw < 0
    )
      return null;
    const start = coordinates[0]?.[2],
      end = coordinates.at(-1)?.[2];
    const net =
      Number.isFinite(start) && Number.isFinite(end)
        ? end - start
        : properties["plain-ascend"];
    const up = Math.round(+raw);
    const down =
      net != null && String(net).trim() && Number.isFinite(+net)
        ? Math.max(0, Math.round(+raw - net))
        : null;
    return { up, down };
  }

  function travelMinutes(length, rows, speed, seconds) {
    if (speed === "brouter") {
      if (Number.isFinite(seconds) && seconds > 0)
        return Math.max(1, Math.round(seconds / 60));
      speed = 15;
    }
    const walk = Math.min(
      length,
      rows.find((row) => row.type === "walk")?.distance ?? 0,
    );
    const hours = (length - walk) / (1000 * speed) + walk / 5000;
    return Math.max(1, Math.round(hours * 60));
  }

  return {
    travelMinutes,
    elevation,
    category,
    types,
    analyze,
    againstTraffic,
  };
})();
