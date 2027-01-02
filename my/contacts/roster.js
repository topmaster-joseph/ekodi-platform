// CONTACTS-ROSTER-BIRTHDAY-001 · 주소록 「교인명부」·「회원명부」 탭
// 원본은 교회·선교회 명부 원장(구글시트)이다. 주소록(D1)·구글 주소록으로 복사하지 않고, 열 때마다 원장에서 읽는다.
// 목록은 이름·연락처·생년월일만 받고, 「수정」·「삭제」를 누를 때만 그 명부의 전체 항목을 불러온다(CONTACTS-ROSTER-EDIT-001).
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

export function mountRoster({sb,id,panel,onSaved=()=>{}}){
  const conf=ROSTERS[id];
  let rows=[],loaded=false,loading=false,editing=0,full=null,busy=false,query='',view='near';
  panel.innerHTML=`<div class="ct-bar ct-rbar"><input type="search" data-r="search" placeholder="이름·전화 검색" aria-label="${conf.unit} 검색"><select data-r="view" aria-label="보기"><option value="near">생일 빠른 순</option><option value="name">이름순</option><option value="empty">미입력만</option></select></div>
    <div class="ct-row"><span data-r="sum" class="ct-muted"></span><span class="ct-spacer"></span><button type="button" class="ghost" data-r="reload">새로 고침</button><a class="ghost ct-btnlink" href="${conf.manage}" target="_blank" rel="noopener">명부 관리</a></div>
    <p data-r="state" class="ct-status" role="status" aria-live="polite"></p><ul data-r="list" class="ct-list ct-roster"></ul>`;
  const q=n=>panel.querySelector(`[data-r="${n}"]`);
  const say=(t,k='')=>{q('state').textContent=t;q('state').className='ct-status'+(k?' '+k:'')};
  async function call(path='',init={}){
    const {data:{session}}=await sb.auth.getSession();
    const res=await fetch(API+conf.key+path,{...init,cache:'no-store',headers:{'content-type':'application/json',authorization:`Bearer ${session?.access_token||''}`}});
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
      const side=editing===r.row&&!full
        ?`<form class="ct-row" data-birth="${r.row}"><input type="date" name="birth" min="1900-01-01" max="${kstDay()}" value="${esc(v.생년월일)}" aria-label="${esc(v.이름)} 생년월일"><button type="submit" class="primary">저장</button><button type="button" class="ghost" data-cancel>취소</button></form>`
        :`<span class="ct-row"><b class="ct-birth">${v.생년월일?esc(v.생년월일.replaceAll('-','.')):`<button type="button" class="ghost ct-birthadd" data-edit="${r.row}" aria-label="${esc(v.이름)} 생년월일 입력">생일 입력</button>`}</b>${when}<button type="button" class="ghost" data-full="${r.row}" aria-label="${esc(v.이름)} 수정">수정</button><button type="button" class="ghost danger" data-del="${r.row}" aria-label="${esc(v.이름)} 삭제">삭제</button></span>`;
      return `<li><div><strong>${esc(v.이름)}</strong><small>${esc([v.구분,v.상태].filter(Boolean).join(' · '))}</small></div><span class="ct-phone">${tel?`<a class="tel" href="tel:${esc(tel)}">${esc(phoneText(v.연락처))}</a>`:'<span class="ct-muted">연락처 없음</span>'}</span>${side}${editing===r.row&&full?formHtml():''}</li>`}).join('')
      ||`<li class="ct-muted">${rows.length?'해당하는 분이 없습니다.':'명부에 등록된 분이 없습니다.'}</li>`;
  }
  // ---------- 전체 항목 수정·삭제 ----------
  function formHtml(){
    const L=full.ledger,v=full.values;
    const field=(c,i)=>{const need=L.required.includes(c),pick=L.choices[c],id=`rf-${conf.key}-${i}`,val=c==='연락처'?phoneText(v[c]):v[c]||'';
      const only=pick&&(L.strict.includes(c)||c==='구분'||c==='상태'),date=L.dates.includes(c)&&(!val||/^\d{4}-\d{2}-\d{2}$/.test(val));
      const input=only?`<select name="${esc(c)}">${[...new Set([...(need?[]:['']),...pick,...(val?[val]:[])])].map(o=>`<option value="${esc(o)}"${o===val?' selected':''}>${esc(o||'선택 안 함')}</option>`).join('')}</select>`
        :`<input name="${esc(c)}" type="${date?'date':c==='연락처'?'tel':'text'}" value="${esc(val)}"${need?' required':''}${c==='생년월일'?` min="1900-01-01" max="${kstDay()}"`:''}${pick?` list="${id}"`:''} autocomplete="off">${pick?`<datalist id="${id}">${pick.map(o=>`<option value="${esc(o)}">`).join('')}</datalist>`:''}`;
      return `<label>${esc(c)}${need?' *':''}${input}</label>`};
    return `<form class="ct-rform" data-save="${full.row}"><div class="ct-grid2">${L.columns.filter(c=>c!==L.idColumn).map(field).join('')}</div><div class="ct-row"><button type="submit" class="primary">저장</button><button type="button" class="ghost" data-cancel>취소</button></div></form>`;
  }
  // 누른 분이 원장의 그 행에 그대로 있는지 확인하고 전체 항목을 가져온다.
  async function fetchFull(row){
    const d=await call(''),hit=(d.rows||[]).find(x=>x.row===row.row&&x.values.이름===row.values.이름);
    if(!hit||d.ledger?.readOnly)throw Object.assign(new Error(hit?'명부를 고칠 권한이 없습니다.':'명부가 그사이 바뀌었습니다. 새로 불러왔으니 다시 눌러 주세요.'),{code:hit?'':'SHEET_LEDGER_CONFLICT'});
    return {row:hit.row,values:hit.values,ledger:d.ledger};
  }
  async function guarded(text,work){
    if(busy)return;busy=true;say(text);
    try{await work()}catch(e){if(e.code==='SHEET_LEDGER_CONFLICT')await load();say(e.message,'err')}finally{busy=false}
  }
  async function load(){
    if(loading)return;loading=true;say('명부를 불러오는 중…');
    try{rows=(await call('/birthdays')).rows||[];loaded=true;editing=0;full=null;say('');render()}
    catch(e){say(e.message,'err')}
    finally{loading=false}
  }
  q('search').addEventListener('input',ev=>{query=ev.target.value;render()});
  q('view').addEventListener('change',ev=>{view=ev.target.value;render()});
  q('reload').addEventListener('click',load);
  q('list').addEventListener('click',ev=>{
    if(ev.target.closest('[data-cancel]')){editing=0;full=null;say('');render();return}
    const hit=ev.target.closest('[data-full],[data-del]');
    if(hit){const row=rows.find(r=>r.row===Number(hit.dataset.full||hit.dataset.del));if(!row)return;
      if(hit.dataset.full)guarded('명부에서 전체 항목을 불러오는 중…',async()=>{full=await fetchFull(row);editing=row.row;say('');render();q('list').querySelector('.ct-rform input')?.focus()});
      else if(confirm(`${row.values.이름} 님을 ${conf.key==='ekodichurch'?'교인명부':'회원명부'}에서 삭제할까요?\n명부 원장(구글시트)에서도 지워집니다. 잘못 지웠을 때는 시트의 「버전 기록」에서 되돌릴 수 있습니다.\n\n이명·별세·탈퇴는 삭제하지 말고 「수정」에서 상태를 바꾸면 기록이 남습니다.`))guarded('명부 원장에서 삭제하는 중…',async()=>{const now=await fetchFull(row);await call('/rows/'+row.row,{method:'DELETE',body:JSON.stringify({expect:now.values})});await load();onSaved();say(`${row.values.이름} 님을 명부에서 삭제했습니다.`,'ok')});
      return}
    const b=ev.target.closest('[data-edit]');if(!b)return;
    editing=Number(b.dataset.edit);full=null;say('');render();q('list').querySelector('input[name=birth]')?.focus();
  });
  q('list').addEventListener('submit',async ev=>{
    ev.preventDefault();
    if(ev.target.dataset.save){const form=ev.target,values=Object.fromEntries(full.ledger.columns.map(c=>[c,form.elements[c]?form.elements[c].value.trim():full.values[c]||'']));
      if([...form.elements].some(el=>el.validity?.badInput)){say('날짜를 끝까지 입력해 주세요.','err');return}
      guarded('명부 원장에 저장하는 중…',async()=>{await call('/rows/'+full.row,{method:'PUT',body:JSON.stringify({values,expect:full.values})});await load();onSaved();say(`${values.이름} 님의 정보를 명부 원장에 저장했습니다.`,'ok')});return}
    const f=ev.target,row=rows.find(r=>r.row===Number(f.dataset.birth));if(!row)return;
    const birth=f.elements.birth.value;
    if(f.elements.birth.validity?.badInput){say('생년월일을 끝까지 입력해 주세요.','err');return}
    if(!birth&&row.values.생년월일&&!confirm(`${row.values.이름} 님의 생년월일을 지울까요?`))return;
    f.querySelector('[type=submit]').disabled=true;say('명부 원장에 저장하는 중…');
    try{rows=(await call('/birthdays/'+row.row,{method:'PUT',body:JSON.stringify({birth,expect:{이름:row.values.이름,생년월일:row.values.생년월일}})})).rows||[];editing=0;render();onSaved();say(`${row.values.이름} 님의 생년월일을 명부 원장에 저장했습니다.`,'ok')}
    catch(e){if(e.code==='SHEET_LEDGER_CONFLICT'){await load();say(e.message,'err')}else{say(e.message,'err');const s=f.querySelector('[type=submit]');if(s)s.disabled=false}}
  });
  return {open(){if(!loaded)load()}};
}
