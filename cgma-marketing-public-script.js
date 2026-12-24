// /cgma/marketing 공개 화면 스크립트(CGMA-MARKETING-TIERS-001). 서비스가 닫혀 있거나 확인하지 못하면 원래 「비활성화」 안내를 그대로 둔다.
// 문자열로 두는 이유: 배포 번들러가 함수를 바꾸지 않게 하고, 사용자 자료는 textContent 로만 넣는다.
export const CGMA_MARKETING_SCRIPT_PATH = '/cgma/marketing/service.js';
export const CGMA_MARKETING_PUBLIC_SCRIPT = String.raw`(function(){
var API='/storage/api/control/storage/google/cgma-marketing';
function el(tag,cls,text){var n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n}
function token(){try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i)||'';if(!/^sb-renzehysxirjilvdxacv-auth-token(?:\.\d+)?$/.test(k))continue;var r=JSON.parse(localStorage.getItem(k)||'null');var s=r&&(r.currentSession||r.session||r);if(s&&s.access_token&&Number(s.expires_at)*1000>Date.now()+15000)return s.access_token}}catch(e){}return ''}
async function call(path,body){var h={accept:'application/json'},t=token();if(t)h.authorization='Bearer '+t;if(body)h['content-type']='application/json';var r=await fetch(API+path,{method:body?'POST':'GET',cache:'no-store',credentials:'omit',headers:h,body:body?JSON.stringify(body):undefined});var d=await r.json().catch(function(){return {}});if(!r.ok)throw new Error(d.error||('오류 '+r.status));return d}
function field(label,input){var l=el('label','mk-field');l.append(el('span','',label),input);return l}
function select(map){var s=el('select');Object.keys(map).forEach(function(k){var o=el('option','',map[k]);o.value=k;s.append(o)});return s}
function table(d){var t=el('table','mk-table'),head=el('tr');head.append(el('th','','기능'));d.tiers.forEach(function(x){head.append(el('th','',x.label))});var th=el('thead');th.append(head);t.append(th);var b=el('tbody');d.features.forEach(function(f){var r=el('tr');r.append(el('th','',f.label));d.tiers.forEach(function(x){var v=f.tiers[x.id];r.append(el('td','',v&&v.on?(f.counted&&v.limit?'월 '+v.limit+'회':'○'):'–'))});b.append(r)});t.append(b);return t}
function maker(me){var list=me.features.filter(function(f){return f.counted});var box=el('section','paused-card mk-card');box.append(el('h2','','홍보글 만들어 보기'));if(!list.length){box.append(el('p','','지금 '+me.tierLabel+' 등급에 열린 만들기 기능이 없습니다.'));return box}
var modes={};list.forEach(function(f){modes[f.key]=f.label});var state=me,mode=select(modes),kind=el('select'),tone=select(me.tones),name=el('input'),focus=el('input'),out=el('textarea'),msg=el('p','mk-msg'),note=el('p','mk-note'),go=el('button','paused-primary mk-btn','만들기'),copy=el('button','paused-secondary mk-btn','복사');
name.maxLength=40;name.required=true;name.placeholder='가게 이름';focus.maxLength=200;focus.required=true;focus.placeholder='예: 겨울방학 세트메뉴 할인';out.rows=8;out.hidden=true;out.setAttribute('aria-label','만든 글');copy.type='button';copy.hidden=true;msg.setAttribute('role','status');
function cur(){return state.features.find(function(f){return f.key===mode.value})}
function sync(){var f=cur();go.disabled=!!f&&f.left===0;note.textContent=me.tierLabel+' · '+(f&&f.limit?'이번 달 '+f.left+'회 남음':'횟수 제한 없음')}
function kinds(){kind.replaceChildren();var k=(cur()||{}).kinds||{};Object.keys(k).forEach(function(x){var o=el('option','',k[x]);o.value=x;kind.append(o)});sync()}
mode.onchange=kinds;kinds();
var form=el('form','mk-form');form.append(field('기능',mode),field('만들 글',kind),field('말투',tone),field('가게 이름',name),field('알리고 싶은 내용',focus),go);
form.onsubmit=async function(e){e.preventDefault();go.disabled=true;msg.textContent='만드는 중…';try{state=await call('/draft',{mode:mode.value,kind:kind.value,tone:tone.value,name:name.value,focus:focus.value});out.value=state.text;out.hidden=copy.hidden=false;msg.textContent='만들었습니다. 고쳐서 쓰세요.'}catch(x){msg.textContent=x.message}sync()};
copy.onclick=async function(){try{await navigator.clipboard.writeText(out.value);msg.textContent='복사했습니다.'}catch(e){out.select()}};
box.append(form,note,msg,out,copy);return box}
async function start(){var d;try{d=await call('/public')}catch(e){return}if(!d.enabled)return;
var me=null;try{me=await call('/me')}catch(e){}
var main=document.querySelector('main');if(!main)return;
var css=document.createElement('style');css.textContent='.paused-main{align-content:start;gap:18px}.mk-card h1{font-size:clamp(1.8rem,5vw,2.8rem)!important}.mk-card{padding:clamp(1.2rem,4vw,2.4rem)!important}.mk-table{width:100%;border-collapse:collapse;margin-top:1rem;font-size:.95rem}.mk-table th,.mk-table td{padding:.6rem .4rem;border-bottom:1px solid #e3e8e4;text-align:center}.mk-table th:first-child{text-align:left}.mk-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:.8rem;margin-top:1rem;align-items:end}.mk-field{display:grid;gap:.3rem;font-size:.85rem;font-weight:700}.mk-field input,.mk-field select,.mk-card textarea{width:100%;min-height:44px;padding:.5rem .7rem;border:1px solid #bac1bb;border-radius:10px;font:inherit;background:#fff}.mk-card textarea{margin:.6rem 0}.mk-btn{min-height:44px;padding:0 1.2rem;border:0;border-radius:99px;font:inherit;font-weight:800;cursor:pointer}.mk-btn:disabled{opacity:.5}.mk-note,.mk-msg{color:#5c6660;font-size:.9rem;margin:.6rem 0 0}';document.head.append(css);
document.title='청계상권 마케팅 AI | 청계면상인회';var st=document.querySelector('.paused-state');if(st)st.remove();
var intro=el('section','paused-card mk-card');intro.append(el('h1','','청계상권 마케팅 AI'),el('p','paused-lead','우리 가게 소식과 홍보글을 쉽게 만드는 청계면상인회 서비스입니다.'));if(d.features.length)intro.append(table(d));
var links=el('div','paused-actions');[['내 가게AI 열기','/cgma/my/?section=store','paused-primary'],['정회원 가입 안내','/cgma/member/?apply=1','paused-secondary'],['고급구독 알아보기','https://ekodi.kr/ekodibiz/marketing-ai','paused-secondary']].forEach(function(x){var a=el('a',x[2],x[0]);a.href=x[1];links.append(a)});intro.append(links);
main.replaceChildren(intro);if(me&&me.enabled)main.prepend(maker(me)),main.prepend(intro)}
start()})();`;
