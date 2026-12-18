import {PRIORITY_REVIEWED_AT,PRIORITIES,priorityDraft} from '../priority-response.js';
import {SOURCES,NOTICES,REVIEWED_AT,noticeStatus,noticeKey} from '../opportunities.js';
const API=()=>new URL('../api/requests',location.href).toString();
const SESSION=()=>new URL('../../study/live/unlock/session',location.href).toString();
export const CHECKLIST=['강사은행·강사 풀 등록 기관 목록 갱신','학위·자격·출강 증빙 원본 확인 상태 갱신','핵심 과정 10분 시연 영상 1개 추가','최근 교육 만족도 결과로 교안 개선 1건','기관 제안 이력 정리(요청 처리 표의 단계 기준)','다음 달 출강 준비물·실습자료 점검'];
const td=(v,cls,label)=>{const x=document.createElement('td');if(v instanceof Node)x.append(v);else x.textContent=v??'';if(cls)x.className=cls;if(label)x.dataset.label=label;return x;};

function renderPriority($){
  const menu=$('priority-menu'),detail=$('priority-detail'),status=$('priority-status'),work=new Map();
  $('priority-note').textContent='검토일 '+PRIORITY_REVIEWED_AT+' · 실제 모집과 별도인 제안 준비. 서류 증빙과 신청 절차는 기관에 확인하며 자동 제출·발송하지 않습니다.';
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const buttons=PRIORITIES.map((p,i)=>{const b=el('button',(i+1)+'. '+p.org);b.type='button';b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>show(p,b));return b;});
  menu.replaceChildren(...buttons);
  function close(){detail.hidden=true;detail.replaceChildren();status.textContent='';buttons.forEach(b=>b.setAttribute('aria-pressed','false'));}
  function show(p,b){
    close();buttons.forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    detail.hidden=false;
    if(!work.has(p.id))work.set(p.id,{flags:p.checks.map(()=>false),draft:priorityDraft(p)});
    const entry=work.get(p.id);
    const info=el('div','','card'),title=el('h3',p.org),badge=el('span',p.status,'pill'),description=el('p',p.region+' · '+p.fit);
    const source=el('a','공식 기관 안내·공고 원문');source.href=p.source;source.rel='noopener';
    const studio=el('a','기존 과정 실습 교안·제안서 스튜디오 참고');studio.href='../programs/?'+new URLSearchParams(p.studio)+'#designer';
    info.append(title,badge,description,el('p',p.reference),source,el('p','문의: '+p.contact),el('p','자격: '+p.eligibility),el('p','추천 대응: '+p.next),studio);
    const check=el('div','','card mt'),heading=el('h3','지원 준비 체크리스트'),progress=el('p',entry.flags.filter(Boolean).length+' / '+p.checks.length+' 확인 · 새로고침 전까지 유지');check.append(heading,progress);
    const flags=p.checks.map((text,i)=>{const l=el('label','','priority-check'),c=el('input');c.type='checkbox';c.checked=entry.flags[i];l.append(c,document.createTextNode(text));check.append(l);return c;});
    flags.forEach((c,i)=>c.addEventListener('change',()=>{entry.flags[i]=c.checked;progress.textContent=entry.flags.filter(Boolean).length+' / '+flags.length+' 확인 · 새로고침 전까지 유지';}));
    const draft=el('div','','card mt');draft.append(el('h3','기관별 제안서·문의 이메일 초안'));
    const label=el('label','검토·수정 가능');const output=el('textarea');output.rows=12;output.value=entry.draft;output.addEventListener('input',()=>{entry.draft=output.value;});label.append(output);draft.append(label);
    const actions=el('div','','actions'),copy=el('button','초안 복사'),download=el('button','준비 묶음 저장','secondary'),hide=el('button','접기','secondary');
    for(const x of [copy,download,hide])x.type='button';
    copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(output.value);status.textContent='초안을 복사했습니다. 발송되지 않았습니다.';}catch{output.focus();output.select();status.textContent='초안을 선택했습니다. 직접 복사하세요.';}});
    download.addEventListener('click',()=>{const text=output.value+'\\n\\n지원 준비 확인표 (사용자 표시)\\n'+p.checks.map((x,i)=>(flags[i].checked?'[x] ':'[ ] ')+x).join('\\n');const url=URL.createObjectURL(new Blob(['\\ufeff'+text],{type:'text/plain;charset=utf-8'}));const a=el('a');a.href=url;a.download='ekodi-priority-'+p.id+'.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='준비 묶음 저장을 요청했습니다. 기관에 제출하지 않았습니다.';});
    hide.addEventListener('click',close);actions.append(copy,download,hide);draft.append(actions);detail.append(info,check,draft);
  }
  return ()=>{work.clear();close();};
}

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
let closePriority=()=>{};
function setDeskAccess($,allowed){
  for(const id of ['priority','pipeline','opportunities','growth'])$(id).hidden=!allowed;
  $('desk-public-request').hidden=allowed;
  if(!allowed){closePriority();$('rows').replaceChildren();$('counts').replaceChildren();}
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
  closePriority=renderPriority($);
  renderOpportunities($);
  $('checklist').replaceChildren(...CHECKLIST.map(c=>{const li=document.createElement('li');li.textContent=c;return li;}));
  $('recheck').addEventListener('click',()=>loadRequests($).catch(()=>{setDeskAccess($,false);$('auth-actions').hidden=false;$('auth-status').textContent='확인 중 오류가 발생했습니다.';}));
  fetch(SESSION(),{credentials:'same-origin',cache:'no-store'}).then(()=>loadRequests($)).then(()=>{const target=location.hash.slice(1);if(['priority','pipeline','opportunities','growth'].includes(target)&&!$(target).hidden)$(target).scrollIntoView({block:'start'});}).catch(()=>{setDeskAccess($,false);$('auth-status').textContent='세션을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.';$('auth-actions').hidden=false;});
}
if(typeof document!=='undefined')document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
