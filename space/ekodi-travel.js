// EKODI Travel hub client (#12047 step 1). Data rendered only as DOM text nodes.
(()=>{'use strict';
const root=document.querySelector('[data-travel]');if(!root)return;
const LANGS=['ko','en','ja'];
let lang=(()=>{const q=new URLSearchParams(location.search).get('lang');if(LANGS.includes(q))return q;try{const v=localStorage.getItem('ekodi.travel.lang');if(LANGS.includes(v))return v}catch{}return'ko'})();
let org=(()=>{const q=new URLSearchParams(location.search).get('org')||'';return /^[a-z0-9][a-z0-9-]{1,40}$/.test(q)?q:''})();
let data=null;
const UI={
 ko:{muan:'무안 반값여행 안내 · 청계패스 →',title:'함께 떠나고, 함께 맞이하는 여행',lead:'에코디교회·에코디선교회가 함께 준비하는 선교여행과 탐방을 한곳에서 보고, 의견을 나누고, 참여합니다.',loading:'여행 정보를 불러오는 중입니다.',failed:'여행 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.',
  all:'전체',host:'주관',cohost:'공동주관',partner:'협력',open:'자세히 보기',empty:'이 기관과 연결된 공개 여행이 아직 없습니다.',international:'국외',domestic:'국내',mission:'선교여행',seed:'온라인 저장소 연결 중 — 공개 계획만 표시합니다.',
  inboundTitle:'청계면으로 오는 여행',inboundBody:'후쿠오카 등 협력 교회와 유학생이 청계면을 찾아올 때 숙박·식사·지역 상점과 연결하는 맞이 프로그램을 준비하고 있습니다.',noteTitle:'에코디여행 이용 원칙',
  note:'에코디여행은 여행사가 아니라 교회·선교회 활동을 위한 계획·소통·협업 공간입니다. 이 사이트에서는 여행 상품을 판매하거나 대금을 받지 않습니다. 항공·숙박은 각 공식 예약처 또는 관광진흥법에 따라 등록된 여행사를 이용합니다.',noLink:'주관 기관 페이지 준비 중'},
 en:{muan:'Muan travel rebate · Cheonggye Pass →',title:'Travel together, welcome together',lead:'Mission trips and visits prepared by EKODI Church and EKODI Mission — see plans, share ideas and take part in one place.',loading:'Loading trips…',failed:'Could not load trips. Please try again shortly.',
  all:'All',host:'Host',cohost:'Co-host',partner:'Partner',open:'Open',empty:'No public trips linked to this organization yet.',international:'Overseas',domestic:'Domestic',mission:'Mission trip',seed:'Connecting to the online store — showing the public plan only.',
  inboundTitle:'Trips to Cheonggye',inboundBody:'A welcome programme for partner churches and students visiting Cheonggye — lodging, meals and local shops — is in preparation.',noteTitle:'How EKODI Travel works',
  note:'EKODI Travel is not a travel agency. It is a planning, communication and collaboration space for church and mission activities. No travel products are sold and no payments are taken here; flights and lodging are booked through official providers or registered travel agencies.',noLink:'Host page in preparation'},
 ja:{muan:'務安の旅行費還元案内・清渓パス →',title:'共に出かけ、共に迎える旅',lead:'エコディ教会・エコディ宣教会が共に準備する宣教旅行や訪問を一か所で見て、意見を分かち合い、参加します。',loading:'旅行情報を読み込んでいます。',failed:'旅行情報を読み込めませんでした。',
  all:'すべて',host:'主催',cohost:'共催',partner:'協力',open:'詳しく見る',empty:'この団体に関連する公開中の旅行はまだありません。',international:'海外',domestic:'国内',mission:'宣教旅行',seed:'オンライン保存先に接続中 — 公開計画のみ表示します。',
  inboundTitle:'清渓面への旅',inboundBody:'協力教会や留学生が清渓面を訪れる際の宿泊・食事・地域商店をつなぐ受け入れプログラムを準備しています。',noteTitle:'エコディ旅行の利用原則',
  note:'エコディ旅行は旅行会社ではなく、教会・宣教会の活動のための計画・連絡・協働の場です。旅行商品の販売や代金の受領は行いません。航空券・宿泊は公式予約先または登録旅行会社をご利用ください。',noLink:'主催団体ページ準備中'}
};
const t=k=>UI[lang][k]??UI.ko[k]??k;
const tx=v=>v==null?'':typeof v==='string'?v:String(v[lang]??v.ko??v.en??'');
function h(tag,attrs={},...kids){const el=document.createElement(tag);for(const[k,v]of Object.entries(attrs||{})){if(v==null||v===false)continue;if(k==='class')el.className=v;else if(k==='text')el.textContent=v;else if(k.startsWith('on'))el.addEventListener(k.slice(2),v);else el.setAttribute(k,v===true?'':String(v))}for(const kid of kids.flat()){if(kid==null||kid===false)continue;el.append(kid instanceof Node?kid:document.createTextNode(String(kid)))}return el}
const orgName=s=>{const o=data?.orgs?.[s];return o?(o[lang]||o.ko):s};
const list=root.querySelector('[data-tv-list]'),orgsEl=root.querySelector('[data-tv-orgs]');
function renderStatic(){document.documentElement.lang=lang;root.querySelectorAll('[data-tv-t]').forEach(el=>{el.textContent=t(el.dataset.tvT)});document.querySelectorAll('[data-tv-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tvLang===lang)))}
function renderOrgs(){
  const keys=['',...Object.keys(data?.orgs||{})];
  orgsEl.replaceChildren(...keys.map(k=>h('button',{type:'button',class:k===org?'on':'','aria-pressed':String(k===org),onclick:()=>{org=k;const u=new URL(location.href);if(k)u.searchParams.set('org',k);else u.searchParams.delete('org');history.replaceState(null,'',u);load()}},k?orgName(k):t('all'))));
}
function card(tr){
  const safe=typeof tr.url==='string'&&tr.url.startsWith('/')?tr.url:null;
  const kids=[h('div',{class:'tv-chips'},h('span',{class:'tv-chip stage',text:tx(tr.stageLabel)||tr.stage||''}),h('span',{class:'tv-chip',text:tr.scope==='domestic'?t('domestic'):t('international')}),h('span',{class:'tv-chip',text:t(tr.kind||'mission')})),
    h('h2',{text:tx(tr.title)}),tr.theme?h('p',{class:'tv-theme',text:tx(tr.theme)}):null,h('p',{class:'tv-muted',text:tx(tr.dateLabel)}),
    h('p',{class:'tv-orgs'},h('span',{class:'tv-role',text:t('host')}),' ',orgName(tr.host),...(tr.cohosts||[]).flatMap(c=>[' · ',h('span',{class:'tv-role',text:t(c.role==='partner'?'partner':'cohost')}),' ',orgName(c.org)])),
    h('span',{class:'tv-open',text:safe?t('open')+' →':t('noLink')})];
  return safe?h('a',{class:'tv-card tv-trip',href:safe},...kids):h('article',{class:'tv-card tv-trip'},...kids);
}
async function load(){
  renderStatic();list.replaceChildren(h('p',{class:'tv-muted',text:t('loading')}));
  try{const r=await fetch('/travel/api/trips'+(org?'?org='+encodeURIComponent(org):''),{cache:'no-store'});data=await r.json();if(!r.ok||!data.ok)throw new Error();
    renderOrgs();const trips=data.trips||[];
    list.replaceChildren(...[data.source==='bundled-seed'?h('p',{class:'tv-flash',text:t('seed')}):null,trips.length?h('div',{class:'tv-grid'},...trips.map(card)):h('p',{class:'tv-empty',text:t('empty')})].filter(Boolean));
  }catch{list.replaceChildren(h('p',{class:'tv-flash',text:t('failed')}))}
}
document.querySelectorAll('[data-tv-lang]').forEach(b=>b.addEventListener('click',()=>{lang=b.dataset.tvLang;try{localStorage.setItem('ekodi.travel.lang',lang)}catch{}if(data){renderStatic();renderOrgs();load()}else renderStatic()}));
load();
})();
