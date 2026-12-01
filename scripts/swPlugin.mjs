// Vite plugin: after a build, writes dist/sw.js (the offline service worker) from scripts/sw.template.js.
// The version is a hash of every built file, so any change in the app makes a new cache.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));

/** The files to save, relative to the app folder (no sw.js itself, no source maps, no OS junk). */
export function listFiles(outDir) {
  return walk(outDir)
    .map((p) => relative(outDir, p).split('\\').join('/'))
    // .woff duplicates of .woff2 fonts are never requested by modern browsers: do not save them
    .filter((f) => f !== 'sw.js' && !f.endsWith('.map') && !f.endsWith('.woff') && !f.split('/').pop().startsWith('.'))
    .sort();
}

export function swSource(template, files, version) {
  // Each marker must appear exactly once, or the worker would be silently wrong.
  for (const m of ['__SW_VERSION__', '__SW_FILES__']) {
    if (template.split(m).length !== 2) throw new Error(`sw.template.js: ${m} must appear exactly once`);
  }
  return template.replace('__SW_VERSION__', () => version).replace('__SW_FILES__', () => JSON.stringify(files));
}

export function offlinePlugin() {
  let outDir = 'dist';
  return {
    name: 'wayfarer-offline-sw',
    apply: 'build',
    configResolved(config) {
      outDir = join(config.root, config.build.outDir);
    },
    // closeBundle: the bundle and the public/ files are all in outDir by now.
    closeBundle() {
      const files = listFiles(outDir);
      const h = createHash('sha1');
      for (const f of files) {
        h.update(f);
        h.update(readFileSync(join(outDir, f)));
      }
      const version = h.digest('hex').slice(0, 10);
      const template = readFileSync(new URL('./sw.template.js', import.meta.url), 'utf8');
      writeFileSync(join(outDir, 'sw.js'), swSource(template, files, version));
      console.log(`offline: sw.js written, ${files.length} files, version ${version}`);
    },
  };
}
