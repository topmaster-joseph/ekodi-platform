// Read-only platform governance viewer. Authorization and canonical data are server-owned.
const SECTION='governance-policy', ID='ekodiGovernancePolicy';
const TABS={constitution:'헌법',regulations:'규정',guidelines:'지침',principles:'운영원칙',subscriptions:'구독권',changes:'개정이력',collaboration:'AI 협업'};
const LABELS={free:'기본 무료권',feature_addon:'기능 선택권',light:'라이트',standard:'스탠더드',pro:'프로',automation:'자동화',time_pass:'기간형',usage_pass:'사용량',optional_bundle:'통합 구독',organization:'기관·단체',public_interest_support:'공익 지원'};
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);return n;};
if(typeof document!=='undefined'&&!document.getElementById(ID)){
  const content=document.querySelector('.content'),nav=document.querySelector('.sidebar nav');
  if(content&&nav){
    const panel=el('section');panel.id=ID;panel.className='section hidden-panel';panel.dataset.panel=SECTION;panel.hidden=true;
    const heading=el('h2','에코디 헌법·운영정책'),meta=el('p','승인된 운영 정책을 조회합니다.'),tabs=el('nav'),body=el('div'),refresh=el('button','최신 정책 확인');
    refresh.type='button';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','정책 세부 항목');body.setAttribute('role','tabpanel');body.setAttribute('aria-live','polite');tabs.style.cssText='display:flex;flex-wrap:wrap;gap:6px;margin:12px 0';body.style.cssText='min-width:0;overflow-wrap:anywhere';
    panel.append(heading,meta,refresh,tabs,body);content.append(panel);
    let data=null,authorized=false,busy=false,active='constitution';
    const pathTab=()=>{const parts=location.pathname.split('/').filter(Boolean);const t=parts[3];return Object.hasOwn(TABS,t)?t:'constitution'};
    const source=(title,path)=>{const a=el('a',title);a.href='https://github.com/topmaster-joseph/ekodi-platform/blob/main/'+path;a.target='_blank';a.rel='noopener noreferrer';return a;};
    const section=(title,value)=>{const h=el('h3',title),pre=el('pre',JSON.stringify(value??null,null,2));pre.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;border:1px solid #d9e2ec;padding:12px;border-radius:8px';const detail=el('details'),summary=el('summary','세부 원문');detail.append(summary,pre);body.append(h,detail);};
    const list=(values)=>{const ul=el('ul');for(const v of values||[])ul.append(el('li',v));body.append(ul);};
    function render(){
      for(const b of tabs.children){b.setAttribute('aria-selected',String(b.dataset.tab===active));b.classList.toggle('active',b.dataset.tab===active);}
      body.replaceChildren();
      if(!data){body.append(el('p','최신 승인 정책을 불러오지 못했습니다.'));return;}
      const c=data.constitution||{},r=data.registry||{},s=data.subscription;
      if(active==='constitution'){body.append(el('h3','헌법 '+data.version),source('헌법 전체 원문','CONSTITUTION.md'));for(const [key,value] of Object.entries(c))if(value&&typeof value==='object'&&!Array.isArray(value))section(key,value);}
      if(active==='regulations'){body.append(source('헌법 규정 등록부','governance/registry/constitution-registry.json'));for(const item of r.rules||[]){body.append(el('h3',item.title||item.id),el('p',item.id+' · '+item.status));section('규정 상세',item);}}
      if(active==='guidelines'){list((r.precedence||[]).map(x=>x.rank+' · '+x.label));body.append(source('관리자 UI 원칙','ADMIN_UI_PRINCIPLES.md'),el('p','사이트별 정책은 상위 헌법과 공통 정책을 준수합니다.'));section('통합회원 지침',data.membership);}
      if(active==='principles'){list(data.principles);section('변경 통제',c.changeControl);}
      if(active==='subscriptions'){if(!s){body.append(el('p','구독권 정책 등록 전'));}else{list(s.subscriptionPortfolio?.allowedKinds?.map(k=>LABELS[k]||k));section('구독권 세부 규정',s);body.append(el('p','사이트별 실제 가격과 운영 검증은 별도 승인·검증 대상입니다.'));}}
      if(active==='changes'){body.append(el('p','현재 배포된 헌법 버전: '+data.version+' / '+data.effectiveDate));const a=el('a','공식 개정 기록 전체');a.href='https://github.com/topmaster-joseph/ekodi-platform/tree/main/governance/amendments';a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
      if(active==='collaboration'){list(['사이트 AI: 사이트별 기획 제안','중앙 AI: 헌법·비용·권한 검토','최고관리자: 중요 변경 승인','실운영 검증 후 완료']);section('공통 제안 필수 항목',s?.proposalRequiredFields);body.append(el('p','사이트 AI 및 중앙 AI는 동일한 버전의 제한된 읽기 전용 정책을 조회합니다.'));}
    }
    function select(t,write){active=Object.hasOwn(TABS,t)?t:'constitution';if(write){const path='/admin/home/'+SECTION+'/'+active;history.replaceState(history.state,'',path);}render();}
    for(const [key,label] of Object.entries(TABS)){const b=el('button',label);b.type='button';b.dataset.tab=key;b.setAttribute('role','tab');b.addEventListener('click',()=>select(key,true));tabs.append(b);}
    function deny(){authorized=false;data=null;nav.querySelector('[data-section="'+SECTION+'"]')?.remove();panel.hidden=true;panel.classList.add('hidden-panel');body.replaceChildren();window.dispatchEvent(new Event('ekodi-nav-changed'));}
    async function load(){
      if(busy)return;busy=true;
      try{
        const token=sessionStorage.getItem('ekodi-auth-token')||'';
        const response=await fetch('/api/control/governance-policy',{headers:token?{authorization:'Bearer '+token}:{},cache:'no-store',credentials:'same-origin'});
        if(response.status===401||response.status===403){deny();return;}
        if(!response.ok)throw new Error('HTTP '+response.status);
        data=await response.json();authorized=true;meta.textContent='헌법 v'+data.version+' · 시행 '+data.effectiveDate+' · 배포 원본 읽기 전용';
        let b=nav.querySelector('[data-section="'+SECTION+'"]');
        if(!b){b=el('button');b.type='button';b.className='nav';b.dataset.section=SECTION;b.append(document.createTextNode('§ '),el('span','헌법·운영정책'));nav.prepend(b);window.dispatchEvent(new Event('ekodi-nav-changed'));}
        select(pathTab(),false);
      }catch(e){meta.textContent='정책 조회 실패: 최신 여부를 확인할 수 없습니다.';if(authorized)render();}
      finally{busy=false;}
    }
    refresh.addEventListener('click',load);
    window.addEventListener('ekodi-admin-section-changed',e=>{if(e.detail?.section===SECTION)void load();});
    window.addEventListener('ekodi-admin-context-changed',e=>{if(e.detail?.context?.type!=='platform')deny();else void load();});
    window.addEventListener('popstate',()=>{if(location.pathname.includes('/'+SECTION))select(pathTab(),false);});
    window.addEventListener('focus',()=>{if(location.pathname.includes('/'+SECTION))void load();});
    // Refresh while the policy panel is active; no background user session mutation.
    setInterval(()=>{if(authorized&&document.visibilityState==='visible'&&location.pathname.includes('/'+SECTION))void load();},60000);
    void load();
  }
}
