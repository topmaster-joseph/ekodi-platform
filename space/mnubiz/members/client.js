const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const FIELDS=['company','position','occupation','region','birth_date','address','phone','email','degree','bio'];
const GRADE={regular:'정회원',associate:'준회원'};
const ROLE={president:'회장',secretary:'총무'};
const ERR={REGULAR_MEMBER_REQUIRED:'준회원은 본인 정보만 볼 수 있습니다.',OFFICER_REQUIRED:'회장·총무만 처리할 수 있습니다.',DUES_NOTE_REQUIRED:'회비 확인 내용을 적어 주세요.',MEMBER_NOT_LINKED:'회원 정보가 아직 연결되지 않았습니다.',PHONE_INVALID:'휴대폰 번호를 확인해 주세요 (010으로 시작하는 번호).',NAME_REQUIRED:'이름을 입력해 주세요.',ALREADY_LINKED:'이 이름·번호는 이미 다른 계정과 연결되어 있습니다. 총무에게 문의해 주세요.',EMAIL_IN_USE:'이 이메일은 이미 다른 회원으로 등록되어 있습니다. 총무에게 문의해 주세요.',VERIFIED_EMAIL_REQUIRED:'이메일 인증이 끝난 계정으로 로그인해 주세요.',ALREADY_REGISTERED:'이미 등록되어 있습니다.'};
const state={sb:null,me:null,officer:false};
const $=id=>document.getElementById(id);
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function status(v){$('mb-status').textContent=v}
function message(e){const m=String(e?.message||e||'');return ERR[m]||m||'처리하지 못했습니다.'}
async function rpc(name,args){const r=await state.sb.rpc(name,args||{});if(r.error)throw new Error(r.error.message);return r.data}
function loginUrl(){const u=new URL('https://ekodi.kr/auth/');u.searchParams.set('site','space');u.searchParams.set('return_to',location.origin+location.pathname);return u.href}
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
async function boot(){
 $('mb-login').href=loginUrl();
 try{
  const mod=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  state.sb=mod.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{detectSessionInUrl:false,persistSession:true}});
  await handoff();
  const u=await state.sb.auth.getUser();
  if(u.error||!u.data?.user){$('mb-auth').hidden=false;status('로그인이 필요합니다. 로그인 후 이 페이지로 돌아옵니다.');return}
  const me=await rpc('mnubiz_alumni_me');state.officer=!!me.officer;state.me=me.member;
  if(!state.me){
   $('mb-register').hidden=false;const rf=$('mb-reg-form');rf.elements.email.value=u.data.user.email||'';
   rf.onsubmit=async ev=>{ev.preventDefault();const b=rf.querySelector('button');b.disabled=true;
    try{const r=await rpc('mnubiz_alumni_self_register',{p_name:rf.elements.name.value,p_phone:rf.elements.phone.value});
     status(r.matched?'동문회 명단과 연결되었습니다. 내 정보를 확인해 주세요.':'준회원으로 등록되었습니다. 회비 확인 후 정회원으로 바뀝니다.');
     setTimeout(()=>location.reload(),1200)}catch(e){status('등록하지 못했습니다: '+message(e));b.disabled=false}};
   if(!state.officer){status('회원 등록을 위해 이름과 휴대폰 번호를 입력해 주세요.');return}
  }
  if(state.me){$('mb-profile').hidden=false;fillProfile(state.me)}
  $('mb-form').onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget;const p={name:f.elements.name.value};
   for(const k of FIELDS){if(k!=='email')p[k]=f.elements[k].value;if(k!=='phone')p['show_'+k]=f.elements['show_'+k].checked}
   try{const r=await rpc('mnubiz_alumni_update_me',{p});state.me=r.member;fillProfile(r.member);status('내 정보와 공개 설정을 저장했습니다.');if(!$('mb-directory').hidden)await loadDirectory()}catch(e){status('저장하지 못했습니다: '+message(e))}};
  $('mb-add').onsubmit=async ev=>{ev.preventDefault();const f=ev.currentTarget;
   try{await rpc('mnubiz_alumni_admin_upsert',{p:{name:f.elements.name.value,phone:f.elements.phone.value,email:f.elements.email.value}});f.reset();status('회원을 추가했습니다.');await loadDirectory()}catch(e){status('추가하지 못했습니다: '+message(e))}};
  await loadDirectory();
  status(state.me&&state.me.grade==='associate'&&!state.officer?'준회원은 본인 정보만 확인할 수 있습니다. 정보를 확인하고 공개 여부를 골라 저장해 주세요.':'회원 정보를 불러왔습니다.');
 }catch(e){console.error('mnubiz members',e);status('불러오지 못했습니다: '+message(e))}
}
boot();
