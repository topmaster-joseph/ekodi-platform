"""EKODI 라이브 쇼츠 · 방송 녹화본에서 10초를 골라 세로 영상(1080x1920)으로 만든다.
사용: python -I live_highlight.py --jobs jobs.json --media <녹화폴더> --font NotoSansCJK-Bold.ttc --out <폴더>
 - 말소리 구간을 우선한다(찬양 음원의 저작권 신고를 줄이기 위해 음악처럼 끊김이 없는 구간은 뒤로 미룬다).
 - 「기도회」 방송은 기도 대상자 이름이 나갈 수 있어 소리를 뺀다.
 - 외부 음원·사진은 쓰지 않는다."""
import argparse, datetime, json, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W, H, SEC = 1080, 1920, 10
RATE, FRAME = 8000, 160            # 20ms
MIN_SECONDS = 60                   # 이보다 짧은 방송은 점검·오작동으로 보고 만들지 않는다
SITES = {'ekodichurch': {'site': 'ekodi-church', 'name': '에코디교회', 'link': 'https://ekodi.kr/ekodichurch/live/',
                         'tags': '#에코디교회 #무안 #청계면 #교회 #라이브 #Shorts'}}
PRAYER = re.compile(r'기도회|기도모임|중보|철야|심야기도')

def run(cmd, **kw): return subprocess.run(cmd, check=True, **kw)

def loudness(samples):
  n = len(samples) // FRAME
  x = samples[:n * FRAME].astype(np.float32).reshape(n, FRAME) / 32768
  return np.sqrt((x * x).mean(axis=1) + 1e-12)

def candidates(rms, seconds=SEC, limit=12):
  """점수 높은 순서의 시작 초 목록. 처음·끝 준비 시간은 빼고, 말 사이 쉬는 곳에서 시작한다."""
  per = RATE // FRAME; total = len(rms) / per
  if total < seconds: return []
  edge = min(180.0, total * 0.12); size = seconds * per; found = []
  floor = float(np.percentile(rms, 95)) or 1e-6
  for start in np.arange(edge, max(edge + 0.5, total - edge - seconds), 1.0):
    at = int(start * per)
    pause = at + int(np.argmin(rms[at:at + per])) if at + per + size <= len(rms) else at
    w = rms[pause:pause + size]
    if len(w) < size: continue
    level = min(float(w.mean()) / (0.5 * floor), 1.0)
    # 말소리는 초마다 짧은 쉼이 있고 음악은 거의 없다. 초 단위로 재서 가장 낮은 3초를 보면 10초 가운데 음악이 섞인 구간이 걸러진다.
    blocks = w.reshape(seconds, per)
    speech = min(float(np.sort((blocks < 0.5 * blocks.mean(axis=1, keepdims=True)).mean(axis=1))[:3].mean()) / 0.25, 1.0)
    dead = float((w < 0.05 * floor).mean())           # 긴 침묵
    found.append((level * (0.1 + 0.9 * speech) * (1 - min(max(dead - 0.35, 0) * 1.5, 0.9)), pause / per))
  found.sort(reverse=True); picked = []
  for score, start in found:
    if all(abs(start - p) >= seconds for p in picked): picked.append(start)
    if len(picked) == limit: break
  return picked

def visible(video, at, tmp):
  """검은 화면·단색 화면이 아닌지 시작·가운데·끝 세 장을 본다."""
  for i, t in enumerate((at + 0.5, at + SEC / 2, at + SEC - 0.5)):
    p = os.path.join(tmp, f'probe{i}.png')
    if os.path.exists(p): os.remove(p)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{t:.2f}', '-i', video, '-frames:v', '1', '-vf', 'scale=160:-2', p])
    if not os.path.exists(p): return False
    a = np.asarray(Image.open(p).convert('L'), dtype=np.float32)
    if a.std() < 8 or a.mean() < 10: return False
  return True

def fit(draw, text, font_path, size, width):
  while size > 34:
    f = ImageFont.truetype(font_path, size)
    if draw.textlength(text, font=f) <= width: return f, text
    size -= 4
  f = ImageFont.truetype(font_path, size)
  while text and draw.textlength(text + '…', font=f) > width: text = text[:-1]
  return f, text + '…'

def overlay(path, font_path, title, site, day):
  im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
  def line(text, y, size, fill):
    f, t = fit(d, text, font_path, size, W - 140)
    d.text(((W - d.textlength(t, font=f)) / 2, y), t, font=f, fill=fill, stroke_width=3, stroke_fill=(10, 26, 20, 255))
  line(title, 330, 84, (255, 255, 255, 255))
  d.rectangle([(W // 2 - 90, 466), (W // 2 + 90, 474)], fill=(238, 214, 150, 255))
  line(f'{site} · {day.strftime("%Y.%m.%d")}', 1440, 52, (238, 214, 150, 255))
  im.save(path)

def render(video, start, out, text_png, mute):
  graph = (f'[0:v]split=2[a][b];[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=28:2,eq=brightness=-0.22[bg];'
           f'[b]scale={W}:{H}:force_original_aspect_ratio=decrease:force_divisible_by=2[fg];'
           f'[bg][fg]overlay=(W-w)/2:(H-h)/2[v0];[v0][1:v]overlay=0:0,fps=30,setsar=1,format=yuv420p[v]')
  cmd = ['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.2f}', '-i', video, '-i', text_png]
  if mute: cmd += ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-filter_complex', graph, '-map', '[v]', '-map', '2:a']
  else: cmd += ['-filter_complex', graph + f';[0:a:0]aresample=44100,loudnorm=I=-16:TP=-1.5,afade=t=in:d=0.2,afade=t=out:st={SEC - 0.4}:d=0.4[s]', '-map', '[v]', '-map', '[s]']
  run(cmd + ['-t', str(SEC), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', out])

def make(job, media, font, out):
  cfg = SITES[job['tenant']]; rec = job['id']
  work = os.path.join(out, 'work'); os.makedirs(work, exist_ok=True)
  # 브라우저 녹화본(webm)에는 길이·탐색 정보가 없어 먼저 다시 묶는다(화질 변화 없음).
  fixed = os.path.join(work, 'fixed.mkv'); pcm = os.path.join(work, 'audio.raw')
  run(['ffmpeg', '-v', 'error', '-y', '-fflags', '+genpts', '-i', os.path.join(media, rec), '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', fixed])
  probe = json.loads(run(['ffprobe', '-v', 'error', '-show_streams', '-show_format', '-of', 'json', fixed], capture_output=True, text=True).stdout)
  length = float(probe['format'].get('duration') or 0)
  if length < MIN_SECONDS: return None, 'too_short'
  audio = any(s['codec_type'] == 'audio' for s in probe['streams'])
  starts = []
  if audio:
    run(['ffmpeg', '-v', 'error', '-y', '-i', fixed, '-map', '0:a:0', '-af', 'aresample=async=1', '-ac', '1', '-ar', str(RATE), '-f', 's16le', pcm])
    rms = loudness(np.memmap(pcm, dtype=np.int16, mode='r')); audio = float(rms.max()) > 0.004
    if audio: starts = candidates(rms)
  if not starts: starts = [length * r for r in (0.5, 0.35, 0.65, 0.25, 0.75) if length * r + SEC < length]
  start = next((s for s in starts if visible(fixed, s, work)), None)
  if start is None: return None, 'no_visible_picture'
  kst = datetime.datetime.fromisoformat(job['createdAt'].replace('Z', '+00:00')).astimezone(datetime.timezone(datetime.timedelta(hours=9)))
  title = re.sub(r'\s+', ' ', str(job.get('title') or '')).strip() or f"{cfg['name']} 라이브"
  file = f"{cfg['site']}/{kst.strftime('%Y-%m-%d-%H%M%S')}.mp4"
  os.makedirs(os.path.join(out, cfg['site']), exist_ok=True)
  png = os.path.join(work, 'text.png'); overlay(png, font, title, cfg['name'], kst)
  render(fixed, start, os.path.join(out, file), png, (not audio) or bool(PRAYER.search(title)))
  suffix = f" | {cfg['name']} {kst.strftime('%Y.%m.%d')} #Shorts"
  return {'site': cfg['site'], 'key': f"{cfg['site']}-live-{rec}", 'kind': 'live', 'date': kst.strftime('%Y-%m-%d'), 'file': file,
          'title': title[:95 - len(suffix)] + suffix, 'caption': f"{title}\n{kst.strftime('%Y년 %m월 %d일')} {cfg['name']} 라이브 방송의 10초입니다.\n\n라이브 보기: {cfg['link']}\n{cfg['tags']}",
          'linkUrl': cfg['link']}, ''

def main():
  ap = argparse.ArgumentParser()
  for k in ('jobs', 'media', 'font', 'out'): ap.add_argument('--' + k, required=True)
  a = ap.parse_args(); made, skipped = [], []
  os.makedirs(a.out, exist_ok=True)
  for job in json.load(open(a.jobs, encoding='utf-8')):
    item, why = make(job, a.media, a.font, a.out)
    if item: made.append(item); print('made', item['file'])
    else: skipped.append({'id': job['id'], 'reason': why, 'date': job['createdAt'][:10]}); print('skipped', why)
  json.dump(made, open(os.path.join(a.out, 'made.json'), 'w', encoding='utf-8'), ensure_ascii=False)
  json.dump(skipped, open(os.path.join(a.out, 'skipped.json'), 'w', encoding='utf-8'), ensure_ascii=False)

if __name__ == '__main__': main()
