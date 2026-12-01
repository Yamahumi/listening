/* オフライン用サービスワーカー。アプリのファイルを更新したら VERSION を、音声を作り直したら AUDIO を上げる */
const VERSION = 'tl-v5';
const AUDIO = 'tl-audio-v2';
const ASSETS = [
  './', './index.html', './style.css', './app.js', './core.js', './sets.json', './manifest.json',
  './word.html', './word/style.css', './word/app.js', './word/core.js', './vendor/xlsx.full.min.js', './vendor/jszip.min.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];
// 音声（約200本）はページ側が少しずつ保存する（app.js の syncAudio）。ここではアプリ本体だけを先に保存
// Part 4 の 01〜30 は旧キャッシュから中身が変わっていないので引き継ぐ（Part 3 は話者間の間を詰めて作り直した）
const OLD_AUDIO = ['tl-audio-v1'];
const KEEP = /\/audio\/p4-(0[1-9]|[12][0-9]|30)\.mp3$/;
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
async function migrate() {
  const to = await caches.open(AUDIO);
  for (const name of OLD_AUDIO) {
    if (!(await caches.has(name))) continue;
    const from = await caches.open(name);
    for (const req of await from.keys()) {
      try { if (KEEP.test(new URL(req.url).pathname) && !(await to.match(req))) { const r = await from.match(req); if (r) await to.put(req, r); } } catch (err) { /* skip */ }
    }
  }
}
self.addEventListener('activate', (e) => {
  e.waitUntil(migrate().catch(() => {})
    .then(() => caches.keys()).then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== AUDIO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'version' && e.ports[0]) e.ports[0].postMessage(VERSION); });
// Safari の <audio> は Range 付きで要求するため、キャッシュから 206 を返す
async function rangeResponse(req, res) {
  const range = req.headers.get('range');
  if (!range) return res;
  const buf = await res.arrayBuffer(); const m = /bytes=(\d*)-(\d*)/.exec(range);
  let s = m && m[1] ? +m[1] : 0, en = m && m[2] ? +m[2] : buf.byteLength - 1;
  en = Math.min(en, buf.byteLength - 1);
  return new Response(buf.slice(s, en + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Content-Range': `bytes ${s}-${en}/${buf.byteLength}`, 'Content-Length': String(en - s + 1), 'Accept-Ranges': 'bytes' } });
}
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('.mp3')) {
    e.respondWith(caches.open(AUDIO).then(async (c) => {
      let hit = await c.match(url.pathname.replace(/^.*\/audio\//, './audio/')) || await c.match(req.url, { ignoreSearch: true });
      if (!hit) { const net = await fetch(req.url, { cache: 'no-cache' }); if (net.ok) { await c.put(req.url, net.clone()); hit = net; } else return net; }
      return rangeResponse(req, hit.clone());
    }).catch(() => fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match('./index.html'))));
});
