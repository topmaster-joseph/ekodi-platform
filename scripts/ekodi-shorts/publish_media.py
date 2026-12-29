"""EKODI 쇼츠 공장 · 렌더 결과를 media/shorts 작업폴더에 옮기고 manifest를 14일치로 정리한다.
사용: python -I publish_media.py <렌더폴더> <media폴더> <YYYY-MM-DD>"""
import json, os, shutil, sys, datetime
src, dst, day = sys.argv[1], sys.argv[2], sys.argv[3]
made = json.load(open(os.path.join(src, 'made.json'), encoding='utf-8'))
path = os.path.join(dst, 'manifest.json')
manifest = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {'items': []}
keep_from = datetime.date.fromisoformat(day) - datetime.timedelta(days=14)
skip_path = os.path.join(src, 'skipped.json')
new_skips = json.load(open(skip_path, encoding='utf-8')) if os.path.exists(skip_path) else []
skipped = [i for i in manifest.get('skipped', []) if datetime.date.fromisoformat(i['date']) >= keep_from] + new_skips
items = [i for i in manifest.get('items', []) if datetime.date.fromisoformat(i['date']) >= keep_from and i['key'] not in {m['key'] for m in made}]
for root, _, files in os.walk(dst):
  if '.git' in root: continue
  for f in files:
    if f.endswith('.mp4') and datetime.date.fromisoformat(f[:10]) < keep_from: os.remove(os.path.join(root, f))
now = datetime.datetime.now(datetime.timezone.utc).isoformat()
for m in made:
  os.makedirs(os.path.join(dst, m['site']), exist_ok=True)
  shutil.copy(os.path.join(src, m['file']), os.path.join(dst, m['file']))
  items.append({**m, 'assetUrl': f"https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/media/shorts/{m['file']}", 'createdAt': now})
json.dump({'generator': 'ekodi-shorts-factory', 'updatedAt': now, 'items': sorted(items, key=lambda i: i['date'], reverse=True), 'skipped': skipped}, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(os.path.join(dst, 'README.md'), 'w', encoding='utf-8').write('EKODI 쇼츠 공장 임시 보관소 — 자동 생성, 14일 뒤 자동 삭제. 코드 브랜치가 아닙니다.\n')
