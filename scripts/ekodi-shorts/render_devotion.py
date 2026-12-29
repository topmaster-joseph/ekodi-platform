"""EKODI 매일묵상 쇼츠 · 그날의 공통본문과 묵상으로 30초 세로 영상(1080x1920)을 만든다. (DEVOTION-SHORTS-001)
render_shorts.py가 불러 쓴다. 시작과 끝에 목사님 사진을 쓰되 얼굴은 고치지 않고, 흰 배경만 걷어 내 날마다 다른 배경·구도에 놓는다.
배경 그림과 배경음은 이 파일이 직접 만든다(외부 이미지·음원 없음). 그날 승인된 본문이 없으면 빈 목록을 돌려준다.
원고는 묵상 사이트(관리자 편집본·자동 작성본 포함)를 먼저 읽고, 못 읽으면 저장소 원고, 그것도 없으면 공용 문구를 쓴다."""
import array, json, math, os, random, re, subprocess, urllib.request, wave
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

W, H, FPS, SECONDS = 1080, 1920, 25, 30
# (장면, 시작초, 끝초) — 합계 30초. 장면 사이는 FADE초 동안 겹쳐 넘어간다.
SCENES = (('intro', 0, 5), ('passage', 5, 10.5), ('key', 10.5, 17), ('question', 17, 21.5), ('prayer', 21.5, 26.5), ('outro', 26.5, 30))
FADE = 0.7
SITES = {
  'ekodi-church': {'name': '에코디교회', 'dark': (20, 52, 38), 'mid': (46, 94, 66), 'accent': (238, 214, 150),
                   'closing': '오늘도 말씀대로\n살아내는 하루 되세요', 'link': 'https://ekodi.kr/ekodichurch/', 'tags': '#에코디교회'},
  'ekodimission': {'name': '에코디선교회', 'dark': (22, 44, 86), 'mid': (52, 92, 146), 'accent': (255, 214, 140),
                   'closing': '어디에 있든\n말씀 안에서 함께합니다', 'link': 'https://ekodi.kr/ekodimission/', 'tags': '#에코디선교회'},
}
WEEK = '월화수목금토일'

def load_devotion(root, day):
  """승인된 공통본문(필수)과 묵상 원고(선택)를 읽는다. 원고가 없는 달은 묵상 사이트와 같은 공용 문구를 쓴다."""
  month = day.strftime('%Y-%m')
  path = os.path.join(root, 'config', 'common-scripture', f'{month}.json')
  if not os.path.exists(path): return None
  reg = json.load(open(path, encoding='utf-8'))
  if reg.get('status') != 'approved' or len(reg.get('readings', [])) < day.day: return None
  passage, title = reg['readings'][day.day - 1], (reg.get('titles') or [''] * 31)[day.day - 1]
  out = {'passage': passage, 'title': title, 'theme': title or '오늘의 말씀 앞에 머물기',
         'key': '말씀을 천천히 읽고, 마음에 머무는 한 단어를 붙들어 보세요.',
         'question': '오늘 본문에서 가장 마음에 남는 단어나 구절은 무엇인가요?',
         'prayer': '주님, 오늘 주신 말씀을 듣기만 하지 않고 삶으로 살아 내게 하소서.', 'curated': False}
  path = os.path.join(root, 'config', 'devotional-activities', f'{month}.json')
  if os.path.exists(path):
    item = next((d for d in json.load(open(path, encoding='utf-8'))['days'] if d['day'] == day.day), None)
    if item and item.get('passage') == passage:  # 본문이 어긋난 원고는 쓰지 않는다
      out.update(theme=item['theme'], key=item['keyLine'], question=item['questions'][0]['text'], prayer=item['prayer'], curated=True)
  return out

def live_devotion(item, day):
  """묵상 사이트에 공개된 그날의 원고가 있으면 그것으로 바꾼다. 앞날이거나 연결이 안 되면 그대로 둔다."""
  try:
    req = urllib.request.Request(f'https://ekodi.kr/bible/api/bible/devotion?date={day.isoformat()}', headers={'user-agent': 'ekodi-shorts-factory'})
    data = json.load(urllib.request.urlopen(req, timeout=20)); a = data.get('activities') or {}
    if data.get('found') and data.get('passage') == item['passage'] and data.get('activitySource') in ('curated', 'editorial-override'):
      return {**item, 'theme': a['theme'], 'key': a['keyLine'], 'question': a['questions'][0]['text'], 'prayer': a['prayer'], 'curated': True}
  except Exception as error: print('묵상 사이트 원고를 읽지 못해 저장소 원고를 씁니다:', type(error).__name__)
  return item

def wrap(d, text, font, width):
  """어절 단위 줄바꿈. 줄 수를 늘리지 않는 가장 좁은 폭을 골라 마지막 줄에 한 단어만 남는 일을 줄인다."""
  def fit(limit):
    lines, line = [], ''
    for word in re.sub(r'(?<!\S)(\S) ', '\\1\u00a0', text).split(' '):  # '한 해'처럼 한 글자 낱말은 뒷말에 붙인다
      trial = f'{line} {word}'.strip()
      if line and d.textlength(trial, font=font) > limit: lines.append(line); line = word
      else: line = trial
    return lines + [line]
  best = fit(width)
  for limit in range(width, width // 2, -20):
    lines = fit(limit)
    if len(lines) > len(best) or max(d.textlength(l, font=font) for l in lines) > width: break
    best = lines
  return best

def vertical(top, bottom):
  return Image.composite(Image.new('RGB', (W, H), bottom), Image.new('RGB', (W, H), top), Image.linear_gradient('L').resize((W, H)))

def ramp(y0, y1):
  """y0까지 0, y1부터 255인 세로 마스크."""
  m = Image.new('L', (1, H)); m.putdata([max(0, min(255, int(255 * (y - y0) / (y1 - y0)))) for y in range(H)]); return m.resize((W, H))

# 배경 분위기: (위 색, 아래 색, 밝은 배경인가)
MOODS = {'cream': ((255, 252, 245), (240, 232, 214), True), 'dawn': ((146, 178, 214), (255, 214, 178), True), 'forest': ((58, 104, 78), (16, 44, 32), False), 'night': ((14, 22, 54), (52, 62, 112), False),
         'window': ((244, 236, 220), (214, 196, 168), True), 'hanji': ((248, 243, 230), (226, 216, 194), True), 'sunset': ((74, 58, 110), (240, 150, 104), False)}
FRAMES = ('full', 'arch', 'left', 'circle', 'right')

def backdrop(mood, seed):
  """분위기별 배경을 그린다. 같은 날은 언제 만들어도 같은 그림이 나온다."""
  rnd = random.Random(f'{mood}-{seed}'); top, bottom, light = MOODS[mood]; im = vertical(top, bottom); glow = Image.new('L', (W, H)); g = ImageDraw.Draw(glow); tint = (255, 255, 255)
  if mood == 'dawn':
    x, y = rnd.randint(250, 830), rnd.randint(620, 900); tint = (255, 244, 214)
    for r0 in range(620, 100, -20): g.ellipse([x - r0, y - r0, x + r0, y + r0], fill=int(200 * (1 - r0 / 640)))
  elif mood == 'forest':
    tint = (190, 226, 160)
    for _ in range(26): x, y, r0 = rnd.randint(0, W), rnd.randint(0, 1300), rnd.randint(30, 130); g.ellipse([x - r0, y - r0, x + r0, y + r0], fill=rnd.randint(18, 70))
  elif mood == 'night':
    for _ in range(150): x, y, r0 = rnd.randint(0, W), rnd.randint(0, 1300), rnd.choice((1, 1, 2, 3)); g.ellipse([x - r0, y - r0, x + r0, y + r0], fill=rnd.randint(90, 230))
  elif mood == 'window':
    tint = (255, 250, 232); x = rnd.randint(-200, 200)
    for i in range(3):
      for j in range(3): x0, y0 = x + i * 330 + j * 90, 60 + j * 420; g.polygon([(x0, y0), (x0 + 280, y0 + 60), (x0 + 370, y0 + 440), (x0 + 90, y0 + 380)], fill=150)
  elif mood == 'hanji':
    tint = (150, 142, 120)
    for _ in range(420): x, y, n = rnd.randint(0, W), rnd.randint(0, H), rnd.randint(20, 90); g.line([x, y, x + n, y + rnd.randint(-24, 24)], fill=rnd.randint(14, 44), width=1)
    for k, shade in enumerate((26, 38, 52)):
      p = rnd.random() * 6; g.polygon([(0, H)] + [(x, 1000 + k * 110 + 70 * math.sin(x / (190 + 60 * k) + p) + 34 * math.sin(x / 83 + p * 2)) for x in range(0, W + 20, 20)] + [(W, H)], fill=shade)
  elif mood == 'sunset':
    tint = (255, 218, 160)
    for y in range(1080, 1560, 14): n = rnd.randint(60, 420); x = W / 2 + rnd.randint(-160, 160); g.line([x - n, y, x + n, y], fill=rnd.randint(30, 120), width=4)
    g.ellipse([360, 760, 720, 1120], fill=190)
  blur = {'dawn': 30, 'forest': 14, 'window': 16, 'sunset': 6}.get(mood, 0)
  if blur: glow = glow.filter(ImageFilter.GaussianBlur(blur))
  im.paste(Image.new('RGB', (W, H), tint), (0, 0), glow); return im

def cutout(photo):
  """흰 배경만 투명하게 한다. 위쪽 모서리에서 이어진 흰 곳만 지우므로 셔츠나 얼굴은 건드리지 않는다."""
  im = Image.open(photo).convert('RGB'); marked = im.copy(); key = (255, 0, 255)
  for corner in ((0, 0), (im.width - 1, 0), (im.width // 2, 0)): ImageDraw.floodfill(marked, corner, key, thresh=26)
  diff = ImageChops.difference(marked, Image.new('RGB', im.size, key)).convert('L').point(lambda v: 255 if v else 0)
  im.putalpha(diff.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))); return im

class Painter:
  def __init__(self, site, item, day, sans, serif, portrait, disclosure=''):
    self.s, self.i, self.day, self.sans, self.serif, self.disclosure = SITES[site], item, day, sans, serif, disclosure
    self.photo = cutout(portrait); moods = list(MOODS); n = day.toordinal() + 3 * list(SITES).index(site)
    # 시작과 끝, 교회와 선교회, 어제와 오늘이 서로 다른 배경·구도가 된다
    self.look = {'intro': (moods[n % 7], FRAMES[n % 5]), 'outro': (moods[(n + 4) % 7], FRAMES[(n + 2) % 5])}
  def font(self, size, serif=False): return ImageFont.truetype(self.serif if serif else self.sans, size, index=1)
  def block(self, d, text, y, size, fill, serif=False, width=880, gap=1.45, shrink=6):
    f = self.font(size, serif); lines = [l for part in text.split('\n') for l in wrap(d, part, f, width)]
    while len(lines) > shrink and size > 48: size -= 6; f = self.font(size, serif); lines = [l for part in text.split('\n') for l in wrap(d, part, f, width)]
    for n, line in enumerate(lines): d.text((W / 2, y + n * size * gap), line, font=f, fill=fill, anchor='ma')
    return y + len(lines) * size * gap
  def rule(self, d, y): d.rectangle([W / 2 - 60, y, W / 2 + 60, y + 5], fill=self.s['accent'])
  def portrait(self, name):
    mood, frame = self.look[name]; im = backdrop(mood, f'{self.day}-{name}'); light = MOODS[mood][2]
    fit = lambda w: self.photo.resize((w, int(self.photo.height * w / self.photo.width)), Image.LANCZOS)
    if frame in ('arch', 'circle'):
      w, h = (780, 960) if frame == 'arch' else (820, 820); x, y = (W - w) // 2, 420 if frame == 'arch' else 470; edge = 12
      def shape(w0, h0):
        m = Image.new('L', (w0 * 2, h0 * 2)); d = ImageDraw.Draw(m); d.ellipse([0, 0, w0 * 2 - 1, w0 * 2 - 1], fill=255)
        if frame == 'arch': d.rectangle([0, w0, w0 * 2, h0 * 2], fill=255)
        return m.resize((w0, h0), Image.LANCZOS)
      im.paste(self.s['accent'], (x - edge, y - edge), shape(w + edge * 2, h + edge * 2))
      inner = vertical(*(((250, 247, 238), (222, 214, 196)) if not light else (self.s['mid'], self.s['dark']))).resize((w, h)); p = fit(int(w * (1.12 if frame == 'arch' else 1.0)))
      inner.paste(p, ((w - p.width) // 2, h - p.height), p); im.paste(inner, (x, y), shape(w, h)); end = 1290
      return Image.composite(vertical(self.s['mid'], self.s['dark']), im, ramp(end - 60, end + 60)), light
    w, shift = {'full': (1090, 0), 'left': (1200, -58), 'right': (1200, 58)}[frame]; p = fit(w); y = (1440 if frame == 'full' else 1510) - p.height
    im.paste(p, ((W - w) // 2 + shift, y), p)
    return Image.composite(vertical(self.s['mid'], self.s['dark']), im, ramp(1080, 1400)), light
  def scene(self, name):
    s, i = self.s, self.i; white = (255, 255, 255)
    if name in ('intro', 'outro'):
      im, light = self.portrait(name); d = ImageDraw.Draw(im); y = 1370; strong, soft = (s['dark'], s['mid']) if light else (white, s['accent'])
      if name == 'intro':
        d.text((W / 2, 170), '에코디 매일묵상', font=self.font(66), fill=strong, anchor='ma')
        d.text((W / 2, 262), f'{self.day.year}년 {self.day.month}월 {self.day.day}일 {WEEK[self.day.weekday()]}요일', font=self.font(40), fill=soft, anchor='ma')
        # 원고가 없는 날의 본문 제목(인물 이야기 등)은 사진 설명처럼 읽힐 수 있어 장절만 쓴다
        self.block(d, i['theme'] if i['curated'] else i['passage'], y, 80, white, True, shrink=2)
      else:
        d.text((W / 2, 170), s['name'], font=self.font(66), fill=strong, anchor='ma')
        d.text((W / 2, 262), '정찬균 목사', font=self.font(40), fill=soft, anchor='ma')
        self.block(d, s['closing'], y, 62, white, True)
        if self.disclosure: d.text((W / 2, 1600), self.disclosure, font=self.font(30), fill=s['accent'], anchor='ma')
      return im
    im = vertical(s['dark'], s['mid']); d = ImageDraw.Draw(im)
    label, text, size, serif = {'passage': ('오늘의 본문', i['passage'], 92, True), 'key': ('오늘의 말씀', i['key'], 74, True),
                                'question': ('마음에 묻기', i['question'], 70, False), 'prayer': ('함께 드리는 기도', i['prayer'], 68, True)}[name]
    f = self.font(size, serif); n = min(6, len(wrap(d, text, f, 880))); extra = 190 if name == 'passage' and i['title'] else 0
    y = max(330, 860 - (n * size * 1.45 + extra) / 2)
    d.text((W / 2, y - 130), label, font=self.font(46), fill=s['accent'], anchor='ma'); self.rule(d, y - 50)
    y = self.block(d, text, y, size, white, serif)
    if extra: self.block(d, i['title'], y + 36, 54, s['accent'], False, shrink=2)
    d.text((W / 2, 1480), s['name'], font=self.font(38), fill=s['accent'], anchor='ma')
    return im

def ambient(path, rate=22050):
  """잔잔한 화음 배경음(직접 합성). 시작과 끝은 서서히 커지고 작아진다."""
  chords = ((130.81, 196.0, 261.63, 329.63), (110.0, 164.81, 220.0, 261.63), (87.31, 174.61, 220.0, 261.63), (98.0, 146.83, 196.0, 246.94))
  total = SECONDS * rate; mix = [0.0] * total; step = 3.75; tau = 2 * math.pi / rate
  for n in range(8):
    start, length = int(n * step * rate), int((step + 1.6) * rate)
    for v, hz in enumerate(chords[n % 4]):
      for mult, amp in ((1, .5), (2, .12)):
        w = hz * mult * tau
        for k in range(min(length, total - start)): mix[start + k] += amp * math.sin(w * k) * min(1, k / (rate * 1.2), (length - k) / (rate * 1.6))
    for b in range(4):  # 종소리 같은 분산화음
      at = start + int(b * step / 4 * rate); w = chords[n % 4][(b * 2 + 1) % 4] * 2 * tau
      for k in range(min(int(rate * 1.8), total - at)): mix[at + k] += .55 * math.sin(w * k) * math.exp(-2.6 * k / rate) * min(1, k / 200)
  peak = max(map(abs, mix)); fade = rate * 2
  data = array.array('h', (int(v / peak * 11000 * min(1, k / fade, (total - k) / fade)) for k, v in enumerate(mix)))
  with wave.open(path, 'wb') as out: out.setnchannels(1); out.setsampwidth(2); out.setframerate(rate); out.writeframes(data.tobytes())

def zoom(im, amount):
  w, h = W / amount, H / amount; x, y = (W - w) / 2, (H - h) / 2 * .8
  return im.resize((W, H), Image.BILINEAR, box=(x, y, x + w, y + h))

def render(site, item, day, out, sans, serif, portrait, music, scenes=SCENES, disclosure=''):
  painter = Painter(site, item, day, sans, serif, portrait, disclosure); stills = [painter.scene(name) for name, _, _ in scenes]
  cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-i', music, '-t', str(SECONDS),
         '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', out]
  pipe = subprocess.Popen(cmd, stdin=subprocess.PIPE)
  def at(n, t): return zoom(stills[n], 1 + .012 * max(0, t - scenes[n][1] + FADE))
  for k in range(SECONDS * FPS):
    t = k / FPS; n = next(j for j, (_, a, b) in enumerate(scenes) if a <= t < b); frame = at(n, t)
    left = scenes[n][2] - t
    if left < FADE and n + 1 < len(scenes): frame = Image.blend(frame, at(n + 1, t), 1 - left / FADE)
    pipe.stdin.write(frame.tobytes())
  pipe.stdin.close()
  if pipe.wait() != 0: raise RuntimeError('ffmpeg failed')

def narrated(voice, item, day, site, music, out):
  """낭독을 얹은 소리 파일과 그 길이에 맞춘 장면표. 30초에 못 맞추면 None."""
  import numpy as np, narrate
  names = [n for n, _, _ in SCENES]; planned = narrate.plan(voice, narrate.lines(item, day, SITES[site]['closing']), names, SECONDS)
  if not planned: return None
  with wave.open(music) as w: low = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(np.float32) / 32768; rate = w.getframerate()
  bed = np.interp(np.arange(SECONDS * narrate.RATE) / narrate.RATE, np.arange(len(low)) / rate, low).astype(np.float32)
  durations, clips = planned; narrate.mix(out, bed, durations, clips, names); at, scenes = 0.0, []
  for name, length in zip(names, durations): scenes.append((name, at, at + length)); at += length
  scenes[-1] = (names[-1], scenes[-1][1], SECONDS + 1); return tuple(scenes)

def make(root, out_dir, day, sans, serif, portrait, voice_model='', preview=False, live=True):
  item = load_devotion(root, day)
  if not item: return []
  if live: item = live_devotion(item, day)
  made = []; os.makedirs(out_dir, exist_ok=True); music = os.path.join(out_dir, 'ambient.wav'); ambient(music); voice = None
  config = json.load(open(os.path.join(root, 'config', 'devotion-shorts-voice.json'), encoding='utf-8'))
  if voice_model and (preview or config['status'] == 'approved'):  # 목사님이 듣고 확인하기 전에는 공개 영상에 음성을 넣지 않는다
    try: import narrate; voice = narrate.Voice(voice_model, config, portrait)
    except Exception as error: print('::warning::음성 없이 만듭니다:', error)
  for site, s in SITES.items():
    os.makedirs(os.path.join(out_dir, site), exist_ok=True); file = f'{site}/{day.isoformat()}.mp4'; scenes, sound = None, music
    if voice:
      try: scenes = narrated(voice, item, day, site, music, os.path.join(out_dir, f'{site}.wav'))
      except Exception as error: print('::warning::음성 없이 만듭니다:', error)
      if scenes: sound = os.path.join(out_dir, f'{site}.wav')
    note = config['disclosure'] if scenes else ''
    render(site, item, day, os.path.join(out_dir, file), sans, serif, portrait, sound, scenes or SCENES, note)
    tail = f" | {item['passage']} | 에코디 매일묵상 | {day.strftime('%y%m%d')}"; page = f'https://ekodi.kr/bible/devotion/{day.isoformat()}'
    caption = (f"{item['key']}\n\n[마음에 묻기] {item['question']}\n[함께 드리는 기도] {item['prayer']}\n\n{s['name']} {s['link']}\n\n"
               f"공통본문을 바탕으로 AI 도움을 받아 만든 묵상 자료입니다.{' ' + note + '(목사님의 목소리가 아닙니다).' if note else ''}\n#에코디매일묵상 #매일묵상 #말씀묵상 {s['tags']} #Shorts\n\n오늘의 묵상 전체 보기")  # 게시할 때 linkUrl이 바로 아래에 붙는다
    made.append({'site': site, 'key': f'{site}-devotion-{day.isoformat()}', 'date': day.isoformat(), 'file': file, 'title': item['theme'][:95 - len(tail)] + tail,
                 'caption': caption[:1900], 'linkUrl': page})
  return made
