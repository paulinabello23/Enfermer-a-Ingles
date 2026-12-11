/* Enfermería + English — service worker para uso sin internet */
var CACHE_NAME = "enf-eng-v1";
var ARCHIVOS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(ARCHIVOS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (nombres) {
      return Promise.all(
        nombres.map(function (nombre) {
          if (nombre !== CACHE_NAME) {
            return caches.delete(nombre);
          }
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (respuesta) {
      if (respuesta) return respuesta;
      return fetch(event.request).then(function (respuestaRed) {
        if (respuestaRed && respuestaRed.status === 200) {
          var copia = respuestaRed.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(event.request, copia);
          });
        }
        return respuestaRed;
      }).catch(function () {
        return caches.match("./index.html");
      });
    })
  );
});
