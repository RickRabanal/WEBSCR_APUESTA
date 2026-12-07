// Guarda la app en el celular para que abra sin internet.
// Solo maneja archivos de este sitio y la librería de Firebase; los datos los maneja Firebase.
var CACHE = 'cajafacil-v4';
var FILES = ['./', 'index.html', 'core.js', 'data.js', 'app.js', 'manifest.webmanifest', 'icon.svg', '../ventas/config.js', '../ventas/licencia.js'];
var SDK = 'https://www.gstatic.com/firebasejs/';
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('cajafacil-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = e.request.url;
  if (e.request.method !== 'GET') return;
  var mine = url.indexOf(self.location.origin) === 0;
  if (url.indexOf(SDK) === 0) {
    // Librería con versión fija: primero la copia guardada
    e.respondWith(caches.match(e.request).then(function (hit) {
      return hit || fetch(e.request).then(function (r) { var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, cp); }); return r; });
    }));
  } else if (mine) {
    // Archivos de la app: primero internet (para recibir mejoras), si no hay, la copia guardada
    e.respondWith(fetch(e.request).then(function (r) {
      var cp = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, cp); }); return r;
    }).catch(function () { return caches.match(e.request, { ignoreSearch: true }); }));
  }
});
