"""EKODI 행사 쇼츠(EVENT-SHORTS-001) · 청계면상인회 일정표에 공개된 행사가 7일 안으로 다가오면 안내 쇼츠를 행사마다 한 편만 만든다.
사용: python -I event_shorts.py --schedule a.json b.json --manifest manifest.json [--count] [--packs P --font F --portrait J --out out]
행사·축제·교육(여러 회차는 1회만)·총회만 대상이고 일반 회의·모집·설문은 만들지 않는다. 화면 모양은 라이브 핵심 쇼츠(live_core.py)와 같다."""
import argparse, datetime, json, os, re, sys, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

SITE, DAYS_BEFORE, WEEK = 'cgma', 7, '월화수목금토일'
KST = datetime.timezone(datetime.timedelta(hours=9))
TEST_TITLE = re.compile(r'테스트|시험용|리허설|\btest\b', re.I)

def wanted(e):
  title, kind = e.get('title') or '', e.get('category')
  if TEST_TITLE.search(title): return False
  if str(e.get('id', '')).startswith('education:'): return str(e['id']).endswith('-1')
  return kind in ('행사', '축제', '교육') or (kind == '회의' and '총회' in title)

def key_of(e): return f"{SITE}-event-{e['startDate']}-e{zlib.crc32(str(e['id']).encode())}"

def upcoming(schedules, manifest, today):
  known = {i['key'] for i in manifest.get('items', []) + manifest.get('skipped', [])}; found = {}
  for data in schedules:
    for e in (data.get('items') or []) + (data.get('upcoming') or []):
      try: start = datetime.date.fromisoformat(e['startDate'])
      except (KeyError, TypeError, ValueError): continue
      if wanted(e) and 0 <= (start - today).days <= DAYS_BEFORE and key_of(e) not in known: found[key_of(e)] = e
  return [found[k] for k in sorted(found)]

def when(e, year=False):
  a, b = (datetime.date.fromisoformat(e[k]) for k in ('startDate', 'endDate')); text = lambda d: f'{d.month}월 {d.day}일({WEEK[d.weekday()]})'
  return (f'{a.year}년 ' if year else '') + text(a) + (f' ~ {text(b)}' if b != a else '')

def clock(e): return ' ~ '.join(t for t in (e.get('startTime'), e.get('endTime')) if t)

def plain_title(e): return re.sub(r'\s*1회$', '', e['title']) if str(e['id']).startswith('education:') else e['title']

def summary(e, private):
  """설명에서 짧고 공개해도 되는 문장만 최대 두 줄."""
  lines = [l.strip(' ·') for part in (e.get('description') or '').split('\n') for l in re.split(r'(?<=[.!?])\s+', part)]
  return [l for l in lines if 6 <= len(l) <= 70 and not private.search(l) and 'http' not in l][:2]

def make(e, pack, font, portrait, out):
  import subprocess
  from PIL import ImageDraw
  import live_core as core
  cards = core.Cards(SITE, font, portrait); s = cards.s; title = plain_title(e); start = datetime.date.fromisoformat(e['startDate']); tmp = os.path.join(out, 'work')
  def page(label, rows):
    im = core.vertical(s['dark'], s['mid']); d = ImageDraw.Draw(im); d.text((core.W / 2, 330), label, font=cards.font(52), fill=s['accent'], anchor='ma'); d.rectangle([core.W / 2 - 60, 415, core.W / 2 + 60, 421], fill=s['accent']); y = 520
    for text, size in rows: y = cards.text(d, text, y, size, 'white', 4) + 60
    d.text((core.W / 2, 1400), f"{s['name']} · {s['home']}", font=cards.font(42), fill=s['accent'], anchor='ma'); return im
  rows = [(when(e), 84)] + ([(clock(e), 84)] if clock(e) else []) + ([(e['place'], 66)] if e.get('place') and not core.PRIVATE.search(e['place']) else [])
  notes = summary(e, core.PRIVATE); scenes = [(cards.intro(title, start, f'{when(e)} 행사 안내'), 3.2), (page('언제 · 어디서', rows), 4.6)]
  if notes: scenes.append((page('이런 행사입니다', [(n, 62) for n in notes]), 5.2))
  scenes.append((cards.outro(), 4.0)); parts = []; rel = f"{SITE}/{key_of(e)[len(SITE) + 7:].replace('e', '')}.mp4"; os.makedirs(os.path.join(out, SITE), exist_ok=True)
  try:
    for n, (im, sec) in enumerate(scenes): parts.append(f'{tmp}{n}.mp4'); core.still(im, sec, parts[-1])
    parts.append(tmp + '.wav'); core.ambient(parts[-1]); graph, last, at = [], '0:v', 0
    for n in range(1, len(scenes)): at += scenes[n - 1][1] - core.FADE; graph.append(f'[{last}][{n}:v]xfade=transition=fade:duration={core.FADE}:offset={at:.2f}[x{n}]'); last = f'x{n}'
    total = at + scenes[-1][1]; graph.append(f'[{len(scenes)}:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=out:st={total - 1:.2f}:d=1[a]')
    core.run(['ffmpeg', '-v', 'error', '-y', *[x for p in parts for x in ('-i', p)], '-filter_complex', ';'.join(graph), '-map', f'[{last}]', '-map', '[a]', '-t', f'{total:.2f}', '-r', str(core.FPS), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', os.path.join(out, rel)])
  finally:
    for p in parts:
      if os.path.exists(p): os.remove(p)
  link = e.get('link') or ''; link = link if re.match(r'https://(cgma\.or\.kr|ekodi\.kr)/', link) else s['link']; tail = f" · {when(e)} | {s['name']}"
  facts = [f'일시: {when(e, True)} {clock(e)}'.strip()] + ([f"장소: {e['place']}"] if len(rows) > 1 and rows[-1][0] == e.get('place') else [])
  return {'site': SITE, 'key': key_of(e), 'date': e['startDate'], 'file': rel, 'live': True, 'eventUntil': e['endDate'], 'title': title[:95 - len(tail)] + tail,
          'caption': '\n'.join([title, *facts, *notes, '', '자세한 내용은 청계면상인회 홈페이지에서 확인하세요.', s['link'], pack['hashtags']])[:1900], 'linkUrl': link}

def main():
  ap = argparse.ArgumentParser(); ap.add_argument('--schedule', nargs='+', required=True); ap.add_argument('--manifest', required=True); ap.add_argument('--count', action='store_true')
  for k in ('packs', 'font', 'portrait', 'out'): ap.add_argument('--' + k)
  a = ap.parse_args()
  def load(p):
    try: return json.load(open(p, encoding='utf-8'))
    except (OSError, ValueError): return {}
  todo = upcoming([load(p) for p in a.schedule], load(a.manifest), datetime.datetime.now(KST).date())
  if a.count: print(len(todo)); return
  os.makedirs(a.out, exist_ok=True); pack = load(a.packs)[SITE]; made, errors = [], 0
  for e in todo[:3]:
    try: made.append(make(e, pack, a.font, a.portrait, a.out)); print('made', made[-1]['file'])
    except Exception as x: errors += 1; print('failed', type(x).__name__)
  json.dump(made, open(os.path.join(a.out, 'made.json'), 'w', encoding='utf-8'), ensure_ascii=False)
  json.dump({'changed': bool(made), 'errors': errors}, open(os.path.join(a.out, 'result.json'), 'w'))

if __name__ == '__main__': main()
