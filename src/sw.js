// Service worker. Disalin ke hasil build oleh plugin di vite.config.ts, yang mengisi versi
// dan daftar berkasnya. Berkas ini tidak di-bundle dan tidak dipakai saat `npm run dev`.
const CACHE = 'latihan-otak-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  // Semua berkas, termasuk wajah, supaya Kenalan pun jalan tanpa internet.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  // Tanpa skipWaiting di sini: versi baru menunggu sampai pengguna memilih memuat ulang dari beranda,
  // atau sampai app ditutup, supaya tidak berganti di tengah sesi latihan.
});

self.addEventListener('message', (event) => {
  if (event.data === 'pasang-versi-baru') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('latihan-otak-') && k !== CACHE).map((k) => caches.delete(k))),
      ),
  );
});

// Dibuka sekali per umur service worker, bukan per permintaan.
let cache;
self.addEventListener('fetch', (event) => {
  cache ??= caches.open(CACHE);
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  // Semua halaman memakai index.html yang sama. Pencocokan tanpa ignoreSearch: jauh lebih cepat,
  // dan berkas build tidak pernah memakai query.
  const key = request.mode === 'navigate' ? new URL('./', self.location).href : request;
  event.respondWith(cache.then((c) => c.match(key)).then((hit) => hit ?? fetch(request)));
});
