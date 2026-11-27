const puppeteer = require('puppeteer-core');
const fs = require('fs');
(async () => {
  const dl = '/tmp/wqdl'; fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl);
  const browser = await puppeteer.launch(process.env.PROFILE ? { userDataDir: process.env.PROFILE, executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] } : { executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const cdp = await page.target().createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  page.on('dialog', (d) => d.accept());
  const B = process.env.URL || 'http://127.0.0.1:8766/';
  await page.goto(B + 'word.html', { waitUntil: 'networkidle0' });
  await page.screenshot({ path: '/tmp/s1_home_empty.png' });
  const inp = await page.$('#fileInput'); await inp.uploadFile('/workspace/wordquiz/E_to_J.xlsx');
  await page.waitForSelector('#bookInfo:not([hidden])');
  const info = await page.$$eval('#bookInfo .row b', (b) => b.map((x) => x.textContent));
  console.log('home info', info);
  await page.screenshot({ path: '/tmp/s2_home.png', fullPage: true });
  await page.click('.chip[data-n="10"]'); await page.$eval('#nInput', (e) => (e.value = '5'));
  await page.click('#startBtn');
  const getCur = () => page.evaluate(() => { const b = JSON.parse(localStorage.getItem('wq.book.v1')); const s = JSON.parse(localStorage.getItem('wq.session.v1')); return { w: b.words[s.cur], s }; });
  const plan = ['correct', 'wrong', 'dunno', 'wrong_override', 'correct'];
  for (let k = 0; k < plan.length; k++) {
    await page.waitForSelector('#answerForm:not([hidden])');
    const { w } = await getCur();
    const word = await page.$eval('#qWord', (e) => e.textContent);
    if (word !== w.word) throw new Error('word mismatch');
    if (plan[k] === 'dunno') await page.click('#dunnoBtn');
    else {
      await page.type('#answerInput', plan[k] === 'correct' ? w.meaning.replace(/～/g, '〜') : 'まちがい');
      await page.click('#judgeBtn');
    }
    await page.waitForSelector('#feedback:not([hidden])');
    if (k === 1) await page.screenshot({ path: '/tmp/s3_wrong.png' });
    if (plan[k] === 'wrong_override') { await page.click('#overrideBtn'); }
    const fb = await page.evaluate(() => [document.querySelector('#fbMark').textContent, document.querySelector('#fbAnswer').textContent, document.querySelector('#fbStatus').textContent]);
    console.log(k + 1, plan[k], w.word, '|', fb.join(' | '));
    if (k === 2) { await page.reload({ waitUntil: 'networkidle0' }); console.log('  reloaded mid-session, feedback visible:', await page.$eval('#feedback', (e) => !e.hidden)); }
    await page.click('#nextBtn');
  }
  await page.waitForSelector('#result:not([hidden])');
  console.log('result', await page.$eval('#rScore', (e) => e.textContent), await page.$eval('#rLearn', (e) => e.textContent));
  await page.screenshot({ path: '/tmp/s4_result.png', fullPage: true });
  await page.click('#rExportBtn');
  for (let i = 0; i < 50 && !fs.readdirSync(dl).some((f) => f.endsWith('.xlsx')); i++) await new Promise((r) => setTimeout(r, 200));
  console.log('downloaded', fs.readdirSync(dl));
  const words = await page.evaluate(() => JSON.parse(localStorage.getItem('wq.book.v1')).words);
  fs.writeFileSync('/tmp/e2e_words.json', JSON.stringify(words));
  // オフライン確認
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  await page.setOfflineMode(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#home:not([hidden])');
  const offlineOk = await page.evaluate(() => typeof XLSX !== 'undefined' && typeof JSZip !== 'undefined' && typeof WQ !== 'undefined');
  console.log('service worker active:', sw, '| offline reload libs loaded:', offlineOk);
  await page.click('#rHomeBtn').catch(() => {});
  await page.screenshot({ path: '/tmp/s5_home_after.png', fullPage: true });
  console.log('errors:', errs);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
