/* ══════════════════════════════════════════════════════════════════
   Service worker — hace que la app funcione SIN INTERNET.

   Por qué importa en el viaje: dentro de un mall el celular a veces se
   queda sin señal, o el roaming va lento. Con esto el itinerario abre
   igual, porque el navegador guarda una copia de los archivos.

   Estrategia: "primero la red, y si falla, la copia guardada".
   Así, con internet siempre ves lo último; sin internet, ves la copia.

   ⚠️ Si cambias algún archivo, sube el número de VERSION de abajo.
   Eso obliga al celular a bajar todo de nuevo en vez de usar lo viejo.
   ══════════════════════════════════════════════════════════════════ */

const VERSION = 'miami-2026-v2';

/* Archivos que se guardan al instalar, para que la primera vez sin
   internet ya funcione todo. */
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './itinerario_data.json',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

/* Al instalar: descargar y guardar los archivos base */
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(ARCHIVOS))
      // Entra en vigor de una, sin esperar a que se cierren las pestañas
      .then(() => self.skipWaiting())
  );
});

/* Al activar: borrar las copias de versiones anteriores */
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(
        nombres.filter((n) => n !== VERSION).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

/* Al pedir un archivo: intentar la red; si no hay, usar la copia */
self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;

  // Solo se cachean GET de este mismo sitio (los links a Google Maps no)
  if (peticion.method !== 'GET') return;
  if (new URL(peticion.url).origin !== self.location.origin) return;

  evento.respondWith(
    fetch(peticion)
      .then((respuesta) => {
        // Guarda una copia fresca para la próxima vez que no haya internet
        if (respuesta && respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(VERSION).then((cache) => cache.put(peticion, copia));
        }
        return respuesta;
      })
      .catch(() =>
        // Sin internet: devolver lo guardado
        caches.match(peticion).then((guardada) =>
          guardada || caches.match('./index.html')
        )
      )
  );
});
