// 사이트별 전자문서 · 서명 프로필 (모든 에코디 사이트 관리자 공통 전자문서 모듈).
//
// 같은 전자문서 엔진(cgma-edoc-api.js: 순차 서명 · 해시 체인 이력 · 물리 삭제 없음)을 사이트마다
// 분리해서 씁니다. 사이트마다 다른 것은 아래 세 가지뿐입니다.
//   categories : 이 사이트에서 서명받거나 보관하는 문서 분류
//   roles      : 새 문서의 기본 서명 순서(왼쪽 → 오른쪽). 문서마다 관리자가 바꿀 수 있습니다.
//   required   : 이 사이트에서 '꼭 서명받아 보관해야 하는' 문서 — 올해 완료 건수를 관리자 화면 상단에 표시합니다.
// 데이터 분리는 workspace_id(정본 tenant slug)로 하고, 권한은 서버에서 resolveTenantAccessAuthority로 확인합니다.
import { COMMON_SITE_LABELS } from './common-site-admin.js';
export const EDOC_PATH_ALIASES=Object.freeze({ekodibiz:'ekodi-biz',ekodichurch:'ekodi-church',ekodilab:'ekodi-lab',cheonggye:'cgma'});
export const canonicalEdocTenant=value=>{const v=String(value||'').trim().toLowerCase();return EDOC_PATH_ALIASES[v]||v;};
export const EDOC_TENANT_RE=/^[a-z0-9][a-z0-9-]{1,62}$/;
const RESERVED=new Set(['sign','shared','overview','profiles']);
export const isEdocTenant=value=>EDOC_TENANT_RE.test(value)&&!RESERVED.has(value);

const DEFAULT_PROFILE=Object.freeze({
  label:'',
  categories:Object.freeze(['회의록','결의서','계약·협약','공문','회계·정산','기타']),
  roles:Object.freeze(['담당자','대표']),
  required:Object.freeze([['회의록','정기회의 회의록'],['회계·정산','연간 결산 확인']]),
});

export const EDOC_PROFILES=Object.freeze({
  cgma:Object.freeze({
    label:'청계면상인회',
    categories:Object.freeze(['회의록','제안서·견적서','결의서','계약·협약','공문','회계·정산','기타']),
    roles:Object.freeze(['총무','사무국장','상인회장']),
    required:Object.freeze([['회의록','정기총회·임원회 회의록'],['회계·정산','상·하반기 결산'],['결의서','사업 참여·예산 결의']]),
  }),
  'ekodi-church':Object.freeze({
    label:'에코디교회',
    categories:Object.freeze(['당회·제직회 회의록','공동의회 결의','재정·감사보고','임직·인사','계약·협약','공문','기타']),
    roles:Object.freeze(['서기','재정부장','담임목사']),
    required:Object.freeze([['당회·제직회 회의록','당회·제직회 회의록'],['공동의회 결의','공동의회 결의(예산·결산·임직)'],['재정·감사보고','연간 재정결산·감사보고']]),
  }),
  ekodimission:Object.freeze({
    label:'에코디선교회',
    categories:Object.freeze(['임원회 회의록','선교사 파송·협약','후원·재정보고','행사 계획·결과','계약·협약','공문','기타']),
    roles:Object.freeze(['총무','회계','대표']),
    required:Object.freeze([['임원회 회의록','임원회 회의록'],['후원·재정보고','후원금 사용·재정보고'],['선교사 파송·협약','선교사 파송·협약서']]),
  }),
  'ekodi-biz':Object.freeze({
    label:'에코디비즈',
    categories:Object.freeze(['계약서','견적서·발주서','거래명세·검수','위임장·확인서','세금·증빙','공문','기타']),
    roles:Object.freeze(['담당자','대표']),
    required:Object.freeze([['계약서','고객·공급 계약서'],['거래명세·검수','납품 검수 확인']]),
  }),
  'ekodi-lab':Object.freeze({
    label:'에코디연구소',
    categories:Object.freeze(['연구계획·보고','협약·MOU','연구 참여 동의서','회의록','회계·정산','공문','기타']),
    roles:Object.freeze(['연구책임자','소장']),
    required:Object.freeze([['연구 참여 동의서','연구 참여자 동의서'],['협약·MOU','공동연구 협약']]),
  }),
  'jubilee-distribution':Object.freeze({
    label:'희년세상협동조합',
    categories:Object.freeze(['총회 의사록','이사회 의사록','정관·규약','조합원 가입·출자','계약·협약','회계·정산','공문','기타']),
    roles:Object.freeze(['서기','감사','이사장']),
    required:Object.freeze([['총회 의사록','창립총회·정기총회 의사록'],['이사회 의사록','이사회 의사록'],['조합원 가입·출자','조합원 가입·출자 확인']]),
  }),
  'open-distribution':Object.freeze({
    label:'열린유통협동조합',
    categories:Object.freeze(['총회 의사록','이사회 의사록','정관·규약','조합원 가입·출자','계약·협약','회계·정산','공문','기타']),
    roles:Object.freeze(['서기','감사','이사장']),
    required:Object.freeze([['총회 의사록','창립총회·정기총회 의사록'],['이사회 의사록','이사회 의사록'],['조합원 가입·출자','조합원 가입·출자 확인']]),
  }),
  // STORE-STAFF-CONTRACT-001: 비비큐 무안청계점·피자마루 목포대점 공동 근무표의 근로계약서.
  bbqcg:Object.freeze({
    label:'비비큐 무안청계점',
    categories:Object.freeze(['근로계약서','계약·협약','위생·안전','회계·정산','기타']),
    roles:Object.freeze(['근로자','사업주']),
    required:Object.freeze([['근로계약서','직원 근로계약서']]),
  }),
  mnubiz:Object.freeze({
    label:'국립목포대학교 경영동문회',
    categories:Object.freeze(['회의록','회비·결산','행사 계획·결과','공문','기타']),
    roles:Object.freeze(['총무','회장']),
    required:Object.freeze([['회의록','정기총회·임원회 회의록'],['회비·결산','회비 수입·지출 결산']]),
  }),
});

export function edocProfile(tenant){
  const slug=canonicalEdocTenant(tenant);
  const profile=EDOC_PROFILES[slug]||DEFAULT_PROFILE;
  return {tenant:slug,label:profile.label||COMMON_SITE_LABELS[slug]||slug,categories:[...profile.categories],roles:[...profile.roles],required:profile.required.map(([category,label])=>({category,label}))};
}
// 문서번호 접두어: 청계면상인회는 기존 CGMA-YYYY-NNNN을 그대로 쓰고, 다른 사이트는 정본 slug에서 만듭니다.
export const edocDocCode=tenant=>{const slug=canonicalEdocTenant(tenant);return slug==='cgma'?'CGMA':slug.toUpperCase().replace(/[^A-Z0-9]+/g,'').slice(0,24)||'EDOC';};
// 원본 파일 비공개 R2 키 접두어: 청계면상인회는 기존 cgma/edocs/, 다른 사이트는 workspace/{tenant}/edocs/.
export const edocKeyPrefix=tenant=>{const slug=canonicalEdocTenant(tenant);return slug==='cgma'?'cgma/edocs/':`workspace/${slug}/edocs/`;};
// 서명 페이지: 모든 사이트(청계면상인회 포함)가 공통 /edocs/sign/을 씁니다. 사이트 이름은 서명 API 응답으로 표시합니다.
// 2026-12-07 실서비스 확인: ekodi.kr/cgma/* 는 청계면상인회 전용 게이트웨이(cheonggye-market)가 받아 /cgma/sign/ 이
// 404였으므로, 청계면상인회 서명 링크도 플랫폼 라우터가 직접 응답하는 /edocs/sign/ 으로 발급합니다.
// /cgma/sign/ 경로 처리(cgma-edoc-sign-route.js)는 게이트웨이가 위임하게 될 경우를 위해 그대로 둡니다.
export const EDOC_SIGN_PAGE='https://ekodi.kr/edocs/sign/';
export const edocSignPage=()=>EDOC_SIGN_PAGE;
// 사이트 관리자 화면 주소(전자문서). 관리자 주소는 짧은 사이트 경로를 씁니다(ekodi-church → /ekodichurch).
export const edocAdminPath=tenant=>{const slug=canonicalEdocTenant(tenant);const path=Object.entries(EDOC_PATH_ALIASES).find(([alias,v])=>v===slug&&alias!=='cheonggye')?.[0]||slug;return `/${path}/admin/edocs`;};
