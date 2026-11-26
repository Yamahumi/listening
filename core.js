/* リスニング練習: 画面に依存しないロジック（node からもテスト可能） */
(function (root) {
  'use strict';
  const SPEEDS = [0.75, 0.9, 1.0, 1.1, 1.25, 1.5];
  const FLAG = { US: '🇺🇸', GB: '🇬🇧', AU: '🇦🇺', CA: '🇨🇦' };
  const ACC = { US: 'アメリカ', GB: 'イギリス', AU: 'オーストラリア', CA: 'カナダ' };
  const LET = 'ABCD';
  const qid = (setId, i) => setId + '#' + i;

  function emptyState() {
    return { v: 1, settings: { rate: 1.0, hideChoices: false }, stats: { 3: { n: 0, c: 0, sets: 0 }, 4: { n: 0, c: 0, sets: 0 } }, review: [], done: {}, log: [] };
  }
  function normalize(st) {
    const e = emptyState();
    if (!st || typeof st !== 'object') return e;
    st.settings = Object.assign(e.settings, st.settings || {});
    if (!SPEEDS.includes(st.settings.rate)) st.settings.rate = 1.0;
    st.stats = Object.assign(e.stats, st.stats || {});
    st.review = Array.isArray(st.review) ? st.review : [];
    st.done = st.done || {}; st.log = Array.isArray(st.log) ? st.log : [];
    return st;
  }
  function shuffle(a, rnd) { rnd = rnd || Math.random; a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // mode: 'p3' | 'p4' | 'mix' | 'review' | 'one:<id>'
  function buildQueue(sets, st, mode, rnd) {
    if (mode.startsWith('one:')) { const s = sets.find((x) => x.id === mode.slice(4)); return s ? [{ id: s.id, qs: [0, 1, 2] }] : []; }
    if (mode === 'review') {
      const by = {};
      for (const k of st.review) { const [id, i] = k.split('#'); (by[id] = by[id] || []).push(+i); }
      return shuffle(sets.filter((s) => by[s.id]), rnd).map((s) => ({ id: s.id, qs: by[s.id].sort() }));
    }
    const pool = sets.filter((s) => mode === 'mix' || s.part === (mode === 'p3' ? 3 : 4));
    // 未学習のセットを先に、その後は解答回数の少ない順（同数はランダム）
    const sh = shuffle(pool, rnd);
    const n = (s) => (st.done[s.id] ? st.done[s.id].n : 0);
    sh.sort((a, b) => n(a) - n(b));
    return sh.map((s) => ({ id: s.id, qs: [0, 1, 2] }));
  }

  // answers: {qIndex: choiceIndex}; 結果を state に反映して返す
  function grade(set, qs, answers, st, isReview) {
    const res = qs.map((i) => ({ i, pick: answers[i], ok: answers[i] === set.qs[i].a }));
    const p = st.stats[set.part];
    for (const r of res) {
      p.n++; if (r.ok) p.c++;
      const k = qid(set.id, r.i), at = st.review.indexOf(k);
      if (r.ok && at >= 0) st.review.splice(at, 1);
      if (!r.ok && at < 0) st.review.push(k);
    }
    if (!isReview) {
      p.sets++;
      const d = st.done[set.id] || { n: 0, best: 0, last: 0 };
      const c = res.filter((r) => r.ok).length;
      d.n++; d.last = c; d.best = Math.max(d.best, c); d.t = Date.now();
      st.done[set.id] = d;
    }
    st.log.unshift({ id: set.id, t: Date.now(), c: res.filter((r) => r.ok).length, of: res.length, rv: !!isReview });
    st.log = st.log.slice(0, 50);
    return res;
  }
  const pct = (c, n) => (n ? Math.round((c / n) * 100) + '%' : '—');
  const api = { SPEEDS, FLAG, ACC, LET, qid, emptyState, normalize, shuffle, buildQueue, grade, pct };
  if (typeof module !== 'undefined') module.exports = api; else root.TL = api;
})(this);
