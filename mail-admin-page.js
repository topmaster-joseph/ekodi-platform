import { MAIL_BOX_CSS, mailBoxTabs, MAIL_HUB_CSS, MAIL_HUB_CLIENT_JS, mailHubFooter, mailHubBar } from './mail-hub-ui.js';
const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const DEFAULT_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
function baseHeaders(){return{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','referrer-policy':'no-referrer'}}
export function mailAdminPage(){
  const html=`<!doctype html><html lang="ko" data-mhub-frame><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>EKODI Mail Admin</title><meta name="description" content="EKODI 통합 메일 관리"><style>
  :root{color-scheme:light;font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif}*{box-sizing:border-box}
  ${MAIL_HUB_CSS}${MAIL_BOX_CSS}.ma #panel-accounts>.sectiontabs{display:none!important}.ma main.wrap>.mbox-tabs:not([hidden]){display:flex;width:100%!important;margin:0 0 10px!important}body{margin:0;background:#f3f6fb!important;color:#172033!important}
  .ma,.ma *{color:inherit}.ma{--mail-admin-column-width:var(--mhub-width);color:#172033;background:#f3f6fb;min-height:100vh;font-size:15px;line-height:1.5}
  .ma .top{width:100%;max-width:var(--mail-admin-column-width);margin-inline:auto;min-height:58px;display:flex;align-items:center;gap:10px;padding:8px 18px;background:#fff;border:1px solid #e3e8f0;border-top:0;border-radius:0 0 12px 12px;flex-wrap:wrap}
  .ma .top strong{font-size:16px;color:#14306e}.ma .top span{font-size:13px;color:#5b6577}
  .ma .top a{margin-left:auto;color:#14306e;text-decoration:none;border:1px solid #c9d3e3;border-radius:10px;padding:8px 12px;font-size:14px;font-weight:600;background:#fff}
  .ma .top .switch{border:1px solid #1f3c88;background:#1f3c88;color:#fff!important;border-radius:10px;padding:8px 12px;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
  @media(max-height:519px){html[lang][lang][lang],html[lang][lang][lang] body{height:auto!important;overflow:visible!important}}@media(min-height:520px){html[data-mhub-frame][lang] body .ma{flex:1 1 0;min-height:0!important;height:auto!important;display:flex;flex-direction:column;overflow:hidden}html[data-mhub-frame][lang] body .ma main.wrap{display:flex!important;flex-direction:column}.ma main.wrap>*{flex:none}.ma main.wrap>.tabpanel:not([hidden]){flex:1 1 0;min-height:0}}
  .ma main.wrap>.intro{padding:12px 2px 8px;margin:0}.ma main.wrap>.scopebar:not([hidden]){display:flex;align-items:center;gap:10px;padding:8px 14px;margin:0 0 10px}.ma .scopebar label{margin:0;white-space:nowrap}.ma .scopebar select{flex:1 1 auto;min-width:0;margin:0}.ma .scopebar .scopehint{display:none}.ma main.wrap>.tabpanel{margin:0}
  .ma .sectiontabs{gap:4px;background:#e7edf8;border-radius:12px;padding:4px;margin:10px 0 12px}.ma .btn[hidden]{display:none!important}.ma .sectiontabs .subtab{flex:1 1 auto;justify-content:center;border:0;background:transparent;border-radius:9px;padding:8px 10px;white-space:nowrap}.ma .sectiontabs .subtab[aria-selected=true]{background:#fff;color:#14306e!important;box-shadow:0 1px 3px rgba(20,48,110,.14)}.ma .subpane>.disclosure>summary{display:none}.ma .subpane>.disclosure,.ma .subpane>.agentaccess{border:0;background:transparent;padding:0;margin:0}@media(max-width:640px){.ma .sectiontabs .subtab{padding:8px 4px;font-size:13px}.ma .intro p{display:none}}.ma .tabs[hidden]{display:none!important}.ma .scopebar[hidden]{display:none}
  .ma .intro{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}
  .ma .intro h1{font-size:20px;margin:0;color:#14306e!important}.ma .intro p{margin:4px 0 0;color:#4b5565!important;font-size:14px}
  .ma .badge[hidden]{display:none!important}
  .ma .badge{flex:none;font-size:13px;font-weight:600;border:1px solid #c9d3e3;background:#fff;color:#14306e!important;border-radius:999px;padding:6px 12px}
  .ma .scopebar{background:#fff;border:1px solid #e3e8f0;border-radius:14px;padding:12px 14px;margin-bottom:12px}
  .ma .scopebar label{display:block;font-size:13px;font-weight:700;color:#4b5565!important;margin-bottom:6px}
  .ma select,.ma input[type=text],.ma input[type=email],.ma input[type=password]{width:100%;border:1px solid #c9d3e3;border-radius:10px;padding:12px;font:inherit;font-size:16px;color:#0f1b33!important;background:#fff!important}
  .ma input:not([type=checkbox]):not([type=radio]),.ma textarea{width:100%;min-height:46px;border:1px solid #c9d3e3;border-radius:10px;padding:10px 12px;font:inherit;font-size:16px;color:#0f1b33!important;background:#fff!important;-webkit-appearance:none;appearance:none}.ma select{min-height:46px}
  .ma :is(input,select,textarea):focus-visible{outline:3px solid #b9cbf5;outline-offset:0;border-color:#1f3c88}.ma :is(input,select)::placeholder{color:#7a869b}.ma :is(input,select,button):disabled{opacity:.6;cursor:not-allowed}
  .ma .scopebar .btn{flex:none;min-width:84px;min-height:46px}.ma main.wrap>.scopebar[data-changed]{border-color:#1f3c88;background:#eef4ff}
  .ma .form[hidden],.ma .emptybox[hidden],.ma .btn[hidden]{display:none!important}
  .ma .form.docform{grid-template-columns:repeat(6,minmax(0,1fr));gap:14px 12px}.ma .form.docform .field{grid-column:span 3}.ma .form.docform .field.query{grid-column:span 4}.ma .form.docform .field.day{grid-column:span 1}
  .ma select,.ma input:not([type=checkbox]):not([type=radio]){border:1px solid #c9d3e3!important}.ma .oppush .row{display:flex;flex-wrap:wrap;gap:8px}
  .ma .subpane>#ruleCreateDetails[data-optional]>summary{display:block;border:1px solid #c9d8f5;border-radius:12px;background:#eef4ff;margin-bottom:12px}.ma #ruleCreateDetails{margin-bottom:16px!important}
  .ma .note.lead{background:#f3f7ff;border:1px solid #dbe6fb;border-radius:12px;padding:10px 14px;margin:0 0 12px}.ma #docNotice.note{margin-bottom:12px}.ma #docNotice:empty{display:none}
  .ma .emptybox{border:1px dashed #c3cfe4;border-radius:12px;background:#f8faff;padding:22px 16px;text-align:center;color:#36425a!important;font-size:15px;line-height:1.6}.ma .emptybox .btn{margin-top:10px}.ma .emptybox p{margin:0}
  .ma .account .account-head strong{font-size:16px;color:#0f1b33!important}.ma .account>.btn{margin:10px 8px 0 0}
  .ma .smssteps{margin:0 0 14px;padding:0;list-style:none;counter-reset:s;display:grid;gap:8px}.ma .smssteps li{counter-increment:s;position:relative;border:1px solid #e3e8f0;border-radius:12px;padding:10px 14px 10px 46px;font-size:15px;line-height:1.6;color:#172033!important}.ma .smssteps li:before{content:counter(s);position:absolute;left:12px;top:11px;width:24px;height:24px;border-radius:50%;background:#14306e;color:#fff;font-size:13px;font-weight:800;line-height:24px;text-align:center}.ma .smssteps .btn{padding:7px 12px;font-size:14px;margin-left:6px}.ma .smssteps code{background:#eef4ff;border-radius:6px;padding:2px 6px;font-size:14px;color:#14306e!important}
  .ma .smsform{border:1px solid #c9d8f5;background:#f3f7ff;border-radius:12px;padding:14px;display:grid;gap:12px}.ma .smsform .actions{margin:0}.ma .smsstate{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 12px}
  .ma .devrow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-top:1px solid #e8edf5}.ma .devrow b{display:block;font-size:15px;color:#0f1b33!important}.ma .devrow span:not(.status){font-size:13px;color:#4b5565!important}
  .ma .scopehint{margin:6px 0 0;font-size:13px;color:#5b6577!important}
  .ma .tabs{display:flex;gap:6px;background:#e7ecf5;border-radius:12px;padding:4px;margin-bottom:12px;flex-wrap:wrap}
  .ma .tabs button{flex:1 1 0;min-width:0;border:0;background:transparent;color:#36425a!important;font:inherit;font-size:15px;font-weight:700;padding:11px 8px;border-radius:9px;cursor:pointer;white-space:nowrap;min-height:44px}
  .ma .tabs button[aria-selected=true]{background:#fff;color:#14306e!important;box-shadow:0 1px 3px rgba(15,27,51,.12)}
  .ma .tabs .count{display:inline-block;min-width:20px;margin-left:4px;padding:0 6px;border-radius:999px;background:#14306e;color:#fff!important;font-size:12px;line-height:20px}
  .ma .tabs button:focus-visible,.ma .btn:focus-visible{outline:3px solid #6386d9;outline-offset:2px}
  .ma .tabpanel{background:#fff;border:1px solid #e3e8f0;border-radius:14px;padding:14px}.ma .tabpanel[hidden]{display:none}
  .ma .panel-title{font-size:17px;font-weight:800;margin:0 0 12px;color:#0f1b33!important}
  .ma .panel-head{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px}.ma .panel-head .panel-title{margin:0}.ma .panel-head .btn{padding:8px 12px;font-size:14px}
  .ma .accounts{display:grid;gap:10px}
  .ma .account{border:1px solid #dfe5ee;border-radius:12px;padding:14px;background:#fbfcfe}
  .ma .account-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
  .ma .account-name{font-size:17px;font-weight:800;color:#0f1b33!important;word-break:break-all}
  .ma .account-meta{font-size:14px;color:#4b5565!important;margin-top:2px;word-break:break-all}
  .ma .status{flex:none;font-size:13px;font-weight:700;border-radius:999px;padding:5px 10px;background:#fff1de;color:#8a4b06!important}
  .ma .status.ok{background:#e3f5ea;color:#1d6b3a!important}.ma .status.bad{background:#fde8e8;color:#9b1c1c!important}
  .ma .account-help{margin:10px 0 0;font-size:14px;color:#36425a!important}
  .ma .actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
  .ma .btn{border:1px solid #c9d3e3;background:#fff;color:#14306e!important;border-radius:10px;padding:11px 14px;font:inherit;font-size:15px;font-weight:700;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
  .ma .btn.primary{background:#1f3c88;border-color:#1f3c88;color:#fff!important}.ma .btn.danger{color:#9b1c1c!important;border-color:#f0c4c4}
  .ma .perms{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:10px;font-size:15px;color:#172033!important}
  .ma .perms label,.ma .check{display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:600;color:#172033!important}
  .ma input[type=checkbox]{width:20px;height:20px;accent-color:#1f3c88}
  .ma .form{display:grid;gap:12px}.ma .field label{display:block;font-size:14px;font-weight:700;margin-bottom:5px;color:#36425a!important}
  .ma .checks{display:flex;flex-wrap:wrap;gap:16px}
  .ma .mail-original{margin-top:12px;border-top:1px solid #dfe5ee;padding-top:12px;min-width:0}
  .ma .mail-original h4{margin:0 0 6px;font-size:15px}
  .ma .mail-source-body{white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;max-height:340px;overflow:auto;font:13px/1.6 ui-monospace,monospace;background:#f3f6fb;border:1px solid #e2e8f0;border-radius:9px;padding:10px}
  .ma .note{font-size:14px;line-height:1.7;color:#36425a!important;margin:0}.ma .note li{margin-bottom:6px}
  .ma .empty{padding:20px 6px;font-size:15px;color:#4b5565!important}
  .ma .links{margin-top:12px}.ma .links a{font-size:14px;font-weight:700;color:#1f3c88!important}
  .ma .oppush{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;background:#eef4ff;border:1px solid #c9d8f5;border-radius:14px;padding:12px 14px;margin-bottom:12px}.ma .oppush[hidden]{display:none}
  .ma .oppush b{display:block;font-size:16px;color:#0f1b33!important}.ma .oppush span{font-size:14px;color:#36425a!important}
  @media(max-width:780px){.ma .oppush .btn{width:100%}}
  .ma .gsetup{background:#fff;border:1px solid #f0d9a8;border-radius:14px;padding:14px;margin-bottom:12px}.ma .gsetup[hidden]{display:none}
  .ma .gsetup h2{font-size:17px;margin:0 0 4px;color:#0f1b33!important}.ma .gsetup>p{margin:0 0 10px;font-size:14px;color:#36425a!important}
  .ma .gsetup ol{margin:0;padding-left:20px;display:grid;gap:12px}.ma .gsetup li{font-size:15px;color:#172033!important;line-height:1.55}
  .ma .gsetup .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}.ma .gsetup code{display:block;word-break:break-all;background:#f3f6fb;border:1px solid #dfe5ee;border-radius:8px;padding:8px;font-size:13px;color:#0f1b33!important;margin-top:6px}
  .ma .gsetup input{width:100%;margin-top:6px}.ma .gsetup .ok{font-weight:700;color:#1d6b3a!important}
  .ma .tabs{background:#e7edf8;max-width:100%}.ma .tabs button{min-height:48px;font-size:16px}
  .ma .tabpanel{padding:22px}.ma .account{background:#fff}.ma .account+.account{margin-top:4px}
  .ma .disclosure{margin:16px 0;background:#f8fafc;border:1px solid #dde5f0;border-radius:14px;overflow:hidden}
  .ma .disclosure>summary{padding:14px 16px;cursor:pointer;font-weight:750;color:#16356d!important;font-size:15px;list-style-position:inside;min-height:48px}
  .ma .disclosure[open]>summary{border-bottom:1px solid #dde5f0;background:#eef4ff}
  .ma .disclosure .subpanel{padding:14px 16px;background:#fff}
  .ma .disclosure .subpanel>.panel-title{font-size:16px}
  .ma .disclosure .gsetup{margin:0;border:0;padding:0}
  .ma .disclosure .form{margin-top:0!important}
  .ma .tab-shortcut{margin-top:8px;font-size:13px;color:#51607a!important}
  .ma #panel-setup>.oppush{margin-top:16px}
  .ma #panel-docs>.actions{margin-bottom:18px!important}
  .ma .disclosure:focus-within{outline-offset:2px}
  /* mail-admin-subtabs-20261210: sub-items open by tab buttons instead of one long scroll */
  .ma .subtabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px;padding:2px 0 6px}.ma .subtabs:empty{display:none}
  .ma .subtab{flex:none;max-width:100%;display:inline-flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;border:1px solid #c9d3e3;background:#fff;color:#36425a!important;font:inherit;font-size:14px;font-weight:700;padding:8px 14px;border-radius:999px;cursor:pointer;white-space:nowrap;min-height:40px}
  .ma .subtab[aria-selected=true]{background:#14306e;border-color:#14306e;color:#fff!important}
  .ma .subtab:focus-visible{outline:3px solid #6386d9;outline-offset:2px}
  .ma .subtab .dot{width:8px;height:8px;border-radius:50%;background:#d29a2f}.ma .subtab .dot.ok{background:#2f9d5c}.ma .subtab .dot.bad{background:#c43c3c}
  .ma .subpane[hidden]{display:none}
  .ma .push-targets{margin-top:14px;padding:12px 14px;border:1px solid #dfe5ee;border-radius:12px;background:#fff}.ma .push-targets h3{font-size:16px;margin:0 0 6px}.ma .push-targets ul{margin:8px 0 0;padding-left:18px}
  @media(max-width:780px){.ma .tabpanel{padding:14px}.ma .disclosure .subpanel{padding:12px}.ma .tabs button{flex:1 1 0;min-width:0;font-size:14px;padding:10px 4px}}
  @media(min-width:781px){.ma .form{grid-template-columns:1fr 1fr 180px}.ma .form .checks,.ma .form .submit{grid-column:1/-1}.ma .form .submit{justify-self:start;min-width:200px}}
  @media(max-width:780px){.ma .form.docform .field,.ma .form.docform .field.query{grid-column:1/-1}.ma .form.docform .field.day{grid-column:span 3}.ma .smssteps .btn{margin:6px 0 0;display:flex}.ma .intro{align-items:flex-start}.ma .actions .btn{flex:1 1 calc(50% - 4px);min-width:0;padding:10px 8px;font-size:14px}.ma .form .submit{width:100%}.ma .tabs button{flex:1 1 0;min-width:0}.ma .tabs{gap:4px}}
  @media(max-width:380px){.ma .top{gap:6px}.ma .top strong{font-size:14px}.ma .top span{display:none}.ma .top a,.ma .top .switch,.ma .mhub .switch{padding:7px 8px;font-size:12px}.ma .intro{flex-wrap:wrap}.ma .panel-head .btn{width:100%}}
  .agentaccess{margin:14px 0;padding:14px;border:1px solid #cbd5e1;border-radius:14px;background:#f8fafc}.agent-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;padding:10px 0;border-top:1px solid #e2e8f0}.agent-row[data-status=pending]{background:#fffbeb}</style></head><body><div class="ma" data-ekodi-page-scroll><header class="mhub-head">${mailHubBar('admin')}</header><main class="wrap mhub-page" data-mhub-content>
  <section class="intro"><div><h1 id="hubTitle">메일함</h1><p id="hubHint">기관마다 권한은 그대로 분리해서 관리합니다.</p></div><span class="badge" id="state">인증 확인 중</span></section>
  ${mailBoxTabs('accounts')}
  <section class="scopebar"><label for="scopeSelect">관리 범위</label><select id="scopeSelect" aria-label="관리 범위 선택"></select><button class="btn primary" type="button" id="scopeQuery">조회</button><p class="scopehint" id="scopeHint"></p></section>
<nav class="tabs" role="tablist" aria-label="메일 · 문서 · 알림" hidden><button type="button" role="tab" id="tab-accounts" data-tab="accounts" aria-selected="true" aria-controls="panel-accounts" tabindex="0">메일 관리<span class="count" id="accountCount">0</span></button><button type="button" role="tab" id="tab-docs" data-tab="docs" aria-selected="false" aria-controls="panel-docs" tabindex="-1">문서 관리</button><button type="button" role="tab" id="tab-setup" data-tab="setup" aria-selected="false" aria-controls="panel-setup" tabindex="-1">휴대폰 알림</button></nav>
  <section class="tabpanel mhub-scroll" role="tabpanel" id="panel-accounts" aria-labelledby="tab-accounts"><div class="panel-head"><h2 class="panel-title" id="scopeTitle">메일 계정</h2><button class="btn" type="button" id="accountQuickAdd" hidden>＋ 메일 계정 등록</button></div><div class="subtabs" id="accountTabs" role="tablist" aria-label="메일 계정 선택"></div><div class="accounts" id="accounts"><div class="empty">계정을 불러오는 중입니다.</div></div><div class="links" id="workspaceLinks"></div></section>
  <section class="agentaccess" id="agentAccess" hidden><h2 class="panel-title">AI 작업 사용 승인</h2><p class="note">에코디 작업 AI가 메일을 쓰려면 여기서 승인해야 합니다. 승인한 발신 도메인의 메일만 <b>읽기 전용</b>으로 열리고, 기간이 지나면 자동으로 닫힙니다. 언제든 회수할 수 있습니다.</p><div id="agentList"></div></section>
  <section class="tabpanel" role="tabpanel" id="panel-add" aria-labelledby="tab-add" hidden><h2 class="panel-title">새 메일 계정 등록</h2><form class="form" id="accountForm"><div class="field"><label for="displayName">표시 이름</label><input id="displayName" type="text" placeholder="예: 에코디비즈"></div><div class="field"><label for="emailAddress">이메일 주소</label><input id="emailAddress" type="email" required placeholder="name@example.com"></div><div class="field"><label for="provider">메일 종류</label><select id="provider"><option value="">자동 감지</option><option value="gmail">Gmail</option><option value="outlook">Outlook / Microsoft</option><option value="naver">Naver</option><option value="daum">Daum</option><option value="kakao">Kakao</option><option value="generic-imap">기타 IMAP</option></select></div><div class="checks"><label class="check grant-option"><input id="grantSelfRead" type="checkbox">내 읽기</label><label class="check grant-option"><input id="grantSelfSend" type="checkbox">내 발송</label></div><button class="btn primary submit" type="submit">계정 등록</button></form><p class="note" style="margin-top:12px">등록한 뒤 「메일 계정」 탭에서 <b>Google 연결</b>을 눌러야 실제로 읽기·발송이 됩니다.</p></section>
  <section class="tabpanel mhub-scroll" role="tabpanel" id="panel-docs" aria-labelledby="tab-docs" hidden>
    <h2 class="panel-title">문서 요청과 발행 관리</h2>
    <p class="note lead">메일에서 발행 요청을 찾아 대장에 올립니다. <b>자동으로 발행하지는 않습니다</b>. 거래증빙과 담당자 승인 후 처리하며, 전자세금계산서는 에코디 Finance에서 발행합니다.</p>
    <div id="docNoAccount" class="emptybox" hidden><p id="docNoAccountText"></p><button class="btn primary" type="button" id="docGoAccounts">메일 계정 연결하러 가기</button></div>
    <form id="documentRuleForm" class="form docform">
      <div class="field"><label for="docAccount">요청 메일 계정</label><select id="docAccount" required></select></div>
      <div class="field"><label for="docKind">요청 문서 종류</label><select id="docKind"><option value="tax_invoice">전자세금계산서</option><option value="sales_certificate">매출확인서</option></select></div>
      <div class="field query"><label for="docQuery">Gmail 검색어</label><input type="text" id="docQuery" required maxlength="180" placeholder="예: 한국전력 세금계산서"></div>
      <div class="field day"><label for="docFrom">시작일(매월)</label><input id="docFrom" type="number" min="1" max="31" value="20"></div>
      <div class="field day"><label for="docTo">종료일(매월)</label><input id="docTo" type="number" min="1" max="31" value="25"></div>
      <button class="btn primary submit" type="submit">메일 자동점검 규칙 저장</button>
    </form>
    <div class="actions" style="margin:14px 0"><button id="docManual" class="btn" type="button">＋ 매출확인서 요청 직접 등록</button><button id="docManualTax" class="btn" type="button">＋ 세금계산서 요청 직접 등록</button><button id="docReload" class="btn" type="button">새로고침</button><a class="btn" href="https://ekodi.kr/admin?route=finance">전자세금계산서 발행 관리</a></div>
    <p id="docNotice" class="note" aria-live="polite"></p>
    <h3 class="panel-title">발행 요청 및 문서 대장</h3><div id="docCases" class="accounts"></div>
    <h3 class="panel-title" style="margin-top:20px">자동점검 규칙</h3><div id="docRules" class="accounts"></div>
  </section>
  <section class="tabpanel mhub-scroll" role="tabpanel" id="panel-setup" aria-labelledby="tab-setup" hidden>
    <h2 class="panel-title">운영 알림</h2><p class="note lead">결제 완료, 새 신청, 새 메일 같은 운영 소식을 휴대폰으로 받습니다. <b>앱 알림</b>은 받을 휴대폰에서 등록하고, <b>문자</b>는 내 안드로이드폰을 통해 무료로 받습니다.</p>
    <p class="note" id="setupAccess">휴대전화 알림은 승인된 운영자 계정에서만 등록할 수 있습니다.</p>
    <section class="oppush" id="opPush" hidden><div><b>휴대폰 운영 알림</b><span id="opPushState">확인 중</span></div><div class="row"><button class="btn primary" type="button" id="opPushBtn">이 기기에서 알림 받기</button><button class="btn" type="button" id="opPushTestBtn" disabled>휴대전화 알림 시험</button></div><p class="note" role="status" id="opPushTestState">시험 알림을 누르면 휴대전화에 실제 표시되는지 확인할 수 있습니다.</p></section>
<section id="opSms" hidden>
      <p class="smsstate"><span class="status" id="smsBadge">확인 중</span><span class="note" id="smsState"></span></p>
      <ol class="smssteps" id="smsSteps">
        <li>문자를 <b>보낼</b> 안드로이드폰에 무료 앱 MacroDroid를 설치합니다. <a class="btn" target="_blank" rel="noopener" href="https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid">Play 스토어 열기</a></li>
        <li>MacroDroid 「변수」에서 문자열 변수를 만들고 이름을 <code>ekodi_sms</code>로 정합니다. <button class="btn" type="button" data-copy="ekodi_sms">이름 복사</button></li>
        <li>「매크로 추가」 → 트리거 「웹훅(URL)」 → 식별자에 <code>ekodi</code>를 적고, 보이는 주소를 복사합니다.</li>
        <li>같은 매크로의 동작에서 「SMS 보내기」 → 받을 전화번호 입력 → 내용 칸의 「…」에서 변수 <code>ekodi_sms</code>를 고르고 저장합니다. 문자 권한은 「허용」을 누릅니다.</li>
        <li>복사한 주소를 아래에 붙여넣고 「저장」한 뒤 「문자 시험」을 누릅니다.</li>
      </ol>
      <form class="smsform" id="smsForm"><div class="field"><label for="smsUrl">MacroDroid 웹훅 주소</label><input id="smsUrl" type="password" autocomplete="off" inputmode="url" placeholder="https://trigger.macrodroid.com/…/ekodi"></div>
        <div class="checks"><label class="check"><input type="checkbox" id="smsEnabled" checked>문자 알림 켜기</label><label class="check"><input type="checkbox" id="smsMail">새 메일도 문자로 받기</label></div>
        <div class="actions"><button class="btn primary" type="submit" id="smsSave">저장</button><button class="btn" type="button" id="smsTest" disabled>문자 시험</button><button class="btn danger" type="button" id="smsClear" hidden>연결 지우기</button></div>
        <p class="note" role="status" id="smsMsg"></p></form>
      <p class="note" style="margin-top:12px">에코디 이용료는 없고, 문자는 보내는 휴대폰의 요금제로 나갑니다(문자 무제한이 아니면 통신사 요금이 붙을 수 있습니다). 문자에는 알림 제목만 담기며, 제목은 MacroDroid 서버를 거칩니다. 받을 전화번호는 휴대폰 앱에만 저장됩니다. 하루 최대 30건, 같은 내용은 10분에 한 번만 보냅니다. 아이폰은 보내는 휴대폰으로 쓸 수 없지만 받을 수는 있습니다.</p>
    </section>
<section class="gsetup" id="gSetup" hidden><h2>Gmail 연결 설정 (휴대폰으로 가능)</h2><p id="gSetupState">Google 연결용 보안 비밀번호를 한 번만 등록하면 Gmail 연결이 열립니다. 아래 순서대로 누르세요.</p><ol>
<li><b>Gmail API 켜기</b> — 열리는 화면에서 「사용」을 누릅니다.<div class="row"><a class="btn" target="_blank" rel="noopener" href="https://console.cloud.google.com/apis/library/gmail.googleapis.com?project=ekodi-platform">Gmail API 화면 열기</a></div></li>
<li><b>리디렉션 주소 추가</b> — 클라이언트 화면 「승인된 리디렉션 URI」에서 「URI 추가」 → 아래 주소 붙여넣기 → 「저장」.<code id="gRedirect">https://ekodi.kr/api/mail/control/oauth/google/callback</code><div class="row"><button class="btn" type="button" id="gCopyRedirect">주소 복사</button><a class="btn" target="_blank" rel="noopener" id="gClientLink" href="https://console.cloud.google.com/auth/clients?project=ekodi-platform">클라이언트 화면 열기</a></div></li>
<li><b>보안 비밀번호 만들기</b> — 같은 클라이언트 화면에서 「보안 비밀번호 추가」 → 새로 보이는 <b>GOCSPX-</b>로 시작하는 값을 복사합니다. (기존 비밀번호는 지우지 마세요.)</li>
<li><b>여기에 붙여넣고 저장</b><input id="gSecret" type="password" autocomplete="off" placeholder="GOCSPX-로 시작하는 값 붙여넣기"><div class="row"><button class="btn primary" type="button" id="gSave">암호화해서 저장</button></div></li>
<li><b>(앱이 「테스트」 상태일 때만)</b> 테스트 사용자에 연결할 Gmail 주소를 추가합니다.<div class="row"><a class="btn" target="_blank" rel="noopener" href="https://console.cloud.google.com/auth/audience?project=ekodi-platform">테스트 사용자 화면 열기</a></div></li>
</ol></section>
  </section>
  <section class="tabpanel" role="tabpanel" id="panel-help" aria-labelledby="tab-help" hidden><h2 class="panel-title">도움말</h2><ul class="note"><li>Gmail은 Google 공식 연결(OAuth)을 쓰고, 읽기와 발송 동의를 따로 받습니다.</li><li>에코디 운영 알림을 보내려면 ekodibiz@gmail.com을 <b>읽기·발송</b>으로 연결하세요.</li><li>Outlook·Naver·Daum·Kakao·기타 IMAP은 계정 등록만 가능하며, 연결 기능은 준비 중입니다.</li><li>비밀번호·refresh token은 이 화면이나 계정 레지스트리에 평문 저장하지 않습니다.</li></ul></section>
  </main></div>${mailHubFooter()}<script type="module">
  import{createClient}from'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
  ${MAIL_HUB_CLIENT_JS}
  const SB='${SUPABASE_URL}',KEY='${DEFAULT_KEY}',CONTROL='https://ekodi.kr/api/mail/control',sb=createClient(SB,KEY,{auth:{persistSession:true,detectSessionInUrl:false}}),$=id=>document.getElementById(id);
  let token='',model=null,current=null,selectedAccountId='';
  async function api(path,init={}){const r=await fetch(CONTROL+path,{...init,headers:{authorization:'Bearer '+token,'content-type':'application/json',...(init.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||'메일 관리 요청 실패'),{code:d.code||'MAIL_ADMIN_ERROR',status:r.status});return d}
  function rows(){return[{type:'person',key:model.person.id,label:'내 개인 메일',sub:model.person.email,canManage:true},...model.workspaces.map(w=>({type:'workspace',key:w.workspaceId,slug:w.workspaceSlug,label:w.workspaceName,sub:w.activityRoleLabel||w.authorizationRole,canManage:w.canManage}))]}
  const STATUS={connected:['연결됨','ok'],pending_oauth:['Google 연결 대기',''],pending_connection:['연결 대기',''],pending_service_connection:['위임 연결 대기',''],disconnected:['연결 해제됨','bad'],error:['확인 필요','bad'],reauth_required:['다시 연결 필요','bad']};
  // Progressive disclosure: retain #add and #help deep-links without extra primary tabs.
  function foldPanel(id,hostId,label,detailsId){const panel=$(id),host=$(hostId),box=document.createElement('details'),summary=document.createElement('summary');box.id=detailsId;box.className='disclosure';summary.textContent=label;panel.hidden=false;panel.classList.remove('tabpanel');panel.classList.add('subpanel');panel.removeAttribute('role');panel.removeAttribute('aria-labelledby');box.append(summary,panel);host.append(box);return box}
  const addDetails=foldPanel('panel-add','panel-accounts','메일 계정 등록','accountAddDetails');
  const helpDetails=foldPanel('panel-help','panel-setup','연결 및 알림 도움말','helpDetails');
  const googleDetails=document.createElement('details'),googleSummary=document.createElement('summary');googleDetails.id='googleAdvancedDetails';googleDetails.className='disclosure';googleSummary.textContent='Gmail 초기 연결 고급 설정 · 필요할 때만 열기';googleDetails.append(googleSummary,$('gSetup'));googleDetails.hidden=true;$('panel-accounts').append(googleDetails);$('panel-accounts').append($('agentAccess'));
  const ruleDetails=document.createElement('details'),ruleSummary=document.createElement('summary');ruleDetails.id='ruleCreateDetails';ruleDetails.className='disclosure';ruleSummary.textContent='＋ 자동점검 규칙 추가';ruleDetails.append(ruleSummary,$('docNoAccount'),$('documentRuleForm'));$('panel-docs').insertBefore(ruleDetails,$('docRules').previousElementSibling);
  // mail-admin-subtabs-20261210: each primary tab shows its sub-items behind tab buttons.
  function tabKeys(nav,e,b){const list=[...nav.querySelectorAll('[role=tab]')],i=list.indexOf(b);let n;if(e.key==='ArrowRight')n=(i+1)%list.length;else if(e.key==='ArrowLeft')n=(i-1+list.length)%list.length;else if(e.key==='Home')n=0;else if(e.key==='End')n=list.length-1;else return;e.preventDefault();list[n].click();list[n].focus()}
  function subTabs(key,label,groups){const mark=document.createComment('subtabs-'+key),first=groups[0].nodes.find(Boolean);first.before(mark);const nav=document.createElement('div');nav.className='subtabs sectiontabs';nav.setAttribute('role','tablist');nav.setAttribute('aria-label',label);const ctl={nav,selected:groups[0].id,select(id){if(!groups.some(g=>g.id===id))id=groups[0].id;ctl.selected=id;for(const g of groups){const on=g.id===id;g.btn.setAttribute('aria-selected',String(on));g.btn.tabIndex=on?0:-1;g.pane.hidden=!on;if(on&&g.onShow)g.onShow()}}};for(const g of groups){const pane=document.createElement('div'),b=document.createElement('button');pane.className='subpane';pane.id='sub-'+key+'-'+g.id;pane.setAttribute('role','tabpanel');b.type='button';b.className='subtab';b.id='subtab-'+key+'-'+g.id;b.setAttribute('role','tab');b.setAttribute('aria-controls',pane.id);pane.setAttribute('aria-labelledby',b.id);b.textContent=g.label;b.onclick=()=>ctl.select(g.id);b.onkeydown=e=>tabKeys(nav,e,b);for(const n of g.nodes)if(n)pane.append(n);g.pane=pane;g.btn=b;nav.append(b)}mark.replaceWith(nav,...groups.map(g=>g.pane));ctl.select(groups[0].id);return ctl}
  // 메일 관리도 다른 화면처럼 세부 항목을 탭으로 나눠 한 화면에 담는다(예전: 아래로 길게 이어짐).
  const accountSections=subTabs('accounts','메일 관리 세부 항목',[{id:'list',label:'계정',nodes:[$('accountTabs'),$('accounts'),$('workspaceLinks')]},{id:'add',label:'계정 등록',nodes:[addDetails],onShow:()=>{addDetails.open=true}},{id:'google',label:'연결 설정',nodes:[googleDetails],onShow:()=>{googleDetails.open=true}},{id:'agent',label:'AI 사용 승인',nodes:[$('agentAccess')]}]);
  const docTabs=subTabs('docs','문서 관리 세부 항목',[{id:'cases',label:'발행 요청 대장',nodes:[$('docNotice'),$('docCases').previousElementSibling,$('docCases')]},{id:'rules',label:'자동점검 규칙',nodes:[ruleDetails,$('docRules').previousElementSibling,$('docRules')],onShow:()=>foldRuleForm()},{id:'manual',label:'직접 등록',nodes:[$('docManual').parentElement]}]);
  const setupTabs=subTabs('setup','휴대폰 알림 세부 항목',[{id:'push',label:'알림 받기',nodes:[$('setupAccess'),$('opPush')]},{id:'sms',label:'문자로 받기',nodes:[$('opSms')]},{id:'help',label:'도움말',nodes:[helpDetails],onShow:()=>{helpDetails.open=true}}]);
  addEventListener('hashchange',()=>{const n=location.hash.slice(1);if(['accounts','docs','setup','add','google','agent','help'].includes(n))showTab(n)});function showTab(name){const requested=name;if(name==='add'){name='accounts';accountSections.select('add')}else if(name==='agent'||name==='google'){accountSections.select(name);name='accounts'}else if(name==='accounts')accountSections.select('list');else if(name==='help'){name='setup';setupTabs.select('help');helpDetails.open=true}if(!['accounts','docs','setup'].includes(name))name='accounts';document.querySelectorAll('[data-tab]').forEach(b=>{const selected=b.dataset.tab===name;b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1});['accounts','docs','setup'].forEach(t=>{$('panel-'+t).hidden=t!==name});$('hubTitle').textContent={accounts:'메일함',docs:'문서 관리',setup:'휴대폰 알림'}[name];$('hubHint').hidden=$('state').hidden=name==='setup';document.querySelector('.scopebar').hidden=name==='setup';const hash=requested==='google'||['add','agent','help'].includes(requested)?requested:name;const box=$('mailBoxTabs');box.hidden=name!=='accounts';box.querySelectorAll('[data-mbox]').forEach(a=>{if(a.dataset.mbox===hash)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});if(location.hash!=='#'+hash)history.replaceState({},document.title,location.pathname+location.search+'#'+hash);mhubSyncActive()}
  document.querySelectorAll('[data-tab]').forEach(b=>{b.onclick=()=>showTab(b.dataset.tab);b.onkeydown=e=>{const tabs=[...document.querySelectorAll('[data-tab]')],i=tabs.indexOf(b);let next;if(e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowLeft')next=(i-1+tabs.length)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();showTab(tabs[next].dataset.tab);tabs[next].focus()}});
  $('accountQuickAdd').onclick=()=>{showTab('add');addDetails.scrollIntoView({behavior:'smooth',block:'start'})};
  function selectScope(s){current=s;$('scopeSelect').value=s.type+':'+s.key;$('scopeHint').textContent=s.sub+(s.canManage?'':' · 조회 전용');document.querySelectorAll('.grant-option').forEach(x=>x.style.display=s.type==='workspace'?'inline-flex':'none');if(s.type!=='workspace'){$('grantSelfRead').checked=true;$('grantSelfSend').checked=true}else{$('grantSelfRead').checked=false;$('grantSelfSend').checked=false}$('scopeTitle').textContent=s.label+' · 메일 계정';document.querySelector('.scopebar').removeAttribute('data-changed');renderAccounts();renderLink();renderDocAccounts();return loadDocuments()}
  function renderScopes(preferred=null){const sel=$('scopeSelect');sel.replaceChildren(...rows().map(s=>{const o=document.createElement('option');o.value=s.type+':'+s.key;o.textContent=s.label+' — '+s.sub;return o}));// EKODI-MAIL-SCOPE-QUERY-001: 고르기만 해서는 바뀌지 않고 「조회」를 눌러야 불러온다.
    const picked=()=>rows().find(s=>s.type+':'+s.key===sel.value),bar=document.querySelector('.scopebar');
    sel.onchange=()=>{const t=picked(),changed=!!t&&(t.type!==current?.type||t.key!==current?.key);bar.toggleAttribute('data-changed',changed);$('state').textContent=changed?'「조회」를 누르면 바뀝니다':'조회 완료'};
    $('scopeQuery').onclick=async()=>{const t=picked(),b=$('scopeQuery');if(!t||b.disabled)return;b.disabled=sel.disabled=true;b.textContent='조회 중…';try{await refresh({type:t.type,key:t.key})}catch(e){$('state').textContent='조회하지 못했습니다: '+e.message}finally{b.disabled=sel.disabled=false;b.textContent='조회'}};
    const target=preferred&&rows().find(s=>s.type===preferred.type&&s.key===preferred.key);return selectScope(target||rows()[0])}
  function accountButton(label,fn,kind=''){const b=document.createElement('button');b.type='button';b.className='btn'+(kind?' '+kind:'');b.textContent=label;b.onclick=fn;return b}
  function googleGuide(email,href){const o=document.createElement('div');o.id='gGuide';o.setAttribute('role','dialog');o.style.cssText='position:fixed;inset:0;z-index:50;background:rgba(15,23,42,.55);display:flex;align-items:flex-end;justify-content:center;padding:12px';const c=document.createElement('div');c.style.cssText='background:#fff;color:#0f172a;border-radius:18px;max-width:520px;width:100%;padding:20px 18px;font-size:17px;line-height:1.55';const h=document.createElement('h3');h.textContent='Google 화면에서 이렇게 누르세요';h.style.cssText='margin:0 0 10px;font-size:19px';const ol=document.createElement('ol');ol.style.cssText='margin:0 0 14px;padding-left:22px';['계정 선택: '+email,'「Google에서 확인하지 않은 앱」 경고가 나오면 왼쪽 아래 「고급」','맨 아래 「ekodi.kr(으)로 이동(안전하지 않음)」','권한 체크박스를 모두 선택하고 「계속」'].forEach(t=>{const li=document.createElement('li');li.textContent=t;li.style.margin='6px 0';ol.append(li)});const note=document.createElement('p');note.textContent='EKODI가 Google 보안 심사를 받기 전이라 뜨는 정상 안내입니다. 「안전한 페이지로 돌아가기」를 누르면 연결이 취소됩니다.';note.style.cssText='margin:0 0 14px;font-size:14px;color:#475569';const go=document.createElement('a');go.href=href;go.textContent='Google로 이동';go.className='btn primary';go.style.cssText='display:block;text-align:center;padding:14px;border-radius:12px;background:#1d4ed8;color:#fff;font-weight:700;text-decoration:none';const x=document.createElement('button');x.type='button';x.textContent='취소';x.style.cssText='display:block;width:100%;margin-top:8px;padding:12px;border:0;background:transparent;color:#475569;font-size:16px';x.onclick=()=>{o.remove();$('state').textContent=''};c.append(h,ol,note,go,x);o.append(c);document.getElementById('gGuide')?.remove();document.body.append(o)}async function connectGoogle(a,capability){try{$('state').textContent='Google 연결 준비';const d=await api('/accounts/'+a.id+'/connect/google',{method:'POST',body:JSON.stringify({capability})});googleGuide(a.emailAddress,d.authorizeUrl)}catch(e){$('state').textContent='연결 확인 필요';alert(e.message)}}
  async function disconnectAccount(a){if(!confirm(a.emailAddress+' 연결을 해제할까요? 메일 원본은 삭제되지 않습니다.'))return;try{await api('/accounts/'+a.id+'/disconnect',{method:'POST',body:'{}'});await refresh({type:current.type,key:current.key})}catch(e){alert(e.message)}}
  async function saveSelfGrant(a,read,send){try{await api('/accounts/'+a.id+'/grants/self',{method:'PUT',body:JSON.stringify({read,send})});await refresh({type:current.type,key:current.key})}catch(e){alert(e.message)}}
  function renderAccountTabs(list){const nav=$('accountTabs');if(!list.some(a=>String(a.id)===selectedAccountId))selectedAccountId=list.length?String(list[0].id):'';nav.replaceChildren(...(list.length>1?list.map(a=>{const b=document.createElement('button'),dot=document.createElement('span'),st=STATUS[a.connectionStatus]||['확인 필요',''],on=String(a.id)===selectedAccountId;b.type='button';b.className='subtab';b.setAttribute('role','tab');b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;b.title=a.emailAddress+' · '+st[0];dot.className='dot'+(a.connectionStatus==='connected'&&a.readScope===false?'':st[1]?' '+st[1]:'');dot.setAttribute('aria-hidden','true');const nm=a.displayName||a.emailAddress,dup=list.filter(x=>(x.displayName||x.emailAddress)===nm).length>1;const sameMail=list.filter(x=>x.emailAddress===a.emailAddress).length>1;b.append(dot,document.createTextNode(dup?nm+' · '+a.emailAddress.split('@')[0]+(sameMail?' ('+st[0]+')':''):nm));b.onclick=()=>{selectedAccountId=String(a.id);renderAccounts()};b.onkeydown=e=>tabKeys(nav,e,b);return b}):[]));return list.length>1?list.filter(a=>String(a.id)===selectedAccountId):list}
  function renderAccounts(){const all=(model.accounts||[]).filter(a=>a.ownerType===current.type&&(a.ownerType==='person'||a.ownerKey===current.key));$('accountCount').textContent=String(all.length);const list=renderAccountTabs(all);$('accounts').replaceChildren(...(list.length?list.map(a=>{const d=document.createElement('article');d.className='account';const head=document.createElement('div'),left=document.createElement('div'),name=document.createElement('div'),meta=document.createElement('div'),tag=document.createElement('span'),actions=document.createElement('div');head.className='account-head';name.className='account-name';meta.className='account-meta';actions.className='actions';name.textContent=a.displayName||a.emailAddress;meta.textContent=a.emailAddress+' · '+a.providerLabel;const st=STATUS[a.connectionStatus]||['확인 필요',''];const noRead=a.connectionStatus==='connected'&&a.readScope===false;tag.className='status'+(noRead?'':st[1]?' '+st[1]:'');tag.textContent=noRead?'메일 읽기 권한 필요':st[0];left.append(name,meta);head.append(left,tag);d.append(head);if(noRead){const need=document.createElement('p');need.className='account-help';need.textContent='Google 연결은 되어 있지만 메일 읽기 권한이 없습니다(주소록만 연결된 계정). 아래 버튼으로 읽기·발송 권한을 추가하세요.';const go=document.createElement('div');go.className='actions';go.append(accountButton('Gmail 읽기·발송 연결',()=>connectGoogle(a,'read_send'),'primary'));d.append(need,go)}if(a.provider==='gmail'&&a.connectionStatus!=='connected'){const help=document.createElement('p');help.className='account-help';help.textContent=a.credentialUnreadable?'보관된 연결 정보를 지금 열쇠로 열 수 없어 메일을 읽지 못합니다. 아래 버튼으로 한 번만 다시 연결하면 됩니다.':a.lastError==='google_access_denied'?'지난 연결 시도가 Google에서 거부되었습니다. 이 Gmail이 앱 테스트 사용자로 등록되어 있는지 확인한 뒤 다시 연결하세요.':'아래 버튼을 눌러 Google 화면에서 '+a.emailAddress+'(으)로 로그인하고 권한을 허용하세요.';d.append(help)}if(a.ownerType==='workspace'&&a.permissions?.manage){const box=document.createElement('div'),r=document.createElement('label'),rc=document.createElement('input'),sn=document.createElement('label'),sc=document.createElement('input');box.className='perms';rc.type=sc.type='checkbox';rc.checked=Boolean(a.permissions?.read);sc.checked=Boolean(a.permissions?.send);r.append(rc,document.createTextNode('내 읽기'));sn.append(sc,document.createTextNode('내 발송'));box.append(r,sn,accountButton('내 권한 저장',()=>saveSelfGrant(a,rc.checked,sc.checked)));d.append(box)}if(a.provider==='gmail'&&a.permissions?.manage){if(a.connectionStatus!=='connected'){actions.append(accountButton('Gmail 읽기·발송 연결',()=>connectGoogle(a,'read_send'),'primary'),accountButton('Gmail 읽기 연결',()=>connectGoogle(a,'read')))}else{actions.append(accountButton('발송 권한 추가',()=>connectGoogle(a,'send')),accountButton('권한 다시 연결',()=>connectGoogle(a,'read_send')),accountButton('연결 해제',()=>disconnectAccount(a),'danger'))}}else if(a.provider!=='gmail'){const wait=document.createElement('span');wait.className='status';wait.textContent='연결 기능 준비 중';actions.append(wait);if(a.provider==='generic-imap'){const help=document.createElement('p');help.className='account-help';help.textContent='이 주소로 온 메일이 다른 Gmail로 전달되고 있다면, 그 Gmail 계정을 추가해 연결하면 이 주소의 메일도 함께 볼 수 있습니다.';d.append(help)}}if(a.connectionStatus==='connected'&&a.permissions?.read){const open=document.createElement('a');open.className='btn';open.href='/mail/?account='+encodeURIComponent(a.id);open.target='_top';open.textContent='메일 보기';actions.append(open)}if(actions.childNodes.length)d.append(actions);return d}):[Object.assign(document.createElement('div'),{className:'empty',textContent:'등록된 메일 계정이 없습니다. 위의 「메일 계정 등록」에서 추가하세요.'})]))}
  function renderLink(){const box=$('workspaceLinks');box.replaceChildren();if(current?.type==='workspace'&&current.slug){const a=document.createElement('a');a.href='https://ekodi.kr/'+encodeURIComponent(current.slug)+'/admin/mail';a.textContent='기관 메일 도메인·주소 상세설정';box.append(a)}}

  let documentModel={rules:[],cases:[]};
  function docText(tag,value,className=''){const n=document.createElement(tag);n.textContent=String(value??'');if(className)n.className=className;return n}
  function docButton(label,action,kind=''){const b=docText('button',label,'btn '+kind);b.type='button';b.addEventListener('click',action);return b}
  const DOC_STATUS={REVIEW:['검토 필요',''],APPROVED:['승인됨','ok'],ISSUED:['발행 완료','ok']};
  function when(v){const t=new Date(v);return v&&Number.isFinite(t.getTime())?t.toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):'없음'}
  function docNotice(message){$('docNotice').textContent=message}
  function renderDocAccounts(){
    const sel=$('docAccount');if(!sel||!model)return;
    const list=(model.accounts||[]).filter(a=>current?.type==='workspace'&&a.ownerType==='workspace'&&a.ownerKey===current.key&&a.permissions?.manage&&a.permissions?.read&&a.provider==='gmail');
    sel.replaceChildren(...list.map(a=>{const o=document.createElement('option');o.value=a.id;o.textContent=a.emailAddress+(a.connectionStatus==='connected'?' · 연결됨':' · 인증 필요');return o}));
    const solar=list.find(a=>a.emailAddress==='ekodisolar@gmail.com');
    $('docNoAccount').hidden=!!list.length;$('documentRuleForm').hidden=!list.length;
    $('docNoAccountText').textContent=current?.type==='workspace'?current.label+'에 연결된 Gmail이 없습니다. 메일 계정을 먼저 연결하면 자동점검 규칙을 만들 수 있습니다.':'위의 관리 범위에서 사이트를 고르고 「조회」를 누르면 규칙을 만들 수 있습니다.';
    $('docGoAccounts').hidden=current?.type!=='workspace';$('docGoAccounts').onclick=()=>showTab('accounts');
    if(solar){sel.value=solar.id;$('docKind').value='tax_invoice';if(!$('docQuery').value)$('docQuery').value='"한국전력" "세금계산서"'}
  }
  async function loadDocuments(){
    if(!current||current.type!=='workspace'){documentModel={rules:[],cases:[]};renderDocModel();docNotice('사이트를 선택하면 해당 사이트의 발행 요청과 문서를 확인할 수 있습니다.');return}
    try{const data=await api('/documents/overview?workspace='+encodeURIComponent(current.slug));documentModel=data;renderDocModel();docNotice('')}
    catch(e){documentModel={rules:[],cases:[]};renderDocModel();docNotice('문서 대장을 확인할 수 없습니다: '+e.message)}
  }
  // 규칙이 없으면 입력칸을 바로 펼치고, 있으면 「추가」 줄로 접어 둔다. 범위를 바꿔 조회할 때마다 다시 맞춘다.
  function foldRuleForm(){const has=(documentModel.rules||[]).length>0;ruleDetails.toggleAttribute('data-optional',has);ruleDetails.open=!has}
  function renderDocModel(){foldRuleForm();
    const ruleBox=$('docRules'),caseBox=$('docCases');ruleBox.replaceChildren();caseBox.replaceChildren();
    for(const r of documentModel.rules||[]){
      const d=document.createElement('article');d.className='account';d.append(docText('strong',r.document_type==='tax_invoice'?'전자세금계산서 요청':'매출확인서 요청'));
      d.append(docText('p',r.search_query+' · 매월 '+r.day_from+'~'+r.day_to+'일 · '+(r.active?'점검 설정':'중단'),'note'));
      d.append(docText('p','마지막 전체 점검 완료: '+(r.last_checked_kst_day||'없음')+' · 최근 확인: '+when(r.last_checked_at)+(r.last_error?' · 오류: '+r.last_error:''),'note'));
      d.append(docButton('지금 메일 확인',async()=>{try{docNotice('메일 확인 중');const x=await api('/documents/rules/'+r.id+'/sync',{method:'POST',body:JSON.stringify({workspace:current.slug})});await loadDocuments();docNotice('이번 페이지 조회 '+x.scanned+'건 · 신규 요청 '+x.inserted+'건'+(x.hasMore?' · 다음 페이지가 남아 있습니다. 자동 점검 또는 이 버튼으로 계속 진행합니다.':' · 이번 검색 전체 확인 완료'))}catch(e){docNotice(e.code==='MAIL_PAGE_CURSOR_LOOP'?'메일 제공자의 이어받기 위치가 만료되었을 수 있습니다. 「처음부터 다시 점검」을 눌러주세요.':e.message)}},'primary'));
      if(r.active)d.append(docButton('처음부터 다시 점검',async()=>{if(!confirm('현재 점검 위치만 초기화합니다. 접수된 요청과 승인 기록은 보존됩니다. 진행할까요?'))return;try{await api('/documents/rules/'+r.id+'/reset',{method:'POST',body:JSON.stringify({workspace:current.slug})});await loadDocuments();docNotice('검색 위치를 초기화했습니다. 다음 점검에서 첫 페이지부터 중복 없이 확인합니다.')}catch(e){docNotice(e.message)}}));
      if(r.active)d.append(docButton('규칙 중단',async()=>{if(!confirm('이 사이트의 해당 메일 자동점검을 중단할까요? 기존 요청과 발행 기록은 유지됩니다.'))return;try{await api('/documents/rules/'+r.id+'/disable',{method:'POST',body:JSON.stringify({workspace:current.slug})});await loadDocuments()}catch(e){docNotice(e.message)}},'danger'));
      ruleBox.append(d);
    }
    if(!ruleBox.childNodes.length)ruleBox.append(docText('div','등록된 점검 규칙이 없습니다.','emptybox'));
    for(const r of documentModel.cases||[]){
      const d=document.createElement('article');d.className='account';
      const head=docText('div','','account-head'),st=DOC_STATUS[r.status]||[r.status,''];head.append(docText('strong',r.document_type==='tax_invoice'?'세금계산서':'매출확인서'),docText('span',st[0],'status '+st[1]));d.append(head);
      d.append(docText('p',(r.source_subject||'직접 등록')+' · '+(r.source_from||'관리자 등록'),'note'));
      d.append(docText('p','거래처: '+(r.counterparty||'미확인')+' · 공급가액/매출액 '+Number(r.sale_amount||0).toLocaleString('ko-KR')+'원 · 증빙: '+(r.evidence_reference||'미입력'),'note'));
      if(r.source_type==='mail'&&Number.isSafeInteger(Number(r.account_id))&&Number(r.account_id)>0&&/^[A-Za-z0-9_-]{5,128}$/.test(String(r.source_message_id||'')))d.append(docButton('원본 요청 메일 확인',()=>docShowOriginal(d,r)));
      if(r.status==='REVIEW')d.append(docButton('증빙 검토·승인',()=>docApproveForm(d,r),'primary'));
      if(r.status==='APPROVED'&&r.document_type==='sales_certificate')d.append(docButton('매출확인서 발행',async()=>{if(!confirm('실제 거래와 증빙을 확인했고, 매출확인서를 발행하시겠습니까?'))return;try{await api('/documents/requests/'+r.id+'/issue',{method:'POST',body:JSON.stringify({workspace:current.slug})});await loadDocuments()}catch(e){docNotice(e.message)}},'primary'));
      if(r.status==='APPROVED'&&r.document_type==='tax_invoice')d.append(docButton('세금계산서 발행정보 복사',async()=>{const summary=['문서종류: 전자세금계산서(발행 전)','거래처: '+r.counterparty,'공급자: '+r.issuer_name,'매출기간: '+r.sale_period,'공급가액/매출액: '+r.sale_amount,'세액: '+r.tax_amount,'증빙: '+r.evidence_reference].join('\\n');await navigator.clipboard.writeText(summary);docNotice('발행용 정보가 복사되었습니다. 에코디 Finance에서 별도 승인·최종발행을 진행하세요.')}));
      if(r.status==='ISSUED'&&r.document_type==='sales_certificate')d.append(docButton('매출확인서 보기·인쇄',()=>docPrint(r)));
      caseBox.append(d);
    }
    if(!caseBox.childNodes.length)caseBox.append(docText('div','검토할 요청이 없습니다. 「자동점검 규칙」을 만들거나 「직접 등록」으로 시작할 수 있습니다.','emptybox'));
  }
  async function docShowOriginal(box,record){
    // Reuse the mail account's authoritative read permission checks.
    // Source bodies and attachment metadata are displayed only on demand
    // and are never copied into the site document ledger.
    const existing=box.querySelector('[data-original-mail-view]');
    if(existing){existing.hidden=!existing.hidden;return}
    const view=document.createElement('section');view.className='mail-original';view.dataset.originalMailView='true';
    view.append(docText('p','원본 Gmail 메일을 권한 확인 후 불러오는 중입니다.','note'));box.append(view);
    try{
      const response=await api('/accounts/'+Number(record.account_id)+'/messages/'+encodeURIComponent(record.source_message_id));
      const mail=response.message||{};
      const metadata=docText('p','보낸 사람: '+String(mail.from||'확인 필요')+' · 날짜: '+String(mail.date||'확인 필요')+' · 제목: '+String(mail.subject||'제목 없음'),'note');
      const body=document.createElement('pre');body.className='mail-source-body';
      // Never use innerHTML: message bodies are untrusted third-party input.
      body.textContent=String(mail.body||mail.snippet||'(본문 없음)').slice(0,20000);
      const parts=Array.isArray(mail.attachments)?mail.attachments:[];
      const attachmentText=parts.length?parts.map(p=>String(p.filename||'첨부파일').slice(0,180)).join(', '):'목록 없음';
      view.replaceChildren(docText('h4','원본 메일 · 읽기 전용'),metadata,body,docText('p','첨부파일: '+attachmentText,'note'),docText('p','발행 전에 실제 공급자·금액·거래기간과 첨부 증빙을 따로 확인하세요. 이 화면은 세금계산서를 발행하지 않습니다.','note'));
    }catch(error){view.replaceChildren(docText('p','원본 메일을 불러올 수 없습니다: '+error.message,'note'))}
  }
  function docApproveForm(box,record){
    if(box.querySelector('form'))return;
    const f=document.createElement('form');f.className='form';f.style.marginTop='12px';
    const fields=[['counterparty','거래처 / 공급받는 자'],['issuerName','발행 사업자명'],['salePeriod','매출 기간(예: 2026-10)'],['saleAmount','매출액 또는 공급가액(원)'],['taxAmount','부가세액(원)'],['evidenceReference','원본 증빙 번호·거래 명세']];
    const controls={};
    for(const [key,label] of fields){const wrap=document.createElement('label');wrap.className='field';wrap.append(docText('span',label));const el=document.createElement('input');el.required=true;el.type=['saleAmount','taxAmount'].includes(key)?'number':'text';if(el.type==='number'){el.min='0';el.step='1';el.value='0'}else{el.maxLength=key==='evidenceReference'?500:120}wrap.append(el);f.append(wrap);controls[key]=el}
    f.append(docText('p',record.source_type==='mail'?'승인 시 EKODI가 원본 Gmail의 존재·발신자·제목·날짜를 다시 확인합니다. 먼저 원본 메일을 열어 거래증빙·금액을 독립적으로 확인하세요. 이메일만으로 매출이 입증되지는 않습니다.':'등록된 원본 증빙을 직접 검토하고 거래금액·발행 사업자·기간을 확인하세요.','note'));
    const b=docButton('검토 완료 · 승인',()=>{} ,'primary');b.type='submit';b.onclick=null;f.append(b);
    f.onsubmit=async e=>{e.preventDefault();const data={workspace:current.slug};for(const [key]of fields)data[key]=controls[key].value;try{await api('/documents/requests/'+record.id+'/approve',{method:'POST',body:JSON.stringify(data)});await loadDocuments()}catch(err){const hints={SOURCE_MAIL_CHANGED:'원본 메일의 발신자·제목·날짜가 접수 기록과 일치하지 않습니다. 승인하지 않았습니다. 관리자에게 확인하세요.',SOURCE_MAIL_READ_FORBIDDEN:'원본 메일을 읽을 계정별 권한이 없어 승인할 수 없습니다.',SOURCE_MAIL_NOT_CONNECTED:'Gmail 연결이 해제됐습니다. 소유자 동의 후 다시 확인하세요.',MAIL_READ_SCOPE_REQUIRED:'원본 메일 읽기 동의가 필요합니다.'};docNotice(hints[err.code]||err.message)}};
    box.append(f);
  }
  async function docPrint(record){
    const win=window.open('about:blank','_blank');if(!win){docNotice('인쇄 창이 차단되었습니다. 팝업을 허용하세요.');return}
    try{const url=CONTROL+'/documents/requests/'+record.id+'/print?workspace='+encodeURIComponent(current.slug);const res=await fetch(url,{headers:{authorization:'Bearer '+token},cache:'no-store'});if(!res.ok)throw Error('발행 문서를 불러오지 못했습니다.');const html=await res.text();win.document.open();win.document.write(html);win.document.close()}
    catch(e){win.close();docNotice(e.message)}
  }
  $('documentRuleForm').onsubmit=async e=>{e.preventDefault();if(current?.type!=='workspace'){docNotice('사이트를 선택하세요.');return}try{await api('/documents/rules',{method:'POST',body:JSON.stringify({workspace:current.slug,accountId:Number($('docAccount').value),documentType:$('docKind').value,searchQuery:$('docQuery').value,dayFrom:Number($('docFrom').value),dayTo:Number($('docTo').value)})});await loadDocuments();ruleDetails.open=false}catch(e){docNotice(e.message)}};
  async function createDocumentRequest(kind){if(current?.type!=='workspace')return;try{await api('/documents/requests',{method:'POST',body:JSON.stringify({workspace:current.slug,documentType:kind})});await loadDocuments()}catch(e){docNotice(e.message)}};
  $('docManual').onclick=()=>createDocumentRequest('sales_certificate');
  $('docManualTax').onclick=()=>createDocumentRequest('tax_invoice');
  $('docReload').onclick=()=>loadDocuments();

  function keyBytes(b){const p='='.repeat((4-b.length%4)%4),r=atob((b+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(r,c=>c.charCodeAt(0))}
  async function loadGSetup(){try{const d=await api('/google-oauth-setup');googleDetails.hidden=false;$('gSetup').hidden=false;if(d.clientId)$('gClientLink').href='https://console.cloud.google.com/auth/clients/'+encodeURIComponent(d.clientId)+'?project=ekodi-platform';if(d.redirectUri)$('gRedirect').textContent=d.redirectUri;if(d.configured){googleSummary.textContent='Gmail 연결 설정 완료 · 세부 설정 보기';$('gSetupState').innerHTML='<span class="ok">✓ 설정 완료</span> — 이제 메일 계정 카드에서 「Gmail 읽기·발송 연결」을 누르면 됩니다.'+(d.source==='stored'?' (저장: '+(d.updatedAt||'').slice(0,10)+')':'');$('gSetup').querySelector('ol').hidden=true}else if(!d.credentialKeyReady){$('gSetupState').textContent='메일 암호화 키가 아직 준비되지 않았습니다. 잠시 후 다시 확인해 주세요.'}}catch{}}
  $('gCopyRedirect').onclick=async()=>{try{await navigator.clipboard.writeText($('gRedirect').textContent);alert('주소를 복사했습니다.')}catch{alert('길게 눌러 직접 복사해 주세요.')}};
  $('gSave').onclick=async()=>{const v=$('gSecret').value.trim();if(!/^GOCSPX-[A-Za-z0-9_-]{20,64}$/.test(v)){alert('GOCSPX-로 시작하는 보안 비밀번호를 그대로 붙여넣어 주세요.');return}$('gSave').disabled=true;try{await api('/google-oauth-setup',{method:'POST',body:JSON.stringify({secret:v})});$('gSecret').value='';await loadGSetup();alert('저장했습니다. 이제 Gmail 연결을 진행할 수 있습니다.')}catch(e){alert(e.message)}finally{$('gSave').disabled=false}};
  function deviceLabel(){const u=navigator.userAgent||'';const os=/Android/i.test(u)?'Android 휴대폰':/iPhone|iPad/i.test(u)?'iPhone':/Windows/i.test(u)?'Windows PC':/Mac OS/i.test(u)?'Mac':'기기';const br=/SamsungBrowser/i.test(u)?'삼성 인터넷':/EdgA?\\//i.test(u)?'Edge':/CriOS|Chrome\\//i.test(u)?'Chrome':/Safari\\//i.test(u)?'Safari':/Firefox/i.test(u)?'Firefox':'브라우저';return os+' · '+br}
  // operator-push-device-list-20261210: show where alerts go. Web push uses no phone number.
  let opPushRefused=false;
  function renderOpPushTargets(d){opPushRefused=(Array.isArray(d.deviceList)?d.deviceList:[]).some(x=>x.lastStatus===401||x.lastStatus===403);let box=$('opPushTargets');if(!box){box=document.createElement('div');box.id='opPushTargets';box.className='push-targets';$('opPush').after(box)}box.replaceChildren();const h=document.createElement('h3');h.className='panel-title';h.textContent='알림 받는 곳';const n=document.createElement('p');n.className='note';n.textContent='「이 기기에서 알림 받기」를 누른 기기로 옵니다. 문자로도 받으려면 위의 「문자로 받기」를 여세요. 등록 계정: '+(d.ownerEmail||'확인 필요');box.append(h,n);const list=Array.isArray(d.deviceList)?d.deviceList:[];if(!list.length){const e=document.createElement('p');e.className='note';e.textContent='등록된 기기가 없습니다.';box.append(e);return}for(const x of list){const row=docText('div','','devrow'),left=document.createElement('div'),ok=x.lastStatus>=200&&x.lastStatus<300;left.append(docText('b',x.label),docText('span','등록 '+when(x.registeredAt)+' · 최근 발송 '+when(x.lastSentAt)));row.append(left,docText('span',x.lastStatus==null?'발송 전':ok?'전달됨':'실패 '+x.lastStatus,'status'+(x.lastStatus==null?'':ok?' ok':' bad')));box.append(row)}}
  // EKODI-OPERATOR-SMS-001: 문자로 받기.
  function renderSms(d){$('opSms').hidden=false;const bad=d.configured&&d.readable===false,failed=d.configured&&d.lastStatus!=null&&(d.lastStatus<200||d.lastStatus>=300);const b=$('smsBadge');b.className='status'+(d.configured&&d.enabled&&!bad&&!failed?' ok':bad||failed?' bad':'');b.textContent=!d.configured?'설정 전':bad?'주소 다시 저장 필요':!d.enabled?'꺼짐':failed?'전달 실패':'켜짐';$('smsState').textContent=!d.configured?'아래 순서대로 한 번만 설정하면 됩니다.':'저장된 주소 '+d.hint+' · 오늘 '+d.todayCount+'/'+d.dailyLimit+'건 · 최근 요청 '+when(d.lastSentAt);$('smsEnabled').checked=!d.configured||d.enabled;$('smsMail').checked=d.includeMail;$('smsTest').disabled=!d.configured||bad;$('smsClear').hidden=!d.configured;$('smsUrl').value='';$('smsUrl').placeholder=d.configured?'바꿀 때만 새 주소를 붙여넣으세요':'https://trigger.macrodroid.com/…/ekodi'}
  async function smsAct(btn,fn){btn.disabled=true;$('smsMsg').textContent='처리하는 중입니다…';try{$('smsMsg').textContent=await fn()}catch(e){$('smsMsg').textContent=e.message}finally{btn.disabled=false}}
  async function loadSms(){try{renderSms(await api('/operator-sms'))}catch(e){$('opSms').hidden=false;$('smsBadge').textContent='확인 필요';$('smsState').textContent=e.message}}
  $('smsForm').onsubmit=e=>{e.preventDefault();smsAct($('smsSave'),async()=>{renderSms(await api('/operator-sms',{method:'PUT',body:JSON.stringify({webhookUrl:$('smsUrl').value,enabled:$('smsEnabled').checked,includeMail:$('smsMail').checked})}));return'저장했습니다. 「문자 시험」으로 확인해 주세요.'})};
  $('smsTest').onclick=()=>smsAct($('smsTest'),async()=>{await api('/operator-sms/test',{method:'POST',body:'{}'});renderSms(await api('/operator-sms'));return'휴대폰 앱에 전달했습니다. 1분 안에 문자가 오는지 확인해 주세요. 오지 않으면 MacroDroid의 변수 이름과 문자 권한을 확인하세요.'});
  $('smsClear').onclick=()=>{if(confirm('문자 알림 연결을 지울까요?'))smsAct($('smsClear'),async()=>{renderSms(await api('/operator-sms',{method:'DELETE'}));return'연결을 지웠습니다.'})};
  document.querySelectorAll('[data-copy]').forEach(b=>{b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='복사됨'}catch{alert('길게 눌러 직접 복사해 주세요.')}}});
  async function loadOpPush(){try{const d=await api('/operator-push');if(!d.isOperator)return;renderOpPushTargets(d);$('setupAccess').hidden=true;loadSms();loadGSetup();$('opPush').hidden=false;$('opPushState').textContent=!d.available?'알림 암호키 준비 중입니다(배포 후 자동 준비).':d.devices?('켜짐 · 등록된 기기 '+d.devices+'대 — 큐티인 결제완료 등 운영 알림을 받을 수 있습니다.'):'등록된 기기가 없습니다. 알림을 받을 휴대폰에서 버튼을 눌러 주세요.';$('opPushBtn').disabled=!d.available;$('opPushBtn').textContent=d.devices?'이 기기 다시 등록':'이 기기에서 알림 받기';$('opPushBtn').onclick=()=>enableOpPush(d.publicKey);
    $('opPushTestBtn').disabled=!d.available||!d.devices;
    const diagnostics=d.diagnostics;
    if(diagnostics?.lastAttemptAt){
      const date=new Date(diagnostics.lastAttemptAt);
      $('opPushTestState').textContent='마지막 게이트웨이 발송 시도: '+(Number.isFinite(date.getTime())?date.toLocaleString('ko-KR'):'미확인')+
        ' · 등록 기기별 최근 성공 '+diagnostics.acceptedDeviceCount+'대 · 실패 '+diagnostics.failedDeviceCount+
        '대. 최종 휴대전화 수신 여부는 별도 확인해야 합니다.';
    }
    $('opPushTestBtn').onclick=async()=>{
      $('opPushTestBtn').disabled=true;
      $('opPushTestState').textContent='휴대전화로 시험 알림을 요청하는 중입니다.';
      try{
        const result=await api('/operator-push/test',{method:'POST'});
        $('opPushTestState').textContent=result.gatewayAccepted
          ?'게이트웨이가 시험 알림을 수락했습니다. 휴대전화 잠금화면·알림센터의 실제 수신을 확인하세요.'
          :'게이트웨이 전송에 실패했습니다. 알림 설정을 확인하세요.';
      }catch(e){$('opPushTestState').textContent='시험 알림을 보내지 못했습니다: '+e.message}
      finally{$('opPushTestBtn').disabled=false;try{renderOpPushTargets(await api('/operator-push'))}catch{}}
    };
  }catch{}}
  function swActive(reg){if(reg.active)return Promise.resolve(reg);const w=reg.installing||reg.waiting;if(!w)return Promise.reject(new Error('알림 기능을 시작하지 못했습니다. 잠시 후 다시 눌러 주세요.'));return new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('알림 기능 준비가 늦어지고 있습니다. 잠시 후 다시 눌러 주세요.')),15000);w.addEventListener('statechange',()=>{if(w.state==='activated'){clearTimeout(t);res(reg)}else if(w.state==='redundant'){clearTimeout(t);rej(new Error('알림 기능 설치에 실패했습니다.'))}})})}
  async function enableOpPush(publicKey){try{if(!('serviceWorker'in navigator)||!('PushManager'in window))throw new Error('이 브라우저는 알림을 지원하지 않습니다. 휴대폰 Chrome에서 열어 주세요.');const perm=await Notification.requestPermission();if(perm!=='granted')throw new Error('알림이 허용되지 않았습니다. 브라우저 설정에서 ekodi.kr 알림을 허용해 주세요.');$('opPushBtn').disabled=true;$('opPushBtn').textContent='등록 중…';const reg=await navigator.serviceWorker.register('/notifications/sw.js',{scope:'/notifications/'});await swActive(reg);const want=keyBytes(publicKey);let sub=await reg.pushManager.getSubscription();if(sub){const have=sub.options&&sub.options.applicationServerKey?new Uint8Array(sub.options.applicationServerKey):null;const same=have&&have.length===want.length&&have.every((v,i)=>v===want[i]);if(!same||opPushRefused){await sub.unsubscribe().catch(()=>{});sub=null}}if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:want});await api('/operator-push',{method:'POST',body:JSON.stringify({deviceLabel:deviceLabel(),subscription:sub.toJSON()})});await loadOpPush();alert('이 기기가 등록됐습니다. 「휴대전화 알림 시험」으로 실제 수신을 확인해 주세요.')}catch(e){alert(e.message);loadOpPush()}}
  async function refresh(preferred=null){$('state').textContent='불러오는 중';model=await api('/contexts');
    // 보관된 연결 정보가 열리지 않는 계정은 '연결됨' 대신 '다시 연결 필요'로 보인다.
    model.accounts=(model.accounts||[]).map(a=>a.credentialUnreadable?{...a,connectionStatus:'reauth_required'}:a);
    await renderScopes(preferred);$('state').textContent='조회 완료'}
  mhubBindLogout(()=>token);
  // EKODI-MAIL-AGENT-ACCESS-001: AI 작업 사용 승인 패널(요청 확인·승인·거절·회수).
  const AGENT_STATUS={pending:'승인 대기',approved:'사용 중',denied:'거절됨',revoked:'회수됨',expired:'만료됨'};
  function agentWhen(v){if(!v)return'';const d=new Date(v);return isNaN(d)?'':d.toLocaleString('ko-KR',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}
  async function agentDecide(g,decision){const label={approve:'승인',deny:'거절',revoke:'회수'}[decision];if(!confirm(g.agent+' · '+g.accountEmail+'\\n발신 도메인: '+g.senderDomains.join(', ')+'\\n기간: '+g.days+'일\\n\\n'+label+'할까요?'))return;try{await api('/agent/requests/'+g.id+'/decision',{method:'POST',body:JSON.stringify({decision})});await loadAgentAccess()}catch(e){alert(e.message)}}
  async function loadAgentAccess(){let d;try{d=await api('/agent/requests')}catch{return}const list=d.grants||[];const box=$('agentList');$('agentAccess').hidden=false;if(!list.length){box.replaceChildren(Object.assign(document.createElement('div'),{className:'empty',textContent:'AI 사용 요청이 없습니다.'}));return}
    box.replaceChildren(...list.map(g=>{const row=document.createElement('div');row.className='agent-row';row.dataset.status=g.status;const t=document.createElement('div');const h=document.createElement('b');h.textContent=g.agent+' → '+g.accountEmail;const st=document.createElement('span');st.className='badge';st.textContent=AGENT_STATUS[g.status]||g.status;const p=document.createElement('p');p.className='note';p.textContent='목적: '+g.purpose+' · 발신 도메인: '+g.senderDomains.join(', ')+' · '+g.days+'일'+(g.expiresAt?' · '+agentWhen(g.expiresAt)+'까지':'')+(g.useCount?' · 사용 '+g.useCount+'회':'')+' · 요청 '+agentWhen(g.requestedAt);t.append(h,' ',st,p);const r=document.createElement('div');r.className='row';
      if(g.status==='pending'){r.append(accountButton('승인',()=>agentDecide(g,'approve'),'primary'),accountButton('거절',()=>agentDecide(g,'deny')))}else if(g.status==='approved'){r.append(accountButton('회수',()=>agentDecide(g,'revoke')))}
      row.append(t,r);return row}));
    if(location.hash==='#agent')accountSections.select('agent')}
  async function boot(){const h=new URLSearchParams(location.hash.slice(1)),handoff=h.get('ekodi_token');if(handoff){try{await sb.auth.verifyOtp({token_hash:handoff,type:h.get('ekodi_type')||'email'})}catch{}history.replaceState({},document.title,location.pathname)}const {data}=await sb.auth.getSession();if(!data.session){mhubGate('login',mhubLoginUrl('mail'));return}token=data.session.access_token;if(!(await mhubCheck(token))){mhubGate('denied',mhubLoginUrl('mail',true));return}loadOpPush();loadAgentAccess();try{await refresh()}catch(e){$('state').textContent='확인 필요';$('accounts').replaceChildren(Object.assign(document.createElement('div'),{className:'empty',textContent:e.message}))}}
  $('accountForm').onsubmit=async e=>{e.preventDefault();if(!current?.canManage){alert('이 범위의 메일 계정을 변경할 권한이 없습니다.');return}const keep={type:current.type,key:current.key};try{$('state').textContent='저장 중';await api('/accounts',{method:'POST',body:JSON.stringify({scope:current.type==='workspace'?'workspace':'person',workspace:current.slug||'',emailAddress:$('emailAddress').value.trim(),displayName:$('displayName').value.trim(),provider:$('provider').value,grantSelfRead:current.type==='person'?true:$('grantSelfRead').checked,grantSelfSend:current.type==='person'?true:$('grantSelfSend').checked})});$('emailAddress').value='';$('displayName').value='';$('grantSelfRead').checked=false;$('grantSelfSend').checked=false;await refresh(keep);addDetails.open=false;showTab('accounts')}catch(err){$('state').textContent='저장 실패';alert(err.message)}};
  showTab(['add','google','agent','help','docs','setup'].includes(location.hash.slice(1))?location.hash.slice(1):'accounts');
  {const q=new URLSearchParams(location.search),mailError=q.get('mail_error');if(mailError!==null){q.delete('mail_error');const rest=q.toString();history.replaceState({},document.title,location.pathname+(rest?'?'+rest:'')+location.hash);setTimeout(()=>alert('메일 연결에 문제가 있습니다. '+String(mailError).slice(0,400)),0)}}
  boot();
  </script></body></html>`;
  const h=baseHeaders();h['content-security-policy']="default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co https://cdn.jsdelivr.net; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";h['x-ekodi-route']='mail-admin';return new Response(html,{headers:h});
}
