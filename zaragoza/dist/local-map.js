// Plano de IDEZar. Dibujar solo las calles que cruzan cada cuadro visible.
function municipalMap() {
  const layer = L.gridLayer({
    tileSize: 512, keepBuffer: 1, updateWhenIdle: true,
    attribution: "Plano local · Ayto. Zaragoza",
  });
  const roads = cityRoads.map(([kind, name, geometry]) => {
    const path = typeof geometry === "number" ? streets30[geometry] : geometry;
    return { kind, name, path, bounds: L.latLngBounds(path) };
  }).sort((a, b) => a.kind - b.kind);

  layer.createTile = ({ x, y, z }) => {
    const size = layer.getTileSize().x;
    const origin = L.point(x * size, y * size);
    const bounds = L.latLngBounds(
      map.unproject(origin, z), map.unproject(origin.add([size, size]), z),
    ).pad(0.06);
    const canvas = document.createElement("canvas");
    const scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = canvas.height = size * scale;
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.fillStyle = "#e7ecee";
    ctx.fillRect(0, 0, size, size);
    ctx.lineJoin = ctx.lineCap = "round";
    const labels = [];
    const paths = [new Path2D(), new Path2D(), new Path2D()];
    for (const { kind, name, path, bounds: box } of roads) {
      if (!bounds.intersects(box) || (kind > 3 && z < 13)) continue;
      const group = kind <= 2 ? 2 : kind === 3 ? 1 : 0;
      const line = paths[group];
      let prev, best = 0, label;
      for (const coord of path) {
        const point = map.project(coord, z).subtract(origin);
        if (!prev) line.moveTo(point.x, point.y);
        else {
          line.lineTo(point.x, point.y);
          const length = prev.distanceTo(point);
          if (name && z >= (group ? 13 : 15) && length > best) {
            const mid = prev.add(point).divideBy(2);
            const angle = Math.atan2(point.y - prev.y, point.x - prev.x);
            label = { name, mid, angle, length };
            best = length;
          }
        }
        prev = point;
      }
      if (label) labels.push(label);
    }
    const width = Math.min(24, Math.max(1, 4 * 2 ** (z - 16)));
    for (const border of [true, false]) {
      paths.forEach((path, i) => {
        ctx.strokeStyle = border ? "#cad3d9" : i === 2 ? "#fff3ca" : "#fff";
        ctx.lineWidth = width * (1 + i * 0.62) + (border ? 1.6 : 0);
        ctx.stroke(path);
      });
    }
    ctx.font = "600 12px DM, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#ffffffed";
    ctx.fillStyle = "#465565";
    const placed = [];
    for (const { name, mid, angle, length } of labels) {
      const radius = ctx.measureText(name).width / 2 + 5;
      if (length < radius * 1.5 || mid.x < radius || mid.y < radius ||
          mid.x > size - radius || mid.y > size - radius ||
          placed.some(([pos, r]) => pos.distanceTo(mid) < r + radius)) continue;
      placed.push([mid, radius]);
      ctx.save();
      ctx.translate(mid.x, mid.y);
      ctx.rotate(Math.abs(angle) > Math.PI / 2 ? angle + Math.PI : angle);
      ctx.strokeText(name, 0, 0);
      ctx.fillText(name, 0, 0);
      ctx.restore();
    }
    return canvas;
  };
  return layer;
}
