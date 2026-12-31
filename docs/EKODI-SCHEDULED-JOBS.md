# EKODI 예약작업 전체 기록

> 이 문서는 `config/scheduled-jobs-registry.json`에서 자동 생성됩니다. 직접 고치지 말고 레지스트리를 고친 뒤 `node scripts/scheduled-jobs-inventory.mjs --write-doc`을 실행하세요.
> 자동 점검: `test/scheduled-jobs-registry.test.mjs` — 저장소의 모든 예약작업이 레지스트리에 있고, 목적·이유가 적혀 있으며, 이 문서가 최신인지 확인합니다.

- 기준일: 2026-12-06
- 전체 예약작업: **87건** (GitHub Actions 66 · Cloudflare Worker 17 · Supabase 4)
- 이유가 아직 확인되지 않은 항목: **36건** (`확인필요`) — 알게 되는 대로 레지스트리의 `reason`을 채웁니다.
- 하루 실행 횟수(대략): GitHub Actions **645회**, Cloudflare Worker·Supabase **976회**
- 자주 도는 작업(하루 96회 이상): Admin Availability Watch(96회/일), ekodi-mall-api(144회/일), ekodi-auth-api-development(144회/일), ekodi-auth-api(144회/일), ekodi-marketing-domain-api-development(144회/일), ekodi-marketing-publishing-api(96회/일) — Cloudflare 크론 실행이 무료 요금제 요청 한도에 얼마나 잡히는지는 공식 문서 확인필요
- 시간은 모두 UTC로 설정되어 있고, 표의 "한국시간" 열은 +9시간으로 환산한 값입니다.

## 운영 원칙

1. 예약작업을 새로 만들거나 시각을 바꾸는 PR은 레지스트리에 **목적(purpose)·이유(reason)·결정일(decided)**을 함께 적는다. 빠지면 자동 점검이 실패한다.
2. 시각을 바꾸기 전에 Cloudflare 사용량 정책 CF-QUOTA-001(`config/cloudflare-production-quota-guard.json`, 무료 요금제 하루 요청 100,000건)을 확인한다.
3. 정각(:00)은 GitHub 예약 실행이 몰리는 시간이므로 가능하면 피한다.
4. 개별 결정 문서가 있으면 `decisionDoc`에 연결한다 (예: Shared Site 배포 시각).
5. **자동 조절:** 에코디 오케스트레이터가 매일 09:53 KST에 사용량(CF-QUOTA-001)과 감시 실패를 보고 `config/schedule-governor-policy.json`에 정한 작업만 정해진 범위 안에서 늦추거나 되돌린다. 모든 판단은 `docs/EKODI-SCHEDULE-GOVERNOR-LOG.md`에 남는다 (EKODI-SCHED-GOVERNOR-001).

## 목록

| 플랫폼 | 위치 | 작업 | 크론(UTC) | 한국시간 | 하루 실행 | 목적 | 이유·근거 |
|---|---|---|---|---|---|---|---|
| GitHub Actions | `.github/workflows/admin-availability-watch.yml` | Admin Availability Watch | `*/15 * * * *` | 15분마다 | 96 | 관리자 화면(ekodi.kr/admin) 접속 가능 여부 감시 | 2026-12-12 최고관리자: ekodi.kr 가용성 감시는 15분 주기를 유지한다. 30분으로 늦추면 멈춤을 알아차리는 시간이 두 배가 되고, 그렇게 얻는 절감은 하루 48회뿐이다. 자동 조절 대상에서 제외(schedule-governor-policy.json fixed). |
| GitHub Actions | `.github/workflows/autonomous-discovery-cycle.yml` | EKODI Autonomous Discovery Cycle | `17 */2 * * *` | 2시간마다 17분 (매일) | 12 | 자율 발견 주기 — 새 기술·개선 후보 수집 | 확인필요 | 자동 조절 2026-12-31: 사용량 55.3% (high) — 주기 완화 (EKODI-SCHED-GOVERNOR-001, 기본 17 * * * *) |
| GitHub Actions | `.github/workflows/autonomous-technology-radar.yml` | EKODI Autonomous Technology Radar | `23 21 * * 0` | 매주 월요일 06:23 | 0.14 | 주간 기술 레이더 — 신기술 평가 후보 정리 | 확인필요 |
| GitHub Actions | `.github/workflows/backup-ekodi-core.yml` | Backup EKODI Core | `30 18 * * *` | 매일 03:30 | 1 | 핵심 데이터 정기 백업 | 이용이 가장 적은 새벽 03:30 KST에 실행 (시간 선택 근거 문서는 확인필요) |
| GitHub Actions | `.github/workflows/board-anonymous-write-live-canary.yml` | EKODI Board Anonymous Write Live Canary | `17 23 * * *` | 매일 08:17 | 1 | 게시판 익명 글쓰기 운영 점검(카나리) | 확인필요 |
| GitHub Actions | `.github/workflows/cgma-ai-education-health-watch.yml` | CGMA AI Education Survey Health Watch | `23 * * * *` | 매시 23분 | 24 | 상인회 AI교육 설문 페이지(ekodi.kr/cgma/ai-education) 정상 여부 감시 | CGMA-AIEDU-RETIRE-001: D1 기반 설문이 계속 제공되는지 매시 읽기 전용 확인 (파일 주석) |
| GitHub Actions | `.github/workflows/cgma-board-health-watch.yml` | CGMA Board Independent Health Watch | `3 * * * *` | 매시 03분 | 24 | 상인회 게시판 독립 상태 감시 | SCHED-PHASE-001: 매시 :17에 6개 작업이 동시에 깨어나 API 할당량을 한꺼번에 소진했다. 빈도가 아니라 위상을 분산한다(횟수 불변). |
| GitHub Actions | `.github/workflows/church-canonical-offline-staging.yml` | EKODI Church Canonical Offline Staging Candidate | `53 14 * * *` | 매일 23:53 | 1 | 교회 홈페이지 스테이징 산출물 매일 갱신(운영 반영 없음) | 보호된 main에서 배포 권한 없이 공개 산출물 증거만 갱신 (파일 주석) |
| GitHub Actions | `.github/workflows/cloudflare-account-hygiene.yml` | Cloudflare Account Hygiene | `17 18 * * *` | 매일 03:17 | 1 | Cloudflare 계정 정리 점검(불필요 자원 확인) | 부하가 적은 새벽 03:17 KST (확인필요) |
| GitHub Actions | `.github/workflows/cloudflare-account-pool-health.yml` | Cloudflare Account Pool Health | `35 0 * * *` | 매일 09:35 | 1 | Cloudflare 계정 풀 상태 점검 | 확인필요 |
| GitHub Actions | `.github/workflows/cloudflare-web-domain-inventory.yml` | Cloudflare First-Party Web Domain Inventory | `37 17 * * 1` | 매주 화요일 02:37 | 0.14 | 에코디 웹 도메인 주간 전수 목록 | 확인필요 |
| GitHub Actions | `.github/workflows/configure-personal-ai-oauth.yml` | Configure EKODI Personal AI OAuth | `17 * * * *` | 매시 17분 | 24 | 개인 AI(OAuth) 연결 설정 점검·수렴 | 확인필요 |
| GitHub Actions | `.github/workflows/data-store-readonly-watch.yml` | EKODI Data Store Read-Only Watch | `7 * * * *` | 매시 07분 | 24 | 데이터 저장소 읽기 전용 상태 감시 | 매시 07분 — 다른 감시(+15 오케스트레이터, +37 운영)와 겹치지 않게 분산 (ekodi-native-operations-watch.yml 주석) |
| GitHub Actions | `.github/workflows/deploy-ekodi-lab-homepage.yml` | Deploy EKODI Lab Homepage | `37 */4 * * *` | 4시간마다 37분 (매일) | 6 | 에코디 연구소(Lab) 홈페이지 배포 수렴 | 확인필요 |
| GitHub Actions | `.github/workflows/deploy-marketing-pages.yml` | Deploy Marketing AI Pages | `23 * * * *` | 매시 23분 | 24 | 마케팅 AI 페이지 배포 수렴 | 2026-08-19 공통 셸 운영 계약에 따라 정기 수렴 (파일 주석, 세부 확인필요) |
| GitHub Actions | `.github/workflows/deploy-site-core.yml` | Deploy EKODI Shared Site Core | `17 0-5 * * *` | 매일 09:17, 10:17, 11:17, 12:17, 13:17, 14:17 | 6 | 공통 사이트(Shared Site Core) 운영 배포 | Cloudflare 무료 요금제 하루 요청 100,000건 보호(CF-QUOTA-001) — 한도 초기화(09:00 KST) 직후 낮 시간대로 배포 분산, 최고관리자 기억(일괄 배포 시 부하)과 일치 |
| GitHub Actions | `.github/workflows/device-agent-production-verification.yml` | Device Agent Production Verification | `20 * * * *` | 매시 20분 | 24 | PC 장치 에이전트 운영 검증 | SCHED-PHASE-001: 매시 :17에 6개 작업이 동시에 깨어나 API 할당량을 한꺼번에 소진했다. 빈도가 아니라 위상을 분산한다(횟수 불변). |
| GitHub Actions | `.github/workflows/ecosystem-performance-watch.yml` | Ecosystem Performance Watch | `37 */2 * * *` | 2시간마다 37분 (매일) | 12 | 에코디 전체 성능 감시 | 확인필요 | 자동 조절 2026-12-31: 사용량 55.3% (high) — 주기 완화 (EKODI-SCHED-GOVERNOR-001, 기본 37 * * * *) |
| GitHub Actions | `.github/workflows/education-release-continuity.yml` | EKODI Education Guarded Release Continuity | `27 * * * *` | 매시 27분 | 24 | 교육(ekodi.kr/edu) 배포 연속성 확인 | SCHED-PHASE-001: 매시 :17 등에 작업이 동시에 깨어나 API 할당량을 한꺼번에 소진했다. 빈도가 아니라 위상을 분산한다(횟수 불변). |
| GitHub Actions | `.github/workflows/ekodi-ai-orchestration-gate.yml` | EKODI AI Orchestration Gate | `17 3 * * *` | 매일 12:17 | 1 | AI 오케스트레이션 게이트 일일 점검 | 확인필요 |
| GitHub Actions | `.github/workflows/ekodi-credential-broker.yml` | EKODI Credential Broker | `17 0 * * 1` | 매주 월요일 09:17 | 0.14 | 에코디 발급 키 만료 점검(읽기 전용) — 14일 이내 만료 시 회전 요청 PR 생성, 발급 장치 키 30일 전 갱신 안내 | 운영자 지시 '만료전 자동교체 해' — 예약 실행엔 영수증이 없어 직접 교체 대신 승인 PR 경로로 교체 |
| GitHub Actions | `.github/workflows/ekodi-native-operations-watch.yml` | EKODI Native Operations Watch | `37 * * * *` | 매시 37분 | 24 | 에코디 운영 감시 — 매시 점검·일일 요약·주간 작업 | 매시 37분은 DB 감시(+07)·오케스트레이터(+15)와 분산, 08:45 KST 일일 요약 (파일 주석) |
| GitHub Actions | `.github/workflows/ekodi-native-operations-watch.yml` | EKODI Native Operations Watch | `45 23 * * *` | 매일 08:45 | 1 | 에코디 운영 감시 — 매시 점검·일일 요약·주간 작업 | 매시 37분은 DB 감시(+07)·오케스트레이터(+15)와 분산, 08:45 KST 일일 요약 (파일 주석) |
| GitHub Actions | `.github/workflows/ekodi-native-operations-watch.yml` | EKODI Native Operations Watch | `0 23 * * 0` | 매주 월요일 08:00 | 0.14 | 에코디 운영 감시 — 매시 점검·일일 요약·주간 작업 | 매시 37분은 DB 감시(+07)·오케스트레이터(+15)와 분산, 08:45 KST 일일 요약 (파일 주석) |
| GitHub Actions | `.github/workflows/ekodi-native-operations-watch.yml` | EKODI Native Operations Watch | `26 23 * * 2` | 매주 수요일 08:26 | 0.14 | 에코디 운영 감시 — 매시 점검·일일 요약·주간 작업 | 매시 37분은 DB 감시(+07)·오케스트레이터(+15)와 분산, 08:45 KST 일일 요약 (파일 주석) |
| GitHub Actions | `.github/workflows/free-tier-resource-governor.yml` | Free Tier Resource Governor | `45 0 * * *` | 매일 09:45 | 1 | 무료 요금제 자원 사용량 관리(한도 초과 방지) | 무료 한도 초기화(09:00 KST) 직후 09:45에 일일 수집 (확인필요) |
| GitHub Actions | `.github/workflows/github-governance-audit.yml` | EKODI GitHub Governance Audit | `17 */6 * * *` | 6시간마다 17분 (매일) | 4 | GitHub 거버넌스(권한·보호 규칙) 감사 | 확인필요 |
| GitHub Actions | `.github/workflows/international-maturity-audit.yml` | International Maturity Audit | `20 21 * * 0` | 매주 월요일 06:20 | 0.14 | 다국어·국제화 성숙도 주간 감사 | 확인필요 |
| GitHub Actions | `.github/workflows/mall-seo-probe.yml` | EKODI Mall SEO Probe | `23 20 * * 0` | 매주 월요일 05:23 | 0.14 | 에코디몰 검색 노출(사이트맵·robots·IndexNow·메타) 주간 점검 | SEARCH-EXPOSURE-FIX-20261128: 수동 전용이라 10/30 이후 멈춰 있던 점검을 주 1회 자동화 (파일 주석) |
| GitHub Actions | `.github/workflows/monitor.yml` | EKODI site monitor | `51 * * * *` | 매시 51분 | 24 | 에코디 사이트 상태 모니터 | SCHED-PHASE-001: 매시 :17 등에 작업이 동시에 깨어나 API 할당량을 한꺼번에 소진했다. 빈도가 아니라 위상을 분산한다(횟수 불변). |
| GitHub Actions | `.github/workflows/reconcile-ekodi-church-homepage.yml` | Reconcile EKODI Church Production | `33 * * * *` | 매시 33분 | 24 | 교회 홈페이지 운영 상태 수렴 | SCHED-PHASE-001: 매시 :17 등에 작업이 동시에 깨어나 API 할당량을 한꺼번에 소진했다. 빈도가 아니라 위상을 분산한다(횟수 불변). |
| GitHub Actions | `.github/workflows/reconcile-independent-board-release.yml` | EKODI Independent Board Release Reconciliation | `47 * * * *` | 매시 47분 | 24 | 독립 게시판 배포 수렴 | SCHED-PHASE-001: 매시 :17 등에 작업이 동시에 깨어나 API 할당량을 한꺼번에 소진했다. 빈도가 아니라 위상을 분산한다(횟수 불변). |
| GitHub Actions | `.github/workflows/reconcile-orchestrated-pr-continuity.yml` | EKODI Orchestrated PR Continuity Reconciliation | `11,41 * * * *` | 매시 11·41분 | 48 | 오케스트레이터 PR 연속성 수렴(멈춘 배포용 PR 처리) | 확인필요 |
| GitHub Actions | `.github/workflows/reconcile-orchestrator-completions.yml` | Reconcile EKODI Orchestrator Completions | `*/30 * * * *` | 30분마다 | 48 | 오케스트레이터 완료 작업 수렴 | 확인필요 | 자동 조절 2026-12-31: 사용량 55.3% (high) — 주기 완화 (EKODI-SCHED-GOVERNOR-001, 기본 */15 * * * *) |
| GitHub Actions | `.github/workflows/schedule-governor.yml` | EKODI Schedule Governor | `53 0 * * *` | 매일 09:53 | 1 | 예약주기 자동 조절 — 사용량·실패 신호를 보고 정해진 범위 안에서 주기 완화·복귀 (EKODI-SCHED-GOVERNOR-001) | Cloudflare 일일 한도 초기화(09:00 KST)와 Free Tier Governor(09:45) 다음인 09:53 KST에 하루 1회 판단 — 최고관리자 지시(2026-12-04) |
| GitHub Actions | `.github/workflows/seonammedi-crawl-alert.yml` | SeonamMedi Crawl Self-Watch | `45 */2 * * *` | 2시간마다 45분 (매일) | 12 | 서남권국립의대 뉴스 수집 자체 감시 — 이상 시 최고관리자 알림 | 수집이 멈추면 GitHub 이슈로 휴대폰 알림 (파일 주석) |
| GitHub Actions | `.github/workflows/seonammedi-news-monitor-runner.yml` | SeonamMedi News Monitor (Runner Egress) | `25 * * * *` | 매시 25분 | 24 | 서남권국립의대 뉴스 수집(GitHub 러너 경유) | Google News·Bing이 Cloudflare Workers 접속을 거부(503)해 GitHub 러너에서 매시 수집 (파일 주석) |
| GitHub Actions | `.github/workflows/local-news-collect.yml` | Cheonggye Local News Collect | `50 */4 * * *` | 4시간마다 50분 (매일) | 6 | 청계잇다 지역소식 수집(제목·짧은 설명·출처 링크) | 대학·공공기관·상가의 새 소식을 하루 여섯 번 반영. 일부 사이트가 Workers 접속을 거절해 GitHub 러너에서 수집 |
| GitHub Actions | `.github/workflows/source-integrity-audit.yml` | Low-load Source Integrity Audit | `37 18 * * *` | 매일 03:37 | 1 | 소스 무결성 감사(저부하) | 03:37 KST 저부하 시간, 운영 점검은 상한·압력 제한 (파일 주석) |
| GitHub Actions | `.github/workflows/submit-seonammedi-indexnow.yml` | Submit SeonamMedi Search IndexNow | `31 0 * * *` | 매일 09:31 | 1 | 서남권국립의대 검색엔진 색인 요청(IndexNow) | 배포 없이 바뀐 주소도 포함하려고 매일 실행, 1회 3건 이내 (파일 주석) |
| GitHub Actions | `.github/workflows/supabase-free-plan-liveness.yml` | Supabase Free Plan Liveness | `17 */8 * * *` | 8시간마다 17분 (매일) | 3 | Supabase 무료 프로젝트 활성 유지 | 무료 프로젝트는 일정 기간 미사용 시 일시중지되므로 하루 3번 작은 읽기 요청 (파일 주석, 중지 기준은 공식 문서 확인필요) |
| GitHub Actions | `.github/workflows/system-health-analytics.yml` | System Health Analytics | `20 0 * * *` | 매일 09:20 | 1 | 시스템 건강 지표 일일 분석 | 확인필요 |
| GitHub Actions | `.github/workflows/system-health-code-audit.yml` | EKODI Code Health Audit | `10 0 * * 1` | 매주 월요일 09:10 | 0.14 | 코드 건강 감사 — 주간 스냅샷·월간 구조 기준선 | 월 09:10 KST 주간, 매월 1일 09:20 KST 월간 (파일 주석) |
| GitHub Actions | `.github/workflows/system-health-code-audit.yml` | EKODI Code Health Audit | `20 0 1 * *` | 매월 1일 09:20 | 0.03 | 코드 건강 감사 — 주간 스냅샷·월간 구조 기준선 | 월 09:10 KST 주간, 매월 1일 09:20 KST 월간 (파일 주석) |
| GitHub Actions | `.github/workflows/traffic-intelligence-analytics.yml` | Traffic Intelligence Analytics | `35 0 * * *` | 매일 09:35 | 1 | 방문 통계 일일 분석 | 확인필요 |
| GitHub Actions | `.github/workflows/verify-business-links.yml` | Verify Business OS Links | `17 0 * * *` | 매일 09:17 | 1 | 비즈니스 OS 링크 일일 검증 | 확인필요 |
| GitHub Actions | `.github/workflows/verify-ekodi-orchestrator-live-e2e.yml` | Verify EKODI Orchestrator Live Production E2E | `15 0 * * *` | 매일 09:15 | 1 | 오케스트레이터 운영 E2E 검증(하루 2회) | 확인필요 |
| GitHub Actions | `.github/workflows/verify-ekodi-orchestrator-live-e2e.yml` | Verify EKODI Orchestrator Live Production E2E | `45 0 * * *` | 매일 09:45 | 1 | 오케스트레이터 운영 E2E 검증(하루 2회) | 확인필요 |
| GitHub Actions | `.github/workflows/verify-language-selector-native.yml` | EKODI LANG-UI-001 Native Browser Acceptance | `27 18 * * 1` | 매주 화요일 03:27 | 0.14 | 언어 선택(LANG-UI-001) 실제 브라우저 주간 검사 | 주간 변화 감지 — 화 03:27 KST (파일 주석) |
| GitHub Actions | `.github/workflows/verify-points-backup-drive-acl.yml` | Verify Points Backup Drive Membership (Read Only) | `43 2 * * *` | 매일 11:43 | 1 | 활동포인트 백업 드라이브 권한 점검(읽기 전용) | 배포 이벤트와 별개로 하루 1회 운영 환경만 감사 (파일 주석) |
| GitHub Actions | `.github/workflows/verify-points-public-lockdown.yml` | Verify Points Public Lockdown (Credentialless, Read Only) | `19 3 * * *` | 매일 12:19 | 1 | 활동포인트 공개 차단 상태 점검(읽기 전용) | 확인필요 |
| GitHub Actions | `.github/workflows/verify-points-staging-browser.yml` | Verify Points Staging (EKODI Browser) | `17 2,14 * * *` | 매일 11:17, 23:17 | 2 | 활동포인트 스테이징 실제 화면 검증 | 병합 이벤트와 별개로 하루 2회 개발 환경만 E2E (파일 주석) |
| GitHub Actions | `.github/workflows/verify-seasonal-workforce-native.yml` | Seasonal Workforce Native PC Mobile Verification | `17 0 * * *` | 매일 09:17 | 1 | 계절근로 PC·모바일 실화면 검증 | 확인필요 |
| GitHub Actions | `.github/workflows/verify-seonammedi-domains.yml` | Verify SeonamMedi Domains | `23 1 * * *` | 매일 10:23 | 1 | 서남권국립의대 도메인 연결 검증 | 확인필요 |
| GitHub Actions | `.github/workflows/verify-site-search-exposure.yml` | Verify EKODI Site Search Exposure (SEARCH-EXPOSURE-ALL-001) | `17 21 * * *` | 매일 06:17 | 1 | 전체 사이트 검색 노출 점검(SEARCH-EXPOSURE-ALL-001) | 확인필요 |
| GitHub Actions | `.github/workflows/watch-ekodi-church-source.yml` | Watch EKODI Church Source | `*/30 * * * *` | 30분마다 | 48 | 교회 저장소 변경 감시 | 확인필요 | 자동 조절 2026-12-31: 사용량 55.3% (high) — 주기 완화 (EKODI-SCHED-GOVERNOR-001, 기본 */15 * * * *) |
| Cloudflare Worker | `sites/ekodi-insurance/api/wrangler.toml` | ekodi-insurance-api | `17 3 * * *` | 매일 12:17 | 1 | 보험 API 일일 작업 | 확인필요 |
| Cloudflare Worker | `sites/ekodi-mall/api/wrangler.toml` | ekodi-mall-api | `*/10 * * * *` | 10분마다 | 144 | 에코디몰 결제 대사·만료 주문 정리 | EKODI-MALL-PAY-RECON-001 (파일 주석) |
| Cloudflare Worker | `wrangler.ai.release.toml` | ekodi-ai-control | `5 * * * *` | 매시 05분 | 24 | AI 관제(ekodi-ai-control) 매시 작업 — 릴리스 설정 | 확인필요 |
| Cloudflare Worker | `wrangler.ai.toml` | ekodi-ai-control | `5 * * * *` | 매시 05분 | 24 | AI 관제(ekodi-ai-control) 매시 작업 | 확인필요 |
| Cloudflare Worker | `wrangler.api.development.toml` | ekodi-auth-api-development | `*/10 * * * *` | 10분마다 | 144 | 인증 API 개발환경 10분 주기 작업 | 개발 계정 — 운영 한도와 분리 (주기 근거 확인필요) |
| Cloudflare Worker | `wrangler.api.toml` | ekodi-auth-api | `*/10 * * * *` | 10분마다 | 144 | 인증 API(ekodi-auth) 10분 주기 작업(알림·정리 등) | 확인필요 |
| Cloudflare Worker | `wrangler.bible.toml` | ekodi-bible-conversation | `25 */3 * * *` | 3시간마다 25분 (매일) | 8 | 매일묵상 원고 자동 작성 — 공통본문은 등록됐지만 원고가 없는 날을 하루치씩 미리 작성 | 무료 AI 한도를 나눠 쓰려고 3시간마다 한 편(하루 8편, 한 달치 약 4일). 쓸 날이 없으면 AI를 부르지 않음 |
| Cloudflare Worker | `wrangler.marketing-domains.development.toml` | ekodi-marketing-domain-api-development | `*/10 * * * *` | 10분마다 | 144 | 마케팅 도메인 API 개발환경 10분 주기 작업 | 개발 계정 — 운영 한도와 분리 (주기 근거 확인필요) |
| Cloudflare Worker | `wrangler.marketing-domains.toml` | ekodi-marketing-domain-api | `*/20 * * * *` | 20분마다 | 72 | 마케팅 도메인 API 10분 주기 작업 | 확인필요 | 자동 조절 2026-12-31: 사용량 55.3% (high) — 주기 완화 (EKODI-SCHED-GOVERNOR-001, 기본 */10 * * * *) |
| Cloudflare Worker | `wrangler.marketing-publishing.toml` | ekodi-marketing-publishing-api | `*/15 * * * *` | 15분마다 | 96 | 마케팅 예약 게시 실행 | 2026-12-12 최고관리자: 예약 게시 정확도는 5분 이내면 충분하고 이 기능을 거의 사용하지 않는다. 1분 주기는 하루 1,440회로 전체 예약 실행의 절반이었다. | 자동 조절 2026-12-31: 사용량 55.3% (high) — 주기 완화 (EKODI-SCHED-GOVERNOR-001, 기본 */5 * * * *) |
| Cloudflare Worker | `wrangler.publishing.toml` | ekodi-publishing | `40 0 * * *` | 매일 09:40 | 1 | 출판 AI 원고 초안 작업(PUBLISHING-AI-WEEKLY-001) | 무료 한도 초기화 직후 09:40 KST, 원고 초안은 무료 한도 안에서만 (파일 주석) |
| Cloudflare Worker | `wrangler.qtin-order.toml` | ekodi-qtin-order | `0 15 * * *` | 매일 00:00 | 1 | 큐티인 공동구매 — 다음 호 준비(14~25일)·가격/표지 동기화·미결제 만료·오래된 개인정보 익명화 | 00:00 KST (파일 주석) |
| Cloudflare Worker | `wrangler.qtin-order.toml` | ekodi-qtin-order | `0 3 * * *` | 매일 12:00 | 1 | 큐티인 공동구매 — 위와 같은 일일 처리 2회차 | 12:00 KST (파일 주석) |
| Cloudflare Worker | `wrangler.qtin-order.toml` | ekodi-qtin-order | `15,45 * * * *` | 매시 15·45분 | 48 | 큐티인 결제·최종 승인 휴대폰 알림 | 30분마다 알림만 (파일 주석) |
| Cloudflare Worker | `wrangler.space.toml` | ekodi-space | `10 18 * * *` | 매일 03:10 | 1 | 에코디 스페이스 일일 정리 | 매일 03:10 KST, 비공개 보존은 승인 전까지 비활성 (파일 주석) |
| Supabase pg_cron | `supabase/migrations/20261031010000_singles_postpaid_subscription.sql` | singles-daily-ops | `0 19 * * *` | 매일 04:00 | 1 | 에코디 동행 일일 운영(구독·요금 정리) | 확인필요 |
| GitHub Actions | `.github/workflows/ekodi-site-ai-self-inspection.yml` | EKODI Site AI Self Inspection | `47 20 * * *` | 매일 05:47 | 1 | 에코디교회 사이트AI가 관리자 화면을 스스로 점검하고 문제를 수리작업으로 등록·해결 시 종료 | 목사님 지시(2026-12-06): 소소한 화면 문제는 사이트AI가 자율로 처리. 새벽(05:47 KST)은 사용자·배포가 적고 정각 혼잡을 피한 시각 |
| GitHub Actions | `.github/workflows/ekodi-site-ai-fleet-inspection.yml` | EKODI Site AI Fleet Inspection | `17 21 * * *` | 매일 06:17 | 1 | 에코디선교회·비즈·카페·글로벌트레이딩·연구소·공방 사이트AI가 자기 화면을 스스로 점검하고 문제를 수리작업으로 등록·해결 시 종료 | 목사님 지시(2026-12-31): 상인회는 보류하고 에코디 사이트부터 매일 자체점검. 새벽 06:17 KST는 교회 점검(05:47) 뒤이고 배포 시간대와 정각 혼잡을 피한 시각 |
| GitHub Actions | `.github/workflows/ekodi-trend-research-snapshot.yml` | EKODI Trend Research Snapshot | `37 20 * * *` | 매일 05:37 | 1 | 에코디 트렌드 감시주제 24개의 GDELT 뉴스·arXiv·OpenAlex 연구 자료를 하루 한 번 수집해 R2(trend/research-snapshot.json)에 저장 | 세 출처가 Cloudflare Worker 공용 출구를 차단·제한(429·500·시간초과, 2026-12-07 운영 확인)해 GitHub 실행기에서 천천히 수집; 배포 시간대(09:17~14:17 KST)를 피해 새벽 05:37 KST |
| GitHub Actions | `.github/workflows/insurance-support-watch.yml` | Insurance Support Watch | `41 1 * * 1` | 매주 월요일 10:41 | 0.14 | 에코디보험 고객지원센터 주간 점검 — 롯데손해보험 공식 채널, 한·영 운영 주소, 번역 커버리지·가드레일; 실패 시 이슈 1건 생성/갱신 | 공식 링크·절차 변경과 번역 누락을 주 1회 감지(지시서 10항). 월요일 KST 10:41은 정각 작업과 겹치지 않으며, 링크 변화 빈도에 비해 매일 점검은 과함 |
| Cloudflare Worker | `wrangler.ministry-news.toml` | ekodi-ministry-news | `0 0 20 2,4,6,8,10,12 *` | 일 20 · 월 2,4,6,8,10,12 · 요일 * 09:00 | 0.03 | 한국외국인선교회 본부 격월 소식·기도편지 초안 자동 준비(짝수 달 20일) | 짝수 달 25~27일 본부 발송 전에 검토할 초안을 미리 만들기 위함(발송은 승인 후 사람이) |
| Cloudflare Worker | `wrangler.ministry-news.toml` | ekodi-ministry-news | `0 0 * * MON` | 요일 MON(UTC) 09:00 | 0.14 | 사이트 주간 소식지 — 매주 월요일 09:00 KST 중앙 AI가 사이트별 AI에게 지난주(월~일) 소식지 초안을 맡김(상인회는 상인회 공지·일정과 공식기관 지원사업·교육·지역 공고를 모은 주간 상권소식). 모인 소식이 없는 사이트는 건너뜀 | 회장 지시(2026-12-19 SITE-NEWSLETTER-WEEKLY-001): 사이트관리 「소식지 관리」에서 AI가 주 1회 자동 작성한 목록을 검토·공개·발송. 월 1회(0 0 1 * *)를 대체하며 같은 주는 한 번만 만든다(공개·발송은 사람이 결정) |
| GitHub Actions | `.github/workflows/ekodi-live-shorts.yml` | EKODI Live Shorts | `41 0-16 * * *` | 매일 09:41 ~ 01:41 (17회) | 17 | 청계면상인회 일정표의 행사가 7일 안으로 다가오면 행사 안내 쇼츠를 한 편 만들고, 에코디선교회·에코디교회 모임·행사 라이브방송이 끝나면 녹화본에서 핵심을 골라 여는 화면·홈페이지 안내를 붙인 최대 30초 세로 쇼츠로 만들고, 주일예배는 유튜브 제목의 날짜로 공개 말씀나눔 원고를 찾아 주일마다 한 편 만들어 media/shorts 브랜치(14일 보관)에 올림 — 유튜브가 연결돼 있으면 자동게시 루프가 업로드 | 최고관리자 지시(2026-12-30): 라이브방송 후 10초 쇼츠 자동 제작·업로드. 모임이 있는 09:41~익일 01:41 KST에 한 시간마다 확인하고, 새 녹화가 없으면 바로 끝남 |
| GitHub Actions | `.github/workflows/ekodi-shorts-factory.yml` | EKODI Shorts Factory | `17 15 * * *` | 매일 00:17 | 1 | 직영 사이트(에코디교회·에코디선교회) 세로 쇼츠(매일묵상 30초)를 매일 만들어 media/shorts 브랜치(14일 보관)에 올림 — 채널이 연결된 사이트만 자동게시 루프가 업로드 | 최고관리자 지시(2026-12-11): 꺼진 사이트도 영상 제작·업로드 자동화, 채널 연결만 되면 바로 진행. 2026-12-30 매일묵상 쇼츠 지시로 06:17에서 00:17 KST로 앞당김 — GitHub 예약 실행이 실제로는 4~6시간 늦어 아침 게시 창(08:00~22:00) 전에 준비되지 못했음 |
| GitHub Actions | `.github/workflows/points-site-auto-enroll.yml` | EKODI Points Site Auto-Enrollment | `23 */3 * * *` | 3시간마다 23분 (매일) | 8 | 새 서비스·공간을 활동시간 포인트 대상으로 자동 등록(1분 5P, 하루 50P) | 새 공간이 생겨도 포인트가 바로 적립되도록 3시간마다 확인 |
| GitHub Actions | `.github/workflows/ekodi-policy-contents-snapshot.yml` | EKODI Policy Contents Snapshot | `47 20 * * *` | 매일 05:47 | 1 | 에코디정책 '정책 내용'(최근 국무회의 부처보고·안건 분야별 분류, 법제처 Open API 법령정보)을 수집해 완전한 경우에만 R2(policy/contents-snapshot.json)에 저장 | 지시서 §10 매일 06시 공식 정책정보 수집 — 트렌드 수집(05:37) 10분 뒤, 배포 시간대(09:17~14:17 KST) 밖; 페이지마다 원문을 읽지 않아 건수 흔들림·Cloudflare 요청을 줄임(CF-QUOTA-001) |
| GitHub Actions | `.github/workflows/ekodi-policy-contents-snapshot.yml` | EKODI Policy Contents Snapshot | `47 8 * * *` | 매일 17:47 | 1 | 에코디정책 '정책 내용'(최근 국무회의 부처보고·안건 분야별 분류, 법제처 Open API 법령정보)을 수집해 완전한 경우에만 R2(policy/contents-snapshot.json)에 저장 | 지시서 §10 매일 18시 추가 정책 변경 확인 — 배포 시간대 밖, 정각 회피; 페이지마다 원문을 읽지 않아 건수 흔들림·Cloudflare 요청을 줄임(CF-QUOTA-001) |
| Supabase pg_cron | `supabase/migrations/20261226110000_church_worship_auto_publish.sql` | church-worship-auto-publish | `*/5 * * * 0,6` | 5분마다 | 82 | 에코디교회 주일모임·에코디선교회 토요모임 자료(주보·순서지·PPT·말씀나눔)를 당일 시작 1시간 전에 자동 공개 | 최고관리자 지시(2026-12-26): 교회 모임은 당일 1시간 전에는 항상 공개. 한국시간 주일이 UTC 토·일에 걸쳐 두 요일만, 모임 시각이 바뀌어도 5분 안에 열리도록 5분마다(데이터베이스 안에서만 실행, Cloudflare 요청 없음) |
| Supabase pg_cron | `supabase/migrations/20261226150000_mission_saturday_auto_publish.sql` | mission-saturday-auto-publish-early | `*/5 15-23 * * 5` | 원문 UTC: */5 15-23 * * 5 | 15 | 토요일 이른 아침 모임의 1시간 전 자동 공개(한국시간 토요일 0~9시) | 최고관리자 승인(2026-12-26): 토요모임도 당일 1시간 전 자동 공개. 한국시간 토요일 0~9시는 UTC 금요일이라 토·일 예약이 돌지 않는 시간만 보충(데이터베이스 안에서만 실행) |
| Supabase pg_cron | `supabase/migrations/20261227150000_meeting_publish_after.sql` | meeting-publish-after | `7 * * * *` | 매시 07분 | 24 | 지난 지 1시간이 넘은 에코디교회·에코디선교회 모임 자료 가운데 아직 비공개인 것을 공개 | 최고관리자 지시(2026-12-27): 모든 모임·행사는 지난 지 1시간 뒤 모두 검토 완료로 공개. 토·일이 아닌 날의 모임과 늦게 올린 자료를 위해 한 시간에 한 번(데이터베이스 안에서만 실행, Cloudflare 요청 없음) |
| GitHub Actions | `.github/workflows/ekodi-constitution-ai.yml` | EKODI Constitution AI | `27 22 * * *` | 매일 07:27 | 1 | 에코디헌법AI가 공개 사이트의 첫 화면을 헌법 조항으로 점검해 결과를 ekodi.kr/constitution에 싣고, 고칠 점은 사이트AI 수리작업으로 등록·해결 시 종료 | 목사님 지시(2026-12-31): 헌법을 보여 주는 데 그치지 않고 사이트별로 실제 적용되게 자율 운영. 07:27 KST는 사이트AI 점검(05:47·06:17) 뒤, 배포 시간대(09:17~) 앞이며 정각 혼잡을 피한 시각 |
