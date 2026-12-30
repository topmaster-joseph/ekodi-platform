"""EKODI 주일예배 쇼츠(WORSHIP-SHORTS-001) · 유튜브 예배 영상의 제목·날짜로 그 주일의 공개 말씀나눔 원고를 찾아 30초 이내 쇼츠를 한 편 만든다.
유튜브에서 영상을 내려받지 않는다(약관). 화면 글은 교회 홈페이지에 공개된 원고의 문장을 그대로 옮긴 것이고 새 문장을 지어내지 않는다.
사용: python -I worship_shorts.py --feed feed.json --weekly weekly.json --manifest manifest.json [--want 날짜|유튜브주소] [--count] [--font F --serif S --portrait J --out out]
낭독은 매일묵상과 같은 에코디 AI 음성(config/devotion-shorts-voice.json, 2026-12-30 소유자 승인)이며, 음성을 쓸 수 없으면 배경음만 넣는다.
녹화본으로 만든 라이브 쇼츠가 이미 있는 주일은 건너뛴다. 영상이 아직 없으면 월요일 정오까지 기다렸다가 원고 화면으로 연결한다."""
import argparse, datetime, html, json, os, re, sys, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

SITE, NAME, BASE = 'ekodi-church', '에코디교회', 'https://ekodi.kr/ekodichurch/worship'
KST = datetime.timezone(datetime.timedelta(hours=9))
LOOK_BACK = 7
NOT_WORSHIP = re.compile(r'매일묵상|핵심 \d+초|Shorts', re.I)
VIDEO_ID = re.compile(r'(?:v=|youtu\.be/|/live/|/shorts/|/embed/)([A-Za-z0-9_-]{11})')

def key_of(day): return f'{SITE}-worship-{day.isoformat()}'

def title_day(title):
  """영상 제목 속 날짜: '261220', '2026.12.20', '2026년 12월 20일'."""
  m = re.search(r'(?<!\d)20(\d\d)\s*[.년-]\s*(\d{1,2})\s*[.월-]\s*(\d{1,2})(?!\d)', title) or re.search(r'(?<!\d)(2\d)(\d\d)(\d\d)(?!\d)', title)
  try: return datetime.date(2000 + int(m[1]), int(m[2]), int(m[3])) if m else None
  except ValueError: return None

def videos(feed):
  """주일예배로 보이는 영상: {주일 날짜: 주소}. 같은 날이 여럿이면 가장 최근 것."""
  found = {}
  for p in sorted(feed.get('posts') or [], key=lambda p: p.get('publishedAt') or ''):
    day = title_day(p.get('title') or '')
    if day and day.weekday() == 6 and not NOT_WORSHIP.search(p['title']): found[day] = p['url']
  return found

def targets(feed, weekly, manifest, now, want=''):
  """만들 (주일, 영상 주소 또는 '') 목록."""
  published = {datetime.date.fromisoformat(s['date']) for s in weekly.get('services') or [] if s.get('status') in ('published', 'archived')}; seen = videos(feed)
  if want:
    m = VIDEO_ID.search(want); day = None
    if m: day = next((d for d, url in seen.items() if m[1] in url), None)
    elif re.fullmatch(r'\d{4}-\d{2}-\d{2}', want): day = datetime.date.fromisoformat(want)
    if not day or day not in published: raise SystemExit('그 영상이나 날짜에 맞는 공개 말씀나눔 원고를 찾지 못했습니다')
    if (now.date() - day).days > 13: raise SystemExit('보관 기간(14일)이 지난 예배입니다')
    days = [day]
  else: days = sorted(d for d in published if d.weekday() == 6 and 0 <= (now.date() - d).days <= LOOK_BACK)[-1:]
  entries = manifest.get('items', []) + manifest.get('skipped', []); done = {i['key'] for i in entries}
  live = {i['date'] for i in manifest.get('items', []) if i['key'].startswith(f'live-{SITE}-')}; out = []
  for d in days:
    if not want and (key_of(d) in done or d.isoformat() in live): continue   # 직접 지정하면 다시 만든다(이미 올린 영상은 또 올리지 않는다)
    due = datetime.datetime.combine(d + datetime.timedelta(days=1), datetime.time(12), KST)
    if d in seen or want or now >= due: out.append((d, seen.get(d, '')))
  return out

def sections(page):
  text = lambda s: re.sub(r'[ \t]+', ' ', html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<br\s*/?>', '\n', s)))).strip()
  head = {k: (re.search(p, page) or [None, ''])[1].strip() for k, p in {'title': r'<p>말씀 제목:\s*([^<]+)', 'passage': r'<p>공통본문:\s*([^<(·]+)', 'preacher': r'<p>말씀나눔:\s*([^<]+)'}.items()}
  body = {}
  for part in re.split(r'<h2[^>]*>', page)[1:]:
    name, _, rest = part.partition('</h2>'); body[text(name).split('|')[0].strip()] = [text(t) for t in re.findall(r'<(?:p|li)[^>]*>([\s\S]*?)</(?:p|li)>', rest)]
  return {k: html.unescape(v) for k, v in head.items()}, body

def sentences(paragraphs): return [s.strip() for p in paragraphs for s in re.split(r'(?<=[.!?])\s+|\n', p) if s.strip()]

def words(text): return {w[:2] for w in re.findall(r'[가-힣]{2,}', text)}

def best(lines, title, private):
  """제목과 가깝고, 짧고 분명하게 맺는 문장 하나. 앞 문장에 기대는 문장은 고르지 않는다."""
  scored = []
  for n, s in enumerate(lines):
    if not 16 <= len(s) <= 64 or not s.endswith('다.') or private.search(s) or re.match(r'(그|이|저|또|요한은|여기서|처음에|이것|같은)\b|그(런데|러나|래서|리고|러므로)', s) or re.search(r'\d|[‘’“”"\']', s): continue
    if '아니라' in s and not re.search(r'[은는] ', s.split('아니라')[0]): continue   # 무엇에 대한 말인지 빠진 문장
    scored.append((2 * len(words(s) & words(title)) + 2 * ('아니라' in s) + (s.endswith('입니다.')) + n / 100, s))
  return max(scored)[1] if scored else ''

def script(page, private):
  head, body = sections(page); pick = lambda *names: best(sentences([p for k, v in body.items() if k in names for p in v]), head['title'], private)
  key = pick('첫째', '둘째', '셋째') or pick('그리스도의 복음', '설교 한 문장'); close = pick('마치는 말') or pick('들어가는 말', '그리스도의 복음')
  ask = [re.sub(r'^\d+[.)]\s*', '', q) for p in body.get('함께 나눌 세 가지 질문', []) for q in p.split('\n')]; ask = [q for q in ask if q.endswith('?') and len(q) <= 70 and not private.search(q)]
  if not head['title'] or not head['passage'] or not key: return None
  return {**head, 'key': key, 'close': close if close != key else '', 'ask': ask[-1] if ask else ''}

def narration(item, voice, music, out):
  """낭독을 얹은 소리와 {장면: 시작 간격(초)}. 30초에 안 들어가면 새기기 → 질문 화면을 빼고 다시 맞춘다. 그래도 넘치면 None."""
  import numpy as np, narrate, wave
  say = lambda t: re.sub(r'\d+', lambda m: narrate.sino(int(m[0])), re.sub(r'[‘’“”"\'()]', '', t)).strip()
  end = lambda t: t if t[-1] in '.?!' else t + '.'
  text = {'intro': f"{NAME} 주일예배. {end(say(item['title']))}", 'passage': narrate.spoken_passage(item['passage'].replace('–', '-')) + '.', 'key': say(item['key']),
          'close': say(item['close']), 'question': say(item['ask']), 'outro': '자세한 내용은 홈페이지에서 확인하세요.'}
  for drop in ((), ('close',), ('close', 'question')):
    names = [n for n in text if text[n] and n not in drop]; planned = narrate.plan(voice, text, names, 30, lead=.35, tail=.25, least=2.4)
    if planned and set(planned[1]) == set(names): break
  else: return None
  with wave.open(music) as w: low = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(np.float32) / 32768; rate = w.getframerate()
  bed = np.interp(np.arange(30 * narrate.RATE) / narrate.RATE, np.arange(len(low)) / rate, low).astype(np.float32)
  narrate.mix(out, bed, planned[0], planned[1], names, lead=.35 + .25); return dict(zip(names, planned[0]))

def make(day, url, item, pack, font, serif, portrait, out, voice=None):
  from PIL import ImageDraw, Image
  import live_core as core, live_highlight as live, render_devotion as look
  at11 = datetime.datetime.combine(day, datetime.time(11), KST); tmp = os.path.join(out, 'worship'); s = look.SITES[SITE]
  assets = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets'); art = look.Painter(SITE, {}, day, font, serif, portrait)
  def edge(kind):
    p = f'{tmp}-{kind}.png'; live.card(p, kind, SITE, NAME, item['title'], at11, (font, serif), portrait, assets, '주일예배'); im = Image.open(p).convert('RGB'); os.remove(p); return im
  def page(label, text, size, below=''):
    im = look.vertical(s['dark'], s['mid']); d = ImageDraw.Draw(im); text = text.replace('이번 주', '이번\u00a0주'); n = min(6, len(look.wrap(d, text, art.font(size, True), 880))); y = max(330, 860 - (n * size * 1.45 + (150 if below else 0)) / 2)
    d.text((look.W / 2, y - 130), label, font=art.font(46), fill=s['accent'], anchor='ma'); art.rule(d, y - 50); y = art.block(d, text, y, size, (255, 255, 255), True)
    if below: art.block(d, below, y + 36, 54, s['accent'], shrink=2)
    d.text((look.W / 2, 1480), NAME, font=art.font(38), fill=s['accent'], anchor='ma'); return im
  music = tmp + '.wav'; core.ambient(music); spoken, times = f'{tmp}-voice.wav', None
  if voice:
    try: times = narration(item, voice, music, spoken)
    except Exception as x: print('::warning::음성 없이 만듭니다:', type(x).__name__)
  pages = {'intro': lambda: edge('intro'), 'passage': lambda: page('주일예배 말씀', item['passage'], 92, item['title']), 'key': lambda: page('말씀의 핵심', item['key'], 74),
           'close': lambda: page('마음에 새기기', item['close'], 74), 'question': lambda: page('함께 나눌 질문', item['ask'], 70), 'outro': lambda: edge('outro')}
  if times: plan = [(n, sec + (core.FADE if n != 'outro' else 0)) for n, sec in times.items()]   # 겹쳐 넘어가는 만큼 더해 낭독과 화면을 맞춘다
  else: plan = [(n, sec) for n, sec in (('intro', 3.2), ('passage', 4.0), ('key', 6.2), ('close', 6.0), ('question', 5.6), ('outro', 4.6)) if n not in ('close', 'question') or item['close' if n == 'close' else 'ask']]
  scenes = [(pages[n](), sec) for n, sec in plan]; note = voice.c['disclosure'] if times else ''
  if note: ImageDraw.Draw(scenes[-1][0]).text((look.W / 2, 1640), note, font=art.font(32), fill=s['accent'], anchor='ma')
  parts = []; rel = f'{SITE}/{day.isoformat()}-110001.mp4'; os.makedirs(os.path.join(out, SITE), exist_ok=True)
  try:
    for n, (im, sec) in enumerate(scenes): parts.append(f'{tmp}{n}.mp4'); core.still(im, sec, parts[-1])
    parts.append(spoken if times else music); graph, last, at = [], '0:v', 0
    for n in range(1, len(scenes)): at += scenes[n - 1][1] - core.FADE; graph.append(f'[{last}][{n}:v]xfade=transition=fade:duration={core.FADE}:offset={at:.2f}[x{n}]'); last = f'x{n}'
    total = min(30, at + scenes[-1][1]); graph.append(f'[{len(scenes)}:a]aresample=48000,aformat=channel_layouts=stereo,afade=t=out:st={total - 1:.2f}:d=1[a]')
    core.run(['ffmpeg', '-v', 'error', '-y', *[x for p in parts for x in ('-i', p)], '-filter_complex', ';'.join(graph), '-map', f'[{last}]', '-map', '[a]', '-t', f'{total:.2f}', '-r', str(core.FPS), '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
              '-preset', 'medium', '-crf', '20', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', os.path.join(out, rel)])
  finally:
    for p in {*parts, music, spoken}:
      if os.path.exists(p): os.remove(p)
  sermon = f'{BASE}/{day.isoformat()}/sermon/'; tail = f" | {item['passage']} | 주일예배 {day.strftime('%y%m%d')}"
  caption = '\n'.join(t for t in [item['key'], item['close'], '', item['ask'] and f"[함께 나눌 질문] {item['ask']}", f"{day.year}년 {day.month}월 {day.day}일 주일예배 · 말씀나눔 {item['preacher'] or NAME}", '공개된 말씀나눔 원고에서 뽑은 문장입니다.' + (f' {note}(목사님의 목소리가 아닙니다).' if note else ''), '',
                             f'말씀나눔 원고: {sermon}' if url else '', f"홈페이지: {pack['link']}", pack['hashtags'], '', '예배 영상 전체 보기' if url else '말씀나눔 원고 전체 보기'] if t is not None)
  return {'site': SITE, 'key': key_of(day), 'date': day.isoformat(), 'file': rel, 'live': True, 'title': item['title'][:95 - len(tail)] + tail, 'caption': re.sub(r'\n{3,}', '\n\n', caption)[:1900], 'linkUrl': url or sermon}

def main():
  ap = argparse.ArgumentParser()
  for k in ('feed', 'weekly', 'manifest'): ap.add_argument('--' + k, required=True)
  ap.add_argument('--want', default=''); ap.add_argument('--count', action='store_true')
  for k in ('packs', 'font', 'serif', 'portrait', 'out', 'page', 'voice-model', 'voice-config'): ap.add_argument('--' + k)
  a = ap.parse_args()
  def load(p):
    try: return json.load(open(p, encoding='utf-8'))
    except (OSError, ValueError): return {}
  todo = targets(load(a.feed), load(a.weekly), load(a.manifest), datetime.datetime.now(KST), a.want.strip())
  if a.count: print(len(todo)); return
  import live_core
  os.makedirs(a.out, exist_ok=True); made, errors, voice = [], 0, None
  if a.voice_model and a.voice_config:
    config = load(a.voice_config)
    if config.get('status') == 'approved' and 'worship' in config.get('uses', []):
      try: import narrate; voice = narrate.Voice(a.voice_model, config, a.portrait)
      except Exception as x: print('::warning::음성 없이 만듭니다:', type(x).__name__)
  for day, url in todo:
    try:
      if a.page: text = open(a.page, encoding='utf-8').read()
      else:
        with urllib.request.urlopen(urllib.request.Request(f'{BASE}/{day.isoformat()}/sermon/', headers={'user-agent': 'ekodi-worship-shorts'}), timeout=30) as r: text = r.read().decode()
      item = script(text, live_core.PRIVATE)
      if not item: raise ValueError('sermon page')
      made.append(make(day, url, item, load(a.packs)[SITE], a.font, a.serif, a.portrait, a.out, voice)); print('made', made[-1]['file'], 'voice' if voice else 'music', 'video' if url else 'sermon page')
    except Exception as x: errors += 1; print('failed', day, type(x).__name__)
  json.dump(made, open(os.path.join(a.out, 'made.json'), 'w', encoding='utf-8'), ensure_ascii=False)
  json.dump({'changed': bool(made), 'errors': errors}, open(os.path.join(a.out, 'result.json'), 'w'))

if __name__ == '__main__': main()
