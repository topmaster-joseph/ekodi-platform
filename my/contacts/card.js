// EKODI-CONTACTS-CARD-001 · 주소록 「명함」 탭
// 기존 에코디 디지털 명함(공개 주소·QR·받은 연락처)을 주소록에서 바로 쓴다. 새 저장소를 만들지 않는다.
// 받은 연락처는 상대가 명함 화면에서 동의하고 보낸 본인 정보다. 분류(업체·기관·외국인)는 추정하지 않고 사용자가 고른다.
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
// 문자 앱 초안 링크(blessing.js smsHref 와 같은 형식).
export function smsHref(phone,body){const n=String(phone||'').replace(/[^0-9+]/g,'');return n?`sms:${n}?&body=${encodeURIComponent(body)}`:''}
const digits=v=>String(v||'').replace(/\D/g,'').replace(/^82(?=10)/,'0');

export function yymmdd(iso){const t=Date.parse(iso||'');if(!Number.isFinite(t))return '';const d=new Date(t+9*3600e3);return String(d.getUTCFullYear()).slice(2)+String(d.getUTCMonth()+1).padStart(2,'0')+String(d.getUTCDate()).padStart(2,'0')}
// 받은 연락처 → 에코디 명령 입력칸 값(분류는 비워 사용자가 고름).
export function exchangeToForm(item={}){
  return {org:String(item.affiliation||'').trim(),title:String(item.title||'').trim(),name:String(item.name||'').trim(),phone:String(item.phone||'').trim(),email:String(item.email||'').trim(),logDate:yymmdd(item.last_shared_at),logKind:'received',logText:'디지털 명함 교환.'};
}
// 인사 메시지: 1:1 인사만(광고 문구 없음). {이름}·{명함} 자리표시자를 채운다.
export const DEFAULT_GREETING='{이름}님, 반갑습니다. 명함 교환 감사드립니다. 제 명함입니다: {명함}';
export function greetingText(template,item={},cardUrl=''){
  return String(template||DEFAULT_GREETING).replaceAll('{이름}',String(item.name||'').trim()||'선생').replaceAll('{명함}',cardUrl||'').replace(/\s*제 명함입니다:\s*$/,'').trim().slice(0,500);
}
export function mailtoHref(email,subject,body){const e=String(email||'').trim();return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)?`mailto:${e}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`:''}
export function isRegistered(item,entries=[]){const p=digits(item?.phone);return Boolean(p&&p.length>=8&&entries.some(e=>(e.phones||[]).some(x=>digits(x.value)===p)))}

export function mountCard({sb,entries,toCommand}){
  let loaded=false,items=[],cardUrl='';
  const TPL_KEY='ekodi.contacts.greeting.v1';
  const tpl=()=>$('cardGreeting').value.trim()||DEFAULT_GREETING;
  try{$('cardGreeting').value=localStorage.getItem(TPL_KEY)||DEFAULT_GREETING}catch{$('cardGreeting').value=DEFAULT_GREETING}
  $('cardGreeting').addEventListener('change',()=>{try{localStorage.setItem(TPL_KEY,$('cardGreeting').value.trim())}catch{}renderInbox()});
  const say=(t,k='')=>{const el=$('cardState');el.textContent=t;el.className='ct-status'+(k?' '+k:'')};
  async function rpc(name,args={}){const {data,error}=await sb.rpc(name,args);if(error)throw error;return data||{}}
  function renderMine(profile){
    const handle=String(profile?.handle||''),pub=profile?.visibility==='public'&&/^[a-z0-9][a-z0-9_-]{0,60}$/i.test(handle);
    const url=pub?`https://ekodi.kr/${handle}`:'';cardUrl=url;
    $('cardMine').innerHTML=pub?`<a class="ct-cardlink" href="${esc(url)}" target="_blank" rel="noreferrer">ekodi.kr/${esc(handle)}</a>`:'<span class="ct-muted">공개된 명함이 없습니다</span>';
    $('cardShare').hidden=!pub;$('cardQr').hidden=!pub;
    if(pub){$('cardQr').href=`${url}/qr`;$('cardShare').onclick=async()=>{try{if(navigator.share)await navigator.share({title:'에코디 명함',url});else{await navigator.clipboard.writeText(url);say('명함 주소를 복사했습니다.','ok')}}catch(e){if(e?.name!=='AbortError')say('공유하지 못했습니다. QR을 이용해 주세요.','err')}}}
  }
  function renderInbox(){
    const list=entries();
    $('cardInbox').innerHTML=items.length?items.map((it,i)=>{const done=isRegistered(it,list);return `<li><div><strong>${esc(it.name||'이름 없음')}</strong><small>${esc([it.affiliation,it.title].filter(Boolean).join(' · '))}${it.phone?' · '+esc(it.phone):''}${it.last_shared_at?' · '+esc(yymmdd(it.last_shared_at)):''}</small></div><span class="ct-row">${(()=>{const body=greetingText(tpl(),it,cardUrl);const sms=smsHref(it.phone,body);const mail=mailtoHref(it.email,'명함 교환 인사',body);return (sms?`<a class="ghost ct-btnlink" href="${esc(sms)}">문자</a>`:'')+(mail?`<a class="ghost ct-btnlink" href="${esc(mail)}">메일</a>`:'')})()}${done?'<span class="ct-chip">등록됨</span>':`<button type="button" class="ghost" data-add="${i}">등록</button>`}</span></li>`}).join(''):'<li class="ct-muted">받은 연락처가 없습니다</li>';
  }
  $('cardInbox').addEventListener('click',ev=>{const i=ev.target?.dataset?.add;if(i==null)return;toCommand(exchangeToForm(items[Number(i)]))});
  return {async open(force=false){
    if(loaded&&!force){renderInbox();return}
    say('');
    try{const [profile,inbox]=await Promise.all([rpc('get_my_public_profile').catch(()=>({})),rpc('get_my_contact_exchanges',{p_limit:50})]);
      items=Array.isArray(inbox.items)?inbox.items:[];loaded=true;renderMine(profile);renderInbox();
    }catch{say('명함 정보를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.','err')}
  }};
}
