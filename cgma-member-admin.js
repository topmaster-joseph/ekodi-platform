// 정회원 · 신청 승인(한 화면): 위쪽에 승인 대기 신청, 아래쪽에 정회원 명단(맨 윗줄에서 바로 등록·수정).
// 명단 원본은 저장소 서비스 경로(/storage/…)의 구글 시트, 신청 승인은 Supabase access-api·membership-api(사용자 토큰).
const API='/storage/api/control/storage/google/cheonggye-members';
// 정회원 가입신청(공개 화면) — 회장 요청(2026-12-07): 명단관리에서 바로 열고 복사해 안내.
export const JOIN_URL='https://cgma.or.kr/member/?apply=1';
const SHEET_URL='https://docs.google.com/spreadsheets/d/1NNYUFgkle_vzSvR-HWM6EVhvfd5qdgJmF2ZYbK9gtlo/edit';
const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const ACCESS=`${SUPABASE_URL}/functions/v1/access-api`;
const MEMBERSHIP=`${SUPABASE_URL}/functions/v1/membership-api`;
const TENANT='cheonggye',SITE='cgma';
const won=value=>value===''||value==null?'':Number(value).toLocaleString('ko-KR');
const STYLE='/cgma/admin/assets/cgma-member-admin.css?v=member-20261229-three-tier';
const POLL_MS=60_000;
const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const text=value=>String(value??'').trim();
const noteField=(note,label)=>String(note||'').split('\n').find(line=>line.startsWith(`${label}:`))?.slice(label.length+1).trim()||'';
// 2026-12-19: 정회원 신청서는 '신청자 성명:' 칸에 대표자명을 적는다(예전 양식은 '대표자명'·'성명').
const applicantName=row=>text(row?.applicant_name)||['신청자 성명','대표자명','성명'].map(label=>noteField(row?.applicant_note,label)).find(v=>v&&v!=='미입력')||'';
const todayShort=()=>{const d=new Date(Date.now()+9*3600e3);return `${String(d.getUTCFullYear()).slice(2)}.${String(d.getUTCMonth()+1).padStart(2,'0')}.${String(d.getUTCDate()).padStart(2,'0')}`};
function installStyle(){if(document.querySelector('link[data-cgma-member-style]'))return;const link=document.createElement('link');link.rel='stylesheet';link.href=STYLE;link.dataset.cgmaMemberStyle='true';document.head.append(link)}
// 저장 진행 안내(2026-12-07): 화면 어디를 보고 있어도 보이도록 아래쪽 가운데에 떠 있는 안내.
export function saveToast(text,kind='busy'){if(typeof document==='undefined')return;let el=document.getElementById('ekodiSaveToast');if(!el){el=document.createElement('div');el.id='ekodiSaveToast';el.setAttribute('role','status');el.setAttribute('aria-live','polite');el.style.cssText='position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:2147483000;max-width:min(92vw,560px);padding:12px 20px;border-radius:999px;font:700 15px/1.35 system-ui,-apple-system,"Malgun Gothic",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.18);transition:opacity .2s;text-align:center';document.body.append(el)}clearTimeout(el._ekodiTimer);const color={busy:'#1f3a5f',ok:'#1d6b3d',error:'#a23b2b'}[kind]||'#1f3a5f';el.style.background=color;el.style.color='#fff';el.textContent=(kind==='busy'?'⏳ ':kind==='ok'?'✓ ':'⚠ ')+String(text||'');el.hidden=false;el.style.opacity='1';el.dataset.kind=kind;if(kind!=='busy')el._ekodiTimer=setTimeout(()=>{el.style.opacity='0';el._ekodiTimer=setTimeout(()=>{el.hidden=true},250)},kind==='error'?6000:2500)}
export function hideSaveToast(){if(typeof document==='undefined')return;const el=document.getElementById('ekodiSaveToast');if(!el||el.dataset.kind!=='busy')return;clearTimeout(el._ekodiTimer);el.style.opacity='0';el._ekodiTimer=setTimeout(()=>{el.hidden=true},250)}
// 2026-12-07: '동기화 중'(목록 새로고침)은 저장이 아니므로 하단 알림을 띄우지 않음 — 이전엔 띄운 뒤 끄지 않아 계속 남았음.
export function toastKindForStatus(message){const m=String(message||'');if(/^(저장|삭제|승인|반려) 중$/.test(m))return'busy';if(/실패$/.test(m))return'error';if(/(저장|삭제|승인|반려)됨$/.test(m))return'ok';return''}
// 가입연도 규칙(2026-12-07): 전년 12월 ~ 당해 11월 가입 = 당해 연도 회원. 예) 25.12.29 → 2026년, 26.11.30 → 2026년, 26.12.01 → 2027년.
// 납부일자 정렬 키(YY.MM.DD·YYYY-MM-DD 등) → YYYYMMDD 숫자. 2026-12-07: 명단 기본 정렬을 최신 납부일자가 위로.
export function paidDateKey(value){const m=String(value||'').match(/(\d{2,4})\D+(\d{1,2})\D+(\d{1,2})/);if(!m)return 0;const y=Number(m[1].length===2?'20'+m[1]:m[1]);return y*10000+Number(m[2])*100+Number(m[3])}
// 납부일자는 점 없이 적어도 알아본다(2026-12-29 회장 요청): 261218 · 20261218 · 26 12 18 · 26년 12월 18일 → 26.12.18. 날짜가 아니면 그대로 둔다.
export function normalizePaidDate(value){
  const raw=String(value??'').replace(/\s+/g,'').replace(/\.$/,'');
  const m=raw.match(/^(?:20)?(\d{2})(\d{2})(\d{2})$/)||raw.match(/^(?:20)?(\d{2})[년,](\d{1,2})[월,](\d{1,2})일?$/);
  if(!m||!(+m[2]>=1&&+m[2]<=12&&+m[3]>=1&&+m[3]<=31))return raw;
  return `${m[1]}.${m[2].padStart(2,'0')}.${m[3].padStart(2,'0')}`;
}
export function membershipYear(value){
  const m=normalizePaidDate(value).match(/^(\d{2}|\d{4})[.\-/](\d{1,2})(?:[.\-/]\d{1,2})?$/);if(!m)return '';
  let year=Number(m[1]);if(year<100)year+=2000;const month=Number(m[2]);if(!(month>=1&&month<=12))return '';
  return String(month===12?year+1:year);
}
// 표시·필터용 가입연도: 관리자가 직접 입력한 값(year)이 있으면 그것, 없으면 납부일자 규칙으로 계산.
export const effectiveYear=row=>String(row?.year||'')||membershipYear(row?.joinedAt);
export async function mountCgmaMemberAdmin({root,summaryRoot,getToken,state,workspaceRole=''}){
  if(!root||!summaryRoot||typeof getToken!=='function')throw new Error('CGMA_MEMBER_ADMIN_CONTEXT_REQUIRED');
  installStyle();
  let rows=[],archiveRows=[],yearChosen=false,query='',yearFilter='',sort={key:'joinedAt',dir:'desc'},editingNo=null,pollTimer=null,pending=[];
  const request=async(path='',options={})=>{const token=await getToken();if(!token)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});const headers=new Headers(options.headers||{});headers.set('authorization',`Bearer ${token}`);if(options.body)headers.set('content-type','application/json');const response=await fetch(API+path,{cache:'no-store',...options,headers});const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error(data.error||`회원명단 API 오류 (${response.status})`),{status:response.status,code:data.code||''});return data};
  const review=async(base,path,options={})=>{const token=await getToken();if(!token)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});const headers={apikey:PUBLISHABLE_KEY,Authorization:`Bearer ${token}`};if(options.body)headers['content-type']='application/json';const response=await fetch(base+path,{cache:'no-store',...options,headers});const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error(data.error||`http_${response.status}`),{status:response.status});return data};
  const byId=id=>root.querySelector(`#${id}`);
  const setMessage=(message,error=false)=>{const el=byId('cgmaMemberMessage');if(!el)return;el.textContent=message||'';el.dataset.error=error?'true':'false';el.hidden=!message};
  const setStatus=message=>{if(typeof state==='function')state(message);const m=String(message||''),kind=toastKindForStatus(m);if(kind==='busy')saveToast(m+'…','busy');else if(kind)saveToast(m,kind);else hideSaveToast()};
  const setLoading=on=>{const el=byId('cgmaMemberLoading');if(el)el.hidden=!on};
  const inYear=row=>!yearFilter||String(effectiveYear(row)||'')===yearFilter;
  const yearRows=()=>[...rows,...archiveRows].filter(inYear);
  const renderYearFilter=()=>{const sel=byId('cgmaMemberYearFilter');if(!sel)return;const years=[...new Set([...rows,...archiveRows].map(r=>effectiveYear(r)).filter(Boolean).map(String))].sort((a,b)=>Number(b)-Number(a));if(yearFilter&&!years.includes(yearFilter))yearFilter='';if(!yearChosen&&archiveRows.length&&years.length)yearFilter=years[0];sel.innerHTML=`<option value="">전체 연도</option>${years.map(y=>`<option value="${esc(y)}"${y===yearFilter?' selected':''}>${esc(y)}년 가입</option>`).join('')}`};
  const filtered=()=>{const needle=query.toLocaleLowerCase('ko-KR');const base=yearRows();const list=needle?base.filter(row=>[row.no,row.joinedAt,row.category,row.store,row.name,row.amount,row.note].some(value=>String(value||'').toLocaleLowerCase('ko-KR').includes(needle))):base.slice();const collator=new Intl.Collator('ko-KR',{numeric:true,sensitivity:'base'});return list.sort((a,b)=>{const result=sort.key==='memberYear'?Number(membershipYear(a.joinedAt)||0)-Number(membershipYear(b.joinedAt)||0)||collator.compare(String(a.joinedAt||''),String(b.joinedAt||'')):sort.key==='joinedAt'?paidDateKey(a.joinedAt)-paidDateKey(b.joinedAt)||Number(a.no||0)-Number(b.no||0):sort.key==='no'||sort.key==='amount'?Number(a[sort.key]||0)-Number(b[sort.key]||0):collator.compare(String(a[sort.key]||''),String(b[sort.key]||''));return sort.dir==='asc'?result:-result})};
  const renderSummary=()=>{summaryRoot.innerHTML='';const count=byId('cgmaMemberCount');const list=yearRows();const total=list.reduce((sum,row)=>sum+Number(row.amount||0),0);if(count)count.textContent=`${yearFilter?yearFilter+'년 가입 ':''}${list.length}명 · 회비 ${total.toLocaleString('ko-KR')}원`};
  const renderRows=()=>{const body=byId('cgmaMemberBody');if(!body)return;const view=filtered();body.innerHTML=view.length?view.map(row=>row.readonly?`<tr class="is-archive" title="${esc(row.sheet||'')} 탭 · 보기 전용(수정은 원본 시트에서)"><td>${esc(row.no)}</td><td>${esc(row.joinedAt)}</td><td class="year">${esc(effectiveYear(row)?effectiveYear(row)+'년'+(row.year&&row.year!==membershipYear(row.joinedAt)?'<sup title="직접 입력">*</sup>':''):'')}</td><td>${esc(row.category)}</td><td class="strong">${esc(row.store)}</td><td class="strong">${esc(row.name)}</td><td class="num">${esc(won(row.amount))}</td><td class="note">${esc(row.note)}</td><td class="manage"><span class="readonly">${esc(row.sheet||'')} 원본</span></td></tr>`:`<tr data-row="${esc(row.no)}" title="눌러서 바로 수정"${editingNo===Number(row.no)?' class="is-editing"':''}><td>${esc(row.no)}</td><td>${esc(row.joinedAt)}</td><td class="year">${esc(effectiveYear(row)?effectiveYear(row)+'년'+(row.year&&row.year!==membershipYear(row.joinedAt)?'<sup title="직접 입력">*</sup>':''):'')}</td><td>${esc(row.category)}</td><td class="strong">${esc(row.store)}</td><td class="strong">${esc(row.name)}</td><td class="num">${esc(won(row.amount))}</td><td class="note">${esc(row.note)}</td><td class="manage"><button type="button" data-edit="${esc(row.no)}">수정</button><button type="button" class="danger" data-delete="${esc(row.no)}">삭제</button></td></tr>`).join(''):'<tr><td colspan="9" class="empty">표시할 회원이 없습니다.</td></tr>';renderSummary();try{const yc=byId('cgmaMemberYear');if(yc){const y=membershipYear(field('joinedAt').value);yc.placeholder=y?y+' (자동)':'자동'}}catch{}};
  // 승인 대기: 신규 정회원(access-api)과 기존 점포 연결(membership-api)을 한 줄씩.
  const renderPending=()=>{const box=byId('cgmaMemberPending');if(!box)return;const head=byId('cgmaPendingCount');if(head)head.textContent=String(pending.length);
    box.innerHTML=pending.length?pending.map(item=>`<li data-pending="${esc(item.key)}"><span class="badge ${item.kind}">${item.kind==='access'?(item.storeRequest?'신규 점포':'신규 정회원'):'점포 연결'}</span><strong>${esc(item.store)}</strong>${item.rep?`<span class="rep">${esc(item.rep)}</span>`:''}<span class="who">${esc(item.person)}</span><span class="meta">${esc(item.meta)}</span><input class="memo" placeholder="메모(선택)" aria-label="${esc(item.store)} 처리 메모"><button type="button" class="ok" data-approve="${esc(item.key)}">승인</button><button type="button" class="no" data-reject="${esc(item.key)}">반려</button></li>`).join(''):'<li class="empty">승인 대기 중인 정회원 신청이 없습니다.</li>'};
  const loadPending=async()=>{const [a,m]=await Promise.allSettled([review(ACCESS,`/pending?site=${SITE}&tenant=${TENANT}`),review(MEMBERSHIP,`/pending?tenant=${TENANT}`)]);
    const access=a.status==='fulfilled'?(a.value.requests||[]):[],claims=m.status==='fulfilled'?(m.value.claims||[]):[];
    pending=[...access.map(row=>{const store=row.business_name||noteField(row.applicant_note,'운영 상가명')||'신규 점포';const type=noteField(row.applicant_note,'업종'),address=noteField(row.applicant_note,'상가 주소'),storeRequest=row.requested_role==='store_owner'||row.requested_role==='store_staff',storePhone=noteField(row.applicant_note,'매장 전화');return{key:`access:${row.id}`,kind:'access',storeRequest,id:row.id,row,store,rep:applicantName(row),person:row.email||'',meta:[type,address,storePhone&&`매장 ${storePhone}`,row.business_number&&`사업자 ${row.business_number}`].filter(v=>v&&v!=='미입력').join(' · '),category:type==='미입력'?'':type,name:applicantName(row)}}),
      ...claims.map(row=>({key:`claim:${row.id}`,kind:'claim',id:row.id,row,store:row.store?.name||'점포',rep:row.applicant?.display_name||'',person:row.applicant?.email||(row.applicant?.display_name?'':'신청자'),meta:row.store?.public_address||'',category:'',name:row.applicant?.display_name||''}))];
    renderPending();
    if(a.status==='rejected'&&m.status==='rejected')setMessage('승인 대기 목록을 불러오지 못했습니다. 관리자 권한을 확인해 주세요.',true)};
  const renderShell=()=>{root.innerHTML=`<div class="cgma-member">
    <div class="cgma-member-head"><h2>정회원명단 <small id="cgmaMemberCount"></small></h2><div class="actions"><a class="button" id="cgmaMemberJoin" href="${JOIN_URL}" target="_blank" rel="noopener noreferrer" title="${JOIN_URL}">정회원 가입신청 링크 ↗</a><button class="button" id="cgmaMemberJoinCopy" type="button" title="가입신청 링크 복사">링크 복사</button><a class="button" id="cgmaMemberSource" href="${SHEET_URL}" target="_blank" rel="noopener noreferrer">원본 보기 ↗</a><button class="button" id="cgmaMemberRefresh" type="button" title="새로고침">↻</button></div></div>
    <p id="cgmaMemberMessage" class="cgma-member-message" role="status" hidden></p>
    <section class="cgma-member-pending-wrap" aria-label="정회원 신청 승인"><h3>승인 대기 <b id="cgmaPendingCount">0</b></h3><ul class="cgma-member-pending" id="cgmaMemberPending"><li class="empty">신청 목록을 확인하고 있습니다…</li></ul></section>
    <div class="cgma-member-toolbar"><select id="cgmaMemberYearFilter" aria-label="가입연도별 보기"><option value="">전체 연도</option></select><button type="button" class="button cgma-member-new" id="cgmaMemberNew">+ 정회원 추가</button><input id="cgmaMemberSearch" type="search" placeholder="상호·성명·업종·비고 검색" aria-label="정회원 검색"></div>
    <div class="table-wrap"><div id="cgmaMemberLoading" class="cgma-member-loading" role="status"><span class="spinner" aria-hidden="true"></span>정회원 명단을 불러오는 중입니다…</div>
    <table class="cgma-member-table"><thead><tr><th><button type="button" data-sort="no">연번</button></th><th><button type="button" data-sort="joinedAt">납부일자</button></th><th><button type="button" data-sort="memberYear">가입연도</button></th><th><button type="button" data-sort="category">업종</button></th><th><button type="button" data-sort="store">상호</button></th><th><button type="button" data-sort="name">성명</button></th><th class="num"><button type="button" data-sort="amount">금액</button></th><th class="note"><button type="button" data-sort="note">비고</button></th><th>관리</th></tr>
    <tr class="cgma-member-add"><td class="tag" id="cgmaMemberMode">새로</td><td><input form="cgmaMemberForm" name="joinedAt" placeholder="261206" aria-label="납부일자(점 없이 261206처럼 적어도 됩니다)" required></td><td class="year"><input form="cgmaMemberForm" name="year" id="cgmaMemberYear" inputmode="numeric" maxlength="4" placeholder="자동" aria-label="가입연도(비우면 납부일자로 자동)" title="비워 두면 납부일자로 자동 계산(12월 납부 = 다음 연도)"></td><td><input form="cgmaMemberForm" name="category" placeholder="업종" aria-label="업종" required></td><td><input form="cgmaMemberForm" name="store" placeholder="상호" aria-label="상호" required></td><td><input form="cgmaMemberForm" name="name" placeholder="성명" aria-label="성명" required></td><td><input form="cgmaMemberForm" name="amount" inputmode="numeric" placeholder="금액" aria-label="금액"></td><td class="note"><input form="cgmaMemberForm" name="note" placeholder="비고" aria-label="비고"></td><td class="manage"><button form="cgmaMemberForm" type="submit" class="primary">등록</button><button type="button" id="cgmaMemberCancel" hidden>취소</button></td></tr></thead>
    <tbody id="cgmaMemberBody"></tbody></table><form id="cgmaMemberForm" hidden></form></div>
    <p class="cgma-member-hint">줄을 누르면 바로 수정됩니다. 입력칸에 적고 ‘등록’(또는 Enter)을 누르면 원본 시트에 바로 저장되고, 신규 정회원 신청을 ‘승인’하면 그 내용이 입력칸에 채워집니다.</p></div>`};
  const form=()=>byId('cgmaMemberForm');
  const field=name=>root.querySelector(`input[form="cgmaMemberForm"][name="${name}"]`);
  // 2026-12-19 회장 요청: 비고 칸은 평소 숨기고 ‘수정’을 누른 동안에만 보인다.
  const showNotes=on=>root.querySelector('.cgma-member')?.classList.toggle('notes-open',Boolean(on));
  // 휴대폰에서는 입력칸을 접어 두었다가 「+ 정회원 추가」·「수정」·승인 때만 펼친다(PC는 늘 보인다).
  const openForm=on=>root.querySelector('.cgma-member')?.classList.toggle('form-open',Boolean(on));
  const resetForm=()=>{editingNo=null;showNotes(false);openForm(false);for(const key of ['joinedAt','year','category','store','name','amount','note'])field(key).value='';root.querySelector('button[form="cgmaMemberForm"]').textContent='등록';byId('cgmaMemberMode').textContent='새로';byId('cgmaMemberCancel').hidden=true;renderRows()};
  const refresh=async(silent=false)=>{if(!silent){setStatus('동기화 중');setLoading(true)}try{const data=await request();rows=Array.isArray(data.members)?data.members:[];archiveRows=(Array.isArray(data.archive)?data.archive:[]).flatMap(t=>Array.isArray(t?.members)?t.members:[]).map(m=>({...m,readonly:true}));renderYearFilter();const source=byId('cgmaMemberSource');if(source&&/^https:\/\/docs\.google\.com\//.test(String(data.sourceUrl||'')))source.href=data.sourceUrl;renderRows();if(!silent)setMessage('');setStatus('운영')}catch(error){const provider=error.code==='GOOGLE_REAUTH_REQUIRED';setMessage(provider?'Google Sheet 시스템 연결을 복구해야 합니다(저장소 설정에서 다시 승인).':error.message,true);setStatus(provider?'시스템 연결 확인':'확인 필요')}finally{setLoading(false)}};
  const startEdit=no=>{const row=rows.find(item=>Number(item.no)===Number(no));if(!row)return;editingNo=Number(row.no);showNotes(true);openForm(true);for(const key of ['joinedAt','year','category','store','name','amount','note'])field(key).value=row[key]??'';root.querySelector('button[form="cgmaMemberForm"]').textContent='저장';byId('cgmaMemberMode').textContent=`${row.no}번`;byId('cgmaMemberCancel').hidden=false;renderRows();field('store').focus();root.querySelector('.cgma-member-add')?.scrollIntoView({block:'nearest'})};
  const submit=async event=>{event.preventDefault();const payload={joinedAt:normalizePaidDate(field('joinedAt').value),category:text(field('category').value),store:text(field('store').value),name:text(field('name').value),amount:text(field('amount').value).replace(/[^\d]/g,''),note:text(field('note').value),year:text(field('year').value).replace(/[^\d]/g,'').slice(0,4)};if(payload.year&&!/^20\d\d$/.test(payload.year))return setMessage('가입연도는 2026처럼 네 자리로 입력해 주세요(비우면 자동).',true);if(!payload.joinedAt||!payload.category||!payload.store||!payload.name)return setMessage('가입일, 업종, 상호, 성명을 모두 입력해 주세요.',true);const button=root.querySelector('button[form="cgmaMemberForm"]');button.disabled=true;setStatus('저장 중');try{if(editingNo!==null){await request(`/${encodeURIComponent(editingNo)}`,{method:'PUT',body:JSON.stringify(payload)});setMessage(`${editingNo}번 회원 정보를 수정했습니다.`)}else{await request('',{method:'POST',body:JSON.stringify(payload)});setMessage(`${payload.store} / ${payload.name} 정회원을 등록했습니다.`)}resetForm();await refresh(true);setStatus('저장됨')}catch(error){setMessage(error.code==='GOOGLE_REAUTH_REQUIRED'?'Google 시트 연결 복구가 필요합니다.':error.message,true);setStatus('저장 실패')}finally{button.disabled=false}};
  const remove=async no=>{const row=rows.find(item=>Number(item.no)===Number(no));if(!row)return;const button=root.querySelector(`[data-delete="${Number(no)}"]`);if(button&&button.dataset.armed!=='true'){root.querySelectorAll('[data-armed="true"]').forEach(item=>{item.dataset.armed='false';item.textContent='삭제'});button.dataset.armed='true';button.textContent='한 번 더';setMessage(`${row.store} / ${row.name} 회원을 원본에서 삭제하려면 「한 번 더」를 누르세요.`);setTimeout(()=>{if(button.isConnected&&button.dataset.armed==='true'){button.dataset.armed='false';button.textContent='삭제'}},4000);return}setStatus('삭제 중');try{await request(`/${encodeURIComponent(no)}`,{method:'DELETE'});if(editingNo===Number(no))resetForm();await refresh(true);setMessage(`${no}번 회원을 삭제했습니다.`);setStatus('삭제됨')}catch(error){setMessage(error.message,true);setStatus('삭제 실패')}};
  const decide=async(key,decision)=>{const item=pending.find(p=>p.key===key);if(!item)return;const li=root.querySelector(`[data-pending="${CSS.escape(key)}"]`);const memo=li?.querySelector('.memo')?.value.trim()||'';li?.querySelectorAll('button').forEach(b=>b.disabled=true);setStatus(decision==='approve'?'승인 중':'반려 중');
    try{if(item.kind==='access')await review(ACCESS,'/review',{method:'POST',body:JSON.stringify({request_id:item.id,decision,admin_note:memo})});else await review(MEMBERSHIP,'/review',{method:'POST',body:JSON.stringify({claim_id:item.id,decision,admin_note:memo})});
      if(decision==='approve'&&item.kind==='access'){resetForm();openForm(true);field('joinedAt').value=todayShort();field('category').value=item.category||'';field('store').value=item.store||'';field('name').value=item.name||'';field('amount').focus();setMessage(`${item.store} 신청을 승인했습니다. 입력칸의 내용(회비 금액)을 확인하고 ‘등록’을 누르면 정회원 명단에 올라갑니다.`)}
      else setMessage(`${item.store} 신청을 ${decision==='approve'?'승인':'반려'}했습니다.`);
      await loadPending();setStatus('운영')}
    catch(error){setMessage(['reviewer_required','tenant_admin_required'].includes(error.message)?'이 신청을 처리할 권한이 없습니다.':`신청 처리를 완료하지 못했습니다(${error.message}).`,true);li?.querySelectorAll('button').forEach(b=>b.disabled=false);setStatus('확인 필요')}};
  renderShell();
  form().addEventListener('submit',submit);
  root.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target.matches('input[form="cgmaMemberForm"]')){event.preventDefault();form().requestSubmit()}if(event.key==='Escape'&&editingNo!==null)resetForm()});
  byId('cgmaMemberCancel').addEventListener('click',resetForm);
  byId('cgmaMemberNew').addEventListener('click',()=>{resetForm();openForm(true);byId('cgmaMemberCancel').hidden=false;field('joinedAt').value=todayShort();field('store').focus()});
  byId('cgmaMemberRefresh').addEventListener('click',()=>{refresh(false);loadPending()});
  byId('cgmaMemberJoinCopy')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(JOIN_URL);saveToast('가입신청 링크를 복사했습니다','ok')}catch{saveToast('복사하지 못했습니다. 링크를 길게 눌러 복사해 주세요','error')}});
  byId('cgmaMemberSearch').addEventListener('input',event=>{query=event.target.value||'';renderRows()});
  byId('cgmaMemberYearFilter').addEventListener('change',event=>{yearChosen=true;yearFilter=String(event.target.value||'');renderRows()});
  const syncYear=()=>{const cell=byId('cgmaMemberYear');if(cell){const y=membershipYear(field('joinedAt').value);cell.placeholder=y?y+' (자동)':'자동'}};field('joinedAt').addEventListener('input',syncYear);
  root.addEventListener('click',event=>{const sortButton=event.target.closest('[data-sort]');if(sortButton){const key=sortButton.dataset.sort;if(sort.key===key)sort.dir=sort.dir==='asc'?'desc':'asc';else sort={key,dir:'asc'};return renderRows()}const edit=event.target.closest('[data-edit]');if(edit)return startEdit(Number(edit.dataset.edit));const del=event.target.closest('[data-delete]');const rowHit=!event.target.closest('button,a,input,select,textarea')&&event.target.closest('tr[data-row]');if(rowHit&&!del){return startEdit(Number(rowHit.dataset.row))}if(del)return remove(Number(del.dataset.delete));const ok=event.target.closest('[data-approve]');if(ok)return decide(ok.dataset.approve,'approve');const no=event.target.closest('[data-reject]');if(no)return decide(no.dataset.reject,'reject')});
  await Promise.all([refresh(false),loadPending()]);
  clearInterval(globalThis.__EKODICgmaMemberPoll);
  pollTimer=setInterval(()=>{if(document.visibilityState==='visible'){refresh(true);loadPending()}},POLL_MS);
  globalThis.__EKODICgmaMemberPoll=pollTimer;
  return {refresh,dispose(){clearInterval(pollTimer)}};
}

// ── 전체 상가상인명단(2026-12-11 회장 요청) ─────────────────────────────────────────────
// 기존 '_상인회전체명단'(2023~24 가입신청 설문 응답 + 가입대상 목록)을 정리해 정회원 명단 스프레드시트의 '상가명부' 탭으로 옮겼다.
// 이 화면은 그 탭을 읽고 고친다(저장소 API /cheonggye-members/stores, 상인회 관리자만). 보증금·월세·건의사항(비밀보장)은 옮기지 않았다.
// 정회원 명단(26년 장부)과 맞춰 보고, 명단에는 있는데 명부에 없는 정회원은 한 번에 추가할 수 있다.
const STORE_SHEET_URL=`${SHEET_URL}#gid=292952829`;
// 2026-12-29 회장 결정: 정회원=현재 회비를 낸 회원, 준회원=가입한 적이 있으나 지금은 아님, 비회원=가입한 적 없음·거절·폐업. 폐업·거절은 표시로 구분한다.
const STORE_STATUSES=['정회원','준회원','비회원','빈점포'];
const STORE_MARKS=[['closed','폐업',s=>s.state==='폐업'],['refused','거절',s=>s.history==='가입거절']];
const storeMatches=(s,f)=>{if(f==='all')return true;const mark=STORE_MARKS.find(([k])=>f==='mark:'+k);return mark?mark[2](s):s.status===f};
const STORE_COLS=[['status','구분'],['store','상호'],['rep','대표자'],['phone','연락처'],['address','주소'],['bizNo','사업자번호'],['category','업종'],['area','위치'],['memberNo','정회원'],['firstAt','최초접수'],['memo','메모'],['state','영업상태']];
// 2026-12-20 회장 요청: 목록은 가로 스크롤 없이 핵심 칸만 — 주소·사업자번호·위치·정회원번호·최초접수·메모는 수정(✎) 카드에서 자세히.
const STORE_LIST_COLS=['status','store','rep','phone','category'];
const storeStatusClass=s=>({'정회원':'member','준회원':'survey','비회원':'target','미가입(설문응답)':'survey','가입대상':'target','가입거절':'refused','빈점포':'empty','폐업':'closed'}[s]||'');
const storeKey=v=>String(v||'').replace(/\s+/g,'').toLowerCase();
const phoneLink=v=>String(v||'').replace(/[^0-9]/g,'').length>=9?`<a class="tel" href="tel:${esc(String(v).split('/')[0].replace(/[^0-9+]/g,''))}">${esc(v)}</a>`:esc(v);
export async function mountCgmaStoreRegistry({root,summaryRoot,getToken,state}){
  if(!root||!summaryRoot||typeof getToken!=='function')throw new Error('CGMA_STORE_REGISTRY_CONTEXT_REQUIRED');
  installStyle();
  let stores=[],members=[],filter='all',query='',editing=null;
  const request=async(path='',options={})=>{const token=await getToken();if(!token)throw Object.assign(new Error('로그인이 필요합니다.'),{status:401});const headers=new Headers(options.headers||{});headers.set('authorization',`Bearer ${token}`);if(options.body)headers.set('content-type','application/json');const response=await fetch(API+path,{cache:'no-store',...options,headers});const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error(data.error||`상가명부 API 오류 (${response.status})`),{status:response.status});return data};
  const byId=id=>root.querySelector(`#${id}`);
  const say=(m,error=false)=>{const el=byId('cgmaStoreMessage');if(!el)return;el.textContent=m||'';el.dataset.error=error?'true':'false';el.hidden=!m};
  const memberByNo=new Map();
  const missingMembers=()=>{const inRegistry=new Set(stores.filter(s=>s.memberNo).map(s=>String(s.memberNo)));const keys=new Set(stores.map(s=>storeKey(s.store)+'|'+storeKey(s.rep)));return members.filter(m=>!inRegistry.has(String(m.no))&&!keys.has(storeKey(m.store)+'|'+storeKey(m.name)))};
  const view=()=>{const q=query.toLocaleLowerCase('ko-KR');return stores.filter(s=>storeMatches(s,filter)&&(!q||STORE_COLS.some(([k])=>String(s[k]||'').toLocaleLowerCase('ko-KR').includes(q))))};
  // 2026-12-20 회장 요청: 명단 수정은 오른쪽 끝까지 한 화면에 — 표 한 줄 전체 폭의 카드(칸이 접혀 내려감), 저장·취소·삭제가 늘 보인다.
  const editRow=(s,isNew=false)=>`<tr class="edit" data-store-row="${isNew?'new':esc(s.row)}"><td colspan="${STORE_LIST_COLS.length+2}"><div class="store-edit"><div class="store-edit-head"><b>${isNew?'새 상가 추가':`${esc(s.no||'')}번 ${esc(s.store||'')} 수정`}</b><span>Enter 저장 · Esc 취소</span></div><div class="store-edit-grid"><label>구분<select name="status" aria-label="구분">${STORE_STATUSES.map(x=>`<option${x===s.status?' selected':''}>${esc(x)}</option>`).join('')}</select></label>${STORE_COLS.slice(1).map(([k,l])=>k==='state'?`<label>${esc(l)}<select name="state" aria-label="영업상태">${[...new Set(['','폐업',s.state||''])].map(x=>`<option value="${esc(x)}"${x===(s.state||'')?' selected':''}>${esc(x||'영업 중·미확인')}</option>`).join('')}</select></label>`:`<label${k==='memo'||k==='address'?' class="wide"':''}>${esc(l)}<input name="${k}" value="${esc(s[k]||'')}" placeholder="${esc(l)}" aria-label="${esc(l)}"${k==='phone'?' inputmode="tel"':''}${k==='memberNo'?' inputmode="numeric"':''}></label>`).join('')}</div><div class="store-edit-bar">${isNew?'':`<button type="button" class="danger" data-store-delete="${esc(s.row)}">삭제</button>`}<span class="grow"></span><button type="button" data-store-cancel>취소</button><button type="button" class="ok" data-store-save>저장</button></div></div></td></tr>`;
  const render=()=>{
    const counts=Object.fromEntries(STORE_STATUSES.map(x=>[x,stores.filter(s=>s.status===x).length]));
    const miss=missingMembers();
    summaryRoot.innerHTML='';
    root.innerHTML=`<div class="cgma-member cgma-store"><div class="cgma-member-head"><h2>전체 상가상인명단 <small>${stores.length}곳 · 정회원 ${counts['정회원']||0} · 준회원 ${counts['준회원']||0} · 비회원 ${counts['비회원']||0}</small></h2><div class="actions"><a class="button" href="${STORE_SHEET_URL}" target="_blank" rel="noopener">원본 시트</a><button type="button" class="primary" data-store-add>+ 상가 추가</button><button type="button" data-store-reload>새로고침</button></div></div>
<p class="cgma-member-message" id="cgmaStoreMessage" hidden></p>
${miss.length?`<div class="cgma-member-pending-wrap"><h3>정회원 명단에 있지만 명부에 없는 곳 <b>${miss.length}</b> <button type="button" data-store-sync>명부에 모두 추가</button></h3><p class="hint">${miss.map(m=>esc(`${m.no} ${m.store} · ${m.name}`)).join(', ')}</p></div>`:''}
<div class="cgma-store-tools"><div class="chips">${[['all','전체',stores.length],...STORE_STATUSES.map(x=>[x,x,counts[x]||0]),...STORE_MARKS.map(([k,l,test])=>['mark:'+k,l,stores.filter(test).length])].map(([k,l,n])=>`<button type="button" class="chip ${k==='all'?'':k.startsWith('mark:')?k.slice(5):storeStatusClass(k)}${filter===k?' active':''}" data-store-filter="${esc(k)}">${esc(l)} <b>${n}</b></button>`).join('')}</div><input type="search" id="cgmaStoreSearch" placeholder="상호·대표자·연락처·주소 검색" value="${esc(query)}" aria-label="상가명부 검색"></div>
<div class="table-wrap"><table class="cgma-store-table compact"><colgroup><col class="c-no"><col class="c-status"><col class="c-store"><col class="c-rep"><col class="c-phone"><col class="c-category"><col class="c-manage"></colgroup><thead><tr><th class="no">번호</th>${STORE_COLS.filter(([k])=>STORE_LIST_COLS.includes(k)).map(([k,l])=>`<th class="c-${k}">${esc(l)}</th>`).join('')}<th class="manage"></th></tr></thead><tbody>
${editing==='new'?editRow({status:'비회원'},true):''}${view().map(s=>editing===s.row?editRow(s):`<tr data-store-open="${esc(s.row)}" title="${esc([s.address,s.bizNo&&`사업자 ${s.bizNo}`,s.memo].filter(Boolean).join(' · ')||'눌러서 자세히 보기·수정')}"><td class="no">${esc(s.no||'')}</td><td class="c-status"><span class="st ${storeStatusClass(s.status)}">${esc(s.status)}</span>${STORE_MARKS.filter(([,,test])=>test(s)).map(([k,l])=>` <span class="st ${k}">${l}</span>`).join('')}${s.memberNo?` <small class="mno">${esc(s.memberNo)}${memberByNo.size&&!memberByNo.has(String(s.memberNo))?'<span class="warn" title="정회원 명단에 없는 번호">?</span>':''}</small>`:''}</td><td class="strong c-store">${esc(s.store)}${s.memo?' <span class="memo-dot" aria-label="메모 있음">•</span>':''}${s.rep?`<small class="rep-m">${esc(s.rep)}</small>`:''}</td><td class="c-rep">${esc(s.rep)}</td><td class="c-phone">${phoneLink(s.phone)}</td><td class="c-category">${esc(s.category)}</td><td class="manage"><button type="button" data-store-edit="${esc(s.row)}" aria-label="${esc(s.store)} 수정">✎</button><button type="button" class="danger" data-store-delete="${esc(s.row)}" aria-label="${esc(s.store)} 삭제" title="두 번 누르면 삭제">🗑</button></td></tr>`).join('')||`<tr><td colspan="${STORE_LIST_COLS.length+2}" class="empty">해당하는 상가가 없습니다.</td></tr>`}
</tbody></table></div><p class="hint">원본: 정회원 명단 스프레드시트의 「상가명부」 탭(2023~24 가입신청 설문 응답·가입대상 목록과 공공데이터 상가정보를 정리). 보증금·월세·건의사항은 개인정보 보호를 위해 옮기지 않았고 원래 설문 시트에만 있습니다.</p></div>`;
    root.querySelectorAll('[data-store-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.storeFilter;render()});
    const search=byId('cgmaStoreSearch');if(search)search.oninput=()=>{query=search.value;const pos=search.selectionStart;render();const again=byId('cgmaStoreSearch');again.focus();again.setSelectionRange(pos,pos)};
    root.querySelectorAll('[data-store-open]').forEach(tr=>tr.onclick=e=>{if(e.target.closest('a,button'))return;editing=Number(tr.dataset.storeOpen);render();root.querySelector('tr.edit input')?.focus()});
    root.querySelectorAll('[data-store-edit]').forEach(b=>b.onclick=()=>{editing=Number(b.dataset.storeEdit);render();root.querySelector('tr.edit input')?.focus()});
    root.querySelector('[data-store-add]')?.addEventListener('click',()=>{editing='new';filter='all';render();root.querySelector('tr.edit [name=store]')?.focus()});
    root.querySelector('[data-store-reload]')?.addEventListener('click',()=>load());
    root.querySelector('[data-store-cancel]')?.addEventListener('click',()=>{editing=null;render()});
    root.querySelector('[data-store-save]')?.addEventListener('click',()=>save(root.querySelector('tr.edit')));
    // 명단별 삭제: 두 번 눌러 확인(3초 안에), 원본 시트의 그 줄을 비운다(다른 줄 번호는 그대로).
    root.querySelectorAll('[data-store-delete]').forEach(b=>b.onclick=e=>{e.stopPropagation();if(b.dataset.armed!=='true'){root.querySelectorAll('[data-store-delete][data-armed="true"]').forEach(x=>{x.dataset.armed='false';x.textContent=x.closest('tr.edit')?'삭제':'🗑'});b.dataset.armed='true';b.textContent='삭제 확인';clearTimeout(b._t);b._t=setTimeout(()=>{b.dataset.armed='false';b.textContent=b.closest('tr.edit')?'삭제':'🗑'},3000);return}removeStore(Number(b.dataset.storeDelete))});
    root.querySelectorAll('tr.edit input,tr.edit select').forEach(i=>i.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();save(i.closest('tr'))}else if(e.key==='Escape'){editing=null;render()}});
    root.querySelector('[data-store-sync]')?.addEventListener('click',()=>syncMembers());
  };
  const save=async tr=>{if(!tr)return;const rec=Object.fromEntries([...tr.querySelectorAll('input,select')].map(el=>[el.name,el.value.trim()]));if(!rec.store){say('상호를 입력해 주세요.',true);return}
    const isNew=tr.dataset.storeRow==='new';tr.querySelectorAll('input,select,button').forEach(el=>el.disabled=true);saveToast('상가명부에 저장 중…','busy');
    try{await request(isNew?'/stores':`/stores/${tr.dataset.storeRow}`,{method:isNew?'POST':'PUT',body:JSON.stringify(rec)});editing=null;saveToast(`${rec.store} 저장했습니다.`,'ok');await load(false)}
    catch(e){saveToast(e.message,'error');say(e.message,true);render()}};
  const removeStore=async row=>{const s=stores.find(x=>x.row===row);if(!s)return;saveToast(`${s.store} 삭제 중…`,'busy');
    try{await request(`/stores/${row}`,{method:'DELETE'});if(editing===row)editing=null;saveToast(`${s.store}을(를) 명부에서 삭제했습니다.`,'ok');await load(false)}
    catch(e){saveToast(e.message,'error');say(e.message,true);render()}};
  const syncMembers=async()=>{const miss=missingMembers();if(!miss.length||!confirm(`정회원 ${miss.length}곳을 상가명부에 추가할까요?`))return;saveToast('정회원을 명부에 추가 중…','busy');
    try{for(const m of miss)await request('/stores',{method:'POST',body:JSON.stringify({status:'정회원',store:m.store,rep:m.name,phone:m.phone||'',category:m.category||'',memberNo:m.no,memo:'정회원 명단에서 추가'})});saveToast(`${miss.length}곳을 추가했습니다.`,'ok');await load(false)}
    catch(e){saveToast(e.message,'error');say(e.message,true)}};
  const load=async(spin=true)=>{if(spin){root.innerHTML='<p class="empty">상가명부를 불러오는 중…</p>'}
    try{const [s,m]=await Promise.allSettled([request('/stores'),request('')]);if(s.status==='rejected')throw s.reason;stores=s.value.stores||[];members=m.status==='fulfilled'?(m.value.members||[]):[];memberByNo.clear();members.forEach(x=>memberByNo.set(String(x.no),x));if(typeof state==='function')state('전체 상가상인명단');render()}
    catch(e){root.innerHTML=`<p class="empty">상가명부를 불러오지 못했습니다(${esc(e.message)}). 상인회 관리자 계정으로 로그인했는지 확인해 주세요. <a href="${STORE_SHEET_URL}" target="_blank" rel="noopener">원본 시트 열기</a></p>`;if(typeof state==='function')state('상가명부 오류')}};
  await load();
  return {reload:()=>load(false)};
}
