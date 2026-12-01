/* 単語クイズ UI */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  // ---------- 言語（英語 / 韓国語）: 単語帳・進捗・履歴・サブモードは言語ごとに別の保存キー ----------
  const LANG = window.WQ_LANG === 'ko' ? 'ko' : 'en';
  const LC = {
    en: { prefix: 'wq', name: '英語', speech: 'en-US', voiceRe: /^en[-_]US/i, preferred: /Samantha|Alex|Ava|Allison|Susan|Zoe|Nicky/i, wordLang: 'en',
      file: 'E_to_J.xlsx', folder: 'English', title: '単語クイズ', sub: '英語 ⇒ 日本語', color: '#1f4e79' },
    ko: { prefix: 'wqko', name: '韓国語', speech: 'ko-KR', voiceRe: /^ko[-_]KR/i, preferred: /Yuna|Sora|Minsu|유나/i, wordLang: 'ko',
      file: 'K_to_J.xlsx', folder: 'Korean', title: '韓国語単語', sub: '韓国語 ⇒ 日本語', color: '#7a2e5c' },
  }[LANG];
  // 英語は従来のキー（wq.*）のまま。韓国語は wqko.*
  const K_BOOK = LC.prefix + '.book.v1', K_SESSION = LC.prefix + '.session.v1', K_HIST = LC.prefix + '.history.v1', K_KIND = LC.prefix + '.kind.v1';
  function applyLangUI() {
    $('appTitle').innerHTML = LC.title + ' <small>' + LC.sub + '</small>';
    document.title = '英語学習 - ' + (LANG === 'ko' ? '韓国語単語' : '単語');
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = LC.color;
    document.querySelectorAll('.langsw a').forEach((x) => { const on = x.dataset.lang === LANG; x.classList.toggle('on', on); if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
    $('qWord').lang = LC.wordLang;
    $('noBookText').innerHTML = 'まず' + LC.name + 'の単語帳（' + LC.file + '）を読み込んでください。<br>「ファイル」アプリから Google Drive の単語帳を選べます。';
    $('importLabel').textContent = LANG === 'ko' ? '韓国語の単語帳を読み込む（K_to_J.xlsx）' : '単語帳を読み込む（.xlsx）';
    $('saveHint').textContent = '書き出したファイルは「ファイルに保存」→ Google Drive の ' + LC.folder + ' フォルダに ' + LC.file + ' として保存（置き換え）してください。';
    $('kindTypeSub').textContent = LC.name + 'を見て日本語を入力';
    $('kindListenSub').textContent = LC.name + 'を聞いて意味を選ぶ';
  }
  applyLangUI();
  let book = load(K_BOOK);       // {fileName, xlsxB64, sheetName, words, importedAt, dirty}
  let session = load(K_SESSION); // {total, done, cur, phase, last, log, learnBefore, startedAt}
  let history = load(K_HIST) || [];
  let kind = load(K_KIND) === 'listen' ? 'listen' : 'type';   // 'type' = 単語学習, 'listen' = 聞き取り4択

  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function save(k, v) {
    try {
      if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { toast('保存に失敗しました: ' + e.message); }
  }
  function toast(msg, ms) {
    const t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms || 2500);
  }
  function b64FromBytes(bytes) {
    let s = ''; const CH = 0x8000;
    for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s);
  }
  function bytesFromB64(b64) {
    const s = atob(b64); const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function fmtDate(t) {
    const d = new Date(t);
    return d.toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
  function show(id) { for (const s of ['home', 'quiz', 'result']) $(s).hidden = s !== id; window.scrollTo(0, 0); }

  // ---------- ホーム ----------
  function renderHome() {
    const has = !!(book && book.words);
    $('noBook').hidden = has; $('bookInfo').hidden = !has;
    $('startCard').hidden = !has; $('exportBtn').hidden = !has;
    if (has) {
      const w = book.words;
      $('bkName').textContent = book.fileName;
      $('bkCount').textContent = w.length + ' 語';
      $('bkActive').textContent = w.filter((x) => x.status > 0).length + ' 語';
      $('bkUnasked').textContent = w.filter((x) => x.status > 0 && !(x.count > 0)).length + ' 語';
      $('bkLearn').textContent = WQ.fmtLearn(WQ.learnDegree(w));
      $('bkDate').textContent = fmtDate(book.importedAt);
      $('dirtyNote').hidden = !book.dirty;
      $('startBtn').disabled = WQ.learnDegree(w) === 0;
    }
    document.querySelectorAll('#submodes button').forEach((b) => b.classList.toggle('on', b.dataset.kind === kind));
    $('resumeBtn').hidden = !(session && has);
    if (session) $('resumeBtn').textContent = '途中から再開（' + session.done + '/' + session.total + ' 問済み）';
    $('historyCard').hidden = history.length === 0;
    $('historyList').innerHTML = '';
    for (const h of history.slice(0, 15)) {
      const li = document.createElement('li');
      li.textContent = fmtDate(h.date) + '　' + (h.kind === 'listen' ? '【聞き取り】' : '') + h.correct + '/' + h.n + ' 正解　学習度 ' +
        WQ.fmtLearn(h.learnBefore) + ' → ' + WQ.fmtLearn(h.learnAfter);
      $('historyList').appendChild(li);
    }
    show('home');
  }

  document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
    $('nInput').value = b.dataset.n;
    document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === b));
  }));

  document.querySelectorAll('#submodes button').forEach((b) => b.addEventListener('click', () => {
    kind = b.dataset.kind; save(K_KIND, kind); renderHome();
  }));

  // ---------- 読み上げ（Web Speech API・端末内の英語音声） ----------
  const TTS = typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
  let enVoice = null, voicesLoaded = false;   // enVoice = 選択中の言語の声
  // 声の一覧が取れていて該当言語の声が無い端末では、綴りを表示して4択だけ行う
  const canSpeak = () => TTS && !(LANG === 'ko' && voicesLoaded && !enVoice);
  function pickVoice() {
    if (!TTS) return;
    const all = speechSynthesis.getVoices(); voicesLoaded = all.length > 0;
    const vs = all.filter((v) => LC.voiceRe.test(v.lang));
    enVoice = vs.find((v) => v.localService && LC.preferred.test(v.name)) || vs.find((v) => v.localService) || vs[0] || null;
    if (session && session.kind === 'listen' && !$('quiz').hidden && session.phase === 'ask') renderQuiz();
  }
  if (TTS) { pickVoice(); if (speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', pickVoice); else speechSynthesis.onvoiceschanged = pickVoice; }
  // iOS ではタップ（ユーザー操作）の処理中に呼ぶ必要がある
  function speak(text) {
    if (!canSpeak()) return false;
    try {
      if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = LC.speech; if (enVoice) u.voice = enVoice; u.rate = 0.9; u.pitch = 1;
      speechSynthesis.speak(u); return true;
    } catch (e) { return false; }
  }

  $('fileInput').addEventListener('change', async (ev) => {
    const f = ev.target.files[0]; ev.target.value = '';
    if (!f) return;
    if (book && book.dirty && !confirm('書き出していない学習結果があります。破棄して新しい単語帳を読み込みますか？')) return;
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      const parsed = WQ.parseWorkbook(XLSX, buf);
      if (!parsed.words.length) throw new Error('単語が見つかりません（B列に単語、D列に状態が必要です）');
      book = { fileName: f.name, xlsxB64: b64FromBytes(buf), sheetName: parsed.sheetName,
        words: parsed.words, importedAt: Date.now(), dirty: false };
      save(K_BOOK, book); session = null; save(K_SESSION, null);
      toast(parsed.words.length + ' 語を読み込みました');
      renderHome();
    } catch (e) { alert('読み込みに失敗しました: ' + e.message); }
  });

  async function doExport() {
    if (!book) return;
    try {
      const out = await WQ.exportWorkbook(JSZip, bytesFromB64(book.xlsxB64), book.sheetName, book.words);
      const name = book.fileName || 'E_to_J.xlsx';
      const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const file = new File([out], name, { type: type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); }
        catch (e) { if (e.name === 'AbortError') return; throw e; }
      } else {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a'); a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
      }
      // 書き出したファイルを次回の書き出し元にする（以後も同じ形式で上書きできる）
      book.xlsxB64 = b64FromBytes(out); book.dirty = false; save(K_BOOK, book);
      toast('書き出しました');
      if (!$('home').hidden) renderHome();
    } catch (e) { alert('書き出しに失敗しました: ' + e.message); }
  }
  $('exportBtn').addEventListener('click', doExport);
  $('rExportBtn').addEventListener('click', doExport);

  // ---------- 出題 ----------
  $('startBtn').addEventListener('click', () => {
    const n = parseInt($('nInput').value, 10);
    if (!(n > 0)) { toast('問題数を入力してください'); return; }
    if (session && !confirm('途中のセッションを破棄して新しく始めますか？')) return;
    session = { kind: kind, total: n, done: 0, cur: -1, phase: 'ask', last: null, log: [],
      learnBefore: WQ.learnDegree(book.words), startedAt: Date.now() };
    nextQuestion();
  });
  $('resumeBtn').addEventListener('click', () => { renderQuiz(); if (session && session.kind === 'listen' && session.phase === 'ask') speak(book.words[session.cur].word); });

  function nextQuestion() {
    // .py: 各問の前に学習度が0なら終了、規定回数に達したら終了
    if (session.done >= session.total || WQ.learnDegree(book.words) === 0) return finish();
    session.cur = WQ.selectIndex(book.words);
    session.phase = 'ask'; session.last = null;
    session.choices = session.kind === 'listen' ? WQ.makeChoices(book.words, session.cur) : null;  // 毎回引き直し
    save(K_SESSION, session);
    renderQuiz();
    if (session.kind === 'listen') speak(book.words[session.cur].word);   // 出題開始／次へ のタップ内で読み上げ
  }

  function renderQuiz() {
    const w = book.words[session.cur];
    if (!w) { session = null; save(K_SESSION, null); return renderHome(); }
    show('quiz');
    const ls = session.kind === 'listen';
    if (ls && !session.choices) session.choices = WQ.makeChoices(book.words, session.cur);
    $('qWord').textContent = w.word; $('qWord').classList.toggle('listen', ls && session.phase === 'ask');
    $('qLearn').textContent = WQ.fmtLearn(WQ.learnDegree(book.words));
    const asking = session.phase === 'ask';
    $('qNum').textContent = '第 ' + (session.done + (asking ? 1 : 0)) + '/' + session.total + ' 問';
    $('answerForm').hidden = !asking || ls; $('feedback').hidden = asking; $('lsBox').hidden = !ls;
    $('lsDunnoBtn').parentNode.hidden = !asking; $('speakBtn').hidden = !canSpeak();
    if (ls) renderChoices(asking);
    if (ls && asking) {
      $('qWord').textContent = canSpeak() ? '🔊' : w.word;   // 読み上げ非対応なら綴りを表示して4択だけ行う
      $('ttsNote').hidden = canSpeak();
      $('ttsNote').textContent = TTS ? 'この端末に' + LC.name + 'の読み上げ音声が無いため、綴りを表示しています（設定 > アクセシビリティ > 読み上げコンテンツ > 声 で追加できます）。' : 'この端末では読み上げが使えないため、綴りを表示しています。';
    } else if (asking) {
      $('answerInput').value = '';
      setTimeout(() => $('answerInput').focus(), 50);
    } else renderFeedback();
  }

  function renderChoices(asking) {
    const C = session.choices, L = session.last, box = $('choiceList'); box.innerHTML = '';
    C.choices.forEach((m, k) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = m;
      if (!asking) {
        b.disabled = true;
        if (k === C.answer) b.className = 'right'; else if (L && L.pick === k) b.className = 'wrong';
      }
      box.appendChild(b);
    });
  }
  $('choiceList').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]'); if (!b || !session || session.phase !== 'ask') return;
    const k = +b.dataset.k; answer(session.choices.choices[k], false, k);
  });
  $('speakBtn').addEventListener('click', () => { const w = session && book.words[session.cur]; if (w && !speak(w.word)) toast('読み上げできませんでした'); });
  $('lsDunnoBtn').addEventListener('click', () => answer('', true));

  function renderFeedback() {
    const L = session.last, w = book.words[session.cur];
    $('fbMark').className = 'mark ' + (L.correct ? 'ok' : 'ng');
    $('fbMark').textContent = L.correct ? (L.overridden ? '⭕ 正解（正解にしました）' : '⭕ 正解') :
      (L.dunno ? '❌ わからない' : '❌ 不正解');
    $('fbAnswer').textContent = L.correct && !L.overridden ? w.meaning : '正解は「' + w.meaning + '」' +
      (L.input && !L.correct ? '（あなたの答え：' + L.input + '）' : '');
    $('fbStatus').textContent = '状態 ' + WQ.fmtStatus(L.before) + ' → ' + WQ.fmtStatus(L.after) +
      '　／　学習度 ' + WQ.fmtLearn(WQ.learnDegree(book.words));
    $('overrideBtn').hidden = L.correct || L.dunno || session.kind === 'listen';
    $('qLearn').textContent = WQ.fmtLearn(WQ.learnDegree(book.words));
    setTimeout(() => $('nextBtn').focus(), 50);
  }

  function answer(input, dunno, pick) {
    if (session.phase !== 'ask') return;
    const w = book.words[session.cur];
    const correct = !dunno && (pick !== undefined ? pick === session.choices.answer : WQ.isCorrect(input, w.meaning));
    const ch = WQ.applyResult(w, correct);
    session.done += 1; session.phase = 'feedback';
    session.last = { idx: session.cur, word: w.word, meaning: w.meaning, input: dunno ? '' : input,
      correct: correct, dunno: !!dunno, before: ch.before, after: ch.after, overridden: false };
    if (pick !== undefined) session.last.pick = pick;
    session.log.push(session.last);
    book.dirty = true; save(K_BOOK, book); save(K_SESSION, session);
    renderQuiz();
  }

  // IME 変換中の Enter で送信しないようにする
  $('answerInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault();
  });
  $('answerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('answerInput').value;
    if (!WQ.normalizeAnswer(v)) { toast('答えを入力するか「わからない」を押してください'); return; }
    answer(v, false);
  });
  $('dunnoBtn').addEventListener('click', () => answer('', true));
  $('nextBtn').addEventListener('click', () => {
    if (WQ.learnDegree(book.words) === 0) return finish(); // .py: 回答後に学習度0なら終了
    nextQuestion();
  });
  $('overrideBtn').addEventListener('click', () => {
    const L = session.last; if (!L || L.correct) return;
    const w = book.words[L.idx];
    const ch = WQ.overrideToCorrect(w, L.before);
    L.after = ch.after; L.correct = true; L.overridden = true;
    session.log[session.log.length - 1] = L;
    save(K_BOOK, book); save(K_SESSION, session);
    renderFeedback();
  });
  $('quitBtn').addEventListener('click', () => {
    if (session && session.phase === 'feedback' && session.done >= session.total) return finish();
    renderHome();
  });

  // ---------- 結果 ----------
  function finish() {
    const s = session; if (!s) return renderHome();
    const after = WQ.learnDegree(book.words);
    const correct = s.log.filter((x) => x.correct).length;
    if (s.log.length) {
      history.unshift({ kind: s.kind || 'type', date: Date.now(), n: s.log.length, correct: correct, learnBefore: s.learnBefore, learnAfter: after });
      history = history.slice(0, 50); save(K_HIST, history);
    }
    session = null; save(K_SESSION, null);
    show('result');
    $('rScore').textContent = correct + ' / ' + s.log.length + ' 正解';
    $('rLearn').textContent = WQ.fmtLearn(s.learnBefore) + ' → ' + WQ.fmtLearn(after);
    $('rAllDone').hidden = after !== 0;
    const ol = $('rList'); ol.innerHTML = '';
    for (const x of s.log) {
      const li = document.createElement('li');
      const m = document.createElement('span'); m.className = x.correct ? 'ok' : 'ng';
      m.textContent = x.correct ? '⭕ ' : '❌ ';
      li.appendChild(m);
      li.appendChild(document.createTextNode(x.word + '：' + x.meaning +
        (x.correct ? '' : (x.input ? '（' + x.input + '）' : '（わからない）')) +
        '　' + WQ.fmtStatus(x.before) + '→' + WQ.fmtStatus(x.after)));
      ol.appendChild(li);
    }
  }
  $('rHomeBtn').addEventListener('click', renderHome);

  // ---------- 起動 ----------
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
  if (session && book) renderQuiz(); else renderHome();
})();
