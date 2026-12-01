// 言語レイヤー（英語/韓国語）の E2E — Playwright WebKit + Chromium、iPhone 13 プロファイル
// NODE_PATH=/workspace/wqtest-tools/node_modules [URL=...] [SHOT=preview_lang.png] node test/lang.pw.js
const { webkit, chromium, devices } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const B = process.env.URL || 'http://127.0.0.1:8766/';
const KX = path.join(__dirname, 'fixtures', 'K_to_J_test.xlsx'), EX = '/workspace/wordquiz/E_to_J.xlsx';
const assert = (c, m) => { if (!c) throw new Error(m); };
// 読み上げを記録し、声の一覧を差し替える（VOICES='ko' なら韓国語の声あり、'none' なら英語の声だけ）
const speechStub = (mode) => {
  const V = [{ name: 'Samantha', lang: 'en-US', localService: true }, { name: 'Daniel', lang: 'en-GB', localService: true }];
  if (mode === 'ko') V.push({ name: 'Grandma (韓国語（韓国）)', lang: 'ko-KR', localService: true }, { name: 'Yuna', lang: 'ko-KR', localService: true });
  window.__spoken = [];
  const fake = { speaking: false, pending: false, getVoices: () => V, speak: (u) => window.__spoken.push({ text: u.text, lang: u.lang, voice: u.voice && u.voice.name }), cancel() {}, addEventListener() {}, onvoiceschanged: null };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; };   // 実物は偽の声オブジェクトを受け付けないため差し替え
};
async function run(bt, name) {
  const browser = await bt.launch(); const errs = [];
  const ctx = await browser.newContext({ ...devices['iPhone 13'], ...(name === 'chromium' ? { isMobile: true } : {}), acceptDownloads: true, serviceWorkers: 'allow' });
  await ctx.addInitScript(speechStub, 'ko');
  const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message)); page.on('dialog', (d) => d.accept());
  const LS = (k) => page.evaluate((k) => localStorage.getItem(k), k);
  const log = (...a) => console.log(`[${name}]`, ...a);
  await page.goto(B, { waitUntil: 'networkidle' });
  assert(await page.locator('#setList li').first().isVisible(), 'listening home');
  assert(await page.locator('.langsw a[data-lang="en"].on').count() === 1, 'en active on listening');
  // 1) 韓国語へ
  await Promise.all([page.waitForURL(/word\.html\?lang=ko/), page.click('.langsw a[data-lang="ko"]')]);
  await page.waitForSelector('#noBook:not([hidden])');
  const ui = await page.evaluate(() => ({ title: document.querySelector('#appTitle').textContent, imp: document.querySelector('#importLabel').textContent, hint: document.querySelector('#saveHint').textContent, modeswVisible: !!document.querySelector('.modesw').offsetParent, qLang: document.querySelector('#qWord').lang, theme: document.querySelector('meta[name=theme-color]').content, on: document.querySelector('.langsw a.on').dataset.lang, w: document.documentElement.scrollWidth }));
  log('ko UI', JSON.stringify(ui));
  assert(ui.title.startsWith('韓国語単語') && ui.imp === '韓国語の単語帳を読み込む（K_to_J.xlsx）' && ui.hint.includes('Korean フォルダ') && ui.hint.includes('K_to_J.xlsx') && !ui.modeswVisible && ui.qLang === 'ko' && ui.on === 'ko' && ui.w <= 390, 'ko UI');
  assert(await LS('app.lang') === 'ko', 'lang saved');
  // 2) 再起動（start_url）→ 韓国語のまま
  await page.goto(B, { waitUntil: 'networkidle' }); assert(/word\.html\?lang=ko/.test(page.url()), 'ko remembered: ' + page.url()); log('reopen ->', page.url().replace(B, './'));
  // 3) 韓国語の単語帳を読み込み → 保存キーは wqko.*
  await page.setInputFiles('#fileInput', KX); await page.waitForSelector('#bookInfo:not([hidden])');
  const kinfo = await page.$$eval('#bookInfo .row b', (b) => b.map((x) => x.textContent));
  log('ko book', kinfo.slice(0, 3).join(' / '));
  assert(kinfo[1] === '14 語' && kinfo[2] === '13 語', 'ko counts');
  assert(await LS('wqko.book.v1') && !(await LS('wq.book.v1')), 'ko stored separately');
  // 4) 韓国語・単語学習（〜/～ を入れ替えて入力しても正解）
  await page.fill('#nInput', '2'); await page.click('#startBtn');
  for (let k = 0; k < 2; k++) {
    await page.waitForSelector('#answerForm:not([hidden])');
    const w = await page.evaluate(() => { const b = JSON.parse(localStorage.getItem('wqko.book.v1')); const s = JSON.parse(localStorage.getItem('wqko.session.v1')); return b.words[s.cur]; });
    assert(await page.textContent('#qWord') === w.word && await page.getAttribute('#qWord', 'lang') === 'ko', 'ko word shown');
    await page.fill('#answerInput', w.meaning.replace(/[〜～]/g, (c) => (c === '〜' ? '～' : '〜'))); await page.click('#judgeBtn');
    await page.waitForSelector('#feedback:not([hidden])'); const mark = await page.textContent('#fbMark');
    const w2 = await page.evaluate((i) => JSON.parse(localStorage.getItem('wqko.book.v1')).words.find((x) => x.row === i), w.row);
    log('ko type', w.word, w.meaning, '|', mark, '| status', +w.status.toFixed(3), '→', +w2.status.toFixed(3), 'count', w.count, '→', w2.count);
    assert(mark.includes('正解') && Math.abs(w2.status - w.status / 1.5) < 1e-9 && w2.count === w.count + 1, 'ko grading');
    await page.click('#nextBtn');
  }
  await page.waitForSelector('#result:not([hidden])'); await page.click('#rHomeBtn');
  // 5) 韓国語・聞き取り4択（ko-KR の声を選ぶ）
  await page.click('#submodes button[data-kind="listen"]');
  assert(await LS('wqko.kind.v1') === '"listen"' && !(await LS('wq.kind.v1')), 'kind per language');
  await page.fill('#nInput', '2'); await page.click('#startBtn'); await page.waitForSelector('#choiceList button:not([disabled])');
  const sp = await page.evaluate(() => window.__spoken[window.__spoken.length - 1]);
  const cur = await page.evaluate(() => { const b = JSON.parse(localStorage.getItem('wqko.book.v1')); const s = JSON.parse(localStorage.getItem('wqko.session.v1')); return { w: b.words[s.cur], a: s.choices.answer, n: s.choices.choices.length }; });
  log('ko speak', JSON.stringify(sp), '| choices', cur.n);
  assert(sp.text === cur.w.word && sp.lang === 'ko-KR' && sp.voice === 'Yuna' && cur.n === 4, 'ko-KR voice');
  await page.click(`#choiceList button[data-k="${cur.a}"]`); await page.waitForSelector('#feedback:not([hidden])');
  assert(await page.textContent('#qWord') === cur.w.word, 'spelling after answer');
  await page.click('#nextBtn'); await page.waitForSelector('#choiceList button:not([disabled])'); await page.click('#lsDunnoBtn'); await page.click('#nextBtn');
  await page.waitForSelector('#result:not([hidden])');
  await page.click('#rExportBtn').catch(() => {});
  // 6) 書き出し（chromium のみダウンロードを検証。WebKit は共有シート経路のため省略）
  if (name === 'chromium') {
    await page.click('#rHomeBtn'); const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#exportBtn')]);
    const out = '/tmp/k_e2e_out.xlsx'; await dl.saveAs(out);
    fs.writeFileSync('/tmp/k_e2e_words.json', await LS('wqko.book.v1').then((s) => JSON.stringify(JSON.parse(s).words)));
    log('ko export', dl.suggestedFilename(), execFileSync('python3', [path.join(__dirname, 'word', 'verify_export.py'), KX, out, '/tmp/k_e2e_words.json']).toString().split('\n')[0].slice(0, 60));
  } else await page.click('#rHomeBtn').catch(() => {});
  // 7) 英語へ戻る → 英語側は別データ（単語帳なし）、英語の前回モード（リスニング）
  await Promise.all([page.waitForURL((u) => !/word\.html/.test(u.href)), page.click('.langsw a[data-lang="en"]')]);
  log('en ->', page.url().replace(B, './'), '| app.mode', await LS('app.mode'));
  await Promise.all([page.waitForURL(/word\.html\?lang=en/), page.click('.modesw a[data-mode="word"]')]);
  await page.waitForSelector('#noBook:not([hidden])'); assert((await page.textContent('#appTitle')).startsWith('単語クイズ'), 'en title');
  assert(await page.isVisible('.modesw'), 'modesw visible in en');
  await page.setInputFiles('#fileInput', EX); await page.waitForSelector('#bookInfo:not([hidden])');
  const ecount = await page.textContent('#bkCount');
  await page.click('#submodes button[data-kind="listen"]'); await page.fill('#nInput', '1'); await page.click('#startBtn'); await page.waitForSelector('#choiceList button');
  const esp = await page.evaluate(() => window.__spoken[window.__spoken.length - 1]);
  log('en book', ecount, '| en speak', JSON.stringify(esp), '| qWord lang', await page.getAttribute('#qWord', 'lang'));
  assert(esp.lang === 'en-US' && esp.voice === 'Samantha' && await page.getAttribute('#qWord', 'lang') === 'en', 'en voice');
  await page.click('#quitBtn');
  await page.goto(B, { waitUntil: 'networkidle' }); assert(/word\.html\?lang=en/.test(page.url()), 'en word remembered');
  await page.click('.langsw a[data-lang="ko"]'); await page.waitForSelector('#bookInfo:not([hidden])');
  const back = await page.textContent('#bkCount'); log('back to ko: book', back, '| history', JSON.parse(await LS('wqko.history.v1')).length, '| en history', JSON.parse(await LS('wq.history.v1') || '[]').length);
  assert(back === '14 語', 'ko data intact');
  if (process.env.SHOT && name === 'webkit') { await page.screenshot({ path: process.env.SHOT }); log('screenshot', process.env.SHOT); }
  // 8) 韓国語の声が無い端末 → 綴り表示＋案内
  const ctx2 = await browser.newContext({ ...devices['iPhone 13'] }); await ctx2.addInitScript(speechStub, 'none');
  const p2 = await ctx2.newPage(); await p2.goto(B + 'word.html?lang=ko', { waitUntil: 'networkidle' });
  await p2.setInputFiles('#fileInput', KX); await p2.waitForSelector('#bookInfo:not([hidden])');
  await p2.click('#submodes button[data-kind="listen"]'); await p2.click('#startBtn'); await p2.waitForSelector('#choiceList button');
  const nv = await p2.evaluate(() => ({ word: document.querySelector('#qWord').textContent, note: document.querySelector('#ttsNote').hidden ? '' : document.querySelector('#ttsNote').textContent, speakHidden: document.querySelector('#speakBtn').hidden, spoken: window.__spoken.length }));
  log('no ko voice', JSON.stringify(nv)); assert(nv.word !== '🔊' && nv.note.includes('韓国語') && nv.speakHidden && nv.spoken === 0, 'no-voice fallback');
  log('errors', errs); assert(!errs.length, 'page errors');
  await browser.close();
}
(async () => { for (const [bt, n] of [[webkit, 'webkit'], [chromium, 'chromium']]) await run(bt, n); console.log('LANG TESTS OK'); })().catch((e) => { console.error('FAIL', e); process.exit(1); });
