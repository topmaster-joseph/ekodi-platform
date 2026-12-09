import {programs,audiences,durations,levels,CATEGORIES,buildPlan,hhmm} from '../catalog-data.js';
import {DOC_KINDS,makeContext,makeDoc} from '../package-docs.js';

export function searchPrograms(q='',cat=''){
  const terms=String(q).trim().toLowerCase().split(/\s+/).filter(Boolean);
  return programs.filter(p=>(!cat||p.cat===cat)&&terms.every(t=>[p.title,p.summary,p.category,...p.goals,...p.modules.map(m=>m.name)].join(' ').toLowerCase().includes(t)));
}
// Word가 여는 HTML 문서(.doc). 외부 리소스 없이 텍스트만 담는다.
export function wordHtml(title,text){
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  return `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:'맑은 고딕',sans-serif;font-size:11pt;line-height:1.6}p{margin:0 0 4pt}</style></head><body>${String(text).split('\n').map(l=>`<p>${esc(l)||'&nbsp;'}</p>`).join('')}</body></html>`;
}
export const slidesFrom=text=>String(text).split(/\n\s*\n/).map(s=>s.trim()).filter(s=>s.startsWith('[슬라이드'));

function init(){
  const $=id=>document.getElementById(id);
  const cat=$('cat');for(const [k,v] of Object.entries(CATEGORIES))cat.add(new Option(v,k));
  const fill=(sel,list,label=x=>x.label)=>list.forEach(x=>sel.add(new Option(label(x),x.id)));
  fill($('program'),programs,p=>`${p.no}. ${p.title}`);fill($('audience'),audiences);fill($('duration'),durations);fill($('level'),levels);
  $('duration').value='h2';$('level').value='intro';
  const params=new URLSearchParams(location.search);
  for(const k of ['program','audience','duration','level'])if(params.get(k)&&[...$(k).options].some(o=>o.value===params.get(k)))$(k).value=params.get(k);

  function renderGrid(){
    const list=searchPrograms($('q').value,cat.value);
    $('count').textContent=`${list.length}개 과정`;
    $('grid').replaceChildren(...list.map(p=>{
      const a=document.createElement('article');a.className='card';
      const pill=document.createElement('span');pill.className='pill';pill.textContent=p.category;
      const h=document.createElement('h3');h.textContent=`${p.no}. ${p.title}`;
      const s=document.createElement('p');s.textContent=p.summary;
      const o=document.createElement('p');o.textContent='결과물: '+p.practice.output;
      const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='이 과정 설계하기';
      b.addEventListener('click',()=>{$('program').value=p.id;render();$('designer').scrollIntoView({behavior:'smooth'});});
      a.append(pill,h,s,o,b);return a;}));
  }
  let ctx=null,currentDoc='proposal';
  function render(){
    const plan=buildPlan($('program').value,$('duration').value,$('level').value);const p=plan.program;
    const aud=audiences.find(a=>a.id===$('audience').value);
    $('summary').textContent=[`${p.title} · ${aud.label} · ${plan.level.label} · ${plan.duration.label}`,`총 ${hhmm(plan.totals.total)} = 강의 ${plan.totals.lecture}분 + 실습 ${plan.totals.practice}분 + 휴식 ${plan.totals.breaks}분${plan.totals.lunch?` (점심 ${plan.totals.lunch}분 별도)`:''}`,
      '학습목표: '+p.goals.join(' / '),'대상 맞춤: '+aud.work+' — '+aud.example+' · '+aud.care,'운영 방식: '+plan.level.mode].join('\n');
    const t=document.createElement('table');t.innerHTML='<caption class="note">회차별 진행표 (분 단위, 합계 검증됨)</caption><thead><tr><th scope="col">회차</th><th scope="col">시작</th><th scope="col">분</th><th scope="col">구분</th><th scope="col">내용</th></tr></thead>';
    const tb=document.createElement('tbody');
    for(const s of plan.sessions)for(const b of s.blocks){const tr=document.createElement('tr');
      for(const [v,cls] of [[s.session+'회 · '+s.phase],[`${Math.floor(b.start/60)}:${String(b.start%60).padStart(2,'0')}`],[String(b.minutes)],[b.kind,'kind-'+b.kind],[b.label]]){const td=document.createElement('td');td.textContent=v;if(cls)td.className=cls;tr.append(td);}tb.append(tr);}
    t.append(tb);$('plan').replaceChildren(t);
    refreshDoc();
    const q=new URLSearchParams({program:p.id,audience:aud.id,duration:plan.duration.id,level:plan.level.id});history.replaceState(null,'','?'+q+location.hash);
  }
  function refreshDoc(){
    ctx=makeContext({programId:$('program').value,audienceId:$('audience').value,durationId:$('duration').value,levelId:$('level').value,
      org:$('org').value,dept:$('dept').value,headcount:$('headcount').value,place:$('place').value,method:$('method').value,purpose:$('purpose').value,budget:$('budget').value,dates:$('dates').value});
    const d=makeDoc(currentDoc,ctx);$('output').value=d.text;$('printContent').textContent=d.text;
    for(const b of $('docs').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.doc===currentDoc));
    $('present').hidden=currentDoc!=='slides';
  }
  $('docs').replaceChildren(...DOC_KINDS.map((k,i)=>{const b=document.createElement('button');b.type='button';b.dataset.doc=k.id;b.textContent=`${i+1}. ${k.label}`;b.addEventListener('click',()=>{currentDoc=k.id;refreshDoc();$('status').textContent=k.label+' 초안을 만들었습니다. 제출 전 내용을 검토하세요.';});return b;}));
  ['q','cat'].forEach(id=>$(id).addEventListener('input',renderGrid));
  ['program','audience','duration','level'].forEach(id=>$(id).addEventListener('change',render));
  ['org','dept','headcount','place','method','purpose','budget','dates'].forEach(id=>$(id).addEventListener('input',refreshDoc));
  $('output').addEventListener('input',()=>{$('printContent').textContent=$('output').value;});
  const fname=ext=>`ekodi-edu-${$('program').value}-${currentDoc}.${ext}`;
  const save=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);$('status').textContent=name+' 파일을 저장했습니다.';};
  $('dl-doc').addEventListener('click',()=>save(new Blob(['﻿'+wordHtml(DOC_KINDS.find(d=>d.id===currentDoc).label,$('output').value)],{type:'application/msword'}),fname('doc')));
  $('dl-txt').addEventListener('click',()=>save(new Blob([$('output').value],{type:'text/plain;charset=utf-8'}),fname('txt')));
  $('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('output').value);$('status').textContent='복사했습니다.';}catch{$('output').select();$('status').textContent='복사 권한이 없어 텍스트를 선택했습니다. Ctrl+C로 복사하세요.';}});
  $('print').addEventListener('click',()=>{$('printContent').textContent=$('output').value;window.print();});
  let slides=[],idx=0;const show=()=>{$('slide').textContent=slides[idx]||'';$('slideNo').textContent=`${idx+1} / ${slides.length}`;};
  $('present').addEventListener('click',()=>{slides=slidesFrom($('output').value);idx=0;$('deck').hidden=false;show();$('slide').focus();});
  $('prev').addEventListener('click',()=>{idx=Math.max(0,idx-1);show();});$('next').addEventListener('click',()=>{idx=Math.min(slides.length-1,idx+1);show();});
  $('close').addEventListener('click',()=>{$('deck').hidden=true;});
  $('slide').addEventListener('keydown',e=>{if(e.key==='ArrowRight')$('next').click();if(e.key==='ArrowLeft')$('prev').click();if(e.key==='Escape')$('close').click();});
  renderGrid();render();
}
if(typeof document!=='undefined')document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
