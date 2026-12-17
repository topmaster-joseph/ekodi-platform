import {SOURCES,NOTICES,REVIEWED_AT,noticeStatus,noticeKey} from '../opportunities.js';
const API=()=>new URL('../api/requests',location.href).toString();
const SESSION=()=>new URL('../../study/live/unlock/session',location.href).toString();
export const CHECKLIST=['강사은행·강사 풀 등록 기관 목록 갱신','학위·자격·출강 증빙 원본 확인 상태 갱신','핵심 과정 10분 시연 영상 1개 추가','최근 교육 만족도 결과로 교안 개선 1건','기관 제안 이력 정리(요청 처리 표의 단계 기준)','다음 달 출강 준비물·실습자료 점검'];
const td=(v,cls,label)=>{const x=document.createElement('td');if(v instanceof Node)x.append(v);else x.textContent=v??'';if(cls)x.className=cls;if(label)x.dataset.label=label;return x;};
function renderOpportunities($){
  $('opp-note').textContent=`기준일 ${REVIEWED_AT} 수동 검토 · 자동 수집 아님 · 원공고에서 마감일·자격을 다시 확인하세요.`;
  const seen=new Set();
  $('notices').replaceChildren(...NOTICES.filter(n=>!seen.has(noticeKey(n))&&seen.add(noticeKey(n))).map(n=>{const tr=document.createElement('tr');const st=noticeStatus(n);
    const pill=document.createElement('span');pill.className='pill'+(['마감','제외'].includes(st)?' off':st!=='모집 중'?' warn':'');pill.textContent=st;
    const a=document.createElement('a');a.href=n.source;a.rel='noopener';a.textContent='원문';const src=document.createElement('span');src.append(a,' · '+n.sourceNote);
    tr.append(td(pill,'','상태'),td(`${n.title} (${n.org}, ${n.region})`,'','공고'),td(`${n.posted} ~ ${n.deadline}`,'','게시·마감'),td(`${n.eligibility} / ${n.documents}`,'','지원자격·서류'),td('★'.repeat(n.fit)+'☆'.repeat(3-n.fit),'','적합도'),td(src,'','출처'));return tr;}));
  $('sources').replaceChildren(...SOURCES.map(s=>{const tr=document.createElement('tr');let org=s.org;if(s.url){const a=document.createElement('a');a.href=s.url;a.rel='noopener';a.textContent=s.org;org=a;}
    tr.append(td(s.region,'','지역'),td(org,'','기관'),td(s.check,'','확인 항목'),td(s.status,'','상태'));return tr;}));
}
function setDeskAccess($,allowed){
  for(const id of ['pipeline','opportunities','growth'])$(id).hidden=!allowed;
  $('desk-public-request').hidden=allowed;
  if(!allowed){$('rows').replaceChildren();$('counts').replaceChildren();}
}
async function loadRequests($){
  const r=await fetch(API(),{credentials:'same-origin',cache:'no-store'});
  if(!r.ok){setDeskAccess($,false);$('auth-status').textContent=[401,403].includes(r.status)?'강사 로그인이 필요합니다. 요청 정보는 인증된 강사 세션에서만 볼 수 있습니다.':'요청 정보를 확인하지 못했습니다. 다시 확인해 주세요.';$('auth-actions').hidden=false;return;}
  const d=await r.json();if(d.ok!==true||!Array.isArray(d.records)||!Array.isArray(d.stages)||!d.counts)throw Error('invalid desk response');$('auth-status').textContent=`강사 세션 확인됨 · 요청 ${d.records.length}건`;$('auth-actions').hidden=true;setDeskAccess($,true);
  $('counts').replaceChildren(...d.stages.map(s=>{const p=document.createElement('span');p.className='pill'+(d.counts[s.id]?'':' off');p.textContent=`${s.label} ${d.counts[s.id]||0}`;return p;}));
  $('rows').replaceChildren(...d.records.map(rec=>{
    const f=rec.fields,tr=document.createElement('tr');
    const sel=document.createElement('select');sel.setAttribute('aria-label',rec.no+' 단계');for(const s of d.stages)sel.add(new Option(s.label,s.id));sel.value=rec.stage;
    const note=document.createElement('input');note.placeholder='처리 메모';note.maxLength=500;note.setAttribute('aria-label',rec.no+' 처리 메모');
    const save=document.createElement('button');save.type='button';save.textContent='단계 저장';
    save.addEventListener('click',async()=>{const x=await fetch(new URL(`../api/requests/${rec.no}${String.fromCharCode(47)}stage`,location.href),{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({stage:sel.value,note:note.value})});
      $('desk-status').textContent=x.ok?`${rec.no} 단계를 저장했습니다.`:'저장하지 못했습니다.';if(x.ok)loadRequests($);});
    const del=document.createElement('button');del.type='button';del.className='secondary';del.textContent='삭제';
    del.addEventListener('click',async()=>{if(!confirm(rec.no+' 요청과 개인정보를 삭제합니다. 되돌릴 수 없습니다.'))return;const x=await fetch(new URL('../api/requests/'+rec.no,location.href),{method:'DELETE',credentials:'same-origin'});$('desk-status').textContent=x.ok?'삭제했습니다.':'삭제하지 못했습니다.';if(x.ok)loadRequests($);});
    const box=document.createElement('div');box.append(sel,note,save,del);
    const hist=(rec.history||[]).map(h=>`${h.at.slice(0,10)} ${h.stage}${h.note?': '+h.note:''}`).join('\n');
    const req=document.createElement('div');req.textContent=[f.topic,f.audience,f.headcount&&f.headcount+'명',f.duration,f.level,f.method,f.place,f.dates,f.budget&&'예산 '+f.budget].filter(Boolean).join(' · ')+'\n'+f.purpose;req.className='note';req.title=hist;
    tr.append(td(`${rec.no}\n${rec.createdAt.slice(0,10)}`,'','접수'),td(`${f.org} ${f.dept}\n${f.contactName} ${f.contactEmail} ${f.contactPhone}`,'','기관·담당'),td(req,'','요청'),td(rec.stageLabel,'','단계'),td(box,'','처리'));return tr;}));
}
function init(){
  const $=id=>document.getElementById(id);
  renderOpportunities($);
  $('checklist').replaceChildren(...CHECKLIST.map(c=>{const li=document.createElement('li');li.textContent=c;return li;}));
  $('recheck').addEventListener('click',()=>loadRequests($).catch(()=>{setDeskAccess($,false);$('auth-actions').hidden=false;$('auth-status').textContent='확인 중 오류가 발생했습니다.';}));
  fetch(SESSION(),{credentials:'same-origin',cache:'no-store'}).then(()=>loadRequests($)).then(()=>{const target=location.hash.slice(1);if(['pipeline','opportunities','growth'].includes(target)&&!$(target).hidden)$(target).scrollIntoView({block:'start'});}).catch(()=>{setDeskAccess($,false);$('auth-status').textContent='세션을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.';$('auth-actions').hidden=false;});
}
if(typeof document!=='undefined')document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
