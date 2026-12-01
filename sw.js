/* =========================================================
 *  sw.js —— 离线缓存 + 自动更新
 *
 *  策略（2025 版）：
 *   - 所有同源 GET：**网络优先**，且强制绕过 HTTP 缓存（cache: 'no-store'）
 *     → 你一更新，同学下次打开立刻是新版
 *   - 网络失败（没网）才回退到本地缓存 → 照样能用
 *   - 新版本装好后通知页面，页面提示「有新版本」并自动刷新
 *
 *  【重要】每次发布新版，把下面的 VERSION 数字 +1（或改成当天日期）。
 *  这样能强制淘汰所有人手机里的旧缓存。
 * ======================================================= */
var VERSION = '20260606-1';
var CACHE = 'jsjnet-' + VERSION;

var PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/config.js',
  './js/store.js',
  './js/srs.js',
  './js/cloud.js',
  './js/app.js',
  './data/bank.json',
  './data/mindmap.json',
  './data/cards.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

/* ---------------- 安装：预缓存 + 立刻接管 ---------------- */
self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) {
        // 逐个添加，单个失败不影响整体安装
        return Promise.all(PRECACHE.map(function (u) {
          return c.add(new Request(u, { cache: 'reload' })).catch(function () { });
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

/* ---------------- 激活：清掉所有旧版本缓存 ---------------- */
self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (k) {
          if (k !== CACHE) return caches.delete(k);
        }));
      })
      .then(function () { return self.clients.claim(); })
      .then(function () {
        // 通知已打开的页面：新版本已就绪
        return self.clients.matchAll({ type: 'window' }).then(function (list) {
          list.forEach(function (c) { c.postMessage({ type: 'UPDATED', version: VERSION }); });
        });
      })
  );
});

/* ---------------- 手动要求接管（页面点「立即更新」时） ---------------- */
self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (e.data && e.data.type === 'VERSION' && e.source) {
    e.source.postMessage({ type: 'VERSION', version: VERSION });
  }
});

/* ---------------- 请求拦截 ---------------- */
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var u = new URL(req.url);
  // 不拦截跨域（Supabase 等）
  if (u.origin !== self.location.origin) return;

  e.respondWith(
    fetch(req, { cache: 'no-store' })       // ← 关键：绕过 HTTP 缓存，永远拿最新的
      .then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () { });
        }
        return res;
      })
      .catch(function () {
        // 没网 → 用缓存
        return caches.match(req).then(function (hit) {
          if (hit) return hit;
          if (req.mode === 'navigate') return caches.match('./index.html');
          return new Response('', { status: 504, statusText: 'offline' });
        });
      })
  );
});
