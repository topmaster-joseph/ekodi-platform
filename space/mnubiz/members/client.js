const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const EVENTS={'jeju-2026':'2026 제주 성과발표회·학술회의'};
const $=id=>document.getElementById(id);
function esc(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function status(v){$('members-message').textContent=v}
function loginUrl(){const url=new URL('https://ekodi.kr/auth/');url.searchParams.set('site','space');url.searchParams.set('return_to',location.origin+location.pathname+location.search);return url.href}
async function handoff(sb){
 const hash=new URLSearchParams(location.hash.slice(1));const token=hash.get('ekodi_token');
 if(!token)return;
 const result=await sb.auth.verifyOtp({token_hash:token,type:hash.get('ekodi_type')||'email'});
 if(result.error)throw new Error(result.error.message);
 history.replaceState({},document.title,location.pathname+location.search);
}
function rosterError(message){
 if(/too_many_attempts/.test(message))return '인증 시도가 너무 많습니다. 15분 뒤 다시 시도하세요.';
 if(/not_configured/.test(message))return '회원 인증코드가 아직 설정되지 않았습니다. 총무에게 문의하세요.';
 if(/login_required/.test(message))return '로그인이 필요합니다.';
 return '명부를 불러오지 못했습니다: '+message;
}
async function boot(){
 $('members-login').href=loginUrl();
 try{
  const mod=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const sb=mod.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{detectSessionInUrl:false,persistSession:true}});
  await handoff(sb);
  const me=await sb.auth.getUser();
  if(me.error||!me.data?.user){$('members-auth').hidden=false;status('회원공간은 로그인한 회원만 이용할 수 있습니다. 로그인 후 이 화면으로 돌아옵니다.');return}
  $('members-area').hidden=false;
  status('인증 계정: '+(me.data.user.email||'EKODI 통합계정'));
  const biz=await sb.from('mnubiz_alumni_business').select('business_name,business_type,sort_order').order('sort_order',{ascending:true});
  if(biz.error)throw new Error(biz.error.message);
  $('network-rows').innerHTML=(biz.data||[]).length?biz.data.map(r=>'<tr><td><strong>'+esc(r.business_name)+'</strong></td><td>'+esc(r.business_type)+'</td></tr>').join(''):'<tr><td colspan="2">등록된 사업체가 없습니다.</td></tr>';
  $('roster-form').onsubmit=async event=>{
   event.preventDefault();const form=event.currentTarget;const code=String(new FormData(form).get('code')||'');
   const submit=form.querySelector('[type=submit]');submit.disabled=true;
   try{
    const result=await sb.rpc('mnubiz_roster_unlock',{p_code:code});
    if(result.error){status(rosterError(result.error.message));return}
    if(!result.data?.ok){status('회원 인증코드가 맞지 않습니다.');return}
    const rows=result.data.members||[];
    $('roster-rows').innerHTML=rows.map(r=>'<tr><td><strong>'+esc(r.name)+'</strong></td><td>'+esc(r.role)+'</td><td>'+esc(r.title)+'</td><td>'+esc((r.events||[]).map(e=>EVENTS[e]||e).join(', '))+'</td></tr>').join('')||'<tr><td colspan="4">등록된 회원이 없습니다.</td></tr>';
    $('roster-list').hidden=false;form.hidden=true;status('추가 인증을 마쳤습니다. 회원 '+rows.length+'명');
   }finally{form.reset();submit.disabled=false}
  };
 }catch(e){console.error('mnubiz members',e);status('회원공간을 불러오지 못했습니다: '+e.message)}
}
boot();
