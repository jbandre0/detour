/* Wayfarer service worker: saves the whole app so it opens with no connection.
 * Not served as is: scripts/swPlugin.mjs writes it to dist/sw.js at build time, filling in the two SW_ markers
 * below (a hash of every built file, and the list of files to save). A new deploy = a new version = a fresh cache;
 * old caches are deleted on activate.
 *
 * Rules:
 *  - Only same-origin GET requests inside the app's folder are handled. Supabase and everything else are never touched.
 *  - Pages (navigations): network first (up to 4 s), then the saved page. A deploy reaches you as soon as you are online.
 *  - Everything else (hashed code, data, images, flags): from the saved copy, else the network (and saved on the way).
 */
const VERSION = '__SW_VERSION__';
const CACHE = 'wayfarer-' + VERSION;
const FILES = __SW_FILES__;
const SCOPE = self.registration.scope; // e.g. https://host/wayfarer/
const abs = (p) => new URL(p, SCOPE).href;
const INDEX = abs('index.html');

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const flags = FILES.filter((f) => f.startsWith('flags/'));
      const must = FILES.filter((f) => !f.startsWith('flags/'));
      // Everything the app needs to start: all or nothing (a failed install is retried on the next visit).
      await cache.addAll(must.map((f) => new Request(abs(f), { cache: 'reload' })));
      // Flags are nice to have: do not fail the install over one of them.
      await Promise.allSettled(flags.map((f) => cache.add(new Request(abs(f), { cache: 'reload' }))));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith('wayfarer-') && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin || !u.href.startsWith(SCOPE)) return;
  if (req.mode === 'navigate') event.respondWith(page(req));
  else event.respondWith(file(req));
});

async function page(req) {
  const cache = await caches.open(CACHE);
  const net = fetch(req).then((r) => {
    if (r.ok) cache.put(INDEX, r.clone());
    return r;
  });
  net.catch(() => {}); // if we stop waiting, a late failure is not an error
  try {
    return await Promise.race([net, new Promise((_, no) => setTimeout(no, 4000, new Error('slow')))]);
  } catch {
    return (await cache.match(INDEX)) || net;
  }
}

async function file(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) cache.put(req, r.clone());
  return r;
}
