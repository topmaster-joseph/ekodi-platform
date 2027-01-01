// 에코디 사이트 관리자 공통 화면(/{site}/admin/edocs) — 전자문서 · 순차 전자서명 · 기록관리.
// 처음 청계면상인회(/cgma/admin/edocs)용으로 만들었고, 지금은 모든 사이트 관리자가 같은 화면을 씁니다.
// Mounted by workspace-admin-page.js with the shell's own sign-in token (getToken) and the site's API base.
// Authority is enforced by the Control API (that site's tenant authority or super_admin). Rendering uses
// textContent/DOM only and signatures are inline SVG built from vector strokes, so the admin CSP holds.
const API='/api/cgma/edocs';
export const WORKSPACE_API='/api/workspace-edocs/';
// Only these API bases are ever used: the cgma address or a per-site address with a valid site slug.
export function edocApiBase(workspace){
  const slug=String(workspace||'').trim().toLowerCase();
  if(!slug||slug==='cgma')return API;
  return /^[a-z0-9][a-z0-9-]{1,62}$/.test(slug)?WORKSPACE_API+slug:API;
}
const STYLE='/cgma/admin/assets/cgma-edoc-admin.css?v=css-b6bd74db5c';
const SVG_NS='http://www.w3.org/2000/svg';
const STATUS=Object.freeze({draft:'초안',in_progress:'서명 진행 중',completed:'서명 완료',archived:'보관',cancelled:'취소',removed:'삭제됨'});
const statusOf=doc=>doc.removed?'removed':doc.archived?'archived':doc.status;
const SIGNER_STATUS=Object.freeze({waiting:'대기',active:'서명 차례',signed:'서명 완료'});
const ACTION=Object.freeze({created:'문서 등록',file_uploaded:'원본 등록',started:'서명 요청 시작',signed:'서명',completed:'모든 서명 완료',cancelled:'취소',link_reissued:'링크 재발급',archived:'보관 확정',signers_updated:'서명자 변경',details_updated:'문서 정보 수정',kept:'보관으로 이동',removed:'목록에서 삭제',restored:'되살림',link_imported:'링크에서 원본 가져오기',link_registered:'링크 등록'});
const ANSWER=Object.freeze({yes:'찬성',no:'반대',abstain:'기권'});
const REVIEW_ROLES=Object.freeze(['총무','사무국장','홍보팀장','상인회장']);
const statusText=doc=>doc.removed||doc.archived?STATUS[statusOf(doc)]:doc.mode==='review'&&doc.status==='in_progress'?'각자 검토 중':doc.mode==='review'&&doc.status==='completed'?'검토 완료':STATUS[statusOf(doc)]||doc.status;
// 채워진 새 문서 링크(#edoc=…): 압축한 문서 내용은 주소의 # 뒤에만 있어 서버로 보내지 않는다. 열면 새 문서 화면이 채워지고, 시작은 관리자가 직접 누른다.
export async function prefillFromHash(hash){
  const raw=(String(hash||'').match(/^#edoc=([A-Za-z0-9_-]+)$/)||[])[1];if(!raw)return null;
  try{
    const bytes=Uint8Array.from(atob(raw.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
    const value=JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
    const str=v=>typeof v==='string'?v:'';
    return {title:str(value.title),category:str(value.category),summary:str(value.summary),body:str(value.body),items:(Array.isArray(value.items)?value.items:[]).map(str).filter(Boolean),
      signers:(Array.isArray(value.signers)?value.signers:[]).slice(0,10).map(s=>[str(s?.[0]),str(s?.[1]),str(s?.[2])])};
  }catch{return null}
}
export const DEFAULT_ROLES=Object.freeze(['총무','사무국장','상인회장']);
const FILE_ACCEPT='application/pdf,image/png,image/jpeg';
const ARCHIVE_ACCEPT=FILE_ACCEPT+',.hwp,.hwpx,.docx,.xlsx,.pptx';
// Only https addresses are sent; the server re-validates and refuses private/internal hosts.
export function parseLinkLines(text){
  const out=[];
  for(const line of String(text||'').split(/\r?\n/)){
    const raw=line.trim();if(!raw)continue;
    const match=raw.match(/https:\/\/\S+/);
    if(!match){out.push({error:raw});continue;}
    const title=raw.slice(0,match.index).replace(/[|\-–:\s]+$/,'').trim();
    out.push({url:match[0],title});
  }
  return out;
}
const isHttpsLink=value=>{try{return new URL(value).protocol==='https:'}catch{return false}};
// A sensible title from a link when none is given (구글 문서 → '구글 문서', otherwise the last path part).
export function titleFromLink(url){
  try{
    const u=new URL(url),host=u.hostname;
    if(host==='docs.google.com'){const kind=u.pathname.split('/')[1];return {document:'구글 문서',spreadsheets:'구글 스프레드시트',presentation:'구글 프레젠테이션'}[kind]||'구글 문서';}
    if(host==='drive.google.com')return '구글 드라이브 파일';
    const last=decodeURIComponent(u.pathname.split('/').filter(Boolean).pop()||'').replace(/\.[a-z0-9]{2,5}$/i,'');
    return (last||host).slice(0,120);
  }catch{return '링크 문서'}
}

function installStyle(){
  if(document.querySelector('link[data-cgma-edoc-style]'))return;
  const link=document.createElement('link');link.rel='stylesheet';link.href=STYLE;link.dataset.cgmaEdocStyle='true';
  document.head.append(link);
}
function el(tag,{className='',text='',attrs={}}={},children=[]){
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text!=='')node.textContent=String(text);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  for(const child of children)if(child)node.append(child);
  return node;
}
function button(text,onClick,className='cgma-edoc-btn'){const b=el('button',{className,text,attrs:{type:'button'}});b.addEventListener('click',onClick);return b;}
const kst=value=>{if(!value)return '';try{return new Date(value).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}catch{return String(value)}};
const kstDate=value=>{if(!value)return '';try{return new Date(value).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'})}catch{return String(value)}};

export function strokesSvg(strokes){
  const svg=document.createElementNS(SVG_NS,'svg');
  svg.setAttribute('viewBox','0 0 1000 400');svg.setAttribute('role','img');svg.setAttribute('aria-label','서명');svg.setAttribute('class','cgma-edoc-sig');
  for(const stroke of strokes||[]){
    if(!stroke.length)continue;
    const path=document.createElementNS(SVG_NS,'path');
    path.setAttribute('d',stroke.length===1?`M${stroke[0][0]} ${stroke[0][1]}l0.1 0`:'M'+stroke.map(p=>`${p[0]} ${p[1]}`).join(' L'));
    path.setAttribute('fill','none');path.setAttribute('stroke','#111');path.setAttribute('stroke-width','9');
    path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
    svg.append(path);
  }
  return svg;
}

// Message an administrator pastes into KakaoTalk/문자: every link at once; order is enforced server-side.
export function signRequestText(doc,signers,orgLabel='청계면상인회'){
  if(doc.mode==='review')return [`[${orgLabel} 전자문서 검토 요청] ${doc.doc_no} 「${doc.title}」`,'모이지 않고 각자 검토합니다. 본인 링크를 열고 구글 계정으로 본인 확인을 한 뒤, 안건마다 찬성·반대·기권을 고르고 서명해 주세요. 순서는 없습니다.','',
    ...signers.map(s=>s.status==='signed'?`${s.role_title} ${s.signer_name}: 검토 완료 (${kstDate(s.signed_at)})`:s.link?`${s.role_title} ${s.signer_name}: ${s.link}`:'').filter(Boolean),
    '','모두 마치면 결과가 공개됩니다. 지정된 본인 계정으로만 의결할 수 있습니다.'].join('\n');
  const order=signers.map(s=>s.role_title).join(' → ');
  const lines=[`[${orgLabel} 전자서명 요청] ${doc.doc_no} 「${doc.title}」`,
    `서명 순서: ${order} (왼쪽부터, 앞 순서 서명 후 다음 분이 서명할 수 있습니다)`,''];
  for(const s of signers){
    if(s.status==='signed')lines.push(`${s.seq}. ${s.role_title} ${s.signer_name}: 서명 완료 (${kstDate(s.signed_at)})`);
    else if(s.link)lines.push(`${s.seq}. ${s.role_title} ${s.signer_name}: ${s.link}`);
  }
  lines.push('','링크는 본인만 사용해 주세요. 서명 일시는 자동으로 기록됩니다.');
  return lines.join('\n');
}

export async function mountCgmaEdocAdmin({root,summaryRoot,getToken,state=()=>{},workspace='cgma',orgLabel=''}){
  if(!root||!summaryRoot||typeof getToken!=='function')throw new Error('CGMA_EDOC_ADMIN_CONTEXT_REQUIRED');
  installStyle();
  const apiBase=edocApiBase(workspace);
  let org=orgLabel||(apiBase===API?'청계면상인회':'');
  // 고급 구독: 무료 등급 사이트는 서명 없는 '보관'만. 서버가 같은 규칙을 강제합니다(402 PREMIUM_REQUIRED).
  let plan={id:'premium',label:'고급 구독',can_sign:true,can_change:false,billing_enabled:false};
  let filters={status:'',q:'',year:''};
  const status=el('p',{className:'cgma-edoc-status',attrs:{role:'status','aria-live':'polite'}});
  const body=el('div',{className:'cgma-edoc-body'});
  const setMessage=(text,error=false)=>{status.textContent=text||'';status.dataset.error=error?'true':'false';};

  async function request(path='',options={}){
    const token=await getToken();
    if(!token)throw Object.assign(new Error('관리자 로그인이 필요합니다.'),{status:401});
    const headers=new Headers(options.headers||{});
    headers.set('authorization','Bearer '+token);
    if(options.method&&options.method!=='GET')headers.set('x-ekodi-edoc-request','1');
    if(typeof options.body==='string')headers.set('content-type','application/json');
    const response=await fetch((options.absolute?'':apiBase)+path,{cache:'no-store',...options,headers});
    if(options.raw)return response;
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Object.assign(new Error(data.error||`전자문서 API 오류 (${response.status})`),{status:response.status,code:data.code||''});
    return data;
  }
  async function copy(text,label){
    try{await navigator.clipboard.writeText(text);setMessage(`${label}을(를) 복사했습니다. 카카오톡이나 문자에 붙여넣어 보내세요.`);}
    catch{window.prompt('아래 내용을 복사해 주세요.',text);}
  }
  async function share(text,title){
    if(navigator.share){try{await navigator.share({title,text});return}catch(error){if(error?.name==='AbortError')return}}
    await copy(text,'서명 요청 문구');
  }
  // The shell's summary cards are not used here: counts live in the list's status bar instead. The cards area is
  // hidden while this menu is open and shows again as soon as another menu fills it.
  summaryRoot.replaceChildren();summaryRoot.hidden=true;
  const cardsWatch=typeof MutationObserver==='function'?new MutationObserver(()=>{if(summaryRoot.childElementCount)summaryRoot.hidden=false;}):null;
  cardsWatch?.observe(summaryRoot,{childList:true});
  const STATUS_BAR=[['','전체'],['in_progress','서명 진행'],['completed','서명 완료'],['archived','보관'],['draft','초안'],['cancelled','취소'],['removed','삭제됨']];

  // 보관 · 삭제 · 되살리기: 원본·서명·이력은 서버에 그대로 남고 목록에서의 자리만 바뀐다.
  async function shelve(doc,action){
    const live=doc.status==='in_progress'?'\n\n진행 중인 서명·검토 링크는 바로 막힙니다.':'';
    if(action==='remove'&&!confirm(`「${doc.title}」을(를) 목록에서 삭제할까요?${live}\n\n기록은 남아 있어 ‘삭제됨’에서 되살릴 수 있습니다.`))return;
    try{
      await request(`/${doc.id}/${action}`,{method:'POST',body:'{}'});await showList();
      setMessage({keep:'보관으로 옮겼습니다.',remove:'목록에서 삭제했습니다. ‘삭제됨’에서 되살릴 수 있습니다.',restore:'되살렸습니다.'}[action]);
    }catch(error){fail(error);}
  }
  let categoriesKnown=[];
  function editPanel(doc){
    const title=el('input',{attrs:{type:'text',maxlength:'120',value:doc.title}});if(doc.title_locked)title.disabled=true;
    const list=categoriesKnown.includes(doc.category)?categoriesKnown:[doc.category,...categoriesKnown];
    const category=el('select',{},list.map(c=>el('option',{text:c,attrs:{value:c}})));category.value=doc.category;
    const date=el('input',{attrs:{type:'date',value:doc.doc_date||''}});
    const summary=el('input',{attrs:{type:'text',maxlength:'500',value:doc.summary||''}});
    const field=(label,input,hint='')=>el('label',{className:'cgma-edoc-field'},[el('span',{text:label}),input,hint?el('small',{className:'cgma-edoc-hint',text:hint}):null]);
    const save=button('저장',async()=>{save.disabled=true;
      try{await request(`/${doc.id}/details`,{method:'PUT',body:JSON.stringify({title:title.value.trim(),category:category.value,doc_date:date.value,summary:summary.value.trim()})});await showDetail(doc.id,'저장했습니다.');}
      catch(error){save.disabled=false;fail(error);}},'cgma-edoc-btn primary');
    return el('section',{className:'cgma-edoc-panel cgma-edoc-edit'},[el('h4',{text:'문서 정보 수정'}),
      field('문서명',title,doc.title_locked?'서명이나 검토를 요청한 문서의 문서명은 바꿀 수 없습니다.':''),field('분류',category),field('문서일자',date),field('요약',summary),
      el('div',{className:'cgma-edoc-actions'},[save,button('닫기',()=>showDetail(doc.id).catch(fail))])]);
  }

  // ---------- list ----------
  let intro=null;
  const view=name=>{if(intro)intro.hidden=name!=='list';};
  async function showList(){
    view('list');state('불러오는 중');
    const params=new URLSearchParams(Object.entries(filters).filter(([,v])=>v));
    const data=await request(params.toString()?`?${params}`:'');
    if(data.workspace?.label)org=data.workspace.label;
    if(data.plan)plan=data.plan;
    if(Array.isArray(data.categories))categoriesKnown=data.categories;
    const sum=data.summary||{};
    const total=['draft','in_progress','completed','archived','cancelled'].reduce((n,k)=>n+Number(sum[k]||0),0);
    const statusBar=el('div',{className:'cgma-edoc-statusbar',attrs:{role:'group','aria-label':'상태별 보기'}},STATUS_BAR.map(([value,label])=>{
      const b=button('',()=>{filters={...filters,status:value};showList().catch(fail);},'cgma-edoc-chip');
      b.append(el('span',{text:label}),el('strong',{text:String(value?Number(sum[value]||0):total)}));
      b.setAttribute('aria-pressed',filters.status===value?'true':'false');
      return b;
    }));
    const yearNow=new Date().getFullYear();
    const yearSelect=el('select',{attrs:{'aria-label':'연도'}},[el('option',{text:'전체 연도',attrs:{value:''}}),...[0,1,2,3].map(i=>el('option',{text:`${yearNow-i}년`,attrs:{value:String(yearNow-i)}}))]);
    yearSelect.value=filters.year;
    const search=el('input',{attrs:{type:'search',placeholder:'제목·문서번호·분류 검색','aria-label':'검색'}});
    search.value=filters.q;
    const apply=()=>{filters={status:filters.status,year:yearSelect.value,q:search.value.trim()};showList().catch(fail);};
    yearSelect.addEventListener('change',apply);
    search.addEventListener('keydown',event=>{if(event.key==='Enter')apply();});
    const rows=(data.documents||[]).map(doc=>{
      const act=(text,fn,cls='')=>button(text,event=>{event.stopPropagation();fn();},`cgma-edoc-btn ${cls}`.trim());
      const tools=el('div',{className:'cgma-edoc-row-actions'},doc.removed?[act('되살리기',()=>shelve(doc,'restore'))]
        :[act('수정',()=>showDetail(doc.id,'',true).catch(fail)),act('삭제',()=>shelve(doc,'remove'),'danger')]);
      const tr=el('tr',{className:'cgma-edoc-row',attrs:{tabindex:'0','aria-label':`${doc.title} 자세히 보기`}},[
        el('td',{className:'cgma-edoc-serial',text:doc.serial_no==null?'':String(doc.serial_no)}),
        el('td',{className:'cgma-edoc-name',text:doc.source_url?`${doc.title} 🔗`:doc.title}),
        el('td',{className:'cgma-edoc-state'},[el('span',{className:'cgma-edoc-badge',text:statusText(doc),attrs:{'data-status':statusOf(doc)}})]),
        el('td',{className:'cgma-edoc-date',text:doc.doc_date?doc.doc_date.replaceAll('-','. ')+'.':kstDate(doc.created_at)}),
        el('td',{className:'cgma-edoc-tools'},[tools])]);
      const open=()=>showDetail(doc.id).catch(fail);
      tr.addEventListener('click',open);tr.addEventListener('keydown',event=>{if(event.key==='Enter'&&event.target===tr)open();});
      return tr;
    });
    // 이 사이트에서 꼭 서명받아 보관할 문서: 올해 완료 건수(0건이면 '필요'). 누르면 그 분류로 새 문서를 시작합니다.
    const required=Array.isArray(data.required)?data.required:[];
    const requiredBar=required.length?el('div',{className:'cgma-edoc-required',attrs:{role:'group','aria-label':'꼭 필요한 전자문서'}},[
      el('span',{className:'cgma-edoc-required-title',text:`꼭 필요한 문서 (${required[0].year}년)`}),
      ...required.map(item=>{
        const b=button('',()=>showForm(data,item.category),'cgma-edoc-chip');
        b.dataset.done=item.completed>0?'true':'false';
        b.title=`${item.label} — 누르면 이 분류로 새 전자문서를 만듭니다.`;
        b.append(el('span',{text:item.label}),el('strong',{text:item.completed>0?`완료 ${item.completed}건`:'필요'}));
        return b;
      })]):null;
    const planBar=planBarFor();
    body.replaceChildren(
      planBar,
      el('div',{className:'cgma-edoc-toolbar'},[button('+ 새 전자문서',()=>showForm(data),'cgma-edoc-btn primary'),button('일괄 등록',()=>showBulk(data)),el('span',{className:'cgma-edoc-spacer'}),yearSelect,search,button('검색',apply)]),
      statusBar,
      requiredBar,
      el('div',{className:'cgma-edoc-table-wrap'},[el('table',{className:'cgma-edoc-table cgma-edoc-list'},[
        el('thead',{},[el('tr',{},['연번','문서명','상태','문서일자','관리'].map(t=>el('th',{text:t})))]),
        el('tbody',{},rows.length?rows:[el('tr',{},[el('td',{className:'empty',text:filters.status||filters.q||filters.year?'조건에 맞는 문서가 없습니다.':'등록된 전자문서가 없습니다. ‘+ 새 전자문서’로 회의록·제안서 등을 올려 서명을 받거나 보관하세요.',attrs:{colspan:'5'}})])]),
      ])]));
    state('운영');
  }

  // ---------- new document ----------
  // ---------- 최고관리자: 모든 사이트 전자문서 현황 · 등급 설정 ----------
  async function showOverview(){
    state('전체 사이트 전자문서 현황 불러오는 중');
    const data=await request(WORKSPACE_API+'overview',{absolute:true});
    const sites=Array.isArray(data.sites)?data.sites:[];
    const t=data.totals||{};
    const rows=sites.map(site=>{
      const select=el('select',{attrs:{'aria-label':`${site.label} 구독 등급`}},[['free','무료(보관만)'],['premium','고급 구독(서명)']].map(([v,l])=>el('option',{text:l,attrs:{value:v}})));
      select.value=site.plan;
      select.addEventListener('change',async()=>{
        const label=select.value==='premium'?'고급 구독':'무료';
        if(!confirm(`${site.label}의 전자문서 등급을 '${label}'(으)로 바꿉니다.`)){select.value=site.plan;return;}
        try{await request(`${WORKSPACE_API}${encodeURIComponent(site.tenant)}/plan`,{absolute:true,method:'PUT',body:JSON.stringify({plan:select.value,note:'전체 현황에서 변경'})});await showOverview();}
        catch(error){select.value=site.plan;alert(error.message||'등급을 바꾸지 못했습니다.');}
      });
      const open=el('a',{className:'cgma-edoc-btn',text:'열기',attrs:{href:site.admin_path}});
      const req=`${site.required_done}/${site.required.length}`;
      const reqCell=el('td',{text:req});
      reqCell.title=site.required.map(r=>`${r.label}: ${r.completed>0?'완료 '+r.completed+'건':'필요'}`).join('\n');
      if(site.required.length&&site.required_done<site.required.length)reqCell.dataset.short='true';
      return el('tr',{},[
        el('td',{},[el('strong',{text:site.label}),el('br'),el('small',{text:site.tenant})]),
        el('td',{},[select]),
        el('td',{text:String(site.total)}),
        el('td',{text:String(site.status?.in_progress||0)}),
        el('td',{text:String(site.status?.completed||0)}),
        el('td',{text:String(site.status?.archived||0)}),
        reqCell,
        el('td',{text:site.last_doc_date||'-'}),
        el('td',{},[open])]);
    });
    body.replaceChildren(
      el('div',{className:'cgma-edoc-plan',attrs:{role:'note'}},[
        el('span',{className:'cgma-edoc-plan-badge',text:'최고관리자'}),
        el('span',{text:`사이트 ${t.sites||0}곳 · 고급 구독 ${t.premium||0}곳 · 문서 ${t.documents||0}건 · 서명 진행 ${t.in_progress||0}건${data.billing_enabled?'':' · 결제 연결 전(등급은 최고관리자가 지정)'}`}),
        button('이 사이트로 돌아가기',()=>showList().catch(fail),'cgma-edoc-plan-change')]),
      el('div',{className:'cgma-edoc-table-wrap'},[el('table',{className:'cgma-edoc-table cgma-edoc-overview'},[
        el('thead',{},[el('tr',{},['사이트','구독 등급','전체','서명 진행','서명 완료','보관',`꼭 필요한 문서(${data.year||''})`,'최근 문서일','관리'].map(h=>el('th',{text:h})))]),
        el('tbody',{},rows.length?rows:[el('tr',{},[el('td',{text:'사이트가 없습니다.',attrs:{colspan:'9'}})])])])]),
      el('p',{className:'cgma-edoc-intro',text:'등급을 바꾸면 그 사이트에 바로 적용됩니다. 무료로 내려도 이미 서명 요청을 보낸 문서는 끝까지 서명할 수 있습니다. 문서 내용·서명은 각 사이트 화면(열기)에서 같은 권한으로 관리합니다.'}));
    state('전체 사이트 전자문서 현황');
  }
  function planBarFor(){
    const children=[el('span',{className:'cgma-edoc-plan-badge',text:plan.label||(plan.can_sign?'고급 구독':'무료')})];
    children.push(el('span',{text:plan.can_sign?'순차 전자서명과 보관을 모두 쓸 수 있습니다.':'무료 등급: 서명 없이 문서를 보관할 수 있습니다. 순차 전자서명은 고급 구독 기능입니다.'}));
    if(plan.can_change){
      children.push(button('전체 사이트 현황',()=>showOverview().catch(fail),'cgma-edoc-plan-change'));
      const target=plan.id==='premium'?'free':'premium';
      children.push(button(target==='premium'?'고급 구독으로 지정':'무료로 변경',async()=>{
        const note=prompt(`${org||'이 사이트'}의 구독 등급을 '${target==='premium'?'고급 구독':'무료'}'(으)로 바꿉니다. 메모(선택):`,'');
        if(note===null)return;
        try{await request('/plan',{method:'PUT',body:JSON.stringify({plan:target,note})});await showList();}
        catch(error){alert(error.message||'등급을 바꾸지 못했습니다.');}
      },'cgma-edoc-plan-change'));
    }
    const bar=el('div',{className:'cgma-edoc-plan',attrs:{role:'note'}},children);
    bar.dataset.plan=plan.id;
    return bar;
  }
  function showForm(listData,presetCategory='',prefill=null){
    view('form');
    const categories=listData?.categories||['회의록','제안서·견적서','결의서','계약·협약','공문','회계·정산','기타'];
    const title=el('input',{attrs:{type:'text',maxlength:'120',required:'',placeholder:'예: 2026년 10월 정기회의 회의록'}});
    const category=el('select',{},categories.map(c=>el('option',{text:c,attrs:{value:c}})));
    if(presetCategory&&categories.includes(presetCategory))category.value=presetCategory;
    const summary=el('input',{attrs:{type:'text',maxlength:'500',placeholder:'(선택) 한 줄 요약'}});
    const modeSign=el('input',{attrs:{type:'radio',name:'cgmaEdocMode',value:'sign',checked:''}});
    const modeArchive=el('input',{attrs:{type:'radio',name:'cgmaEdocMode',value:'archive'}});
    const modeReview=el('input',{attrs:{type:'radio',name:'cgmaEdocMode',value:'review'}});
    const review=()=>modeReview.checked;
    const items=el('textarea',{attrs:{rows:'5',placeholder:'한 줄에 안건 하나씩\n제1호 …을 승인한다.'}});
    const itemBox=el('label',{className:'cgma-edoc-field',attrs:{hidden:''}},[el('span',{text:'의결할 안건 (한 줄에 하나, 20개까지)'}),items,el('small',{className:'cgma-edoc-hint',text:'검토자는 안건마다 찬성·반대·기권을 고릅니다. 기권을 뺀 과반 찬성이면 가결입니다.'})]);
    const docDate=el('input',{attrs:{type:'date','aria-label':'문서일자'}});
    const kindFile=el('input',{attrs:{type:'radio',name:'cgmaEdocKind',value:'file',checked:''}});
    const kindText=el('input',{attrs:{type:'radio',name:'cgmaEdocKind',value:'text'}});
    const kindLink=el('input',{attrs:{type:'radio',name:'cgmaEdocKind',value:'link'}});
    const link=el('input',{attrs:{type:'url',maxlength:'2000',inputmode:'url',placeholder:'https://docs.google.com/… 또는 https://drive.google.com/…','aria-label':'문서 링크'}});
    const file=el('input',{attrs:{type:'file',accept:FILE_ACCEPT}});
    const text=el('textarea',{attrs:{rows:'10',maxlength:'20000',placeholder:'회의록 등 문서 본문을 직접 입력합니다.'}});
    const fileLabel=el('span',{text:'원본 파일 (PDF·PNG·JPEG, 20MB 이하)'});
    const fileBox=el('label',{className:'cgma-edoc-field'},[fileLabel,file]);
    const textBox=el('label',{className:'cgma-edoc-field',attrs:{hidden:''}},[el('span',{text:'문서 본문'}),text]);
    const linkBox=el('label',{className:'cgma-edoc-field',attrs:{hidden:''}},[el('span',{text:'문서 링크 (구글 문서·스프레드시트·프레젠테이션·드라이브 파일, PDF 등 파일 주소)'}),link,
      el('small',{className:'cgma-edoc-hint',text:'링크의 문서를 사본(구글 문서는 PDF)으로 가져와 보관합니다. 구글 문서는 공유를 ‘링크가 있는 모든 사용자’로 해 두어야 가져올 수 있습니다.'})]);
    const syncKind=()=>{fileBox.hidden=!kindFile.checked;textBox.hidden=!kindText.checked;linkBox.hidden=!kindLink.checked;};
    kindFile.addEventListener('change',syncKind);kindText.addEventListener('change',syncKind);kindLink.addEventListener('change',syncKind);
    const signerList=el('ol',{className:'cgma-edoc-signers-edit'});
    const addSigner=(role='',name='',email='')=>{
      const roleInput=el('input',{attrs:{type:'text',maxlength:'30',value:role,placeholder:'직책','aria-label':'직책'}});
      const nameInput=el('input',{attrs:{type:'text',maxlength:'30',value:name,placeholder:'성명','aria-label':'성명'}});
      const li=el('li',{},[roleInput,nameInput]);
      const emailInput=el('input',{className:'cgma-edoc-email',attrs:{type:'text',inputmode:'email',maxlength:'160',value:email,placeholder:'본인 확인용 구글 이메일','aria-label':'본인 확인용 구글 이메일'}});
      emailInput.hidden=!review();
      li.append(button('←',()=>{if(li.previousElementSibling)signerList.insertBefore(li,li.previousElementSibling);}),
        button('→',()=>{if(li.nextElementSibling)signerList.insertBefore(li.nextElementSibling,li);}),
        button('삭제',()=>{if(signerList.children.length>1)li.remove();}),emailInput);
      signerList.append(li);
    };
    for(const role of listData?.default_roles||DEFAULT_ROLES)addSigner(role,'');
    const signerSection=el('div',{className:'cgma-edoc-signer-section'}),signerTitle=el('h3'),signerHint=el('p',{className:'cgma-edoc-hint'});
    const archive=()=>modeArchive.checked;
    let submit,saveDraft;
    const syncMode=()=>{signerSection.hidden=archive();file.setAttribute('accept',archive()?ARCHIVE_ACCEPT:FILE_ACCEPT);
      fileLabel.textContent=archive()?'원본 파일 (PDF·이미지·한글·워드·엑셀·파워포인트, 20MB 이하)':'원본 파일 (PDF·PNG·JPEG, 20MB 이하)';
      submit.textContent=archive()?'보관 등록':review()?'검토 요청 시작':'서명 요청 시작';saveDraft.hidden=archive();itemBox.hidden=!review();
      signerTitle.textContent=review()?'검토자 (순서 없이 각자 검토)':'서명자 (왼쪽부터 오른쪽 순서로 서명)';
      signerHint.textContent=review()?'요청을 시작하면 모든 검토자의 링크가 함께 열립니다. 검토자는 여기 적은 구글 계정으로 로그인해야 의결할 수 있습니다(두 개면 쉼표로 구분). 다른 사람의 의견은 모두 마칠 때까지 관리자에게도 보이지 않습니다.':'첫 번째 서명자부터 차례로 서명합니다. 앞 사람이 서명해야 다음 사람의 링크가 열립니다. 성명을 아직 모르면 비워 두고 ‘초안으로 저장’하세요.';
      const people=[...signerList.children].map(li=>[...li.querySelectorAll('input')].map(x=>x.value));
      if(review()&&people.every(([,n])=>!n)&&!people.some(([r])=>r==='홍보팀장')&&apiBase===API){signerList.replaceChildren();for(const role of REVIEW_ROLES)addSigner(role,'');}
      for(const input of signerList.querySelectorAll('.cgma-edoc-email'))input.hidden=!review();};
    const register=async startNow=>{
      const signers=[...signerList.children].map(li=>{const [r,n,m]=li.querySelectorAll('input');return {role_title:r.value.trim(),signer_name:n.value.trim(),...(review()?{email:m.value.trim()}:{})};});
      if(!title.value.trim())return setMessage('제목을 입력해 주세요.',true);
      if(!archive()&&signers.some(s=>!s.role_title))return setMessage('서명자의 직책을 입력해 주세요.',true);
      if(!archive()&&startNow&&signers.some(s=>!s.signer_name))return setMessage('서명 요청을 시작하려면 서명자 성명을 모두 입력해 주세요. 성명을 모르면 ‘초안으로 저장’하세요.',true);
      const isText=kindText.checked,isLink=kindLink.checked,agenda=items.value.split('\n').map(x=>x.trim()).filter(Boolean);
      if(review()&&(!agenda.length||agenda.length>20))return setMessage('의결할 안건을 한 줄에 하나씩 1~20개 적어 주세요.',true);
      if(isText&&!text.value.trim())return setMessage('문서 본문을 입력해 주세요.',true);
      if(isLink&&!isHttpsLink(link.value.trim()))return setMessage('https:// 로 시작하는 문서 링크를 입력해 주세요.',true);
      if(!isText&&!isLink&&!file.files?.[0])return setMessage('원본 파일을 선택해 주세요.',true);
      if(!isText&&!isLink&&file.files[0].size>20*1024*1024)return setMessage('파일은 20MB 이하만 올릴 수 있습니다.',true);
      submit.disabled=true;saveDraft.disabled=true;state('등록 중');
      let id='';
      try{
        const created=await request('',{method:'POST',body:JSON.stringify({title:title.value.trim(),category:category.value,summary:summary.value.trim(),
          content_kind:isText?'text':'file',body_text:isText?text.value:'',mode:archive()?'archive':review()?'review':'sign',items:review()?agenda:undefined,doc_date:docDate.value||'',
          source_url:isLink?link.value.trim():'',signers:archive()?[]:signers})});
        id=created.id;
        if(isLink){
          setMessage('링크에서 문서를 가져오는 중입니다…');
          try{await request(`/${id}/import`,{method:'POST',body:'{}'});}
          catch(error){
            if(!archive()||!confirm(`${error.message}\n\n문서 사본 없이 링크만 보관할까요? (나중에 링크 내용이 바뀌거나 지워질 수 있습니다)`))throw error;
            await request(`/${id}/import`,{method:'POST',body:JSON.stringify({link_only:true})});
          }
        }else if(!isText){
          setMessage('원본 파일을 올리는 중입니다…');
          const f=file.files[0];
          await request(`/${id}/file`,{method:'PUT',body:f,headers:{'content-type':f.type||'application/octet-stream','x-ekodi-file-name':encodeURIComponent(f.name)}});
        }
        if(archive()){await request(`/${id}/archive`,{method:'POST',body:'{}'});await showDetail(id,'보관 문서로 등록했습니다. 기록은 삭제·수정되지 않고 영구 보관됩니다.');}
        else if(startNow){await request(`/${id}/start`,{method:'POST',body:'{}'});await showDetail(id,review()?'검토 요청을 시작했습니다. ‘요청 문구 복사’로 검토자에게 한 번에 보내세요. 본인 검토도 본인 링크에서 해 주세요.':'서명 요청을 시작했습니다. ‘요청 문구 복사’로 서명자 모두에게 한 번에 보내세요. 순서는 자동으로 지켜집니다.');}
        else await showDetail(id,'초안으로 저장했습니다. 서명자 성명을 정한 뒤 ‘서명 요청 시작’을 누르세요.');
      }catch(error){
        submit.disabled=false;saveDraft.disabled=false;
        if(id){await showDetail(id).catch(()=>{});}
        fail(error);
      }
    };
    submit=button('서명 요청 시작',()=>register(true),'cgma-edoc-btn primary');
    saveDraft=button('초안으로 저장',()=>register(false));
    modeSign.addEventListener('change',syncMode);modeReview.addEventListener('change',syncMode);modeArchive.addEventListener('change',syncMode);
    if(!plan.can_sign){modeReview.disabled=true;modeSign.disabled=true;modeSign.checked=false;modeArchive.checked=true;}
    body.replaceChildren(el('div',{className:'cgma-edoc-form'},[
      el('h3',{text:'새 전자문서'}),
      el('label',{className:'cgma-edoc-field'},[el('span',{text:'제목'}),title]),
      el('label',{className:'cgma-edoc-field'},[el('span',{text:'분류'}),category]),
      el('label',{className:'cgma-edoc-field'},[el('span',{text:'요약'}),summary]),
      el('label',{className:'cgma-edoc-field'},[el('span',{text:'문서일자 (원문서 작성·의결일, 선택)'}),docDate]),
      el('fieldset',{className:'cgma-edoc-kind'},[el('legend',{text:'등록 목적'}),
        el('label',{},[modeSign,el('span',{text:plan.can_sign?' 서명 받기 (순차 전자서명)':' 서명 받기 (고급 구독 기능)'})]),el('label',{},[modeReview,el('span',{text:' 각자 검토하고 의결 (모두 마치면 공개)'})]),el('label',{},[modeArchive,el('span',{text:' 보관만 하기 (서명 없이 기록)'})])]),
      el('fieldset',{className:'cgma-edoc-kind'},[el('legend',{text:'문서 방식'}),
        el('label',{},[kindFile,el('span',{text:' 파일 올리기'})]),el('label',{},[kindLink,el('span',{text:' 링크로 등록'})]),el('label',{},[kindText,el('span',{text:' 본문 직접 입력'})])]),
      fileBox,linkBox,textBox,itemBox,
      signerSection,
      el('div',{className:'cgma-edoc-actions'},[button('목록으로',()=>showList().catch(fail)),saveDraft,submit]),
    ]));
    signerSection.append(signerTitle,signerHint,
      signerList,el('div',{className:'cgma-edoc-actions'},[button('+ 사람 추가',()=>addSigner())]));
    if(prefill){
      title.value=prefill.title;summary.value=prefill.summary;if(categories.includes(prefill.category))category.value=prefill.category;
      text.value=prefill.body;kindText.checked=true;items.value=prefill.items.join('\n');if(plan.can_sign)modeReview.checked=true;
      if(prefill.signers.length){signerList.replaceChildren();for(const [role,name,email] of prefill.signers)addSigner(role,name,email);}
      syncKind();
    }
    syncMode();
    setMessage(prefill?'문서가 채워졌습니다. 내용을 확인한 뒤 ‘검토 요청 시작’을 눌러 주세요.':'');
  }

  // ---------- bulk registration (여러 파일 한 번에) ----------
  // Select many files at once. An optional cgma-edocs-manifest.json in the same selection supplies exact
  // titles, categories, document dates and purpose per file; otherwise sensible defaults are proposed
  // (title from the file name, a leading YYMMDD/YYYYMMDD as the document date, 보관 as the purpose).
  function showBulk(listData){
    view('bulk');
    const categories=listData?.categories||['회의록','제안서·견적서','결의서','계약·협약','공문','회계·정산','기타'];
    const picker=el('input',{attrs:{type:'file',multiple:'',accept:ARCHIVE_ACCEPT+',.json'}});
    const linkArea=el('textarea',{attrs:{rows:'4',placeholder:'한 줄에 하나씩: 제목 | https://docs.google.com/…  (제목은 생략 가능)','aria-label':'문서 링크 목록'}});
    const tbody=el('tbody');
    const run=button('등록 시작',()=>start(),'cgma-edoc-btn primary');run.disabled=true;
    let items=[];
    const render=()=>{
      tbody.replaceChildren(...items.map((it,i)=>{
        const title=el('input',{attrs:{type:'text',maxlength:'120',value:it.title,'aria-label':'제목'}});title.addEventListener('input',()=>{it.title=title.value});
        const cat=el('select',{attrs:{'aria-label':'분류'}},categories.map(c=>el('option',{text:c,attrs:{value:c}})));cat.value=it.category;cat.addEventListener('change',()=>{it.category=cat.value});
        const date=el('input',{attrs:{type:'date',value:it.doc_date||'','aria-label':'문서일자'}});date.addEventListener('change',()=>{it.doc_date=date.value});
        const mode=el('select',{attrs:{'aria-label':'목적'}},[el('option',{text:'보관',attrs:{value:'archive'}}),el('option',{text:'서명(초안)',attrs:{value:'sign'}})]);mode.value=it.mode;mode.addEventListener('change',()=>{it.mode=mode.value});
        return el('tr',{},[el('td',{className:'cgma-edoc-serial',text:String(i+1)}),el('td',{text:it.file?it.file.name:'🔗 '+it.url}),el('td',{},[title]),el('td',{},[cat]),el('td',{},[date]),el('td',{},[mode]),el('td',{className:'cgma-edoc-bulk-state',text:it.state||''})]);
      }));
      run.disabled=!items.length;
    };
    const addLinks=()=>{
      const parsed=parseLinkLines(linkArea.value);
      const bad=parsed.filter(x=>x.error).length;
      for(const x of parsed.filter(x=>x.url)){
        if(items.some(it=>it.url===x.url))continue;
        items.push({url:x.url,title:(x.title||titleFromLink(x.url)).slice(0,120),category:'기타',doc_date:'',mode:'archive',summary:'',signers:null,state:''});
      }
      linkArea.value='';
      setMessage(bad?`https:// 로 시작하지 않는 ${bad}줄은 건너뛰었습니다.`:`${items.length}건을 확인했습니다. 제목·분류·문서일자를 확인한 뒤 ‘등록 시작’을 누르세요.`,bad>0);
      render();
    };
    picker.addEventListener('change',async()=>{
      const files=[...(picker.files||[])];
      const manifestFile=files.find(f=>/manifest.*\.json$/i.test(f.name));
      let manifest=[];
      if(manifestFile){try{manifest=JSON.parse(await manifestFile.text())?.documents||[]}catch{setMessage('목록 파일(manifest)을 읽지 못했습니다. 파일 이름 기준으로 채웁니다.',true)}}
      items=items.filter(it=>it.url).concat(files.filter(f=>f!==manifestFile).map(file=>{
        const m=manifest.find(x=>x?.file===file.name)||{};
        const base=file.name.replace(/\.[^.]+$/,'');
        const d=base.match(/^(\d{2}|\d{4})(\d{2})(\d{2})(?!\d)/);
        const guessed=d?`${d[1].length===2?'20'+d[1]:d[1]}-${d[2]}-${d[3]}`:'';
        return {file,title:String(m.title||base).slice(0,120),category:categories.includes(m.category)?m.category:'기타',doc_date:m.doc_date||guessed,
          mode:m.mode==='sign'?'sign':'archive',summary:String(m.summary||''),signers:Array.isArray(m.signers)?m.signers:null,state:''};
      }));
      setMessage(items.length?`${items.length}개 파일을 확인했습니다. 제목·분류·문서일자를 확인한 뒤 ‘등록 시작’을 누르세요.`:'');
      render();
    });
    const start=async()=>{
      run.disabled=true;picker.disabled=true;let ok=0;
      for(const it of items){
        if(it.state==='완료')continue;
        if(it.file&&it.file.size>20*1024*1024){it.state='20MB 초과';render();continue;}
        it.state='등록 중…';render();
        try{
          const signers=it.mode==='sign'?(it.signers||(listData?.default_roles||DEFAULT_ROLES).map(role_title=>({role_title,signer_name:''}))):[];
          if(!it.id){
            const created=await request('',{method:'POST',body:JSON.stringify({title:it.title.trim(),category:it.category,summary:it.summary,content_kind:'file',mode:it.mode,doc_date:it.doc_date||'',source_note:'일괄 등록',source_url:it.url||'',signers})});
            it.id=created.id;
          }
          let note='';
          if(it.url){
            try{await request(`/${it.id}/import`,{method:'POST',body:'{}'});}
            catch(error){
              // 보관 문서: a link that cannot be downloaded is still recorded as a link (사본 없음).
              if(it.mode!=='archive'||!['LINK_NOT_PUBLIC','LINK_NOT_A_FILE'].includes(error.code))throw error;
              await request(`/${it.id}/import`,{method:'POST',body:JSON.stringify({link_only:true})});note=' · 링크만(사본 없음)';
            }
          }else await request(`/${it.id}/file`,{method:'PUT',body:it.file,headers:{'content-type':it.file.type||'application/octet-stream','x-ekodi-file-name':encodeURIComponent(it.file.name)}});
          if(it.mode==='archive')await request(`/${it.id}/archive`,{method:'POST',body:'{}'});
          it.state=(it.mode==='archive'?'완료':'완료(초안)')+note;ok++;
        }catch(error){it.state='실패: '+(error?.message||'')}
        render();
      }
      picker.disabled=false;run.disabled=false;
      setMessage(`${ok}/${items.length}건을 등록했습니다.${ok<items.length?' 실패한 항목은 다시 ‘등록 시작’을 누르면 그 항목만 다시 시도합니다.':''}`,ok<items.length);
    };
    body.replaceChildren(el('div',{className:'cgma-edoc-form cgma-edoc-bulk'},[
      el('h3',{text:'일괄 등록'}),
      el('p',{className:'cgma-edoc-hint',text:'여러 파일을 한 번에 선택하거나 문서 링크를 붙여넣으세요(PDF·이미지·한글·워드·엑셀·파워포인트, 각 20MB 이하). 함께 받은 목록 파일(cgma-edocs-manifest.json)도 같이 선택하면 제목·분류·문서일자가 자동으로 채워집니다. ‘보관’은 서명 없이 영구 보관되고, ‘서명(초안)’은 서명자를 정한 뒤 서명 요청을 시작합니다.'}),
      el('label',{className:'cgma-edoc-field'},[el('span',{text:'파일 선택 (여러 개)'}),picker]),
      el('label',{className:'cgma-edoc-field'},[el('span',{text:'또는 문서 링크 붙여넣기 (구글 문서·드라이브 등, 한 줄에 하나)'}),linkArea]),
      el('div',{className:'cgma-edoc-actions'},[button('링크 추가',addLinks)]),
      el('div',{className:'cgma-edoc-table-wrap'},[el('table',{className:'cgma-edoc-table'},[
        el('thead',{},[el('tr',{},['연번','파일','제목','분류','문서일자','목적','결과'].map(t=>el('th',{text:t})))]),tbody])]),
      el('div',{className:'cgma-edoc-actions'},[button('목록으로',()=>showList().catch(fail)),run]),
    ]));
    setMessage('');
  }

  // ---------- detail ----------
  async function showDetail(id,flash='',edit=false){
    view('detail');state('불러오는 중');
    const data=await request(`/${id}`);
    const doc=data.document,signers=data.signers||[];
    const chain=el('ol',{className:'cgma-edoc-chain',attrs:{'aria-label':'서명 순서 (왼쪽부터)'}});
    for(const s of signers){
      const li=el('li',{attrs:{'data-status':s.status}},[
        el('span',{className:'step',text:doc.mode==='review'?'검토':`${s.seq}번째`}),el('strong',{text:s.role_title}),el('span',{text:s.signer_name}),s.email?el('small',{text:s.email}):null,
        el('small',{text:s.status==='signed'?`확인일 ${kstDate(s.signed_at)} · ${kst(s.signed_at)}`:doc.mode==='review'?'검토 중':SIGNER_STATUS[s.status]||s.status})]);
      if(s.status==='signed'&&s.signature?.length)li.append(strokesSvg(s.signature));
      if(s.link){
        const actions=el('div',{className:'cgma-edoc-link-actions'},[
          button('링크 복사',()=>copy(`[${org||'에코디'} 전자서명] ${doc.title}\n${s.role_title} ${s.signer_name} 님 서명 링크: ${s.link}`,`${s.role_title} 서명 링크`)),
          button('새 링크',async()=>{if(!confirm(`${s.role_title} ${s.signer_name} 님의 링크를 다시 발급할까요? 기존 링크는 더 이상 쓸 수 없습니다.`))return;try{await request(`/${doc.id}/signers/${s.seq}/reissue`,{method:'POST',body:'{}'});await showDetail(doc.id,'새 링크를 발급했습니다.');}catch(error){fail(error);}}),
        ]);
        if(s.link_expired)actions.prepend(el('em',{text:'링크 만료'}));
        li.append(actions);
      }
      chain.append(li);
    }
    const actions=el('div',{className:'cgma-edoc-actions cgma-edoc-head-actions'});
    if(doc.status==='in_progress'){
      actions.append(button('요청 문구 복사',()=>copy(signRequestText(doc,signers,org||'에코디'),'요청 문구'),'cgma-edoc-btn primary'),
        button('공유하기',()=>share(signRequestText(doc,signers,org||'에코디'),doc.title)));
    }
    const fileBlobUrl=async()=>{const response=await request(`/${doc.id}/file`,{raw:true});if(!response.ok)throw new Error('원본 파일을 열 수 없습니다.');return URL.createObjectURL(await response.blob());};
    // 원본 보기: PDF·이미지는 새 탭에서 바로 열고, 한글·오피스 파일은 내려받습니다.
    const viewable=/^(application\/pdf|image\/)/.test(doc.file_mime||'');
    if(doc.content_kind==='file'&&doc.file_name&&viewable)actions.append(button('원본 보기',async()=>{
      const tab=window.open('','_blank');
      try{const url=await fileBlobUrl();if(tab)tab.location.href=url;else window.location.assign(url);setTimeout(()=>URL.revokeObjectURL(url),300000);}
      catch(error){tab?.close();fail(error);}
    },'cgma-edoc-btn primary'));
    if(doc.content_kind==='file'&&doc.file_name)actions.append(button('내려받기',async()=>{
      try{const url=await fileBlobUrl();const a=el('a',{attrs:{href:url,download:doc.file_name}});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
      catch(error){fail(error);}
    }));
    if(doc.source_url&&isHttpsLink(doc.source_url))actions.append(el('a',{className:'cgma-edoc-btn',text:'원문 링크',attrs:{href:doc.source_url,target:'_blank',rel:'noopener noreferrer'}}));
    if(doc.status==='completed'&&doc.mode!=='archive')actions.append(button('서명 확인서 인쇄 · PDF 저장',()=>window.print(),'cgma-edoc-btn primary'));
    if(doc.removed)actions.append(button('되살리기',()=>shelve(doc,'restore'),'cgma-edoc-btn primary'));
    else{
      if(!edit)actions.append(button('수정',()=>showDetail(doc.id,'',true).catch(fail)));
      if(doc.archived&&doc.shelf_at)actions.append(button('보관 풀기',()=>shelve(doc,'restore')));
      else if(!doc.archived&&doc.status!=='in_progress')actions.append(button('보관으로 옮기기',()=>shelve(doc,'keep')));
      actions.append(button('삭제',()=>shelve(doc,'remove'),'cgma-edoc-btn danger'));
    }
    const open=!doc.removed&&!doc.archived;
    if(open&&['draft','in_progress'].includes(doc.status))actions.append(button('문서 취소',async()=>{
      const reason=window.prompt('취소 사유를 입력해 주세요. (기록은 삭제되지 않고 보존됩니다)');
      if(!reason||!reason.trim())return;
      try{await request(`/${doc.id}/cancel`,{method:'POST',body:JSON.stringify({reason:reason.trim()})});await showDetail(doc.id,'문서를 취소했습니다.');}catch(error){fail(error);}
    },'cgma-edoc-btn danger'));
    const nodes=[
      el('div',{className:'cgma-edoc-head'},[button('← 목록으로',()=>showList().catch(fail),'cgma-edoc-btn cgma-edoc-back'),el('h3',{text:doc.title}),el('span',{className:'cgma-edoc-badge',text:statusText(doc),attrs:{'data-status':statusOf(doc)}}),actions]),
      el('section',{className:'cgma-edoc-panel cgma-edoc-overview'},[el('dl',{className:'cgma-edoc-meta'},[el('dt',{text:'문서번호'}),el('dd',{text:doc.doc_no}),el('dt',{text:'분류'}),el('dd',{text:doc.category}),
        el('dt',{text:'등록 목적'}),el('dd',{text:doc.mode==='archive'?'보관 (서명 없이 기록)':doc.mode==='review'?'각자 검토 (모두 마치면 공개)':'순차 전자서명'}),
        doc.doc_date?el('dt',{text:'문서일자'}):null,doc.doc_date?el('dd',{text:doc.doc_date}):null,
        el('dt',{text:'등록'}),el('dd',{text:kst(doc.created_at)}),el('dt',{text:'완료'}),el('dd',{text:kst(doc.completed_at)||'-'}),
        el('dt',{text:'원본'}),el('dd',{text:doc.content_kind==='text'?'본문 직접 입력':(doc.file_name||(doc.source_url&&doc.content_sha256?'링크만 보관 (사본 없음)':'미등록'))}),
        doc.source_url?el('dt',{text:'원문 링크'}):null,
        doc.source_url&&isHttpsLink(doc.source_url)?el('dd',{},[el('a',{text:doc.source_url,attrs:{href:doc.source_url,target:'_blank',rel:'noopener noreferrer'}})]):null,
        el('dt',{text:'문서 지문'}),el('dd',{className:'cgma-edoc-hash',text:doc.content_sha256||'-'}),
        doc.shelf_at&&(doc.archived||doc.removed)?el('dt',{text:doc.removed?'삭제':'보관'}):null,doc.shelf_at&&(doc.archived||doc.removed)?el('dd',{text:`${kst(doc.shelf_at)} · ${doc.shelf_by}`}):null,
        doc.cancel_reason?el('dt',{text:'취소 사유'}):null,doc.cancel_reason?el('dd',{text:doc.cancel_reason}):null]),
        doc.summary?el('p',{className:'cgma-edoc-hint',text:doc.summary}):null]),
    ];
    if(edit&&!doc.removed)nodes.splice(1,0,editPanel(doc));
    if(open&&doc.status==='draft'){
      const isArchive=doc.mode==='archive';
      const file=el('input',{attrs:{type:'file',accept:isArchive?ARCHIVE_ACCEPT:FILE_ACCEPT}});
      const draft=el('div',{className:'cgma-edoc-draft'},[el('p',{className:'cgma-edoc-notice',text:isArchive?'아직 보관 확정 전입니다. 원본을 확인한 뒤 ‘보관 확정’을 누르세요.':'아직 서명 요청 전인 초안입니다. 서명자 성명을 정한 뒤 서명 요청을 시작하세요.'})]);
      const replace=el('details',{className:'cgma-edoc-replace'},[el('summary',{text:doc.content_sha256?'원본 바꾸기 (파일 또는 링크)':'원본 올리기 (파일 또는 링크)'})]);
      if(!doc.content_sha256)replace.open=true;
      const current=doc.file_name?`현재 원본: ${doc.file_name}`:(doc.source_url&&doc.content_sha256?'현재 원본: 링크만 보관 (사본 없음)':'아직 원본이 없습니다.');
      const source=el('section',{className:'cgma-edoc-panel'},[el('h4',{text:'원본'}),el('p',{className:'cgma-edoc-current',text:current}),replace]);
      if(doc.content_kind==='file'){draft.append(source);replace.append(el('div',{className:'cgma-edoc-inline'},[el('label',{className:'cgma-edoc-field'},[el('span',{text:'파일 선택'}),file]),
        button(doc.file_name?'바꾸기':'올리기',async()=>{const f=file.files?.[0];if(!f)return setMessage('파일을 선택해 주세요.',true);
          try{await request(`/${doc.id}/file`,{method:'PUT',body:f,headers:{'content-type':f.type||'application/octet-stream','x-ekodi-file-name':encodeURIComponent(f.name)}});await showDetail(doc.id,'원본을 올렸습니다.');}catch(error){fail(error);}})]));}
      if(doc.content_kind==='file'){
        const linkInput=el('input',{attrs:{type:'url',maxlength:'2000',value:doc.source_url||'',placeholder:'https://docs.google.com/…','aria-label':'문서 링크'}});
        const linkRow=el('div',{className:'cgma-edoc-inline'},[el('label',{className:'cgma-edoc-field'},[el('span',{text:'또는 링크에서 가져오기 (구글 문서는 PDF 사본)'}),linkInput]),
          button('가져오기',async()=>{const url=linkInput.value.trim();if(!isHttpsLink(url))return setMessage('https:// 로 시작하는 문서 링크를 입력해 주세요.',true);
            try{await request(`/${doc.id}/import`,{method:'POST',body:JSON.stringify({url})});await showDetail(doc.id,'링크의 문서를 원본으로 가져왔습니다.');}catch(error){fail(error);}})]);
        replace.append(linkRow);
        if(isArchive)linkRow.append(button('링크만 보관',async()=>{const url=linkInput.value.trim();if(!isHttpsLink(url))return setMessage('https:// 로 시작하는 문서 링크를 입력해 주세요.',true);
            try{await request(`/${doc.id}/import`,{method:'POST',body:JSON.stringify({url,link_only:true})});await showDetail(doc.id,'링크를 기록했습니다. ‘보관 확정’을 누르세요.');}catch(error){fail(error);}}));
      }
      if(isArchive){
        const finalize=button('보관 확정',async()=>{finalize.disabled=true;try{await request(`/${doc.id}/archive`,{method:'POST',body:'{}'});await showDetail(doc.id,'보관 문서로 확정했습니다.');}catch(error){finalize.disabled=false;fail(error);}},'cgma-edoc-btn primary');
        draft.append(el('div',{className:'cgma-edoc-actions'},[finalize]));
      }else{
        const plan=el('ol',{className:'cgma-edoc-signers-edit'});
        for(const s of signers){
          const role=el('input',{attrs:{type:'text',maxlength:'30',value:s.role_title,'aria-label':'직책'}});
          const name=el('input',{attrs:{type:'text',maxlength:'30',value:s.signer_name||'',placeholder:'성명','aria-label':'성명'}});
          const email=doc.mode==='review'?el('input',{className:'cgma-edoc-email',attrs:{type:'text',inputmode:'email',maxlength:'160',value:s.email||'',placeholder:'본인 확인용 구글 이메일','aria-label':'본인 확인용 구글 이메일'}}):null;
          plan.append(el('li',{},[el('span',{className:'step',text:doc.mode==='review'?'검토자':`${s.seq}번째`}),role,name,email]));
        }
        const savePlan=button('서명자 저장',async()=>{
          const list=[...plan.children].map(li=>{const [r,n,m]=li.querySelectorAll('input');return {role_title:r.value.trim(),signer_name:n.value.trim(),...(m?{email:m.value.trim()}:{})};});
          try{await request(`/${doc.id}/signers`,{method:'PUT',body:JSON.stringify({signers:list})});await showDetail(doc.id,'서명자를 저장했습니다.');}catch(error){fail(error);}
        });
        const start=button(doc.mode==='review'?'검토 요청 시작':'서명 요청 시작',async()=>{start.disabled=true;try{await request(`/${doc.id}/start`,{method:'POST',body:'{}'});await showDetail(doc.id,doc.mode==='review'?'검토 요청을 시작했습니다.':'서명 요청을 시작했습니다.');}catch(error){start.disabled=false;fail(error);}},'cgma-edoc-btn primary');
        draft.append(el('section',{className:'cgma-edoc-panel'},[el('h4',{text:doc.mode==='review'?'검토자와 본인 확인용 구글 이메일':'서명자 (왼쪽부터 순서대로)'}),plan,el('div',{className:'cgma-edoc-actions'},[savePlan,start])]));
      }
      // Wide screens: document facts on the left, the work still to do on the right.
      const at=nodes.length-1;nodes[at]=el('div',{className:'cgma-edoc-detail-grid'},[nodes[at],draft]);
    }
    if(doc.content_kind==='text')nodes.push(el('details',{className:'cgma-edoc-text'},[el('summary',{text:'문서 본문 보기'}),el('pre',{text:doc.body_text})]));
    if(data.review){
      const r=data.review;
      nodes.push(el('section',{className:'cgma-edoc-panel'},[el('h4',{text:r.results?'검토 결과':`검토 안건 (${r.done}/${r.total}명 완료)`}),
        el('ol',{},r.results?r.results.map(x=>el('li',{},[el('span',{text:x.text+' '}),el('strong',{text:x.passed?'가결':'부결'}),el('span',{text:` (찬성 ${x.yes}, 반대 ${x.no}, 기권 ${x.abstain})`})])):r.items.map(x=>el('li',{text:x}))),
        r.reviews?el('ul',{},r.reviews.map(x=>el('li',{},[el('strong',{text:`${x.role_title} ${x.signer_name}: `}),el('span',{text:x.answers.map((a,i)=>`${i+1}. ${ANSWER[a]}`).join(' · ')+(x.opinion?` / 의견: ${x.opinion}`:'')})]))):el('p',{className:'cgma-edoc-hint',text:'의견과 찬반 수는 모두 마친 뒤에 보입니다.'})]));
    }
    // A draft's order is edited in its 서명자 panel; the live chain matters once signing has started.
    if(doc.mode!=='archive'&&doc.status!=='draft')nodes.push(el('h3',{text:doc.mode==='review'?'검토 현황':'서명 순서 (왼쪽부터 오른쪽)'}),chain);
    if(doc.status==='completed'&&doc.mode!=='archive'){
      const grid=el('div',{className:'cgma-edoc-cert-grid'});
      for(const s of signers)grid.append(el('div',{},[el('strong',{text:`${s.seq}. ${s.role_title}`}),el('span',{text:` ${s.signed_name||s.signer_name}`}),
        s.signature?.length?strokesSvg(s.signature):null,el('small',{text:`확인일: ${kstDate(s.signed_at)}`})]));
      nodes.push(el('section',{className:'cgma-edoc-cert'},[el('h3',{text:'서명 확인서'}),
        el('p',{text:`${org||'에코디'} ${doc.doc_no} 「${doc.title}」 (${doc.category})`}),
        el('p',{text:`${kst(doc.completed_at)}에 ${doc.mode==='review'?`검토자 ${signers.length}명의 검토와 서명이`:`서명자 ${signers.length}명의 순차 서명(왼쪽부터)이`} 모두 완료되었습니다.`}),
        grid,el('p',{className:'cgma-edoc-hash',text:`문서 지문(SHA-256): ${doc.content_sha256}`}),
        el('p',{className:'cgma-edoc-hint',text:`이력 무결성: ${data.chain_valid?'정상(해시 체인 일치)':'확인 필요'}`})]));
    }
    const events=el('ol',{className:'cgma-edoc-events'},(data.events||[]).map(e=>el('li',{},[
      el('time',{text:kst(e.created_at)}),el('strong',{text:ACTION[e.action]||e.action}),
      el('span',{text:e.action==='signed'?`${e.detail?.role_title||''} ${e.detail?.signed_name||''}`:e.action==='cancelled'?String(e.detail?.reason||''):e.actor.replace(/^admin:/,'')})])));
    nodes.push(el('details',{className:'cgma-edoc-history'},[el('summary',{text:`처리 이력 (${(data.events||[]).length}건 · 무결성 ${data.chain_valid?'정상':'확인 필요'})`}),events]));
    body.replaceChildren(el('div',{className:'cgma-edoc-detail'},nodes));
    setMessage(flash);state('운영');
  }

  function fail(error){setMessage(error?.message||'처리하지 못했습니다.',true);state('확인 필요');}

  root.replaceChildren(el('div',{className:'cgma-edoc'},[
    intro=el('p',{className:'cgma-edoc-intro',text:'꼭 필요한 문서를 파일·링크로 올려 순서대로(왼쪽부터) 서명받거나, 서명 없이 영구 보관합니다.'}),
    status,body]));
  try{
    await showList();
    // 상인회 마이페이지는 이 화면을 같은 출처 프레임으로 연다. 그때는 바깥 주소의 # 를 읽는다.
    let host=window;try{if(window.parent!==window&&window.parent.location.origin===location.origin)host=window.parent;}catch{}
    const prefill=await prefillFromHash(host.location.hash);
    if(prefill){host.history.replaceState(null,'',host.location.pathname+host.location.search);showForm({default_roles:[...REVIEW_ROLES]},'',prefill);}
  }catch(error){fail(error);}
  return {refresh:()=>showList().catch(fail),dispose(){cardsWatch?.disconnect();summaryRoot.hidden=false;}};
}
