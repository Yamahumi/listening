// node test/logic.test.js : データ整合性とロジックの確認
const fs = require('fs'), path = require('path'), assert = require('assert');
const TL = require('../core.js');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'sets.json'), 'utf8'));
const S = D.sets;
assert.strictEqual(S.filter((s) => s.part === 3).length, 100); assert.strictEqual(S.filter((s) => s.part === 4).length, 100);
assert.strictEqual(S.reduce((n, s) => n + s.qs.length, 0), 600);
const cnt = { 0: 0, 1: 0, 2: 0, 3: 0 }; const acc = {};
for (const s of S) {
  assert(fs.existsSync(path.join(__dirname, '..', 'audio', s.id + '.mp3')), s.id);
  assert(s.duration > 20 && s.duration < 70, s.id + ' duration ' + s.duration);
  for (const q of s.qs) { cnt[q.a]++; assert(q.exp.includes('(' + TL.LET[q.a] + ')が正解'), s.id); assert.strictEqual(q.c.length, 4); }
  for (const t of s.turns) assert(s.speakers[t.sp] && t.en && t.ja, s.id);
  const vs = Object.values(s.speakers).map((k) => k.voice); assert.strictEqual(new Set(vs).size, vs.length, s.id + ' voices distinct');
  for (const k of Object.values(s.speakers)) acc[k.accent] = (acc[k.accent] || 0) + 1;
}
console.log('answer distribution', cnt, 'accents(speakers)', acc);
let r = 1; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
let st = TL.emptyState();
let q = TL.buildQueue(S, st, 'p3', rnd); assert.strictEqual(q.length, 100); assert(q.every((x) => BY(x.id).part === 3));
function BY(id) { return S.find((s) => s.id === id); }
const s1 = BY(q[0].id);
// 1問目だけ正解、2,3問目を不正解
const ans = { 0: s1.qs[0].a, 1: (s1.qs[1].a + 1) % 4, 2: (s1.qs[2].a + 1) % 4 };
const res = TL.grade(s1, [0, 1, 2], ans, st, false);
assert.deepStrictEqual(res.map((x) => x.ok), [true, false, false]);
assert.deepStrictEqual(st.review, [s1.id + '#1', s1.id + '#2']);
assert.strictEqual(st.stats[3].n, 3); assert.strictEqual(st.stats[3].c, 1); assert.strictEqual(st.done[s1.id].n, 1);
// 解答済みのセットは後回し
q = TL.buildQueue(S, st, 'p3', rnd); assert.strictEqual(q[q.length - 1].id, s1.id);
// 復習: 間違えた2問だけ出題 → 1問正解で1問だけ残る
const rq = TL.buildQueue(S, st, 'review', rnd); assert.deepStrictEqual(rq, [{ id: s1.id, qs: [1, 2] }]);
TL.grade(s1, [1, 2], { 1: s1.qs[1].a, 2: (s1.qs[2].a + 2) % 4 }, st, true);
assert.deepStrictEqual(st.review, [s1.id + '#2']); assert.strictEqual(st.done[s1.id].n, 1, 'review does not count as set attempt');
TL.grade(s1, [2], { 2: s1.qs[2].a }, st, true); assert.deepStrictEqual(st.review, []);
assert.strictEqual(TL.buildQueue(S, st, 'review').length, 0);
assert.strictEqual(TL.buildQueue(S, st, 'mix').length, 200);
for (const L of [0, 1, 2, 3]) assert.strictEqual(cnt[L], 150, 'answers balanced');
// 既存セットの ID・問題・選択肢順が変わっていないこと（復習リスト・成績の互換性）
const F = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'content', 'frozen_v1.json'), 'utf8')).sets;
for (const f of F) { const s = BY(f.id); assert(s, f.id); assert.deepStrictEqual(s.qs, f.qs, f.id + ' qs'); assert.deepStrictEqual(s.turns, f.turns, f.id); }
assert.strictEqual(TL.buildQueue(S, st, 'one:p4-07')[0].id, 'p4-07');
const n = TL.normalize({ settings: { rate: 3 } }); assert.strictEqual(n.settings.rate, 1.0);
console.log('logic tests OK');
