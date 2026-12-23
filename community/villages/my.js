const MENUS=Object.freeze({overview:'마을소개',news:'마을소식',schedule:'마을일정',people:'마을조직',stats:'마을통계',finance:'마을회계',proposals:'주민제안',care:'돌봄·나눔',dialogue:'소통광장',support:'지원사업',records:'마을기록',living:'생활안내'});
const VILLAGE='baengnyeondong';
const LIMIT=20;
function validateDraft(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Object.hasOwn(MENUS,raw.category))throw Error('마을 메뉴를 선택하세요.');
 const field=(key,max,required=false)=>{const v=raw[key];if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)||(required&&!v.trim()))throw Error('제목·내용·입력 길이를 확인하세요.');return v.trim()};
 const category=raw.category,title=field('title',120,true),body=field('body',10000,true),date=field('date',10),source=field('source',800),review=field('review',1000);
 if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date))throw Error('기준일을 확인하세요.');
 if(source){let u;try{u=new URL(source)}catch{throw Error('출처 주소를 확인하세요.')}if(u.protocol!=='https:'||u.username||u.password)throw Error('출처는 공개 HTTPS 주소만 허용합니다.')}
 return {category,title,body,date,source,review};
}
function validateFile(raw,village=VILLAGE){if(typeof raw!=='string'||raw.length>250000)throw Error('파일이 너무 큽니다.');let d;try{d=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw Error('JSON 초안 파일을 확인하세요.')}if(d?.village!==village||d.version!==1||!Array.isArray(d.items)||d.items.length>LIMIT)throw Error('이 마을의 초안 파일만 불러올 수 있습니다.');return d.items.map(validateDraft)}
function requestText(items,name='백련동마을'){return [name+' 홈페이지 콘텐츠 검토 요청문 (초안)','※ 미게시·미승인. 공식 접수·게시 아님. 개인정보와 사실관계·공개 동의 확인 필요.','',...items.flatMap((x,i)=>[i+1+'. '+MENUS[x.category]+' / '+x.title,'기준일: '+(x.date||'미정'),'출처: '+(x.source||'추가 확인 필요'),x.body,'확인 사항: '+(x.review||'사실·공개 범위 검토'),''])].join('\n')}
function init(){
 const $=id=>document.getElementById('my-'+id);if(!$('form'))return;
 const slug=/^\/(?:village|community\/villages)\/([a-z][a-z0-9-]*)/.exec(location.pathname)?.[1]||'dorim3',village=slug==='dorim3'?VILLAGE:slug,villageName=document.querySelector('.village-my')?.dataset.villageName||'백련동마을';
 let items=[],editing=-1,current=null,dirty=false;
 const say=t=>{$('feedback').textContent=t};
 for(const [key,label] of Object.entries(MENUS)){$('category').append(new Option(label,key))}
 const tabs=[...document.querySelectorAll('[data-my-tab]')],panels=[...document.querySelectorAll('[data-my-panel]')];
 const selectTab=(id,update=true)=>{if(!panels.some(x=>x.id===id))id='editor';tabs.forEach(t=>{if(t.dataset.myTab===id)t.setAttribute('aria-current','page');else t.removeAttribute('aria-current')});panels.forEach(p=>p.hidden=p.id!==id);if(update&&location.hash!=='#'+id)history.pushState(null,'',location.pathname+location.search+'#'+id)};
 tabs.forEach(x=>x.addEventListener('click',e=>{e.preventDefault();selectTab(x.dataset.myTab)}));addEventListener('hashchange',()=>selectTab(location.hash.slice(1),false));selectTab(location.hash.slice(1),false);
 const panelText=panel=>panel?[...panel.querySelectorAll('h3,h4,p,dt,dd,.village-metrics>div,.village-bar span,.actions a')].map(el=>el.matches('.village-metrics>div')?[...el.children].map(x=>x.textContent.trim()).join(' '):el.textContent.trim()).filter(Boolean).join('\n'):'';
 const showCurrent=()=>{const key=$('category').value;$('public-link').href='/village/'+slug+'#'+key;const panel=current?.getElementById(key);const text=panelText(panel);$('current').textContent=text||'현재 공개 내용을 불러올 수 없습니다. 공개 탭을 열어 확인하세요.';$('use-current').disabled=!text;};
 $('category').addEventListener('change',()=>{if(editing>=0||$('title').value.trim()||$('body').value.trim())dirty=true;showCurrent()});$('use-current').disabled=true;
 fetch('/village/'+slug,{credentials:'omit',cache:'no-store'}).then(r=>{if(!r.ok)throw Error('read');return r.text()}).then(t=>{current=new DOMParser().parseFromString(t,'text/html');showCurrent()}).catch(()=>showCurrent());
 const read=()=>validateDraft(Object.fromEntries(['category','title','body','date','source','review'].map(k=>[k,$(k).value])));
 const edit=x=>{for(const k of ['category','title','body','date','source','review'])$(k).value=x[k];showCurrent();$('preview').hidden=true;dirty=false;};
 const reset=()=>{editing=-1;edit({category:$('category').value,title:'',body:'',date:'',source:'',review:''});$('save').textContent='초안에 추가'};
 $('form').addEventListener('input',()=>{dirty=true});
 $('use-current').addEventListener('click',()=>{if(dirty&&!confirm('작성 중인 내용을 현재 공개 내용으로 바꿀까요?'))return;const p=current?.getElementById($('category').value);if(!p)return;$('title').value=MENUS[$('category').value]+' 수정안';$('body').value=panelText(p).slice(0,10000);const firstSource=p.querySelector('.village-source a[href^="https://"]');$('source').value=firstSource?.getAttribute('href')||'';$('review').value='현재 공개 본문을 기준으로 사실 및 공개 범위를 확인합니다.';dirty=true;say('수정 초안을 채웠습니다. 출처·기준일을 확인하세요.');});
 function preview(){try{const x=read();$('preview-title').textContent=x.title;$('preview-meta').textContent=MENUS[x.category]+' · '+(x.date||'기준일 미정')+' · 검토용';$('preview-body').textContent=x.body;$('preview-source').textContent=x.source?'출처: '+x.source:'출처 확인 필요';$('preview').hidden=false;say('현재 화면의 미리보기입니다. 공개되지 않았습니다.')}catch(e){say(e.message)}}
 function render(){ $('count').textContent=String(items.length); const list=$('list');list.replaceChildren();if(!items.length){const p=document.createElement('p');p.textContent='작성한 초안이 없습니다.';list.append(p)}items.forEach((x,i)=>{const card=document.createElement('div');card.className='coop-item';const h=document.createElement('h3');h.textContent=x.title;const meta=document.createElement('p');meta.className='muted';meta.textContent=MENUS[x.category]+' · '+(x.date||'기준일 미정')+' · 미게시';const p=document.createElement('p');p.className='my-pre';p.textContent=x.body;const box=document.createElement('div');box.className='actions';const send=document.documentElement.dataset.villageManage==='1'?[['사이트관리로 보내기',()=>document.dispatchEvent(new CustomEvent('village:draft',{detail:x}))]]:[];for(const [label,fn] of [...send,['수정',()=>{if(dirty&&!confirm('작성 중인 내용을 교체할까요?'))return;editing=i;edit(x);$('save').textContent='초안 변경 반영';selectTab('editor');$('title').focus()}],['삭제',()=>{if(confirm('초안을 삭제할까요?')){items.splice(i,1);if(editing===i)reset();else if(editing>i)editing--;render();say('초안을 지웠습니다.')}}]]){const b=document.createElement('button');b.type='button';b.className='action';b.textContent=label;b.addEventListener('click',fn);box.append(b)}card.append(h,meta,p,box);list.append(card)});for(const key of ['export','copy','text'])$(key).disabled=!items.length;}
 $('form').addEventListener('submit',e=>{e.preventDefault();try{const x=read();if(editing<0){if(items.length>=LIMIT)throw Error('최대 20개 초안까지 작성할 수 있습니다.');items.push(x)}else items[editing]=x;reset();render();selectTab('drafts');say('현재 화면에 초안을 반영했습니다. 파일로 저장할 수 있습니다. 서버로 전송하지 않았습니다.')}catch(e){say(e.message)}});
 $('preview-button').addEventListener('click',preview);$('clear').addEventListener('click',()=>{if(dirty&&!confirm('작성 중인 내용을 지울까요?'))return;reset();say('편집을 취소했습니다.')});
 function download(s,type,name){const url=URL.createObjectURL(new Blob([s],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 $('export').addEventListener('click',()=>{download(JSON.stringify({version:1,village,items},null,2),'application/json',slug+'-content-drafts.json');say('초안 파일을 내려받습니다. 기기에서 보관하세요.')});
 $('text').addEventListener('click',()=>{download('\uFEFF'+requestText(items,villageName),'text/plain;charset=utf-8',slug+'-review-request.txt');say('검토 요청문 파일을 내려받습니다. 아직 접수·게시되지 않았습니다.')});
 $('copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(requestText(items,villageName));say('검토 요청문을 복사했습니다. 아직 접수·게시되지 않았습니다.')}catch{say('복사하지 못했습니다. TXT 저장을 이용하세요.')}});
 $('import').addEventListener('change',async()=>{const f=$('import').files?.[0];if(!f)return;try{if(f.size>750000)throw Error('파일이 너무 큽니다.');const input=validateFile(await f.text(),village);if((items.length||dirty)&&!confirm('현재 작성 내용을 파일로 교체할까요?'))return;items=input;reset();render();say('초안 파일을 불러왔습니다. 서버로 전송하지 않았습니다.')}catch(e){say(e.message)}finally{$('import').value=''}});
 addEventListener('beforeunload',e=>{if(items.length||dirty){e.preventDefault();e.returnValue=true}});
 document.addEventListener?.('village:manage-ready',render);
 render();
}
if(typeof document!=='undefined')init();
export {MENUS,validateDraft,validateFile,requestText};
