# 에코디 공통모듈 AI 분류 및 사이트별 적용 원장 (2026-12-22 소스 기준)
의도 #12955, 기존 #12933, #9164, #12886, #12901/#12905. 이 문서는 원본 등록부에 대한 시점별 대조 기록이다. 새 독립 원장이나 권한 정책이 아니며, 등록 상태를 실서비스 검증으로 오인하지 않는다. 실운영/동적 workspace/독립 저장소의 정확한 적용 여부는 중앙 AI가 이어서 검증한다.

## 분류 원칙
1. 모든 공통 모듈과 엔진의 **중앙 관리·정책·사용량·배포·비용/외부연동·보안/검증**은 플랫폼 최고관리자 화면에서만. 기존 ADMIN-AUDIENCE-001 메뉴와 분류를 재사용하고 신규 menu audience는 중앙 분류 전 추가하지 않는다.
2. 사이트 AI는 그 사이트의 immutable workspace_id 및 승인된 capability를 통해 공통 기능을 사용한다. 사이트별 업무 양식/설정·자료·회원권한·회의 등의 실제 편집/공유는 해당 사이트 My → 사이트관리/기존 사용 화면으로 연결. 중앙 집계는 최소 필요한 read-only 정보만; 정보/권한 공유는 기존 동의 및 명시적 위임 준수. 새로운 권한을 이 분류로 부여하지 않는다.
3. 일반 사용자에게 제공되는 기존 독립 제품(교육, 교회, 몰, 성경, 출판 등)과 공통 엔진 관리화면을 구분. 기존 사용자 이용권이나 공개 정책을 일괄 변경하지 않는다. 화상회의·회의록은 중앙 도구만 관리자 전용, 허가된 사이트 회의 참여·검수 화면은 해당 사이트 스코프 안에서 사용하며 이름만으로 이용권이 생기지 않는다.

## 기능 그룹과 접목 방향
| 중앙 모듈 AI | 중앙 관리 업무 | 사이트별 업무 후보 |
|---|---|---|
| 인증·회원·권한 | 인증·보안·동의·정책 | 회원 승인, 조직 내 역할, 본인정보 |
| 회의·참여·소통 | Meet·Minutes·행사·알림·방송 공통 계약 | 정기총회, 당회, QR 출석, 일정·방송·검수 |
| 문서·콘텐츠·미디어 | 파일·문서·번역·영상·출판/저작권 공통 엔진 | 설교/PPT, 주보, 회의록, 소식지, 교재 |
| AI·업무자동화 | 모델·provider·queue·비용·도구 승인·공통 프롬프트 | 사이트 AI와 경영·마케팅·교육·사역 맞춤 업무 |
| 재정·결제·거래 | 결제·정산·신원·회계계약 및 감사 | 승인된 수입지출·예산·증빙·매장 주문 및 정산내역 |
| 데이터·분석 | 표준·분석·통계·출처 검증 | 사이트가 권한 보유한 자료와 공개 통계·리포트 |
| 플랫폼 운영·보안 | 인프라·도메인·배포·감사·관측·통제 | 위임된 사이트 설정/상태만. 중앙 운영정보 비공개 |
| 체험·검증·준비 | Foundry·합성샘플·검증·재사용 패키징 | 검증된 capability만 위임, 미연결 기능은 준비 표시 |

## 실제 정적 등록부 대조
두 서비스 등록부 ID 일치(43). 등록 상태 live 23 / beta 8 / preparing 9 / planned 3. 아래는 **기존 사용자·workspace 표면 보존**, 관련 내부 엔진·설정만 중앙 관리. 각 서비스의 기존 공개/비공개/구독 권한을 변경하지 않는다.
| 서비스 ID | 서비스 | 등록 범주 | 등록 상태 |
|---|---|---|---|
| church | 에코디교회 | community-ministry | live |
| mission | 에코디선교회 | community-ministry | preparing |
| bible | 에코디말씀대화 | community-ministry | live |
| community | 에코디커뮤니티 | community-ministry | live |
| social | 에코디소셜 | community-ministry | live |
| cafe | 에코디카페 | community-ministry | preparing |
| biz | 에코디비즈 | business-growth | live |
| business | 에코디비즈니스OS | business-growth | beta |
| management | 에코디경영 | business-growth | preparing |
| mall | 에코디몰 | business-growth | live |
| shop | 에코디상점 | business-growth | planned |
| delivery | 에코디배달허브 | business-growth | beta |
| local-commerce | 에코디지역상권상품권 | business-growth | beta |
| marketing | 에코디마케팅AI | business-growth | live |
| trade | 에코디무역 | business-growth | preparing |
| invest | 에코디투자 | business-growth | beta |
| support | 에코디기회AI | business-growth | beta |
| money | 에코디머니 | business-growth | preparing |
| pay | 에코디페이 | business-growth | preparing |
| books | 에코디서점 | knowledge-creation | live |
| publishing | 에코디출판 | knowledge-creation | live |
| journal | 에코디저널 | knowledge-creation | live |
| author | 에코디창작AI | knowledge-creation | live |
| lab | 에코디연구소 | knowledge-creation | live |
| edu | 에코디교육 | knowledge-creation | planned |
| learn | 에코디학습 | knowledge-creation | live |
| life | 에코디인생AI | work-life | live |
| my | 마이 에코디 | work-life | live |
| space | 에코디운영공간 | work-life | live |
| work | 에코디워크 | work-life | live |
| energy | 에코디에너지AI | work-life | beta |
| insurance | 에코디보험 | work-life | beta |
| messenger | 에코디메신저 | communication-cloud | beta |
| mail | 에코디메일 | communication-cloud | preparing |
| live | 에코디라이브 | communication-cloud | preparing |
| cloud | 에코디클라우드 | communication-cloud | preparing |
| media | 에코디미디어 | communication-cloud | planned |
| print | 에코디인쇄 | business-growth | live |
| homepage | 에코디 홈페이지 | business-growth | live |
| singles | 에코디 동행 | community-ministry | live |
| ai | 에코디 모두의 AI | work-life | live |
| gongbang | 에코디공방 | knowledge-creation | live |
| policy | 에코디정책 | knowledge-creation | live |

### Workspace 정적 원장 (14; retired 1 제외 13)
등록상 상태이지 실제 운영 접목 확인이 아님. 동적 workspace와 독립 repo 포함 실등록 원장 대조 필요.
| ID | 사이트 | 등록 상태 | 적용 방식 |
|---|---|---|---|
| jadam | 자담치킨 목포대점 | retired | 보관·권한 유지; 신규 적용 금지 |
| bbqcg | BBQ 무안청계점 | active | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| pizzamaru | 피자마루 목포대점 | promoted | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| yogurt | 요거트퍼플 목포대점 | promoted | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| local-cheonggye | 청계잇다 | additive | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| cgma | 청계면상인회 | retain_existing | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| mnubiz | 국립목포대학교 경영동문회 | retain_existing | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| ekodi-church | 에코디교회 | retain_existing | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| ekodi-biz | 에코디비즈 | promoted | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| ekodi-lab | 에코디연구소 | retain_existing | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| ekodi-trade | EKODI Global Trading | promoted | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| ekodi-cafe | 에코디 카페 | promoted | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| gongbang | 에코디공방 | additive | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |
| raonsiuteo | 라온시우터 | preparing | 사이트 AI 검토 → 필요 모듈·현행 권한 확인 → 적용 |

### 공통 Capability 등록부
현재 capability 38 + fabric 4. capability maturity는 원래 등록값을 보존하며 배포 증거가 아님. provider/agent와 site AI 권한은 별도 검증. 역할의 action tier를 약화시키지 않는다.
| ID | 기능 | 책임 agent (등록값) | maturity | action tier |
|---|---|---|---|---|
| core.navigator | AI 길찾기 | chief | contract | assist |
| core.project | 프로젝트 코치 | chief | contract | assist |
| core.documents | 문서·업무 AI | chief | service-backed | assist |
| core.automation | 워크플로 자동화 | platform | contract | execute_reversible |
| core.communication | 소통 AI | community | contract | assist |
| core.interpreter | 모두의 통역 | community | service-backed | assist |
| core.stats | AI 통계분석 도우미 | community | service-backed | assist |
| core.analytics | 분석·리포트 AI | chief | contract | observe |
| core.public-site | 공개 사이트 구성 | platform | contract | execute_reversible |
| knowledge.research | 조사·리서치 AI | books | contract | assist |
| learning.coach | 학습 코치 AI | books | contract | assist |
| work.career | 일·진로 AI | chief | contract | assist |
| support.benefit-radar | 혜택·지원 기회 레이더 | chief | service-backed | assist |
| creator.writing | 글쓰기 AI | books | service-backed | assist |
| creator.visual | 비주얼 창작 AI | books | contract | assist |
| creator.media | 영상·오디오 AI | books | contract | assist |
| creator.publish | 출판·배포 AI | books | contract | human_gate |
| creator.rights | 창작권리 AI | books | contract | human_gate |
| business.marketing | 마케팅 AI | marketing | service-backed | assist |
| business.crm | CRM·고객관계 AI | marketing | contract | assist |
| business.sales | 영업 AI | commerce | contract | assist |
| business.operations | 사업운영 AI | commerce | service-backed | assist |
| commerce.market | 판매·커머스 AI | commerce | contract | human_gate |
| commerce.supply-network | 판매·공급망 엔진 | commerce | service-backed | human_gate |
| finance.stewardship | 재정·회계 AI | finance | contract | assist |
| community.site-board | 독립 사이트 게시판 | community | service-backed | execute_reversible |
| community.membership | 회원·공동체 AI | community | service-backed | assist |
| community.events | 모임·행사 AI | community | contract | assist |
| ministry.service | 사역 AI | ministry | contract | assist |
| trade.operations | 무역·거래 AI | commerce | contract | human_gate |
| insurance.guide | 보험관리 AI | insurance | contract | human_gate |
| insurance.claims | 보험청구 준비 AI | insurance | service-backed | assist |
| insurance.handoff | 보험상담 연결 | insurance | service-backed | human_gate |
| insurance.network | 보험 제휴·상품망 관리 | insurance | service-backed | human_gate |
| insurance.analytics | 보험 운영성과 분석 | insurance | service-backed | observe |
| energy.manage | 에너지관리 AI | platform | service-backed-readonly | observe |
| device.observe | 기기·IoT 관찰 | platform | service-backed-readonly | observe |
| device.remote-computer | 원격 컴퓨터 실행 | platform | service-backed | execute_reversible |
| services.membership.read | 내 서비스 이용상태 조회 | platform | service-backed | observe |
| ai.personal.status.read | 개인 AI 상태 조회 | chief | service-backed | observe |
| identity.self.read | 내 EKODI ID 조회 | platform | service-backed | observe |
| ai.command.delegate | EKODI AI Command Delegation | chief | service-backed | assist |

### Capability Foundry 내부 모듈
| ID | 이름 | 등록 상태 |
|---|---|---|
| source.change-detector | 변경 감지기 | ready_for_reuse |
| text.language-profile | 언어 프로파일러 | ready_for_reuse |
| content.structure-extractor | 구조 추출기 | ready_for_reuse |
| verification.provenance-check | 출처 검증기 | ready_for_reuse |
| workflow.capability-composer | Capability 조합기 | ready_for_reuse |
| physical-ai.synthetic-safety-trial | 피지컬 AI 가상 안전 시험 | module_candidate |
| data.statistics-engine | 에코디통계 결정론적 분석 엔진 | sandboxed |
| knowledge.policy-stage-check | 정책 추진단계 근거 검사 | module_candidate |
| workflow.minutes-review | 에코디 회의록 검수·확정·공유 투영 | sandboxed |

### 배포/서비스 책임 경계 (33)
경계 유형은 등록값 그대로. 내부 제어면인 control-api, admin-auth, storage-control 등과 사용자 서비스 또는 공유 엔진의 사용 화면을 구분. 등록된 과거 도메인(aliases)은 현재 공개 경로로 홍보하거나 새로 발행하지 않는다.
| ID | 경계 유형 |
|---|---|
| ekodi-shell | shared-person-context-layer |
| my | personal-control-layer |
| management | management-platform-core |
| mall | independent-platform |
| cafe | independent-platform |
| books | independent-platform |
| publishing | independent-platform |
| journal | common-service-platform |
| experience | common-service-platform |
| invest | common-service-platform |
| community | independent-platform |
| work | independent-platform |
| education | independent-platform |
| bible-conversation | independent-feature-route |
| life | independent-platform |
| support | independent-feature-route |
| money | independent-platform |
| social | independent-platform |
| energy | independent-platform |
| delivery | independent-feature-route |
| local-commerce | independent-feature-route |
| business | independent-platform |
| finance | independent-service |
| control-api | shared-control-plane |
| mail-service | shared-provider-neutral-service |
| storage-control | external-storage-control-plane |
| marketing-domain-api | independent-service |
| marketing-publishing-api | independent-service |
| admin-auth | shared-control-plane-ui |
| site-core | shared-edge-runtime |
| service-proxy | shared-edge-proxy |
| marketing-ai | independent-platform-family |
| church | independent-platform |

### 관리자 분류 원장
94개 메뉴 분류: platform-super-admin 71, platform-site-operations 23. 사이트관리 업무를 중앙 복제하지 말고 기존 사이트별 기능 handoff를 이용한다. 현재 추가한 Meet/Minutes 카드는 신규 메뉴/권한이 아니라 기존 engine-common의 기능 카드. 기존 엔진 목록 33개에 두 카드를 추가할 경우 35개(코드 내 8개 기능 그룹으로 전수 대조). 실제 모듈 준비/활성/점검 여부 분리 표시.

## 우선 적용 및 완료 증거
- Meet: 중앙 /meet/은 기존 admin 경로로 handoff. 전체 진행 조회는 server-verified platform super admin만, 사이트별 집계로 최소 투영. 자료 오류 시 미확인/실패, 성공 건수 0으로 오인 금지. 별도 사이트 링크/초대/라이브와 회원 참여는 유지.
- Minutes: 내부 Foundry 단계. 사이트별 요청·연동은 실제 consent, workspace membership, capability, 검수·승인·보존, 명시적 공유, STT 비용 및 데이터 격리 확인 후. 사용자가 일반 중앙 서비스에 로그인·가입할 수 있는 새 공개 route/registry 기록을 추가하지 않는다.
- 상인회/교회 우선 시범, 도시재생·동문회·마을·사업장·교육 확대는 각 사이트 AI가 관련 native 화면에 필요한 모듈만 요청. 기존 43개 사용자 서비스 전체·동적 사이트/독립 repo의 actual binding, role·재현 가능한 검증 증거, 오류·미적용·연동 검토를 플랫폼 운영 원장과 대조. 기존 사이트 메뉴를 없애거나 숨기지 않는다.
- 정상 판단은 실제 API/권한·운영 검증 및 배포 SHA 기준. 모니터링/합성데이터/등록부 상태를 실서비스 완료로 표현하지 않는다. 중앙 Orchestrator가 실제 운영 메뉴·정책 및 실행 증거를 승인·기록.


## 공통모듈 적용 범위 확정표 (COMMON-MODULE-SCOPE-001, 2026-12-23)
화면 정본은 `common-services-admin.js`의 `MODULE_FUNCTIONS`·`MODULE_SCOPES`이다. 화면 분류이며 권한을 주지 않는다. 저장소에 있는 모듈 기준이고, 사이트마다 실제로 연결됐는지는 별도 확인이 필요하다.

| 기능 | 최고관리자 전용 | 사이트 접목 | 이용자 서비스 |
|---|---|---|---|
| 인증·회원·권한 | 인증 엔진, 권한 엔진 | 회원 엔진, 활동포인트 모듈 | 주소록 모듈 |
| 회의·참여·소통 | - | 화상회의 모듈 AI, 회의록 모듈 AI, QR 출석·참여 모듈, 참가자 엔진, 신청·예약 엔진, 알림 엔진, 라이브방송 서비스, 동시통역 모듈, 게시판 모듈, 소식지 모듈, 메일 모듈, 선교여행 모듈, 연명·탄원 모듈 | - |
| 문서·콘텐츠·미디어 | - | 문서함 모듈, 전자문서·서명 모듈, 콘텐츠 엔진, AI 콘텐츠 엔진, AI 번역 엔진, AI 영상 엔진, 채널 자동게시 모듈 | 에코디 저널, 출판 엔진, 홈페이지 구독 모듈 |
| AI·업무 자동화 | AI 대화·업무지원 엔진, AI 자동화 엔진 | 사이트 AI 모듈, AI 추천 엔진, 자동영업 엔진 | - |
| 재정·결제·거래 | - | 수입지출·명부 원장 모듈, 지급·수령 확인 엔진, 결제 연동 엔진, 펀딩 모듈 | 보험업무 엔진 |
| 데이터·분석 | 데이터 엔진 | AI 분석 엔진 | 통계 모듈, 트렌드 모듈 |
| 플랫폼 운영·보안 | 관리자 엔진, 상태관측 엔진, 배포 엔진, 감사기록 엔진, OpenAI 연동, Gemini 연동, 외부계정 연동 엔진, 도메인 연동 엔진, 외부 API 연동 엔진 | - | - |
| 체험·검증·준비 | 준비 중 엔진 | - | 체험서비스 |
