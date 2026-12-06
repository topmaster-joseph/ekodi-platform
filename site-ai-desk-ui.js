// EKODI Site AI Desk — site administrator panel (browser asset + head injector).
// Kept free of server imports so the Shared Site router can serve it cheaply.
// The panel is shown only after /api/site-ai/status confirms this visitor is the
// site's administrator; everything is built with textContent (no server HTML).

const UI_JS = `(()=>{'use strict';
const script=document.currentScript||document.querySelector('script[data-ekodi-site-ai-desk]');
const site=script?.dataset?.siteKey||'';
if(!site||document.querySelector('[data-ekodi-site-ai-desk-root]'))return;
const API='https://ekodi.kr/api/site-ai';
function token(){try{if(document.documentElement.dataset.coopSlug&&document.documentElement.dataset.coopPlatform!=='true'){const c=JSON.parse(sessionStorage.getItem('ekodi-cooperative-auth.v1')||'null');return c?.accessToken||''}const now=Math.floor(Date.now()/1000)+30;const read=raw=>{try{const v=JSON.parse(raw||'null'),s=v?.currentSession||v?.session||v,t=String(s?.access_token||''),e=Number(s?.expires_at||0);return t&&(!e||e>now)?t:''}catch{return''}};const primary=read(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token'));if(primary)return primary;const direct=sessionStorage.getItem('ekodi-auth-token');if(direct)return direct;const ws=(()=>{try{const v=JSON.parse(sessionStorage.getItem('ekodi-workspace-admin-session')||'null'),t=String(v?.accessToken||''),e=Number(v?.expiresAt||0);return t&&(!e||e>now)?t:''}catch{return''}})();if(ws)return ws;for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i)||'';if(/^sb-.*-auth-token$/.test(k)){const t=read(localStorage.getItem(k));if(t)return t}}}catch{}return''}
function el(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
async function call(path,method='GET',body){const h={accept:'application/json'},t=token();if(t)h.authorization='Bearer '+t;if(body)h['content-type']='application/json';const r=await fetch(API+path+(path.includes('?')?'&':'?')+'site='+encodeURIComponent(site),{method,headers:h,body:body?JSON.stringify(body):undefined,credentials:'omit',cache:'no-store'});const d=await r.json().catch(()=>({}));return{status:r.status,data:d}}
const STATUS={proposed:'승인 대기',applying:'적용 중',applied:'적용됨',rejected:'취소됨',rolled_back:'되돌림',escalated:'최고관리자 결정 대기',central_approved:'중앙 AI 승인·개발 등록',central_rejected:'중앙 AI 반려',expired:'만료',failed:'실패'};
let root,panel,stateLine,body,input,go;
function build(){
 root=el('div','','ekodi-sai');root.dataset.ekodiSiteAiDeskRoot='v1';
 const fab=el('button','사이트 AI','ekodi-sai-fab');fab.type='button';fab.setAttribute('aria-expanded','false');
 panel=el('section','','ekodi-sai-panel');panel.hidden=true;panel.setAttribute('aria-label','사이트 AI');
 const head=el('div','','ekodi-sai-head');const title=el('strong','사이트 AI');const close=el('button','닫기','ekodi-sai-link');close.type='button';head.append(title,close);
 stateLine=el('p','','ekodi-sai-state');
 input=el('textarea');input.rows=3;input.maxLength=800;input.placeholder='예) 한 줄 소개를 따뜻하게 바꿔줘 / 메뉴에 주보 탭 추가 / 버튼 색상 정리';
 go=el('button','요청하기','ekodi-sai-primary');go.type='button';
 const hint=el('p','문구는 바로 수정안을 만들고(미리보기 후 적용·되돌리기), 이 사이트의 코드·메뉴·스타일 수정은 중앙 AI 검토·승인 후 표준 절차(검사·스테이징·보호 배포·자동 되돌림)로 반영됩니다. 결제·권한·도메인·비밀값·법적 고지·여러 사이트 공통은 최고관리자 결정입니다.','ekodi-sai-hint');
 body=el('div','','ekodi-sai-body');
 panel.append(head,stateLine,input,go,hint,body);root.append(panel,fab);document.body.append(root);
 fab.onclick=()=>{panel.hidden=!panel.hidden;fab.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)input.focus()};
 close.onclick=()=>{panel.hidden=true;fab.setAttribute('aria-expanded','false')};
 go.onclick=propose;
}
function renderChanges(list,parent){const ul=el('ul','','ekodi-sai-changes');for(const c of list||[]){const li=el('li');li.append(el('b',c.label||c.field),el('span','이전: '+(c.before||'(비어 있음)'),'ekodi-sai-before'),el('span','변경: '+c.after,'ekodi-sai-after'));ul.append(li)}parent.append(ul)}
function renderProposal(p,parent){const card=el('article','','ekodi-sai-card');card.append(el('div',(STATUS[p.status]||p.status)+' · '+new Date(p.createdAt).toLocaleString('ko-KR'),'ekodi-sai-meta'),el('p',p.summary||p.instruction||''));
 if(p.changes?.length)renderChanges(p.changes,card);
 if(p.outOfScope?.length)card.append(el('p','중앙 에코디 협업: '+p.outOfScope.join(', '),'ekodi-sai-note'));
 const actions=el('div','','ekodi-sai-actions');
 if(p.canApply){const a=el('button','적용하기','ekodi-sai-primary');a.type='button';a.onclick=()=>act(p.id,'apply');const r=el('button','취소','ekodi-sai-link');r.type='button';r.onclick=()=>act(p.id,'reject');actions.append(a,r)}
 if(p.canRollback){const b=el('button','되돌리기','ekodi-sai-link');b.type='button';b.onclick=()=>{if(confirm('이 변경을 적용 전 상태로 되돌릴까요?'))act(p.id,'rollback')};actions.append(b)}
 if(actions.childElementCount)card.append(actions);parent.append(card)}
function render(d){body.replaceChildren();
 if(!d.enabled){stateLine.textContent=d.pausedReason||'일시 정지됨';input.disabled=true;go.disabled=true}
 else if(!d.personalAi?.connected?.length){stateLine.textContent='내 AI 계정 연결이 필요합니다. ';const a=el('a','내 AI 연결하기');a.href=d.personalAi?.connectUrl||'https://ekodi.kr/my/#personal-ai';a.target='_blank';a.rel='noopener';stateLine.append(a);input.disabled=false;go.disabled=false}
 else{stateLine.textContent=(d.siteName||'이 사이트')+' · 내 AI('+d.personalAi.connected.join(', ')+')로 작업합니다. 비용은 내 계정에서 차감됩니다.';input.disabled=false;go.disabled=false}
 if(d.proposals?.length){body.append(el('h4','최근 작업'));d.proposals.slice(0,6).forEach(p=>renderProposal(p,body))}
 if(d.changeRequests?.length){body.append(el('h4','코드·메뉴·스타일 요청 진행'));for(const c of d.changeRequests.slice(0,6)){const card=el('article','','ekodi-sai-card');card.append(el('div',(c.progress==='done'?'끝남':'진행 중')+' · '+(c.taskStateKo||({approved:'중앙 AI 승인',needs_owner:'최고관리자 결정 대기',rejected:'반려'}[c.verdict]||c.verdict))+' · '+new Date(c.createdAt).toLocaleString('ko-KR'),'ekodi-sai-meta'),el('p',c.instruction||''));body.append(card)}}}
let sessionWaits=0;
// No session yet (e.g. the admin page is still finishing sign-in): wait locally, up to 60s, instead of an
// anonymous /status call that can only answer 401 (2026-12-07 logged-in proof).
function awaitSession(){if(sessionWaits++>=30)return;setTimeout(()=>{token()?load():awaitSession()},2000)}
async function load(show=false){if(!token()){awaitSession();return}try{const r=await call('/status');if(r.status===401||r.status===403||r.status===404){root?.remove();root=null;return}if(!root)build();if(r.status!==200){stateLine.textContent='사이트 AI 상태를 확인할 수 없습니다.';return}render(r.data);if(show)panel.hidden=false}catch{if(root)stateLine.textContent='연결 오류 — 잠시 후 다시 시도해 주세요.'}}
async function propose(){const text=input.value.trim();if(text.length<2){input.focus();return}go.disabled=true;go.textContent='처리 중…';
 try{const r=await call('/proposals','POST',{instruction:text});const d=r.data||{};
  if(d.proposal){input.value='';await load();const top=el('div','','ekodi-sai-latest');top.append(el('h4',r.status===202||r.status===422?'중앙 에코디 처리 결과':'새 수정안 (미리보기)'));renderProposal(d.proposal,top);if(d.message)top.append(el('p',d.message,'ekodi-sai-note'));body.prepend(top)}
  else{stateLine.textContent=d.error||'요청을 처리하지 못했습니다.';if(d.connectUrl){const a=el('a',' 내 AI 연결하기');a.href=d.connectUrl;a.target='_blank';a.rel='noopener';stateLine.append(a)}}}
 catch{stateLine.textContent='연결 오류 — 잠시 후 다시 시도해 주세요.'}
 finally{go.disabled=false;go.textContent='요청하기'}}
async function act(id,what){try{const r=await call('/proposals/'+encodeURIComponent(id)+'/'+what,'POST',{});const d=r.data||{};await load();
 stateLine.textContent=d.ok?(what==='apply'?(d.allVerified?'적용하고 저장 확인까지 마쳤습니다. ':'적용했습니다. ')+(d.note||''):what==='rollback'?'되돌렸습니다.':'취소했습니다.'):(d.error||'처리하지 못했습니다.')}
 catch{stateLine.textContent='연결 오류 — 잠시 후 다시 시도해 주세요.'}}
window.addEventListener('ekodi-cooperative-session-ready',()=>load());
load();
})();`;

const UI_CSS = `.ekodi-sai{position:fixed;right:16px;bottom:16px;z-index:2147482000;font-family:system-ui,-apple-system,"Noto Sans KR","Segoe UI",sans-serif;color:#172033}
.ekodi-sai-fab{min-height:42px;padding:0 16px;border:0;border-radius:999px;background:#173b63;color:#fff;font:inherit;font-size:13px;font-weight:800;box-shadow:0 8px 24px rgba(23,59,99,.28);cursor:pointer}
.ekodi-sai-panel{position:absolute;right:0;bottom:52px;width:min(380px,calc(100vw - 32px));max-height:min(78vh,680px);overflow:auto;display:grid;gap:8px;padding:14px;border:1px solid #d8e0ea;border-radius:16px;background:#fff;box-shadow:0 18px 50px rgba(23,40,70,.2);text-align:left}
.ekodi-sai-panel[hidden]{display:none}
.ekodi-sai-head{display:flex;justify-content:space-between;align-items:center}.ekodi-sai-head strong{font-size:15px}
.ekodi-sai-state,.ekodi-sai-hint,.ekodi-sai-note,.ekodi-sai-meta{margin:0;font-size:12px;line-height:1.55;color:#556274;word-break:keep-all}
.ekodi-sai-note{color:#8a4b00}
.ekodi-sai textarea{width:100%;box-sizing:border-box;padding:9px;border:1px solid #cfd8e3;border-radius:10px;font:inherit;font-size:13px;resize:vertical}
.ekodi-sai-primary{min-height:36px;padding:0 14px;border:0;border-radius:9px;background:#173b63;color:#fff;font:inherit;font-size:13px;font-weight:800;cursor:pointer}
.ekodi-sai-primary:disabled{opacity:.55;cursor:wait}
.ekodi-sai-link{min-height:32px;padding:0 10px;border:1px solid #cfd8e3;border-radius:9px;background:#fff;color:#173b63;font:inherit;font-size:12px;font-weight:700;cursor:pointer}
.ekodi-sai h4{margin:8px 0 2px;font-size:13px}
.ekodi-sai-card{display:grid;gap:6px;padding:10px;border:1px solid #e3e8ef;border-radius:11px;background:#f8fafc}
.ekodi-sai-card p{margin:0;font-size:13px;line-height:1.5}
.ekodi-sai-changes{margin:0;padding:0;list-style:none;display:grid;gap:6px}
.ekodi-sai-changes li{display:grid;gap:2px;font-size:12px}
.ekodi-sai-before{color:#8a94a3;text-decoration:line-through}.ekodi-sai-after{color:#0f5132;font-weight:700}
.ekodi-sai-actions{display:flex;gap:6px;flex-wrap:wrap}
@media print{.ekodi-sai{display:none}}`;

export function siteAiDeskAsset(request) {
  const path = new URL(request.url).pathname;
  if (path === '/site-ai-desk.js') return new Response(UI_JS, { headers:{ 'content-type':'application/javascript; charset=utf-8', 'cache-control':'public, max-age=300', 'x-content-type-options':'nosniff' } });
  if (path === '/site-ai-desk.css') return new Response(UI_CSS, { headers:{ 'content-type':'text/css; charset=utf-8', 'cache-control':'public, max-age=300', 'x-content-type-options':'nosniff' } });
  return null;
}

const SUBJECT_ALIASES = Object.freeze({ ekodibiz:'ekodi-biz', ekodichurch:'ekodi-church', ekodilab:'ekodi-lab', cheonggye:'cgma',
  'cheonggye-merchants':'cgma', 'cheonggye-merchant-association':'cgma', yogurtpurple:'yogurt' });
export function siteAiDeskSubjectFor(site = {}) {
  const raw = String(site.tenantSlug || site.id || '').trim().toLowerCase();
  const key = SUBJECT_ALIASES[raw] || raw;
  return /^[a-z0-9-]{1,80}$/.test(key) && key !== 'ekodi' ? key : '';
}

class SiteAiDeskHeadInjector {
  constructor(key) { this.key = key; }
  element(element) {
    element.append(`<link rel="stylesheet" href="/site-ai-desk.css" data-ekodi-site-ai-desk-style><script src="/site-ai-desk.js" defer data-ekodi-site-ai-desk data-site-key="${this.key}"></script>`, { html:true });
  }
}

/** 사이트 관리자 화면(HTML)에만 사이트 AI 패널을 붙인다. 권한 판정은 서버 API가 한다. */
export function injectSiteAiDesk(response, site, env = {}) {
  if (String(env.SITE_AI_DESK_ENABLED ?? 'true').trim().toLowerCase() === 'false') return response;
  if (!response || !site || typeof HTMLRewriter !== 'function') return response;
  if (!String(response.headers.get('content-type') || '').toLowerCase().includes('text/html')) return response;
  const key = siteAiDeskSubjectFor(site);
  if (!key) return response;
  return new HTMLRewriter().on('head', new SiteAiDeskHeadInjector(key)).transform(response);
}
