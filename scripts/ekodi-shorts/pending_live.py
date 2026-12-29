"""EKODI 라이브 쇼츠 · 아직 쇼츠로 만들지 않은 공개 방송 녹화본을 고른다(D1 읽기 전용).
사용: python -I pending_live.py --sql               → 조회문 출력
      python -I pending_live.py <d1응답.json> <manifest.json|없음> <jobs.json>"""
import json, os, re, sys
TENANTS = ('ekodichurch',)
# 누구나 볼 수 있던 방송만(anonymous_viewers_enabled=1). 친교·행사 방송은 mode가 meeting이라 포함하고,
# 로그인해야 들어오는 모임·상담·종단간 암호화 방은 조회 단계에서 뺀다.
SQL = f"""SELECT r.id AS id, r.tenant_id AS tenant, r.storage_key AS storageKey, r.created_at AS createdAt, COALESCE(NULLIF(r.title,''),m.title) AS title
FROM realtime_recordings r JOIN realtime_rooms m ON m.id=r.room_id
WHERE r.tenant_id IN ({','.join(f"'{t}'" for t in TENANTS)}) AND r.status='ready' AND r.byte_size>2000000
AND r.created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days')
AND m.anonymous_viewers_enabled=1 AND m.security_profile='standard' AND m.mode IN ('public_broadcast','worship','education','webinar','meeting')
ORDER BY r.created_at DESC LIMIT 6"""
TEST = re.compile(r'테스트|리허설|점검|연습|\btest\b|rehearsal|canary|e2e', re.I)
SAFE_ID = re.compile(r'^[A-Za-z0-9_-]{4,80}$'); SAFE_KEY = re.compile(r'^live-recordings/[A-Za-z0-9_./-]+\.(webm|mp4)$')

def pending(rows, manifest):
  done = {i['key'] for i in manifest.get('items', [])}; skip = {s['id'] for s in manifest.get('liveSkipped', [])}
  return [r for r in rows if r['tenant'] in TENANTS and SAFE_ID.match(r['id']) and SAFE_KEY.match(r['storageKey'] or '') and '..' not in r['storageKey']
          and not TEST.search(r['title'] or '') and r['id'] not in skip and not any(k.endswith(f"-live-{r['id']}") for k in done)][:3]

if __name__ == '__main__':
  if sys.argv[1] == '--sql': print(' '.join(SQL.split())); sys.exit()
  answer = json.load(open(sys.argv[1], encoding='utf-8'))
  if not answer.get('success'): sys.exit('D1 조회 실패')
  rows = answer['result'][0]['results']
  manifest = json.load(open(sys.argv[2], encoding='utf-8')) if os.path.exists(sys.argv[2]) else {}
  jobs = pending(rows, manifest)
  json.dump(jobs, open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False)
  print(f'public recordings {len(rows)}, to make {len(jobs)}')
