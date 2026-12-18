# EKODI 예약주기 자동 조절 기록 (EKODI-SCHED-GOVERNOR-001)

에코디 오케스트레이터는 매일 시스템 상황을 보고 `config/schedule-governor-policy.json`에 정해진 범위 안에서만 예약 주기를 조절합니다. 근거가 되는 신호는 Cloudflare 운영 사용량(CF-QUOTA-001)과 감시 작업의 최근 실패입니다. 모든 판단은 아래에 시간순으로 기록됩니다.

- 승인: 최고관리자, 2026-12-04 ("시스템 상황을 종합적으로 판단해서 예약주기 같은 것은 에코디 지휘하에 자동으로 조절해. 기록에 남기고")
- 조절 규칙
  - 사용량이 70% 이상이거나 보호 상태이면 한 단계씩 늦춘다.
  - 50% 이상이면 최대 1단계까지 늦춘다.
  - 30% 미만이면 한 단계씩 기본 주기로 되돌린다.
  - 같은 작업은 20시간 안에 다시 바꾸지 않는다.
  - 한 번에 최대 6건까지 바꾼다.
  - 기본 주기보다 빠르게는 바꾸지 않는다.
  - 최근 실패가 있는 감시 작업은 늦추지 않는다.
- 자동 조절 제외: 결제 대사, 큐티인 주문 알림, 인증, 백업, 사이트 배포 시간대, DB 유지, 출판처럼 늦추면 피해가 생기는 작업
- 변경은 `ai/ekodi/schedule-governor-<날짜>` PR로 올라가며, 다른 변경과 같은 검증·배포 절차를 거칩니다.
- 현재 단계: `config/schedule-governor-state.json` · 전체 예약작업: `docs/EKODI-SCHEDULED-JOBS.md`

## 기록

## 2026-12-14 14:58 UTC — 사용량 22.4% (high, normal)
- `wrangler.marketing-publishing.toml`: `*/5 * * * *` (5분마다, 하루 288회) → `*/15 * * * *` (15분마다, 하루 96회) — 사용량 22.4% (high) — 주기 완화
- `wrangler.marketing-domains.toml`: `*/10 * * * *` (10분마다, 하루 144회) → `*/20 * * * *` (20분마다, 하루 72회) — 사용량 22.4% (high) — 주기 완화
- `.github/workflows/watch-ekodi-church-source.yml`: `*/15 * * * *` (15분마다, 하루 96회) → `*/30 * * * *` (30분마다, 하루 48회) — 사용량 22.4% (high) — 주기 완화
- `.github/workflows/reconcile-orchestrator-completions.yml`: `*/15 * * * *` (15분마다, 하루 96회) → `*/30 * * * *` (30분마다, 하루 48회) — 사용량 22.4% (high) — 주기 완화
- `.github/workflows/autonomous-discovery-cycle.yml`: `17 * * * *` (매시 17분, 하루 24회) → `17 */2 * * *` (2시간마다 17분 (매일), 하루 12회) — 사용량 22.4% (high) — 주기 완화
- `.github/workflows/ecosystem-performance-watch.yml`: `37 * * * *` (매시 37분, 하루 24회) → `37 */2 * * *` (2시간마다 37분 (매일), 하루 12회) — 사용량 22.4% (high) — 주기 완화
