// 旧版→新版の更新テスト: PHASE=before（旧版を開いて旧キャッシュを作る）→ push → PHASE=after
// NODE_PATH=/workspace/wqtest-tools/node_modules URL=https://yamahumi.github.io/listening/ PHASE=before node test/upgrade.js
const puppeteer = require('puppeteer-core');
(async () => {
  const B = process.env.URL || 'http://127.0.0.1:8766/', P = process.env.PHASE;
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', userDataDir: '/workspace/tl-upgrade-profile', args: ['--no-sandbox'] });
  const page = await browser.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const info = () => page.evaluate(async () => { const o = {}; for (const k of await caches.keys()) o[k] = (await (await caches.open(k)).keys()).length; return { caches: o, state: localStorage.getItem('tl.state.v1'), sw: navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL, info: (document.getElementById('offlineInfo') || {}).textContent }; });
  await page.goto(B, { waitUntil: 'networkidle0' });
  if (P === 'before') {
    await page.evaluate(() => localStorage.setItem('tl.state.v1', JSON.stringify({ settings: { rate: 0.9, hideChoices: true }, stats: { 3: { n: 9, c: 7, sets: 3 }, 4: { n: 6, c: 5, sets: 2 } }, review: ['p3-02#0', 'p3-30#2', 'p4-01#1'], done: { 'p3-02': { n: 1, best: 2 }, 'p3-30': { n: 2, best: 2 }, 'p4-01': { n: 1, best: 2 } }, log: [] })));
    for (let i = 0; i < 60; i++) { const x = await info(); if ((x.caches['tl-audio-v1'] || 0) >= 60) break; await wait(2000); }
    console.log('before:', JSON.stringify(await info()));
  } else {
    await wait(4000); await page.reload({ waitUntil: 'networkidle0' });
    const t0 = Date.now();
    for (;;) { const s = await page.evaluate(() => window.__TL && window.__TL.sync); if (s && !s.running && s.total && s.done >= s.total) break; if (Date.now() - t0 > 300000) break; await wait(3000); }
    const x = await info(); console.log('after (', Math.round((Date.now() - t0) / 1000), 's):', JSON.stringify(x));
    const sz = await page.evaluate(async () => { const c = await caches.open('tl-audio-v2'); const g = async (id) => (await (await c.match(new URL('./audio/' + id + '.mp3', location.href).href)).blob()).size; return { p3_01: await g('p3-01'), p4_01: await g('p4-01') }; });
    console.log('cached sizes:', sz, '| rv:', await page.$eval('#rvCount', (e) => e.textContent), '| speed:', await page.$eval('#speedsHome button.on', (b) => b.dataset.r), '| hide:', await page.$eval('#hideChoices', (e) => e.checked));
  }
  console.log('errors:', errs); await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
