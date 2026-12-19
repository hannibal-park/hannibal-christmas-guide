/* ============================================================
   HANNIBAL CHRISTMAS MARKET – Service Worker (Offline + Cache)
   Stratégie : Network-First pour rester à jour, repli cache hors-ligne.
   ============================================================ */
var CACHE = 'hcm-guide-v19';
var CORE = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/config.js',
  './js/i18n.js',
  './js/stands-data.js',
  './js/app.js',
  './assets/logo-hannibal-park.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/implantation-plan.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = req.url;
  var sameOrigin = url.indexOf(self.location.origin) === 0;
  var isSheet = url.indexOf('https://docs.google.com/spreadsheets/') === 0;
  if (!sameOrigin && !isSheet) return;

  e.respondWith(
    fetch(req).then(function (res) {
      if (res && (res.status === 200 || res.type === 'opaque')) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        return hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error());
      });
    })
  );
});
