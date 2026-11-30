// Simplification + quantization erase the tiniest shapes (Vatican, some Maldives atolls). Put each one
// back from the unsimplified source, quantized onto the same grid, so nothing goes missing:
// a country without a shape drops out of the 204 count, search and clicks.
// a1: matched by feature order (same order as the source). a0: matched by country code.
import { readFileSync, writeFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));

function fill(topoPath, srcPath, match) {
  const topo = read(topoPath), src = read(srcPath).features;
  const geoms = Object.values(topo.objects)[0].geometries;
  const { scale: [sx, sy], translate: [tx, ty] } = topo.transform;
  const ring = (coords) => {
    const q = [];
    for (const [x, y] of coords) {
      const p = [Math.round((x - tx) / sx), Math.round((y - ty) / sy)];
      const l = q[q.length - 1];
      if (!l || l[0] !== p[0] || l[1] !== p[1]) q.push(p);
    }
    if (q.length < 2) q.push([q[0][0] + 1, q[0][1]], [q[0][0] + 1, q[0][1] + 1]); // keep it non-empty
    if (q[0][0] !== q[q.length - 1][0] || q[0][1] !== q[q.length - 1][1]) q.push([...q[0]]);
    const arc = q.map((p, i) => (i ? [p[0] - q[i - 1][0], p[1] - q[i - 1][1]] : p));
    topo.arcs.push(arc);
    return [topo.arcs.length - 1];
  };
  const filled = [];
  geoms.forEach((g, i) => {
    if (g.type) return;
    const f = match(g, i, src);
    if (!f?.geometry) return;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const arcs = polys.map((rings) => rings.map(ring));
    Object.assign(g, arcs.length === 1 ? { type: 'Polygon', arcs: arcs[0] } : { type: 'MultiPolygon', arcs });
    filled.push(g.properties.n ?? g.properties.c);
  });
  writeFileSync(new URL(topoPath, import.meta.url), JSON.stringify(topo));
  console.log(`${topoPath}: restored ${filled.length} tiny shape(s) ${filled.join(', ')}`);
}

fill('../public/data/a1.topo.json', 'raw/a1_slim.geojson', (g, i, src) => src[i]);
fill('../public/data/a0.topo.json', 'raw/a0_slim.geojson', (g, i, src) => src.find((f) => f.properties.c === g.properties.c));
