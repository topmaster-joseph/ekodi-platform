// 「AI 작업이력」 화면과 메뉴 (SITE-AI-WORK-HISTORY-001). 서버 의존이 없어 Shared Site 라우터가 가볍게 내보낸다.
// 각 사이트 「사이트관리」 탭과 최고관리자 「사이트별 기능 › AI 기능」이 같은 주소를 연다. 권한은 /api/site-ai/history 가 확인한다.
export const SITE_AI_HISTORY_MENU_KEY = 'ai-history';
const PAGE_PATH = '/site-ai-history';
const SCRIPT_PATH = '/site-ai-history.js';

export function withAiHistoryMenu(adminHub, subjectKey) {
  const key = String(subjectKey || '').trim().toLowerCase();
  if (!adminHub || !Array.isArray(adminHub.groups) || !/^[a-z0-9-]{1,80}$/.test(key)) return adminHub;
  if (adminHub.groups.some(g => (g.items || []).some(i => i.key === SITE_AI_HISTORY_MENU_KEY))) return adminHub;
  return Object.freeze({ ...adminHub, groups: [...adminHub.groups, { id: SITE_AI_HISTORY_MENU_KEY, label: 'AI 작업이력',
    items: [{ key: SITE_AI_HISTORY_MENU_KEY, label: 'AI 작업이력', href: `${PAGE_PATH}?site=${encodeURIComponent(key)}&embed=my`, top: false }] }] });
}

const CSS = `*{box-sizing:border-box}body{margin:0;padding:12px;font:15px/1.5 system-ui,-apple-system,"Noto Sans KR","Segoe UI",sans-serif;color:#172033;background:#fff}
h1{margin:0 0 10px;font-size:18px}.bar{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}.bar button{min-height:36px;padding:0 13px;border:1px solid #cfd8e3;border-radius:999px;background:#fff;color:#334155;font:inherit;font-size:14px;cursor:pointer}
.bar button[aria-pressed=true]{background:#173b63;border-color:#173b63;color:#fff;font-weight:700}.wait{margin:0 0 10px;padding:9px 12px;border:1px solid #f1b24a;border-radius:10px;background:#fff8ea;color:#7a4a00;font-weight:700}
ol{list-style:none;margin:0;padding:0}li{padding:10px 2px;border-top:1px solid #e6ebf1;overflow-wrap:anywhere}li p{margin:2px 0 0;color:#46536a;font-size:14px}.top{display:flex;flex-wrap:wrap;gap:4px 8px;align-items:baseline}.top time{color:#667085;font-size:13px}
.who{padding:1px 8px;border-radius:999px;background:#eef3f9;color:#173b63;font-size:12px;font-weight:700}.st{margin-left:auto;font-size:13px;font-weight:700;color:#475467}.st[data-p=done]{color:#0f6b45}.st[data-p=stop]{color:#b42318}.st[data-p=wait]{color:#9a5b00}.st[data-p=open]{color:#175cd3}.empty{color:#667085}
/* 목록은 한 줄, 누르면 세부내용(2027-01-03 소유자 지시). 휴대폰은 두 줄로 쌓고, PC는 일시·담당·작업·내용·상태를 열로 맞춘다. */
li{padding:0}.top{display:flex;flex-wrap:wrap;gap:2px 8px;align-items:center;width:100%;min-height:44px;padding:7px 4px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.top:hover{background:#f6f9fc}.top:focus-visible{outline:2px solid #175cd3;outline-offset:-2px}.top::after{content:'▾';color:#667085;font-size:12px}.top[aria-expanded=true]::after{transform:rotate(180deg)}.top[aria-expanded=true]{background:#eef3f9}
.sum{flex:1 0 100%;order:9;min-width:0;overflow:hidden;color:#46536a;font-size:14px;text-overflow:ellipsis;white-space:nowrap}.top:not(:has(.st))::after{margin-left:auto}
dl{display:grid;grid-template-columns:76px minmax(0,1fr);gap:4px 10px;margin:0;padding:8px 10px 12px;background:#f8fafc;font-size:14px}dl[hidden]{display:none}dt{color:#667085}dd{margin:0}
@media(min-width:760px){body{font-size:14px}.bar button{min-height:32px}.head{display:grid!important;color:#667085;font-size:12px;font-weight:700;border-top:0}.head,.top{grid-template-columns:118px 92px 150px minmax(0,1fr) 110px 14px;gap:0 12px;align-items:center;padding:0 8px}.top{display:grid;min-height:34px}
.top time{order:0;font-size:13px}.who{order:1;justify-self:start}.top strong{order:2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sum{order:3}.st{order:4;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.top::after,.top:not(:has(.st))::after{order:5;grid-column:6;margin:0}dl{padding-left:138px}}
.head{display:none}`;

const JS = `(()=>{'use strict';
const site=new URLSearchParams(location.search).get('site')||'',root=document.getElementById('history'),bar=document.getElementById('filters'),wait=document.getElementById('wait');
const F=[['','전체'],['inspect','자율점검'],['improve','자율개선'],['central','중앙 AI 협업'],['owner','최고관리자 보고']];let data=null,filter='',tries=0;
function token(){try{const now=Math.floor(Date.now()/1000)+30;const read=raw=>{try{const v=JSON.parse(raw||'null'),s=v?.currentSession||v?.session||v,t=String(s?.access_token||''),e=Number(s?.expires_at||0);return t&&(!e||e>now)?t:''}catch{return''}};
const m=read(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token'));if(m)return m;const w=JSON.parse(sessionStorage.getItem('ekodi-workspace-admin-session')||'null'),t=String(w?.accessToken||''),e=Number(w?.expiresAt||0);return t&&(!e||e>now)?t:''}catch{return''}}
function el(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
function say(text){root.replaceChildren(el('li',text,'empty'))}
function when(v){const d=new Date(v);return Number.isNaN(d.getTime())?'':d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}
function full(v){const d=new Date(v);return Number.isNaN(d.getTime())?'':d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'long',timeStyle:'short'})}
function draw(){bar.replaceChildren();for(const [key,label] of F){const n=key?data.items.filter(i=>i.category===key).length:data.items.length,b=el('button',label+' '+n);b.type='button';b.dataset.filter=key;b.setAttribute('aria-pressed',String(key===filter));b.onclick=()=>{filter=key;draw()};bar.append(b)}
wait.hidden=!data.waitingOwner;wait.textContent=data.waitingOwner?'최고관리자 허락을 기다리는 일 '+data.waitingOwner+'건':'';
const list=data.items.filter(i=>!filter||i.category===filter);if(!list.length)return say('아직 남은 이력이 없습니다.');
const head=el('li','','head');head.setAttribute('aria-hidden','true');for(const t of ['일시','담당','작업','내용','상태'])head.append(el('span',t));
root.replaceChildren(head,...list.map((i,n)=>{const li=el('li'),top=el('button','','top'),box=el('dl');li.dataset.category=i.category;top.type='button';box.id='detail-'+n;box.hidden=true;top.setAttribute('aria-controls',box.id);top.setAttribute('aria-expanded','false');
top.append(el('span',i.who,'who'),el('strong',i.title),el('time',when(i.at)));if(i.status){const s=el('span',i.status,'st');s.dataset.p=i.progress;top.append(s)}if(i.summary)top.append(el('span',i.summary,'sum'));
const kind=(F.find(([k])=>k===i.category)||[])[1]||'';for(const [k,v] of [['일시',full(i.at)],['구분',kind],['담당',i.who],['작업',i.title],['상태',i.status],['내용',i.summary]])if(v)box.append(el('dt',k),el('dd',v));
top.onclick=()=>{const open=box.hidden;box.hidden=!open;top.setAttribute('aria-expanded',String(open))};li.append(top,box);return li}))}
async function load(){const t=token();if(!t){if(tries++<15){setTimeout(load,1000);return}return say('로그인한 뒤 다시 열어 주세요.')}
try{const r=await fetch('/api/site-ai/history?site='+encodeURIComponent(site),{headers:{accept:'application/json',authorization:'Bearer '+t},credentials:'omit',cache:'no-store'});
if(r.status===401||r.status===403)return say('이 사이트의 관리자만 볼 수 있습니다.');if(!r.ok)return say('이력을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.');data=await r.json();draw()}catch{say('이력을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.')}}
load();
})();`;

const HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>AI 작업이력</title><style>${CSS}</style></head><body><main><h1>AI 작업이력</h1><p class="wait" id="wait" role="status" hidden></p><div class="bar" id="filters" role="group" aria-label="이력 종류"></div><ol id="history" aria-live="polite"><li class="empty">불러오고 있습니다.</li></ol></main><script src="${SCRIPT_PATH}?v=20270103" defer></script></body></html>`;

export function siteAiHistoryAsset(request) {
  const path = new URL(request.url).pathname;
  if (path !== PAGE_PATH && path !== SCRIPT_PATH) return null;
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method Not Allowed', { status: 405, headers: { allow: 'GET, HEAD', 'cache-control': 'no-store' } });
  const page = path === PAGE_PATH;
  return new Response(request.method === 'HEAD' ? null : page ? HTML : JS, { headers: {
    'content-type': page ? 'text/html; charset=utf-8' : 'application/javascript; charset=utf-8',
    'cache-control': page ? 'no-store' : 'public, max-age=300', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex, nofollow',
    ...(page ? { 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'same-origin',
      'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'" } : {}),
  } });
}
