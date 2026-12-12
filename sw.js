var CACHE_NAME = 'enf-eng-v4-fase2-1';
var PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './data-enfermeria-1.js',
  './data-enfermeria-2.js',
  './data-ingles.js',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png'
];

/* Resultado de la última instalación: qué archivos de la precarga se
   guardaron y cuáles faltaron. La app lo consulta con un mensaje
   { type: 'estado-cache' }. Si la precarga quedó incompleta, la
   instalación NO se considera un éxito silencioso: el estado queda
   registrado aquí y la app muestra un aviso visible (I4). */
var estadoCache = { completo: false, faltantes: PRECACHE.slice(), comprobado: false };

function guardarPrecache(cache) {
  var faltantes = [];
  var trabajos = PRECACHE.map(function (url) {
    return cache.add(url).then(function () {
      return null;
    }).catch(function () {
      faltantes.push(url);
      return null;
    });
  });
  return Promise.all(trabajos).then(function () {
    estadoCache = { completo: faltantes.length === 0, faltantes: faltantes, comprobado: true };
    return estadoCache;
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return guardarPrecache(cache);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) {
          return caches.delete(key);
        }
        return null;
      }));
    })
  );
  self.clients.claim();
});

/* La app pregunta por el estado de la precarga. Se responde por el
   puerto del MessageChannel cuando existe, o al cliente que envió el
   mensaje. */
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'estado-cache') {
    var respuesta = { type: 'estado-cache', completo: estadoCache.completo, faltantes: estadoCache.faltantes.slice(), comprobado: estadoCache.comprobado };
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage(respuesta);
    } else if (event.source) {
      event.source.postMessage(respuesta);
    }
  }
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') {
    return;
  }
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(function (cached) {
      if (cached) {
        return cached;
      }
      return fetch(event.request).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) {
            cache.put(event.request, copy);
          }).catch(function () {});
        }
        return response;
      }).catch(function () {
        /* Solo las navegaciones vuelven a la página principal.
           Un JS, CSS o dato que falta nunca se sirve como HTML (m6). */
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return new Response('Sin conexión', { status: 503, statusText: 'Sin conexión', headers: { 'Content-Type': 'text/plain' } });
      });
    })
  );
});
