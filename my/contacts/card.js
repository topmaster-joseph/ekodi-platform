// EKODI-CONTACTS-CARD-001 · 주소록 「명함」 탭
// 기존 에코디 디지털 명함(공개 주소·QR·받은 연락처)을 주소록에서 바로 쓴다. 새 저장소를 만들지 않는다.
// 받은 연락처는 상대가 명함 화면에서 동의하고 보낸 본인 정보다. 분류(업체·기관·외국인)는 추정하지 않고 사용자가 고른다.
import { addressee } from './blessing.js';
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

const isMobile=v=>/^(01[016789]\d{7,8}|\+\d{8,15})$/.test(String(v||'').replace(/[^0-9+]/g,'').replace(/^\+82(?=10)/,'0'));
// 받은 명함 구분: 본인이 시험 삼아 보낸 것 · 이미 등록 · 미등록
export function inboxKind(item,entries=[],me=''){
  if(me&&String(item?.email||'').trim().toLowerCase()===String(me).trim().toLowerCase())return 'mine';
  return isRegistered(item,entries)?'done':'new';
}
// 주소록에서 이름으로 찾기(최대 5명, 휴대폰이나 이메일이 있는 분만)
export function findPeople(entries=[],query=''){
  const q=String(query).trim().toLowerCase();if(q.length<2)return [];
  const out=[];for(const e of entries){if(!String(e.name||'').toLowerCase().includes(q))continue;
    const to=(e.phones||[]).map(p=>p.value).find(isMobile)||e.emails?.[0]?.value||'';if(to)out.push({name:e.name,to});if(out.length===5)break}
  return out;
}

export function mountCard({sb,entries,toCommand,me=()=>''}){
  let loaded=false,items=[],cardUrl='',filter='all',picked=null;
  const TPL_KEY='ekodi.contacts.greeting.v1';
  const tpl=()=>$('cardGreeting').value.trim()||DEFAULT_GREETING;
  try{$('cardGreeting').value=localStorage.getItem(TPL_KEY)||DEFAULT_GREETING}catch{$('cardGreeting').value=DEFAULT_GREETING}
  $('cardGreeting').addEventListener('input',()=>{renderSend();renderInbox()});
  $('cardGreeting').addEventListener('change',()=>{try{localStorage.setItem(TPL_KEY,$('cardGreeting').value.trim())}catch{}});
  $('cardGreetingReset').addEventListener('click',()=>{$('cardGreeting').value=DEFAULT_GREETING;try{localStorage.removeItem(TPL_KEY)}catch{}renderSend();renderInbox()});
  const say=(t,k='')=>{const el=$('cardState');el.textContent=t;el.className='ct-status'+(k?' '+k:'')};
  async function copy(text,ok){try{await navigator.clipboard.writeText(text);say(ok,'ok')}catch{say('복사하지 못했습니다. 길게 눌러 직접 복사해 주세요.','err')}}
  async function rpc(name,args={}){const {data,error}=await sb.rpc(name,args);if(error)throw error;return data||{}}
  function renderMine(profile){
    const handle=String(profile?.handle||''),pub=profile?.visibility==='public'&&/^[a-z0-9][a-z0-9_-]{0,60}$/i.test(handle);
    const url=pub?`https://ekodi.kr/${handle}`:'';cardUrl=url;
    $('cardMine').innerHTML=pub?`<b>${esc(profile.display_name||handle)}</b>${profile.headline?`<span>${esc(profile.headline)}</span>`:''}<a class="ct-cardlink" href="${esc(url)}" target="_blank" rel="noreferrer">ekodi.kr/${esc(handle)}</a>`:'<span class="ct-muted">공개된 명함이 없습니다. 「명함 관리」에서 공개로 바꾸면 보낼 수 있습니다.</span>';
    for(const id of ['cardShare','cardCopy','cardQr'])$(id).hidden=!pub;
    if(pub){$('cardQr').href=`${url}/qr`;$('cardCopy').onclick=()=>copy(url,'명함 주소를 복사했습니다.');
      $('cardShare').onclick=async()=>{if(!navigator.share)return copy(url,'명함 주소를 복사했습니다.');try{await navigator.share({title:'에코디 명함',url})}catch(e){if(e?.name!=='AbortError')say('공유하지 못했습니다. QR을 이용해 주세요.','err')}}}
    renderSend();
  }
  // ---------- 명함 보내기 ----------
  const sendName=()=>picked&&picked===$('cardTo').value?addressee(picked).replace(/님$/,''):$('cardTo').value.trim();
  function renderSend(){
    const to=$('cardToAddr').value.trim(),name=sendName(),body=greetingText(tpl(),{name},cardUrl);
    $('cardPreview').textContent=name?body:greetingText(tpl(),{name:'○○○'},cardUrl);
    const sms=isMobile(to)?smsHref(to,body):'',mail=mailtoHref(to,'명함 드립니다',body);
    for(const [id,href] of [['cardSendSms',sms],['cardSendMail',mail]]){const a=$(id),ok=Boolean(name&&cardUrl&&href);a.hidden=!ok;if(ok)a.href=href;else a.removeAttribute('href')}
    $('cardSendCopy').disabled=!(name&&cardUrl);
  }
  $('cardTo').addEventListener('input',()=>{picked=null;
    $('cardFound').innerHTML=findPeople(entries(),$('cardTo').value).map(p=>`<li><button type="button" class="ghost" data-name="${esc(p.name)}" data-to="${esc(p.to)}">${esc(p.name)} <small>${esc(p.to)}</small></button></li>`).join('');renderSend()});
  $('cardFound').addEventListener('click',ev=>{const b=ev.target.closest('[data-to]');if(!b)return;picked=b.dataset.name;$('cardTo').value=picked;$('cardToAddr').value=b.dataset.to;$('cardFound').innerHTML='';renderSend()});
  $('cardToAddr').addEventListener('input',renderSend);
  $('cardSendCopy').addEventListener('click',()=>copy(greetingText(tpl(),{name:sendName()},cardUrl),'문구를 복사했습니다. 카카오톡 등에 붙여넣으세요.'));
  // ---------- 받은 명함 ----------
  const day=iso=>{const s=yymmdd(iso);return s?`20${s.slice(0,2)}.${s.slice(2,4)}.${s.slice(4)}`:''};
  function renderInbox(){
    const list=entries(),rows=items.map((it,i)=>({it,i,kind:inboxKind(it,list,me())}));
    const count=k=>rows.filter(r=>r.kind===k).length;
    $('cardFilter').innerHTML=[['all','전체',rows.length],['new','미등록',count('new')],['done','등록됨',count('done')]].map(([k,t,n])=>`<button type="button" data-f="${k}" aria-pressed="${filter===k}">${t} ${n}</button>`).join('');
    $('cardInbox').innerHTML=rows.filter(r=>filter==='all'||r.kind===filter).map(({it,i,kind})=>{
      const body=greetingText(tpl(),it,cardUrl),sms=kind==='mine'?'':smsHref(it.phone,body),mail=kind==='mine'?'':mailtoHref(it.email,'명함 교환 인사',body);
      const info=[[it.affiliation,it.title].filter(Boolean).join(' '),it.phone,it.email,it.context_label,day(it.last_shared_at)&&`${day(it.last_shared_at)} 받음`].filter(Boolean).map(esc).join(' · ');
      return `<li><div><strong>${esc(it.name||'이름 없음')}</strong><small>${info}</small></div><span class="ct-row">${sms?`<a class="ghost ct-btnlink" href="${esc(sms)}">문자</a>`:''}${mail?`<a class="ghost ct-btnlink" href="${esc(mail)}">메일</a>`:''}${kind==='mine'?'<span class="ct-chip">본인</span>':kind==='done'?'<span class="ct-chip">등록됨</span>':`<button type="button" class="ghost" data-add="${i}">등록</button>`}</span></li>`}).join('')
      ||`<li class="ct-muted">${items.length?'해당하는 명함이 없습니다.':'받은 명함이 없습니다. 상대가 내 명함 화면에서 연락처를 보내면 여기에 쌓입니다.'}</li>`;
  }
  $('cardFilter').addEventListener('click',ev=>{const f=ev.target?.dataset?.f;if(f){filter=f;renderInbox()}});
  $('cardInbox').addEventListener('click',ev=>{const i=ev.target?.dataset?.add;if(i==null)return;toCommand(exchangeToForm(items[Number(i)]))});
  async function open(force=false){
    if(loaded&&!force){renderInbox();return}
    say('');
    try{const [profile,inbox]=await Promise.all([rpc('get_my_public_profile').catch(()=>({})),rpc('get_my_contact_exchanges',{p_limit:50})]);
      items=Array.isArray(inbox.items)?inbox.items:[];loaded=true;renderMine(profile);renderInbox();
    }catch{say('명함 정보를 불러오지 못했습니다. 잠시 뒤 「새로 고침」을 눌러 주세요.','err')}
  }
  $('cardReload').addEventListener('click',()=>open(true));renderSend();
  return {open};
}
