const VILLAGES=Object.freeze([{id:'baengnyeondong',name:'백련동마을',region:'전남광주통합특별시 무안군 청계면 도림3리',search:'전라남도 전남 광주 무안 청계 도림 백련동',status:'pilot',slug:'dorim3'}]);
const TYPES=Object.freeze({proposal:{title:'주민제안서',fields:['현재의 어려움','개선할 내용','협력 주체 및 필요한 자원','기대 효과','후속 검토 사항']},meeting:{title:'마을총회 회의록',fields:['장소 및 참석 인원(개인명 제외)','안건','논의 요지','결의 사항(확정 여부 구분)','후속조치·담당 역할·기한']},notice:{title:'마을소식지',fields:['주요 소식','예정 일정 및 장소','생활 안내','확인 및 문의 창구']},plan:{title:'협력사업 계획안',fields:['사업 목적 및 필요성','구체적인 활동','협력 기관 및 역할','기간·예산 계획','성과 확인 및 후속조치']}});
const $=id=>document.getElementById(id);
function filterVillages(q){const terms=String(q||'').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);return VILLAGES.filter(v=>terms.every(t=>(v.name+' '+v.region+' '+v.search).toLocaleLowerCase().includes(t)))}
function draftText(kind,{village,title,date,fields}){const type=TYPES[kind];if(!type)throw new Error('invalid_draft');return ['[초안 · 미의결] '+type.title,'마을: '+village.trim(),'제목: '+title.trim(),'일자: '+(date||'미정'),'','※ 개인 작성용 초안입니다. 공식 제출·공개·의결 기록이 아닙니다.','',...type.fields.flatMap((name,i)=>[name,fields[i]||'(미작성)',''])].join('\n')}
function initialize(){
 const select=$('v-select'),search=$('v-search'),status=$('v-status'),village=$('village');
 const fixed=document.querySelector('[data-fixed-village]')?.dataset.fixedVillage;
 const initial=fixed||new URL(location.href).searchParams.get('village');
 function showVillage(id,updateUrl=false){const item=VILLAGES.find(v=>v.id===id);village.hidden=!item;select.disabled=!item;$('v-open').hidden=!item;if(!item){status.textContent='일치하는 등록 준비 마을이 없습니다. 전국 공통 문서 작성 도구는 이용할 수 있습니다.';return} $('v-name').textContent=item.name;$('v-region').textContent=item.region;status.textContent='시범 마을 1곳 · 공식 운영 승인 전';if(item){$('v-open').href='/village/'+item.slug;}if(updateUrl&&!fixed){const u=new URL(location.href);u.searchParams.set('village',id);history.replaceState(null,'',u.pathname+u.search+u.hash)}}
 function options(items){select.replaceChildren();for(const item of items){const opt=document.createElement('option');opt.value=item.id;opt.textContent=item.region+' · '+item.name+' (시범)';select.append(opt)}}
 if(!fixed)search.addEventListener('input',()=>{const matches=filterVillages(search.value);options(matches);showVillage(matches[0]?.id||'',matches.length>0)});
 if(!fixed)select.addEventListener('change',()=>showVillage(select.value,true));
 if(initial&&!VILLAGES.some(v=>v.id===initial)){options([]);showVillage('',false);status.textContent='등록되지 않은 마을입니다. 검색어를 입력하거나 지워 등록 준비 마을을 찾아보세요.'}else showVillage(initial||VILLAGES[0].id,false);
 const tabs=[...document.querySelectorAll('#v-tabs [data-tab]')],panels=[...document.querySelectorAll('[data-panel]')];
 function tab(id){if(!tabs.some(a=>a.dataset.tab===id))return false;tabs.forEach(a=>{if(a.dataset.tab===id)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});panels.forEach(p=>p.hidden=p.id!==id);return true}
 tabs.forEach(a=>a.addEventListener('click',()=>tab(a.dataset.tab)));window.addEventListener('hashchange',()=>tab(location.hash.slice(1)));if(!tab(location.hash.slice(1)))tab('overview');
 const kind=$('draft-kind'),container=$('draft-fields'),feedback=$('draft-feedback');let previous=kind.value;
 const drafts=new Map();
 function getFields(){return [...container.querySelectorAll('textarea')].map(x=>x.value)}
 function fields(){container.replaceChildren();TYPES[kind.value].fields.forEach((name,i)=>{const label=document.createElement('label');label.textContent=name;const box=document.createElement('textarea');box.maxLength=3000;box.value=drafts.get(kind.value)?.[i]||'';label.append(box);container.append(label)})}
 kind.addEventListener('change',()=>{drafts.set(previous,getFields());previous=kind.value;fields();feedback.textContent=''});fields();
 function content(){const name=$('draft-village').value.trim(),title=$('draft-title').value.trim();if(!name||!title){feedback.textContent='마을명과 제목을 입력해 주세요.';return null}return draftText(kind.value,{village:name,title,date:$('draft-date').value,fields:getFields()})}
 $('draft-download').addEventListener('click',()=>{const value=content();if(!value)return;const u=URL.createObjectURL(new Blob(['\uFEFF',value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=u;a.download='ekodi-village-'+kind.value+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);feedback.textContent='초안 내려받기를 시작했습니다. 서버로 전송하지 않았습니다.'});
 $('draft-copy').addEventListener('click',async()=>{const value=content();if(!value)return;try{await navigator.clipboard.writeText(value);feedback.textContent='초안을 복사했습니다.'}catch{feedback.textContent='복사 권한을 사용할 수 없습니다. 초안 내려받기를 이용하세요.'}});
 $('draft-clear').addEventListener('click',()=>{if(!window.confirm('작성 중인 모든 문서 내용(제목·일자·본문)을 지울까요?'))return;drafts.clear();$('draft-title').value='';$('draft-date').value='';fields();feedback.textContent='작성 내용을 지웠습니다.'});
}
if(typeof document!=='undefined')initialize();
export {VILLAGES,TYPES,filterVillages,draftText};
