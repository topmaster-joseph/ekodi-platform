import fs from 'node:fs';
const html=fs.readFileSync(new URL('./public/index.html',import.meta.url),'utf8');
const js=fs.readFileSync(new URL('./public/app.js',import.meta.url),'utf8');
const bridge=fs.readFileSync(new URL('./public/server-bridge.js',import.meta.url),'utf8');
const worker=fs.readFileSync(new URL('./worker.js',import.meta.url),'utf8');
const privacyCss=fs.readFileSync(new URL('./public/privacy.css',import.meta.url),'utf8');
const chatCss=fs.readFileSync(new URL('./public/chat.css',import.meta.url),'utf8');
const adminHtml=fs.readFileSync(new URL('./public/admin.html',import.meta.url),'utf8');
const adminJs=fs.readFileSync(new URL('./public/admin.js',import.meta.url),'utf8');
const centralEntry=fs.readFileSync(new URL('../../customer-entry-worker.js',import.meta.url),'utf8');
const centralWrangler=fs.readFileSync(new URL('../../wrangler.api.toml',import.meta.url),'utf8');
for(const required of ['AI 보험점검','내 보험','청구도움','비교 준비','상담','개인정보 보호센터','보험설계사 되어보기']){if(!html.includes(required))throw new Error(`missing UI: ${required}`)}
for(const required of ['localStorage','diagnosisPriority','analysisRules','claimDocs','deleteAllDataBtn','setupAdvisorChat','aiReply','humanRequestForm','summarizeConversation']){if(!js.includes(required))throw new Error(`missing behavior: ${required}`)}
for(const required of ['AI가 먼저 충분히 상담합니다.','설계사 전화상담 요청','AI 상담요약','대화내용','처리상태']){if(!(js+adminHtml).includes(required))throw new Error(`missing consultation contract: ${required}`)}
if(html.includes('/100')||js.includes('diagnosisScore'))throw new Error('opaque numeric insurance score must not return');
if(!html.includes('/privacy.css')||!privacyCss.includes('.privacy-grid'))throw new Error('privacy UI stylesheet missing');
if(!chatCss.includes('.chat-layout')||!chatCss.includes('.handoff-panel'))throw new Error('AI chat stylesheet missing');
if(!adminHtml.includes('STAGING LOCAL ADMIN')||(!adminJs.includes('HUMAN_HANDOFF_QUEUE')&&!adminJs.includes('AI_CHAT_HANDOFF')))throw new Error('staging admin queue missing');
if(!html.includes('상품 추천 기능이 아닙니다.'))throw new Error('insurance recommendation boundary missing');
if(!html.includes('민감정보 입력 최소화'))throw new Error('sensitive-data minimization notice missing');
for(const marker of ["personalPolicyData:'browser-local'","personalClaimData:'browser-local'","aiConversationDefault:'browser-local'","consultationStorage:'encrypted-d1-on-explicit-handoff'","transcriptDefault:'not-shared'","privacyCenter:true",'aiChat:true','humanHandoffQueue:true','adminQueue:true','externalAiProvider:false'])if(!worker.includes(marker))throw new Error(`health signal missing: ${marker}`);
for(const marker of ['ekodi-insurance-api-staging.ekodi-development.workers.dev','ekodi-insurance-api-green.topmaster-joseph.workers.dev','contactConsent','transcriptConsent','shareConsent','shareTranscript','AI 상담 대화 공유 (선택)','consultation-access-v1'])if(!bridge.includes(marker))throw new Error(`separate-consent D1 handoff bridge missing: ${marker}`);
if(!bridge.includes("messages: transcriptConsent ? messages : []"))throw new Error('unconsented AI transcript must not be sent by bridge');
if(!bridge.includes("topic: transcriptConsent ? topic : ''"))throw new Error('unconsented free-text topic must not be sent by bridge');
if(!bridge.includes('선택하지 않아도 상담요청은 가능합니다'))throw new Error('optional transcript consent disclosure missing');
if(!bridge.includes('event.stopImmediatePropagation()'))throw new Error('legacy local handoff submit must be stopped before D1 handoff');
for(const marker of ['loadReferenceCatalog','/api/network/catalog','컴플라이언스 게이트 닫힘'])if(!bridge.includes(marker))throw new Error(`reference-only comparison gate missing: ${marker}`);
for(const marker of ['serverConsultationPanel','상담요청 철회','revokeConsultation','/revoke'])if(!bridge.includes(marker))throw new Error(`customer revoke UI missing: ${marker}`);
if(!worker.includes('실제 설계사 상담을 요청할 때만 이름과 연락처를 암호화'))throw new Error('server-rendered privacy truth copy missing');
if(!worker.includes('ekodi-insurance-api-green.topmaster-joseph.workers.dev'))throw new Error('Green API CSP allowlist missing');
if(!worker.includes("frame-ancestors 'none'"))throw new Error('CSP missing');
for(const marker of ['insuranceAdminEnabled','INSURANCE_ADMIN_ENABLED','disabledInsuranceAdminResponse','INSURANCE_ADMIN_NOT_ENABLED'])if(!centralEntry.includes(marker))throw new Error(`central Insurance default-off gate missing: ${marker}`);
if(!centralWrangler.includes('INSURANCE_ADMIN_ENABLED = "false"'))throw new Error('production central Insurance admin route must remain disabled by default');
console.log('EKODI Insurance free-D1 single-source separate-consent consultation checks passed');


// INS-I18N-001 / INS-SUPPORT-001 — bilingual sites, support center and guardrails
const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
const advisorHtml=read('./public/advisor.html'),supportHtml=read('./public/support.html'),i18nJs=read('./public/i18n.js');
const guide=advisorHtml.match(/<section id="lotte-support"[\s\S]*?<\/section>/)?.[0]||'';
if(!html.includes('https://ekodi.kr/insurance/advisor/support'))throw new Error('support center home link missing');
for(const page of [html,advisorHtml,supportHtml]){
  if(!page.includes('data-ekodi-language-owner="service"'))throw new Error('insurance pages must own their language selection');
  if(!page.includes('data-ins-lang-toggle'))throw new Error('한국어 | English toggle missing');
  if(page.indexOf('/i18n-en.js')<0||page.indexOf('/i18n-en.js')>page.indexOf('/i18n.js'))throw new Error('catalog must load before i18n engine');
}
for(const marker of ["ekodi_user_locale","ekodi_locale","Domain=.ekodi.kr","navigator.languages","'planned'","'vi'","'zh-CN'","'ne'","'id'","'th'","data-i18n-skip"])if(!i18nJs.includes(marker))throw new Error('i18n engine missing '+marker);
const shellLang=fs.readFileSync(new URL('../../shell/user-language.js',import.meta.url),'utf8');
if(!/ekodiLanguageOwner[^\n]*==='service'\)return;/.test(shellLang))throw new Error('shared language selector must yield to service-owned languages');
// catalog parity: every Korean string in static pages has a reviewed English entry
globalThis.window={};
await import(new URL('./public/i18n-en.js',import.meta.url));
const catalog=globalThis.window.__EKODI_INSURANCE_I18N__.en;
const norm=v=>v.replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
const lookup=v=>catalog.items[v]||catalog.patterns.some(([p])=>new RegExp(`^${p}$`).test(v));
const missing=[];let total=0;
for(const [name,page] of [['index',html],['advisor',advisorHtml],['support',supportHtml]]){
  const body=page.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<svg[\s\S]*?<\/svg>/g,'');
  const texts=[...body.matchAll(/>([^<>]+)</g)].map(m=>norm(m[1])).concat([...body.matchAll(/\s(?:placeholder|title|aria-label|content)="([^"]+)"/g)].map(m=>norm(m[1])));
  for(const text of texts){if(!/[가-힣]/.test(text))continue;total++;if(!lookup(text))missing.push(`${name}: ${text}`);}
}
if(missing.length)throw new Error('English catalog missing:\n'+missing.join('\n'));
console.log(`Insurance English catalog coverage: ${total}/${total} static strings (100%)`);
// advisor summary section
for(const marker of ['/advisor/support','tel:15883344','href="#consult"','2026-12-08','롯데손해보험 공식 사이트가 아닙니다'])if(!guide.includes(marker))throw new Error('advisor support summary missing '+marker);
if(guide.includes('tel:16003434'))throw new Error('unverified roadside number must not be published');
if(/<form|<input|<script/i.test(guide))throw new Error('advisor support summary must not collect data');
// support catalog guardrails
await import(new URL('./public/support-services.js',import.meta.url));
const SUPPORT=globalThis.window.EKODI_INSURANCE_SUPPORT;
const requiredIds=['add-driver','temp-driver','driver-age','change-vehicle','policy-change','premium-payment','payment-info','contact-update','claim','claim-track','policy-docs','certificate','policy-view','cancellation','policy-loan','accident','roadside'];
const ids=SUPPORT.SERVICES.map(s=>s.id);
for(const id of requiredIds)if(!ids.includes(id))throw new Error('support service missing '+id);
if(new Set(ids).size!==ids.length)throw new Error('duplicate support service id');
const allowedHosts=new Set(['www.lotteins.co.kr','m.lotteins.co.kr','lotteins.co.kr']);
const verifiedUrls=new Set([SUPPORT.OFFICIAL.carChange]);
for(const s of SUPPORT.SERVICES){
  for(const lang of ['ko','en']){const c=s[lang];for(const k of ['title','desc','who','caution'])if(!c[k])throw new Error(`${s.id}.${lang}.${k} missing`);if(!c.docs?.length||!c.steps?.length)throw new Error(`${s.id}.${lang} docs/steps missing`);
    const text=JSON.stringify(c);if(/(보장됩니다|지급됩니다|승인됩니다|\bis guaranteed\b|\bwe guarantee\b|will definitely)/i.test(text))throw new Error(`${s.id}.${lang} must not promise outcomes`);}
  if(!['required','may','no'].includes(s.identity))throw new Error(s.id+' identity flag');
  if(s.officialUrl&&!allowedHosts.has(new URL(s.officialUrl).hostname))throw new Error(s.id+' non-official link');
  if(s.linkStatus==='verified'&&!verifiedUrls.has(s.officialUrl))throw new Error(s.id+' marked verified without a recorded official source');
}
for(const url of Object.values(SUPPORT.OFFICIAL).filter(v=>/^https:/.test(v)))if(!allowedHosts.has(new URL(url).hostname))throw new Error('non-official base link');
if(!/대신하여 처리할 수 없습니다/.test(SUPPORT.NOTICE.ko.join(''))||!/does not guarantee approval or authorize me to act in your place/.test(SUPPORT.NOTICE.en.join('')))throw new Error('required notice wording missing');
if(!/독립적인 고객지원/.test(supportHtml))throw new Error('independence notice missing');
const supportJs=read('./public/support.js');
for(const marker of ['navigator.share','navigator.clipboard','sms:?&body=','mailto:','tel:15883344','PHONE_RE','publishable','data-i18n-skip'])if(!supportJs.includes(marker))throw new Error('support.js missing '+marker);
if(/innerHTML/.test(supportJs))throw new Error('support.js must build DOM without innerHTML');
for(const field of ['주민','외국인등록번호','password','카드번호']){if(new RegExp(`name="[^"]*${field}`).test(supportHtml))throw new Error('support page must not collect '+field);}
const appJs=read('./public/app.js');
for(const marker of ['aiReplyEn','prefersEnglish','I can’t confirm coverage','I cannot confirm whether a claim will be paid'])if(!appJs.includes(marker))throw new Error('English AI guidance missing '+marker);
const network=read('./api/network.js');
if(!network.includes('publicPhone:publicPhone(row.public_phone)')||!fs.existsSync(new URL('./api/migrations/0006_advisor_public_phone.sql',import.meta.url)))throw new Error('agent public phone must come from the verified profile');
console.log('Insurance bilingual support center, catalog parity and guardrails passed');
