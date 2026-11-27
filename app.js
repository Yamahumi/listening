/* リスニング練習 UI */
(function () {
  'use strict';
  const K_STATE = 'tl.state.v1', K_SESSION = 'tl.session.v1';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let DATA = null, SETS = [], BYID = {};
  let st = TL.normalize(load(K_STATE));
  let ses = load(K_SESSION); // {mode, queue:[{id,qs}], pos, answers:{}, graded:null|[...], choicesShown}
  let listTab = 3, listRange = 0; const RANGE = 25;
  const audio = new Audio(); audio.preload = 'auto';
  let blobUrl = null, blobFor = null;

  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function save(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('保存に失敗しました'); } }
  const saveState = () => save(K_STATE, st), saveSes = () => save(K_SESSION, ses);
  function toast(m, ms) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms || 2200); }
  function show(id) { for (const s of ['home', 'quiz']) $(s).hidden = s !== id; $('homeBtn').hidden = id === 'home'; window.scrollTo(0, 0); }
  const fmt = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const modeName = (m) => ({ p3: 'Part 3', p4: 'Part 4', mix: 'ミックス', review: '復習' }[m] || 'セット指定');
  const spkLine = (s) => Object.values(s.speakers).map((k) => TL.FLAG[k.accent] + ' ' + (s.part === 4 ? TL.ACC[k.accent] + '英語' : k.label)).join('　');

  // ---------- 速度 ----------
  function renderSpeeds() {
    for (const box of [$('speedsHome'), $('speedsQuiz')]) {
      box.innerHTML = TL.SPEEDS.map((r) => `<button data-r="${r}" class="${r === st.settings.rate ? 'on' : ''}">${r.toFixed(r % 1 ? (String(r).length > 3 ? 2 : 1) : 1)}×</button>`).join('');
    }
  }
  function applyRate() { audio.playbackRate = st.settings.rate; audio.defaultPlaybackRate = st.settings.rate; audio.preservesPitch = true; audio.webkitPreservesPitch = true; }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.speeds button'); if (!b) return;
    st.settings.rate = +b.dataset.r; saveState(); applyRate(); renderSpeeds();
  });
  audio.addEventListener('loadedmetadata', applyRate);
  audio.addEventListener('play', applyRate);

  // ---------- ホーム ----------
  function renderHome() {
    show('home'); renderSpeeds();
    $('hideChoices').checked = !!st.settings.hideChoices;
    $('rvCount').textContent = st.review.length + '問';
    const rows = [[3, 'Part 3'], [4, 'Part 4']].map(([p, n]) => { const x = st.stats[p]; return `<tr><td>${n}</td><td><b>${TL.pct(x.c, x.n)}</b></td><td>${x.n}問</td><td>${x.sets}回</td></tr>`; });
    const a = st.stats[3], b = st.stats[4];
    rows.push(`<tr><td>合計</td><td><b>${TL.pct(a.c + b.c, a.n + b.n)}</b></td><td>${a.n + b.n}問</td><td>${a.sets + b.sets}回</td></tr>`);
    $('statsBody').innerHTML = rows.join('');
    renderSetList();
    $('logList').innerHTML = st.log.length ? st.log.slice(0, 10).map((l) => { const s = BYID[l.id]; return s ? `<li><span>${l.rv ? '【復習】' : ''}${esc(s.titleJa)}</span><b>${l.c}/${l.of}</b></li>` : ''; }).join('') : '<li class="hint">まだ記録がありません</li>';
    checkOffline();
  }
  function renderSetList() {
    for (const t of document.querySelectorAll('.tab')) t.classList.toggle('on', +t.dataset.p === listTab);
    const rv = new Set(st.review.map((k) => k.split('#')[0]));
    const all = SETS.filter((s) => s.part === listTab), nr = Math.ceil(all.length / RANGE);
    if (listRange >= nr) listRange = 0;
    $('ranges').hidden = nr < 2;
    $('ranges').innerHTML = Array.from({ length: nr }, (_, i) => { const a = all.slice(i * RANGE, (i + 1) * RANGE); const dn = a.filter((s) => st.done[s.id]).length; return `<button data-range="${i}" class="${i === listRange ? 'on' : ''}">${i * RANGE + 1}–${i * RANGE + a.length}<br><small>${dn}/${a.length}</small></button>`; }).join('');
    $('setList').innerHTML = all.slice(listRange * RANGE, (listRange + 1) * RANGE).map((s) => {
      const d = st.done[s.id];
      const stt = d ? `<span class="st ${d.best === 3 ? 'full' : ''}">最高 ${d.best}/3<br>${d.n}回</span>` : '<span class="st">未</span>';
      const flags = Object.values(s.speakers).map((k) => TL.FLAG[k.accent]).join('');
      return `<li><button data-set="${s.id}"><span class="no">${s.id.slice(3)}</span><span class="tt">${esc(s.titleJa)}${rv.has(s.id) ? ' <span title="復習あり">🔁</span>' : ''}<small>${flags} ${esc(s.title)} · ${fmt(s.duration)}</small></span>${stt}</button></li>`;
    }).join('');
  }
  // ---------- オフライン用の音声保存（少しずつ・途中失敗しても次回再開） ----------
  const AUDIO_CACHE = 'tl-audio-v2', BATCH = 3;
  const audioUrl = (id) => new URL('./audio/' + id + '.mp3', location.href).href;
  let sync = { running: false, done: 0, total: 0, failed: 0 };
  function offlineText() {
    const { done, total, failed, running } = sync;
    if (!total) return '';
    if (done >= total) return `オフライン用の音声: ${total}/${total} 本を保存済み（機内モードでも使えます）`;
    if (running) return `オフライン用の音声を保存中… ${done}/${total}（このまま使えます）`;
    return `オフライン用の音声: ${done}/${total} 本を保存済み` + (failed ? `（${failed}本は通信エラー。次に開いたときに続きを保存します）` : '（通信できる状態で開くと続きを保存します）');
  }
  function paintOffline() { const el = $('offlineInfo'); if (el) el.textContent = offlineText(); const bar = $('offlineBar'); if (bar) { bar.hidden = !sync.total || sync.done >= sync.total; bar.value = sync.total ? sync.done / sync.total : 0; } }
  async function cachedIds(c) {
    const have = new Set((await c.keys()).map((r) => (/\/audio\/(p[34]-\d+)\.mp3$/.exec(new URL(r.url).pathname) || [])[1]));
    return SETS.filter((s) => have.has(s.id)).map((s) => s.id);
  }
  async function checkOffline() {
    try {
      if (!('caches' in window) || !SETS.length) return;
      const c = await caches.open(AUDIO_CACHE);
      if (!sync.running) { sync.total = SETS.length; sync.done = (await cachedIds(c)).length; }
      paintOffline();
    } catch (e) { /* ignore */ }
  }
  const OLD_SW = ['tl-v1', 'tl-v2', '?']; // 旧音声を返す古いサービスワーカー（'?' は応答なし＝旧版）
  function swVersion() {
    const ctl = navigator.serviceWorker && navigator.serviceWorker.controller;
    if (!ctl) return Promise.resolve(null);
    return new Promise((res) => { const ch = new MessageChannel(); ch.port1.onmessage = (e) => res(e.data); ctl.postMessage('version', [ch.port2]); setTimeout(() => res('?'), 1500); });
  }
  async function syncAudio() {
    if (sync.running || !('caches' in window)) return;
    if (!SETS.length) { setTimeout(syncAudio, 2000); return; }
    // 古いサービスワーカーが制御している間は旧音声が返るので、新しいものに切り替わるまで待つ
    const v = await swVersion(); if (v !== null && OLD_SW.includes(v)) return;
    sync.running = true; sync.failed = 0;
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      const c = await caches.open(AUDIO_CACHE);
      const have = new Set(await cachedIds(c));
      sync.total = SETS.length; sync.done = have.size; paintOffline();
      const todo = SETS.filter((s) => !have.has(s.id));
      for (let i = 0; i < todo.length; i += BATCH) {
        if (navigator.onLine === false) { sync.failed += todo.length - i; break; }
        await Promise.all(todo.slice(i, i + BATCH).map(async (s) => {
          const u = audioUrl(s.id);
          try {
            const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status);
            const b = await r.blob(); if (!b.size) throw new Error('empty');
            if (!(await c.match(u))) await c.put(u, new Response(b, { headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': String(b.size) } }));
            sync.done++;
          } catch (e) { sync.failed++; }
        }));
        paintOffline();
        await new Promise((res) => setTimeout(res, audio.paused ? 50 : 400)); // 再生中は控えめに
      }
    } catch (e) { /* ignore */ }
    sync.running = false; paintOffline();
  }
  window.addEventListener('online', () => setTimeout(syncAudio, 1000));
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('controllerchange', () => setTimeout(syncAudio, 500));

  // ---------- セッション ----------
  function start(mode) {
    const q = TL.buildQueue(SETS, st, mode);
    if (!q.length) { toast(mode === 'review' ? '復習する問題はありません' : 'セットがありません'); return; }
    ses = { mode, queue: q, pos: 0, answers: {}, graded: null, choicesShown: !st.settings.hideChoices };
    saveSes(); renderQuiz();
  }
  function cur() { return ses && ses.queue[ses.pos] ? { item: ses.queue[ses.pos], set: BYID[ses.queue[ses.pos].id] } : null; }

  function loadAudio(set) {
    const url = './audio/' + set.id + '.mp3';
    if (blobFor === set.id && blobUrl) { if (audio.src !== blobUrl) audio.src = blobUrl; return; }
    if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = null; blobFor = set.id;
    audio._req = false; audio.src = url; applyRate();
    fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => {
      if (blobFor !== set.id) return;
      if (!audio.paused || audio.currentTime > 0 || audio._req) return; // 再生を始めた後は差し替えない
      blobUrl = URL.createObjectURL(b); audio.src = blobUrl; applyRate();
    }).catch(() => {});
  }

  function renderQuiz() {
    const c = cur(); if (!c) { ses = null; saveSes(); renderHome(); return; }
    const { item, set } = c; show('quiz');
    audio.pause(); loadAudio(set); renderSpeeds();
    $('qMode').textContent = modeName(ses.mode) + (ses.mode === 'review' ? '（間違えた問題のみ）' : '');
    $('qPos').textContent = ses.queue.length > 1 ? `${ses.pos + 1} / ${ses.queue.length} セット` : '';
    $('qPart').textContent = 'Part ' + set.part + (set.kind ? ' · ' + set.kind : '');
    $('qTitle').textContent = set.titleJa;
    $('qSpeakers').textContent = spkLine(set);
    updatePlayBtn(); updateTime();
    const g = set.graphic;
    $('graphic').hidden = !g;
    if (g) $('graphic').innerHTML = `<table><caption>${esc(g.caption)}</caption><tr>${g.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${g.rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</table>`;
    renderQuestions();
  }

  function renderQuestions() {
    const { item, set } = cur(); const done = !!ses.graded;
    const showC = done || ses.choicesShown;
    $('phaseNote').hidden = done;
    $('phaseNote').innerHTML = showC ? '先読み：設問と選択肢に目を通してから ▶再生。音声を聞きながら解答できます。'
      : '先読み：設問を読んでから ▶再生。選択肢は音声が終わると表示されます。 <button class="ghost" id="revealBtn" style="padding:4px">今すぐ表示</button>';
    $('questions').innerHTML = item.qs.map((qi, n) => {
      const q = set.qs[qi]; const pick = ses.answers[qi]; const gr = done ? ses.graded.find((r) => r.i === qi) : null;
      const ch = showC ? `<div class="choices">${q.c.map((t, k) => {
        let cls = 'choice';
        if (done) { if (k === q.a) cls += ' right'; else if (k === pick) cls += ' wrong'; } else if (k === pick) cls += ' sel';
        return `<button class="${cls}" data-q="${qi}" data-k="${k}" ${done ? 'disabled' : ''}><span class="l">(${TL.LET[k]})</span><span>${esc(t)}</span></button>`;
      }).join('')}</div>` : '<div class="hidden-choices">選択肢は音声の後に表示されます</div>';
      const res = gr ? `<div class="mark ${gr.ok ? 'ok' : 'ng'}">${gr.ok ? '○ 正解' : '× 不正解'}　正解は (${TL.LET[q.a]})${gr.ok ? '' : (pick == null ? '' : '／あなたの解答 (' + TL.LET[pick] + ')')}</div><div class="qja">設問訳：${esc(q.qja)}</div><div class="exp">${esc(q.exp)}</div>` : '';
      return `<div class="q"><div class="qt"><span class="qn">Q${qi + 1}.</span>${esc(q.q)}</div>${ch}${res}</div>`;
    }).join('');
    const all = item.qs.every((qi) => ses.answers[qi] != null);
    $('submitBtn').hidden = done; $('submitBtn').disabled = !all;
    $('submitBtn').textContent = all ? '解答する' : `解答する（あと${item.qs.filter((qi) => ses.answers[qi] == null).length}問）`;
    $('resultArea').hidden = !done;
    if (done) renderResult();
  }

  function renderResult() {
    const { item, set } = cur(); const c = ses.graded.filter((r) => r.ok).length;
    $('scoreText').textContent = `${c} / ${ses.graded.length} 正解`;
    $('scoreSub').textContent = ses.mode === 'review' ? (st.review.length ? `復習リスト残り ${st.review.length}問` : '復習リストは空になりました！') : (c === ses.graded.length ? 'パーフェクト！' : '間違えた問題は復習リストに追加しました');
    $('script').innerHTML = set.turns.map((t) => {
      const k = set.speakers[t.sp];
      return `<div class="turn"><div class="sp">${TL.FLAG[k.accent]} ${set.part === 3 ? esc(k.label) + '（' + TL.ACC[k.accent] + '）' : TL.ACC[k.accent] + '英語'}</div><div class="en">${esc(t.en)}</div><div class="ja" hidden>${esc(t.ja)}</div></div>`;
    }).join('');
    $('jaAllBtn').textContent = '和訳をすべて表示';
    const last = ses.pos >= ses.queue.length - 1;
    $('nextBtn').textContent = last ? (ses.mode.startsWith('one:') ? 'セット一覧へ' : '終了してホームへ') : '次のセット ›';
  }

  // ---------- イベント ----------
  document.querySelectorAll('.mode').forEach((b) => b.addEventListener('click', () => start(b.dataset.mode)));
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { listTab = +b.dataset.p; listRange = 0; renderSetList(); }));
  $('ranges').addEventListener('click', (e) => { const b = e.target.closest('[data-range]'); if (b) { listRange = +b.dataset.range; renderSetList(); } });
  $('setList').addEventListener('click', (e) => { const b = e.target.closest('[data-set]'); if (b) start('one:' + b.dataset.set); });
  $('hideChoices').addEventListener('change', (e) => { st.settings.hideChoices = e.target.checked; saveState(); });
  $('homeBtn').addEventListener('click', () => { audio.pause(); renderHome(); });
  $('toHomeBtn').addEventListener('click', () => { audio.pause(); ses = null; saveSes(); renderHome(); });
  $('questions').addEventListener('click', (e) => {
    const b = e.target.closest('.choice'); if (!b || ses.graded) return;
    ses.answers[+b.dataset.q] = +b.dataset.k; saveSes(); renderQuestions();
  });
  $('phaseNote').addEventListener('click', (e) => { if (e.target.id === 'revealBtn') { ses.choicesShown = true; saveSes(); renderQuestions(); } });
  $('submitBtn').addEventListener('click', () => {
    const { item, set } = cur();
    ses.graded = TL.grade(set, item.qs, ses.answers, st, ses.mode === 'review');
    saveState(); saveSes(); renderQuestions();
    $('resultArea').scrollIntoView ? $('questions').scrollIntoView({ behavior: 'smooth' }) : 0;
  });
  $('nextBtn').addEventListener('click', () => {
    audio.pause();
    if (ses.pos >= ses.queue.length - 1) { const one = ses.mode.startsWith('one:'); ses = null; saveSes(); renderHome(); if (one) $('setList').scrollIntoView(); return; }
    ses.pos++; ses.answers = {}; ses.graded = null; ses.choicesShown = !st.settings.hideChoices; saveSes(); renderQuiz();
  });
  $('script').addEventListener('click', (e) => { const t = e.target.closest('.turn'); if (t) { const j = t.querySelector('.ja'); j.hidden = !j.hidden; } });
  $('jaAllBtn').addEventListener('click', () => {
    const js = [...document.querySelectorAll('#script .ja')]; const anyHidden = js.some((j) => j.hidden);
    js.forEach((j) => (j.hidden = !anyHidden)); $('jaAllBtn').textContent = anyHidden ? '和訳をすべて隠す' : '和訳をすべて表示';
  });
  $('resetBtn').addEventListener('click', () => {
    if (!confirm('成績・復習リスト・記録をすべて消去します。よろしいですか？（再生速度などの設定は残ります）')) return;
    const keep = st.settings; st = TL.emptyState(); st.settings = keep; saveState(); renderHome(); toast('リセットしました');
  });

  // プレーヤー
  function updatePlayBtn() { $('playBtn').textContent = audio.paused ? (audio.currentTime > 0 && !audio.ended ? '▶ 再開' : '▶ 再生') : '❚❚ 一時停止'; }
  function updateTime() {
    const d = audio.duration || (cur() && cur().set.duration) || 0;
    $('tCur').textContent = fmt(audio.currentTime); $('tDur').textContent = fmt(d);
    if (!$('seek')._drag) $('seek').value = d ? Math.round((audio.currentTime / d) * 1000) : 0;
  }
  $('playBtn').addEventListener('click', () => {
    if (audio.paused) { audio._req = true; applyRate(); const p = audio.play(); if (p && p.catch) p.catch(() => toast('再生できませんでした。もう一度タップしてください')); } else audio.pause();
  });
  $('restartBtn').addEventListener('click', () => { audio._req = true; audio.currentTime = 0; applyRate(); audio.play().catch(() => {}); });
  $('backBtn').addEventListener('click', () => { audio.currentTime = Math.max(0, audio.currentTime - 5); });
  $('seek').addEventListener('input', (e) => { $('seek')._drag = true; const d = audio.duration; if (d) $('tCur').textContent = fmt((e.target.value / 1000) * d); });
  $('seek').addEventListener('change', (e) => { const d = audio.duration; if (d) audio.currentTime = (e.target.value / 1000) * d; $('seek')._drag = false; });
  ['play', 'pause', 'ended'].forEach((ev) => audio.addEventListener(ev, updatePlayBtn));
  audio.addEventListener('timeupdate', updateTime); audio.addEventListener('durationchange', updateTime);
  audio.addEventListener('ended', () => {
    if (ses && !ses.graded && !ses.choicesShown) { ses.choicesShown = true; saveSes(); renderQuestions(); toast('選択肢を表示しました'); }
  });

  // ---------- 起動 ----------
  fetch('./sets.json').then((r) => r.json()).then((d) => {
    DATA = d; SETS = d.sets; BYID = Object.fromEntries(SETS.map((s) => [s.id, s]));
    if (ses && cur()) renderQuiz(); else { ses = null; renderHome(); }
  }).catch(() => { document.querySelector('main').innerHTML = '<div class="card">問題データを読み込めませんでした。通信できる状態で開き直してください。</div>'; });
  if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}).then(() => navigator.serviceWorker.ready).then(() => setTimeout(syncAudio, 1500)));
  window.__TL = { get st() { return st; }, get ses() { return ses; }, audio, get sync() { return sync; }, syncAudio };
})();
