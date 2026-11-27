"""wordquize_v12.0.py の関数そのもの（select / vocab_study / sumsquare）を ast で取り出し、
乱数と入力を台本化して実行したトレースを JSON に出力する。"""
import ast, json, random, sys, builtins
from openpyxl import load_workbook
PY, XLSX, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
src = open(PY, encoding='utf-8').read()
tree = ast.parse(src)
mod = ast.Module(body=[n for n in tree.body if isinstance(n, (ast.Import, ast.ImportFrom, ast.FunctionDef))], type_ignores=[])
ns = {}
exec(compile(mod, PY, 'exec'), ns)
ns['time'].sleep = lambda s: None

# .py と同じ読み込み
ws = load_workbook(XLSX).active
wl = []
for row in range(2, ws.max_row + 1):
    word = ws['B' + str(row)].value; status = ws['D' + str(row)].value
    if word is None or not isinstance(status, (int, float)): continue
    wl.append([word, ws['C'+str(row)].value, status, ws['E'+str(row)].value] + [ws[c+str(row)].value for c in 'FGHIJ'])
initial = [[w[0], w[1], w[2], w[3]] for w in wl]

def run(wl, steps, seed, p_correct):
    rng = random.Random(seed)
    trace = []; script = {}
    orig_select = ns['select']
    def sel(lst):
        r = rng.random(); script['r'] = r
        ns['random'].random = lambda: r
        i = orig_select(lst); script['i'] = i; return i
    ns['select'] = sel
    def fake_input(prompt=''):
        ok = rng.random() < p_correct; script['ok'] = ok
        return wl[script['i']][1] if ok else '__wrong__'
    builtins_input = builtins.input; builtins.input = fake_input
    try:
        for _ in range(steps):
            if ns['sumsquare'](wl) == 0: trace.append({'end': 'all_learned_before'}); break
            ns['vocab_study'](wl)
            i = script['i']
            trace.append({'r': script['r'], 'ok': script['ok'], 'i': i, 'status': wl[i][2], 'count': wl[i][3], 'learn': ns['sumsquare'](wl)})
            if ns['sumsquare'](wl) == 0: trace.append({'end': 'all_learned_after'}); break
    finally:
        builtins.input = builtins_input; ns['select'] = orig_select
    return trace

import copy
t1 = run(copy.deepcopy(wl), 3000, 1, 0.7)
small = [copy.deepcopy(w) for w in wl if w[2] > 0][:5]
t2 = run(small, 1000, 2, 0.95)
json.dump({'initial': initial, 'trace1': t1,
           'small_initial': [[w[0], w[1], w[2], w[3]] for w in [copy.deepcopy(x) for x in wl if x[2] > 0][:5]],
           'trace2': t2}, open(OUT, 'w'), ensure_ascii=False)
print('python trace', len(t1), len(t2), t2[-1])
