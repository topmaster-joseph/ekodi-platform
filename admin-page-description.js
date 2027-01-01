// 2026-12-11 회장 요청: 관리자 화면 전체에서 제목 아래 반복되는 설명 문구는 숨기고, 제목(ⓘ)을 누르면 펼친다.
// ADMIN-TABS-VISIBLE-001 (2027-01-02 소유자 지시): 탭은 가로로 밀지 않아도 모두 보이게 줄바꿈하고, 제목 위 꼬리표는 숨긴다.
// 공통 셸(#pageTitle + #pageCopy)을 쓰는 모든 관리자 화면 묶음(운영공간·상점·교회)에 같은 코드가 앞에 붙는다.
// #pageCopy 는 오류·안내 메시지 칸으로도 쓰이므로: 제목이 바뀔 때 들어온 글 = 화면 설명(숨김),
// 제목은 그대로인데 새로 들어온 글 = 메시지(바로 보임). 브라우저 저장소는 쓰지 않는다.
import {mountAdminRowLinkClick} from './admin-row-link.js';
export function mountAdminPageDescriptionToggle(){
  const run=()=>{
    const t=document.getElementById('pageTitle'),c=document.getElementById('pageCopy');
    if(!t||!c||t.dataset.descToggle)return;
    t.dataset.descToggle='1';
    if(!document.getElementById('ekodiPageDescStyle')){const st=document.createElement('style');st.id='ekodiPageDescStyle';st.textContent='#pageTitle[data-desc-toggle]{cursor:pointer}#pageTitle[data-desc-toggle]::after{content:"ⓘ";font-size:.5em;font-weight:600;color:#98a2b3;margin-left:6px;vertical-align:middle}#pageTitle[aria-expanded=true]::after{color:#155eef}#pageCopy[hidden]{display:none!important}main :is(#ekodi-never,[role=tablist],[class$="-tabs"],[class*="-tabs "]){flex-wrap:wrap!important;overflow:visible!important}main>.heading .eyebrow{display:none!important}';document.head.append(st)}
    t.setAttribute('role','button');t.tabIndex=0;t.title='눌러서 설명 보기';
    let desc='',pending=false;
    const collapse=()=>{desc=c.textContent;c.hidden=!!desc.trim();t.setAttribute('aria-expanded','false')};
    const toggle=()=>{if(!c.textContent.trim())return;c.hidden=!c.hidden;t.setAttribute('aria-expanded',String(!c.hidden))};
    t.addEventListener('click',toggle);
    t.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle()}});
    new MutationObserver(()=>{pending=true;setTimeout(()=>{if(!pending)return;pending=false;collapse()},0)}).observe(t,{childList:true,characterData:true,subtree:true});
    new MutationObserver(()=>{if(pending)return;const text=c.textContent;if(c.hidden&&text.trim()&&text!==desc)c.hidden=false}).observe(c,{childList:true,characterData:true,subtree:true});
    collapse();
  };
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
}
// 배포 번들(esbuild keepNames)은 함수 본문에 __name(...) 호출을 넣으므로, 전역을 건드리지 않는 자체 __name 을 함께 감싼다.
// 같은 전단(prelude)에 메뉴 줄 전체 클릭(admin-row-link.js)도 함께 붙여 모든 관리자 화면에 적용한다.
export const ADMIN_PAGE_DESCRIPTION_PRELUDE=`;((__name)=>{(${mountAdminPageDescriptionToggle.toString()})();(${mountAdminRowLinkClick.toString()})();})((target)=>target);\n`;
