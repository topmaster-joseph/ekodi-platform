// 2026-12-13 회장 요청: 메뉴 줄에서 「열기」 글자뿐 아니라 제목·설명 문구 아무 곳을 눌러도 그 메뉴가 열리게 — 모든 사이트 관리자 화면 공통.
// 규칙: 링크가 정확히 하나이고 입력칸·선택·버튼이 없는 줄만 줄 전체를 링크로 쓴다(토글·설정 줄은 그대로).
// 글자를 드래그해 선택 중이면 이동하지 않고, Ctrl/⌘·가운데 클릭은 새 탭으로 연다.
export const ADMIN_ROW_LINK_SELECTOR='.service-row,.tenant-service-row,[data-row-link]';
export function mountAdminRowLinkClick(){
  const g=globalThis;if(g.__ekodiRowLinkMounted||typeof document==='undefined'||typeof document.addEventListener!=='function')return;g.__ekodiRowLinkMounted=true;
  const ROW='.service-row,.tenant-service-row,[data-row-link]';
  const BLOCK='input,select,textarea,button,[role=button],[role=switch],[contenteditable=""],[contenteditable=true]';
  const INTERACTIVE='a,button,input,select,textarea,label,summary,[role=button],[role=switch],[contenteditable]';
  const linkOf=row=>{if(!row||row.querySelector(BLOCK))return null;const links=row.querySelectorAll('a[href]');return links.length===1?links[0]:null};
  const style=()=>{if(document.getElementById('ekodiRowLinkStyle'))return;const st=document.createElement('style');st.id='ekodiRowLinkStyle';st.textContent='[data-row-linked]{cursor:pointer;transition:background-color .12s}[data-row-linked]:hover{background-color:rgba(31,60,136,.04)}';(document.head||document.documentElement).appendChild(st)};
  const mark=()=>{for(const row of document.querySelectorAll(ROW)){if(linkOf(row))row.setAttribute('data-row-linked','');else row.removeAttribute('data-row-linked')}};
  const open=(e)=>{
    if(e.defaultPrevented||(e.type==='click'&&e.button!==0)||(e.type==='auxclick'&&e.button!==1))return;
    const t=e.target instanceof Element?e.target:null;if(!t)return;
    const row=t.closest(ROW);if(!row)return;
    const hit=t.closest(INTERACTIVE);if(hit&&row.contains(hit))return;
    const link=linkOf(row);if(!link)return;
    const sel=g.getSelection?String(g.getSelection()||''):'';if(sel.trim())return;
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.type==='auxclick'){g.open(link.href,'_blank','noopener');return}
    link.click();
  };
  const run=()=>{try{if(!document.body||typeof MutationObserver!=='function')return;style();mark();new MutationObserver(()=>{clearTimeout(run.t);run.t=setTimeout(mark,60)}).observe(document.body,{childList:true,subtree:true});document.addEventListener('click',open);document.addEventListener('auxclick',open)}catch{}};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run,{once:true});else run();
}
