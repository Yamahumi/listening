# 追加問題用の簡易フォーマットのパーサー
# === id | title | titleJa | (P3) W:F:女性, M:M:男性[:ACC]  /  (P4) kind | F or M[:ACC]
# X: English  /  > 和訳  /  G: caption | h1;h2 | r1a;r1b | ...
# Q: question | 設問訳   (Q!: 選択肢の順番を固定)  - choice（正解は末尾に *）  E: 解説
import re, glob
def parse_file(path):
    sets = []; cur = None; q = None
    for ln, raw in enumerate(open(path, encoding='utf-8'), 1):
        line = raw.rstrip('\n').strip()
        if not line or line.startswith('#'): continue
        try:
            if line.startswith('==='):
                parts = [p.strip() for p in line[3:].split('|')]
                sid = parts[0]
                if sid.startswith('p3'):
                    _, title, titleJa, spk = parts
                    speakers = {}
                    for s in spk.split(','):
                        f = s.strip().split(':')
                        speakers[f[0]] = dict(g=f[1], label=f[2], acc=(f[3] if len(f) > 3 else None))
                    cur = dict(id=sid, part=3, title=title, titleJa=titleJa, speakers=speakers, turns=[], qs=[], graphic=None)
                else:
                    _, kind, title, titleJa, g = parts
                    f = g.split(':')
                    cur = dict(id=sid, part=4, kind=kind, title=title, titleJa=titleJa,
                               speakers={'N': dict(g=f[0], label='話し手', acc=(f[1] if len(f) > 1 else None))}, turns=[], qs=[], graphic=None)
                sets.append(cur); q = None
            elif line.startswith('G:'):
                p = [x.strip() for x in line[2:].split('|')]
                cur['graphic'] = dict(caption=p[0], head=p[1].split(';'), rows=[r.split(';') for r in p[2:]])
            elif line.startswith('Q:') or line.startswith('Q!:'):
                fixed = line.startswith('Q!:'); body = line.split(':', 1)[1]
                en, ja = [x.strip() for x in body.split('|')]
                q = dict(q=en, qja=ja, c=[], a=None, exp=None, fixed=fixed); cur['qs'].append(q)
            elif line.startswith('- '):
                t = line[2:].strip()
                if t.endswith('*'): q['a'] = len(q['c']); t = t[:-1].strip()
                q['c'].append(t)
            elif line.startswith('E:'):
                q['exp'] = line[2:].strip()
            elif line.startswith('>'):
                cur['turns'][-1]['ja'] = line[1:].strip()
            else:
                m = re.match(r'^([A-Z][A-Z0-9]?):\s*(.+)$', line)
                if not m: raise ValueError('unknown line')
                sp, en = m.group(1), m.group(2)
                if sp not in cur['speakers']: raise ValueError('unknown speaker ' + sp)
                cur['turns'].append(dict(sp=sp, en=en, ja=None))
        except Exception as e:
            raise SystemExit(f'{path}:{ln}: {e}: {line[:60]}')
    for s in sets:
        assert s['turns'] and all(t['ja'] for t in s['turns']), ('missing ja', s['id'])
        assert len(s['qs']) == 3, ('qs', s['id'])
        for q in s['qs']:
            assert len(q['c']) == 4 and q['a'] is not None and q['exp'], ('q', s['id'], q['q'])
    return sets
def load_all(pattern):
    out = []
    for p in sorted(glob.glob(pattern)): out += parse_file(p)
    return out
