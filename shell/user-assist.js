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

const VERSION='6';
// 개선 아이디어 보상(2026-12-11): ekodi.kr 에서 로그인한 상태면 로그인 증명(토큰)을 함께 보내 서버가 검증한다.
const AUTH_STORAGE_KEY='sb-renzehysxirjilvdxacv-auth-token';
const ORIGIN='https://ekodi.kr';
const FEEDBACK_API=`${ORIGIN}/api/site-ai/feedback`;
const STYLE_HREF=`${ORIGIN}/shell/user-assist.css?v=${VERSION}`;
const EASY_KEY='ekodi.userAssist.easy';
const POS_KEY='ekodi.userAssist.pos';
const PRIVATE_SEGMENTS=new Set(['admin','auth','api','my','control','work','workspace-api','oauth','oauth-consent','mail','messenger','mcp','login','logout','callback','pay','checkout','sign','signature','edoc']);
const CATEGORIES=[['display','글자·화면이 깨져요'],['broken','기능이 작동하지 않아요'],['find','찾기 어려워요'],['idea','개선 아이디어'],['other','기타 의견']];
// 페이지 언어를 따른다 (2026-12-12 소유자 요청): <html lang="en…"> 이면 영어로 표시하고, 언어 전환 시 즉시 다시 그린다.
const CATEGORIES_EN={display:'Text or layout looks broken',broken:'Something does not work',find:'Hard to find',idea:'Improvement idea',other:'Other feedback'};
function isEn(){return /^en(?:-|$)/i.test(document.documentElement.getAttribute('lang')||'')}
function T(ko,en){return isEn()?en:ko}

function publicPage(){
  // Embedded views (e.g. the live player inside the church homepage card) sit in a
  // page that already shows its own 도움 tab; never show a second one inside.
  try{if(window.top!==window.self)return false}catch{return false}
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
  if(toggle){toggle.setAttribute('aria-pressed',on?'true':'false');toggle.querySelector('span').textContent=on?T('쉬운 화면 끄기','Turn off easy view'):T('쉬운 화면 켜기','Turn on easy view');}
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
  const tab=el('button',{type:'button',class:'ekodi-assist-tab','aria-expanded':'false','aria-controls':'ekodiAssistPanel',title:T('누르면 열리고, 위아래로 끌면 옮겨집니다 (Alt+↑/↓)','Tap to open, drag up or down to move (Alt+↑/↓)')},T('도움','Help'));
  const panel=el('section',{id:'ekodiAssistPanel',class:'ekodi-assist-panel',role:'dialog','aria-label':T('에코디 이용 도움','EKODI help'),hidden:''});
  const head=el('div',{class:'ekodi-assist-head'});
  head.append(el('strong',{},T('무엇을 도와드릴까요?','How can we help?')));
  const close=el('button',{type:'button',class:'ekodi-assist-close','aria-label':T('닫기','Close')},'×');
  head.append(close);

  const easy=el('button',{type:'button',class:'ekodi-assist-action','data-ekodi-assist-easy':'','aria-pressed':'false'});
  easy.append(el('span',{},T('쉬운 화면 켜기','Turn on easy view')),el('small',{},T('글씨를 크게, 버튼을 넓게','Larger text, wider buttons')));
  const my=el('a',{class:'ekodi-assist-action',href:`${ORIGIN}/my/`});
  my.append(el('span',{},T('내 에코디','My EKODI')),el('small',{},T('구독·포인트·시안·결재 한곳에서','Subscriptions, points, drafts and approvals in one place')));
  const report=el('button',{type:'button',class:'ekodi-assist-action','data-ekodi-assist-report':''});
  report.append(el('span',{},T('불편·아이디어','Feedback & ideas')),el('small',{},T('문제나 개선 아이디어를 알려 주세요','Tell us about a problem or an idea')));

  const form=el('form',{class:'ekodi-assist-form',hidden:'',novalidate:''});
  const select=el('select',{name:'category','aria-label':T('불편 종류','Feedback type')});
  for(const [value,label] of CATEGORIES)select.append(el('option',{value},isEn()?CATEGORIES_EN[value]:label));
  const text=el('textarea',{name:'message',rows:'3',maxlength:'1000','aria-label':T('불편한 점','What went wrong'),placeholder:T('예: 글씨가 너무 작아요 / 신청 버튼이 눌리지 않아요','e.g. The text is too small / The apply button does not respond')});
  const note=el('small',{class:'ekodi-assist-note'},T('이름·연락처는 적지 않아도 됩니다. 적힌 연락처는 자동으로 가려집니다.','No name or contact needed. Any contact details you type are masked automatically.'));
  const send=el('button',{type:'submit',class:'ekodi-assist-send'},T('보내기','Send'));
  const status=el('p',{class:'ekodi-assist-status',role:'status','aria-live':'polite'});
  const reward=el('small',{class:'ekodi-assist-note ekodi-assist-reward',hidden:''});
  const syncReward=()=>{const idea=select.value==='idea';reward.hidden=!idea;
    if(idea)reward.textContent=loginToken()?T('로그인 상태입니다. 아이디어가 반영되면 에코디 포인트(100~1000P)로 보상해 드립니다.','You are signed in. If your idea is adopted, you will receive EKODI points (100–1000P).'):T('로그인한 상태로 보내 주시면 반영 시 에코디 포인트로 보상해 드립니다.','Send while signed in to receive EKODI points if your idea is adopted.');};
  select.addEventListener('change',syncReward);
  form.append(select,text,reward,note,send,status);

  panel.append(head,easy,my,report,form);
  root.append(tab,panel);

  const setOpen=open=>{panel.hidden=!open;tab.setAttribute('aria-expanded',open?'true':'false');if(open)easy.focus();};
  makeDraggable(root,tab,()=>setOpen(panel.hidden));
  placeRoot(root,loadPos());
  close.addEventListener('click',()=>{setOpen(false);tab.focus();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){setOpen(false);tab.focus();}});
  // 패널 밖(다른 화면)을 누르면 자동으로 닫는다 (2026-12-13 소유자 요청). 입력 중인 내용은 그대로 남는다.
  const outside=event=>{if(!root.isConnected){document.removeEventListener('pointerdown',outside,true);return;}
    if(panel.hidden||root.contains(event.target))return;setOpen(false);};
  document.addEventListener('pointerdown',outside,true);
  easy.addEventListener('click',()=>{const on=!document.documentElement.hasAttribute('data-ekodi-easy');store('set',on);applyEasy(on);});
  report.addEventListener('click',()=>{form.hidden=!form.hidden;if(!form.hidden)text.focus();});
  let sending=false;
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(sending)return;
    const message=text.value.trim();
    if(message.length<4){status.textContent=T('불편한 점을 조금만 더 적어 주세요.','Please add a little more detail.');text.focus();return;}
    sending=true;send.disabled=true;status.textContent=T('보내는 중…','Sending…');
    try{
      const token=select.value==='idea'?loginToken():'';
      const post=(category,body)=>fetch(FEEDBACK_API,{method:'POST',mode:'cors',credentials:'omit',headers:{'content-type':'application/json',...(token&&category==='idea'?{authorization:'Bearer '+token}:{})},
        body:JSON.stringify({category,message:body,path:location.pathname,easyMode:document.documentElement.hasAttribute('data-ekodi-easy')})});
      let response=await post(select.value,message);
      let data=await response.json().catch(()=>({}));
      // 서버가 아직 '개선 아이디어' 분류를 모르면(배포 시차) 내용을 잃지 않도록 '기타 의견'으로 표시해 다시 보낸다.
      if(!response.ok&&data.code==='FEEDBACK_CATEGORY_REQUIRED'&&select.value==='idea'){response=await post('other','[개선 아이디어] '+message);data=await response.json().catch(()=>({}));}
      if(response.ok&&data.ok){status.textContent=isEn()?'Received. Thank you.':(data.message||'접수되었습니다. 감사합니다.');text.value='';}
      else status.textContent=isEn()?'We could not receive it right now. Please try again shortly.':(data.message||'지금은 접수하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }catch{status.textContent=T('연결이 원활하지 않습니다. 잠시 후 다시 시도해 주세요.','Connection problem. Please try again shortly.');}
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
  // 페이지가 언어를 바꾸면(<html lang> 변경) 도움 패널을 그 언어로 다시 그린다.
  let lastEn=isEn();
  new MutationObserver(()=>{const en=isEn();if(en===lastEn)return;lastEn=en;
    const old=document.querySelector('[data-ekodi-user-assist-root]');if(!old)return;
    const wasOpen=!old.querySelector('.ekodi-assist-panel')?.hidden;old.replaceWith(build());
    applyEasy(document.documentElement.hasAttribute('data-ekodi-easy'));
    if(wasOpen)document.querySelector('[data-ekodi-user-assist-root] .ekodi-assist-tab')?.click();
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
}
window.EKODIUserAssist=Object.freeze({version:VERSION,setEasy:on=>{store('set',on);applyEasy(on);}});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
