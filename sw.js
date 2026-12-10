// Versioned service worker: network first (a new deploy always wins), cache as offline fallback.
// Only deletes its OWN old caches (trk-*), never another game's on the same github.io origin.
const VERSION = 'trk-1.0.4';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'src/main.js', 'src/scene.js', 'src/ui.js', 'src/robot.js', 'src/logic.js',
  'src/emotion.js', 'src/drive.js', 'src/audio.js', 'src/storage.js', 'src/strings.js', 'src/voice.js', 'assets/voice/manifest.json',
  'vendor/phaser.min.js', 'vendor/touch-controls/touch-controls.js', 'vendor/touch-controls/touch-controls.css',
  'fonts/ChakraPetch-700.woff2', 'fonts/Rubik-var.woff2', 'fonts/JetBrainsMono-500.woff2', 'assets/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('trk-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
