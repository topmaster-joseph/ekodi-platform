// SITE-MYPAGE-MEMBERS-001 (2026-12-19 소유자 지시): "회원공간을 마이페이지에 맞게 수정해서 넣어줘 탭메뉴 형식으로 클릭하면 한눈에 보여지도록"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { SITE_MEMBER_SPACES, siteMemberSpace } from '../site-member-menu.js';
import { siteMyPageProjection } from '../site-chrome-runtime.js';
import { renderMnuBizMembersPage } from '../mnubiz-members-page.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('경영동문회 마이페이지에 회원 공간 탭(회원 정보·공개 설정, 회원 등록, 동문 명단, 회원 관리, 회원 안내)', () => {
  const space = siteMemberSpace('mnubiz');
  assert.equal(space, SITE_MEMBER_SPACES.mnubiz);
  assert.equal(space.src, '/mnubiz/members?embed=my');
  assert.deepEqual(space.sections.map((x) => x.key), ['profile', 'register', 'directory', 'admin', 'guide']);
  assert.equal(siteMemberSpace('guro'), null);
  const p = siteMyPageProjection({ subjectKey: 'mnubiz', role: 'member' });
  assert.equal(p.myPage.memberSpace, space, '로그인 회원 누구에게나 — 탭마다 보일지는 회원 공간 화면의 권한 판단');
  assert.equal(siteMyPageProjection({ subjectKey: 'mokpo-presbytery', role: 'member' }).myPage.memberSpace, null);
});

test('회원 공간 화면 embed: 머리글·소개 없이 본문만, 영역마다 탭 키, 같은 출처 프레임만', async () => {
  const embed = await renderMnuBizMembersPage({ embed: true }).text();
  const plain = await renderMnuBizMembersPage().text();
  assert.match(embed, /<html[^>]*data-ekodi-member-embed="my"/);
  assert.doesNotMatch(embed, /mnubiz-header|class="mb-head"/);
  assert.match(plain, /mnubiz-header/);
  assert.match(plain, /class="mb-head"/);
  assert.doesNotMatch(plain, /data-ekodi-member-embed/);
  const panes = [...embed.matchAll(/data-ekodi-member-pane="([a-z]+)" (?:id="([a-z-]+)" class="mb-block"|class="mb-block" id="(guide)")/g)].map((m) => [m[1], m[2] || m[3]]);
  assert.deepEqual(panes, [['guide', 'guide'], ['register', 'mb-quick'], ['register', 'mb-register'], ['profile', 'mb-profile'], ['directory', 'mb-directory'], ['admin', 'mb-admin']]);
  for (const key of SITE_MEMBER_SPACES.mnubiz.sections.map((x) => x.key)) assert.ok(panes.some(([k]) => k === key), key);
  // 권한에 따라 처음엔 숨김(본인·정회원·회장/총무 여부는 회원 공간 화면이 서버 RPC로 판단해 hidden 을 푼다)
  for (const id of ['mb-profile', 'mb-directory', 'mb-admin', 'mb-register', 'mb-quick']) assert.match(embed, new RegExp(`id="${id}" class="mb-block" hidden`));
  const worker = read('space-worker.js');
  assert.match(worker, /if\(url\.searchParams\.get\('embed'\)==='my'\)\{\n\s+const out=withHeaders\(env,renderMnuBizMembersPage\(\{embed:true\}\),'mnubiz-members-embed'\);\n\s+out\.headers\.set\('x-frame-options','SAMEORIGIN'\);\n\s+out\.headers\.set\('content-security-policy',String\(out\.headers\.get\('content-security-policy'\)\|\|''\)\.replace\("frame-ancestors 'none'","frame-ancestors 'self'"\)\);/);
  assert.match(worker, /return injectEkodiShell\(withHeaders\(env,renderMnuBizMembersPage\(\),'mnubiz-members-page'\),'community','public',\{existingHeader:true\}\);/, '일반 회원 공간 화면은 그대로');
});

test('회원 공간 스크립트: 준비 완료 알림, 프레임 안 로그인은 마이페이지로 복귀', () => {
  const js = read('space/mnubiz/members/client.js');
  assert.doesNotThrow(() => new vm.Script(js.replace(/^.*await import.*$/m, '')));
  assert.match(js, /boot\(\)\.finally\(\(\)=>\{document\.documentElement\.dataset\.ekodiMemberReady='1';try\{window\.dispatchEvent\(new CustomEvent\('ekodi:member-space-ready'\)\)\}catch\{\}\}\);\s*$/);
  assert.match(js, /u\.searchParams\.set\('return_to',EMBED\?location\.origin\+'\/mnubiz\/\?view=my':location\.origin\+location\.pathname\)/);
  assert.match(js, /if\(EMBED\)\$\('mb-login'\)\.target='_top';/);
  const css = read('space/mnubiz/members/style.css');
  assert.match(css, /\[data-ekodi-member-off\]\{display:none!important\}/);
  assert.match(css, /html\[data-ekodi-member-embed\] body\{margin:0;padding:1px 0 4px;background:transparent\}/);
  assert.match(read('mnubiz-members-page.js'), /style\.css\?v=20261219a[\s\S]*client\.js\?v=20261219a/);
});

test('마이페이지 탭: [내 정보] + 회원 공간 영역, 권한 없는 영역은 탭 숨김, 누르면 바로 아래에 그 영역만', () => {
  const js = read('shell/site-mypage.js');
  assert.doesNotThrow(() => new vm.Script(js));
  assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML|eval\(/);
  assert.match(js, /if\(space&&typeof space\.src==='string'&&safeHref\(space\.src\)&&space\.src\.startsWith\('\/'\)&&Array\.isArray\(space\.sections\)&&space\.sections\.length\)mountMemberSpace\(panel,p,space\);\n  else panel\.append\(p\);/);
  assert.match(js, /const tabs=\[\{key:'home',label:T\('내 정보','My info'\)\}/);
  assert.match(js, /for\(const t of tabs\)if\(t\.key!=='home'\)setHidden\(buttons\[t\.key\],!panes\(t\.key\)\.some\(n=>!n\.hidden\)\);/, '권한으로 숨은 영역은 탭도 숨김');
  assert.match(js, /n\.toggleAttribute\('data-ekodi-member-off',n\.dataset\.ekodiMemberPane!==active\)/, '한 탭에 한 영역');
  assert.match(js, /new w\.MutationObserver\(refresh\)\.observe\(d\.documentElement,\{subtree:true,attributes:true,attributeFilter:\['hidden','data-ekodi-member-ready'\]\}\)/);
  assert.match(js, /new w\.ResizeObserver\(fit\)\.observe\(d\.body\)/);
  assert.match(js, /next\.searchParams\.set\('member',key\)/, '주소(?member=)로 탭을 바로 열 수 있다');
  assert.match(read('shell/site-mypage.css'), /\.ekodi-mypage__member-frame\{display:block;width:100%;min-height:120px;border:0;background:transparent;color-scheme:normal\}/);
  // 동문회 첫화면 「회원 공간」 메뉴는 마이페이지 회원 정보 탭으로
  assert.match(read('mnubiz-public-page.js'), /<a href="\/mnubiz\/\?view=my&amp;member=profile">회원 공간<\/a>/);
});

test('사이트관리 탭이 숨은 채 준비될 때 주소를 tab=site 로 바꾸지 않는다', () => {
  assert.match(read('shell/site-admin-hub.js'), /if\(!host\.closest\('\[hidden\]'\)\)try\{const next=new URL\(location\.href\);next\.searchParams\.set\('tab',host\.closest\('\[data-ekodi-site-mypage\]'\)\?'site':'admin'\);/);
  assert.match(read('shell/site-mypage.js'), /\/shell\/site-admin-hub\.js\?v=20261220-2/);
});
