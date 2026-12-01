// 統合版の確認: モード切替・前回モード記憶・両モードのオフライン動作・音声キャッシュ再利用・保存データ維持
// NODE_PATH=/workspace/wqtest-tools/node_modules [URL=...] [PROFILE=/workspace/tl-upgrade-profile] node test/merge.js
const puppeteer = require('puppeteer-core');
(async () => {
  const B = process.env.URL || 'http://127.0.0.1:8766/';
  const opt = { executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] };
  if (process.env.PROFILE) opt.userDataDir = process.env.PROFILE;
  const browser = await puppeteer.launch(opt); const page = await browser.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const caches_ = () => page.evaluate(async () => { const o = {}; for (const k of await caches.keys()) o[k] = (await (await caches.open(k)).keys()).length; return o; });
  const ver = () => page.evaluate(() => new Promise((res) => { const c = navigator.serviceWorker.controller; if (!c) return res(null); const ch = new MessageChannel(); ch.port1.onmessage = (e) => res(e.data); c.postMessage('version', [ch.port2]); setTimeout(() => res('?'), 1500); }));
  await page.goto(B + '?mode=listening', { waitUntil: 'networkidle0' });
  console.log('first open: sw', await ver(), '| caches', JSON.stringify(await caches_()), '| state', await page.evaluate(() => localStorage.getItem('tl.state.v1')));
  if (process.env.PROFILE) { await wait(3000); await page.reload({ waitUntil: 'networkidle0' }); }   // 2回目の起動（新しい SW の画面）
  if (await page.$eval('#home', (e) => e.hidden)) await page.click('#homeBtn');   // 前回の出題途中から再開した場合
  await page.waitForSelector('#setList li'); await wait(2500);
  const sw = await ver(); const s0 = await page.evaluate(() => window.__TL.sync);
  console.log('listening: sw', sw, '| sync', JSON.stringify(s0), '| caches', JSON.stringify(await caches_()));
  console.log('listening state kept:', await page.evaluate(() => localStorage.getItem('tl.state.v1')), '| rv', await page.$eval('#rvCount', (e) => e.textContent));
  await page.screenshot({ path: '/tmp/m1_listen.png' });
  // 単語モードへ
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('.modesw a[data-mode="word"]')]);
  console.log('after switch:', page.url(), '| mode', await page.evaluate(() => localStorage.getItem('app.mode')), '| WQ loaded', await page.evaluate(() => typeof WQ !== 'undefined' && typeof XLSX !== 'undefined'));
  await page.screenshot({ path: '/tmp/m2_word.png' });
  await page.goto(B, { waitUntil: 'networkidle0' }); console.log('reopen start_url ->', page.url());
  if (!/word\.html(\?lang=en)?$/.test(page.url())) throw new Error('last mode not remembered');
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('.modesw a[data-mode="listening"]')]);
  await page.goto(B, { waitUntil: 'networkidle0' }); console.log('reopen after back to listening ->', page.url(), await page.evaluate(() => localStorage.getItem('app.mode')));
  if (/word\.html/.test(page.url())) throw new Error('listening mode not remembered');
  // オフライン
  for (let i = 0; i < 120; i++) { const s = await page.evaluate(() => window.__TL.sync); if (!s.running && s.total && s.done >= s.total) break; await wait(2000); }
  await page.setOfflineMode(true);
  await page.goto(B + 'word.html', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('#home');
  console.log('offline word:', await page.evaluate(() => typeof WQ !== 'undefined' && typeof XLSX !== 'undefined' && typeof JSZip !== 'undefined'), '| book', await page.evaluate(() => !!localStorage.getItem('wq.book.v1')));
  await page.goto(B + '?mode=listening', { waitUntil: 'domcontentloaded' }); await page.waitForSelector('#home'); await wait(1500);
  if (await page.$eval('#home', (e) => e.hidden)) await page.click('#homeBtn');
  await page.waitForSelector('#setList li');
  await page.click('.tab[data-p="3"]'); await page.click('[data-range="2"]'); await page.click('[data-set="p3-60"]'); await page.waitForSelector('#quiz:not([hidden])');
  await wait(800); await page.click('#playBtn'); await wait(2500);
  const off = await page.evaluate(() => ({ t: window.__TL.audio.currentTime, paused: window.__TL.audio.paused })); console.log('offline listening playback:', off);
  if (!(off.t > 0.5)) throw new Error('offline playback failed');
  await page.click('#playBtn'); await page.setOfflineMode(false);
  console.log('final caches', JSON.stringify(await caches_()), '| errors:', errs);
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
