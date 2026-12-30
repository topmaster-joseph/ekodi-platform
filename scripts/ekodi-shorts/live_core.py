"""EKODI 라이브 핵심 쇼츠(LIVE-CORE-SHORTS-001) · 방송에서 핵심 말씀만 골라 30초 이내 세로 영상(1080x1920)으로 만든다.
live_highlight.py가 청계면상인회 방송에 불러 쓴다. 첫 화면·끝 화면에는 상인회 로고와 회장 사진을 쓰되 얼굴은 고치지 않고 흰 배경만 화면색에 녹인다.
말은 이 작업 안에서만 글로 옮기고(외부 서비스·비용 없음) 어디에도 저장하거나 로그에 남기지 않는다.
전화번호·계좌·미납처럼 공개하면 안 될 말이 든 문장은 쓰지 않는다."""
import collections, math, os, re, subprocess, sys
from PIL import Image, ImageChops, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from render_devotion import wrap, vertical, ramp, zoom, ambient

W, H, FPS, FADE = 1080, 1920, 30, 0.5
INTRO, OUTRO, MAX_SECONDS = 2.8, 3.7, 30
MAX_TRANSCRIBE = 150 * 60   # 아주 긴 방송은 앞 2시간 30분만 듣는다.
SITES = {'cgma': {'name': '청계면상인회', 'mark': '청', 'slogan': '오늘도 청계에서 만나요', 'home': 'cgma.or.kr', 'link': 'https://cgma.or.kr/', 'person': '회장 정찬균',
                  'dark': (18, 56, 46), 'mid': (31, 92, 72), 'accent': (203, 240, 72), 'cream': (247, 250, 243)}}
CUES = re.compile(r'핵심|중요|결정|의결|확정|안내|알려|발표|일정|모집|신청|접수|지원|축제|행사|할인|혜택|쿠폰|상품권|개최|시작|함께|협력|상권|가게|상인|부탁|감사|목표|계획|올해|내년|이번|앞으로')
FILLER = re.compile(r'들리(세요|시나요|십니까|나요)|마이크|화면\s*(보이|나오)|잠시만|테스트|하나\s*둘|아\s*아|구독|좋아요')
PRIVATE = re.compile(r'\d{2,4}\s*[-– ]\s*\d{3,4}\s*[-– ]\s*\d{4}|\d{7,}|계좌|주민\s*등록|비밀번호|미납|체납|연체|고소|신고당|채무|병원에|수술')
PARTICLE = re.compile(r'(으로|에서|에게|까지|부터|이라고|라고|입니다|합니다|습니다|하고|은|는|이|가|을|를|의|에|도|와|과|로|만)$')

def target_seconds(total):
  """방송이 짧으면 쇼츠도 짧게, 길어도 30초를 넘지 않는다."""
  return 15 if total < 600 else 20 if total < 1200 else 25 if total < 2400 else MAX_SECONDS

def transcribe(path):
  """[(시작, 끝, 문장, 신뢰도)]. 음성 인식 도구가 없으면 빈 목록."""
  try: from faster_whisper import WhisperModel
  except ImportError: return []
  import numpy as np   # 소리는 직접 넘긴다. 인식 도구의 파일 읽기는 부품 판올림에 따라 깨진 적이 있다(2026-12-30 점검).
  pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-t', str(MAX_TRANSCRIBE), '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], check=True, capture_output=True).stdout
  audio = np.frombuffer(pcm[:len(pcm) // 2 * 2], dtype=np.int16).astype(np.float32) / 32768
  if len(audio) < 16000: return []
  segments, _ = WhisperModel('small', device='cpu', compute_type='int8').transcribe(audio, language='ko', vad_filter=True, beam_size=2, condition_on_previous_text=False)
  return [(s.start, s.end, s.text.strip(), s.avg_logprob) for s in segments if s.no_speech_prob < .6 and s.compression_ratio < 2.4 and s.text.strip()]

def sentences(segments, longest=11.0):
  """끊긴 조각을 문장으로 잇는다. 문장이 끝나거나, 말이 쉬거나, 길어지면 나눈다."""
  out, cur = [], None
  for a, b, text, conf in segments:
    if cur and (a - cur[1] > .9 or b - cur[0] > longest or re.search(r'[.?!]$|(다|요|까|죠)$', cur[2])): out.append(tuple(cur)); cur = None
    cur = [cur[0], b, f'{cur[2]} {text}', min(cur[3], conf)] if cur else [a, b, text, conf]
  if cur: out.append(tuple(cur))
  return out

def words(text): return [w for w in (PARTICLE.sub('', t) for t in re.findall(r'[가-힣A-Za-z0-9]+', text)) if len(w) > 1]

def pick(segments, title, budget, usable=lambda a, b: True):
  """방송 전체에서 자주 나온 말, 제목과 맞는 말, 결정·안내가 담긴 문장을 최대 3개까지 고르고 방송 순서로 잇는다."""
  every = sentences(segments); count = collections.Counter(w for s in every for w in set(words(s[2]))); theme = set(words(title)); ranked = []
  for a, b, text, conf in every:
    ws = words(text); length = b - a
    if not 2.5 <= length <= budget or len(ws) < 4 or conf < -1.0 or FILLER.search(text) or PRIVATE.search(text): continue
    score = sum(math.log1p(count[w]) for w in set(ws)) / math.sqrt(len(set(ws))) + 1.2 * len(theme & set(ws)) + .9 * min(3, len(set(CUES.findall(text)))) + (.5 if re.search(r'\d', text) else 0) + conf
    ranked.append((score, a, b, set(ws)))
  chosen, left = [], budget
  for score, a, b, ws in sorted(ranked, key=lambda r: -r[0]):
    need = b - a + .35
    if need > left + .35 or any(len(ws & c[2]) > .6 * min(len(ws), len(c[2])) for c in chosen) or not usable(a, b): continue
    chosen.append((max(0, a - .1), b + .25, ws)); left -= need
    if len(chosen) == 3 or left < 2.5: break
  return [(a, b) for a, b, _ in sorted(chosen)]

class Cards:
  def __init__(self, site, sans, portrait):
    self.s, self.sans = SITES[site], sans; photo = Image.open(portrait).convert('RGB')
    self.photo = photo.resize((W, int(photo.height * W / photo.width)), Image.LANCZOS)
  def font(self, size): return ImageFont.truetype(self.sans, size, index=1)
  def text(self, d, text, y, size, fill, lines=2, width=900):
    f = self.font(size); out = [l for part in text.split('\n') for l in wrap(d, part, f, width)]
    while len(out) > lines and size > 44: size -= 4; f = self.font(size); out = [l for part in text.split('\n') for l in wrap(d, part, f, width)]
    for n, line in enumerate(out[:lines]): d.text((W / 2, y + n * size * 1.35), line, font=f, fill=fill, anchor='ma')
    return y + min(lines, len(out)) * size * 1.35
  def logo(self, d, y):
    """홈페이지와 같은 「청」 마크와 이름."""
    name, f = self.s['name'], self.font(74); r = 56; width = 2 * r + 28 + d.textlength(name, font=f); x = (W - width) / 2
    d.ellipse([x, y, x + 2 * r, y + 2 * r], fill=self.s['accent']); d.text((x + r, y + r), self.s['mark'], font=self.font(66), fill=self.s['dark'], anchor='mm')
    d.text((x + 2 * r + 28, y + r), name, font=f, fill=self.s['dark'], anchor='lm')
  def base(self):
    s, top = self.s, 240; paper = Image.new('RGB', (W, H), s['cream']); layer = Image.new('RGB', (W, H), 'white'); layer.paste(self.photo, (0, top))
    im = Image.composite(vertical(s['mid'], s['dark']), ImageChops.multiply(paper, layer), ramp(top + self.photo.height - 440, top + self.photo.height - 150))
    d = ImageDraw.Draw(im); self.logo(d, 96); return im, d, top + self.photo.height - 150   # 쇼츠 앱이 가리는 아래쪽을 피해 글자를 위로 둔다
  def intro(self, title, day, note=''):
    im, d, y = self.base(); y = self.text(d, title, y, 78, 'white') + 14
    self.text(d, note or f"{day.strftime('%Y.%m.%d')} 라이브 핵심", y, 46, self.s['accent'], 1); return im
  def outro(self):
    im, d, y = self.base(); y = self.text(d, '자세한 내용은\n홈페이지에서 확인하세요', y - 20, 70, 'white') + 26; f = self.font(64); w = d.textlength(self.s['home'], font=f) / 2 + 48
    d.rounded_rectangle([W / 2 - w, y, W / 2 + w, y + 112], 56, fill=self.s['accent']); d.text((W / 2, y + 54), self.s['home'], font=f, fill=self.s['dark'], anchor='mm')
    d.text((W / 2, y + 140), f"{self.s['name']} {self.s['person']}", font=self.font(38), fill='white', anchor='ma'); return im
  def label(self, title, day):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im); r = 34; f = self.font(46); x = (W - (2 * r + 18 + d.textlength(self.s['name'], font=f))) / 2; y = 170
    d.ellipse([x, y, x + 2 * r, y + 2 * r], fill=self.s['accent']); d.text((x + r, y + r), self.s['mark'], font=self.font(40), fill=self.s['dark'], anchor='mm')
    d.text((x + 2 * r + 18, y + r), self.s['name'], font=f, fill='white', anchor='lm', stroke_width=4, stroke_fill=(0, 0, 0, 170))
    f = self.font(64)
    for n, line in enumerate(wrap(d, title, f, 920)[:2]): d.text((W / 2, 280 + n * 88), line, font=f, fill='white', anchor='ma', stroke_width=5, stroke_fill=(0, 0, 0, 170))
    d.text((W / 2, 1480), f"{day.strftime('%Y.%m.%d')} · {self.s['home']}", font=self.font(42), fill=self.s['accent'], anchor='ma', stroke_width=4, stroke_fill=(0, 0, 0, 170)); return im

def run(cmd): return subprocess.run(cmd, check=True, capture_output=True)

def still(image, seconds, out, start=1.0):
  """카드 한 장을 아주 천천히 다가가는 화면으로."""
  pipe = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', out], stdin=subprocess.PIPE)
  for k in range(round(seconds * FPS)): pipe.stdin.write(zoom(image, start + .012 * k / FPS).tobytes())
  pipe.stdin.close()
  if pipe.wait(): raise RuntimeError('ffmpeg failed')

def render(src, clips, site, title, day, font, portrait, out, tmp, sound=True):
  cards = Cards(site, font, portrait); parts = [tmp + n for n in ('.a.mp4', '.z.mp4', '.l.png', '.m.wav')]
  try:
    still(cards.intro(title, day), INTRO, parts[0]); still(cards.outro(), OUTRO, parts[1]); cards.label(title, day).save(parts[2]); ambient(parts[3])
    lengths = [INTRO, *[b - a for a, b in clips], OUTRO]; total = sum(lengths) - FADE * (len(lengths) - 1)
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', parts[0]]
    for a, b in clips: cmd += ['-ss', f'{a:.3f}', '-t', f'{b - a:.3f}', '-i', src]
    n = len(clips); cmd += ['-i', parts[1], '-loop', '1', '-i', parts[2], '-i', parts[3]]; g = [f'[{n + 2}:v]split={n}' + ''.join(f'[l{i}]' for i in range(n))]
    for i in range(n):
      g.append(f'[{i + 1}:v]fps={FPS},split[p{i}][q{i}];[p{i}]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=28:2,eq=brightness=-0.14[b{i}];'
               f'[q{i}]scale={W}:{H}:force_original_aspect_ratio=decrease[f{i}];[b{i}][f{i}]overlay=(W-w)/2:(H-h)/2[c{i}];[c{i}][l{i}]overlay=0:0:shortest=1,trim=duration={lengths[i + 1]:.3f},setpts=PTS-STARTPTS,setsar=1,format=yuv420p[v{i + 1}]')
    g += [f'[0:v]fps={FPS},setsar=1,format=yuv420p[v0]', f'[{n + 1}:v]fps={FPS},setsar=1,format=yuv420p[v{n + 1}]']
    at, last, starts = 0, 'v0', []
    for i in range(1, n + 2):
      at += lengths[i - 1] - FADE; starts.append(at); g.append(f'[{last}][v{i}]xfade=transition=fade:duration={FADE}:offset={at:.3f}[x{i}]'); last = f'x{i}'
    voices = []
    for i in range(n if sound else 0):
      g.append(f'[{i + 1}:a]aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-15:TP=-1.5,aresample=48000,afade=t=in:d=0.15,afade=t=out:st={lengths[i + 1] - .2:.3f}:d=0.2,adelay={int((starts[i] + .1) * 1000)}:all=1[s{i}]'); voices.append(f'[s{i}]')
    first, end = starts[0] + .2, starts[-1]
    g.append(f"[{n + 3}:a]aresample=48000,aformat=channel_layouts=stereo,volume='if(between(t,{first:.2f},{end:.2f}),0.10,0.9)':eval=frame[bg]")
    g.append(''.join(voices) + f'[bg]amix=inputs={len(voices) + 1}:normalize=0:duration=longest,alimiter=limit=0.9,afade=t=out:st={total - .8:.3f}:d=0.8[a]')
    run(cmd + ['-filter_complex', ';'.join(g), '-map', f'[{last}]', '-map', '[a]', '-t', f'{total:.3f}', '-r', str(FPS), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '20', '-maxrate', '8M', '-bufsize', '16M', '-c:a', 'aac', '-ar', '48000', '-b:a', '160k', '-movflags', '+faststart', out])
    return total
  finally:
    for p in parts:
      if os.path.exists(p): os.remove(p)

def make(src, total, site, title, day, font, portrait, out, picture, fallback, segments=None):
  """핵심 문장을 못 고르면(말이 거의 없는 행사 등) 가장 활기찬 한 장면(fallback)으로 만든다. 화면이 없으면 None."""
  # 넘김 효과로 겹치는 시간은 여유로 남겨 30초를 절대 넘지 않게 한다.
  budget = target_seconds(total) - INTRO - OUTRO
  sound = bool(run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', src]).stdout.strip())
  if not sound: segments = []
  if segments is None:
    try: segments = transcribe(src)
    except Exception as e: segments = []; print('speech recognition failed', type(e).__name__)
  clips = pick(segments, title, budget, lambda a, b: picture(src, a, b - a) != 'black')
  if not clips:
    at = fallback()
    if at is None: return None
    clips = [(at, min(total, at + min(budget, 10)))]
  return render(src, clips, site, title, day, font, portrait, out, src, sound)

def selftest(font, portrait, out):
  """운영 작업 환경에서 음성 인식과 제작이 되는지 합성 음성으로 확인한다(게시하지 않는다)."""
  lines = ['이번 겨울 축제는 목포대 후문에서 열기로 결정했습니다.', '상인회 회원 가게의 쿠폰 신청은 홈페이지에서 접수를 받습니다.']
  os.makedirs(out, exist_ok=True); wavs = []
  for n, line in enumerate(lines): wavs.append(os.path.join(out, f's{n}.wav')); run(['espeak-ng', '-v', 'ko', '-s', '130', '-w', wavs[-1], line])
  src = os.path.join(out, 'test.mkv')
  run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=60', '-i', wavs[0], '-i', wavs[1], '-filter_complex', '[1:a]adelay=10000:all=1[a];[2:a]adelay=35000:all=1[b];[a][b]amix=inputs=2:normalize=0,apad=whole_dur=60[m]', '-map', '0:v', '-map', '[m]', '-t', '60', src])
  import datetime
  segments = transcribe(src); seconds = make(src, 1500, 'cgma', '제작 점검', datetime.datetime.now(), font, portrait, os.path.join(out, 'test.mp4'), lambda *a: 'ok', lambda: 20, segments)
  print('segments', len(segments), 'seconds', round(seconds, 1)); assert segments and 6 < seconds <= MAX_SECONDS

if __name__ == '__main__': selftest(*sys.argv[1:4])
