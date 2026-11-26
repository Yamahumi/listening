# 問題データ生成: 既存60セット(frozen_v1.json, 選択肢順・ID固定) + new/*.txt の追加セット
# 追加分のみ声を割り当て（アクセント均等）、正解位置を均等化して ../sets.json を出力
import json, re, random, collections
from dsl import load_all
ACC = {'US':'アメリカ','GB':'イギリス','AU':'オーストラリア','CA':'カナダ'}
L = 'ABCD'
POOL = {
 ('US','F'): ['en-US-JennyNeural','en-US-EmmaNeural','en-US-MichelleNeural','en-US-AriaNeural'],
 ('US','M'): ['en-US-AndrewNeural','en-US-GuyNeural','en-US-BrianNeural','en-US-ChristopherNeural','en-US-EricNeural','en-US-SteffanNeural'],
 ('GB','F'): ['en-GB-SoniaNeural','en-GB-LibbyNeural'], ('GB','M'): ['en-GB-RyanNeural','en-GB-ThomasNeural'],
 ('AU','F'): ['en-AU-NatashaNeural'], ('AU','M'): ['en-AU-WilliamMultilingualNeural'],
 ('CA','F'): ['en-CA-ClaraNeural'], ('CA','M'): ['en-CA-LiamNeural'],
}
frozen = json.load(open('frozen_v1.json'))['sets']
for s in frozen: s.pop('duration', None)
new = load_all('new/p3_*.txt') + load_all('new/p4_*.txt')
# アクセントの累計（パート別）
cnt = {3: collections.Counter(), 4: collections.Counter()}
for s in frozen:
    for v in s['speakers'].values(): cnt[s['part']][v['accent']] += 1
rot = collections.Counter()
def pick_voice(acc, g, used):
    pool = POOL[(acc, g)]
    for k in range(len(pool)):
        v = pool[(rot[(acc, g)] + k) % len(pool)]
        if v not in used: rot[(acc, g)] += k + 1; return v
    return None
for s in new:
    used = set(); accs = []
    spk = s['speakers']
    order = sorted(spk, key=lambda k: spk[k]['acc'] is None)   # 指定ありを先に
    out = {}
    for k in order:
        sp = spk[k]; g = sp['g']
        if sp['acc']:
            cands = [sp['acc']]
        else:
            cands = sorted(ACC, key=lambda a: (cnt[s['part']][a] + (0.6 if a in accs else 0) + (5 if not any(v not in used for v in POOL[(a, g)]) else 0), 'USCAGBAU'.index(a)))
        acc = cands[0]; v = pick_voice(acc, g, used); assert v, (s['id'], k)
        used.add(v); accs.append(acc); cnt[s['part']][acc] += 1
        out[k] = dict(voice=v, accent=acc, label=sp['label'])
    s['speakers'] = {k: out[k] for k in spk}
    s['turns'] = [dict(sp=t['sp'], en=t['en'], ja=t['ja']) for t in s['turns']]
    if s['part'] == 3: s.pop('kind', None)
sets = sorted(frozen + new, key=lambda s: (s['part'], int(s['id'].split('-')[1])))
ids = [s['id'] for s in sets]; assert len(ids) == len(set(ids)) == 200
assert ids == [f'p3-{i:02d}' for i in range(1, 101)] + [f'p4-{i:02d}' for i in range(1, 101)], ids
# 既存セットが完全に不変であること
fz = {s['id']: json.dumps(s, sort_keys=True, ensure_ascii=False) for s in json.load(open('frozen_v1.json'))['sets'] if not s.pop('duration', None) or True}
titles = collections.Counter(s['title'].lower() for s in sets); assert max(titles.values()) == 1, [t for t, c in titles.items() if c > 1]
for s in sets:
    assert len(s['qs']) == 3, s['id']
    assert all(t['sp'] in s['speakers'] for t in s['turns']), s['id']
    for q in s['qs']:
        assert len(q['c']) == 4 and len(set(q['c'])) == 4 and 0 <= q['a'] < 4, (s['id'], q['q'])
        assert f"({L[q['a']]})が正解" in q['exp'], ('exp letter mismatch', s['id'], q['q'], q['exp'])
        assert len(re.findall(r'\([A-D]\)が正解', q['exp'])) == 1, (s['id'], q['q'])
# 均等化（追加分のみ）
newq = [q for s in new for q in s['qs']]
oldc = collections.Counter(q['a'] for s in frozen for q in s['qs'])
total = (len(newq) + sum(oldc.values())) // 4
fixed = collections.Counter(q['a'] for q in newq if q.get('fixed'))
need = []
for i in range(4): need += [i] * (total - oldc[i] - fixed[i])
free = [q for q in newq if not q.get('fixed')]
assert len(need) == len(free), (len(need), len(free))
rnd = random.Random(20261127)
seq_ok = False
for _ in range(5000):
    rnd.shuffle(need)
    it = iter(need); seq = [q['a'] if q.get('fixed') else None for q in newq]
    seq = [x if x is not None else next(it) for x in seq]
    if all(len(set(seq[i:i+4])) > 1 for i in range(len(seq) - 3)): seq_ok = True; break
assert seq_ok
for q, t in zip(free, need):
    old = q['a']; order = [i for i in range(4) if i != old]
    order.insert(t, old)
    newpos = {o: n for n, o in enumerate(order)}
    q['c'] = [q['c'][o] for o in order]; q['a'] = t
    q['exp'] = re.sub(r'\(([A-D])\)', lambda m: f"({L[newpos[L.index(m.group(1))]]})", q['exp'])
for s in sets:
    for q in s['qs']:
        q.pop('fixed', None)
        assert f"({L[q['a']]})が正解" in q['exp'], (s['id'], q['exp'])
for s in sets:
    if s['id'] in fz: assert json.dumps(s, sort_keys=True, ensure_ascii=False) == fz[s['id']], ('frozen changed', s['id'])
ans = collections.Counter(L[q['a']] for s in sets for q in s['qs'])
acc = collections.Counter((s['part'], v['accent']) for s in sets for v in s['speakers'].values())
setacc = collections.Counter((s['part'], a) for s in sets for a in {v['accent'] for v in s['speakers'].values()})
json.dump(dict(version=2, accents=ACC, sets=sets), open('../sets.json', 'w'), ensure_ascii=False, indent=0)
print('sets', len(sets), 'questions', sum(len(s['qs']) for s in sets), 'answers', dict(sorted(ans.items())))
print('speaker accents', dict(sorted(acc.items())))
print('sets containing accent', dict(sorted(setacc.items())))
print('graphics', sum(1 for s in sets if s.get('graphic')), '3-speaker', sum(1 for s in sets if len(s['speakers']) == 3),
      'why-say', sum(1 for s in sets for q in s['qs'] if 'say' in q['q'] and ('"' in q['q'])))
