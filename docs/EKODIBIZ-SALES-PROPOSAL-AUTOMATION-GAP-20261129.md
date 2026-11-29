# EKODIBIZ 영업제안서 내부 자동화 보완 분석 · Phase A3

- 사용자 요청: 영업제안서 자동화를 위한 내부 보완사항 분석 및 구현 (2026-11-29 KST)
- 원래 EKODIBIZ Sales OS: #9836 / Draft PR #10005
- 공통 Proposal Studio: #5261; 사이트별 작성 프리셋 독립 Draft PR #10559 (#10556)
- 변경 파일: `ekodibiz-sales-proposal-automation.js`, `test/ekodibiz-sales-proposal-automation.test.mjs`, 이 문서
- **출시 상태: 격리 소스 후보. 실제 DB/API/운영 배포/AI 외부 호출 안 함.**

## 현재 내부에서 확인한 문제

| 관측된 코드/원장 | 실제 부족사항 | 이번 보완 |
| --- | --- | --- |
| `ekodibiz-worker.js` Durable Object의 `/api/consult`, `persistLead()` | LEAD ID와 기존 영업기회/제안서 간 통일된 연결이 없음 | `planEkodibizLeadSalesHandoff`가 동일 접수번호를 idempotent **계획**으로 투영. raw goal은 미전달 |
| `ekodibiz-worker.js` `CATALOG` | 상품별 버전 번호가 없고 금액은 `priceMode:quote` | `createNativeOfferDraftSnapshot`으로 변경 감지용 **비보안·미검증** 스냅샷. 판매 승인 버전 아님 |
| `ekodibiz-sales-os-adapters.js` | 실제 Proposal Studio 문서 구조는 열지만 본문은 비어 있음 | `prepareAutomatedEkodibizSalesDraft`가 기존 `createEkodibizProposalWorkbench()`를 재사용해 상품 설명/예상 결과물을 검토용 섹션에 채움 |
| 기존 단계·수익 원장 | 상담·제안·예상계약액과 실제 입금·계약을 혼동할 위험 | 제안 금액/실현매출 null로 유지, 초안+필수 검토항목 표시 |
| 기존 marketing-ledger 원장 | 고객동의 검증 없는 후속 접촉 또는 같은 사건 중복 발송 위험 | `planEkodibizProposalFollowUp`으로 상태별 검토 계획, deterministic event key, 최소 72시간 후속 검토 간격, 송신 항상 차단 |
| AI Provider & Proposal Studio | 자유형 AI 자동작성 시 허위 출처/허위 사례/고객정보 유출 위험 | 공개 카탈로그 문자열의 기본 위험패턴 차단; 모든 AI Gateway 호출 비활성, 검토→승인 이후 별도 연결 |

## 명확한 미해결 보안·정확성 문제

기존 `ekodibiz-worker.js`는 `cleanGoal()`에서 주로 공백과 길이만 검사하고, 자유 텍스트 `goal`을 Durable Object에 저장하면서 `containsContactData:false`를 기록한다. 이는 실제 입력에 개인정보가 들어갈 수 있으므로 **개인정보가 없다는 보증이 아니다**. 이 PR의 영업 handoff는 raw goal을 **한 글자도 복사하지 않고** 입력의 허용목록형 `intent`와 상품 ID만 사용하며, 실제 원장 수집/삭제/마스킹 및 안내 화면 검증은 다음 안전한 런타임 수정에서 우선 수행해야 한다. 이 위험을 현재 해결했다고 주장하지 않는다.

`createNativeOfferDraftSnapshot`의 체크섬은 카탈로그 내용을 재현·비교하기 위한 비암호학적 버전 *힌트*이다. 서명 또는 승인 영수증이 아니다. 실서비스는 EKODIBIZ 권한 있는 서버가 원본 카탈로그/상품 가격정책, 법적 계약 주체, 수정 권한과 자료 출처를 반드시 검증해야 한다.

## 자동화 단계의 서버 연결 계약

1. **Intake:** 접수 저장에 성공한 후 정규 workspace의 서버가 원본 LEAD와 소유권 확인. 중복된 `(workspace,leadId)`의 upsert는 한번만 시행.
2. **Classify:** 공개/허용목록형 intent와 제품 SKU만 사용. 실제 고객의 자유텍스트·전화·이메일·상담 메모는 별도 목적·동의·접근통제 없이는 AI 또는 외부 영업 원장으로 전파하지 않음.
3. **Compose:** 서버가 확인한 최신 카탈로그 버전/공개 상품정보에 대해 기존 Proposal Studio 작성 엔진을 호출. 원본 문서, 사업 금액/기한/고객 KPI는 임의 생성하지 않음.
4. **Validate:** 제안서 섹션과 출처, 요구범위, 견적서, 법적 주체, 성과 근거, 고객 개인정보 처리, 이용자 동의 누락을 점검.
5. **Review:** 담당자 검토 및 가격/대외발송 Human Gate. 승인 영수증/감사로그 없이는 초안이 다음 단계로 자동 승격되지 않음.
6. **Follow up:** 마지막 고객접촉 이후 72h보다 이른 재접촉 권고하지 않음. 광고·마케팅 수신 동의를 서버가 독립 검증. 예약/발송/게시/계약/결제 자체는 이 모듈에서 절대 실행하지 않음.
7. **Measure:** Proposal/consultation/contract **계획과 확정매출**을 분리. 원장의 실제 확인된 결제만 매출로 간주하고 고객별 매출 귀속은 검증된 계약 연결 전에는 불가능.

## 테스트 및 가드

- `node --test test/ekodibiz-sales-proposal-automation.test.mjs` 및 기존 `test/ekodibiz-sales-os-*.test.mjs`.
- 주요 실패 테스트: 원본 ID 조작/다른 상품/잘못된 단계, 개인정보 패턴이 포함된 상품정보, 승인되지 않은 가격, 빈 견적, 중복/변경 버전, 고객동의 누락, 잘못된 타임스탬프, 72시간 간격, 비운영 네트워크 호출.
- 변경은 **부가형 순수 함수 + 회귀 테스트 + 문서**로 제한. 기존 런타임과 UI/라우팅/DB/권한은 수정하지 않았음. 별도 승인 없이 실제 메시지·고객정보·계약 기록을 생성하지 않음.
- 이후 서버 연결은 EKODI AI Orchestrator의 메뉴 분류, Human Gate, auth, 원본 provenance, PR exact-head CI, 스테이징/운영 canary를 통과해야 함.

## 1차 완료/미완료 구분

- 완료 후보: 외부 호출 없는 상품 카탈로그 기반 제안서 작성, 문의→영업연결 계획, 중복 식별 및 후속 검토 가드, 독립 회귀 테스트.
- 미완료: 자유 텍스트 intake의 개인정보 방어, 저장소 권한/CRM 실제 API, 상품 버전 공식 원장·승인, 사용자가 보는 운영 관리자 화면, 실제 AI 게이트웨이, 배포된 제안/견적·발송, 실제 성과 실증.
