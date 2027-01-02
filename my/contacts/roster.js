// CONTACTS-ROSTER-BIRTHDAY-001 · 주소록 「교인명부」·「회원명부」 탭
// 원본은 교회·선교회 명부 원장(구글시트)이다. 주소록(D1)·구글 주소록으로 복사하지 않고, 열 때마다 원장에서 읽는다.
// 이 화면에서는 생년월일만 고친다. 다른 항목은 각 사이트의 명부 관리에서 고친다.
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const API='/storage/api/control/storage/google/sheet-ledger/roster/';
export const ROSTERS=Object.freeze({
  church:{key:'ekodichurch',unit:'교인',manage:'/ekodichurch/roster'},
  mission:{key:'ekodimission',unit:'회원',manage:'/ekodimission/roster'},
});
const GONE=new Set(['별세','이명','탈퇴']);

export function kstDay(now=Date.now()){return new Date(now+9*3600e3).toISOString().slice(0,10)}
// 다음 생일까지 남은 날(양력). 2월 29일생은 평년에 28일로 센다(주소록 기념일과 같은 기준).
export function birthdayInfo(birth,today=kstDay()){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birth||''));if(!m)return null;
  const [ty]=today.split('-').map(Number),[,y,mo,d]=m.map(Number),t=Date.parse(today+'T00:00:00Z');
  const at=yr=>{const leap=(yr%4===0&&yr%100!==0)||yr%400===0;return Date.UTC(yr,mo-1,mo===2&&d===29&&!leap?28:d)};
  const year=at(ty)>=t?ty:ty+1;
  return {daysLeft:Math.round((at(year)-t)/86400000),turns:year-y,month:mo};
}
const phoneText=v=>{const s=String(v||'');return /^01\d{9}$/.test(s)?`${s.slice(0,3)}-${s.slice(3,7)}-${s.slice(7)}`:s};
export function arrange(rows,{query='',view='near',today=kstDay()}={}){
  const q=query.trim().toLowerCase(),digits=q.replace(/\D/g,'');
  const list=rows.map(r=>({...r,info:GONE.has(r.values.상태)?null:birthdayInfo(r.values.생년월일,today)}))
    .filter(r=>!q||r.values.이름.toLowerCase().includes(q)||(digits.length>3&&r.values.연락처.replace(/\D/g,'').includes(digits)))
    .filter(r=>view!=='empty'||!r.values.생년월일);
  const byName=(a,b)=>a.values.이름.localeCompare(b.values.이름,'ko');
  return list.sort(view==='near'?(a,b)=>(a.info?.daysLeft??999)-(b.info?.daysLeft??999)||byName(a,b):byName);
}

export function mountRoster({sb,id,panel}){
  const conf=ROSTERS[id];
  let rows=[],loaded=false,loading=false,editing=0,query='',view='near';
  panel.innerHTML=`<div class="ct-bar ct-rbar"><input type="search" data-r="search" placeholder="이름·전화 검색" aria-label="${conf.unit} 검색"><select data-r="view" aria-label="보기"><option value="near">생일 빠른 순</option><option value="name">이름순</option><option value="empty">미입력만</option></select></div>
    <div class="ct-row"><span data-r="sum" class="ct-muted"></span><span class="ct-spacer"></span><button type="button" class="ghost" data-r="reload">새로 고침</button><a class="ghost ct-btnlink" href="${conf.manage}" target="_blank" rel="noopener">명부 관리</a></div>
    <p data-r="state" class="ct-status" role="status" aria-live="polite"></p><ul data-r="list" class="ct-list ct-roster"></ul>`;
  const q=n=>panel.querySelector(`[data-r="${n}"]`);
  const say=(t,k='')=>{q('state').textContent=t;q('state').className='ct-status'+(k?' '+k:'')};
  async function call(path='',init={}){
    const {data:{session}}=await sb.auth.getSession();
    const res=await fetch(API+conf.key+'/birthdays'+path,{...init,cache:'no-store',headers:{'content-type':'application/json',authorization:`Bearer ${session?.access_token||''}`}});
    const data=await res.json().catch(()=>({}));
    if(!res.ok||!data.ok)throw Object.assign(new Error(data.error||'명부를 불러오지 못했습니다. 잠시 뒤 「새로 고침」을 눌러 주세요.'),{code:data.code});
    return data;
  }
  function render(){
    const filled=rows.filter(r=>r.values.생년월일).length,month=Number(kstDay().slice(5,7));
    const now=rows.filter(r=>!GONE.has(r.values.상태)&&birthdayInfo(r.values.생년월일)?.month===month).length;
    q('sum').textContent=loaded?`${conf.unit} ${rows.length}명 · 생년월일 입력 ${filled}명 · 이번 달 생일 ${now}명`:'';
    if(!loaded){q('list').innerHTML='';return}
    const list=arrange(rows,{query,view});
    q('list').innerHTML=list.map(r=>{const v=r.values,i=r.info,tel=v.연락처.replace(/[^0-9+]/g,'');
      const when=i?`<span class="ct-chip${i.daysLeft<=7?' ct-soon':''}">${i.daysLeft===0?'오늘 생일':`D-${i.daysLeft}`}</span>`:'';
      const side=editing===r.row
        ?`<form class="ct-row" data-birth="${r.row}"><input type="date" name="birth" min="1900-01-01" max="${kstDay()}" value="${esc(v.생년월일)}" aria-label="${esc(v.이름)} 생년월일"><button type="submit" class="primary">저장</button><button type="button" class="ghost" data-cancel>취소</button></form>`
        :`<span class="ct-row"><b class="ct-birth">${v.생년월일?esc(v.생년월일.replaceAll('-','.')):'<span class="ct-muted">미입력</span>'}</b>${when}<button type="button" class="ghost" data-edit="${r.row}" aria-label="${esc(v.이름)} 생년월일 ${v.생년월일?'수정':'입력'}">${v.생년월일?'수정':'입력'}</button></span>`;
      return `<li><div><strong>${esc(v.이름)}</strong><small>${esc([v.구분,v.상태].filter(Boolean).join(' · '))}${tel?` · <a class="tel" href="tel:${esc(tel)}">${esc(phoneText(v.연락처))}</a>`:''}</small></div>${side}</li>`}).join('')
      ||`<li class="ct-muted">${rows.length?'해당하는 분이 없습니다.':'명부에 등록된 분이 없습니다.'}</li>`;
  }
  async function load(){
    if(loading)return;loading=true;say('명부를 불러오는 중…');
    try{rows=(await call()).rows||[];loaded=true;editing=0;say('');render()}
    catch(e){say(e.message,'err')}
    finally{loading=false}
  }
  q('search').addEventListener('input',ev=>{query=ev.target.value;render()});
  q('view').addEventListener('change',ev=>{view=ev.target.value;render()});
  q('reload').addEventListener('click',load);
  q('list').addEventListener('click',ev=>{
    if(ev.target.closest('[data-cancel]')){editing=0;render();return}
    const b=ev.target.closest('[data-edit]');if(!b)return;
    editing=Number(b.dataset.edit);say('');render();q('list').querySelector('input[name=birth]')?.focus();
  });
  q('list').addEventListener('submit',async ev=>{
    ev.preventDefault();const f=ev.target,row=rows.find(r=>r.row===Number(f.dataset.birth));if(!row)return;
    const birth=f.elements.birth.value;
    if(f.elements.birth.validity?.badInput){say('생년월일을 끝까지 입력해 주세요.','err');return}
    if(!birth&&row.values.생년월일&&!confirm(`${row.values.이름} 님의 생년월일을 지울까요?`))return;
    f.querySelector('[type=submit]').disabled=true;say('명부 원장에 저장하는 중…');
    try{rows=(await call('/'+row.row,{method:'PUT',body:JSON.stringify({birth,expect:{이름:row.values.이름,생년월일:row.values.생년월일}})})).rows||[];editing=0;render();say(`${row.values.이름} 님의 생년월일을 명부 원장에 저장했습니다.`,'ok')}
    catch(e){if(e.code==='SHEET_LEDGER_CONFLICT'){await load();say(e.message,'err')}else{say(e.message,'err');const s=f.querySelector('[type=submit]');if(s)s.disabled=false}}
  });
  return {open(){if(!loaded)load()}};
}
