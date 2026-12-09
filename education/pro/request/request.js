import {programs,audiences,durations,levels} from '../catalog-data.js';
// 상대 경로: ekodi.kr/edu/pro/request/ → /edu/pro/api/requests, Education 원본(/pro/request/) → /pro/api/requests.
// 주의: /edu 마운트는 JS 안에서 슬래시로 시작하는 문자열 앞에 /edu를 붙이므로 그런 문자열을 쓰지 않는다.
export const apiUrl=(path='',base=typeof location!=='undefined'?location.href:'https://ekodi.kr/edu/pro/request/')=>{
  const root=new URL('../api/requests',base);return path?new URL(path,root.href+String.fromCharCode(47)).toString():root.toString();};
export function collect(form){
  const f=new FormData(form),o={};
  for(const k of ['org','dept','contactName','contactEmail','contactPhone','audience','headcount','topic','duration','level','method','place','budget','dates','purpose','website'])o[k]=String(f.get(k)||'').trim();
  o.consent=f.get('consent')==='on';return o;
}
const MSG={consent_required:'개인정보 수집·이용에 동의해 주세요.',required:'필수 항목(*)을 입력해 주세요.',contact_required:'이메일 또는 전화번호 중 하나를 입력해 주세요.',bad_email:'이메일 형식을 확인해 주세요.',bad_phone:'전화번호 형식을 확인해 주세요.',bad_headcount:'인원은 숫자로 입력해 주세요.',too_large:'내용이 너무 깁니다.',origin_forbidden:'허용되지 않은 접근입니다.',not_configured:'접수 저장소가 준비되지 않았습니다. 잠시 후 다시 시도해 주세요.'};
function init(){
  const $=id=>document.getElementById(id);
  for(const a of audiences)$('audience').add(new Option(a.label,a.label));
  for(const p of programs)$('topic').add(new Option(p.title,p.title));
  for(const d of durations)$('duration').add(new Option(d.label,d.label));
  for(const l of levels)$('level').add(new Option(l.label,l.label));
  const topic=new URLSearchParams(location.search).get('topic');if(topic){const p=programs.find(x=>x.id===topic);if(p)$('topic').value=p.title;}
  $('form').addEventListener('submit',async e=>{
    e.preventDefault();const body=collect(e.target),st=$('form-status');
    if(!body.consent){st.textContent=MSG.consent_required;return;}
    if(!body.org||!body.contactName||!body.purpose){st.textContent=MSG.required;return;}
    if(!body.contactEmail&&!body.contactPhone){st.textContent=MSG.contact_required;return;}
    $('submit').disabled=true;st.textContent='접수 중입니다…';
    try{
      const r=await fetch(apiUrl(),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),credentials:'same-origin'});
      const d=await r.json().catch(()=>({}));
      if(!r.ok||!d.ok){st.textContent=d.message||MSG[d.code]||'접수하지 못했습니다. 잠시 후 다시 시도해 주세요.';$('submit').disabled=false;return;}
      e.target.hidden=true;const box=$('receipt');box.hidden=false;
      box.innerHTML='<h3>접수되었습니다</h3><p>접수번호 <strong id="r-no"></strong></p><p>확인코드 <strong id="r-token"></strong></p><p class="note">확인코드는 다시 보여 드릴 수 없습니다. 이 화면을 캡처하거나 적어 두세요. 담당 강사가 확인 후 연락드립니다.</p>';
      $('r-no').textContent=d.no;$('r-token').textContent=d.token;
      const lf=$('lookup');lf.no.value=d.no;lf.token.value=d.token;box.focus();
    }catch{st.textContent='네트워크 오류로 접수하지 못했습니다. 다시 시도해 주세요.';$('submit').disabled=false;}
  });
  $('lookup').addEventListener('submit',async e=>{
    e.preventDefault();const out=$('lookup-result'),f=e.target;
    const q=new URLSearchParams({no:f.no.value.trim().toUpperCase(),token:f.token.value.trim().toLowerCase()});
    try{const r=await fetch(apiUrl('status?'+q),{credentials:'same-origin'});const d=await r.json().catch(()=>({}));
      out.textContent=d.ok?`${d.no} · 현재 단계: ${d.stageLabel} (접수 ${d.createdAt.slice(0,10)}, 최근 변경 ${d.updatedAt.slice(0,10)})`:(d.message||'조회하지 못했습니다.');}
    catch{out.textContent='네트워크 오류로 조회하지 못했습니다.';}
  });
}
if(typeof document!=='undefined')document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
