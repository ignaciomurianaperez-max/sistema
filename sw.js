/* Service worker de Sistema. Sube el número de VERSION cuando publiques cambios para forzar la actualización. */
const VERSION = "sistema-v24";
const ARCHIVOS = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== "sistema-config").map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* Con internet carga lo último; sin internet usa lo guardado. Tus datos viven en localStorage y no se tocan. */
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => { const copia = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match("./index.html")))
  );
});

/* Recordatorio diario en segundo plano (Android con la app instalada: «periodic background sync»).
   La app guarda en la caché «sistema-config» la hora elegida, el día, las misiones pendientes y cuántas tocan cada día de la semana. */
const CFG = new URL("recordatorio.json", self.registration.scope).href, YA = new URL("avisado.json", self.registration.scope).href;
const dosDig = n => String(n).padStart(2, "0");
async function recordar() {
  try {
    const c = await caches.open("sistema-config"), r = await c.match(CFG);
    if (!r) return;
    const cfg = await r.json();
    if (!cfg.on) return;
    const d = new Date(), hoy = d.getFullYear() + "-" + dosDig(d.getMonth() + 1) + "-" + dosDig(d.getDate());
    const [h, m] = String(cfg.hora || "20:00").split(":").map(Number);
    if (d.getHours() * 60 + d.getMinutes() < h * 60 + m) return;
    const ya = await c.match(YA);
    if (ya && (await ya.text()) === hoy) return;
    const n = cfg.f === hoy ? cfg.pend : (cfg.porDia || [])[d.getDay()] || 0;        // si hoy no has abierto la app, se cuentan las misiones que tocan hoy
    if (!(n > 0)) return;
    await self.registration.showNotification("[Sistema] Misiones pendientes", {
      body: (n === 1 ? "Te queda 1 misión" : "Te quedan " + n + " misiones") + " de hoy. El Sistema espera.",
      icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: "sistema-recordatorio"
    });
    await c.put(YA, new Response(hoy));
  } catch (e) {}
}
self.addEventListener("periodicsync", e => { if (e.tag === "recordatorio") e.waitUntil(recordar()); });
self.addEventListener("message", e => { if (e.data === "recordar") e.waitUntil(recordar()); });      // para probarlo
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => l.length ? l[0].focus() : clients.openWindow(self.registration.scope)));
});
