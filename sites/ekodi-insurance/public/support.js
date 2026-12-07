(()=>{
'use strict';
const DATA=window.EKODI_INSURANCE_SUPPORT;
if(!DATA)return;
const PROD_API='https://insurance-api.ekodi.kr';
const DEV_API='https://ekodi-insurance-api-staging.ekodi-development.workers.dev';
const API=location.hostname==='ekodi.kr'?PROD_API:DEV_API;
const PHONE_RE=/^0\d{1,2}-?\d{3,4}-?\d{4}$/;
const COPY={
  ko:{all:'전체',official:'공식 홈페이지',mobile:'모바일 홈페이지',apply:'직접 신청하기',call:'고객센터 전화',agentCall:'담당 설계사 전화',request:'상담 요청',share:'안내 공유',copy:'링크 복사',sms:'문자로 보내기',email:'이메일',copied:'링크를 복사했습니다.',shared:'공유 창을 열었습니다.',copyFail:'복사하지 못했습니다. 주소를 길게 눌러 복사해 주세요.',
    desc:'업무 설명',who:'신청 가능한 사람',identity:'계약자 본인인증',agent:'설계사 지원 범위',docs:'필요한 서류',steps:'신청 방법',link:'공식 신청 링크',center:'고객센터',caution:'주의사항 및 효력 발생',
    idRequired:'필요',idMay:'경우에 따라 필요',idNo:'전화 접수 시 별도 인증 없이 접수 가능(보험사 안내에 따름)',
    linkVerified:'공식 안내 페이지',linkHome:'공식 홈페이지에서 메뉴 확인 (세부 링크 확인필요)',linkPhone:'전화 접수',
    centerText:'롯데손해보험 대표 고객센터 1588-3344 · 운영시간은 공식 고객센터 안내 확인',
    agentTitle:'담당 설계사에게 직접 연락',agentBody:'언어소통의 어려움, 외국인등록정보 문제, 본인인증 오류, 특별한 상황이 있으면 담당 설계사에게 전화해 주세요. 필요한 경우 설계사가 본사와 협의해 가능한 방법을 안내합니다. 협의가 승인이나 대리처리를 보장하지는 않습니다.',
    agentNoPhone:'담당 설계사 번호는 검증된 공개 프로필에서만 표시합니다. 이전에 안내받은 번호로 전화하시거나 상담 요청을 남겨 주세요.',
    privacy:'비밀번호·인증번호·외국인등록번호·카드번호·상세 의료정보는 에코디나 설계사에게 보내지 마세요.',
    emergency119:'사람이 다쳤다면 먼저 119(구급)·112(경찰)에 신고하세요.',
    shareText:(t)=>`[롯데손해보험 업무 안내] ${t}\n공식 채널에서 직접 신청하세요. 에코디보험(독립 안내 서비스) 안내:`,
    open:'자세히',footer:'에코디보험 · 독립 고객지원 서비스 · 공식 링크 확인일 '},
  en:{all:'All',official:'Official Website',mobile:'Mobile Website',apply:'Apply Online',call:'Call Customer Service',agentCall:'Call My Agent',request:'Request Assistance',share:'Share This Guide',copy:'Copy Link',sms:'Send by text',email:'Email',copied:'Link copied.',shared:'Share sheet opened.',copyFail:'Could not copy. Press and hold the address to copy it.',
    desc:'What it is',who:'Who can apply',identity:'Policyholder identity verification',agent:'What your agent can do',docs:'What you need',steps:'How to apply',link:'Official link',center:'Customer service',caution:'Cautions and effective time',
    idRequired:'Required',idMay:'Sometimes required',idNo:'Phone reports are accepted without separate verification (per insurer instructions)',
    linkVerified:'Official guide page',linkHome:'Find the menu on the official website (deep link needs verification)',linkPhone:'Report by phone',
    centerText:'LOTTE Insurance customer service 1588-3344 · see the official customer center for service hours',
    agentTitle:'Contact your agent directly',agentBody:'If you have language difficulties, foreign resident registration issues, identity verification errors or other special circumstances, please call your agent. When necessary, your agent can consult headquarters about available options. This does not guarantee approval or authorize the agent to act for you.',
    agentNoPhone:'Your agent’s number is shown only from a verified public profile. Please call the number you were given before, or leave a request.',
    privacy:'Never send passwords, verification codes, foreign resident registration numbers, card numbers or detailed medical information to EKODI or your agent.',
    emergency119:'If anyone is hurt, call 119 (ambulance) or 112 (police) first.',
    shareText:(t)=>`[LOTTE Insurance guide] ${t}\nPlease apply through official channels. Guide by EKODI Insurance (independent service):`,
    open:'Details',footer:'EKODI Insurance · independent customer support · official links checked '}
};
let lang='ko',filter='all',agentPhone='';
const $=s=>document.querySelector(s);
const el=(tag,attrs={},...children)=>{const node=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='text')node.textContent=v;else if(k==='class')node.className=v;else node.setAttribute(k,v===true?'':v);}for(const child of children.flat())if(child!=null)node.append(child);return node;};
const t=key=>COPY[lang][key];
const basePath=()=>location.pathname.replace(/\/+$/,'');
function shareUrl(id){const url=new URL(basePath(),location.origin);if(id)url.searchParams.set('service',id);if(lang!=='ko')url.searchParams.set('lang',lang);url.hash=id?`svc-${id}`:'customer-support';return url.toString();}
function toast(message){const node=$('#supportToast');node.textContent=message;node.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{node.hidden=true;},2600);}
async function copy(url){try{await navigator.clipboard.writeText(url);toast(t('copied'));}catch{toast(t('copyFail'));}}
async function share(title,url){
  const text=t('shareText')(title);
  if(navigator.share){try{await navigator.share({title,text,url});return;}catch(error){if(error?.name==='AbortError')return;}}
  copy(url);
}
function shareBar(id,title){
  const url=shareUrl(id);const body=`${t('shareText')(title)} ${url}`;
  return el('div',{class:'support-share'},
    el('button',{type:'button',class:'primary','data-share':id||'center',text:t('share')},),
    el('button',{type:'button',class:'secondary','data-copy':id||'center',text:t('copy')}),
    el('a',{class:'secondary',href:`sms:?&body=${encodeURIComponent(body)}`,text:t('sms')}),
    el('a',{class:'secondary',href:`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`,text:t('email')})
  );
}
function bindShare(root,id,title){root.querySelector('[data-share]')?.addEventListener('click',()=>share(title,shareUrl(id)));root.querySelector('[data-copy]')?.addEventListener('click',()=>copy(shareUrl(id)));}
function contactButtons({apply=null}={}){
  const box=el('div',{class:'support-buttons'});
  if(apply)box.append(el('a',{class:'primary',href:apply,target:'_blank',rel:'noopener noreferrer',text:`${t('apply')} ↗`}));
  box.append(
    el('a',{class:'secondary',href:DATA.OFFICIAL.web,target:'_blank',rel:'noopener noreferrer',text:`${t('official')} ↗`}),
    el('a',{class:'secondary',href:DATA.OFFICIAL.mobile,target:'_blank',rel:'noopener noreferrer',text:`${t('mobile')} ↗`}),
    el('a',{class:'secondary',href:'tel:15883344',text:`${t('call')} 1588-3344`})
  );
  if(agentPhone)box.append(el('a',{class:'secondary',href:`tel:${agentPhone.replace(/-/g,'')}`,'data-agent-phone':'',text:`${t('agentCall')} ${agentPhone}`}));
  box.append(el('a',{class:'secondary',href:`${basePath().replace(/\/support$/,'')}#consult`,'data-ins-keep-lang':'',text:t('request')}));
  return box;
}
function renderTop(){
  const actions=$('#supportActions');actions.replaceChildren(contactButtons(),shareBar('',lang==='en'?'LOTTE Insurance Customer Support':'롯데손해보험 고객지원센터'));
  bindShare(actions,'',lang==='en'?'LOTTE Insurance Customer Support':'롯데손해보험 고객지원센터');
  const notice=$('#supportNotice');
  const ko=el('div',{lang:'ko','data-i18n-skip':''},el('h3',{id:lang==='ko'?'noticeTitle':null,text:'외국인 고객 안내'}),...DATA.NOTICE.ko.map(p=>el('p',{text:p})));
  const en=el('div',{lang:'en'},el('h3',{id:lang==='en'?'noticeTitle':null,text:DATA.NOTICE.enTitle}),...DATA.NOTICE.en.map(p=>el('p',{text:p})));
  notice.replaceChildren(...(lang==='en'?[en,ko]:[ko,en]));
  notice.append(el('p',{class:'support-privacy',text:t('privacy')}));
}
function row(label,value){return el('div',{class:'support-row'},el('dt',{text:label}),el('dd',{},value));}
function serviceCard(service){
  const c=service[lang];const other=service[lang==='en'?'ko':'en'];
  const idText=service.identity==='required'?t('idRequired'):service.identity==='may'?t('idMay'):t('idNo');
  const linkText=service.linkStatus==='verified'?t('linkVerified'):service.linkStatus==='phone'?t('linkPhone'):t('linkHome');
  const href=service.officialUrl||DATA.OFFICIAL.web;
  const card=el('details',{class:'support-card',id:`svc-${service.id}`,'data-service':service.id,'data-link-status':service.linkStatus},
    el('summary',{},el('span',{class:'support-cat',text:DATA.CATEGORIES.find(x=>x.id===service.cat)?.icon||''}),el('span',{class:'support-title'},el('strong',{text:c.title}),el('small',{lang:lang==='en'?'ko':'en','data-i18n-skip':'',text:other.title})),el('span',{class:'support-open',text:t('open')})),
    el('dl',{},
      row(t('desc'),c.desc),
      row(t('who'),c.who),
      row(t('identity'),idText),
      row(t('agent'),DATA.AGENT[lang]),
      row(t('docs'),el('ul',{},...c.docs.map(d=>el('li',{text:d})))),
      row(t('steps'),el('ol',{},...c.steps.map(d=>el('li',{text:d})))),
      row(t('link'),service.linkStatus==='phone'?el('a',{href:'tel:15883344',text:'1588-3344'}):el('a',{href,target:'_blank',rel:'noopener noreferrer',text:`${linkText} ↗`})),
      row(t('center'),t('centerText')),
      row(t('caution'),c.caution)
    ),
    contactButtons({apply:service.linkStatus==='phone'?null:href}),
    shareBar(service.id,c.title)
  );
  bindShare(card,service.id,c.title);
  return card;
}
function renderTabs(){
  const tabs=$('#supportTabs');tabs.replaceChildren();
  for(const cat of [{id:'all',ko:COPY.ko.all,en:COPY.en.all,icon:''},...DATA.CATEGORIES.filter(c=>c.id!=='emergency')]){
    const button=el('button',{type:'button',role:'tab','aria-selected':String(filter===cat.id),'data-cat':cat.id,text:`${cat.icon?cat.icon+' ':''}${cat[lang]}`});
    button.addEventListener('click',()=>{filter=cat.id;renderTabs();renderGrid();});
    tabs.append(button);
  }
}
function renderGrid(){
  const grid=$('#supportGrid');
  grid.replaceChildren(...DATA.SERVICES.filter(s=>s.cat!=='emergency'&&(filter==='all'||s.cat===filter)).map(serviceCard));
  $('#emergencyPanel').replaceChildren(el('p',{class:'support-alert',text:t('emergency119')}),...DATA.SERVICES.filter(s=>s.cat==='emergency').map(serviceCard));
}
function renderAgent(){
  const panel=$('#agentPanel');
  panel.replaceChildren(el('article',{class:'advisor-card'},el('h3',{text:t('agentTitle')}),el('p',{text:t('agentBody')}),agentPhone?null:el('p',{class:'boundary',text:t('agentNoPhone')}),contactButtons(),el('p',{class:'support-privacy',text:t('privacy')})));
}
function renderFaq(){
  $('#faqList').replaceChildren(...DATA.FAQ.map(item=>el('details',{class:'support-faq-item'},el('summary',{text:item[lang][0]}),el('p',{text:item[lang][1]}))));
}
function render(){
  lang=window.EKODIInsuranceI18n?.getLocale?.()==='en'?'en':'ko';
  renderTop();renderTabs();renderGrid();renderAgent();renderFaq();
  const footer=$('#supportFooter');if(footer)footer.textContent=t('footer')+DATA.OFFICIAL.checkedAt;
  window.EKODIInsuranceI18n?.refresh?.();
}
function focusRequested(){
  let id='';try{id=new URL(location.href).searchParams.get('service')||'';}catch{}
  if(!id&&location.hash.startsWith('#svc-'))id=location.hash.slice(5);
  const target=id&&document.getElementById(`svc-${id}`);
  if(!target)return;
  if(DATA.SERVICES.find(s=>s.id===id)?.cat!=='emergency'&&filter!=='all'){filter='all';renderTabs();renderGrid();}
  const node=document.getElementById(`svc-${id}`);node.open=true;requestAnimationFrame(()=>node.scrollIntoView({block:'start'}));
}
async function loadAgent(){
  try{
    const response=await fetch(`${API}/api/advisor/profile`,{cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json();
    const phone=String(data?.profile?.publicPhone||'').trim();
    if(data?.profile?.publishable&&PHONE_RE.test(phone)){agentPhone=phone;render();focusRequested();}
  }catch{}
}
function boot(){render();focusRequested();loadAgent();}
window.addEventListener('ekodi:insurance-locale-change',()=>{render();});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
