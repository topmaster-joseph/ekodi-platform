"""EKODI 라이브 쇼츠(LIVE-SHORTS-001) · 방송 녹화본에서 10초 장면을 골라 세로 영상(1080x1920)으로 만든다.
사용: python -I live_highlight.py --pending pending.json --manifest manifest.json --packs content-packs.json --font F --out out --api URL
      (녹화본은 GitHub OIDC 토큰으로 받아 임시 폴더에만 두고 바로 지운다)
장면 고르기: 소리가 10초 내내 이어지고 가장 활기찬 구간 → 검은 화면·멈춘 화면은 건너뛴다.
교회 예배는 찬양(음원 저작권 신고 우려)보다 말소리 구간을 먼저 고르고, 기도회는 기도 대상자 이름이 나가지 않게 소리를 뺀다.
청계면상인회 방송은 핵심 말만 골라 30초 이내로 만들고 앞뒤에 로고·회장 사진 화면을 붙인다(live_core.py).
시험 방송(5분 미만, 제목에 시험·테스트·리허설)은 만들지 않는다. 공개 로그에는 방송 제목을 남기지 않는다."""
import argparse, datetime, json, os, re, subprocess, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import live_core

CLIP, RATE, STEP = 10, 8000, 0.5
MIN_SECONDS = 300
TEST_TITLE = re.compile(r'테스트|리허설|시험\s*(방송|송출)|방송\s*연습|\btest\b|rehearsal', re.I)
VOICE_SITES = {'ekodi-church'}
PRAYER_TITLE = re.compile(r'기도회|기도\s*모임|중보|철야')
KST = datetime.timezone(datetime.timedelta(hours=9))

def run(cmd, **kw): return subprocess.run(cmd, check=True, capture_output=True, **kw)

def duration(path):
  return float(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).stdout.decode().strip() or 0)

def loudness(path):
  """0.5초 단위 소리 크기(dB). 소리 트랙이 없으면 빈 배열."""
  r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], capture_output=True)
  pcm = np.frombuffer(r.stdout[:len(r.stdout) // 2 * 2], dtype=np.int16).astype(np.float32) / 32768
  n = int(RATE * STEP); pcm = pcm[:len(pcm) // n * n]
  return 20 * np.log10(np.sqrt((pcm.reshape(-1, n) ** 2).mean(axis=1)) + 1e-6) if len(pcm) else np.array([])

def voice(path):
  """0.5초 칸마다 말소리다움(0~1). 말은 1초 안에도 짧은 쉼이 있고 음악은 거의 없다."""
  r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vn', '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'], capture_output=True)
  pcm = np.frombuffer(r.stdout[:len(r.stdout) // 2 * 2], dtype=np.int16).astype(np.float32) / 32768
  frame, half = RATE // 50, int(STEP * 50)
  if len(pcm) < RATE: return np.array([])
  rms = np.sqrt((pcm[:len(pcm) // frame * frame].reshape(-1, frame) ** 2).mean(axis=1) + 1e-12)
  out = []
  for i in range(0, len(rms) // half * half, half):
    w = rms[i:i + 2 * half]; out.append(min(float((w < 0.5 * w.mean()).mean()) / 0.25, 1.0))
  return np.array(out)

def candidates(levels, total, limit=8, speech=None):
  """시작·마무리 안내를 뺀 구간에서, 소리가 이어지는 10초를 활기찬 순서로."""
  head, tail = min(120, total * .1), min(60, total * .05)
  first, last = head, total - tail - CLIP
  if last <= first: first, last = 0, max(0, total - CLIP)
  w = int(CLIP / STEP); scored = []
  for i in range(int(first / STEP), int(last / STEP) + 1):
    part = levels[i:i + w]
    if len(part) != w: continue
    if speech is not None and len(speech):
      talk = float(np.sort(speech[i:i + w])[:6].mean())   # 가장 음악 같은 3초로 판단해 찬양이 섞인 구간을 뒤로 미룬다.
      if np.median(part) > -45: scored.append((round(talk, 1) * 100 + float(np.median(part)), i * STEP))
    elif part.min() > -50: scored.append((float(np.median(part)), i * STEP))
  picked = []
  for score, at in sorted(scored, reverse=True):
    if all(abs(at - p) >= 30 for p in picked): picked.append(at)
    if len(picked) == limit: break
  return picked or [first + (last - first) * f for f in (.5, .3, .7)]

def picture(path, at, seconds=CLIP):
  """'black' 검은 화면 · 'still' 멈춘 화면 · 'ok'."""
  log = subprocess.run(['ffmpeg', '-hide_banner', '-ss', str(at), '-t', str(seconds), '-i', path, '-an', '-vf', 'blackdetect=d=1:pix_th=0.08,freezedetect=n=0.002:d=5', '-f', 'null', '-'], capture_output=True).stderr.decode(errors='ignore')
  if 'black_start' in log or not re.search(r'frame=\s*[1-9]', log): return 'black'
  return 'still' if 'freeze_start' in log else 'ok'

def choose(path, total, spoken=False):
  spots = candidates(loudness(path), total, speech=voice(path) if spoken else None); still = None
  for at in spots:
    state = picture(path, at)
    if state == 'ok': return at
    if state == 'still' and still is None: still = at
  return still

def wrap(draw, text, font, width, lines=2):
  out, cur = [], ''
  for ch in text:
    if draw.textlength(cur + ch, font=font) > width: out.append(cur.strip()); cur = ch
    else: cur += ch
  out.append(cur.strip())
  if len(out) > lines: out = out[:lines]; out[-1] = out[-1][:-1] + '…'
  return out

def label(path, title, name, day, font_path):
  im = Image.new('RGBA', (1080, 1920), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
  big, small = ImageFont.truetype(font_path, 72), ImageFont.truetype(font_path, 44)
  for i, line in enumerate(wrap(d, title, big, 920)):
    d.text((540, 270 + i * 100), line, font=big, fill='white', anchor='mm', stroke_width=5, stroke_fill=(0, 0, 0, 170))
  d.text((540, 1500), f"{name} · {day.strftime('%Y.%m.%d')}", font=small, fill=(255, 206, 120), anchor='mm', stroke_width=4, stroke_fill=(0, 0, 0, 170))
  im.save(path)

def render(src, at, png, out, sound):
  graph = ('[0:v]fps=30,split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:2,eq=brightness=-0.12[bg];'
           '[b]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2[v];[v][1:v]overlay=0:0,setsar=1,format=yuv420p[out]')
  audio = ['-map', '0:a:0', '-af', f'loudnorm=I=-15:TP=-1.5,afade=t=in:d=0.3,afade=t=out:st={CLIP - .5}:d=0.5,apad'] if sound else ['-map', '2:a']
  extra = [] if sound else ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']
  run(['ffmpeg', '-v', 'error', '-y', '-ss', str(at), '-t', str(CLIP), '-i', src, '-i', png, *extra, '-filter_complex', graph, '-map', '[out]', *audio,
       '-t', str(CLIP), '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-maxrate', '8M', '-bufsize', '16M', '-c:a', 'aac', '-ar', '48000', '-b:a', '160k', '-movflags', '+faststart', out])

def worker_token():
  """수명이 짧은 확인용 토큰. 내려받을 때마다 새로 받는다."""
  req = urllib.request.Request(os.environ['ACTIONS_ID_TOKEN_REQUEST_URL'] + '&audience=ekodi-live-shorts', headers={'authorization': 'bearer ' + os.environ['ACTIONS_ID_TOKEN_REQUEST_TOKEN']})
  with urllib.request.urlopen(req, timeout=30) as r: return json.load(r)['value']

def item_key(item): return f"live-{item['site']}-{item['roomId'][-24:]}"

def make(item, raw, pack, font, out, portrait=None):
  """성공하면 made 항목, 만들지 않으면 이유(문자열)를 돌려준다."""
  if TEST_TITLE.search(item.get('title') or ''): return 'test_title'
  fixed = raw + '.mkv'   # 브라우저 녹화본은 길이 정보가 없어 먼저 다시 담는다(화질 그대로).
  try:
    run(['ffmpeg', '-v', 'error', '-y', '-i', raw, '-c', 'copy', fixed])
    total = duration(fixed)
    if total < MIN_SECONDS: return 'too_short'
    if item['site'] in live_core.SITES and portrait:
      when = datetime.datetime.fromisoformat(item['createdAt'].replace('Z', '+00:00')).astimezone(KST)
      core, title = live_core.SITES[item['site']], (item.get('title') or '').strip() or '라이브방송'
      rel = f"{item['site']}/{when.strftime('%Y-%m-%d-%H%M%S')}.mp4"; os.makedirs(os.path.join(out, item['site']), exist_ok=True)
      if not live_core.make(fixed, total, item['site'], title, when, font, portrait, os.path.join(out, rel), picture, lambda: choose(fixed, total)): return 'no_picture'
      return {'site': item['site'], 'key': item_key(item), 'date': when.strftime('%Y-%m-%d'), 'file': rel, 'live': True,
              'title': f"{title[:55]} 핵심 요약 · {'' if core['name'] in title else core['name'] + ' '}{when.strftime('%Y.%m.%d')}"[:95],
              'caption': f"{title} 라이브방송의 핵심만 모았습니다.\n자세한 내용은 청계면상인회 홈페이지에서 확인하세요.\n\n{core['link']}\n{pack['hashtags']}"[:1900], 'linkUrl': core['link']}
    at = choose(fixed, total, item['site'] in VOICE_SITES)
    if at is None: return 'no_picture'
    when = datetime.datetime.fromisoformat(item['createdAt'].replace('Z', '+00:00')).astimezone(KST)
    title = (item.get('title') or '').strip() or '모임 라이브'
    rel = f"{item['site']}/{when.strftime('%Y-%m-%d-%H%M%S')}.mp4"
    os.makedirs(os.path.join(out, item['site']), exist_ok=True)
    png = raw + '.png'; label(png, title, pack['name'], when, font)
    sound = bool(run(['ffprobe', '-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', fixed]).stdout.strip()) and not (item['site'] in VOICE_SITES and PRAYER_TITLE.search(title))
    render(fixed, at, png, os.path.join(out, rel), sound)
    return {'site': item['site'], 'key': item_key(item), 'date': when.strftime('%Y-%m-%d'), 'file': rel, 'live': True,
            'title': f"{title[:50]} 10초 하이라이트 · {'' if pack['name'] in title else pack['name'] + ' '}{when.strftime('%Y.%m.%d')}"[:95],
            'caption': f"{title} 라이브방송의 한 장면입니다.\n\n{pack['link']}\n{pack['hashtags']}"[:1900], 'linkUrl': pack['link']}
  finally:
    for p in (fixed, raw + '.png'):
      if os.path.exists(p): os.remove(p)

def main():
  ap = argparse.ArgumentParser()
  for k in ('pending', 'manifest', 'packs', 'font', 'out', 'api'): ap.add_argument('--' + k, required=True)
  ap.add_argument('--portrait'); a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
  packs = json.load(open(a.packs, encoding='utf-8'))
  known = json.load(open(a.manifest, encoding='utf-8')) if os.path.exists(a.manifest) else {}
  done = {i['key'] for i in known.get('items', []) + known.get('skipped', [])}
  made, skipped, errors = [], [], 0
  for item in json.load(open(a.pending, encoding='utf-8'))['items']:
    if item_key(item) in done or item['site'] not in packs: continue
    if len(made) == 2: break   # 한 번에 두 편까지. 나머지는 다음 차례에.
    raw = os.path.join(a.out, 'recording.bin')
    try:
      req = urllib.request.Request(f"{a.api}/{item['id']}/media", headers={'authorization': 'Bearer ' + worker_token(), 'user-agent': 'ekodi-live-shorts'})
      with urllib.request.urlopen(req, timeout=120) as r, open(raw, 'wb') as f:
        while chunk := r.read(1 << 20): f.write(chunk)
      if os.path.getsize(raw) != item['bytes']: raise RuntimeError('incomplete download')
      result = make(item, raw, packs[item['site']], a.font, a.out, a.portrait)
      if isinstance(result, dict): made.append(result); print('made', result['file'])
      else: skipped.append({'key': item_key(item), 'date': datetime.datetime.now(KST).strftime('%Y-%m-%d'), 'reason': result}); print('skipped', result)
    except Exception as e:   # 다음 차례에 다시 시도한다.
      errors += 1; print('failed', type(e).__name__)
    finally:
      if os.path.exists(raw): os.remove(raw)
  json.dump(made, open(os.path.join(a.out, 'made.json'), 'w', encoding='utf-8'), ensure_ascii=False)
  json.dump(skipped, open(os.path.join(a.out, 'skipped.json'), 'w', encoding='utf-8'), ensure_ascii=False)
  json.dump({'changed': bool(made or skipped), 'errors': errors}, open(os.path.join(a.out, 'result.json'), 'w'))

if __name__ == '__main__': main()
