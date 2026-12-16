// INS-CONTENT-001: admin-editable notices/FAQ with review gate and change log.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleSupportContent, supportContentReady } from '../sites/ekodi-insurance/api/support-content.js';

class Statement{constructor(stmt,args=[]){this.stmt=stmt;this.args=args}bind(...args){return new Statement(this.stmt,args)}async all(){return{results:this.stmt.all(...this.args)}}async first(){return this.stmt.get(...this.args)||null}async run(){return this.stmt.run(...this.args)}}
class D1{constructor(db){this.db=db}prepare(sql){return new Statement(this.db.prepare(sql))}}
const dir=new URL('../sites/ekodi-insurance/api/migrations/',import.meta.url);
function env(){const db=new DatabaseSync(':memory:');for(const n of fs.readdirSync(dir).filter(n=>/^\d{4}_.*\.sql$/.test(n)).sort())db.exec(fs.readFileSync(new URL(n,dir),'utf8'));return{DB:new D1(db),INSURANCE_INTERNAL_TOKEN:'test-token'};}
const req=(path,method='GET',body,actor='joseph@ekodi.kr',token='test-token')=>new Request(`https://insurance.test${path}`,{method,headers:{'content-type':'application/json','x-ekodi-insurance-internal-token':token,'x-ekodi-actor':actor},body:body?JSON.stringify(body):undefined});
const notice={kind:'notice',date:'2026-12-09',title:{ko:'연말 고객센터 안내',en:'Year-end customer service notice'},body:{ko:'공식 고객센터 안내를 확인하세요.',en:'Please check the official customer center notice.'}};

test('public endpoint shows only published items and works before the migration',async()=>{
  const bare={DB:new D1(new DatabaseSync(':memory:'))};
  assert.equal(await supportContentReady(bare),false);
  let r=await handleSupportContent(req('/api/support/content'),bare);
  assert.deepEqual(r.body,{notices:[],faq:[],ready:false});
  const e=env();
  await handleSupportContent(req('/api/internal/support/content/sc_test-1','PUT',notice),e);
  r=await handleSupportContent(req('/api/support/content'),e);
  assert.equal(r.body.notices.length,0,'draft is not public');
  r=await handleSupportContent(req('/api/internal/support/content/sc_test-1/status','PUT',{status:'published'}),e);
  assert.equal(r.status,200);
  r=await handleSupportContent(req('/api/support/content'),e);
  assert.equal(r.body.notices.length,1);
  assert.deepEqual(Object.keys(r.body.notices[0]).sort(),['body','date','id','kind','title'],'public view exposes no admin fields');
});

test('internal endpoints require the internal token',async()=>{
  const e=env();
  const r=await handleSupportContent(req('/api/internal/support/content','GET',null,'x','wrong'),e);
  assert.equal(r.status,401);
});

test('English is required to publish; sensitive copy needs recorded approval; edits re-open review',async()=>{
  const e=env();
  await handleSupportContent(req('/api/internal/support/content/sc_test-2','PUT',{...notice,title:{ko:'제목',en:''},body:{ko:'본문',en:''}}),e);
  let r=await handleSupportContent(req('/api/internal/support/content/sc_test-2/status','PUT',{status:'published'}),e);
  assert.equal(r.status,409);assert.equal(r.body.error,'english_required_before_publish');
  r=await handleSupportContent(req('/api/internal/support/content/sc_test-3','PUT',{...notice,kind:'faq',sensitive:true}),e);
  assert.equal(r.body.item.status,'review');
  r=await handleSupportContent(req('/api/internal/support/content/sc_test-3/status','PUT',{status:'published'}),e);
  assert.equal(r.status,409);assert.equal(r.body.error,'sensitive_content_requires_approval');
  r=await handleSupportContent(req('/api/internal/support/content/sc_test-3/status','PUT',{status:'published',approve:true},'topmaster.joseph@gmail.com'),e);
  assert.equal(r.body.item.status,'published');assert.equal(r.body.item.approvedBy,'topmaster.joseph@gmail.com');
  r=await handleSupportContent(req('/api/internal/support/content/sc_test-3','PUT',{...notice,kind:'faq',sensitive:true,body:{ko:'바뀐 답변',en:'Changed answer'}}),e);
  assert.equal(r.body.item.status,'review');assert.equal(r.body.item.approvedBy,'','edit clears approval');
  r=await handleSupportContent(req('/api/support/content'),e);
  assert.equal(r.body.faq.length,0,'edited sensitive copy is hidden until re-approved');
});

test('identifiers are rejected and every change is in the audit log',async()=>{
  const e=env();
  let r=await handleSupportContent(req('/api/internal/support/content/sc_test-4','PUT',{...notice,body:{ko:'번호 900101-1234567',en:'x'}}),e);
  assert.equal(r.status,400);assert.equal(r.body.error,'personal_identifier_not_allowed');
  r=await handleSupportContent(req('/api/internal/support/content/bad-id','PUT',notice),e);
  assert.equal(r.status,404);
  await handleSupportContent(req('/api/internal/support/content/sc_test-5','PUT',notice),e);
  await handleSupportContent(req('/api/internal/support/content/sc_test-5/status','PUT',{status:'published'}),e);
  await handleSupportContent(req('/api/internal/support/content/sc_test-5/status','PUT',{status:'archived'}),e);
  r=await handleSupportContent(req('/api/internal/support/content'),e);
  assert.deepEqual(r.body.audit.map(a=>a.action),['status:archived','status:published','create']);
  assert.ok(r.body.audit.every(a=>a.actor==='joseph@ekodi.kr'));
});

test('central proxy forwards only the support content routes',async()=>{
  const proxy=fs.readFileSync(new URL('../insurance-control-proxy.js',import.meta.url),'utf8');
  assert.match(proxy,/\{method:'GET',re:\/\^\\\/api\\\/support\\\/content\$\/\}/);
  assert.match(proxy,/'\/api\/insurance\/admin\/support\/content'\)return'\/api\/internal\/support\/content'/);
  assert.match(fs.readFileSync(new URL('../sites/ekodi-insurance/api/worker.js',import.meta.url),'utf8'),/handleSupportContent\(request, env\)/);
  const support=fs.readFileSync(new URL('../sites/ekodi-insurance/public/support.js',import.meta.url),'utf8');
  assert.match(support,/\/api\/insurance\/public\/api\/support\/content/);
  assert.match(support,/function loadRemoteContent/);
});
