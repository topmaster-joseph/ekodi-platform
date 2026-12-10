/* EKODI 이용자 도움 (EKODI-USER-ASSIST-001, 2026-12-10)
   모든 공개 페이지 오른쪽 가장자리의 「도움」 탭 하나로 세 가지를 제공한다.
   1) 쉬운 화면: 큰 글씨·넓은 줄간격·밑줄 링크·큰 누름 영역. 이 기기 브라우저에만 기억한다.
   2) 불편 신고: 로그인 없이 짧게 남기면 해당 사이트 AI 운영 기록으로 접수된다(개인정보 미수집).
   3) 내 에코디: 구독·포인트·시안·결재를 한곳에서 보는 ekodi.kr/my 로 바로 간다.
   - 관리자·로그인·결제·서명 화면에는 나타나지 않는다. 페이지가 data-ekodi-user-assist="off" 이면 끈다.
   - 인라인 style/script 없이 ekodi.kr 의 외부 CSS 하나만 쓴다(엄격한 CSP 사이트 호환). */
(()=>{
'use strict';
if(window.__EKODI_USER_ASSIST_BOOTED)return;
window.__EKODI_USER_ASSIST_BOOTED=true;

const VERSION='4';
// 개선 아이디어 보상(2026-12-11): ekodi.kr 에서 로그인한 상태면 로그인 증명(토큰)을 함께 보내 서버가 검증한다.
const AUTH_STORAGE_KEY='sb-renzehysxirjilvdxacv-auth-token';
const ORIGIN='https://ekodi.kr';
const FEEDBACK_API=`${ORIGIN}/api/site-ai/feedback`;
const STYLE_HREF=`${ORIGIN}/shell/user-assist.css?v=${VERSION}`;
const EASY_KEY='ekodi.userAssist.easy';
const POS_KEY='ekodi.userAssist.pos';
const PRIVATE_SEGMENTS=new Set(['admin','auth','api','my','control','work','workspace-api','oauth','oauth-consent','mail','messenger','mcp','login','logout','callback','pay','checkout','sign','signature','edoc']);
const CATEGORIES=[['display','글자·화면이 깨져요'],['broken','기능이 작동하지 않아요'],['find','찾기 어려워요'],['idea','개선 아이디어'],['other','기타 의견']];

function publicPage(){
  if(document.documentElement.dataset.ekodiUserAssist==='off'||document.body?.dataset?.ekodiUserAssist==='off')return false;
  const segments=location.pathname.split('/').filter(Boolean).map(v=>v.toLowerCase());
  if(segments.some(v=>PRIVATE_SEGMENTS.has(v)))return false;
  if(/(?:^|\/)(?:admin|auth|login)[^/]*\.html$/i.test(location.pathname))return false;
  return true;
}
function store(action,value){
  try{
    if(action==='get')return localStorage.getItem(EASY_KEY);
    if(value)localStorage.setItem(EASY_KEY,'on');else localStorage.removeItem(EASY_KEY);
  }catch{}
  return null;
}
// 「도움」 탭 세로 위치: 화면 높이 대비 비율(0~1)로 이 기기 브라우저에만 기억한다 (2026-12-10 소유자 요청).
function loadPos(){try{const v=Number(localStorage.getItem(POS_KEY));return Number.isFinite(v)&&v>0&&v<1?v:null}catch{return null}}
function savePos(v){try{localStorage.setItem(POS_KEY,String(Math.round(v*1000)/1000))}catch{}}
function clampRatio(v){return Math.min(.9,Math.max(.08,v))}
// 인라인 style 없이(엄격 CSP) 2% 간격 위치 속성으로 옮긴다: data-ekodi-assist-pos="8"~"90" → CSS 규칙.
function placeRoot(root,ratio){if(ratio==null){root.removeAttribute('data-ekodi-assist-pos');return}
  const step=Math.round(clampRatio(ratio)*50)*2;root.setAttribute('data-ekodi-assist-pos',String(Math.min(90,Math.max(8,step))))}
function makeDraggable(root,tab,onTap){
  let start=null,moved=false;
  tab.addEventListener('pointerdown',e=>{if(e.button!==0)return;start={y:e.clientY,top:root.getBoundingClientRect().top};moved=false;try{tab.setPointerCapture(e.pointerId)}catch{}});
  tab.addEventListener('pointermove',e=>{if(!start)return;const dy=e.clientY-start.y;if(!moved&&Math.abs(dy)<8)return;moved=true;root.setAttribute('data-ekodi-assist-dragging','');
    placeRoot(root,clampRatio((start.top+dy)/Math.max(1,window.innerHeight)));e.preventDefault()});
  const end=e=>{if(!start)return;start=null;root.removeAttribute('data-ekodi-assist-dragging');
    if(moved){savePos(Number(root.getAttribute('data-ekodi-assist-pos')||50)/100);e.preventDefault()}else onTap()};
  tab.addEventListener('pointerup',end);tab.addEventListener('pointercancel',()=>{start=null;moved=false;root.removeAttribute('data-ekodi-assist-dragging')});
  tab.addEventListener('click',e=>{if(e.detail===0)onTap()}); // keyboard Enter/Space
  tab.addEventListener('keydown',e=>{if(!e.altKey||(e.key!=='ArrowUp'&&e.key!=='ArrowDown'))return;e.preventDefault();
    const cur=root.hasAttribute('data-ekodi-assist-pos')?Number(root.getAttribute('data-ekodi-assist-pos'))/100:root.getBoundingClientRect().top/Math.max(1,window.innerHeight);const next=clampRatio(cur+(e.key==='ArrowUp'?-.05:.05));placeRoot(root,next);savePos(next)});
}
function loginToken(){
  if(location.hostname!=='ekodi.kr')return '';
  try{const s=JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY)||'null');const t=String(s?.access_token||'');
    const exp=Number(s?.expires_at||0);return t&&(!exp||exp*1000>Date.now()+30000)?t:''}catch{return ''}
}
function applyEasy(on){
  document.documentElement.toggleAttribute('data-ekodi-easy',Boolean(on));
  const toggle=document.querySelector('[data-ekodi-assist-easy]');
  if(toggle){toggle.setAttribute('aria-pressed',on?'true':'false');toggle.querySelector('span').textContent=on?'쉬운 화면 끄기':'쉬운 화면 켜기';}
}
function el(tag,attrs={},text=''){
  const node=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
  if(text)node.textContent=text;
  return node;
}
function installStyle(){
  if(document.querySelector('link[data-ekodi-user-assist-style]'))return;
  const link=el('link',{rel:'stylesheet',href:STYLE_HREF,'data-ekodi-user-assist-style':VERSION});
  (document.head||document.documentElement).append(link);
}

function build(){
  const root=el('div',{class:'ekodi-assist','data-ekodi-user-assist-root':VERSION});
  const tab=el('button',{type:'button',class:'ekodi-assist-tab','aria-expanded':'false','aria-controls':'ekodiAssistPanel',title:'누르면 열리고, 위아래로 끌면 옮겨집니다 (Alt+↑/↓)'},'도움');
  const panel=el('section',{id:'ekodiAssistPanel',class:'ekodi-assist-panel',role:'dialog','aria-label':'에코디 이용 도움',hidden:''});
  const head=el('div',{class:'ekodi-assist-head'});
  head.append(el('strong',{},'무엇을 도와드릴까요?'));
  const close=el('button',{type:'button',class:'ekodi-assist-close','aria-label':'닫기'},'×');
  head.append(close);

  const easy=el('button',{type:'button',class:'ekodi-assist-action','data-ekodi-assist-easy':'','aria-pressed':'false'});
  easy.append(el('span',{},'쉬운 화면 켜기'),el('small',{},'글씨를 크게, 버튼을 넓게'));
  const my=el('a',{class:'ekodi-assist-action',href:`${ORIGIN}/my/`});
  my.append(el('span',{},'내 에코디'),el('small',{},'구독·포인트·시안·결재 한곳에서'));
  const report=el('button',{type:'button',class:'ekodi-assist-action','data-ekodi-assist-report':''});
  report.append(el('span',{},'불편·아이디어'),el('small',{},'문제나 개선 아이디어를 알려 주세요'));

  const form=el('form',{class:'ekodi-assist-form',hidden:'',novalidate:''});
  const select=el('select',{name:'category','aria-label':'불편 종류'});
  for(const [value,label] of CATEGORIES)select.append(el('option',{value},label));
  const text=el('textarea',{name:'message',rows:'3',maxlength:'1000','aria-label':'불편한 점',placeholder:'예: 글씨가 너무 작아요 / 신청 버튼이 눌리지 않아요'});
  const note=el('small',{class:'ekodi-assist-note'},'이름·연락처는 적지 않아도 됩니다. 적힌 연락처는 자동으로 가려집니다.');
  const send=el('button',{type:'submit',class:'ekodi-assist-send'},'보내기');
  const status=el('p',{class:'ekodi-assist-status',role:'status','aria-live':'polite'});
  const reward=el('small',{class:'ekodi-assist-note ekodi-assist-reward',hidden:''});
  const syncReward=()=>{const idea=select.value==='idea';reward.hidden=!idea;
    if(idea)reward.textContent=loginToken()?'로그인 상태입니다. 아이디어가 반영되면 에코디 포인트(100~1000P)로 보상해 드립니다.':'로그인한 상태로 보내 주시면 반영 시 에코디 포인트로 보상해 드립니다.';};
  select.addEventListener('change',syncReward);
  form.append(select,text,reward,note,send,status);

  panel.append(head,easy,my,report,form);
  root.append(tab,panel);

  const setOpen=open=>{panel.hidden=!open;tab.setAttribute('aria-expanded',open?'true':'false');if(open)easy.focus();};
  makeDraggable(root,tab,()=>setOpen(panel.hidden));
  placeRoot(root,loadPos());
  close.addEventListener('click',()=>{setOpen(false);tab.focus();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){setOpen(false);tab.focus();}});
  easy.addEventListener('click',()=>{const on=!document.documentElement.hasAttribute('data-ekodi-easy');store('set',on);applyEasy(on);});
  report.addEventListener('click',()=>{form.hidden=!form.hidden;if(!form.hidden)text.focus();});
  let sending=false;
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(sending)return;
    const message=text.value.trim();
    if(message.length<4){status.textContent='불편한 점을 조금만 더 적어 주세요.';text.focus();return;}
    sending=true;send.disabled=true;status.textContent='보내는 중…';
    try{
      const token=select.value==='idea'?loginToken():'';
      const post=(category,body)=>fetch(FEEDBACK_API,{method:'POST',mode:'cors',credentials:'omit',headers:{'content-type':'application/json',...(token&&category==='idea'?{authorization:'Bearer '+token}:{})},
        body:JSON.stringify({category,message:body,path:location.pathname,easyMode:document.documentElement.hasAttribute('data-ekodi-easy')})});
      let response=await post(select.value,message);
      let data=await response.json().catch(()=>({}));
      // 서버가 아직 '개선 아이디어' 분류를 모르면(배포 시차) 내용을 잃지 않도록 '기타 의견'으로 표시해 다시 보낸다.
      if(!response.ok&&data.code==='FEEDBACK_CATEGORY_REQUIRED'&&select.value==='idea'){response=await post('other','[개선 아이디어] '+message);data=await response.json().catch(()=>({}));}
      if(response.ok&&data.ok){status.textContent=data.message||'접수되었습니다. 감사합니다.';text.value='';}
      else status.textContent=data.message||'지금은 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    }catch{status.textContent='연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.';}
    finally{sending=false;send.disabled=false;status.scrollIntoView?.({block:'nearest'});}
  });
  return root;
}

function boot(){
  if(!document.body||document.querySelector('[data-ekodi-user-assist-root]'))return;
  const easyOn=store('get')==='on';
  if(easyOn){installStyle();applyEasy(true);}
  if(!publicPage())return;
  installStyle();
  document.body.append(build());
  applyEasy(document.documentElement.hasAttribute('data-ekodi-easy'));
}
window.EKODIUserAssist=Object.freeze({version:VERSION,setEasy:on=>{store('set',on);applyEasy(on);}});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
