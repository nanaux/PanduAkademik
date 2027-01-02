/* Pandu service worker: aplikasi tetap terbuka saat sinyal hilang.
   - Halaman (navigasi): coba jaringan dulu, bila gagal pakai salinan terakhir.
   - Berkas aplikasi (/assets/*, ikon, stiker): simpan sekali, pakai dari cache (nama berisi hash, aman).
   - Thumbnail poster: cache dulu, perbarui di belakang.
   - Data GET yang aman dibaca ulang (Info Kampus, info disimpan, dokumen, riwayat): jaringan dulu, cadangan cache.
   POST/PUT/DELETE dan chat tidak pernah di-cache. Cache data pribadi dihapus saat keluar (lihat api/client.js). */
const VERSION = 'pandu-v1';
const SHELL = `${VERSION}-shell`;
const STATIC = `${VERSION}-static`;
const POSTERS = `${VERSION}-posters`;
const API = 'pandu-api';
const API_OK = [
  /\/api\/events\/(latest|upcoming)/,
  /\/api\/events\/\d+$/,
  /\/api\/me\/(saved|subscriptions|notifications)/,
  /\/api\/documents(\?|$)/,
  /\/api\/conversations(\?|$|\/\d+$)/,
  /\/api\/faq/,
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(['/', '/manifest.webmanifest', '/favicon.png'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('pandu-v') && !k.startsWith(VERSION)).map(k => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

const put = (name, req, res) => {
  if (res && res.ok && res.type !== 'opaque') caches.open(name).then(c => c.put(req, res)).catch(() => {});
  return res;
};

async function networkFirst(name, req, fallbackUrl) {
  try {
    const res = await fetch(req);
    put(name, req, res.clone());
    return res;
  } catch (err) {
    const hit = await caches.match(req, { ignoreVary: true }) || (fallbackUrl && await caches.match(fallbackUrl));
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(name, req) {
  const hit = await caches.match(req);
  const fresh = fetch(req).then(res => { put(name, req, res.clone()); return res; }).catch(() => null);
  return hit || (await fresh) || Response.error();
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (req.mode === 'navigate') {
    e.respondWith(networkFirst(SHELL, req, '/'));
    return;
  }
  if (url.pathname.includes('/poster')) {
    if (url.searchParams.get('size') === 'thumb') e.respondWith(staleWhileRevalidate(POSTERS, req));
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    if (API_OK.some(rx => rx.test(url.pathname + url.search))) e.respondWith(networkFirst(API, req));
    return;
  }
  if (url.origin === self.location.origin
      && (/^\/assets\//.test(url.pathname) || /^\/(icons|splash|sound)\//.test(url.pathname) || /\.(webp|png|svg)$/.test(url.pathname))) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { put(STATIC, req, res.clone()); return res; })));
  }
});
