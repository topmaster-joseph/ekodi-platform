(() => {
  'use strict';
  if (window.EKODIProviderControl) return;
  const API='https://ekodi.kr', TOKEN_KEY='ekodi-auth-token';
  const ENVIRONMENTS=['production','staging','development'];
  const AI_ADMIN='/api/ai-modules/v1/providers/admin';
  const SUPABASE_DEFAULTS=[
    {organization:'krxqskyavhrbsuxsjuzv',project:'ekodi-platform',ref:'renzehysxirjilvdxacv',region:'ap-southeast-1',status:'ACTIVE_HEALTHY'},
    {organization:'krxqskyavhrbsuxsjuzv',project:'ekodi-church',ref:'lxcxwbdwwojjkgybbqii',region:'ap-southeast-1',status:'ACTIVE_HEALTHY'},
  ];
  const DEFINITIONS=Object.freeze({
    cloudflare:{label:'Cloudflare',specialist:'infrastructure',levels:['계정','Zone / 도메인','Worker','환경','Secret']},
    github:{label:'GitHub',specialist:'development',levels:['계정 / 조직','Repository','Branch / Environment','환경','Actions Secret']},
    supabase:{label:'Supabase',specialist:'data',levels:['조직','Project','Edge Function / DB','환경','Project Secret']},
  });
  const AI_CHAIN=Object.freeze([
    {id:'cloudflare-workers-ai',label:'Cloudflare / 무료 자원',tier:'free'},
    {id:'gemini',label:'Gemini Free',tier:'free'},
    {id:'openrouter-free',label:'OpenRouter Free',tier:'free'},
    {id:'groq-free',label:'Groq Free',tier:'free'},
    {id:'cerebras-free',label:'Cerebras · 무료 체험',tier:'free'},
    {id:'qwen-free',label:'Qwen · 무료 할당량',tier:'free'},
    {id:'deepseek-free-credit',label:'DeepSeek · 무료 지급 크레딧',tier:'free'},
    {id:'huggingface-free-credit',label:'Hugging Face · 월 무료 크레딧',tier:'free'},
    {id:'openai',label:'OpenAI · 유료 승인',tier:'paid'},
    {id:'anthropic',label:'Claude · 유료 승인',tier:'paid'},
  ]);
  const AI_LABELS=Object.freeze(Object.fromEntries(AI_CHAIN.map(item=>[item.id,item.label])));
  const AI_STATUS_NOTES=Object.freeze({
    'cloudflare-workers-ai':'Cloudflare 계정의 무료/포함 자원을 가장 먼저 사용 · API Key 불필요',
    gemini:'Gemini 무료 한도 우선 · 소진 시 OpenRouter Free로 전환',
    'openrouter-free':'무료 모델 라우팅 · 안전 한도 소진 시 Groq Free로 전환',
    'groq-free':'무료 한도 우선 · 소진 시 Cerebras 무료 체험으로 전환',
    'cerebras-free':'신규 계정 무료 체험 크레딧만 사용 · 무료 체험 전용 확인 후 활성화',
    'qwen-free':'Alibaba Model Studio 무료 할당량만 사용 · Free Quota Only 설정 확인 후 활성화',
    'deepseek-free-credit':'DeepSeek granted_balance만 사용 · 충전 잔액이 있으면 무료 경로를 자동 차단',
    'huggingface-free-credit':'Hugging Face 월 무료 크레딧 범위만 사용 · 소진 시 다음 경로로 전환',
    openai:'유료 API · 명시적 예산/승인 필요 · 자동 유료전환 없음',
    anthropic:'Claude 유료 API · 명시적 예산/승인 필요 · 자동 유료전환 없음',
    'factchat-ekodi':'FactChat 에코디 계정 · 크레딧 차감(유료) · 명시적 예산/승인 필요 · 기본 체인에 자동 편입 안 됨',
    'factchat-institution':'국립목포대 기관계정 · 최고관리자 사용 승인 시에만 라우팅 · 연결 확인은 크레딧을 쓰지 않는 키 검증',
    'upstage-solar':'국산 AI(소버린) · 무료·지원 크레딧 전용 확인 후에만 활성화 · 기본 체인에 자동 편입 안 됨 · 모두의 AI 공식 API 공개 시 같은 통로로 연결',
  });
  const AI_KEY_LINKS=Object.freeze({
    openai:'https://platform.openai.com/api-keys',
    gemini:'https://aistudio.google.com/app/apikey',
    'openrouter-free':'https://openrouter.ai/settings/keys',
    'groq-free':'https://console.groq.com/keys',
    'cerebras-free':'https://cloud.cerebras.ai/',
    'qwen-free':'https://modelstudio.console.alibabacloud.com/model/settings/api-key',
    'deepseek-free-credit':'https://platform.deepseek.com/api_keys',
    'huggingface-free-credit':'https://huggingface.co/settings/tokens',
    anthropic:'https://platform.claude.com/settings/keys',
    'factchat-ekodi':'https://factchat-cloud.mindlogic.ai/',
    'factchat-institution':'https://mokpo.factchat.bot/dashboard/developers',
    'upstage-solar':'https://console.upstage.ai/api-keys',
  });
  const CAP_LABELS={default:'기본',documents:'문서 AI',admin:'관리자 AI',marketing:'마케팅 AI',translation:'번역'};
  let aiView='operations',aiDetailSelection='';
  let inventory=null,aiState={providers:[],routes:[],control:{},alerts:[],freeQuotaStates:{},routingEvents:[]},selection={provider:'cloudflare',account:'',scope:'',runtime:'',environment:'production'};
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot',"'":'&#39;'}[c]));
  function token(){try{return sessionStorage.getItem(TOKEN_KEY)||''}catch{return''}}
  async function api(path,options={}){const headers=new Headers(options.headers||{});headers.set('authorization',`Bearer ${token()}`);if(options.body&&!headers.has('content-type'))headers.set('content-type','application/json');const response=await fetch(`${API}${path}`,{...options,headers,cache:'no-store'});let data={};try{data=await response.json()}catch{}if(!response.ok){const error=new Error(data.error||`HTTP ${response.status}`);error.code=data.code||'';error.reason=data.reason||'';error.target=data.target||'';error.status=data.status||response.status;error.updatedTargets=data.updatedTargets||[];error.providerMessage=data.providerMessage||'';error.requestId=data.requestId||'';error.provider=data.provider||'';throw error}return data}
  function configuredSupabase(){const external=window.EKODI_PROVIDER_BOOTSTRAP?.supabaseProjects;return Array.isArray(external)&&external.length?external:SUPABASE_DEFAULTS}
  function normalize(data={}){const cf=data.cloudflare||{},gh=data.github||{},supabaseProjects=configuredSupabase();return{cloudflare:{configured:Boolean(cf.configured),accounts:[{id:cf.account?.idMasked||'ekodi',name:cf.account?.name||'EKODI Cloudflare'}],scopes:(cf.zones||[]).map(z=>({id:z.name,name:z.name,status:z.status})),runtimes:(cf.workers||[]).map(w=>({id:w.name,name:w.name,allowed:w.allowed!==false})),secretWrite:Boolean(cf.configured),warning:(cf.warnings||[]).join(', ')},github:{configured:Boolean(gh.configured),accounts:[{id:gh.owner||'topmaster-joseph',name:gh.owner||'topmaster-joseph'}],scopes:(gh.repositories||[]).map(r=>({id:r.fullName||r.name,name:r.name,status:r.private?'private':'public',allowed:r.allowed!==false})),runtimes:[],secretWrite:Boolean(gh.secretWrite),warning:gh.warning||''},supabase:{configured:supabaseProjects.length>0,accounts:[...new Set(supabaseProjects.map(p=>p.organization))].map(id=>({id,name:id})),scopes:supabaseProjects.map(p=>({id:p.ref,name:p.project,status:p.status,organization:p.organization,region:p.region})),runtimes:[],secretWrite:false,warning:'Secret 쓰기는 전용 최소권한 자격증명 연결 시 활성화'}}}
  async function load(){const auth=token();let data={};if(auth){const [infra,ai]=await Promise.allSettled([api('/api/control/secrets/providers'),api(AI_ADMIN)]);if(infra.status==='fulfilled')data=infra.value;if(ai.status==='fulfilled')aiState=ai.value}inventory=normalize(data);ensureSelection();renderAll();window.dispatchEvent(new CustomEvent('ekodi-provider-inventory',{detail:snapshot()}));return snapshot()}
  function ensureSelection(){const current=inventory?.[selection.provider]||{};if(!current.accounts?.some(x=>x.id===selection.account))selection.account=current.accounts?.[0]?.id||'';const scopes=current.scopes||[];if(!scopes.some(x=>x.id===selection.scope))selection.scope=scopes[0]?.id||'';const runtimes=current.runtimes||[];if(!runtimes.some(x=>x.id===selection.runtime))selection.runtime=runtimes[0]?.id||''}
  function setSelection(patch={}){selection={...selection,...patch};ensureSelection();renderAll();return snapshot()}
  function snapshot(){return JSON.parse(JSON.stringify({selection,inventory,aiState,definitions:DEFINITIONS,environments:ENVIRONMENTS}))}
  function providerCheckErrorMessage(error){const detail=String(error?.providerMessage||'').trim();const requestId=String(error?.requestId||'').trim();if(detail)return `${detail}${requestId?` · 요청 ${requestId}`:''}`;return String(error?.message||error||'Provider 확인 실패')}
  function providerCheckResultMessage(result={}){if(result.ok)return `${result.status} · ${result.responseMs||0}ms`;const d=result.diagnostic||{},http=d.providerHttpStatus?` · Provider HTTP ${d.providerHttpStatus}`:'',retry=d.retryable?' · 자동 우회/재시도 가능':'';const labels={configuration:'API Key 또는 런타임 연결 필요','quota-exhausted':'무료 한도 소진','rate-limited':'일시적 요청 제한','authentication-error':'API Key 인증 실패','region-blocked':'Anthropic 미지원 지역에서 실행됨(키 문제 아님)','credit-or-billing':'무료 크레딧 없음 또는 결제 조건 확인','model-unavailable':'모델명/지원 모델 확인',timeout:'Provider 응답 시간 초과','upstream-unavailable':'Provider 일시 장애','unexpected-output':'응답 형식 확인 필요','provider-error':'Provider 응답 오류'};const detail=String(result.providerMessage||'').trim();const colo=String(result.colo||'').trim();return `${labels[d.category]||labels['provider-error']}${http}${colo?` · 실행 위치 ${colo}`:''}${retry}${detail?` · ${detail}`:''}${result.requestId?` · 요청 ${result.requestId}`:''}`}
  function providerControlErrorMessage(error){const code=String(error?.message||error||'').trim();if(code==='provider_key_rejected')return'입력한 키를 Provider가 거부했습니다(유효하지 않거나 만료·차단). 기존 키는 그대로 두었습니다. Console에서 새 키를 발급해 다시 붙여넣어 주세요.';if(code==='institution_account_approval_required')return'기관계정 사용 승인이 확인되지 않아 기관계정 사용을 중지했습니다. 계속 쓰려면 국립목포대 교육·연구 목적 범위인지 확인하고 승인 체크박스를 선택해 다시 저장하세요.';if(code==='institution_account_disabled')return'기관계정이 꺼져 있습니다. 사용 체크와 승인 후 저장하세요.';if(code==='institution_daily_limit_reached')return'기관계정 일일 호출 한도에 도달했습니다. 내일 다시 사용되며, 필요하면 최고관리자가 한도를 조정합니다.';if(code==='institution_account_super_admin_required')return'기관계정 사용 선택·키 연결·라우팅 지정은 최고관리자만 할 수 있습니다.';if(code==='free_provider_guard_confirmation_required')return'무료 전용 보호조건 확인이 필요합니다. 외부 Provider 콘솔에서 무료 전용/무료 할당량 보호 설정을 먼저 활성화한 뒤 확인 체크박스를 선택하세요.';if(code==='secret_manager_not_configured'||code==='provider_runtime_sync_unavailable')return'Cloudflare Secret Manager 연결이 먼저 필요합니다. API Key는 지우지 않았습니다. Secret Manager 설정 후 다시 키 연결을 누르세요.';if(code==='secret_connect_failed'||code==='provider_runtime_sync_failed'){const reasons={binding_managed_by_config:'이 값은 wrangler 설정의 [vars]로 고정돼 있어 관리자 화면에서 바꿀 수 없습니다. 현재 값과 같게 두거나 설정 파일 변경 PR로 바꿔 주세요.',worker_latest_version_not_deployed:'대상 Worker에 배포되지 않은 최신 버전(카나리·롤백 잔여)이 있어 Cloudflare가 Secret 변경을 거부했습니다. 해당 Worker를 100% 배포 상태로 정리한 뒤 다시 시도하세요.',secret_manager_permission_denied:'Secret Manager 토큰에 Workers Scripts 편집 권한이 없거나 만료되었습니다.',runtime_worker_not_found:'대상 Worker를 찾지 못했습니다. AI_PROVIDER_RUNTIME_SCRIPTS 설정을 확인하세요.',cloudflare_rate_limited:'Cloudflare API 호출 한도에 걸렸습니다. 1분 뒤 다시 시도하세요.',cloudflare_unreachable:'Cloudflare API에 연결하지 못했습니다. 잠시 뒤 다시 시도하세요.',secret_manager_not_configured:'Cloudflare Secret Manager 연결이 먼저 필요합니다.'};const head=code==='secret_connect_failed'?'Worker Secret 등록 실패':'런타임 동기화 실패';const where=error?.target?` · 대상 ${error.target}${error.status?` (HTTP ${error.status})`:''}`:'';const done=error?.updatedTargets?.length?` · 반영됨: ${error.updatedTargets.join(', ')}`:'';return`${head}: ${reasons[error?.reason]||'Cloudflare Secret 쓰기 실패'}${where}${done}`}return code||'Provider 작업에 실패했습니다.'}
  function secretManagerBanner(){if(aiState?.control?.runtimeSyncReady!==false)return'';return '<aside class="ekodi-ai-secret-manager-warning"><strong>Secret Manager 연결 필요</strong><span>현재 Provider API Key를 Worker Secret으로 저장할 수 없습니다.</span><div><a href="https://dash.cloudflare.com/profile/api-tokens" target="_blank" rel="noopener">Cloudflare API Token 설정 ↗</a><a href="https://github.com/topmaster-joseph/ekodi-platform/settings/secrets/actions" target="_blank" rel="noopener">GitHub Actions Secret 설정 ↗</a></div><small>GitHub Secret 이름: CLOUDFLARE_SECRET_MANAGER_TOKEN · 설정 후 배포하면 이 경고가 자동으로 사라집니다.</small></aside>'}
  function healthNote(p){const code=String(p?.lastError||'').toLowerCase();if(!code)return'';if(code.includes('secret_not_configured')||code.includes('not_configured'))return p?.configured&&!p?.enabled?'키는 연결됨 · 사용을 켜고 저장한 뒤 연결 확인':'API Key 연결 필요';if(code.includes('workers_ai_daily_call_limit'))return'Cloudflare Workers AI 오늘 무료/포함 호출 한도 소진 · 다음 초기화 후 자동 재점검';if(code.includes('gemini_400_api_key_invalid')||code.includes('invalid_api_key')||code.includes('authentication'))return'API 키가 유효하지 않거나 차단됨 · 새 키 발급 필요 · Console에서 받은 키를 키 교체에 붙여넣으면 자동 검증 후 저장';if(code.includes('gemini_400_failed_precondition'))return'Gemini 프로젝트 사전조건 확인 필요 · 지역/결제 설정 확인';if(code.includes('gemini_400_invalid_argument'))return'Gemini 요청 형식 또는 프로젝트 설정 확인 필요';if(code==='gemini_400_400'||code.includes('gemini_400'))return'Gemini 요청 거부(HTTP 400) · API 키·프로젝트·모델 설정을 점검';if(code.includes('anthropic_workspace_lookup')||code.includes('anthropic_workspace_ambiguous'))return'Claude 워크스페이스 자동 선택 실패 · Console에서 워크스페이스를 지정한 키를 만들어 키 교체';if(code.includes('anthropic_403_region_blocked')){const colo=(code.match(/_at_([a-z]{3})/)||[])[1];return`Claude 지역 차단(HTTP 403) · 실행 위치${colo?' '+colo.toUpperCase():''}가 Anthropic 미지원 지역 · 키 문제 아님, 실행 위치 고정 필요`}if(code.includes('anthropic_403_permission_error'))return'Claude 권한 거부(HTTP 403) · Console에서 키의 워크스페이스·모델 접근 권한 점검';if(code.includes('anthropic_403_forbidden')||code.includes('anthropic_403'))return'Claude 요청 거부(HTTP 403) · API 키 권한·조직/결제 상태를 점검';if(code.includes('credit_balance_exhausted'))return'크레딧 잔액 소진';if(code.includes('spend_limit')||code.includes('insufficient_quota')||code.includes('quota_exceeded'))return'사용한도·크레딧 확인 필요';return code.slice(0,80)}
  function providerActionHint(p){if(!p?.configured)return p?.requiresSecret===false?'Cloudflare Workers AI 바인딩을 연결한 뒤 상태를 확인하세요.':'① 키 발급 → ② 키 연결 → ③ 연결 확인';if(!p?.enabled)return'키 연결됨 · 사용을 켜고 저장한 뒤 연결 확인';if(p.health==='healthy')return'연결 정상';if(p.health==='error')return'키·모델·사용한도를 확인한 뒤 다시 점검';return'연결 확인을 실행해 실제 Provider 응답을 점검'}
  function canonicalFallbacks(primary){const index=AI_CHAIN.findIndex(item=>item.id===primary);return (index>=0?AI_CHAIN.slice(index+1):AI_CHAIN.filter(item=>item.id!==primary)).map(item=>item.id)}
  function aiChainBar(){return `<details class="ekodi-ai-chain-box"><summary>공통 실행 순서 · ${AI_CHAIN.length}단계 <small>무료 우선 → 유료는 승인 시에만</small></summary><div class="ekodi-ai-chain" aria-label="공통 AI Provider 실행 순서">${AI_CHAIN.map((item,index)=>`<span class="ekodi-ai-chain-step ${item.tier}"><b>${index+1}</b>${esc(item.label)}</span>${index<AI_CHAIN.length-1?'<i aria-hidden="true">→</i>':''}`).join('')}</div></details>`}
  function costAlertPanel(){
    const alerts=(aiState.alerts||[]).filter(a=>a?.decisionRequired);
    if(!alerts.length)return'';
    return `<div class="ekodi-ai-cost-alerts">${alerts.map(a=>`<article class="ekodi-ai-cost-alert" data-ai-cost-alert="${esc(a.id)}"><div><strong>${esc(a.title||'무료 AI 한도 알림')}</strong><p>${esc(a.message||'무료 사용 한도를 확인해 주세요.')}</p><small>유료 API 자동 전환: 사용 안 함 · 현재 결정: ${esc(a.decision||'대기')}</small></div><div class="ekodi-ai-cost-actions"><button type="button" data-ai-cost-decision="stay-free" data-ai-cost-alert="${esc(a.id)}">무료 유지</button><button type="button" data-ai-cost-decision="review-paid" data-ai-cost-alert="${esc(a.id)}">유료 설정 검토</button></div></article>`).join('')}</div>`;
  }
  function routingEvidencePanel(){
    const events=(aiState.routingEvents||[]).slice(0,12);
    if(!events.length)return '<details class="ekodi-ai-routing-evidence"><summary>최근 라우팅 기록 <small>아직 기록이 없습니다.</small></summary></details>';
    const label={attempt:'1차 시도','fallback-attempt':'Fallback 시도',selected:'선택 완료','attempt-failed':'호출 실패',blocked:'라우팅 제외'};
    return `<details class="ekodi-ai-routing-evidence" open><summary>최근 라우팅 기록 <small>성공·실패·fallback·제외 이유</small></summary><div class="ekodi-ai-routing-evidence-list">${events.map(e=>`<article><strong>${esc(AI_LABELS[e.providerId]||e.providerId)}</strong><span>${esc(label[e.eventType]||e.eventType)}</span><small>${esc(e.capability||'default')} · ${esc(e.reason||'-')}${e.previousProvider?` · 이전 ${esc(AI_LABELS[e.previousProvider]||e.previousProvider)}`:''}</small></article>`).join('')}</div></details>`;
  }
  function options(rows,value){return rows.length?rows.map(x=>`<option value="${esc(x.id)}" ${x.id===value?'selected':''}>${esc(x.name)}${x.status?` · ${esc(x.status)}`:''}</option>`).join(''):'<option value="">확인 필요</option>'}
  function infraPanel(){const p=inventory?.[selection.provider]||{accounts:[],scopes:[],runtimes:[]},d=DEFINITIONS[selection.provider],runtimes=p.runtimes?.length?p.runtimes:[{id:'default',name:selection.provider==='github'?'Repository 기본 실행환경':selection.provider==='supabase'?'Project 기본 실행환경':'Worker 확인 필요'}],write=p.secretWrite?'Secret 쓰기 가능':'조회/매핑 가능 · 쓰기 자격증명 필요';return`<section class="ekodi-unified-provider" data-ekodi-unified-provider><h3>외부 서비스 통합 관리</h3><div class="ekodi-up-grid"><label>서비스<select data-up="provider">${Object.entries(DEFINITIONS).map(([id,x])=>`<option value="${id}" ${id===selection.provider?'selected':''}>${x.label}</option>`).join('')}</select></label><label>${d.levels[0]}<select data-up="account">${options(p.accounts||[],selection.account)}</select></label><label>${d.levels[1]}<select data-up="scope">${options(p.scopes||[],selection.scope)}</select></label><label>${d.levels[2]}<select data-up="runtime">${options(runtimes,selection.runtime||runtimes[0]?.id)}</select></label><label>${d.levels[3]}<select data-up="environment">${ENVIRONMENTS.map(x=>`<option value="${x}" ${x===selection.environment?'selected':''}>${x}</option>`).join('')}</select></label><div class="ekodi-up-status"><strong>${esc(write)}</strong><small>${esc(p.warning||'총괄 AI가 현재 선택 범위를 기준으로 전문 AI와 협업합니다.')}</small></div></div><div class="ekodi-up-note">${d.levels.join(' → ')} 순서로 컨텍스트를 고정합니다. Production 쓰기·교체·삭제는 Human Gate를 유지합니다.</div></section>`}
  // FACTCHAT-INSTITUTION-PLAYGROUND-20261022: super_admin-only practice area (server enforces role, approval and daily cap).
  // FACTCHAT-EDU-TEMPLATES-20261024: MNU staff-training templates (1회차 문서·회의, 2회차 발표·협업). [ ] marks what to replace.
  const EDU_TEMPLATES=Object.freeze([
    ['회의록 정리','다음 회의 메모를 기관 회의록 형식(일시·참석·안건·논의·결정·후속조치·담당·기한)으로 정리해줘. 결정되지 않은 사항은 "확인필요"로 표시해줘.\n\n[회의 메모 붙여넣기]'],
    ['공문 초안','다음 내용을 대학 행정 공문 초안으로 작성해줘. 제목, 관련 근거, 본문(1·2·3 항목), 붙임, 끝. 형식으로 정중하고 간결하게.\n\n수신: [부서명]\n내용: [전달할 내용]'],
    ['보고서 요약','다음 보고서를 결재권자용으로 요약해줘. ① 핵심 3줄 ② 주요 수치 ③ 쟁점·리스크 ④ 요청 사항 순서로, 원문에 없는 내용은 추가하지 마.\n\n[보고서 본문 붙여넣기]'],
    ['행사 안내문','다음 정보로 교직원 대상 행사 안내문을 작성해줘. 제목, 일시, 장소, 대상, 내용, 신청 방법, 문의처 순서로.\n\n행사명: [ ]\n일시·장소: [ ]\n대상: [ ]'],
    ['이메일 회신','다음 이메일에 대한 정중한 회신 초안을 써줘. 요청 사항에는 수락/조건부 수락/정중한 거절 중 [선택]으로 답하고, 다음 단계를 한 줄로 제안해줘.\n\n[받은 이메일 붙여넣기]'],
    ['발표 자료 개요','다음 주제로 10분 발표용 슬라이드 개요를 만들어줘. 슬라이드 8장 내외, 장마다 제목·핵심 메시지 1줄·글머리 3개. 마지막 장은 요청/결론.\n\n주제: [ ]\n청중: [ ]'],
    ['부서 협업 정리','다음 업무를 여러 부서가 나눠 맡는다고 할 때, 부서별 역할·산출물·일정·의존관계를 표로 정리하고 병목이 될 수 있는 지점을 짚어줘.\n\n업무: [ ]\n참여 부서: [ ]'],
  ]);
  function institutionPlayground(p){return`<details class="ekodi-ai-playground" data-ai-playground><summary>기관계정 실습·시연 (최고관리자 전용 · 호출마다 기관 크레딧 차감)</summary>
      <p class="ekodi-ai-playground-portal"><a href="/factchat/mokpo/chat" data-ai-factchat-portal>FactChat 포털 열기 (대화형 · 같은 창) →</a></p>
      <div class="ekodi-ai-playground-templates" aria-label="교육용 빠른 선택"><span>빠른 선택</span>${EDU_TEMPLATES.map(([label],i)=>`<button type="button" data-ai-pg-template="${i}">${esc(label)}</button>`).join('')}</div>
      <div class="ekodi-ai-playground-row"><label><span>모델</span><input data-ai-pg="model" list="ekodi-ai-pg-models" value="${esc(p.model||'')}"></label><button type="button" data-ai-pg-action="models">사용 가능 모델 조회</button></div>
      <datalist id="ekodi-ai-pg-models"></datalist>
      <label class="ekodi-ai-playground-input"><span>요청</span><textarea data-ai-pg="input" rows="7" maxlength="8000" placeholder="예: 다음 회의 메모를 공문 형식 회의록으로 정리해줘 …"></textarea></label>
      <div class="ekodi-ai-playground-row"><button type="button" data-ai-pg-action="run">실행</button><small>[ ] 부분을 바꿔 실행하세요. 개인정보는 넣지 마세요. 입력은 최소화(Secure Projection) 후 전송됩니다.</small></div>
      <pre class="ekodi-ai-playground-output" data-ai-pg="output" aria-live="polite"></pre>
    </details>`}
  function aiProviderCard(p){
    const operational=Boolean(p.verificationPassed??(p.health==='healthy')),trafficEligible=Boolean(p.trafficEligible),inSync=p.inSync!==false,note=healthNote(p),configured=Boolean(p.configured),requiresSecret=p.requiresSecret!==false,keyUrl=AI_KEY_LINKS[p.id]||'',hint=providerActionHint(p),statusNote=AI_STATUS_NOTES[p.id]||'';
    const guardReady=!p.freeGuardRequired||Boolean(p.freeGuardConfigured),secretState=requiresSecret?`Secret ${configured?'연결':'미연결'}`:(configured?'계정 자원 연결':'계정 자원 미연결');
    return`<article class="ekodi-ai-provider-card" data-ai-provider="${esc(p.id)}">
      <div class="ekodi-ai-provider-head"><div class="ekodi-ai-provider-identity"><small>${esc(p.id)}</small><h4>${esc(p.name||AI_LABELS[p.id]||p.id)}</h4></div><div class="ekodi-ai-provider-statuses" aria-label="${esc(p.name||p.id)} 운영 준비 상태"><span class="ekodi-ai-state ${configured?'ok':'warn'}">${esc(secretState)}</span>${p.freeGuardRequired?`<span class="ekodi-ai-state ${guardReady?'ok':'warn'}">보호 ${guardReady?'확인':'미확인'}</span>`:''}<span class="ekodi-ai-state ${inSync?'ok':'warn'}">런타임 ${inSync?'동기화':'불일치'}</span><span class="ekodi-ai-state ${operational?'ok':'warn'}">검증 ${operational?'통과':'필요'}</span><span class="ekodi-ai-state ${trafficEligible?'ok':'warn'}">라우팅 ${trafficEligible?'가능':'대기'}</span></div></div>
      ${statusNote?`<div class="ekodi-ai-provider-status-note">${esc(statusNote)}</div>`:''}
      <div class="ekodi-ai-provider-fields"><label><span>사용</span><input data-ai-field="enabled" type="checkbox" ${p.enabled?'checked':''}></label><label><span>순위</span><input data-ai-field="priority" type="number" min="1" max="999" value="${Number(p.priority||100)}"></label><label><span>기본 모델</span><input data-ai-field="model" value="${esc(p.model||'')}"></label></div>
      ${p.freeGuardRequired?`<label class="ekodi-ai-free-guard"><input data-ai-field="freeGuardConfirmed" type="checkbox" ${p.freeGuardConfigured&&p.accountClass!=='institution'?'checked':''}><span>${esc(p.freeGuardLabel||'무료 전용 보호조건 확인')}</span><small>${esc(p.freeGuardHint||'외부 콘솔에서 무료 전용 보호 설정을 활성화한 경우에만 체크')}</small></label>`:''}
      ${requiresSecret?`<div class="ekodi-ai-secret-row"><label class="ekodi-ai-secret"><span>API Key</span><input data-ai-field="secret" type="password" autocomplete="new-password" placeholder="${configured?'새 키 입력 시 기존 Secret 교체':'새 키 입력 후 Worker Secret으로 이동'}"></label><div class="ekodi-ai-provider-actions">${keyUrl?`<a class="ekodi-ai-key-link" href="${esc(keyUrl)}" target="_blank" rel="noopener">키 발급 ↗</a>`:''}<button type="button" data-ai-action="secret">${configured?'키 교체':'키 연결'}</button><button type="button" data-ai-action="save">저장</button><button type="button" data-ai-action="check" ${configured?'':'disabled'}>확인</button></div></div>`:`<div class="ekodi-ai-secret-row no-secret"><div class="ekodi-ai-no-secret"><strong>API Key 없음</strong><span>Cloudflare AI binding / 계정 자원 사용</span></div><div class="ekodi-ai-provider-actions"><button type="button" data-ai-action="save">저장</button><button type="button" data-ai-action="check" ${configured?'':'disabled'}>확인</button></div></div>`}
      ${p.accountClass==='institution'&&configured&&p.enabled?institutionPlayground(p):''}
      <div class="ekodi-ai-card-foot"><output data-ai-message aria-live="polite">${esc(hint)}</output><div class="ekodi-ai-provider-meta"><span>${esc(p.costClass||'-')}</span><span>Health ${esc(p.health||'unknown')}</span>${note?`<span class="warn">${esc(note)}</span>`:''}</div></div>
    </article>`;
  }
  function aiPanel(){
    const chainIndex=id=>{const index=AI_CHAIN.findIndex(x=>x.id===id);return index<0?AI_CHAIN.length:index},providers=[...(aiState.providers||[])].sort((a,b)=>chainIndex(a.id)-chainIndex(b.id));
    const connected=providers.filter(p=>p.configured).length;
    const healthy=providers.filter(p=>p.verificationPassed??(p.health==='healthy')).length;
    const routable=providers.filter(p=>p.trafficEligible).length;
    const exhausted=Object.values(aiState.freeQuotaStates||{}).filter(q=>q?.state==='exhausted').length;
    const waiting=providers.filter(p=>!p.trafficEligible);
    const waitCounts=waiting.reduce((acc,p)=>{const key=p.activationState||'unknown';acc[key]=(acc[key]||0)+1;return acc},{});
    const waitLabel={'disabled':'사용 꺼짐','secret-required':'Secret 필요','guard-required':'무료보호 확인 필요','runtime-sync-required':'런타임 동기화 필요','verification-required':'실호출 검증 필요','stale-verification':'검증 갱신 필요',unknown:'상태 확인 필요'};
    const waitSummary=Object.entries(waitCounts).map(([k,v])=>`${waitLabel[k]||k} ${v}`).join(' · ')||'대기 없음';
    const recentIssue=(aiState.routingEvents||[]).find(e=>e.eventType==='attempt-failed'||e.eventType==='blocked');
    const latestRouteNote=recentIssue?`${AI_LABELS[recentIssue.providerId]||recentIssue.providerId} · ${recentIssue.reason||recentIssue.eventType}`:'최근 우회 이슈 없음';
    const views=[['operations','운영 현황'],['connections','공급자·계정'],['routing','자동 라우팅'],['logs','실행·감사 기록'],['services','외부 서비스']];
    const tabs=`<div class="ekodi-ai-center-tabs" role="tablist" aria-label="AI 운영센터 메뉴">${views.map(([id,label])=>`<button type="button" role="tab" id="ekodi-ai-tab-${id}" aria-controls="ekodi-ai-panel-${id}" aria-selected="${aiView===id}" tabindex="${aiView===id?0:-1}" data-ai-view="${id}">${label}</button>`).join('')}</div>`;
    const readiness=providers.map(p=>{
      const label=p.trafficEligible?'호출 가능':waitLabel[p.activationState]||'확인 필요';
      const status=p.verificationPassed?'실호출 검증됨':'검증 필요';
      return `<div class="ekodi-ai-readiness-row"><div class="ekodi-ai-readiness-name"><strong>${esc(p.name||AI_LABELS[p.id]||p.id)}</strong><small>${esc(p.id)}</small></div><span>${esc(status)}</span><span>${esc(label)}</span><button type="button" data-ai-open-provider="${esc(p.id)}" aria-label="${esc(p.name||p.id)} 설정 열기">설정 보기</button></div>`;
    }).join('');
    const connectionRows=providers.map(p=>`<details class="ekodi-ai-provider-detail" data-ai-detail="${esc(p.id)}" ${p.id===aiDetailSelection?'open':''}><summary><strong>${esc(p.name||AI_LABELS[p.id]||p.id)}</strong><span class="ekodi-ai-chip ${p.configured?'ok':'warn'}">${p.configured?'연결됨':'연결 필요'}</span><span class="ekodi-ai-chip ${p.verificationPassed?'ok':'warn'}">${p.verificationPassed?'검증 통과':'검증 필요'}</span><span class="ekodi-ai-chip ${p.trafficEligible?'ok':'warn'}">${p.trafficEligible?'호출 가능':'대기'}</span></summary>${aiProviderCard(p)}</details>`).join('');
    // AI-CENTER-LAYOUT-20261022: route rows are labelled cards; the long fallback chain is summarised, full order in the title.
    const fallbackSummary=primary=>{const names=canonicalFallbacks(primary).map(id=>AI_LABELS[id]||id),shown=names.slice(0,2).join(' → ');return{full:names.join(' → '),text:names.length?`실패 시 ${shown}${names.length>2?` 외 ${names.length-2}곳`:''}`:'대체 경로 없음'}};
    const routingForms=(aiState.routes||[]).map(r=>{const fb=fallbackSummary(r.primaryProvider);return`<form class="ekodi-ai-route-row" data-ai-route="${esc(r.capability)}"><div class="ekodi-ai-route-name"><strong>${esc(CAP_LABELS[r.capability]||r.capability)}</strong><small title="${esc(fb.full)}">${esc(fb.text)}</small></div><label><span>우선 Provider</span><select data-route-field="primary">${providers.map(p=>`<option value="${esc(p.id)}" ${p.id===r.primaryProvider?'selected':''}>${esc(p.name||p.id)}</option>`).join('')}</select></label><label><span>모델 지정 <small>(비우면 기본)</small></span><input data-route-field="model" value="${esc(r.modelOverride||'')}" placeholder="기본 모델 사용"></label><button type="submit">저장</button></form>`}).join('');
    const content=aiView==='operations'
      ?`${costAlertPanel()}<div class="ekodi-ai-readiness-summary"><strong>대기 사유</strong><span>${esc(waitSummary)}</span><small>최근 우회/차단: ${esc(latestRouteNote)}</small></div><div class="ekodi-ai-readiness-list" aria-label="Provider 운영 상태">${readiness||'<p>Provider 정보를 불러오는 중입니다.</p>'}</div>`
      :aiView==='connections'
      ?`${secretManagerBanner()}<p class="ekodi-ai-view-note">공급자를 선택하면 API Key·모델·사용 설정과 실호출 검증이 나타납니다. Secret 값은 다시 표시되지 않습니다.</p><div class="ekodi-ai-provider-list">${connectionRows||'<p>연결 정보를 불러오는 중입니다.</p>'}</div>`
      :aiView==='routing'
      ?`<p class="ekodi-ai-view-note">무료·검증 완료 Provider를 우선 사용하며, 장애 시 다음 적격 Provider로 전환합니다. 유료 자동 전환은 금지됩니다.</p>${aiChainBar()}<div class="ekodi-ai-routes">${routingForms||'<p>라우팅 설정이 없습니다.</p>'}</div>`
      :aiView==='logs'
       ?`<p class="ekodi-ai-view-note">성공·실패·차단 사유를 기록하며 API Key와 사용자 입력 내용은 표시하지 않습니다.</p>${routingEvidencePanel()}`
       :infraPanel();
    return `<section class="ekodi-ai-provider-center" data-ekodi-ai-provider-center data-release-marker="EKODI AI CONTROL CENTER · ekodi.ai-provider.v1"><div class="ekodi-ai-provider-title"><div><h3 class="sr-only">AI 공급자</h3><p>무료 우선 · 실호출 검증 · 장애 우회 · 유료는 승인 후에만</p></div><button type="button" data-ai-refresh>↻ 새로고침</button></div><div class="ekodi-ai-summary"><article><small>공급자</small><strong>${providers.length}</strong></article><article><small>키/계정 연결</small><strong>${connected}</strong></article><article><small>실호출 검증</small><strong>${healthy}</strong></article><article><small>라우팅 가능</small><strong>${routable}</strong></article><article><small>무료 소진</small><strong>${exhausted}</strong></article></div>${tabs}<div role="tabpanel" id="ekodi-ai-panel-${aiView}" aria-labelledby="ekodi-ai-tab-${aiView}" class="ekodi-ai-center-content">${content}</div></section>`;
  }
  function installStyle(){if(document.querySelector('#ekodiUnifiedProviderStyle'))return;const s=document.createElement('style');s.id='ekodiUnifiedProviderStyle';s.textContent=`.ekodi-unified-provider,.ekodi-ai-provider-center{margin:12px 0;padding:14px;border:1px solid rgba(148,163,184,.22);border-radius:14px;background:rgba(15,23,42,.56)}.ekodi-unified-provider h3,.ekodi-ai-provider-center h3{margin:0 0 10px;font-size:15px}.ekodi-up-grid,.ekodi-ai-provider-fields,.ekodi-ai-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.ekodi-up-grid label,.ekodi-ai-provider-center label{font-size:11px;opacity:.86}.ekodi-up-grid select,.ekodi-ai-provider-center input,.ekodi-ai-provider-center select{display:block;width:100%;min-height:36px;margin-top:5px;border-radius:9px;border:1px solid rgba(148,163,184,.28);background:#111827;color:#e5e7eb;padding:0 8px}.ekodi-up-status,.ekodi-ai-summary article{padding:9px;border-radius:10px;background:rgba(30,41,59,.72)}.ekodi-up-status strong,.ekodi-up-status small{display:block}.ekodi-up-status small,.ekodi-up-note,.ekodi-ai-provider-card p{margin-top:5px;font-size:11px;opacity:.7;line-height:1.45}.ekodi-ai-provider-title,.ekodi-ai-provider-head,.ekodi-ai-provider-actions{display:flex;align-items:center;justify-content:space-between;gap:8px}.ekodi-ai-provider-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:12px}.ekodi-ai-provider-card{padding:12px;border-radius:12px;background:rgba(30,41,59,.72)}.ekodi-ai-provider-card h4{margin:2px 0 0}.ekodi-ai-provider-fields{grid-template-columns:80px 100px 1fr}.ekodi-ai-secret{display:block;margin-top:10px}.ekodi-ai-provider-actions{justify-content:flex-start;margin-top:8px}.ekodi-ai-provider-actions button,.ekodi-ai-provider-title button,.ekodi-ai-routes button{border:1px solid rgba(148,163,184,.3);border-radius:8px;background:#172554;color:#fff;padding:7px 9px}.ekodi-ai-provider-card output{display:block;min-height:18px;margin-top:7px;font-size:11px}.ekodi-ai-routes{margin-top:14px}.ekodi-ai-routes form{display:grid;grid-template-columns:120px 1fr 1fr 1fr auto;gap:8px;align-items:end;margin:8px 0}.ekodi-ai-summary{grid-template-columns:repeat(5,1fr);margin:10px 0}.ekodi-ai-cost-alerts{display:grid;gap:8px;margin:10px 0}.ekodi-ai-cost-alert{display:flex;justify-content:space-between;gap:12px;align-items:center;padding:12px;border:1px solid rgba(251,191,36,.45);border-radius:12px;background:rgba(120,53,15,.22)}.ekodi-ai-cost-alert p{margin:4px 0;font-size:12px;line-height:1.45}.ekodi-ai-cost-alert small{opacity:.75}.ekodi-ai-cost-actions{display:flex;gap:8px;flex:0 0 auto}.ekodi-ai-cost-actions button{border:1px solid rgba(251,191,36,.5);border-radius:8px;background:#451a03;color:#fff;padding:7px 9px}@media(max-width:900px){.ekodi-ai-provider-grid{grid-template-columns:1fr}.ekodi-ai-routes form{grid-template-columns:1fr 1fr}.ekodi-up-grid,.ekodi-ai-summary{grid-template-columns:1fr 1fr}}@media(max-width:620px){.ekodi-up-grid,.ekodi-ai-summary,.ekodi-ai-routes form{grid-template-columns:1fr}}/* AI-PROVIDER-COMPACT-READABLE-20261001 */
.ekodi-ai-provider-center{margin:8px 0;padding:10px;border-radius:12px}
.ekodi-ai-provider-title{align-items:flex-start}.ekodi-ai-provider-title>div{min-width:0}.ekodi-ai-provider-title h3{margin:0 0 2px!important;font-size:15px}.ekodi-ai-provider-title p{margin:2px 0 0;font-size:11px;line-height:1.3;max-width:920px}.ekodi-ai-provider-title button{padding:5px 8px;min-height:30px}
.ekodi-ai-readiness-summary{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:5px 0;padding:6px 8px;border:1px solid #cfcfcf;border-radius:8px;background:#fff}.ekodi-ai-readiness-summary strong{font-size:11px}.ekodi-ai-readiness-summary span{font-size:11px;font-weight:700}.ekodi-ai-readiness-summary small{font-size:10px!important;color:#333!important}.ekodi-ai-summary{gap:6px;margin:7px 0}.ekodi-ai-summary article{padding:6px 8px;display:flex;align-items:baseline;justify-content:space-between;gap:6px}.ekodi-ai-summary article small{margin:0;font-size:10px}.ekodi-ai-summary article strong{font-size:16px;line-height:1}
.ekodi-ai-provider-grid{grid-template-columns:repeat(3,minmax(285px,1fr));gap:6px;margin-top:6px}
.ekodi-ai-provider-card{padding:8px;border-radius:9px;min-width:0}.ekodi-ai-provider-head{align-items:flex-start;gap:6px}.ekodi-ai-provider-identity{min-width:0}.ekodi-ai-provider-card h4{margin:1px 0 0;font-size:14px;line-height:1.15}.ekodi-ai-provider-card small{font-size:10px;color:#555!important}
.ekodi-ai-provider-statuses{display:flex;justify-content:flex-end;gap:3px;flex-wrap:wrap;max-width:64%}.ekodi-ai-state{display:inline-flex;align-items:center;min-height:22px;padding:2px 6px;border:1px solid rgba(148,163,184,.28);border-radius:999px;background:rgba(51,65,85,.56);font-size:10px;font-weight:700;line-height:1.1;white-space:nowrap}.ekodi-ai-state.ok{border-color:rgba(52,211,153,.34);color:#a7f3d0;background:rgba(6,78,59,.28)}.ekodi-ai-state.warn{border-color:rgba(251,191,36,.34);color:#fde68a;background:rgba(120,53,15,.25)}
.ekodi-ai-provider-fields{grid-template-columns:54px 68px minmax(0,1fr);gap:5px;margin-top:5px}.ekodi-ai-provider-fields label,.ekodi-ai-secret{font-size:11px!important;font-weight:650}.ekodi-ai-provider-fields label>span,.ekodi-ai-secret>span{display:block;margin-bottom:2px;opacity:1;color:#333!important}.ekodi-ai-provider-center input,.ekodi-ai-provider-center select{min-height:30px;margin-top:0;padding:0 7px;border-radius:7px;font-size:12px}.ekodi-ai-provider-fields input[type=checkbox]{width:18px;min-height:18px;margin-top:4px}.ekodi-ai-playground-templates{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:6px}.ekodi-ai-playground-templates span{font-size:11px;font-weight:800;color:#444;margin-right:2px}.ekodi-ai-playground-templates button{min-height:28px;padding:3px 10px;border:1px solid #bbb;border-radius:999px;background:#fff;font-size:12px;cursor:pointer;white-space:nowrap}.ekodi-ai-playground-portal{margin:6px 0 0;font-size:13px;font-weight:700}.ekodi-ai-playground{margin-top:6px;padding:6px 8px;border:1px solid #bdbdbd;border-radius:7px;background:#fafafa}.ekodi-ai-playground summary{cursor:pointer;font-weight:700;overflow-wrap:break-word;word-break:keep-all}.ekodi-ai-playground-row{display:flex;flex-wrap:wrap;gap:6px;align-items:end;margin-top:6px}.ekodi-ai-playground-row label{flex:1 1 220px;display:grid;gap:3px}.ekodi-ai-playground-input{display:grid;gap:3px;margin-top:6px}.ekodi-ai-playground textarea,.ekodi-ai-playground input{width:100%;box-sizing:border-box;font:inherit}.ekodi-ai-playground-output{white-space:pre-wrap;overflow-wrap:anywhere;max-height:320px;overflow:auto;margin:6px 0 0;padding:6px;background:#fff;border:1px solid #e0e0e0;border-radius:6px;font-size:12px}.ekodi-ai-playground-output:empty{display:none}.ekodi-ai-free-guard{display:grid!important;grid-template-columns:18px 1fr;column-gap:6px;align-items:center;margin-top:5px;padding:5px 6px;border:1px solid #bdbdbd;border-radius:7px;background:#fff}.ekodi-ai-free-guard input{width:18px!important;min-height:18px!important;margin:0!important}.ekodi-ai-free-guard span{font-size:11px!important;font-weight:750}.ekodi-ai-free-guard small{grid-column:2;font-size:10px!important;color:#333!important}
.ekodi-ai-secret-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px;align-items:end;margin-top:5px}.ekodi-ai-secret{margin:0}.ekodi-ai-provider-actions{justify-content:flex-start;gap:4px;margin:0}.ekodi-ai-provider-actions button,.ekodi-ai-provider-actions .ekodi-ai-key-link{padding:4px 7px!important;min-height:30px!important;font-size:11px!important;font-weight:700}.ekodi-ai-no-secret{min-height:47px;padding:5px 7px;border:1px solid #ddd;border-radius:7px;background:#fff;display:flex;flex-direction:column;justify-content:center}.ekodi-ai-no-secret strong{font-size:11px}.ekodi-ai-no-secret span{font-size:10px!important}.ekodi-ai-card-foot{display:flex;align-items:flex-start;justify-content:space-between;gap:5px;margin-top:4px}.ekodi-ai-provider-card output{min-height:14px;margin:0;font-size:11px;font-weight:600;line-height:1.25;color:#333;flex:1 1 auto}.ekodi-ai-provider-status-note{margin-top:4px;padding:4px 6px;border:1px solid #d7d7d7;border-radius:7px;background:#fff;font-size:11px;font-weight:600;line-height:1.25;color:#333}.ekodi-ai-provider-meta{display:flex;gap:3px;flex-wrap:wrap;justify-content:flex-end;margin:0}.ekodi-ai-provider-meta span{padding:2px 5px;border-radius:6px;background:rgba(15,23,42,.45);font-size:10px;line-height:1.2;opacity:.9}.ekodi-ai-provider-meta .warn{color:#fde68a;opacity:1}
.ekodi-ai-chain{display:flex;align-items:center;gap:4px;margin:5px 0 6px;overflow-x:auto;scrollbar-width:thin}.ekodi-ai-chain-step{display:inline-flex;align-items:center;gap:4px;min-height:27px;padding:3px 7px;border:1px solid #bbb;border-radius:999px;background:#fff;color:#111!important;font-size:11px!important;font-weight:750;white-space:nowrap}.ekodi-ai-chain-step b{display:grid;place-items:center;width:17px;height:17px;border-radius:50%;background:#111;color:#fff;font-size:9px}.ekodi-ai-chain-step.paid{border-style:dashed}.ekodi-ai-chain i{font-style:normal;color:#555;font-size:11px}.ekodi-ai-routing-evidence{margin-top:7px;border-top:1px solid #ddd;padding-top:5px}.ekodi-ai-routing-evidence summary{cursor:pointer;font-size:12px;font-weight:800}.ekodi-ai-routing-evidence summary small{font-size:10px;font-weight:600}.ekodi-ai-routing-evidence-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;margin-top:5px}.ekodi-ai-routing-evidence-list article{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 6px;padding:5px 6px;border:1px solid #ddd;border-radius:7px;background:#fff}.ekodi-ai-routing-evidence-list strong,.ekodi-ai-routing-evidence-list span{font-size:10px}.ekodi-ai-routing-evidence-list small{grid-column:1/-1;font-size:10px!important;color:#333!important}@media(max-width:700px){.ekodi-ai-routing-evidence-list{grid-template-columns:1fr}}.ekodi-ai-routes{margin-top:7px;border-top:1px solid #ddd;padding-top:5px}.ekodi-ai-routes summary{cursor:pointer;font-size:12px;font-weight:800;color:#111}.ekodi-ai-routes summary small{font-size:10px;font-weight:600;color:#555}.ekodi-ai-routes form{grid-template-columns:100px 150px 1fr 1.6fr auto!important;gap:5px;margin:5px 0}.ekodi-route-fallback{font-size:10px!important;line-height:1.2;color:#444!important;align-self:center}.ekodi-ai-cost-alerts{gap:6px;margin:7px 0}.ekodi-ai-cost-alert{padding:8px 9px;border-radius:9px}.ekodi-ai-cost-alert p{margin:2px 0;font-size:11px;line-height:1.3}
@media(max-width:1280px){.ekodi-ai-provider-grid{grid-template-columns:repeat(2,minmax(300px,1fr))}.ekodi-ai-provider-statuses{max-width:68%}.ekodi-ai-routes form{grid-template-columns:90px 140px 1fr auto!important}.ekodi-route-fallback{display:none}}@media(max-width:880px){.ekodi-ai-provider-grid{grid-template-columns:1fr}}
@media(max-width:700px){.ekodi-ai-provider-statuses{max-width:none;justify-content:flex-start}.ekodi-ai-provider-head{display:grid;grid-template-columns:1fr}.ekodi-ai-provider-fields{grid-template-columns:54px 68px minmax(150px,1fr)}.ekodi-ai-summary{grid-template-columns:1fr 1fr!important}.ekodi-ai-secret-row{grid-template-columns:1fr}.ekodi-ai-provider-actions{flex-wrap:wrap}.ekodi-ai-card-foot{display:block}.ekodi-ai-provider-meta{justify-content:flex-start;margin-top:3px}.ekodi-ai-chain{padding-bottom:2px}}
/* AI-PROVIDER-MONOCHROME-20261001 */
.ekodi-ai-provider-center,.ekodi-unified-provider{background:#fff!important;color:#111!important;border-color:#bdbdbd!important;box-shadow:none!important}
.ekodi-ai-provider-center :where(h3,h4,strong),.ekodi-unified-provider :where(h3,strong){color:#111!important}
.ekodi-ai-provider-center :where(p,small,label,span),.ekodi-unified-provider :where(small,label,.ekodi-up-note){color:#444}
.ekodi-ai-summary article,.ekodi-up-status{background:#f3f3f3!important;border:1px solid #d7d7d7!important;color:#111!important}
.ekodi-ai-provider-card{background:#fafafa!important;border:1px solid #c9c9c9!important;color:#111!important}
.ekodi-ai-provider-card:hover{border-color:#777!important}
.ekodi-ai-provider-center input,.ekodi-ai-provider-center select,.ekodi-up-grid select{background:#fff!important;color:#111!important;border-color:#b8b8b8!important;box-shadow:none!important}
.ekodi-ai-provider-center input:focus,.ekodi-ai-provider-center select:focus,.ekodi-up-grid select:focus{outline:2px solid #111!important;outline-offset:1px;border-color:#111!important}
.ekodi-ai-provider-actions button,.ekodi-ai-provider-actions .ekodi-ai-key-link,.ekodi-ai-provider-title button,.ekodi-ai-routes button,.ekodi-ai-cost-actions button{background:#111!important;color:#fff!important;border:1px solid #111!important;box-shadow:none!important;text-decoration:none;border-radius:8px;padding:5px 8px;min-height:29px;display:inline-flex;align-items:center}.ekodi-ai-provider-actions button:disabled{opacity:.35!important;cursor:not-allowed!important}
.ekodi-ai-provider-actions button:hover:not(:disabled),.ekodi-ai-provider-actions .ekodi-ai-key-link:hover,.ekodi-ai-provider-title button:hover,.ekodi-ai-routes button:hover,.ekodi-ai-cost-actions button:hover{background:#fff!important;color:#111!important}
.ekodi-ai-provider-actions button[data-ai-action="check"]{background:#fff!important;color:#111!important}
.ekodi-ai-state{background:#fff!important;color:#111!important;border-color:#777!important}
.ekodi-ai-state.ok{background:#111!important;color:#fff!important;border-color:#111!important}
.ekodi-ai-state.warn{background:#fff!important;color:#111!important;border-color:#111!important;border-style:dashed!important}
.ekodi-ai-provider-meta span{background:#ececec!important;color:#222!important;opacity:1!important}
.ekodi-ai-provider-meta .warn{background:#111!important;color:#fff!important}
.ekodi-ai-cost-alert{background:#f5f5f5!important;border-color:#777!important;color:#111!important}.ekodi-ai-secret-manager-warning{margin:7px 0;padding:9px;border:1px solid #111;background:#fff;color:#111;border-radius:9px;display:grid;gap:5px}.ekodi-ai-secret-manager-warning span,.ekodi-ai-secret-manager-warning small{color:#333!important}.ekodi-ai-secret-manager-warning div{display:flex;gap:6px;flex-wrap:wrap}.ekodi-ai-secret-manager-warning a{display:inline-flex;padding:5px 8px;border:1px solid #111;border-radius:7px;background:#111;color:#fff!important;text-decoration:none;font-size:10px}.ekodi-ai-secret-manager-warning a:hover{background:#fff;color:#111!important}
.ekodi-ai-routes form{border-top:1px solid #dedede;padding-top:5px}
.ekodi-ai-routes form:first-of-type{border-top:0}
.ekodi-ai-provider-fields input[type=checkbox]{accent-color:#111}
/* AIOPS-STRICT-WHITE-BLACK-READABILITY-20261002 */
#aiOpsPanel{background:#fff!important;color:#000!important}
#aiOpsPanel :where(section,article,form,details,summary,div,label,output){color:#000!important}
#aiOpsPanel [data-ekodi-ai-provider-center],
#aiOpsPanel [data-ekodi-unified-provider]{background:#fff!important;color:#000!important}
#aiOpsPanel [data-ekodi-ai-provider-center] :where(article,form,details,.ekodi-ai-provider-status-note,.ekodi-ai-no-secret,.ekodi-ai-cost-alert,.ekodi-ai-secret-manager-warning,.ekodi-ai-provider-meta span,.ekodi-ai-state,.ekodi-ai-chain-step),
#aiOpsPanel [data-ekodi-unified-provider] :where(article,.ekodi-up-status){background:#fff!important;color:#000!important}
#aiOpsPanel [data-ekodi-ai-provider-center] :where(button,a,input,select),
#aiOpsPanel [data-ekodi-unified-provider] :where(button,a,input,select){background:#fff!important;color:#000!important;border-color:#111!important}
#aiOpsPanel [data-ekodi-ai-provider-center] :where(p,small,span,label,output,summary,strong,h3,h4),
#aiOpsPanel [data-ekodi-unified-provider] :where(p,small,span,label,output,summary,strong,h3,h4){color:#000!important;opacity:1!important}
#aiOpsPanel [data-ekodi-ai-provider-center] ::placeholder,
#aiOpsPanel [data-ekodi-unified-provider] ::placeholder{color:#333!important;opacity:1!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-chain-step b{background:#fff!important;color:#000!important;border:1px solid #000!important}
/* AI-PROVIDER-BLACK-TEXT-WHITE-BG-20261002 */
#aiOpsPanel [data-ekodi-ai-provider-center],
#aiOpsPanel [data-ekodi-ai-provider-center] *,
#aiOpsPanel [data-ekodi-unified-provider],
#aiOpsPanel [data-ekodi-unified-provider] *{color:#000!important}
#aiOpsPanel [data-ekodi-ai-provider-center],
#aiOpsPanel [data-ekodi-ai-provider-center] article,
#aiOpsPanel [data-ekodi-ai-provider-center] form,
#aiOpsPanel [data-ekodi-ai-provider-center] details,
#aiOpsPanel [data-ekodi-ai-provider-center] input,
#aiOpsPanel [data-ekodi-ai-provider-center] select,
#aiOpsPanel [data-ekodi-ai-provider-center] button,
#aiOpsPanel [data-ekodi-ai-provider-center] a,
#aiOpsPanel [data-ekodi-ai-provider-center] span,
#aiOpsPanel [data-ekodi-unified-provider],
#aiOpsPanel [data-ekodi-unified-provider] article,
#aiOpsPanel [data-ekodi-unified-provider] input,
#aiOpsPanel [data-ekodi-unified-provider] select,
#aiOpsPanel [data-ekodi-unified-provider] button,
#aiOpsPanel [data-ekodi-unified-provider] a{background:#fff!important}
#aiOpsPanel [data-ekodi-ai-provider-center] button,
#aiOpsPanel [data-ekodi-ai-provider-center] a,
#aiOpsPanel [data-ekodi-unified-provider] button,
#aiOpsPanel [data-ekodi-unified-provider] a{border:1px solid #111!important;color:#000!important;font-weight:800!important;text-decoration:none!important}
#aiOpsPanel [data-ekodi-ai-provider-center] button:hover:not(:disabled),
#aiOpsPanel [data-ekodi-ai-provider-center] a:hover,
#aiOpsPanel [data-ekodi-unified-provider] button:hover,
#aiOpsPanel [data-ekodi-unified-provider] a:hover{background:#f2f2f2!important;color:#000!important}
#aiOpsPanel [data-ekodi-ai-provider-center] button:disabled{color:#666!important;background:#f7f7f7!important;border-color:#aaa!important;opacity:1!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-card,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-summary article,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-status-note,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-no-secret,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-cost-alert,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-secret-manager-warning,
#aiOpsPanel [data-ekodi-unified-provider] .ekodi-up-status{background:#fff!important;border-color:#aaa!important;box-shadow:none!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-state,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-state.ok,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-state.warn,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-meta span,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-meta .warn,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-chain-step,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-chain-step b{background:#fff!important;color:#000!important;border-color:#111!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-state.ok{border-style:solid!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-state.warn{border-style:dashed!important}
#aiOpsPanel [data-ekodi-ai-provider-center] :where(p,small,label,span,output,summary,strong,h3,h4){color:#000!important;opacity:1!important}
#aiOpsPanel [data-ekodi-ai-provider-center] input,
#aiOpsPanel [data-ekodi-ai-provider-center] select{color:#000!important;background:#fff!important;border:1px solid #888!important;font-weight:650!important}
#aiOpsPanel [data-ekodi-ai-provider-center] input::placeholder{color:#444!important;opacity:1!important}
#aiOpsPanel [data-ekodi-ai-provider-center] input:focus,
#aiOpsPanel [data-ekodi-ai-provider-center] select:focus{outline:2px solid #000!important;outline-offset:1px!important;border-color:#000!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-title p,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-status-note,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-card output{font-size:12px!important;line-height:1.35!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-card h4{font-size:14px!important;font-weight:800!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-fields label,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-secret{font-size:12px!important;font-weight:750!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-meta span,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-state,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-chain-step{font-size:11px!important;font-weight:750!important}
/* AI-PROVIDER-COMPACT-GRID-ENFORCE-20261002 */
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-grid{display:grid!important;grid-template-columns:repeat(3,minmax(280px,1fr))!important;gap:6px!important;align-items:start!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-card{padding:8px!important;margin:0!important;min-width:0!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-fields{grid-template-columns:46px 62px minmax(0,1fr)!important;gap:4px!important;margin-top:4px!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-secret-row{grid-template-columns:minmax(0,1fr) auto!important;gap:4px!important;margin-top:4px!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-actions{gap:3px!important;flex-wrap:nowrap!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-actions button,
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-actions a{padding:3px 6px!important;min-height:29px!important;white-space:nowrap!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-status-note{padding:3px 5px!important;margin-top:3px!important}
#aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-card-foot{margin-top:3px!important}
@media(max-width:1320px){
  #aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-grid{grid-template-columns:repeat(2,minmax(300px,1fr))!important}
}
@media(max-width:900px){
  #aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-grid{grid-template-columns:1fr!important}
}
@media(max-width:700px){
  #aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-secret-row{grid-template-columns:1fr!important}
  #aiOpsPanel [data-ekodi-ai-provider-center] .ekodi-ai-provider-actions{flex-wrap:wrap!important}
}
`;document.head.appendChild(s)}
  function installControlCenterStyle(){
    if(document.querySelector('#ekodiAiCenterTabsStyle'))return;
    const style=document.createElement('style');
    style.id='ekodiAiCenterTabsStyle';
    style.textContent=`
    #aiOpsPanel .ekodi-ai-center-tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin:10px 0 6px;border-bottom:1px solid #bbb;padding-bottom:6px}
    #aiOpsPanel .ekodi-ai-center-tabs button{min-height:38px;border:1px solid #aaa;border-radius:8px;background:#fff;color:#111;font-weight:750;cursor:pointer}
    #aiOpsPanel .ekodi-ai-center-tabs button[aria-selected="true"]{border:2px solid #111!important;background:#f2f2f2!important}
    #aiOpsPanel .ekodi-ai-center-tabs button:focus-visible,#aiOpsPanel .ekodi-ai-provider-detail summary:focus-visible{outline:2px solid #111;outline-offset:2px}
    #aiOpsPanel .ekodi-ai-readiness-list,#aiOpsPanel .ekodi-ai-provider-list{display:grid;gap:5px;margin-top:6px}
    #aiOpsPanel .ekodi-ai-readiness-row{display:grid;grid-template-columns:minmax(120px,2fr) minmax(90px,1fr) minmax(90px,1fr) auto;gap:8px;align-items:center;border:1px solid #ddd;border-radius:8px;padding:8px 10px;background:#fff}
    #aiOpsPanel .ekodi-ai-readiness-row :is(span,small){font-size:11px}
    #aiOpsPanel .ekodi-ai-readiness-name{min-width:0;display:grid;gap:2px}
    #aiOpsPanel .ekodi-ai-readiness-name small{overflow-wrap:anywhere;color:#555!important}
    #aiOpsPanel .ekodi-ai-readiness-row button{padding:6px 9px;min-height:30px}
    #aiOpsPanel .ekodi-ai-provider-detail{border:1px solid #bbb;border-radius:9px;background:#fff;min-width:0}
    #aiOpsPanel .ekodi-ai-provider-detail>summary{cursor:pointer;display:grid;grid-template-columns:minmax(140px,2fr) repeat(3,minmax(75px,1fr));gap:7px;align-items:center;padding:10px;list-style-position:inside;word-break:keep-all}
    #aiOpsPanel .ekodi-ai-provider-detail>summary span{font-size:11px}
    #aiOpsPanel .ekodi-ai-provider-detail .ekodi-ai-provider-card{margin:0 8px 8px!important;padding:10px!important}
    #aiOpsPanel .ekodi-ai-view-note{margin:9px 0;font-size:12px;line-height:1.5}
    #aiOpsPanel .ekodi-ai-center-content{min-width:0}
    @media(max-width:700px){
      #aiOpsPanel .ekodi-ai-readiness-row{grid-template-columns:minmax(0,1fr) auto}
      #aiOpsPanel .ekodi-ai-readiness-row>span{grid-column:1;line-height:1.35}
      #aiOpsPanel .ekodi-ai-readiness-row>button{grid-column:2;grid-row:1/span 3}
      #aiOpsPanel .ekodi-ai-provider-detail>summary{grid-template-columns:minmax(0,1fr) auto}
      #aiOpsPanel .ekodi-ai-provider-detail>summary span:nth-of-type(2){display:none}
      #aiOpsPanel .ekodi-ai-provider-detail>summary span:last-child{grid-column:2}
      #aiOpsPanel .ekodi-ai-center-tabs button{min-height:42px}
    }`;
    document.head.appendChild(style);
  }
  function message(card,text,error=false){const out=card.querySelector('[data-ai-message]');if(out){out.textContent=text;out.dataset.error=error?'true':'false'}}
  function bindInfra(root){root.querySelectorAll('[data-up]').forEach(el=>el.addEventListener('change',()=>{const key=el.dataset.up,patch={[key]:el.value};if(key==='provider')Object.assign(patch,{account:'',scope:'',runtime:''});setSelection(patch)}))}
  function bindAi(root){root.querySelector('[data-ai-refresh]')?.addEventListener('click',load);root.querySelectorAll('[data-ai-view]').forEach(button=>button.addEventListener('click',()=>{aiView=button.dataset.aiView;renderAll()}));root.querySelector('.ekodi-ai-center-tabs')?.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;const items=[...root.querySelectorAll('[data-ai-view]')];const current=items.findIndex(item=>item.dataset.aiView===aiView);if(current<0)return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?items.length-1:(current+(event.key==='ArrowRight'?1:-1)+items.length)%items.length;aiView=items[next].dataset.aiView;renderAll();document.querySelector('#ekodi-ai-tab-'+aiView)?.focus()});root.querySelectorAll('[data-ai-open-provider]').forEach(button=>button.addEventListener('click',()=>{aiView='connections';aiDetailSelection=button.dataset.aiOpenProvider;renderAll();document.querySelector('[data-ai-detail="'+aiDetailSelection+'"]')?.scrollIntoView({block:'nearest'})}));root.querySelectorAll('[data-ai-cost-decision]').forEach(button=>button.onclick=async()=>{const id=button.dataset.aiCostAlert,decision=button.dataset.aiCostDecision;if(decision==='stay-free'&&!confirm('유료 API를 사용하지 않고 무료 경로가 다시 사용 가능해질 때까지 유지할까요?'))return;try{aiState=await api(`${AI_ADMIN}/alerts/${encodeURIComponent(id)}/decision`,{method:'POST',headers:{'x-ekodi-confirm-impact':'ai-cost-alert-decision'},body:JSON.stringify({decision})});if(decision==='review-paid'){aiView='connections';aiDetailSelection='openai'}renderAll();if(decision==='review-paid')queueMicrotask(()=>document.querySelector('[data-ai-detail="openai"]')?.scrollIntoView({behavior:'smooth',block:'center'}))}catch(error){alert(`결정 저장 실패: ${error.message}`)}});root.querySelectorAll('[data-ai-playground]').forEach(box=>{const out=box.querySelector('[data-ai-pg="output"]'),show=text=>{out.textContent=text};const pgError=e=>providerControlErrorMessage(e)||String(e?.message||e);box.querySelectorAll('[data-ai-pg-template]').forEach(button=>button.onclick=()=>{const t=EDU_TEMPLATES[Number(button.dataset.aiPgTemplate)];if(!t)return;const area=box.querySelector('[data-ai-pg="input"]');area.value=t[1];area.focus();const mark=area.value.indexOf('[');if(mark>=0)area.setSelectionRange(mark,area.value.indexOf(']',mark)+1)});box.querySelector('[data-ai-pg-action="models"]').onclick=async()=>{show('모델 목록 조회 중… (크레딧 사용 없음)');try{const r=await api(`${AI_ADMIN}/factchat-institution/models`);if(!r.ok){show(`조회 실패: ${r.code||'unknown'}`);return}box.querySelector('#ekodi-ai-pg-models').innerHTML=(r.models||[]).map(m=>`<option value="${esc(m)}">`).join('');const current=box.querySelector('[data-ai-pg="model"]').value.trim();show(`사용 가능 모델 ${(r.models||[]).length}개${current?` · 현재 모델 ${current}: ${(r.models||[]).includes(current)?'사용 가능':'목록에 없음'}`:''}\n${(r.models||[]).join(', ')}`)}catch(e){show(pgError(e))}};box.querySelector('[data-ai-pg-action="run"]').onclick=async()=>{const input=box.querySelector('[data-ai-pg="input"]').value.trim(),model=box.querySelector('[data-ai-pg="model"]').value.trim();if(!input){show('요청 내용을 입력하세요.');return}show('실행 중…');try{const r=await api(`${AI_ADMIN}/factchat-institution/playground`,{method:'POST',headers:{'x-ekodi-confirm-impact':'factchat-institution-playground'},body:JSON.stringify({input,model})});show(r.ok?`[${r.model} · 입력 ${r.usage?.inputUnits??0} / 출력 ${r.usage?.outputUnits??0} 토큰 · ${r.responseMs}ms]\n\n${r.text}`:`실패: ${r.code||'unknown'}${r.providerMessage?` · ${r.providerMessage}`:''}`)}catch(e){show(pgError(e))}}});root.querySelectorAll('[data-ai-provider]').forEach(card=>{const id=card.dataset.aiProvider;card.querySelector('[data-ai-action="save"]').onclick=async()=>{if(!confirm(`${AI_LABELS[id]||id} 런타임 설정을 변경할까요?`))return;message(card,'동기화 중…');try{aiState=await api(`${AI_ADMIN}/${id}`,{method:'PUT',headers:{'x-ekodi-confirm-impact':'ai-provider-runtime-update'},body:JSON.stringify({enabled:card.querySelector('[data-ai-field="enabled"]').checked,priority:Number(card.querySelector('[data-ai-field="priority"]').value),defaultModel:card.querySelector('[data-ai-field="model"]').value,freeGuardConfirmed:Boolean(card.querySelector('[data-ai-field="freeGuardConfirmed"]')?.checked)})});renderAll()}catch(e){message(card,providerControlErrorMessage(e),true)}};const secretButton=card.querySelector('[data-ai-action="secret"]');if(secretButton)secretButton.onclick=async()=>{const input=card.querySelector('[data-ai-field="secret"]'),value=input.value.trim();if(!value){message(card,'API Key를 입력해 주세요.',true);return}if(!confirm(`${AI_LABELS[id]||id} API Key를 Worker Secret에 연결하거나 교체할까요?`)){input.value='';return}message(card,'키 검증 후 연결 중…');try{const saved=await api(`${AI_ADMIN}/${id}/secret`,{method:'POST',headers:{'x-ekodi-confirm-impact':'ai-provider-secret-connect'},body:JSON.stringify({value})});input.value='';message(card,saved?.verified?'키 검증 완료 · 저장했고 정상 동작을 확인했습니다.':'연결 완료. 새 Worker 런타임에 반영되며 자동 점검이 이어집니다.');await load()}catch(e){message(card,providerControlErrorMessage(e),true)}};card.querySelector('[data-ai-action="check"]').onclick=async()=>{message(card,'실제 Provider 확인 중…');try{const result=await api(`${AI_ADMIN}/${id}/check`,{method:'POST'});message(card,providerCheckResultMessage(result),!result.ok);await load()}catch(e){message(card,providerCheckErrorMessage(e),true)}}});root.querySelectorAll('[data-ai-route]').forEach(form=>form.onsubmit=async event=>{event.preventDefault();const capability=form.dataset.aiRoute,primary=form.querySelector('[data-route-field="primary"]').value,model=form.querySelector('[data-route-field="model"]').value,fallbacks=canonicalFallbacks(primary);if(!confirm(`${CAP_LABELS[capability]||capability} 라우팅을 공통 Provider 체인으로 저장할까요?`))return;try{aiState=await api(`${AI_ADMIN}/routes/${capability}`,{method:'PUT',headers:{'x-ekodi-confirm-impact':'ai-provider-route-update'},body:JSON.stringify({primaryProvider:primary,fallbacks,modelOverride:model})});renderAll()}catch(error){alert(error.message)}})}
  function renderInto(host,{withAi=false}={}){if(!host)return;host.querySelector('[data-ekodi-unified-provider]')?.remove();host.querySelector('[data-ekodi-ai-provider-center]')?.remove();const wrap=document.createElement('div');wrap.innerHTML=withAi?aiPanel():infraPanel();const nodes=[...wrap.children];host.prepend(...nodes);const infra=host.querySelector('[data-ekodi-unified-provider]');if(infra)bindInfra(infra);const ai=host.querySelector('[data-ekodi-ai-provider-center]');if(ai)bindAi(ai)}
  // AI-CENTER-LAYOUT-20261022: one final, scoped layout layer over the legacy style layers (no clipping, no horizontal scroll).
  function installCenterLayoutStyle(){
    if(document.querySelector('#ekodiAiCenterLayoutStyle'))return;
    const style=document.createElement('style');style.id='ekodiAiCenterLayoutStyle';
    const C='[data-ekodi-ai-provider-center]';
    style.textContent=`
    ${C}{box-sizing:border-box;max-width:100%;min-width:0;overflow-wrap:break-word;word-break:keep-all}
    ${C} *{box-sizing:border-box;min-width:0}
    ${C} .ekodi-ai-provider-title{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:8px}
    ${C} .ekodi-ai-provider-title h3{margin:2px 0}
    ${C} .ekodi-ai-provider-title p{margin:0;font-size:12px;color:#555}
    ${C} .ekodi-ai-summary{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(118px,1fr))!important;gap:6px!important;margin:10px 0!important}
    ${C} .ekodi-ai-summary article{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:8px 10px;border:1px solid #ddd;border-radius:8px;background:#fff}
    ${C} .ekodi-ai-summary small{font-size:11px;color:#555}
    ${C} .ekodi-ai-summary strong{font-size:17px}
    ${C} .ekodi-ai-chain-box{margin:6px 0 10px;border:1px solid #ddd;border-radius:8px;background:#fafafa;padding:6px 10px}
    ${C} .ekodi-ai-chain-box>summary{cursor:pointer;font-size:12px;font-weight:800}
    ${C} .ekodi-ai-chain-box>summary small{font-weight:600;color:#555;margin-left:6px}
    ${C} .ekodi-ai-chain{display:flex!important;flex-wrap:wrap!important;overflow:visible!important;gap:5px!important;margin:8px 0 2px!important}
    ${C} .ekodi-ai-chain-step{white-space:normal!important}
    ${C} .ekodi-ai-routes{display:grid;gap:6px;margin-top:6px;border:0!important;padding:0!important}
    ${C} .ekodi-ai-routes form.ekodi-ai-route-row{display:grid!important;grid-template-columns:minmax(120px,1fr) minmax(170px,1.3fr) minmax(150px,1.1fr) auto!important;gap:8px!important;align-items:end;margin:0!important;padding:10px;border:1px solid #ddd;border-radius:8px;background:#fff}
    ${C} .ekodi-ai-route-name{display:grid;gap:2px;align-self:center}
    ${C} .ekodi-ai-route-name strong{font-size:14px}
    ${C} .ekodi-ai-route-name small{font-size:11px;color:#555;line-height:1.35}
    ${C} .ekodi-ai-route-row label{display:grid;gap:3px;font-size:11px;color:#444}
    ${C} .ekodi-ai-route-row label small{color:#777}
    ${C} .ekodi-ai-route-row :is(select,input){width:100%;min-height:36px;padding:6px 8px;border:1px solid #bbb;border-radius:7px;font:inherit;font-size:13px;background:#fff;color:#111}
    ${C} .ekodi-ai-route-row button{min-height:36px;padding:6px 14px!important;white-space:nowrap}
    ${C} .ekodi-ai-provider-detail>summary{display:flex!important;flex-wrap:wrap;align-items:center;gap:6px!important;padding:9px 12px!important}
    ${C} .ekodi-ai-provider-detail>summary>strong{flex:1 1 200px;font-size:15px}
    ${C} .ekodi-ai-chip{display:inline-flex!important;align-items:center;min-height:24px;padding:2px 9px;border:1px solid #bbb;border-radius:999px;font-size:11px!important;font-weight:700;white-space:nowrap;background:#fff}
    ${C} .ekodi-ai-chip.ok{border-color:#2e7d32;color:#1b5e20!important;background:#f1f8f1}
    ${C} .ekodi-ai-chip.warn{border-style:dashed;color:#555!important}
    ${C} .ekodi-ai-provider-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px}
    ${C} .ekodi-ai-provider-statuses{max-width:100%!important;justify-content:flex-start!important}
    ${C} .ekodi-ai-provider-fields{display:grid!important;grid-template-columns:56px 76px minmax(0,1fr)!important}
    ${C} .ekodi-ai-provider-fields input{width:100%}
    ${C} .ekodi-ai-secret-row{display:flex;flex-wrap:wrap;gap:6px;align-items:end}
    ${C} .ekodi-ai-secret{flex:1 1 240px}
    ${C} .ekodi-ai-provider-actions{display:flex;flex-wrap:wrap;gap:4px}
    ${C} .ekodi-ai-card-foot{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px}
    ${C} .ekodi-ai-card-foot output{flex:1 1 260px}
    ${C} .ekodi-ai-provider-meta{display:flex;flex-wrap:wrap;gap:4px 10px;justify-content:flex-end}
    @media(max-width:820px){
      ${C} .ekodi-ai-routes form.ekodi-ai-route-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important}
      ${C} .ekodi-ai-route-name{grid-column:1/-1}
      ${C} .ekodi-ai-route-row button{grid-column:1/-1}
    }
    @media(max-width:480px){
      ${C} .ekodi-ai-routes form.ekodi-ai-route-row{grid-template-columns:minmax(0,1fr)!important}
      ${C} .ekodi-ai-provider-detail>summary>strong{flex-basis:100%}
      ${C} .ekodi-ai-provider-detail>summary span:nth-of-type(2){display:inline-flex!important}
      ${C} .ekodi-ai-provider-fields{grid-template-columns:48px 64px minmax(0,1fr)!important}
    }`;
    document.head.appendChild(style);
  }
  function renderAll(){installStyle();installControlCenterStyle();installCenterLayoutStyle();renderInto(document.querySelector('#aiOpsPanel'),{withAi:true});const secret=document.querySelector('#ekodiAdminSecretGenerator .admin-secret-auto-card');if(secret)renderInto(secret)}
  function renderMissingTargets(){if(!inventory)return;const aiOps=document.querySelector('#aiOpsPanel');const infraMissing=aiOps&&aiView==='services'&&!aiOps.querySelector('[data-ekodi-unified-provider]');const aiMissing=aiOps&&!aiOps.querySelector('[data-ekodi-ai-provider-center]');if(infraMissing||aiMissing)renderInto(aiOps,{withAi:true});const secret=document.querySelector('#ekodiAdminSecretGenerator .admin-secret-auto-card');if(secret&&!secret.querySelector('[data-ekodi-unified-provider]'))renderInto(secret)}
  const observer=new MutationObserver(renderMissingTargets);observer.observe(document.documentElement,{childList:true,subtree:true});
  window.EKODIProviderControl=Object.freeze({VERSION:'1.1.0',FEATURE_VERSION:'2.1.0',DEFINITIONS,ENVIRONMENTS,load,setSelection,snapshot});
  window.addEventListener('ekodi-authenticated',load);queueMicrotask(load);
})();
