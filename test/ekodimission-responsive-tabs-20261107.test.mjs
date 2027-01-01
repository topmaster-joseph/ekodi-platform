import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('home and activity navigation retain keyboard-accessible tabs with URL restoration',async()=>{
  const [home,activities,site]=await Promise.all([
    read('space/ekodimission.page'),
    read('space/ekodimission-activities.page'),
    read('space/ekodimission.js')
  ]);
  const homeTabs=['saturday','notices','schedule'];
  const activityTabs=['events','saturday','join','partners','news'];
  for(const tab of homeTabs){
    assert.match(home,new RegExp('data-mission-tab="'+tab+'"'));
    assert.match(home,new RegExp('data-mission-tab-panel="'+tab+'"'));
  }
  for(const tab of activityTabs){
    assert.match(activities,new RegExp('data-mission-tab="'+tab+'"'));
    assert.match(activities,new RegExp('data-mission-tab-panel="'+tab+'"'));
  }
  assert.match(home,/id="mission-next-event">이번 주 토요모임<\/h2>/);
  assert.match(home,/id="mission-updates"/);
  assert.match(site,/function mountMissionContentTabs\(/);
  assert.match(site,/window\.addEventListener\('hashchange',sync\)/);
  assert.match(site,/window\.addEventListener\('popstate',sync\)/);
  assert.match(site,/event\.key==='ArrowRight'/);
  assert.match(site,/panel\.hidden=panel\.dataset\.missionTabPanel!==selected/);
  assert.match(site,/location\.hash=selected/);
});

test('Saturday public roster draws only server-masked or consented names and never private reply data (SATURDAY-ROSTER-001)',async()=>{
  const [html,saturday,participation]=await Promise.all([
    read('space/ekodimission.page'),
    read('space/ekodimission-saturday.js'),
    read('space/ekodimission-participation.js')
  ]);
  for(const kind of ['join','cancel']){
    assert.match(html,new RegExp('data-mission-attendance-tab="'+kind+'"'));
    assert.match(html,new RegExp('data-mission-attendance-panel="'+kind+'"'));
  }
  const publicRender=saturday.slice(saturday.indexOf('function renderRoster(roster,items){'),saturday.indexOf('function mountAttendanceTabs(){'));
  assert.match(publicRender,/item\.attendance===kind/);
  assert.match(publicRender,/row\.textContent=text/);
  assert.doesNotMatch(publicRender,/reply\.body|item\.body|createdAt|date\.textContent|innerHTML|privateRsvp/);
  assert.match(html,/로그인한 분은 누구나 볼 수 있으며, 정기참여하시는 분도 함께 표시합니다/);
  assert.match(saturday,/function mountAttendanceTabs\(/);
  assert.match(participation,/const hasPrimaryLogin=Boolean/);
});

test('guests have one login CTA outside form; members use existing session and logout controls',async()=>{
  const [home,saturday,shell]=await Promise.all([
    read('space/ekodimission.page'),
    read('space/ekodimission-saturday.js'),
    read('space/ekodimission-shell.js')
  ]);
  assert.equal((home.match(/data-mission-saturday-login/g)||[]).length,1);
  assert.match(home,/<form class="mission-saturday-form" data-mission-saturday-form hidden>/);
  assert.match(home,/<a\b[^>]*data-mission-saturday-login[^>]*>로그인하고 자동 입력<\/a>/);
  const form=home.match(/<form class="mission-saturday-form"[\s\S]*?<\/form>/)?.[0]||'';
  assert.doesNotMatch(form,/data-mission-saturday-login|에코디 로그인/);
  assert.match(saturday,/form\.hidden=!authenticated/);
  assert.match(saturday,/login\.hidden=authenticated\|\|data\.meeting\.status!=='scheduled'/);
  assert.match(saturday,/destination\.hash='#saturday'/);
  assert.match(shell,/const name=authenticated\?missionDisplayName\(account\):'';\s*missionAuthUi\.state\.textContent=name;/);
  assert.ok(shell.includes("missionAuthUi.state.hidden=!authenticated;"),'로그인하면 사용자명(→ 마이페이지, 2026-12-23)');
  assert.match(shell,/missionAuthUi\?\.logout\.addEventListener\('click'/);
});

test('mobile/desktop design bounds headline, date and tabs without clipping',async()=>{
  const [css,shell]=await Promise.all([
    read('space/ekodimission.css'),
    read('space/ekodimission-shell.css')
  ]);
  assert.match(css,/mission-home \.hero h1\{[\s\S]*?font-size:clamp\(1\.95rem,3\.25vw,3\.25rem\)!important/);
  assert.match(css,/mission-home-current \.mission-saturday-date strong\{[\s\S]*?white-space:normal!important/);
  assert.match(css,/@media\(max-width:520px\)/);
  assert.match(css,/mission-activity-hub \.mission-content-tabs\{flex-wrap:wrap/);
  assert.match(css,/\[data-mission-tab-panel\]\[hidden\]/);
  assert.match(shell,/grid-template-columns:minmax\(0,1fr\) auto auto/);
});

test('activity menu opens on volunteer and event list with Christmas 2026 visible first',async()=>{
  const [activities,site]=await Promise.all([read('space/ekodimission-activities.page'),read('space/ekodimission.js')]);
  assert.match(activities,/data-mission-tabs="activities" data-mission-tab-default="events"/);
  assert.ok(activities.indexOf('data-mission-tab="events"')<activities.indexOf('data-mission-tab="saturday"'));
  assert.match(activities,/data-mission-tab="events">봉사·행사</);
  assert.match(activities,/data-mission-tab-panel="saturday" hidden>/);
  // 2026-12-27 소유자 지시: 한 활동은 한 번만, 탭 이름을 되풀이하는 제목·설명 없이.
  const keys=[...activities.matchAll(/data-activity-key="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(keys).size,keys.length,'같은 활동을 두 번 싣지 않는다');
  for(const k of ['261225-christmas-2026','261205-coal-delivery'])assert.ok(keys.includes(k),k);
  const eventPanel=activities.slice(activities.indexOf('data-mission-tab-panel="events"'),activities.indexOf('data-mission-tab-panel="saturday"'));
  assert.equal((eventPanel.match(/data-activity-item/g)||[]).length,keys.length,'활동 목록은 봉사·행사 탭 한 곳에만 둔다');
  assert.equal((activities.match(/href="\/ekodimission\/christmas\/2026"/g)||[]).length,1);
  assert.doesNotMatch(activities,/<h2|class="eyebrow"|신청 접수|기록 배경/);
  assert.match(site,/\^saturday-\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/\.test\(hash\)/,'공유한 지난 모임 주소는 토요모임 탭을 연다');
  assert.match(activities,/href="\/volunteer"/);
  // 한 번 더 누르는 중간 화면을 두지 않는다: 내용은 탭에서 바로, 별도 화면은 탭에서 바로 연결.
  for(const [key,page] of [['join','participate'],['partners','partners'],['news','stories']]){
    assert.ok(activities.includes('data-mission-tab-panel="'+key+'" data-mission-tab-source="/ekodimission/'+page+'"'),key);
    assert.match(await read('space/ekodimission-'+page+'.page'),/<main class="subpage mission-compact">/);
  }
  assert.doesNotMatch(activities,/mission-tab-detail/);
  assert.match(activities,/data-mission-tab-link="qtin"/);
  assert.match(activities,/data-mission-tab-link="trip"/);
  assert.match(site,/function loadTabSource\(/);
  assert.match(site,/group\.dataset\.missionTabDefault/);
});
