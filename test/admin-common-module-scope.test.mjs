import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {classifySiteAdminItem,commonSectionForItem,siteFunctionItems} from '../admin-site-functions.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const registry=read('common-services-admin.js');
const audience=JSON.parse(read('config/admin-menu-audience-policy.json'));
test('every existing engine card has exactly one functional classification; no invented card',()=>{
  const services=registry.split('const SERVICES=Object.freeze([')[1].split('const MODULE_FUNCTIONS=')[0];
  const ids=[...services.matchAll(/\{id:'([^']+)',name:/g)].map(m=>m[1]);
  const classes=registry.split('const MODULE_FUNCTIONS=Object.freeze([')[1].split('const moduleFunction=')[0];
  const mapped=[...classes.matchAll(/modules:\[([^\]]+)\]/g)].flatMap(m=>[...m[1].matchAll(/'([^']+)'/g)].map(v=>v[1]));
  assert.ok(ids.length>=35);assert.equal(new Set(ids).size,ids.length);
  assert.equal(new Set(mapped).size,mapped.length);assert.deepEqual(mapped.toSorted(),ids.toSorted());
  for(const id of ['engine-common','engine-ai','capabilities','site-fn-ai','site-fn-events'])assert.equal(audience.classification.entries[id].audience,'platform-super-admin');
  assert.match(registry,/id="commonServicesFunctionFilter"/);
  assert.match(registry,/function moduleBoundary\(/);
  assert.match(registry,/관리화면과 사용자 기능 이용권은 별개/);
});
test('every module has exactly one scope: super-admin only, applied to sites, or an existing user service',()=>{
  const services=registry.split('const SERVICES=Object.freeze([')[1].split('const MODULE_FUNCTIONS=')[0];
  const ids=[...services.matchAll(/\{id:'([^']+)',name:/g)].map(m=>m[1]);
  const scopes=registry.split('const MODULE_SCOPES=Object.freeze([')[1].split('const moduleScope=')[0];
  assert.deepEqual([...scopes.matchAll(/\{id:'([^']+)',label:/g)].map(m=>m[1]),['central','site','service']);
  const mapped=[...scopes.matchAll(/items:\[([^\]]+)\]/g)].flatMap(m=>[...m[1].matchAll(/'([^']+)'/g)].map(v=>v[1]));
  assert.equal(new Set(mapped).size,mapped.length);assert.deepEqual(mapped.toSorted(),ids.toSorted());
  assert.match(registry,/id="commonServicesScopeFilter"/);
});
test('Meet and Minutes are internal common-engine cards; Minutes is switched on per site and not user-service registered',()=>{
  for(const id of ['meet','minutes'])assert.match(registry,new RegExp("\\{id:'"+id+"',.*category:'common'.*operatorOnly:true,moduleOnly:true"));
  assert.match(registry,/id:'minutes'.*availability:'사이트별 켜기',applyRule:'승인'/);
  assert.match(registry,/if\(service\.moduleOnly\)return null/);
  assert.match(registry,/\/api\/realtime\/meetings\/open-all/);
  assert.doesNotMatch(read('ekodi-service-manifest.js'),/\{id:'(?:minutes|meet)'/);
  assert.equal(JSON.parse(read('config/ecosystem-services.json')).services.some(s=>['meet','minutes'].includes(s.id)),false);
});
test('site-owned menu receives a matching central link but does not invent functions for unconnected site',()=>{
  for(const key of ['meet','meetings','minutes','meeting-minutes']){
    assert.equal(classifySiteAdminItem({key}),'ai');
    assert.equal(commonSectionForItem({key},'ai'),'engine-common');
  }
  assert.deepEqual(siteFunctionItems({groups:[]},'ai'),[]);
  const items=siteFunctionItems({groups:[{id:'example',items:[{key:'minutes',label:'회의록',href:'/example/my/?tab=site'}]}]},'ai');
  assert.equal(items.length,1);assert.equal(items[0].commonSection,'engine-common');
  assert.equal(items[0].href,'/example/my/?tab=site');
});
test('central aggregation requires the server-side verified admin marker rather than tenant role',()=>{
  const api=read('realtime-meeting.js');
  const section=api.slice(api.indexOf('${PREFIX}/open-all'),api.indexOf("if (url.pathname === PREFIX"));
  assert.match(section,/access\.identity\.platformAdminRole !== 'super_admin'/);
  assert.ok(section.indexOf('platform_super_admin_required')<section.indexOf('SELECT'));
  assert.doesNotMatch(section,/m\.title|m\.room_id,m\./);
  assert.match(section,/meeting_overview_unavailable/);
  assert.match(read('realtime-control.js'),/sessions\.token_hash=\? AND sessions\.expires_at>\?/);
});
