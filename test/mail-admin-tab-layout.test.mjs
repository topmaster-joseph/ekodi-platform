import test from 'node:test';
import assert from 'node:assert/strict';
import { mailAdminPage } from '../mail-admin-page.js';

// mail-admin-simple-ux-20261129: presentation only; existing mail/control authorization stays server-side.
test('mail admin has three primary business tabs, keeps account and help as disclosure screens', async () => {
  const response=mailAdminPage();
  const html=await response.text();
  const navStart=html.indexOf('<nav class="tabs"');const nav=html.slice(navStart,html.indexOf('</nav>',navStart)+6);
  assert.equal((nav.match(/role="tab"/g)||[]).length,3);
  for(const id of ['accounts','docs','setup']) {
    assert.match(nav,new RegExp('id="tab-'+id+'"[^>]*aria-controls="panel-'+id+'"'));
    assert.match(html,new RegExp('id="panel-'+id+'"'));
  }
  assert.doesNotMatch(nav,/data-tab="(?:add|help)"/);
  assert.match(html,/id="panel-add"/);
  assert.match(html,/id="panel-help"/);
  assert.match(html,/foldPanel\('panel-add','panel-accounts'/);
  assert.match(html,/foldPanel\('panel-help','panel-setup'/);
  assert.match(html,/\['add','agent','help'\]\.includes\(requested\)/);
  assert.match(html,/showTab\('add'\)/);
  assert.match(html,/\['add','google','agent','help','docs','setup'\]\.includes\(location\.hash\.slice\(1\)\)/);
  assert.equal(response.headers.get('cache-control'),'no-store');
});

test('advanced Gmail configuration stays under mail and alerts stay in their own panel', async () => {
  const html=await mailAdminPage().text();
  assert.match(html,/googleDetails\.id='googleAdvancedDetails'/);
  assert.match(html,/googleDetails\.hidden=true/);
  assert.match(html,/\$\('panel-accounts'\)\.append\(googleDetails\)/);
  assert.match(html,/googleDetails\.hidden=false;\$\('gSetup'\)\.hidden=false/);
  assert.match(html,/id="opPushTestBtn"/);
  assert.match(html,/id="opPushBtn"/);
  assert.match(html,/loadOpPush\(\)/);
  assert.match(html,/if\(!d\.isOperator\)return/);
  assert.match(html,/게이트웨이가 시험 알림을 수락했습니다/);
  assert.match(html,/최종 휴대전화 수신 여부는 별도 확인해야 합니다/);
});

test('document cases show before rules and unsafe issuance keeps approval gates', async () => {
  const html=await mailAdminPage().text();
  const docs=html.slice(html.indexOf('id="panel-docs"'),html.indexOf('id="panel-setup"'));
  assert.ok(docs.indexOf('id="docCases"')<docs.indexOf('id="docRules"'));
  assert.match(html,/ruleDetails\.id='ruleCreateDetails'/);
  assert.match(html,/ruleDetails\.append\(ruleSummary,\$\('docNoAccount'\),\$\('documentRuleForm'\)\)/);
  assert.match(html,/ruleDetails\.open=false/);
  assert.match(html,/거래증빙과 담당자 승인 후 처리/);
  assert.match(html,/매출확인서 발행/);
  assert.match(html,/\/documents\/requests\//);
  assert.match(html,/\/google-oauth-setup/);
  assert.match(html,/connectGoogle\(a,'read_send'\)/);
});

test('mail admin tabs remain keyboard accessible and fit small mobile screens', async () => {
  const html=await mailAdminPage().text();
  assert.match(html,/\.ma \.tabs\{[^}]*flex-wrap:wrap/);
  assert.match(html,/@media\(max-width:780px\)[^\n]*\.ma \.tabs button\{flex:1 1 0;min-width:0/);
  for(const key of ['ArrowRight','ArrowLeft','Home','End'])assert.match(html,new RegExp(key));
  assert.match(html,/\['accounts','docs','setup'\]\.forEach/);
  assert.match(html,/id="accountQuickAdd"/);
  assert.match(html,/addDetails\.scrollIntoView/);
});

// mail-admin-subtabs-20261210: sub-items of each primary tab open by tab buttons.
test('mail admin sub-items are tab buttons under each primary tab', async () => {
  const html=await mailAdminPage().text();
  assert.match(html,/id="accountTabs" role="tablist"/);
  assert.match(html,/function renderAccountTabs\(list\)/);
  assert.match(html,/subTabs\('docs','문서 관리 세부 항목'/);
  for(const label of ['발행 요청 대장','자동점검 규칙','직접 등록','알림 받기','도움말'])assert.match(html,new RegExp("label:'"+label+"'"));
  assert.match(html,/subTabs\('setup','휴대폰 알림 세부 항목'/);
  assert.match(html,/setupTabs\.select\('help'\)/);
  assert.match(html,/\$\('panel-accounts'\)\.append\(\$\('agentAccess'\)\)/);
  assert.match(html,/\.ma \.subpane\[hidden\]\{display:none\}/);
});

test('account tab buttons wrap to rows and duplicate names show the mailbox', async () => {
  const html=await mailAdminPage().text();
  assert.match(html,/\.ma \.subtabs\{display:flex;gap:6px;flex-wrap:wrap/);
  assert.match(html,/dup\?nm\+' · '\+a\.emailAddress\.split\('@'\)\[0\]\+\(sameMail\?/);
});

// Guard: the served page's inline module script must parse (a stray newline broke it on 2026-12-10).
test('mail admin inline script parses', async () => {
  const html=await mailAdminPage().text();
  const start=html.indexOf('<script type="module">')+'<script type="module">'.length;
  const code=html.slice(start,html.indexOf('</script>',start)).replace(/^\s*import\{[^}]*\}from'[^']+';/m,'');
  assert.doesNotThrow(()=>new Function('return async function(){'+code+'\n}'));
});
