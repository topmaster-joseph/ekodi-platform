// 에코디교육 교육자 심사 화면 (/learn/review/) — 최고관리자 세션 전용. 서버가 권한을 다시 확인한다.
export function isEducatorReviewPath(path) {
  return path === '/learn/review' || path === '/learn/review/' || path === '/learn/review/app.js';
}

const HTML = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>교육자 심사 · 에코디교육</title>
<style>body{margin:0;font-family:system-ui,-apple-system,'Noto Sans KR',sans-serif;background:#f4f7fb;color:#102a43}main{max-width:1040px;margin:0 auto;padding:24px 16px}h1{font-size:1.5rem;margin:0 0 6px}.lead{color:#486581;margin:0 0 16px}.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.tabs button{border:1px solid #9fb3c8;background:#fff;border-radius:999px;padding:6px 14px;font:inherit;cursor:pointer}.tabs button[aria-pressed=true]{background:#1d3f72;color:#fff;border-color:#1d3f72}article{background:#fff;border:1px solid #d9e2ec;border-radius:16px;padding:16px;margin:12px 0}article h2{font-size:1.05rem;margin:0 0 6px}.meta{color:#627d98;font-size:.9rem}pre{white-space:pre-wrap;word-break:break-word;font:inherit;background:#f0f4f8;border-radius:10px;padding:10px;margin:8px 0}textarea{width:100%;box-sizing:border-box;border:1px solid #bcccdc;border-radius:10px;padding:8px;font:inherit}.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}.actions button{border:0;border-radius:10px;padding:8px 14px;font:inherit;cursor:pointer;color:#fff}.ok{background:#1f7a4d}.more{background:#9a6b00}.no{background:#b42318}#status{font-weight:600}</style></head>
<body><main><h1>교육자 심사</h1><p class="lead">에코디학습 회원의 교육자 활동 신청을 검토합니다. 학습 완료 기록은 참고자료일 뿐 자격의 근거가 아닙니다. 승인하면 강의용·편집 이용권이 무료로 적용됩니다.</p>
<div class="tabs" role="group" aria-label="상태"><button type="button" data-status="submitted" aria-pressed="true">심사 대기</button><button type="button" data-status="needs_more" aria-pressed="false">보완 요청</button><button type="button" data-status="approved" aria-pressed="false">승인</button><button type="button" data-status="rejected" aria-pressed="false">반려</button><button type="button" data-status="withdrawn" aria-pressed="false">동의 철회</button></div>
<p id="status" role="status">확인 중</p><div id="list"></div></main><script src="/learn/review/app.js" defer></script></body></html>`;

const APP = `const T={sharing:'지식나눔 교육자',registered:'등록 강사',professional:'전문강사'};let current='submitted';
const $=id=>document.getElementById(id);
function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
async function load(){const st=$('status'),list=$('list');list.replaceChildren();st.textContent='확인 중';
try{const r=await fetch('/api/learning/educator/review?status='+encodeURIComponent(current),{credentials:'include',headers:{accept:'application/json'},cache:'no-store'});
if(r.status===403){st.textContent='최고관리자로 로그인해야 볼 수 있습니다.';const a=el('a','최고관리자 로그인');a.href='/auth/?site=admin&direct=1';list.append(a);return}
if(!r.ok)throw new Error('http_'+r.status);const d=await r.json();const apps=d.applications||[];st.textContent=apps.length?('신청 '+apps.length+'건'):'해당 상태의 신청이 없습니다.';
for(const a of apps){const art=el('article');art.append(el('h2',(T[a.track]||a.track)+' · '+(a.applicantEmail||'이메일 없음')),el('p','신청 '+String(a.createdAt||'').slice(0,10)+(a.decidedAt?' · 결정 '+String(a.decidedAt).slice(0,10)+' ('+(a.reviewer||'')+')':''),'meta'),el('pre',a.intro||''));
if(a.experience)art.append(el('p','경력·자격','meta'),el('pre',a.experience));
if(a.portfolioUrl&&/^https:\\/\\//.test(a.portfolioUrl)){const l=el('a','포트폴리오 열기 ↗');l.href=a.portfolioUrl;l.target='_blank';l.rel='noopener noreferrer';art.append(l)}
art.append(el('p',a.consentLearning&&a.learningSnapshot?('학습 완료 기록 '+a.learningSnapshot.completedSkills+'건 (참고자료)'):'학습 기록 공유 동의 없음','meta'));
if(a.reviewNote)art.append(el('p','심사 의견: '+a.reviewNote,'meta'));
if(a.status==='submitted'||a.status==='needs_more'){const note=el('textarea');note.rows=2;note.maxLength=1000;note.placeholder='심사 의견 (보완 요청·반려 시 필수)';const box=el('div',null,'actions');
for(const [d,label,cls] of [['approved','승인','ok'],['needs_more','보완 요청','more'],['rejected','반려','no']]){const b=el('button',label,cls);b.type='button';b.onclick=()=>decide(a.id,d,note.value);box.append(b)}art.append(note,box)}
list.append(art)}}catch(e){st.textContent='목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'}}
async function decide(id,decision,note){if(decision==='approved'&&!confirm('승인하면 이 회원에게 강의용·편집 이용권이 적용됩니다. 승인할까요?'))return;
const r=await fetch('/api/learning/educator/review/'+encodeURIComponent(id),{method:'POST',credentials:'include',headers:{'content-type':'application/json',accept:'application/json'},body:JSON.stringify({decision,note})});
const d=await r.json().catch(()=>({}));if(!r.ok){$('status').textContent=d.error==='note_required'?'보완 요청·반려에는 심사 의견이 필요합니다.':'처리하지 못했습니다 ('+(d.error||r.status)+').';return}await load()}
for(const b of document.querySelectorAll('.tabs button'))b.onclick=()=>{current=b.dataset.status;for(const x of document.querySelectorAll('.tabs button'))x.setAttribute('aria-pressed',String(x===b));load()};
load();`;

const headers = (type) => ({ 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store, private', 'x-robots-tag': 'noindex, nofollow' });
export function educatorReviewPage() { return new Response(HTML, { headers: headers('text/html') }); }
export function educatorReviewScript() { return new Response(APP, { headers: headers('text/javascript') }); }
