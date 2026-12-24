// LOGIN-DIRECT-CHOOSER-20261224 (owner request): one screen — "<site> 로그인" with every login
// method at once — instead of a platform-labelled card that fills in step by step.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

function boot(search, { local = {}, session = {}, referrer = '' } = {}) {
  const dataset = {};
  const store = data => ({ getItem: key => data[key] ?? null });
  const window = {};
  const document = { documentElement: { dataset }, referrer, title: '', getElementById: () => null, querySelector: () => null };
  vm.runInNewContext(read('auth-site/auth-bootstrap.js'), {
    window, document, URL, URLSearchParams, location: { search },
    localStorage: store(local), sessionStorage: store(session),
    MutationObserver: class { observe() {} disconnect() {} },
  });
  return { name: window.EKODI_LOGIN_SITE_NAME, title: document.title, entry: dataset.loginEntry };
}
const at = (site, page) => `?site=${site}&return_to=${encodeURIComponent(page)}`;

test('the card is named after the site the person came from, not the login realm', () => {
  for (const [search, name] of [
    [at('space', 'https://ekodi.kr/mnubiz/members'), '국립목포대학교 경영동문회'],
    [at('space', 'https://ekodi.kr/jadam/admin/'), '자담치킨 목포대점'],
    [at('space', 'https://ekodi.kr/mokpo-presbytery/mission/'), '목포노회 선교부'],
    [at('space', 'https://ekodi.kr/mokpo-presbytery/'), '목포노회'],
    [at('church', 'https://ekodi.kr/church/notice'), '에코디교회'],
    [at('mission', 'https://ekodi.kr/meet/mission/'), '에코디선교회'],
    [at('coop', 'https://ekodi.kr/open/admin'), '열린유통협동조합'],
    [at('portal', 'https://www.seonammedi.kr/board/voices'), '서남권국립의대'],
    [at('space', 'https://ekodi.kr/my/?from=space&return_to=https%3A%2F%2Fekodi.kr%2Fcgma%2Fadmin'), '청계면상인회'],
    [at('jadam-client', `https://jadam.${'ekodi.kr'}/marketing`), '자담치킨 목포대점'],
    ['?site=biz', '에코디비즈'], ['?site=admin&direct=1', 'EKODI 관리자'],
    ['', '에코디'], [at('space', 'https://ekodi.kr/unknown-place'), '에코디'],
    [at('portal', 'https://evil.example/cgma'), '에코디'], [at('portal', 'https://ekodi.kr/constructor'), '에코디'],
  ]) {
    const page = boot(search);
    assert.equal(page.name, name, search);
    assert.equal(page.title, `${name} 로그인`);
  }
  assert.equal(boot('?site=space', { referrer: 'https://ekodi.kr/mnubiz' }).name, '국립목포대학교 경영동문회');
});

test('signed-out visitors open on the chooser; signed-in and returning ones only pass through', () => {
  const local = { 'sb-renzehysxirjilvdxacv-auth-token': '{}' };
  assert.equal(boot(at('church', 'https://ekodi.kr/church')).entry, 'choose');
  assert.equal(boot(at('church', 'https://ekodi.kr/church'), { local }).entry, 'passing');
  assert.equal(boot('?site=space&select_account=1', { local }).entry, 'choose');
  assert.equal(boot('?switch=1', { local }).entry, 'choose');
  const session = { 'ekodi.federated.pending': JSON.stringify({ search: at('space', 'https://ekodi.kr/mnubiz') }) };
  const back = boot('?code=c&state=s', { session });
  assert.equal(back.entry, 'passing');
  assert.equal(back.name, '국립목포대학교 경영동문회', 'the site name survives the Kakao/Naver round trip');
});

test('every method is looked up alongside Google and revealed in one step', () => {
  const router = read('auth-site/auth-router.js');
  const early = router.indexOf('Promise.allSettled([mountFederated(),mountEmail()])');
  assert.ok(early > 0 && early < router.indexOf("else if(site==='admin')await import"));
  assert.match(router, /setTimeout\(done,4000\)/, 'one slow lookup never hides the others');
  const html = read('auth-site/index.html');
  assert.match(html, /html\[data-login-methods="loading"\] :is\(#federatedButtonHost,#ekodiEmailToggle\)\{display:none!important\}/);
  const client = read('auth-site/client-auth.js');
  assert.match(client, /Object\.hasOwn\(realms,site\)\?null:await manifestRealm\(site\)/);
});

test('the login card carries no unified-ID wording', () => {
  const html = read('auth-site/index.html');
  const card = html.slice(html.indexOf('<div id="signedOut">'), html.indexOf('<div id="signedIn"'));
  assert.doesNotMatch(card.replace(/<p class="micro"[\s\S]*?<\/p>/, ''), /EKODI ID|에코디 ID|통합/);
  for (const file of ['client-auth.js', 'business-auth.js']) assert.doesNotMatch(read(`auth-site/${file}`), /같은 EKODI ID/);
});
