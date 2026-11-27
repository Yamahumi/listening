// 聞き取り4択の E2E: 読み上げ呼び出し・4択・状態更新（/1.5, ×2, Count+1）・綴り表示・再読込・書き出し・読み上げ非対応時
const puppeteer = require('puppeteer-core'); const fs = require('fs');
(async () => {
  const B = process.env.URL || 'http://127.0.0.1:8766/';
  const dl = '/tmp/wqdl2'; fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl);
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message)); page.on('dialog', (d) => d.accept());
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cdp = await page.target().createCDPSession(); await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  // 読み上げを記録（実音声は出さない）
  await page.evaluateOnNewDocument(() => { window.__spoken = []; if (window.speechSynthesis) speechSynthesis.speak = (u) => window.__spoken.push({ text: u.text, lang: u.lang }); });
  await page.goto(B + 'word.html', { waitUntil: 'networkidle0' });
  await (await page.$('#fileInput')).uploadFile('/workspace/wordquiz/E_to_J.xlsx'); await page.waitForSelector('#bookInfo:not([hidden])');
  await page.click('#submodes button[data-kind="listen"]');
  console.log('submode saved:', await page.evaluate(() => localStorage.getItem('wq.kind.v1')));
  await page.$eval('#nInput', (e) => (e.value = '5')); await page.click('#startBtn');
  const cur = () => page.evaluate(() => { const b = JSON.parse(localStorage.getItem('wq.book.v1')); const s = JSON.parse(localStorage.getItem('wq.session.v1')); return { w: b.words[s.cur], s }; });
  const plan = ['correct', 'wrong', 'dunno', 'correct', 'wrong']; const seenChoices = {};
  for (let k = 0; k < plan.length; k++) {
    await page.waitForSelector('#choiceList button:not([disabled])');
    const { w, s } = await cur();
    const shown = await page.$$eval('#choiceList button', (b) => b.map((x) => x.textContent));
    const hiddenWord = await page.$eval('#qWord', (e) => e.textContent);
    const spoken = await page.evaluate(() => window.__spoken[window.__spoken.length - 1]);
    if (spoken.text !== w.word || spoken.lang !== 'en-US') throw new Error('not spoken');
    if (hiddenWord !== '🔊') throw new Error('spelling shown before answer');
    if (shown.length !== 4 || shown[s.choices.answer] !== w.meaning || new Set(shown).size !== 4) throw new Error('bad choices');
    if (k === 1) { await page.reload({ waitUntil: 'networkidle0' }); await page.waitForSelector('#choiceList button');
      const again = await page.$$eval('#choiceList button', (b) => b.map((x) => x.textContent)); console.log('  reload keeps same choices:', JSON.stringify(again) === JSON.stringify(shown)); }
    if (k === 0) { await page.click('#speakBtn'); console.log('  replay spoke:', (await page.evaluate(() => window.__spoken.length))); }
    const before = w.status, cnt = w.count || 0;
    if (plan[k] === 'dunno') await page.click('#lsDunnoBtn');
    else await page.click(`#choiceList button[data-k="${plan[k] === 'correct' ? s.choices.answer : (s.choices.answer + 1) % 4}"]`);
    await page.waitForSelector('#feedback:not([hidden])');
    const after = (await cur()).w;
    const exp = plan[k] === 'correct' ? before / 1.5 : before * 2;
    const fb = await page.evaluate(() => [document.querySelector('#qWord').textContent, document.querySelector('#fbMark').textContent, document.querySelector('#fbAnswer').textContent, document.querySelector('#overrideBtn').hidden, document.querySelectorAll('#choiceList .right').length]);
    console.log(k + 1, plan[k], '| spelling shown:', fb[0], '|', fb[1], '|', fb[2], '| override hidden', fb[3], '| right marked', fb[4], '| status', +before.toFixed(3), '→', +after.status.toFixed(3), 'count', cnt, '→', after.count);
    if (Math.abs(after.status - exp) > 1e-9 || after.count !== cnt + 1 || fb[0] !== w.word) throw new Error('status/count/spelling mismatch');
    seenChoices[w.word] = (seenChoices[w.word] || []).concat([shown.slice().sort().join('|')]);
    await page.click('#nextBtn');
  }
  await page.waitForSelector('#result:not([hidden])');
  console.log('result', await page.$eval('#rScore', (e) => e.textContent), '| history kind:', await page.evaluate(() => JSON.parse(localStorage.getItem('wq.history.v1'))[0].kind));
  await page.screenshot({ path: '/tmp/wl_result.png', fullPage: true });
  await page.click('#rExportBtn');
  for (let i = 0; i < 50 && !fs.readdirSync(dl).some((f) => f.endsWith('.xlsx')); i++) await new Promise((r) => setTimeout(r, 200));
  fs.writeFileSync('/tmp/e2e_words2.json', JSON.stringify(await page.evaluate(() => JSON.parse(localStorage.getItem('wq.book.v1')).words)));
  console.log('downloaded', fs.readdirSync(dl));
  // 同じ単語の誤答が毎回変わること（ページ内で同じ単語を2回作る）
  console.log('redraw differs:', await page.evaluate(() => { const b = JSON.parse(localStorage.getItem('wq.book.v1')); const s = new Set(); for (let i = 0; i < 10; i++) s.add(WQ.makeChoices(b.words, 3).choices.slice().sort().join('|')); return s.size; }), 'distinct sets of 10');
  // 読み上げ非対応の端末（綴り表示にフォールバック）
  const p2 = await browser.newPage(); await p2.evaluateOnNewDocument(() => { delete window.speechSynthesis; window.speechSynthesis = undefined; });
  await p2.goto(B + 'word.html', { waitUntil: 'networkidle0' }); await p2.click('#startBtn').catch(() => {});
  await p2.waitForSelector('#choiceList button');
  console.log('no-TTS fallback:', await p2.evaluate(() => [document.querySelector('#qWord').textContent, !document.querySelector('#ttsNote').hidden, document.querySelector('#speakBtn').hidden]));
  await p2.screenshot({ path: '/tmp/wl_nott.png' });
  console.log('errors:', errs); await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
