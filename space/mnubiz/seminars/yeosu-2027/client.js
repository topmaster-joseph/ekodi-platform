const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const $=id=>document.getElementById(id);
const labels={full:'전체 참석',partial:'부분 참석',declined:'불참',pending:'미응답'};
const state={sb:null,me:null,rows:[]};
export function normalizeResponse(choice,days){
 if(choice==='full')return {choice,mask:7};
 if(choice==='declined')return {choice,mask:0};
 if(choice==='partial'&&Array.isArray(days)&&days.length&&days.every(x=>[1,2,4].includes(x)))return {choice,mask:days.reduce((a,b)=>a|b,0)};
 throw new Error('참가 여부와 부분 참석 날짜를 확인해 주세요.');
}
function dayText(mask){return [1,2,4].filter(x=>mask&x).map(x=>({1:'1/7',2:'1/8',4:'1/9'}[x])).join(', ')||'—'}
function status(text){$('rsvp-status').textContent=text}
async function rpc(name,args={}){const r=await state.sb.rpc(name,args);if(r.error)throw new Error(r.error.message);return r.data}
function syncDays(){const f=$('rsvp-form');$('rsvp-days').hidden=f.elements.choice.value!=='partial'}
function setReadOnly(closed){for(const el of $('rsvp-form').querySelectorAll('input,button'))el.disabled=closed}
function loadOwn(data){
 state.me=data;
 $('rsvp-form').hidden=!data.allowed;
 $('rsvp-unlinked').hidden=data.allowed;
 if(data.allowed){
  $('rsvp-name').textContent=data.name+' 님';
  const f=$('rsvp-form');f.elements.choice.value=data.response?.choice||'';
  for(const el of f.querySelectorAll('[name=day]'))el.checked=Boolean(Number(data.response?.days||0)&Number(el.value));
  syncDays();setReadOnly(data.closed);
 }
 status(data.closed?'회신 기간이 종료되었습니다.':data.allowed?(data.response?'저장된 응답: '+labels[data.response.choice]+' · '+dayText(data.response.days)+' (기한 전 수정 가능)':'참가 여부를 선택해 주세요.'):'동문회 회원 정보가 연결되어 있지 않습니다. 회원 공간에서 본인 정보를 확인해 주세요.');
}
async function refreshAdmin(){
 const data=await rpc(state.superadmin?'mnubiz_yeosu_rsvp_superadmin':'mnubiz_yeosu_rsvp_admin');paintAdmin(data)}
function paintAdmin(data){
 const rows=data.members||[];state.rows=rows;
 const count=k=>rows.filter(r=>r.choice===k).length;
 $('rsvp-summary').textContent='전체 '+rows.length+'명 · 전체 참석 '+count('full')+' · 부분 참석 '+count('partial')+' · 불참 '+count('declined')+' · 미응답 '+count('pending');
 const roster=$('rsvp-roster');roster.replaceChildren();
 for(const r of rows){const item=document.createElement('div');item.className='yeosu-roster-row';for(const v of [r.name,labels[r.choice]||'미응답',r.choice==='pending'?(r.linked?'응답 대기':'계정 미연결'):dayText(r.days)]){const span=document.createElement('span');span.textContent=v;item.append(span)}if(state.superadmin)item.append(editor(r));roster.append(item)}
 $('rsvp-admin').hidden=false;
}
// 최고관리자: 회신 기한과 상관없이 회원 응답을 등록·수정·삭제한다(권한은 서버가 다시 확인).
const PICKS=[['pending','미응답(삭제)',0],['full','전체 참석',7],['declined','불참',0],...[1,2,3,4,5,6].map(d=>['partial','부분 참석 '+dayText(d),d])];
function editor(r){
 const pick=document.createElement('select');pick.setAttribute('aria-label',r.name+' 응답 수정');pick.style.gridColumn='1/-1';
 PICKS.forEach(([choice,label,days],i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=label;o.selected=choice===r.choice&&(choice!=='partial'||days===r.days);pick.append(o)});
 pick.onchange=async()=>{const [choice,label,days]=PICKS[Number(pick.value)];pick.disabled=true;
  try{paintAdmin(await rpc('mnubiz_yeosu_rsvp_superadmin',{p_member:r.id,p_choice:choice,p_days:days}));status(r.name+' 님의 응답을 '+label+'(으)로 저장했습니다.')}
  catch{pick.disabled=false;status('응답을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')}};
 return pick}
function csvCell(v){let s=String(v??'');if(/^[\t\r\n ]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
function exportRows(){const rows=[['이름','참가여부','참석일'],...state.rows.map(r=>[r.name,labels[r.choice]||'미응답',dayText(r.days)])];const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='mnubiz-yeosu-2027-rsvp.csv';a.click();URL.revokeObjectURL(url)}
async function boot(){
 try{
  const login=new URL('/auth/',location.origin);login.searchParams.set('site','space');login.searchParams.set('return_to',location.origin+location.pathname);$('rsvp-login').href=login.href;
  const mod=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  state.sb=mod.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{detectSessionInUrl:false,persistSession:true}});
  const hash=new URLSearchParams(location.hash.slice(1));const token=hash.get('ekodi_token');
  if(token){const r=await state.sb.auth.verifyOtp({token_hash:token,type:hash.get('ekodi_type')||'email'});history.replaceState({},document.title,location.pathname+location.search);if(r.error)throw new Error('로그인 확인에 실패했습니다.')}
  const u=await state.sb.auth.getUser();
  if(u.error||!u.data?.user){$('rsvp-auth').hidden=false;status('동문회 회원은 로그인 후 참가 여부를 회신할 수 있습니다.');return}
  await rpc('mnubiz_alumni_me');
  loadOwn(await rpc('mnubiz_yeosu_rsvp_me'));
  $('rsvp-form').addEventListener('change',syncDays);
  $('rsvp-form').addEventListener('submit',async ev=>{
    ev.preventDefault();if(!state.me?.allowed||state.me.closed)return;
    const button=$('rsvp-save');button.disabled=true;
    try{const form=new FormData(ev.currentTarget);const v=normalizeResponse(form.get('choice'),form.getAll('day').map(Number));
      loadOwn(await rpc('mnubiz_yeosu_rsvp_save',{p_choice:v.choice,p_days:v.mask}));status('회신이 저장되었습니다. '+labels[state.me.response.choice]+' · '+dayText(state.me.response.days));}
    catch(e){status('회신을 저장하지 못했습니다. '+(e.message==='RSVP_CLOSED'?'회신 기한이 종료되었습니다.':e.message==='MEMBER_REQUIRED'?'동문회 회원 확인이 필요합니다.':'선택을 확인하거나 잠시 후 다시 시도해 주세요.'))}
    finally{button.disabled=!!state.me?.closed}
    if(state.me?.officer){try{await refreshAdmin()}catch{ $('rsvp-admin').hidden=true;state.rows=[]; }}
  });
  if(state.me.officer){try{state.superadmin=await rpc('superadmin_participation_me')===true}catch{state.superadmin=false}
   $('rsvp-refresh').onclick=async()=>{try{await refreshAdmin()}catch{$('rsvp-admin').hidden=true;state.rows=[];status('참가 현황 권한 또는 접속을 확인해 주세요.')}};$('rsvp-export').onclick=exportRows;try{await refreshAdmin()}catch{state.rows=[];status('참가 현황을 불러오지 못했습니다. 새로고침해 주세요.')}}
 }catch{status('응답 기능을 이용할 수 없습니다. 연결 상태를 확인한 후 다시 시도해 주세요.');$('rsvp-form').hidden=true;$('rsvp-admin').hidden=true;state.rows=[]}
}
if(typeof document!=='undefined')boot();
