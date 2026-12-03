import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isMnuBizMembersPath,renderMnuBizMembersPage,isMnuBizNetworkAlias,mnubizNetworkRedirect} from '../mnubiz-members-page.js';
import {renderMnuBizPublicPage} from '../mnubiz-public-page.js';

const MEMBERS_ONLY=['정영록','채희성','최병천','곽창원'];

test('member space is noindex and embeds no roster or business data',async()=>{
  assert.equal(isMnuBizMembersPath('/mnubiz/members'),true);
  assert.equal(isMnuBizMembersPath('/mnubiz/members/'),true);
  assert.equal(isMnuBizMembersPath('/mnubiz/members/x'),false);
  const res=renderMnuBizMembersPage();const html=await res.text();
  assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
  assert.match(html,/id="members-area" hidden/);
  assert.match(html,/id="roster-list" hidden/);
  assert.match(html,/type="password"/);
  for(const n of MEMBERS_ONLY)assert.ok(!html.includes(n),n);
  assert.ok(!html.includes('에코디비즈'));
  assert.doesNotMatch(html,/7979|카카오뱅크|service_role/);
});

test('old network address forwards to the member space',()=>{
  assert.equal(isMnuBizNetworkAlias('/mnubiz/network'),true);
  const r=mnubizNetworkRedirect();
  assert.equal(r.status,308);
  assert.equal(r.headers.get('location'),'https://ekodi.kr/mnubiz/members#network');
});

test('public home shows organization and the Jeju event but no member names or businesses',async()=>{
  const html=await renderMnuBizPublicPage().text();
  assert.match(html,/지도교수 윤철호 · 동문회 회장 임동섭 · 동문회 총무 정찬균/);
  assert.match(html,/2026 MNU 성과발표회 및 학술회의\(제주\)/);
  assert.match(html,/href="\/mnubiz\/members"/);
  for(const n of MEMBERS_ONLY)assert.ok(!html.includes(n),n);
  assert.doesNotMatch(html,/7979|카카오뱅크/);
});

test('database: network login-only with name+type only; roster only through verified RPC',async()=>{
  const sql=await readFile(new URL('../supabase/migrations/20261203093000_mnubiz_member_space.sql',import.meta.url),'utf8');
  const business=sql.slice(sql.indexOf('create table if not exists public.mnubiz_alumni_business'),sql.indexOf(');',sql.indexOf('create table if not exists public.mnubiz_alumni_business')));
  assert.match(business,/business_name/);assert.match(business,/business_type/);
  assert.doesNotMatch(business,/\bname text|phone|email/);
  assert.match(sql,/create policy mnubiz_alumni_business_read on public\.mnubiz_alumni_business for select to authenticated using \(true\)/);
  assert.match(sql,/revoke all on public\.mnubiz_alumni_roster from anon, authenticated, service_role;/);
  assert.doesNotMatch(sql,/grant [^;]*on public\.mnubiz_alumni_roster/);
  assert.doesNotMatch(sql,/grant [^;]*on public\.mnubiz_roster_access/);
  assert.match(sql,/security definer/);
  assert.match(sql,/extensions\.crypt\(p_code, stored\)=stored/);
  assert.match(sql,/interval '15 minutes'\)>=5/);
  assert.match(sql,/revoke all on function public\.mnubiz_roster_unlock\(text\) from public, anon/);
  assert.doesNotMatch(sql,/code_hash\s*=\s*'|crypt\('[^']+'/);
  assert.match(sql,/'윤철호','지도교수'/);assert.match(sql,/'임동섭','동문회 회장'/);assert.match(sql,/'정찬균','동문회 총무'/);
  for(const n of MEMBERS_ONLY)assert.match(sql,new RegExp(`'${n}','회원'`));
  assert.doesNotMatch(sql,/010-|7979/);
  const js=await readFile(new URL('../space/mnubiz/members/client.js',import.meta.url),'utf8');
  assert.match(js,/rpc\('mnubiz_roster_unlock'/);
  assert.match(js,/\.from\('mnubiz_alumni_business'\)\.select\('business_name,business_type,sort_order'\)/);
  const worker=await readFile(new URL('../space-worker.js',import.meta.url),'utf8');
  assert.match(worker,/isMnuBizMembersPath\(url\.pathname\)/);
  assert.match(worker,/'\/mnubiz\/members\/client\.js'/);
});
