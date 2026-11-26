# 音声生成: edge-tts で発話ごとに生成 → 長さ検証（短すぎれば再生成）→ ffmpeg で無音を挟んで結合（48kbps mono）
import re, json, hashlib, subprocess, os, sys, concurrent.futures as cf
ROOT = os.path.dirname(os.path.abspath(__file__)); SEG = os.path.join(ROOT, 'seg'); OUT = os.path.join(ROOT, '..', 'audio')
os.makedirs(SEG, exist_ok=True); os.makedirs(OUT, exist_ok=True)
RATES = {k: (v if v <= -3 else 0) for k, v in json.load(open(os.path.join(ROOT, 'rates.json'))).items()}
data = json.load(open(os.path.join(ROOT, '..', 'sets.json')))
def dur(p):
    try: return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p], stderr=subprocess.DEVNULL).decode().strip() or 0)
    except Exception: return 0.0
def norm(x): return re.sub(r"[^a-z0-9]+", ' ', x.lower()).split()
def complete(p, text):
    # 字幕の最後の単語列が原文の末尾と一致すること（途中切れ検出）
    v = p[:-4] + '.vtt'
    if not os.path.exists(v): return False
    said = norm(' '.join(l for l in open(v).read().splitlines() if l and '-->' not in l and not l.strip().isdigit() and l != 'WEBVTT'))
    want = norm(text)
    return len(said) >= len(want) * 0.9 and said[-3:] == want[-3:]
def seg(voice, text):
    rate = RATES.get(voice, 0)
    h = hashlib.sha1((voice + '|' + str(rate) + '|' + text).encode()).hexdigest()[:16]
    p = os.path.join(SEG, h + '.mp3'); words = len(text.split()); minimum = words * 0.22
    for attempt in range(6):
        if os.path.exists(p) and dur(p) >= minimum and complete(p, text): return p, dur(p), words
        try: subprocess.run(['edge-tts','--voice',voice,f'--rate={rate:+d}%','--text',text,'--write-media',p+'.tmp','--write-subtitles',p[:-4]+'.vtt'], check=False, capture_output=True, timeout=120)
        except subprocess.TimeoutExpired: pass
        if os.path.exists(p+'.tmp'): os.replace(p+'.tmp', p)
        import time; time.sleep(1 + attempt * 2)
    raise RuntimeError(f'short/failed segment: {voice} {text[:40]} dur={dur(p) if os.path.exists(p) else None}')
jobs = [(s['speakers'][t['sp']]['voice'], t['en']) for s in data['sets'] for t in s['turns']]
with cf.ThreadPoolExecutor(4) as ex:
    res = dict(zip(jobs, ex.map(lambda j: seg(*j), jobs)))
# 前後の無音を測定（-45dB 未満が 0.05 秒以上続く区間）。P3 はこれを削って話者間の間を短くする
TRIMF = os.path.join(SEG, 'trim.json'); TRIM = json.load(open(TRIMF)) if os.path.exists(TRIMF) else {}
def edges(p):
    k = os.path.basename(p)
    if k not in TRIM:
        d = dur(p); o = subprocess.run(['ffmpeg','-i',p,'-af','silencedetect=n=-45dB:d=0.05','-f','null','-'], capture_output=True, text=True).stderr
        st = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', o)]; en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', o)]
        lead = en[0] if st and st[0] < 0.01 and en else 0.0
        tail = (d - st[-1]) if st and (len(en) < len(st) or abs(en[-1] - d) < 0.03) else 0.0
        TRIM[k] = [round(lead, 3), round(tail, 3), d]
    return TRIM[k]
KEEP_LEAD, KEEP_TAIL, P3GAP = 0.05, 0.10, 0.25   # 話者間の実効無音 ≈ 0.10+0.25+0.05 = 0.40 秒
with cf.ThreadPoolExecutor(8) as ex: list(ex.map(lambda r: edges(r[0]), set(res.values())))
json.dump(TRIM, open(TRIMF, 'w'))
old_gaps = []; new_gaps = []
report = []
for s in data['sets']:
    p3 = s['part'] == 3
    gap = P3GAP if p3 else 0.45
    parts = [res[(s['speakers'][t['sp']]['voice'], t['en'])] for t in s['turns']]
    out = os.path.join(OUT, s['id'] + '.mp3')
    if p3:
        E = [edges(p) for p, _, _ in parts]
        for a, b in zip(E, E[1:]):
            old_gaps.append(a[1] + 0.55 + b[0]); new_gaps.append(min(a[1], KEEP_TAIL) + gap + min(b[0], KEEP_LEAD))
    elif os.path.exists(out) and '--force' not in sys.argv:
        s['duration'] = round(dur(out), 1); continue      # 既存の Part 4 音声はそのまま
    inputs = []; filt = []; n = 0; trimmed = 0.0
    inputs += ['-f','lavfi','-t','0.4','-i','anullsrc=r=24000:cl=mono']; filt.append(f'[{n}:a]'); n += 1
    pre = []
    for i, (p, d, w) in enumerate(parts):
        inputs += ['-i', p]
        if p3:
            lead, tail, dd = edges(p); a0 = max(0.0, lead - KEEP_LEAD); a1 = dd - max(0.0, tail - KEEP_TAIL)
            pre.append(f'[{n}:a]atrim=start={a0:.3f}:end={a1:.3f},asetpts=PTS-STARTPTS[t{n}];'); filt.append(f'[t{n}]'); trimmed += dd - (a1 - a0)
        else:
            filt.append(f'[{n}:a]')
        n += 1
        inputs += ['-f','lavfi','-t', str(gap if i < len(parts)-1 else 0.6), '-i','anullsrc=r=24000:cl=mono']; filt.append(f'[{n}:a]'); n += 1
    fc = ''.join(pre) + ''.join(filt) + f'concat=n={n}:v=0:a=1,aresample=24000,aformat=channel_layouts=mono[o]'
    subprocess.run(['ffmpeg','-y','-loglevel','error',*inputs,'-filter_complex',fc,'-map','[o]','-ac','1','-b:a','48k','-ar','24000',out], check=True)
    total = dur(out); expect = sum(d for _, d, _ in parts) + 0.4 + 0.6 + gap*(len(parts)-1) - trimmed
    words = sum(w for _, _, w in parts)
    s['duration'] = round(total, 1)
    report.append((s['id'], round(total,1), round(expect,1), words, round(words/total*60)))
    assert abs(total - expect) < 1.0, (s['id'], total, expect)
json.dump(data, open(os.path.join(ROOT, '..', 'sets.json'), 'w'), ensure_ascii=False, indent=0)
for r in report: print(*r)
if old_gaps:
    import statistics as S
    print('P3 speaker gap old: mean %.2f median %.2f (min %.2f max %.2f)' % (S.mean(old_gaps), S.median(old_gaps), min(old_gaps), max(old_gaps)))
    print('P3 speaker gap new: mean %.2f median %.2f (min %.2f max %.2f)' % (S.mean(new_gaps), S.median(new_gaps), min(new_gaps), max(new_gaps)))

