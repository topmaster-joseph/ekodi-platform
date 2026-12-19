import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {isMnuBizMembersPath,isMnuBizMembersAsset,renderMnuBizMembersPage,MNUBIZ_MEMBER_FIELDS} from '../mnubiz-members-page.js';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('member space routes only its own paths',()=>{
  assert.equal(isMnuBizMembersPath('/mnubiz/members'),true);
  assert.equal(isMnuBizMembersPath('/mnubiz/members/'),true);
  assert.equal(isMnuBizMembersPath('/mnubiz/members/other'),false);
  assert.equal(isMnuBizMembersAsset('/mnubiz/members/client.js'),true);
  assert.equal(isMnuBizMembersAsset('/mnubiz/members/style.css'),true);
  assert.equal(isMnuBizMembersAsset('/mnubiz/members/secret.json'),false);
});

test('shell is private, embeds no member data and offers per-field disclosure with name always public',async()=>{
  const res=renderMnuBizMembersPage();
  const html=await res.text();
  assert.equal(res.headers.get('x-robots-tag'),'noindex, nofollow, noarchive');
  assert.match(html,/noindex,nofollow,noarchive/);
  assert.match(html,/<input type="checkbox" checked disabled> 필수 공개/);
  for(const [key,label] of MNUBIZ_MEMBER_FIELDS){
    assert.ok(html.includes('name="show_'+key+'"'),key);
    assert.ok(html.includes(label),label);
  }
  for(const label of ['상호','직책','직업','지역'])assert.ok(html.includes(label));
  assert.match(html,/id="mb-profile" class="mb-block" hidden/);
  assert.match(html,/id="mb-directory" class="mb-block" hidden/);
  assert.match(html,/id="mb-admin" class="mb-block" hidden/);
  assert.doesNotMatch(html,/010-\d{3,4}-\d{4}/);
  assert.doesNotMatch(html,/service_role|secret_key/i);
});

test('client uses checked RPCs only, never reads the roster table directly',async()=>{
  const js=await read('space/mnubiz/members/client.js');
  for(const fn of ['mnubiz_alumni_me','mnubiz_alumni_update_me','mnubiz_alumni_directory','mnubiz_alumni_admin_set_grade','mnubiz_alumni_admin_upsert'])assert.ok(js.includes("'"+fn+"'"),fn);
  assert.doesNotMatch(js,/\.from\('mnubiz_alumni_members'\)/);
  assert.match(js,/REGULAR_MEMBER_REQUIRED/);
  assert.doesNotMatch(js,/010-\d{3,4}-\d{4}/);
});

test('schema enforces grades, officer-only changes, dues note and closed table access',async()=>{
  const sql=await read('supabase/migrations/20261203100000_mnubiz_alumni_members.sql');
  assert.match(sql,/alter table public\.mnubiz_alumni_members enable row level security/);
  assert.match(sql,/revoke all on public\.mnubiz_alumni_members from anon, authenticated, service_role/);
  assert.match(sql,/grade text not null default 'associate' check \(grade in \('associate','regular'\)\)/);
  assert.match(sql,/officer_role in \('president','secretary'\)/);
  assert.match(sql,/raise exception 'REGULAR_MEMBER_REQUIRED'/);
  assert.match(sql,/raise exception 'OFFICER_REQUIRED'/);
  assert.match(sql,/raise exception 'DUES_NOTE_REQUIRED'/);
  for(const col of ['show_company','show_position','show_occupation','show_region','show_phone','show_email'])
    assert.match(sql,new RegExp(col+' boolean not null default false'));
  // member self-update must not touch grade, officer role or email
  const self=sql.slice(sql.indexOf('function public.mnubiz_alumni_update_me'),sql.indexOf('function public.mnubiz_alumni_directory'));
  assert.doesNotMatch(self,/(^|[\s,(])(grade|officer_role|email)=/m);
  assert.doesNotMatch(sql,/010-\d{3,4}-\d{4}/);
});

test('worker serves the page and assets; schema has its own guarded release lane',async()=>{
  const worker=await read('space-worker.js');
  assert.match(worker,/isMnuBizMembersPath\(url\.pathname\)/);
  assert.match(worker,/isMnuBizMembersAsset\(url\.pathname\)/);
  const converge=await read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(converge,/deploy-mnubiz-alumni-members-schema\.yml/);
  const wf=await read('.github/workflows/deploy-mnubiz-alumni-members-schema.yml');
  assert.match(wf,/environment: production/);
  assert.match(wf,/validate-ekodi-ai-change-orchestration\.mjs" --release/);
  const site=await read('mnubiz-public-page.js');
  // MYPAGE-HEADER-SIMPLE-001 (2026-12-19): 동문회 화면의 「회원 공간」 링크는 마이페이지 회원 공간 탭으로(회원 공간 화면은 그대로 둔다).
  assert.match(site,/href="\/mnubiz\/\?view=my&amp;member=profile"/);
});

test('member guide explains grades and the legacy /mnubiz/network address still resolves',async()=>{
  const {isMnuBizNetworkAlias,mnubizNetworkRedirect}=await import('../mnubiz-members-page.js');
  assert.equal(isMnuBizNetworkAlias('/mnubiz/network'),true);
  const r=mnubizNetworkRedirect();
  assert.equal(r.status,308);
  assert.equal(r.headers.get('location'),'https://ekodi.kr/mnubiz/members#mb-directory');
  const html=await renderMnuBizMembersPage().text();
  assert.match(html,/id="guide"/);
  assert.match(html,/준회원은 본인 정보만 볼 수 있습니다/);
  const site=await read('mnubiz-public-page.js');
  assert.doesNotMatch(site,/인증코드/);
});

test('self registration: login email only, name+phone match keeps grade, no takeover',async()=>{
  const sql=await read('supabase/migrations/20261203203000_mnubiz_alumni_self_register.sql');
  assert.match(sql,/select lower\(u\.email\) into mail from auth\.users u where u\.id=uid and u\.email_confirmed_at is not null/);
  assert.match(sql,/raise exception 'ALREADY_LINKED'/);
  assert.match(sql,/raise exception 'PHONE_INVALID'/);
  assert.match(sql,/'associate','자가 등록 '/);
  assert.doesNotMatch(sql,/p_email/,'email is never typed by the caller');
  assert.match(sql,/grant execute on function public\.mnubiz_alumni_self_register\(text,text\) to authenticated/);
  const html=await renderMnuBizMembersPage().text();
  assert.match(html,/id="mb-register" class="mb-block" hidden/);
  assert.match(html,/name="email" type="email" readonly title="로그인한 이메일로 등록됩니다"/);
  const js=await read('space/mnubiz/members/client.js');
  assert.match(js,/rpc\('mnubiz_alumni_self_register',\{p_name:/);
  const lane=await read('scripts/deploy-mnubiz-alumni-members-schema.sh');
  assert.match(lane,/20261203203000_mnubiz_alumni_self_register\.sql/);
});

test('birth date and address are member-editable, private by default; name and phone are mandatory-public',async()=>{
  const sql=await read('supabase/migrations/20261203213000_mnubiz_alumni_birth_address.sql');
  assert.match(sql,/add column if not exists birth_date date/);
  assert.match(sql,/add column if not exists show_birth_date boolean not null default false/);
  assert.match(sql,/add column if not exists show_address boolean not null default false/);
  assert.match(sql,/alter column show_phone set default true/);
  const self=sql.slice(sql.indexOf('function public.mnubiz_alumni_update_me'),sql.indexOf('function public.mnubiz_alumni_directory'));
  assert.match(self,/show_phone=true/);
  assert.match(self,/where user_id=uid/);
  assert.doesNotMatch(self,/(^|[\s,(])(grade|officer_role|email)=/m);
  const dir=sql.slice(sql.indexOf('function public.mnubiz_alumni_directory'));
  assert.match(dir,/'birth_date',case when m\.show_birth_date/);
  assert.match(dir,/'address',case when m\.show_address then m\.address end/);
  assert.match(dir,/'phone',m\.phone,/);
  assert.match(dir,/where not m\.is_system/);
  assert.doesNotMatch(sql,/drop (table|column)|truncate/i);
  const html=await renderMnuBizMembersPage().text();
  assert.match(html,/name="birth_date" type="date"/);
  assert.match(html,/name="address"/);
  assert.match(html,/name="show_birth_date"/);
  assert.match(html,/name="show_address"/);
  assert.match(html,/name="show_phone" checked disabled> 필수 공개/);
  const js=await read('space/mnubiz/members/client.js');
  assert.match(js,/'birth_date','address'/);
  assert.match(js,/if\(k!=='phone'\)p\['show_'\+k\]/);
  const deploy=await read('scripts/deploy-mnubiz-alumni-members-schema.sh');
  assert.match(deploy,/20261203213000_mnubiz_alumni_birth_address\.sql/);
});

test('member tables collapse into labelled cards on mobile', async () => {
  const html = await renderMnuBizMembersPage().text();
  assert.equal((html.match(/<table class="mb-cards">/g) || []).length, 2);
  const css = await read('space/mnubiz/members/style.css');
  assert.match(css, /@media\(max-width:760px\)\{\s*\.mb-table\{overflow:visible\}/);
  assert.match(css, /\.mb-cards td::before\{content:attr\(data-label\)/);
  const js = await read('space/mnubiz/members/client.js');
  assert.match(js, /data-label="연락처"/);
  assert.match(js, /data-label="'\+DIR_LABEL\[k\]\+'"/);
  assert.match(js, /href="tel:/);
});
