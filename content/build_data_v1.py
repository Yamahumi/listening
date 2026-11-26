# 問題データを結合・検証し、正解位置をA-Dで均等化して ../sets.json を出力
import json, re, random, collections, sys
from part3 import V, P3
from part3b import P3B
from part3c import P3C
from part4a import P4A
from part4b import P4B
from part4c import P4C
ACC = {'US':'アメリカ','GB':'イギリス','AU':'オーストラリア','CA':'カナダ'}
L = 'ABCD'
sets = []
for s in P3 + P3B + P3C:
    spk = {k: dict(voice=V[v], accent=v.split('_')[0], label=lab) for k, (v, lab) in s['speakers'].items()}
    turns = [dict(sp=t[0], en=t[1], ja=t[2]) for t in s['turns']]
    assert all(t['sp'] in spk for t in turns), s['id']
    sets.append(dict(id=s['id'], part=3, title=s['title'], titleJa=s['titleJa'], speakers=spk, turns=turns, qs=s['qs'], graphic=s.get('graphic')))
for s in P4A + P4B + P4C:
    assert len(s['turns']) == len(s['ja']), s['id']
    v = s['voice']
    spk = {'N': dict(voice=V[v], accent=v.split('_')[0], label='話し手')}
    turns = [dict(sp='N', en=e, ja=j) for e, j in zip(s['turns'], s['ja'])]
    sets.append(dict(id=s['id'], part=4, kind=s['kind'], title=s['title'], titleJa=s['titleJa'], speakers=spk, turns=turns, qs=s['qs'], graphic=s.get('graphic')))
ids = [s['id'] for s in sets]; assert len(ids) == len(set(ids))
allq = [q for s in sets for q in s['qs']]
for s in sets:
    assert len(s['qs']) == 3, s['id']
    for q in s['qs']:
        assert len(q['c']) == 4 and len(set(q['c'])) == 4 and 0 <= q['a'] < 4, (s['id'], q['q'])
        assert re.search(r'\([A-D]\)が正解', q['exp']), (s['id'], q['q'])
        assert f"({L[q['a']]})が正解" in q['exp'], ('exp letter mismatch', s['id'], q['q'])
# 均等化
N = len(allq); per = N // 4
fixed = collections.Counter(q['a'] for q in allq if q.get('fixed'))
need = []
for i in range(4): need += [i] * (per - fixed[i])
free = [q for q in allq if not q.get('fixed')]
need += list(range(4))[: len(free) - len(need)]
rnd = random.Random(20261126)
for _ in range(1000):
    rnd.shuffle(need)
    # 同じ位置が4問以上続かないように
    ok = all(len(set(need[i:i+4])) > 1 for i in range(len(need) - 3))
    if ok: break
for q, t in zip(free, need):
    old = q['a']; order = [i for i in range(4) if i != old]
    order.insert(t, old)            # 新しい並び（旧インデックス）
    newpos = {o: n for n, o in enumerate(order)}
    q['c'] = [q['c'][o] for o in order]; q['a'] = t
    q['exp'] = re.sub(r'\(([A-D])\)', lambda m: f"({L[newpos[L.index(m.group(1))]]})", q['exp'])
for q in allq:
    q.pop('fixed', None)
    assert f"({L[q['a']]})が正解" in q['exp']
cnt = collections.Counter(L[q['a']] for q in allq)
acc = collections.Counter(); accset = collections.Counter()
for s in sets:
    for k in s['speakers'].values(): acc[(s['part'], k['accent'])] += 1
json.dump(dict(version=1, accents=ACC, sets=sets), open('../sets.json', 'w'), ensure_ascii=False, indent=0)
print('sets', len(sets), 'questions', N, 'answers', dict(sorted(cnt.items())))
print('speaker accents', dict(sorted(acc.items())))
