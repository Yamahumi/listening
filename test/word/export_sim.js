// node test/export_sim.js <in.xlsx> <out.xlsx> <expected.json> [問題数]
const fs = require('fs');
const XLSX = require('../../vendor/xlsx.full.min.js');
const JSZip = require('../../vendor/jszip.min.js');
const WQ = require('../../word/core.js');
(async () => {
  const [, , inp, out, exp, nStr] = process.argv;
  const orig = new Uint8Array(fs.readFileSync(inp));
  const { sheetName, words } = WQ.parseWorkbook(XLSX, orig);
  const n = parseInt(nStr || '60', 10);
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const before = WQ.learnDegree(words);
  for (let k = 0; k < n && WQ.learnDegree(words) > 0; k++) {
    const i = WQ.selectIndex(words, rnd());
    WQ.applyResult(words[i], WQ.isCorrect(rnd() < 0.6 ? words[i].meaning : 'x', words[i].meaning));
  }
  const bytes = await WQ.exportWorkbook(JSZip, orig, sheetName, words);
  fs.writeFileSync(out, bytes);
  fs.writeFileSync(exp, JSON.stringify(words));
  // 書き出したファイルを再読み込みして同じ値になるか（アプリ内の往復）
  const again = WQ.parseWorkbook(XLSX, bytes).words;
  for (let k = 0; k < words.length; k++) {
    if (again[k].status !== words[k].status || again[k].count !== words[k].count || again[k].row !== words[k].row) throw new Error('roundtrip mismatch row ' + words[k].row);
  }
  console.log(inp, '→', out, '学習度', Math.round(before), '→', Math.round(WQ.learnDegree(words)), 'roundtrip OK');
})().catch((e) => { console.error(e); process.exit(1); });
