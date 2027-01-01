import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// 헌법 3A-3 (v1.27.13): 통합인증은 에코디 ID만. 공통 프로필은 본인만 읽고 고치며,
// 사이트에는 본인이 동의한 항목만 제공된다. 모든 읽기·쓰기는 본인 세션의 확인된 RPC로만 한다.
const config=window.EKODI_MY_CONFIG||{};
const $=id=>document.getElementById(id);
const enabled=Boolean(config.dataEnabled&&config.supabaseUrl&&config.supabasePublishableKey);
const sb=enabled?createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{detectSessionInUrl:true,persistSession:true}}):null;
export const PROFILE_FIELDS=['name','phone','birth_date','address','region','occupation','company'];
export const FIELD_LABEL={name:'이름',phone:'휴대폰',birth_date:'생년월일',address:'주소',region:'지역',occupation:'직업',company:'상호'};
export const SITE_NAME={mnubiz:'국립목포대학교 경영동문회'};
export const SITE_LINK={mnubiz:'/mnubiz/members'};
const ERR={PHONE_INVALID:'휴대폰 번호를 확인해 주세요 (010으로 시작하는 번호).',PERSON_REQUIRED:'에코디 ID 연결을 확인하지 못했습니다. 다시 로그인해 주세요.',LOGIN_REQUIRED:'로그인이 필요합니다.'};
// 만 14세 미만의 생년월일은 보호자 동의 절차가 마련될 때까지 저장하지 않는다(가입 화면과 같은 기준).
export function under14(birth,now=new Date()){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(birth||'');
  return Boolean(m)&&new Date(Date.UTC(+m[1]+14,+m[2]-1,+m[3]))>now;
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const message=e=>{const m=String(e?.message||e||'');return ERR[m]||m||'처리하지 못했습니다.'};
function status(text,kind=''){const el=$('spStatus');el.textContent=text;el.className='sp-status'+(kind?' '+kind:'')}

const returnTo=new URL(location.href);returnTo.hash='';
const authUrl=new URL('https://ekodi.kr/auth/?site=my');
authUrl.searchParams.set('return_to',returnTo.href);
$('spLogin').href=authUrl.toString();

async function handoff(){
  if(!sb||!location.hash.startsWith('#'))return;
  const params=new URLSearchParams(location.hash.slice(1));const token=params.get('ekodi_token');if(!token)return;
  try{const {error}=await sb.auth.verifyOtp({token_hash:token,type:params.get('ekodi_type')||'email'});
    if(error){const {data:{session}}=await sb.auth.getSession();if(!session?.access_token)throw error}
  }finally{history.replaceState({},document.title,location.pathname+location.search)}
}
async function rpc(name,args={}){const {data,error}=await sb.rpc(name,args);if(error)throw new Error(error.message||'요청 실패');return data||{}}

function fill(profile){const f=$('spForm');for(const k of PROFILE_FIELDS)f.elements[k].value=profile?.[k]||''}
export function siteRow(site,fields){
  const name=SITE_NAME[site]||site;const link=SITE_LINK[site];
  return '<li><span><strong>'+(link?'<a href="'+esc(link)+'">'+esc(name)+'</a>':esc(name))+'</strong> · '+esc(fields.map(k=>FIELD_LABEL[k]||k).join(', '))+'</span>'+
    '<button type="button" class="ghost danger" data-withdraw="'+esc(site)+'">동의 철회</button></li>';
}
function renderConsents(consents){
  const entries=Object.entries(consents||{}).filter(([,f])=>Array.isArray(f)&&f.length);
  $('spSiteList').innerHTML=entries.length?entries.map(([s,f])=>siteRow(s,f)).join(''):'<li><span>아직 정보 제공에 동의한 사이트가 없습니다. 각 사이트는 에코디 ID와 그 사이트에서 직접 입력한 정보로만 운영됩니다.</span></li>';
  $('spSiteList').querySelectorAll('[data-withdraw]').forEach(btn=>btn.addEventListener('click',async()=>{
    const site=btn.dataset.withdraw;btn.disabled=true;
    try{await rpc('ekodi_profile_consent',{p_site:site,p_fields:[],p_notice_version:null});status((SITE_NAME[site]||site)+' 정보 제공 동의를 철회했습니다.','ok');await load()}
    catch(e){status('철회하지 못했습니다: '+message(e),'err');btn.disabled=false}
  }));
}
async function load(){const me=await rpc('ekodi_profile_me');fill(me.profile);renderConsents(me.consents)}

async function boot(){
  if(!sb){status('지금은 공통 프로필을 불러올 수 없습니다.','err');return}
  try{
    await handoff();
    const {data:{session}}=await sb.auth.getSession();
    if(!session?.access_token){$('spLogin').hidden=false;status('로그인하면 공통 프로필과 동의 내역을 볼 수 있습니다.');return}
    $('spProfile').hidden=false;$('spConsents').hidden=false;
    await load();status('공통 프로필을 불러왔습니다.');
    $('spForm').addEventListener('submit',async ev=>{ev.preventDefault();const f=ev.currentTarget;const btn=f.querySelector('button[type=submit]');btn.disabled=true;
      const p={};for(const k of PROFILE_FIELDS)p[k]=f.elements[k].value;
      if(under14(p.birth_date)){status('만 14세 미만은 보호자 동의 절차가 준비된 뒤 이용할 수 있습니다. 생년월일을 확인해 주세요.','err');btn.disabled=false;f.elements.birth_date.focus();return}
      try{const r=await rpc('ekodi_profile_save',{p});fill(r.profile);status('저장했습니다. 동의한 사이트에는 동의한 항목만 반영됩니다.','ok')}
      catch(e){status('저장하지 못했습니다: '+message(e),'err')}finally{btn.disabled=false}});
  }catch(e){console.error('shared profile',e);status('불러오지 못했습니다: '+message(e),'err')}
}
if(typeof document!=='undefined')boot();
