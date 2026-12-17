/* Offline cache for RCD solver.
   Updates arrive automatically: app files are fetched fresh from the network whenever online
   (falling back to the cache offline), so pushing to GitHub is enough. Bumping VERSION is optional
   and only forces a full re-download of the cache. */
const VERSION = 'rcd-v1.3.0';
const FILES = [
  './', './index.html', './app.js', './solvers.js', './parse.js', './prompt.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png',
  './vendor/marked.min.js', './vendor/purify.min.js', './vendor/katex/katex.min.js', './vendor/katex/katex.min.css',
  "./vendor/katex/fonts/KaTeX_AMS-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Caligraphic-Bold.woff2",  "./vendor/katex/fonts/KaTeX_Caligraphic-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Fraktur-Bold.woff2",  "./vendor/katex/fonts/KaTeX_Fraktur-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Main-Bold.woff2",  "./vendor/katex/fonts/KaTeX_Main-BoldItalic.woff2",  "./vendor/katex/fonts/KaTeX_Main-Italic.woff2",  "./vendor/katex/fonts/KaTeX_Main-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Math-BoldItalic.woff2",  "./vendor/katex/fonts/KaTeX_Math-Italic.woff2",  "./vendor/katex/fonts/KaTeX_SansSerif-Bold.woff2",  "./vendor/katex/fonts/KaTeX_SansSerif-Italic.woff2",  "./vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Script-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Size1-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Size2-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Size3-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Size4-Regular.woff2",  "./vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2",
];
// photo reader (about 11 MB): cached in the background so a failed download never blocks the app
const OCR = ['./vendor/tesseract/tesseract.min.js', './vendor/tesseract/worker.min.js', './vendor/tesseract/core/tesseract-core-simd-lstm.wasm.js', './vendor/tesseract/core/tesseract-core-lstm.wasm.js', './vendor/tesseract/lang/eng.traineddata.gz'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))
    .then(() => Promise.all(OCR.map(f => c.add(new Request(f, { cache: 'reload' })).catch(() => {}))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const isFont = url => /\/fonts\/|\/vendor\/tesseract\//.test(url.pathname);
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return; // API calls go straight to the network
  if (isFont(url)) { // fonts never change: cache first
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok) { const c = res.clone(); caches.open(VERSION).then(k => k.put(req, c)); } return res; })));
    return;
  }
  // everything else: network first (fresh copy when online), cache when offline or the network is slow
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    let servedFromCache = false;
    const net = fetch(req, { cache: 'no-cache' }).then(async res => {
      if (res.ok) {
        const fresh = res.clone();                       // clone before the page reads the body
        const old = await cache.match(req, { ignoreSearch: true });
        if (servedFromCache && old && req.mode !== 'navigate') {
          const [x, y] = await Promise.all([old.text(), fresh.clone().text()]);
          if (x !== y) notify();                         // page got an old copy; a newer one is now saved
        }
        await cache.put(req, fresh);
      }
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    const timeout = new Promise(r => setTimeout(r, 3500));
    const first = await Promise.race([net.catch(() => null), timeout]);
    if (first) return first;
    const hit = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await cache.match('./index.html') : null);
    if (hit) { servedFromCache = true; return hit; }
    return net.catch(() => Response.error());
  })());
});
let notified = false;
function notify() {
  if (notified) return; notified = true;
  self.clients.matchAll({ type: 'window' }).then(cs => cs.forEach(c => c.postMessage({ type: 'updated' })));
}
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });
