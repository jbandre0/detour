// Builds the chart-style map assets from the sibling Alamasim project (same author):
//   public/flags/<iso2>.png        268 flag images (from Alamasim src/flags.json)
//   public/data/atlas.json         per country (ADM0_A3): flag code, capital, label point
//   public/img/parchment.jpg       the parchment texture (free to use)
// Usage: node scripts/build-atlas.mjs [path/to/Alamasim]   (default: ../Alamasim)
// Only needed to change flags or capitals. Output is committed.
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { feature } from 'topojson-client';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = process.argv[2] || join(root, '..', 'Alamasim');
const J = (p) => JSON.parse(readFileSync(p, 'utf8'));

// Wayfarer's own country list (the keys that matter).
const t0 = J(join(root, 'public/data/a0.topo.json'));
const a0 = feature(t0, t0.objects[Object.keys(t0.objects)[0]]).features.filter((f) => f.geometry);
const codes = [...new Set(a0.map((f) => f.properties.c))];

// Flags.
const flags = J(join(src, 'src/flags.json'));
mkdirSync(join(root, 'public/flags'), { recursive: true });
let nFlags = 0;
for (const [iso, url] of Object.entries(flags.flags)) {
  const m = /^data:image\/png;base64,(.+)$/.exec(url);
  if (!m) continue;
  writeFileSync(join(root, 'public/flags', iso + '.png'), Buffer.from(m[1], 'base64'));
  nFlags++;
}
const haveFlag = (iso) => !!iso && !!flags.flags[iso];

// ISO-2 per ADM0_A3: Natural Earth's ISO_A2_EH (handles France / Norway "-99"), then Alamasim's map.
const ne = J(join(src, 'data-raw/countries.geojson')).features.map((f) => f.properties);
const neBy = new Map(ne.map((p) => [p.ADM0_A3, p]));
const EXTRA = { KOS: 'xk', SDS: 'ss', PSX: 'ps', SAH: 'eh', CYN: null, SOL: null, KAS: null };

// Capitals: Natural Earth populated places, "Admin-0 capital", biggest if several.
const places = J(join(src, 'data-raw/places.geojson')).features.map((f) => f.properties);
const capBy = new Map();
for (const p of places) {
  if (p.featurecla !== 'Admin-0 capital') continue;
  const cur = capBy.get(p.adm0_a3);
  if (!cur || (p.pop_max || 0) > (cur.pop_max || 0)) capBy.set(p.adm0_a3, p);
}

const atlas = {};
const missing = [];
for (const c of codes) {
  const p = neBy.get(c);
  let iso = c in EXTRA ? EXTRA[c] : null;
  if (!(c in EXTRA) && p) for (const k of ['ISO_A2_EH', 'ISO_A2', 'WB_A2']) {
    const v = String(p[k] || '').toLowerCase();
    if (/^[a-z]{2}$/.test(v) && haveFlag(v)) { iso = v; break; }
  }
  if (!iso && !(c in EXTRA) && flags.flagOf?.[c] && haveFlag(flags.flagOf[c])) iso = flags.flagOf[c];
  const cap = capBy.get(c);
  const e = {};
  if (iso && haveFlag(iso)) e.f = iso;
  else missing.push(c);
  if (cap) e.cap = [cap.name, +(+cap.longitude).toFixed(3), +(+cap.latitude).toFixed(3)];
  if (p && p.LABEL_X != null) e.lab = [+(+p.LABEL_X).toFixed(3), +(+p.LABEL_Y).toFixed(3)];
  atlas[c] = e;
}
writeFileSync(join(root, 'public/data/atlas.json'), JSON.stringify(atlas));

mkdirSync(join(root, 'public/img'), { recursive: true });
const parch = join(src, 'Images/Images to Use/amazing-parchment-background.jpg');
if (existsSync(parch)) copyFileSync(parch, join(root, 'public/img/parchment.jpg'));

console.log(`flags: ${nFlags} files; countries: ${codes.length}; with flag: ${codes.length - missing.length}; with capital: ${[...capBy.keys()].filter((c) => atlas[c]).length}`);
console.log('no flag:', missing.join(' '));
