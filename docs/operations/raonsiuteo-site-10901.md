# 라온시우터 공식 사이트 개설 #10901

2026-12-04 KST · 작업 후보 (등록/운영 미검증)

- 제안 정식 경로 `https://ekodi.kr/raonsiuteo/`, 단체 Workspace. 새 공통 서비스/별도 로그인/서브도메인 없음.
- 공개 안내: 브랜드·소개, 상생 세미나, 활동·일정, 소식. CSS 추상 그래픽이며 실제 인물이나 장소 사진이 아님. 단체 설립/대표/법적 지위/공식 로고/연락처는 미확정.
- 기존 교육 행사 `mutual-growth-seminar-2026`의 직접 URL을 연결하며 신청 원장 및 강의자료 복제 없음. 행사/목록 실제 200 확인. 등록 기간/정원 등 미확정으로 이 사이트에서 직접 접수하지 않는다.
- 소스 생명주기 등록부 entry는 preparing. 실제 고객사 등록은 기존 customer_tenants 원장에 additive migration으로만 실행. 기존 ID·계정/권한을 덮어쓰지 않는다. 새 D1 row의 immutable PK는 기존 tenant 권한 경계로 사용하며 별도의 Supabase workspace/tenant 복제하지 않는다. Core workspace identity 정책과 정본 매핑 검증 후 승격한다.
- 공개 조회 API에서 신규 slug 고객사 없음, SPACE store_user_site_public_profile 공개 RPC 200 literal null, platform root 예약 없음 확인(조회 당시). D1 모든 상태의 slug/domain 및 public_site_controls 충돌 확인, 정확한 정본 identity 연결과 보호 마이그레이션 승인 후 수행. SQL은 충돌시 삽입하지 않으며 현재 운영 DB에는 적용하지 않았다.
- 라온시우터 라우터는 GET/HEAD 정확한 공개 경로만 처리하고 기존 shared publication guard 이후에 사용된다. 정확한 tenant 및 중앙 locator guard가 통과해야 새 홈페이지를 반환. administrator 및 API는 공통 엔진의 권한 모델에 남기며 임의 role seed 없음.
- 기존 관리자 URL과 통합 로그인 링크를 사용하되 실제 관리자 등록·권한·공동 편집, login return 검증은 남았다.
- 릴리스: 공식 Orchestrator 발급 → protected migration (locator preflight, actual inserted row and immutable ID proof) → Shared Site candidate staging 및 real-host canaries (title/route header/root and slash/CSS/no redirects) → directory readback → authenticated admin role and mobile browser verification → lifecycle active 승격. 본 PR의 생성/테스트는 운영 완료 증거가 아니다.
