"""書き出した xlsx を openpyxl で検証: D/E だけ変わり、他は全セル同一、グラフ等の部品はそのまま。"""
import sys, json, zipfile
from openpyxl import load_workbook
orig, new, exp = sys.argv[1:4]
W = json.load(open(exp, encoding='utf-8'))
a = load_workbook(orig); b = load_workbook(new)
ws_a, ws_b = a['単語帳'], b['単語帳']
exp_by_row = {w['row']: w for w in W}
changed = 0
for r in range(1, max(ws_a.max_row, ws_b.max_row) + 1):
    for c in range(1, max(ws_a.max_column, ws_b.max_column) + 1):
        va, vb = ws_a.cell(r, c).value, ws_b.cell(r, c).value
        col = ws_a.cell(r, c).column_letter
        if r in exp_by_row and col in 'DE':
            want = exp_by_row[r]['status' if col == 'D' else 'count']
            assert vb == want, (r, col, vb, want)
            assert ws_a.cell(r, c).style_id == ws_b.cell(r, c).style_id, ('style', r, col)
            changed += va != vb
        else:
            assert va == vb, ("単語帳", r, col, va, vb)
for name in a.sheetnames:
    if name == '単語帳': continue
    for row_a, row_b in zip(a[name].iter_rows(), b[name].iter_rows()):
        for x, y in zip(row_a, row_b): assert x.value == y.value, (name, x.coordinate, x.value, y.value)
assert a.sheetnames == b.sheetnames
za, zb = zipfile.ZipFile(orig), zipfile.ZipFile(new)
na, nb = sorted(za.namelist()), sorted(zb.namelist())
assert na == nb, (set(na) ^ set(nb))
diff = [n for n in na if za.read(n) != zb.read(n)]
charts = [n for n in nb if n.startswith('xl/charts/') or n.startswith('xl/drawings/')]
print('OK', new, '| 値が変わったD/Eセル', changed, '| 中身が変わった部品', diff, '| グラフ/図形部品', len(charts), charts)
print('   openpyxl が読むグラフ数:', {n: len(b[n]._charts) for n in b.sheetnames}, '(元:', {n: len(a[n]._charts) for n in a.sheetnames}, ')')
print('   calcPr:', zb.read('xl/workbook.xml').decode().split('<calcPr')[1].split('/>')[0])
# キャッシュ値（data_only）: G = D^2、H = G/ΣG
c = load_workbook(new, data_only=True)['単語帳']
g_ok = h_ok = 0
tot = sum(w['status'] ** 2 for w in W)
for w in W:
    r = w['row']; g = c['G%d' % r].value; h = c['H%d' % r].value
    if g is not None: assert abs(g - w['status'] ** 2) < 1e-9 * max(1, g), (r, g); g_ok += 1
    if h is not None: assert abs(h - w['status'] ** 2 / tot) < 1e-12, (r, h); h_ok += 1
print('   キャッシュ値 G 一致', g_ok, '件 / H 一致', h_ok, '件')
