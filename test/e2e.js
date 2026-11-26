// NODE_PATH=/workspace/wqtest-tools/node_modules node test/e2e.js
const puppeteer = require('puppeteer-core');
(async () => {
  const B = process.env.URL || 'http://127.0.0.1:8766/';
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(B, { waitUntil: 'networkidle0' });
  await page.waitForSelector('#setList li');
  console.log('sets in list (P3 tab):', await page.$$eval('#setList li', (l) => l.length));
  await page.screenshot({ path: '/tmp/tl1_home.png', fullPage: true });
  // 速度 1.25 を選んで再読み込み
  await page.click('#speedsHome button[data-r="1.25"]');
  await page.reload({ waitUntil: 'networkidle0' }); await page.waitForSelector('#setList li');
  const on = await page.$eval('#speedsHome button.on', (b) => b.dataset.r); console.log('speed after reload:', on);
  if (on !== '1.25') throw new Error('speed not persisted');
  // Part 4 開始
  await page.click('.mode[data-mode="p4"]'); await page.waitForSelector('#quiz:not([hidden]) .choice');
  const id = await page.evaluate(() => window.__TL.ses.queue[0].id);
  await page.click('#playBtn'); await new Promise((r) => setTimeout(r, 4000));
  const a = await page.evaluate(() => ({ t: window.__TL.audio.currentTime, rate: window.__TL.audio.playbackRate, paused: window.__TL.audio.paused, src: window.__TL.audio.src.slice(0, 20) }));
  console.log('playing', id, a); if (!(a.t > 0.5 && a.rate === 1.25 && !a.paused)) throw new Error('audio not playing at 1.25');
  await page.click('#speedsQuiz button[data-r="0.9"]');
  console.log('rate after in-quiz change:', await page.evaluate(() => window.__TL.audio.playbackRate));
  await page.click('#playBtn');
  await page.screenshot({ path: '/tmp/tl2_quiz.png', fullPage: true });
  const correct = await page.evaluate(() => fetch('./sets.json').then((r) => r.json()).then((d) => d.sets.find((s) => s.id === window.__TL.ses.queue[0].id).qs.map((q) => q.a)));
  // Q1正解, Q2不正解, Q3正解
  const picks = [correct[0], (correct[1] + 1) % 4, correct[2]];
  for (let i = 0; i < 3; i++) await page.click(`.choice[data-q="${i}"][data-k="${picks[i]}"]`);
  await page.click('#submitBtn'); await page.waitForSelector('#resultArea:not([hidden])');
  console.log('score:', await page.$eval('#scoreText', (e) => e.textContent), '| marks:', await page.$$eval('.mark', (m) => m.map((x) => x.textContent.slice(0, 4))));
  await page.click('#script .turn'); console.log('ja shown on tap:', await page.$eval('#script .turn .ja', (e) => !e.hidden));
  await page.screenshot({ path: '/tmp/tl3_result.png', fullPage: true });
  await page.click('#toHomeBtn'); await page.waitForSelector('#home:not([hidden])');
  console.log('review count:', await page.$eval('#rvCount', (e) => e.textContent), '| stats:', await page.$$eval('#statsBody tr', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' '))));
  // 選択肢を隠す設定 → 復習モード
  await page.click('#hideChoices');
  await page.click('.mode[data-mode="review"]'); await page.waitForSelector('#quiz:not([hidden])');
  const rv = await page.evaluate(() => window.__TL.ses.queue); console.log('review queue:', JSON.stringify(rv));
  console.log('choices hidden before audio:', (await page.$$('.choice')).length === 0);
  await page.evaluate(() => window.__TL.audio.dispatchEvent(new Event('ended')));
  await page.waitForSelector('.choice');
  await page.click(`.choice[data-q="1"][data-k="${correct[1]}"]`); await page.click('#submitBtn');
  await page.waitForSelector('#resultArea:not([hidden])');
  console.log('review result:', await page.$eval('#scoreSub', (e) => e.textContent));
  await page.click('#nextBtn'); await page.waitForSelector('#home:not([hidden])');
  console.log('review count after:', await page.$eval('#rvCount', (e) => e.textContent));
  // 図表付きセット
  await page.click('.tab[data-p="4"]'); await page.click('[data-set="p4-30"]'); await page.waitForSelector('#graphic:not([hidden]) table');
  await page.screenshot({ path: '/tmp/tl4_graphic.png', fullPage: true });
  await page.click('#homeBtn');
  // SW による音声キャッシュ
  await new Promise((r) => setTimeout(r, 8000));
  console.log('cached audio:', await page.evaluate(async () => (await (await caches.open('tl-audio-v1')).keys()).length), '|', await page.$eval('#offlineInfo', (e) => e.textContent));
  // オフライン（機内モード相当）で再読み込みして再生
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'domcontentloaded' }).catch((e) => console.log('reload', e.message)); await new Promise((r) => setTimeout(r, 3000)); if (await page.$eval('#home', (e) => e.hidden)) await page.click('#homeBtn'); await page.waitForSelector('#setList li');
  await page.click('.tab[data-p="3"]'); await page.click('[data-set="p3-29"]'); await page.waitForSelector('#quiz:not([hidden])');
  await new Promise((r) => setTimeout(r, 800)); await page.click('#playBtn'); await new Promise((r) => setTimeout(r, 2500));
  const off = await page.evaluate(() => ({ t: window.__TL.audio.currentTime, paused: window.__TL.audio.paused }));
  console.log('offline playback:', off); if (!(off.t > 0.5)) throw new Error('offline playback failed');
  await page.setOfflineMode(false);
  console.log('errors:', errs);
  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
