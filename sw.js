// 每次更新教材或程式後，把版本號 +1（並同步修改 app.js 的 SW_CACHE），舊快取會自動清除
const CACHE_NAME = 'korean-ladder-v5';
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './fonts/kl-pen.woff2',
  './data/vT1.json', './data/vT2.json', './data/vT3.json',
  './data/vT4.json', './data/vT5.json', './data/vT6.json',
  './data/gT1.json', './data/gT2.json', './data/gT3.json',
  './data/gT4.json', './data/gT5.json', './data/gT6.json'
];
const NET_TIMEOUT = 3000;

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // cache: 'reload' 避免安裝時拿到瀏覽器 HTTP 快取裡的舊檔
      .then(cache => cache.addAll(CORE_ASSETS.map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function putCache(req, res) {
  if (res && res.ok) {
    const copy = res.clone();
    caches.open(CACHE_NAME).then(c => c.put(req, copy));
  }
  return res;
}

// 網頁本體與程式（index.html、app.js、styles.css、manifest）：網路優先
// 一推送就是新版；3 秒內連不上或離線時才改用快取
function networkFirst(req) {
  return new Promise(resolve => {
    let settled = false;
    const finish = res => { if (!settled && res) { settled = true; resolve(res); } };
    const fallback = () => caches.match(req, { ignoreSearch: true });
    const timer = setTimeout(() => fallback().then(finish), NET_TIMEOUT);
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' })
      .then(res => { clearTimeout(timer); finish(putCache(req, res)); })
      .catch(() => {
        clearTimeout(timer);
        fallback().then(c => {
          if (c) finish(c);
          else if (!settled) { settled = true; resolve(Response.error()); }
        });
      });
  });
}

// 教材 JSON 與圖示：先回快取（秒開），背景更新，下次開啟即為新版
function staleWhileRevalidate(req) {
  return caches.match(req, { ignoreSearch: true }).then(cached => {
    const net = fetch(req).then(res => putCache(req, res)).catch(() => cached);
    return cached || net;
  });
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    const isShell = req.mode === 'navigate' || /(\/|\.html|\.js|\.css|manifest\.json)$/.test(url.pathname);
    const isData = url.pathname.includes('/data/');
    event.respondWith(isShell && !isData ? networkFirst(req) : staleWhileRevalidate(req));
    return;
  }

  if (url.hostname.includes('fonts.googleapis.com') || url.hostname.includes('fonts.gstatic.com')) {
    event.respondWith(
      caches.match(req).then(cached => cached || fetch(req).then(res => putCache(req, res))
        .catch(() => new Response('', { status: 200 })))
    );
  }
});
