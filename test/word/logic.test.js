// node test/logic.test.js <pytrace.json> <E_to_J.xlsx>
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const XLSX = require('../../vendor/xlsx.full.min.js');
const WQ = require('../../word/core.js');
const [, , tracePath, xlsxPath] = process.argv;
const T = JSON.parse(fs.readFileSync(tracePath, 'utf8'));
let pass = 0;
function ok(name, fn) { fn(); pass++; console.log('  ✓ ' + name); }

console.log('採点・状態更新の単体テスト');
ok('正解: 30 → 20、Count +1', () => {
  const w = { status: 30, count: 0 }; const c = WQ.applyResult(w, true);
  assert.strictEqual(c.before, 30); assert.strictEqual(w.status, 20); assert.strictEqual(w.count, 1);
});
ok('不正解: 30 → 60、Count +1', () => {
  const w = { status: 30, count: 5 }; WQ.applyResult(w, false);
  assert.strictEqual(w.status, 60); assert.strictEqual(w.count, 6);
});
ok('正解で 1.5 → 1.0（<=1）なら 0', () => { const w = { status: 1.5, count: 0 }; WQ.applyResult(w, true); assert.strictEqual(w.status, 0); });
ok('正解で 1.6 → 1.0666…（>1）なら残る', () => { const w = { status: 1.6, count: 0 }; WQ.applyResult(w, true); assert.strictEqual(w.status, 1.6 / 1.5); });
ok('Python と同じ浮動小数: 30/1.5/1.5 = 13.333333333333334', () => {
  const w = { status: 30, count: 0 }; WQ.applyResult(w, true); WQ.applyResult(w, true);
  assert.strictEqual(w.status, 13.333333333333334);
});
ok('Count が空(null)でも 1 になる（.py はエラー）', () => { const w = { status: 2, count: null }; WQ.applyResult(w, false); assert.strictEqual(w.count, 1); });
ok('状態0の単語を不正解にしても0のまま（0×2）', () => { const w = { status: 0, count: 0 }; WQ.applyResult(w, false); assert.strictEqual(w.status, 0); });
ok('完全一致のみ正解', () => {
  assert.ok(WQ.isCorrect('食事をする', '食事をする'));
  assert.ok(!WQ.isCorrect('食事する', '食事をする'));
  assert.ok(!WQ.isCorrect('監督者', '監督'));
});
ok('〜(U+301C) と ～(U+FF5E) を同一視', () => {
  assert.ok(WQ.isCorrect('いまや\u301Cなので', 'いまや\uFF5Eなので'));
  assert.ok(WQ.isCorrect('いまや\uFF5Eなので', 'いまや\u301Cなので'));
});
ok('前後の空白は無視', () => assert.ok(WQ.isCorrect(' 果樹園　', '果樹園')));
ok('学習度 = 状態の2乗和', () => assert.strictEqual(WQ.learnDegree([{ status: 30 }, { status: 0 }, { status: 2 }]), 904));
ok('選出: r の累積で決まる・状態0は選ばれない', () => {
  const L = [{ status: 0 }, { status: 3 }, { status: 0 }, { status: 4 }]; // 重み 0,9,0,16 合計25
  assert.strictEqual(WQ.selectIndex(L, 0), 1);
  assert.strictEqual(WQ.selectIndex(L, 9 / 25), 1);
  assert.strictEqual(WQ.selectIndex(L, 0.37), 3);
  assert.strictEqual(WQ.selectIndex(L, 0.999999), 3);
  assert.strictEqual(WQ.selectIndex([{ status: 0 }], 0.5), -1);
});
ok('選出確率が状態²に比例（10万回）', () => {
  const L = [{ status: 1.2 }, { status: 2 }, { status: 4 }]; const n = [0, 0, 0];
  for (let k = 0; k < 100000; k++) n[WQ.selectIndex(L)]++;
  const tot = 1.44 + 4 + 16;
  [1.44, 4, 16].forEach((w, i) => assert.ok(Math.abs(n[i] / 100000 - w / tot) < 0.01));
});
ok('表示: round(x,1) / {:.0f}', () => {
  assert.strictEqual(WQ.fmtStatus(13.333333333333334), '13.3'); assert.strictEqual(WQ.fmtStatus(0), '0');
  assert.strictEqual(WQ.fmtStatus(20), '20.0'); assert.strictEqual(WQ.fmtLearn(108877.7), '108878');
});

console.log('実ファイル読み込みと .py 本体との照合');
const parsed = WQ.parseWorkbook(XLSX, new Uint8Array(fs.readFileSync(xlsxPath)));
ok('単語帳シートを .py と同じ行・同じ値で読む（' + parsed.words.length + ' 語）', () => {
  assert.strictEqual(parsed.sheetName, '単語帳');
  assert.strictEqual(parsed.words.length, T.initial.length);
  T.initial.forEach((p, k) => {
    const w = parsed.words[k];
    assert.deepStrictEqual([w.word, w.meaning, w.status, w.count], [p[0], p[1] == null ? '' : String(p[1]), p[2], p[3]]);
  });
});

function replay(words, trace) {
  for (const step of trace) {
    if (step.end) {
      assert.strictEqual(WQ.learnDegree(words), 0, 'end の時点で学習度0');
      return 'end';
    }
    const i = WQ.selectIndex(words, step.r);
    assert.strictEqual(i, step.i, '選出番号が一致');
    const ans = step.ok ? words[i].meaning : '__wrong__';
    WQ.applyResult(words[i], WQ.isCorrect(ans, words[i].meaning));
    assert.strictEqual(words[i].status, step.status, '状態値が完全一致');
    assert.strictEqual(words[i].count, step.count, 'Count が一致');
    assert.ok(Math.abs(WQ.learnDegree(words) - step.learn) <= 1e-9 * Math.max(1, step.learn), '学習度が一致');
  }
  return 'steps';
}
ok('.py 本体を同じ乱数・同じ解答で 3000 問 → 選出・状態・Count・学習度が毎問一致', () => {
  const words = JSON.parse(JSON.stringify(parsed.words));
  assert.strictEqual(replay(words, T.trace1), 'steps');
});
ok('5語で全単語の状態が0になるまで（' + (T.trace2.length - 1) + ' 問）→ .py と同じ問で終了', () => {
  const words = T.small_initial.map((p) => ({ word: p[0], meaning: String(p[1]), status: p[2], count: p[3] }));
  assert.strictEqual(replay(words, T.trace2), 'end');
});
ok('聞き取り4択: 4つとも異なる意味・正解は1つ・〜/～違いの同義は除外・毎回引き直し', () => {
  const words = JSON.parse(JSON.stringify(parsed.words));
  const N = (s) => WQ.normalizeAnswer(s);
  const sets = new Set();
  for (let rep = 0; rep < 300; rep++) {
    const i = rep % words.length; const { choices, answer } = WQ.makeChoices(words, i);
    assert.strictEqual(choices.length, 4); assert.strictEqual(choices[answer], words[i].meaning);
    assert.strictEqual(new Set(choices.map(N)).size, 4, '重複なし');
    assert.strictEqual(choices.filter((c) => N(c) === N(words[i].meaning)).length, 1, '正解と同じ意味の誤答なし');
    if (i === 0) sets.add(choices.slice().sort().join('|'));
  }
  assert.ok(sets.size > 1, '同じ単語でも誤答が毎回変わる');
  const tiny = [{ word: 'a', meaning: '～する', status: 1, count: 0 }, { word: 'b', meaning: '〜する', status: 1, count: 0 }, { word: 'c', meaning: '猫', status: 1, count: 0 }, { word: 'd', meaning: '犬', status: 1, count: 0 }, { word: 'e', meaning: '猫', status: 1, count: 0 }];
  for (let k = 0; k < 50; k++) { const r = WQ.makeChoices(tiny, 0); assert.deepStrictEqual(r.choices.slice().sort(), ['～する', '犬', '猫'].sort(), '同義・重複を除いた残りのみ'); }
  const r = Array.from({ length: 400 }, () => WQ.makeChoices(words, 5).answer); for (const L of [0, 1, 2, 3]) assert.ok(r.includes(L), '正解位置がばらける');
});
console.log('合計 ' + pass + ' 件 OK');
