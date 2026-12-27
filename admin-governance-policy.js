// Read-only platform governance viewer (헌법·운영정책). Authorization and canonical data are server-owned:
// the menu appears only after /api/control/governance-policy answers 200 for a super_admin session.
// Nothing here can approve, edit or forge records; unknown values are shown as "확인필요".
const SECTION='governance-policy', ID='ekodiGovernancePolicy';
const TABS={overview:'전체 현황',constitution:'에코디헌법',regulations:'공통 규정',guidelines:'공통 지침',principles:'운영원칙',subscriptions:'구독권 정책',sites:'사이트별 적용 현황',collaboration:'AI 협업',approvals:'승인 관리',changes:'개정이력'};
const LEGACY_TABS={changes:'changes',collaboration:'collaboration'};
const KINDS={free:'기본 무료권',feature_addon:'기능 선택권',light:'라이트 구독권',standard:'스탠더드 구독권',pro:'프로 구독권',automation:'AI 자동화 구독권',time_pass:'일일·주간·월간·연간 이용권',usage_pass:'사용량 기반 이용권',optional_bundle:'복수 서비스 선택형 통합 구독권',organization:'가족·팀·기관·단체 구독권',public_interest_support:'공익·교육·선교·봉사 지원 이용권'};
const AREAS={domain:'도메인·주소',identity:'통합 인증',security:'보안',data:'데이터',ai:'AI',providers:'공급자 독립',architecture:'아키텍처',deployment:'배포',change:'변경 통제','change-control':'변경 통제',membership:'통합회원',admin:'관리자',billing:'결제·구독',ui:'화면·UI'};
const STATUS={active:'시행',approved:'승인',accepted:'채택',superseded:'대체됨',draft:'초안',proposed:'제안',pending_review:'검토 중',pending_approval:'승인 대기',retired:'폐기',mandatory:'의무',live:'운영',beta:'베타',preparing:'준비',planned:'계획'};
const RULES={allVerifiedEkodiLoginMethodsEqual:'모든 에코디ID 로그인 방식을 동등하게 인정',allCurrentAndFuturePublicServicesInherit:'현재·미래 공개 서비스 자동 상속',meaningfulCoreFunctionsFree:'실질적 기본 기능 무료',guestPublicAccessPreserved:'비로그인 공개 이용 보장',siteSpecificOptionalAffordableSubscriptions:'사이트별 선택형 저가 구독',duplicateCapabilityChargesForbidden:'동일 기능 중복 결제 금지',siteAiProposalRequired:'사이트 AI 제안 필수',centralAiReviewRequired:'중앙 AI 검토 필수',ownerApprovalForNewPaidPlansPriceIncreasesFreeReductionsAndSovereignChanges:'신규 유료화·인상·무료 축소는 최고관리자 승인',explicitUserConsentBeforeCharge:'결제 전 명시적 동의',cancelRetainsFreeAndOwnDataAccess:'해지 후 무료 기능·본인 데이터 접근 유지',serverSideAuthorizationAndTenantIsolation:'서버 측 권한 검증·조직 데이터 격리',transparentFairUsageAndThirdPartyCosts:'공정 사용 한도·외부 비용 투명 공개',productionVerificationRequired:'실서비스 검증 필수'};
const SECTIONS={principles:'기본 원칙',architectureModel:'아키텍처 모델',systemBoundaries:'시스템 경계',publicNamespaces:'공개 주소 체계',domainPolicy:'도메인 정책',dataSovereignty:'데이터 주권',providerPolicy:'공급자 정책',securityPolicy:'보안 정책',changeControl:'변경 통제',evolutionPolicy:'진화 정책',universalFreeIdentityPolicy:'보편적 무료 에코디ID',universalAffordableServicePolicy:'보편적 무료 이용·저가 구독 헌법(3A-2)',workspaceRoutingPolicy:'워크스페이스 주소 정책',parallelDevelopmentPolicy:'병렬 개발 정책'};
const NEED='확인필요';
const VERDICT={changes_required:'수정 필요',needs_data:'자료 보완 필요',ready_for_owner_approval:'최고관리자 승인 대기'};
const SEVERITY={blocking:'차단',needs_data:'자료 필요',advisory:'권고'};
const OWNER={pending:'승인 전',approved:'승인'};
const ko=(m,k)=>m[k]||k;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n;};
const STYLE=`#${ID} .gp-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 14px}#${ID} .gp-tabs button{border:1px solid #d6dde6;background:#fff;border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer}#${ID} .gp-tabs button.active{background:#16324f;color:#fff;border-color:#16324f}#${ID} .gp-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:8px 0 16px}#${ID} .gp-card{border:1px solid #e1e7ee;border-radius:10px;padding:12px;background:#fbfcfd}#${ID} .gp-card b{display:block;font-size:22px;margin-top:4px}#${ID} .gp-card small{color:#5b6b7c}#${ID} table{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 16px}#${ID} th,#${ID} td{border-bottom:1px solid #e8edf2;padding:7px 6px;text-align:left;vertical-align:top}#${ID} th{background:#f4f7fa;font-weight:600}#${ID} .gp-scroll{overflow-x:auto}#${ID} .gp-need{color:#a15c00}#${ID} .gp-warn{background:#fff6e5;border:1px solid #f1d39b;border-radius:8px;padding:8px 10px;margin:8px 0}#${ID} pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;border:1px solid #d9e2ec;padding:10px;border-radius:8px}@media(max-width:640px){#${ID} .gp-tabs{flex-wrap:nowrap;overflow-x:auto}#${ID} .gp-tabs button{flex:0 0 auto}}`;

if(typeof document!=='undefined'&&!document.getElementById(ID)){
  const content=document.querySelector('.content'),nav=document.querySelector('.sidebar nav');
  if(content&&nav){
    const style=el('style');style.textContent=STYLE;document.head.append(style);
    const panel=el('section');panel.id=ID;panel.className='section hidden-panel';panel.dataset.panel=SECTION;panel.hidden=true;
    const heading=el('h2','에코디 헌법·운영정책'),meta=el('p','승인된 운영 정책을 조회합니다.'),tabs=el('nav','',  'gp-tabs'),body=el('div'),refresh=el('button','최신 정책 확인');
    refresh.type='button';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','정책 세부 항목');body.setAttribute('role','tabpanel');body.setAttribute('aria-live','polite');body.style.minWidth='0';
    panel.append(heading,meta,refresh,tabs,body);content.append(panel);
    let data=null,authorized=false,busy=false,active='overview',lastOk=0,stale=false;
    const pathTab=()=>{const t=location.pathname.split('/').filter(Boolean)[3];return Object.hasOwn(TABS,t)?t:'overview'};
    const h3=t=>body.append(el('h3',t));
    const p=(t,cls)=>body.append(el('p',t,cls));
    const cards=items=>{const g=el('div','','gp-cards');for(const [label,value,note] of items){const c=el('div','','gp-card');c.append(el('small',label));const b=el('b',value==null?NEED:value);if(value==null)b.className='gp-need';c.append(b);if(note)c.append(el('small',note));g.append(c);}body.append(g);};
    const table=(heads,rows)=>{const w=el('div','','gp-scroll'),t=el('table'),hr=el('tr');for(const h of heads)hr.append(el('th',h));const th=el('thead');th.append(hr);const tb=el('tbody');for(const r of rows){const tr=el('tr');for(const v of r){const td=el('td');if(v instanceof Node)td.append(v);else{td.textContent=v==null||v===''?NEED:String(v);if(v==null||v==='')td.className='gp-need';}tr.append(td);}tb.append(tr);}t.append(th,tb);w.append(t);body.append(w);};
    const raw=(title,value)=>{const d=el('details'),s=el('summary',title+' · 원문 보기');d.append(s,el('pre',JSON.stringify(value??null,null,2)));body.append(d);};
    const ul=values=>{const u=el('ul');for(const v of values||[])u.append(el('li',v));body.append(u);};
    const link=(t,href)=>{const a=el('a',t);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;};
    const proposals=()=>{const list=data.subscriptionProposals||[];h3(`사이트별 구독권 제안 ${list.length}건`);
      if(!list.length){p('등록된 제안이 없습니다.','gp-need');return;}
      for(const {proposal:x,review:r,ownerApproval:a} of list){
        body.append(el('h4',`${x.serviceName} · ${ko(VERDICT,r.verdict)} · ${ko(OWNER,a)}`));
        table(['요금제','월 요금','개설비','월 수정','제공 범위'],(x.plans||[]).map(q=>[q.name,q.monthly!=null?q.monthly.toLocaleString('ko-KR')+'원':null,q.setup!=null?q.setup.toLocaleString('ko-KR')+'원':null,q.monthlyEdits!=null?q.monthlyEdits+'회':null,q.scope]));
        table(['구분','중앙 AI 검토 결과'],(r.findings||[]).map(f=>[ko(SEVERITY,f.severity),f.message]));
        raw('제안 원문',x);
      }};
    const yes=v=>v===true?'예':v===false?'아니오':null;

    const views={
      overview(){const o=data.overview||{},c=o.counts||{},s=o.services||{};
        cards([['현재 헌법 버전','v'+data.version],['시행일',data.effectiveDate],['헌법 조항(영역)',c.constitutionSections],['공통 규정',c.regulations,`시행 ${c.activeRegulations??NEED}`],['정책 위계 단계',c.guidelineLayers],['운영원칙',c.principles],['적용 대상 서비스',s.total,`공개 ${s.public??NEED}`],['헌법 자동 상속',s.inherited],['실운영 검증 서비스',s.productionVerified],['사이트 AI 신규 제안',o.siteAiProposals,'시범: 홈페이지 구독'],['중앙 AI 검토',o.centralReview?`수정 필요 ${o.centralReview.changesRequired} · 승인 대기 ${o.centralReview.readyForOwner}`:null,o.centralReview?`검토 ${o.centralReview.reviewed}건`:null],['최고관리자 승인 대기',o.pendingApprovals],['개정 기록',c.amendments],['마지막 동기화',lastOk?new Date(lastOk).toLocaleString('ko-KR'):null,stale?'⚠ 오래된 정책 표시 중':'60초 자동 재확인']]);
        if(o.defects?.length){const w=el('div','','gp-warn');w.textContent='정책 충돌·미적용 항목: '+o.defects.map(d=>d.file+' ('+(d.defect==='invalid-utf8'?'문자 인코딩 손상':d.defect)+')').join(', ');body.append(w);}
        else p('정책 충돌·미적용 항목: 감지된 항목 없음');
        p('서비스별 헌법 준수는 정책 등록만으로 확정되지 않으며, 실운영 검증 증거가 있는 경우에만 검증됨으로 표시합니다.');
        h3('최근 변경 기록');table(['일자','버전','상태','요약'],(o.recentChanges||[]).map(e=>[e.date,e.version,ko(STATUS,e.status),e.summary]));},
      constitution(){const c=data.constitution||{};
        p(`에코디 플랫폼 헌법 v${data.version} · 시행 ${data.effectiveDate} · 상태 ${ko(STATUS,c.status)}`);
        p('영문 헌법 원문(CONSTITUTION.md)이 공식 원본이며, 아래는 기계 판독형 헌법(constitution.json)의 한국어 안내입니다.');
        body.append(link('영문 헌법 원문 열기','https://github.com/topmaster-joseph/ekodi-platform/blob/main/CONSTITUTION.md'));
        const keys=Object.keys(c).filter(k=>c[k]&&typeof c[k]==='object');
        table(['영역','구분','항목 수'],keys.map(k=>[ko(SECTIONS,k),k,Array.isArray(c[k])?c[k].length:Object.keys(c[k]).length]));
        for(const k of keys.filter(k=>SECTIONS[k]))raw(ko(SECTIONS,k),c[k]);},
      regulations(){const r=data.registry||{};p('헌법 하위의 공통 규정입니다. 각 규정은 상위 헌법 조항(근거 경로)에 연결됩니다.');
        table(['정책 ID','규정명','분야','상태','상위 근거','영향 범위'],(r.rules||[]).map(x=>[x.id,x.title,ko(AREAS,x.area),ko(STATUS,x.status),x.sourcePointer,(x.impactPaths||[]).length+'개 파일']));
        for(const x of r.rules||[])raw(x.id+' '+(x.title||''),x);},
      guidelines(){h3('정책 위계');table(['순위','단계','원본'],(data.registry?.precedence||[]).map(x=>[x.rank,x.label,x.source]));
        p('에코디헌법 → 공통 규정 → 공통 지침 → 운영원칙 → 사이트별 세부 정책 → 실행·검증. 상위와 충돌하면 상위가 우선합니다.');
        h3('통합회원 지침');const m=data.membership||{};table(['항목','내용'],[['기본 이용권 범위',m.defaultEntitlement?.scope],['기본 등급',m.defaultEntitlement?.tier],['유료 플랜 범위',m.paidPlans?.scope],['전 서비스 공통 유료 등급',yes(m.paidPlans?.sharedPaidTierAcrossAllServices)],['서비스별 독립 가입·해지',yes(m.paidPlans?.upgradeIndependently)]]);raw('통합회원 지침',m);},
      principles(){p(`운영원칙 ${(data.principles||[]).length}개`);ul(data.principles);raw('변경 통제',data.constitution?.changeControl);},
      subscriptions(){const s=data.subscription;if(!s){p('구독권 정책 등록 전',"gp-need");return;}
        p(`정책 ${s.id} · 적용 범위: 현재·미래 모든 1차 공개 서비스 · 제안 ${s.proposalOwner==='site_ai'?'사이트 AI':s.proposalOwner} → 검토 ${s.reviewOwner==='ekodi_ai_orchestrator'?'에코디 중앙 AI':s.reviewOwner} → 최종 ${s.finalAuthority==='ekodi_platform_super_administrator'?'최고관리자':s.finalAuthority}`);
        h3('허용 구독권 유형');table(['구독권','코드'],(s.subscriptionPortfolio?.allowedKinds||[]).map(k=>[ko(KINDS,k),k]));
        h3('필수 규칙');table(['규칙','적용'],Object.entries(s.rules||{}).map(([k,v])=>[ko(RULES,k),yes(v)]));
        h3('사이트 AI 제안 필수 항목');ul(s.proposalRequiredFields);
        p('모든 사이트에 같은 가격·유형을 강제하지 않습니다. 실제 가격과 결제 활성화는 별도 승인·검증 대상입니다.');
        proposals();raw('구독권 정책',s);},
      sites(){const list=data.services||[];p(`서비스 레지스트리 기준 ${list.length}개. 새 서비스는 레지스트리 등록 시 자동으로 추가·상속됩니다.`);
        table(['서비스','운영 링크','상태','공개','헌법 상속','기본 무료','구독권','중앙 AI 검토','최고관리자 승인','실운영 검증'],list.map(s=>[s.name,s.url?link(s.url.replace(/^https?:\/\//,''),s.url):null,ko(STATUS,s.status),yes(s.public),yes(s.constitutionInherited),s.freeTier,s.subscriptions,s.centralReview?ko(VERDICT,s.centralReview):null,s.ownerApproval?ko(OWNER,s.ownerApproval):null,s.productionVerified?'검증됨':'미검증']));},
      collaboration(){const s=data.subscription||{};
        table(['주체','역할','조회 범위'],[['사이트 AI','사이트 분석·무료 기능 점검·구독권 제안','공통 정책 요약(버전·위계·원칙·구독권 규칙)만 · 다른 사이트 데이터 불가'],['에코디 중앙 AI','재사용·비용·중복·충돌·헌법 검토','공통 정책 요약 · 권한 확대 불가'],['최고관리자','중요 변경 승인','전체 정책·개정·승인 기록']]);
        p('AI는 자신의 권한을 확대하거나 승인 기록을 생성·위조할 수 없습니다. 승인은 보호된 변경 통제(owner 승인 라벨·보호 병합)로만 기록됩니다.');
        h3('공통 제안 필수 항목');ul(s.proposalRequiredFields);},
      approvals(){const e=(data.amendments?.entries||[]);const pend=e.filter(x=>['draft','proposed','pending','pending_review','pending_approval','review'].includes(x.status));
        p('이 화면은 승인 기록을 조회만 합니다. 승인·반려는 기존 최고관리자 보호 승인 절차에서만 이루어집니다.');
        h3(`승인 대기 ${pend.length}건`);if(pend.length)table(['일자','정책','상태','요약'],pend.map(x=>[x.date,x.id,ko(STATUS,x.status),x.summary]));else p('대기 중인 개정안이 없습니다.');
        const subs=data.subscriptionProposals||[];h3(`구독권 제안 ${subs.length}건`);
        if(subs.length)table(['서비스','중앙 AI 판정','차단','자료 필요','최고관리자'],subs.map(x=>[x.proposal.serviceName,ko(VERDICT,x.review.verdict),x.review.blocking,x.review.needsData,ko(OWNER,x.ownerApproval)]));
        p('중앙 AI 판정이 "최고관리자 승인 대기"가 된 제안만 보호 승인 절차로 올라갑니다. 이 화면에서는 승인하지 않습니다.');
        h3('최근 승인 기록');table(['승인일','정책','등급','승인자','과제','근거'],e.filter(x=>x.status==='approved').slice(-12).reverse().map(x=>[x.date,x.id,x.changeClass,x.approvedBy,x.taskId?'#'+x.taskId:null,x.approvalBasis]));},
      changes(){const a=data.amendments||{};p(`전체 개정 기록 ${a.count??NEED}건 · 현재 v${data.version} (${data.effectiveDate})`);
        table(['일자','버전','상태','등급','요약','롤백'],(a.entries||[]).slice().reverse().map(x=>x.defect?[x.file.slice(0,10),null,'⚠ '+(x.defect==='invalid-utf8'?'인코딩 손상':x.defect),null,x.file,null]:[x.date,x.version,ko(STATUS,x.status),x.changeClass,x.summary,x.rollback]));},
    };
    function render(){
      for(const b of tabs.children){const on=b.dataset.tab===active;b.setAttribute('aria-selected',String(on));b.classList.toggle('active',on);}
      body.replaceChildren();
      if(!data){p('최신 승인 정책을 불러오지 못했습니다.',"gp-need");return;}
      if(stale){const w=el('div','','gp-warn');w.textContent='⚠ 동기화 실패: 마지막으로 검증된 정책을 표시 중이며 자동 재시도합니다.';body.append(w);}
      views[active]();
    }
    function select(t,write){active=Object.hasOwn(TABS,t)?t:(LEGACY_TABS[t]||'overview');if(write)history.replaceState(history.state,'','/admin/home/'+SECTION+'/'+active);render();}
    for(const [key,label] of Object.entries(TABS)){const b=el('button',label);b.type='button';b.dataset.tab=key;b.setAttribute('role','tab');b.addEventListener('click',()=>select(key,true));tabs.append(b);}
    function deny(){authorized=false;data=null;nav.querySelector('[data-section="'+SECTION+'"]')?.remove();panel.hidden=true;panel.classList.add('hidden-panel');body.replaceChildren();window.dispatchEvent(new Event('ekodi-nav-changed'));}
    async function load(){
      if(busy)return;busy=true;
      try{
        const token=sessionStorage.getItem('ekodi-auth-token')||'';
        const response=await fetch('/api/control/governance-policy',{headers:token?{authorization:'Bearer '+token}:{},cache:'no-store',credentials:'same-origin'});
        if(response.status===401||response.status===403){deny();return;}
        if(!response.ok)throw new Error('HTTP '+response.status);
        data=await response.json();authorized=true;stale=false;lastOk=Date.now();
        meta.textContent='헌법 v'+data.version+' · 시행 '+data.effectiveDate+' · 배포 원본 읽기 전용 · 동기화 '+new Date(lastOk).toLocaleTimeString('ko-KR');
        let b=nav.querySelector('[data-section="'+SECTION+'"]');
        if(!b){b=el('button');b.type='button';b.className='nav';b.dataset.section=SECTION;b.append(document.createTextNode('§ '),el('span','헌법·운영정책'));nav.prepend(b);window.dispatchEvent(new Event('ekodi-nav-changed'));}
        select(pathTab(),false);
      }catch(e){stale=!!data;meta.textContent=data?'동기화 실패 · 마지막 검증 정책 유지 중 (자동 재시도)':'정책 조회 실패: 최신 여부를 확인할 수 없습니다.';if(authorized)render();}
      finally{busy=false;}
    }
    refresh.addEventListener('click',load);
    window.addEventListener('ekodi-admin-section-changed',e=>{if(e.detail?.section===SECTION)void load();});
    window.addEventListener('ekodi-admin-context-changed',e=>{if(e.detail?.context?.type!=='platform')deny();else void load();});
    window.addEventListener('popstate',()=>{if(location.pathname.includes('/'+SECTION))select(pathTab(),false);});
    window.addEventListener('focus',()=>{if(location.pathname.includes('/'+SECTION))void load();});
    // Deploy-driven freshness: the policy is bundled with each release, so a 60s no-store re-check picks up
    // newly deployed versions; failures keep the last verified policy and flag it as stale.
    setInterval(()=>{if(authorized&&document.visibilityState==='visible'&&location.pathname.includes('/'+SECTION))void load();},60000);
    void load();
  }
}
