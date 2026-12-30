"""EKODI 쇼츠 공장 · 사이트 특성별 세로 영상(1080x1920, 약 20초) 렌더러.
사용: python -I render_shorts.py --packs content-packs.json --font NotoSansKR.ttf --out out --date 2026-12-11
--root·--serif·--portrait를 주면 교회·선교회는 그날의 매일묵상 30초 영상(render_devotion.py)으로 만들고, 승인된 본문이 없는 날만 문구 카드를 쓴다.
문구 카드 4장을 테마 색으로 그리고 ffmpeg로 잇는다. 외부 사진·음원은 쓰지 않는다(저작권·초상권 안전)."""
import argparse, json, os, subprocess, sys, datetime
from PIL import Image, ImageDraw, ImageFont

THEMES = {
  'church':  {'bg': [(20, 52, 38), (54, 104, 72)], 'fg': (255, 255, 255), 'accent': (238, 214, 150)},
  'mission': {'bg': [(22, 44, 86), (58, 104, 160)], 'fg': (255, 255, 255), 'accent': (255, 206, 120)},
  'local':   {'bg': [(86, 46, 22), (170, 102, 48)], 'fg': (255, 255, 255), 'accent': (255, 236, 170)},
}
W, H, SEC = 1080, 1920, 5

def gradient(c1, c2):
  mask = Image.linear_gradient('L').resize((W, H))
  return Image.composite(Image.new('RGB', (W, H), c2), Image.new('RGB', (W, H), c1), mask)

def card(text, theme, font_path, index, total, site_name, small=False):
  base = gradient(*theme['bg']); d = ImageDraw.Draw(base)
  size = 64 if small else 92
  font = ImageFont.truetype(font_path, size); tag = ImageFont.truetype(font_path, 44)
  lines = text.split('\n'); lh = int(size * 1.45); top = (H - lh * len(lines)) // 2
  for i, line in enumerate(lines):
    w = d.textlength(line, font=font); d.text(((W - w) / 2, top + i * lh), line, font=font, fill=theme['fg'])
  d.rectangle([(W // 2 - 90, top - 70), (W // 2 + 90, top - 62)], fill=theme['accent'])
  w = d.textlength(site_name, font=tag); d.text(((W - w) / 2, H - 260), site_name, font=tag, fill=theme['accent'])
  for i in range(total):
    x = W // 2 - (total - 1) * 22 + i * 44; d.ellipse([(x - 9, H - 170), (x + 9, H - 152)], fill=theme['accent'] if i == index else (200, 200, 200))
  return base

def main():
  ap = argparse.ArgumentParser(); ap.add_argument('--packs'); ap.add_argument('--font'); ap.add_argument('--out'); ap.add_argument('--date')
  ap.add_argument('--root'); ap.add_argument('--serif'); ap.add_argument('--portrait'); ap.add_argument('--voice-model', default=''); ap.add_argument('--voice-preview', action='store_true'); ap.add_argument('--offline', action='store_true')
  a = ap.parse_args(); packs = json.load(open(a.packs, encoding='utf-8'))
  day = datetime.date.fromisoformat(a.date); ordinal = day.toordinal(); made = []
  if a.root and a.serif and a.portrait:
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # python -I에서는 스크립트 폴더가 빠진다
    import render_devotion
    made = render_devotion.make(a.root, a.out, day, a.font, a.serif, a.portrait, a.voice_model, a.voice_preview, not a.offline)
  done = {m['site'] for m in made}
  for site, pack in packs.items():
    if site.startswith('_') or site in done or pack.get('daily') is False: continue   # 상인회는 행사·라이브가 있을 때만(2026-12-30 회장 지시)
    s = pack['sets'][ordinal % len(pack['sets'])]; theme = THEMES[pack['theme']]
    work = os.path.join(a.out, site, 'frames'); os.makedirs(work, exist_ok=True)
    frames = []
    for i, text in enumerate(s):
      p = os.path.join(work, f'{i}.png'); card(text, theme, a.font, i, len(s), pack['name'], small=len(text) > 34).save(p); frames.append(p)
    out = os.path.join(a.out, site, f'{a.date}.mp4'); inputs = []
    for p in frames: inputs += ['-loop', '1', '-t', str(SEC), '-i', p]
    chain = ''.join(f'[{i}:v]scale={W}:{H},zoompan=z=\'min(zoom+0.0006,1.06)\':d={SEC*30}:s={W}x{H}:fps=30,setsar=1[v{i}];' for i in range(len(frames)))
    xf, prev, off = '', 'v0', 0
    for i in range(1, len(frames)):
      off += SEC - 1; xf += f'[{prev}][v{i}]xfade=transition=fade:duration=1:offset={off}[x{i}];'; prev = f'x{i}'
    cmd = ['ffmpeg', '-v', 'error', '-y', *inputs, '-f', 'lavfi', '-t', str(SEC * len(frames) - (len(frames) - 1)), '-i', 'anullsrc=r=44100:cl=stereo',
           '-filter_complex', (chain + xf).rstrip(';'), '-map', f'[{prev}]', '-map', f'{len(frames)}:a', '-shortest',
           '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', out]
    subprocess.run(cmd, check=True)
    title = f"{s[0]} · {pack['name']} {day.strftime('%Y.%m.%d')}"
    caption = '\n'.join(t.replace('\n', ' ') for t in s[1:]) + f"\n\n{pack['link']}\n{pack['hashtags']}"
    made.append({'site': site, 'key': f'{site}-{a.date}', 'date': a.date, 'file': f'{site}/{a.date}.mp4', 'title': title[:95], 'caption': caption[:1900], 'linkUrl': pack['link']})
  json.dump(made, open(os.path.join(a.out, 'made.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

if __name__ == '__main__': main()
