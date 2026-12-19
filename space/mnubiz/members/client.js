const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const FIELDS=['company','position','occupation','region','birth_date','address','phone','email','degree','bio'];
const GRADE={regular:'정회원',associate:'준회원'};
const ROLE={president:'회장',secretary:'총무'};
const ERR={REGULAR_MEMBER_REQUIRED:'준회원은 본인 정보만 볼 수 있습니다.',OFFICER_REQUIRED:'회장·총무만 처리할 수 있습니다.',DUES_NOTE_REQUIRED:'회비 확인 내용을 적어 주세요.',MEMBER_NOT_LINKED:'회원 정보가 아직 연결되지 않았습니다.',PHONE_INVALID:'휴대폰 번호를 확인해 주세요 (010으로 시작하는 번호).',NAME_REQUIRED:'이름을 입력해 주세요.',ALREADY_LINKED:'이 이름·번호는 이미 다른 계정과 연결되어 있습니다. 총무에게 문의해 주세요.',EMAIL_IN_USE:'이 이메일은 이미 다른 회원으로 등록되어 있습니다. 총무에게 문의해 주세요.',VERIFIED_EMAIL_REQUIRED:'이메일 인증이 끝난 계정으로 로그인해 주세요.',ALREADY_REGISTERED:'이미 등록되어 있습니다.',NOTICE_OUTDATED:'안내 내용이 바뀌었습니다. 새로고침 후 다시 동의해 주세요.',FIELD_NOT_ALLOWED:'제공할 수 없는 항목입니다.',PERSON_REQUIRED:'에코디 ID 연결을 확인하지 못했습니다. 다시 로그인해 주세요.'};
// 헌법 3A-3: 통합인증은 에코디 ID만. 공통 프로필 값은 본인이 동의한 항목만 동문회에 제공된다.
const SHARE_SITE='mnubiz';
const SHARE_LABEL={name:'이름',phone:'휴대폰',birth_date:'생년월일',address:'주소',region:'지역',occupation:'직업',company:'상호'};
const SHARE_REQUIRED=['name','phone'];
const state={sb:null,me:null,officer:false};
const $=id=>document.getElementById(id);
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function status(v){$('mb-status').textContent=v}
function message(e){const m=String(e?.message||e||'');return ERR[m]||m||'처리하지 못했습니다.'}
async function rpc(name,args){const r=await state.sb.rpc(name,args||{});if(r.error)throw new Error(r.error.message);return r.data}
// SITE-MYPAGE-MEMBERS-001: 마이페이지 탭 프레임(embed)에서는 로그인 후 마이페이지로 돌아간다(직전 페이지).
const EMBED=document.documentElement.dataset.ekodiMemberEmbed==='my';
function loginUrl(){const u=new URL('https://ekodi.kr/auth/');u.searchParams.set('site','space');u.searchParams.set('return_to',EMBED?location.origin+'/mnubiz/?view=my':location.origin+location.pathname);return u.href}
async function handoff(){
 const hash=new URLSearchParams(location.hash.slice(1));const token=hash.get('ekodi_token');if(!token)return;
 const r=await state.sb.auth.verifyOtp({token_hash:token,type:hash.get('ekodi_type')||'email'});if(r.error)throw new Error(r.error.message);
 history.replaceState({},document.title,location.pathname+location.search);
}
function fillProfile(m){
 const f=$('mb-form');f.elements.name.value=m.name||'';
 for(const k of FIELDS){f.elements[k].value=m[k]||'';f.elements['show_'+k].checked=k==='phone'||!!m['show_'+k]}
 $('mb-grade').textContent='회원 등급: '+(GRADE[m.grade]||m.grade)+(m.officer_role?' · '+ROLE[m.officer_role]:'')+(m.grade==='associate'?' (회비 납부 확인 후 정회원으로 변경됩니다)':'');
}
async function loadDirectory(){
 try{const d=await rpc('mnubiz_alumni_directory');
  $('mb-directory').hidden=false;
  $('mb-dir-rows').innerHTML=(d.members||[]).map(m=>'<tr><td data-label="이름" class="mb-card-title">'+esc(m.name)+(m.officer_role?' <small>'+ROLE[m.officer_role]+'</small>':'')+'</td>'+['company','position','occupation','region','birth_date','address','phone','email'].map(k=>'<td data-label="'+DIR_LABEL[k]+'">'+esc(d.scope==='officer'&&!m['show_'+k]&&k!=='phone'?'':m[k]||'')+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="9">등록된 회원이 없습니다.</td></tr>';
  if(d.scope==='officer')renderAdmin(d.members||[]);
 }catch(e){if(message(e)!==ERR.REGULAR_MEMBER_REQUIRED)throw e;$('mb-directory').hidden=true}
}
const DIR_LABEL={company:'상호',position:'직책',occupation:'직업',region:'지역',birth_date:'생년월일',address:'주소',phone:'휴대폰',email:'이메일'};
function renderAdmin(rows){
 $('mb-admin').hidden=false;
 const tb=$('mb-admin-rows');tb.innerHTML='';
 for(const m of rows){
  const tr=document.createElement('tr');
  tr.innerHTML='<td data-label="이름" class="mb-card-title">'+esc(m.name)+(m.officer_role?' <small>'+ROLE[m.officer_role]+'</small>':'')+' <span class="mb-link '+(m.linked?'on':'')+'">'+(m.linked?'계정 연결됨':'연결 대기')+'</span></td><td data-label="연락처">'+(m.phone?'<a href="tel:'+esc(m.phone.replace(/[^0-9+]/g,''))+'">'+esc(m.phone)+'</a>':'')+'</td>'+
   '<td data-label="로그인 이메일"><input data-k="email" type="email" inputmode="email" value="'+esc(m.email||'')+'" placeholder="회신받은 이메일"></td><td data-label="연결" class="mb-hide-card">'+(m.linked?'연결됨':'대기')+'</td>'+
   '<td data-label="등급"><select data-k="grade"><option value="associate"'+(m.grade==='associate'?' selected':'')+'>준회원</option><option value="regular"'+(m.grade==='regular'?' selected':'')+'>정회원</option></select></td>'+
   '<td data-label="회비 확인"><input data-k="note" maxlength="200" value="'+esc(m.dues_note||'')+'" placeholder="예: 2026.12 회비 확인"></td><td data-label="" class="mb-card-action"></td>';
  const save=document.createElement('button');save.type='button';save.className='mb-btn';save.textContent='저장';
  save.onclick=async()=>{save.disabled=true;try{
    const email=tr.querySelector('[data-k=email]').value.trim();const grade=tr.querySelector('[data-k=grade]').value;const note=tr.querySelector('[data-k=note]').value.trim();
    if(email!==(m.email||''))await rpc('mnubiz_alumni_admin_upsert',{p:{id:m.id,email}});
    if(grade!==m.grade||note!==(m.dues_note||''))await rpc('mnubiz_alumni_admin_set_grade',{p_id:m.id,p_grade:grade,p_note:note});
    status(m.name+' 님 정보를 저장했습니다.');await loadDirectory();
   }catch(e){status('저장하지 못했습니다: '+message(e))}finally{save.disabled=false}};
  tr.lastElementChild.append(save);tb.append(tr);
 }
}
function noticeHtml(n){return [['제공받는 자',n.recipient],['이용 목적',n.purpose],['제공 항목',(n.items||[]).map(k=>SHARE_LABEL[k]||k).join(', ')],['보유 기간',n.retention],['거부 권리',n.refusal]].map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')}
function itemRows(n,checked,lockRequired){const p=n.profile||{};return (n.items||[]).map(k=>{const req=lockRequired&&SHARE_REQUIRED.includes(k);const has=String(p[k]||'')!=='';
 return '<li><label><input type="checkbox" name="f" value="'+k+'"'+(req||checked.includes(k)?' checked':'')+(req?' disabled':'')+(!has&&!req?' disabled':'')+'> '+esc(SHARE_LABEL[k]||k)+(req?' (필수)':'')+'<small>'+esc(has?p[k]:'공통 프로필에 없음')+'</small></label></li>'}).join('')}
function picked(root){return [...root.querySelectorAll('input[name=f]:checked')].map(i=>i.value)}
async function loadNotice(){try{return await rpc('ekodi_profile_share_notice',{p_site:SHARE_SITE})}catch(e){console.warn('profile share unavailable',e);return null}}
async function consent(fields,ver){return rpc('ekodi_profile_consent',{p_site:SHARE_SITE,p_fields:fields,p_notice_version:ver})}
async function quickJoin(n){
 const p=n.profile||{};if(!p.name||!p.phone)return false;
 $('mb-quick').hidden=false;$('mb-notice').innerHTML=noticeHtml(n);$('mb-quick-items').innerHTML=itemRows(n,[],true);
 $('mb-quick-manual').onclick=()=>{$('mb-quick').hidden=true;$('mb-register').hidden=false;status('이름과 휴대폰 번호를 직접 입력해 주세요.')};
 $('mb-quick-form').onsubmit=async ev=>{ev.preventDefault();const b=ev.currentTarget.querySelector('button[type=submit]');b.disabled=true;
  try{const r=await rpc('mnubiz_alumni_self_register',{p_name:p.name,p_phone:p.phone});
   await consent([...new Set([...SHARE_REQUIRED,...picked($('mb-quick-items'))])],n.notice_version);
   status(r.matched?'동문회 명단과 연결되었습니다. 동의한 항목이 반영되었습니다.':'준회원으로 가입되었습니다. 동의한 항목이 반영되었습니다.');setTimeout(()=>location.reload(),1200)
  }catch(e){status('가입하지 못했습니다: '+message(e));b.disabled=false}};
 status('공통 프로필로 바로 가입할 수 있습니다. 제공할 항목을 확인해 주세요.');return true}
function renderShare(n){
 if(!n)return;$('mb-share').hidden=false;const on=n.consented||[];
 $('mb-share-state').textContent=on.length?'동문회에 제공 중: '+on.map(k=>SHARE_LABEL[k]||k).join(', ')+'. 공통 프로필을 고치면 이 항목만 자동 반영됩니다.':'현재 동문회와 공유하는 공통 프로필 항목이 없습니다. 동문회 정보는 이 사이트에서만 관리됩니다.';
 $('mb-share-items').innerHTML=itemRows(n,on,false);
 $('mb-share-save').onclick=async()=>{try{const r=await consent(picked($('mb-share-items')),n.notice_version);status('공유 항목을 저장했습니다.');renderShare({...n,consented:r.consented})}catch(e){status('저장하지 못했습니다: '+message(e))}};
 $('mb-share-off').onclick=async()=>{try{await consent([],null);status('공유를 모두 철회했습니다. 이후 공통 프로필 변경은 동문회에 반영되지 않습니다.');renderShare({...n,consented:[]})}catch(e){status('철회하지 못했습니다: '+message(e))}};
}
async function boot(){
 $('mb-login').href=loginUrl();if(EMBED)$('mb-login').target='_top';
 try{
  const mod=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  state.sb=mod.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{detectSessionInUrl:false,persistSession:true}});
  await handoff();
  const u=await state.sb.auth.getUser();
  if(u.error||!u.data?.user){$('mb-auth').hidden=false;status('로그인이 필요합니다. 로그인 후 이 페이지로 돌아옵니다.');return}
  const me=await rpc('mnubiz_alumni_me');state.officer=!!me.officer;state.me=me.member;
  const notice=await loadNotice();
  if(!state.me){
   const rf=$('mb-reg-form');rf.elements.email.value=u.data.user.email||'';
   if(notice)$('mb-reg-save-wrap').hidden=false;
   rf.onsubmit=async ev=>{ev.preventDefault();const b=rf.querySelector('button');b.disabled=true;
    try{const r=await rpc('mnubiz_alumni_self_register',{p_name:rf.elements.name.value,p_phone:rf.elements.phone.value});
     if(notice&&rf.elements.save_profile.checked){await rpc('ekodi_profile_save',{p:{name:rf.elements.name.value,phone:rf.elements.phone.value}});await consent(SHARE_REQUIRED,notice.notice_version)}
     status(r.matched?'동문회 명단과 연결되었습니다. 내 정보를 확인해 주세요.':'준회원으로 등록되었습니다. 회비 확인 후 정회원으로 바뀝니다.');
     setTimeout(()=>location.reload(),1200)}catch(e){status('등록하지 못했습니다: '+message(e));b.disabled=false}};
   const quick=notice?await quickJoin(notice):false;
   if(!quick)$('mb-register').hidden=false;
   if(!state.officer){if(!quick)status('회원 등록을 위해 이름과 휴대폰 번호를 입력해 주세요.');return}
  }
  if(state.me){$('mb-profile').hidden=false;fillProfile(state.me);renderShare(notice)}
  $('mb-form').onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget;const p={name:f.elements.name.value};
   for(const k of FIELDS){if(k!=='email')p[k]=f.elements[k].value;if(k!=='phone')p['show_'+k]=f.elements['show_'+k].checked}
   try{const r=await rpc('mnubiz_alumni_update_me',{p});state.me=r.member;fillProfile(r.member);status('내 정보와 공개 설정을 저장했습니다.');if(!$('mb-directory').hidden)await loadDirectory()}catch(e){status('저장하지 못했습니다: '+message(e))}};
  $('mb-add').onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget;
   try{await rpc('mnubiz_alumni_admin_upsert',{p:{name:f.elements.name.value,phone:f.elements.phone.value,email:f.elements.email.value}});f.reset();status('회원을 추가했습니다.');await loadDirectory()}catch(e){status('추가하지 못했습니다: '+message(e))}};
  await loadDirectory();
  status(state.me&&state.me.grade==='associate'&&!state.officer?'준회원은 본인 정보만 확인할 수 있습니다. 정보를 확인하고 공개 여부를 골라 저장해 주세요.':'회원 정보를 불러왔습니다.');
 }catch(e){console.error('mnubiz members',e);status('불러오지 못했습니다: '+message(e))}
}
// 불러오기가 끝나면(성공·실패 모두) 마이페이지에 알린다 — 마이페이지는 이때 보이는 영역(권한)으로 탭을 만든다.
boot().finally(()=>{document.documentElement.dataset.ekodiMemberReady='1';try{window.dispatchEvent(new CustomEvent('ekodi:member-space-ready'))}catch{}});
