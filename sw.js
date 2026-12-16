/* Offline cache for RCD solver. Bump VERSION on every release. */
const VERSION = 'rcd-v1.0.0';
const FILES = [
  './', './index.html', './app.js', './solvers.js', './prompt.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png',
  './vendor/marked.min.js', './vendor/purify.min.js', './vendor/katex/katex.min.js', './vendor/katex/katex.min.css',
  "./vendor/katex/fonts/KaTeX_AMS-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2",  "./vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2",  "./vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Main-Bold.woff2",  "./vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2",  "./vendor/katex/fonts/KaTeX_Main-Italic.woff2",  "./vendor/katex/fonts/KaTeX_Main-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2",  "./vendor/katex/fonts/KaTeX_Math-Italic.woff2",  "./vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2",  "./vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2",  "./vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Script-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Size1-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Size2-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Size3-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Size4-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2",
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return; // API calls go straight to the network
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))
  );
});
