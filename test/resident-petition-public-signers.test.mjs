import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {maskName,maskPhone,handleResidentPetitionPublicSigners} from '../resident-petition-public-signers.js';
import {normalizeKoreanMobile} from '../resident-petition-intake.js';
const policy={enabled:true,publicSignerList:true,workspaceId:'w',petitionId:'p'};
const rec=(name,phone,status,receivedAt,extra={})=>({workspaceId:'w',petitionId:'p',name,phone,status,receivedAt,address:'비밀주소',birthDate:'1950-01-01',signature:[[[1,1],[50,50]]],receiptId:'r-'+name,...extra});
test('names and mobile numbers are partially masked', () => {
  assert.equal(maskName('김종수'), '김○수');
  assert.equal(maskName('이준'), '이○');
  assert.equal(maskName('남궁민수'), '남○○수');
  assert.equal(maskPhone('010-1234-5678'), '010-****-5678');
  assert.equal(maskPhone('011-123-4567'), '011-***-4567');
  assert.equal(maskPhone('bad'), '');
});
test('mobile numbers are normalized and rejected when malformed', () => {
  assert.equal(normalizeKoreanMobile('01012345678'), '010-1234-5678');
  assert.equal(normalizeKoreanMobile('010 1234 5678'), '010-1234-5678');
  assert.equal(normalizeKoreanMobile('0101234'), null);
  assert.equal(normalizeKoreanMobile('02-123-4567'), null);
});
test('public list shows only 연번, masked name and masked phone in receipt order', async () => {
  const store={listPrivate:async()=>[rec('박영희','010-2222-3333','approved','2026-12-04T02:00:00Z'),rec('김종수','010-1111-2222','received_pending_review','2026-12-04T01:00:00Z'),rec('최반려','010-9999-9999','rejected','2026-12-04T03:00:00Z'),rec('철회자','010-8888-8888','approved','2026-12-04T04:00:00Z',{withdrawnAt:'x'}),{...rec('남의','010-7777-7777','approved','2026-12-04T05:00:00Z'),workspaceId:'other'}]};
  const res=await handleResidentPetitionPublicSigners(new Request('https://ekodi.kr/guro/api/signers'),{policy,store,rateLimit:async()=>true});
  assert.equal(res.status,200);
  const body=await res.json();
  assert.deepEqual(body,{ok:true,count:2,rows:[{no:1,name:'김○수',phone:'010-****-2222'},{no:2,name:'박○희',phone:'010-****-3333'}]});
  const raw=JSON.stringify(body);
  for(const secret of ['비밀주소','1950','signature','receipt','종수','1111-'])assert.ok(!raw.includes(secret),secret);
  assert.match(res.headers.get('cache-control'),/no-store/);
});
test('public list fails closed when disabled or rate limited', async () => {
  const store={listPrivate:async()=>[]};
  assert.equal((await handleResidentPetitionPublicSigners(new Request('https://ekodi.kr/guro/api/signers'),{policy:{...policy,publicSignerList:false},store,rateLimit:async()=>true})).status,503);
  assert.equal((await handleResidentPetitionPublicSigners(new Request('https://ekodi.kr/guro/api/signers'),{policy,store,rateLimit:async()=>false})).status,429);
  assert.equal((await handleResidentPetitionPublicSigners(new Request('https://ekodi.kr/guro/api/signers',{method:'POST'}),{policy,store,rateLimit:async()=>true})).status,405);
});
test('production config binds the private DB and an approved, complete policy', async () => {
  const toml=readFileSync('wrangler.space.toml','utf8');
  assert.match(toml,/binding = "GURO_PETITION_DB"\ndatabase_name = "ekodi-guro-petition-private"\ndatabase_id = "4a3dff22-39b7-4e9f-8c08-c95e8ec5162a"/);
  const p=JSON.parse(toml.match(/GURO_PETITION_POLICY = '(.*)'/)[1]);
  const {residentPetitionPolicyReady}=await import('../guro-petition-online-form.js');
  const {guroRetentionPolicyReady}=await import('../guro-petition-retention.js');
  assert.equal(residentPetitionPolicyReady(p),true);
  assert.equal(guroRetentionPolicyReady(p),true);
  assert.equal(p.requirePhone,true);assert.equal(p.publicSignerList,true);
  assert.doesNotMatch(toml,/GURO_PETITION_(RATE_)?KEY\s*=/);
  assert.doesNotMatch(readFileSync('wrangler.space.staging.toml','utf8'),/GURO_PETITION_DB/);
});
test('online form shows the cartoon cuts, phone field and public participation tab', async () => {
  const {renderGuroPetitionOnline}=await import('../guro-petition-online-form.js');
  const p=JSON.parse(readFileSync('wrangler.space.toml','utf8').match(/GURO_PETITION_POLICY = '(.*)'/)[1]);
  const res=await renderGuroPetitionOnline(new Request('https://ekodi.kr/guro/'),p);
  const html=await res.text();
  for(let i=0;i<=13;i++)assert.match(html,new RegExp('/guro/cartoon/'+String(i).padStart(2,'0')+'\\.webp'));
  assert.match(html,/id="phone"[^>]*required/);
  assert.match(html,/id="t-signers"/);
  assert.match(html,/연번, 성명 일부, 연락처 일부/);
  assert.match(res.headers.get('content-security-policy'),/img-src data: 'self'/);
});
test('apex gateway passes only exact cartoon cuts and the public signer list', async () => {
  const {routeGuroApex}=await import('../guro-petition-apex-gateway.js');
  const SPACE={fetch:async req=>new Response('x',{status:200,headers:{'x-ekodi-route':'guro-petition-runtime','content-type':new URL(req.url).pathname.endsWith('.webp')?'image/webp':'application/json'}})};
  assert.equal((await routeGuroApex(new Request('https://ekodi.kr/guro/cartoon/07.webp'),{SPACE})).status,200);
  assert.equal((await routeGuroApex(new Request('https://ekodi.kr/guro/cartoon/14.webp'),{SPACE})).status,404);
  assert.equal((await routeGuroApex(new Request('https://ekodi.kr/guro/cartoon/../x'),{SPACE})).status,404);
  assert.equal((await routeGuroApex(new Request('https://ekodi.kr/guro/api/signers'),{SPACE})).status,200);
  const foreign={fetch:async()=>new Response('x',{status:200,headers:{'x-ekodi-route':'space-asset'}})};
  assert.equal((await routeGuroApex(new Request('https://ekodi.kr/guro/cartoon/01.webp'),{SPACE:foreign})).status,503);
});
test('committee materials are placed once in existing tabs and the cartoon stays', async () => {
  const {renderGuroPetitionOnline}=await import('../guro-petition-online-form.js');
  const p=JSON.parse(readFileSync('wrangler.space.toml','utf8').match(/GURO_PETITION_POLICY = '(.*)'/)[1]);
  const html=await (await renderGuroPetitionOnline(new Request('https://ekodi.kr/guro/'),p)).text();
  assert.equal((html.match(/role="tab" aria-selected/g)||[]).length,6);assert.match(html,/id="t-history"[^>]*>활동이력</);assert.equal((html.match(/class="subtab"/g)||[]).length,6);assert.match(html,/https:\/\/youtu\.be\/TtZBJnaNHTM/);assert.match(html,/id="t-demands"[^>]*>요구사항</);
  for(const title of ['김산 무안군수에게 요구하는 10대 요구사항','제2차 집회 성명서','집회 구호 및 피켓 문구','총무의 입장','위법 의혹 수사촉구 요구서','경찰서 제출 시 첨부자료'])assert.equal(html.split(title).length-1,1,title);
  assert.equal((html.match(/주민 동의서의 작성 경위와 허위작성 의혹을 조사하라/g)||[]).length,1);
  assert.equal((html.match(/\/guro\/cartoon\/\d\d\.webp/g)||[]).length,14);
  assert.doesNotMatch(html,/3882|6645|계획서 취지 요약/);
});
