/* オフライン用サービスワーカー。アプリのファイルを更新したら VERSION を、音声を作り直したら AUDIO を上げる */
const VERSION = 'tl-v2';
const AUDIO = 'tl-audio-v1';
const ASSETS = [
  './', './index.html', './style.css', './app.js', './core.js', './sets.json', './manifest.json',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];
const AUDIO_FILES = [
  './audio/p3-01.mp3',
  './audio/p3-02.mp3',
  './audio/p3-03.mp3',
  './audio/p3-04.mp3',
  './audio/p3-05.mp3',
  './audio/p3-06.mp3',
  './audio/p3-07.mp3',
  './audio/p3-08.mp3',
  './audio/p3-09.mp3',
  './audio/p3-10.mp3',
  './audio/p3-11.mp3',
  './audio/p3-12.mp3',
  './audio/p3-13.mp3',
  './audio/p3-14.mp3',
  './audio/p3-15.mp3',
  './audio/p3-16.mp3',
  './audio/p3-17.mp3',
  './audio/p3-18.mp3',
  './audio/p3-19.mp3',
  './audio/p3-20.mp3',
  './audio/p3-21.mp3',
  './audio/p3-22.mp3',
  './audio/p3-23.mp3',
  './audio/p3-24.mp3',
  './audio/p3-25.mp3',
  './audio/p3-26.mp3',
  './audio/p3-27.mp3',
  './audio/p3-28.mp3',
  './audio/p3-29.mp3',
  './audio/p3-30.mp3',
  './audio/p4-01.mp3',
  './audio/p4-02.mp3',
  './audio/p4-03.mp3',
  './audio/p4-04.mp3',
  './audio/p4-05.mp3',
  './audio/p4-06.mp3',
  './audio/p4-07.mp3',
  './audio/p4-08.mp3',
  './audio/p4-09.mp3',
  './audio/p4-10.mp3',
  './audio/p4-11.mp3',
  './audio/p4-12.mp3',
  './audio/p4-13.mp3',
  './audio/p4-14.mp3',
  './audio/p4-15.mp3',
  './audio/p4-16.mp3',
  './audio/p4-17.mp3',
  './audio/p4-18.mp3',
  './audio/p4-19.mp3',
  './audio/p4-20.mp3',
  './audio/p4-21.mp3',
  './audio/p4-22.mp3',
  './audio/p4-23.mp3',
  './audio/p4-24.mp3',
  './audio/p4-25.mp3',
  './audio/p4-26.mp3',
  './audio/p4-27.mp3',
  './audio/p4-28.mp3',
  './audio/p4-29.mp3',
  './audio/p4-30.mp3',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
  // 音声は1本ずつ保存（失敗しても次回の再生時に保存される）
  caches.open(AUDIO).then(async (c) => {
    for (const u of AUDIO_FILES) { try { if (!(await c.match(u))) await c.add(u); } catch (err) { /* 次回 */ } }
  });
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== AUDIO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
  caches.open(AUDIO).then(async (c) => {
    for (const u of AUDIO_FILES) { try { if (!(await c.match(u))) await c.add(u); } catch (err) { /* 次回 */ } }
  });
});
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
      if (!hit) { const net = await fetch(req.url); if (net.ok) { await c.put(req.url, net.clone()); hit = net; } else return net; }
      return rangeResponse(req, hit.clone());
    }).catch(() => fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match('./index.html'))));
});
