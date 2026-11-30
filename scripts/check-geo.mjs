// Refuses a map data rebuild that changes any key saved marks and places depend on:
// the province keys (k) and the country codes (c), plus each province's country.
import { readFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url)));
const props = (t) => Object.values(t.objects)[0].geometries.map((g) => g.properties);
const fail = [];
const [a0, a1, p0, p1] = ['../public/data/a0.topo.json', '../public/data/a1.topo.json', 'raw/prev_a0.topo.json', 'raw/prev_a1.topo.json'].map((p) => props(read(p)));
const k = (x) => x.map((p) => p.k + '|' + p.c).sort().join('\n');
if (k(a1) !== k(p1)) fail.push('province keys or their countries changed');
const c = (x) => x.map((p) => [p.c, p.n, p.ct, p.s].join('|')).sort().join('\n');
if (c(a0) !== c(p0)) {
  const was = new Set(p0.map((p) => p.c)), now = new Set(a0.map((p) => p.c));
  fail.push(`countries changed: missing [${[...was].filter((x) => !now.has(x))}], new [${[...now].filter((x) => !was.has(x))}]`);
}
if (a0.some((p) => !p.n)) fail.push('a country has no name');
for (const [name, path] of [['country', '../public/data/a0.topo.json'], ['province', '../public/data/a1.topo.json']]) {
  const empty = Object.values(read(path).objects)[0].geometries.filter((g) => !g.type).map((g) => g.properties.n ?? g.properties.c);
  if (empty.length) fail.push(`${name}(s) without a shape: ${empty.join(', ')}`);
}
if (fail.length) { console.error('check-geo FAILED:\n - ' + fail.join('\n - ')); process.exit(1); }
console.log(`check-geo ok: ${a1.length} provinces, ${a0.length} countries, keys unchanged`);
