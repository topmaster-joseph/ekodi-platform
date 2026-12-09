import {readFile} from 'node:fs/promises';
import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {DESIGN_FIELDS,DESIGN_NARRATIVE_ORDERS,fieldSectionOrder,defaultHomepageDesignControls,resolveHomepageDesign,designSeed} from '../homepage-design-catalog.js';
import {homepageDesignOwnerClient,HOMEPAGE_OWNER_EDITOR_VERSION} from '../homepage-design-client.js';
import {ekodiBizHomepageServiceHtml} from '../ekodibiz-homepage-service-page.js';
import {fixtureRouteKind,OWNER_FIXTURE_DB_ORIGIN as DB} from '../scripts/lib/homepage-owner-ui-fixtures.mjs';
test('automatic serif and narrative order are preserved as the editor default',()=>{const slug='hp-eeee0001',seed=designSeed(slug),field=DESIGN_FIELDS.find(f=>f.id==='brand'),index=seed%500+1;
 const d=defaultHomepageDesignControls(seed,fieldSectionOrder(field,index,DESIGN_NARRATIVE_ORDERS));assert.equal(d.font,'serif');assert.deepEqual(d.order,['contact','gallery','events','about','news']);assert.equal(d.theme,9);
 const actual=resolveHomepageDesign({plan:'S3',audience:'business'},slug);assert.equal(actual.font,d.font);assert.deepEqual(actual.order,d.order);
});
test('explicitly saving defaults preserves rendering for all subscription tiers',()=>{for(const plan of ['S1','S2','S3','S4']){const site={plan,audience:'business'},slug='hp-eeee0001',before=resolveHomepageDesign(site,slug),defaults=defaultHomepageDesignControls(before.seed,before.module.sectionOrder),after=resolveHomepageDesign(site,slug,{field:before.field.id,index:before.module.index,...defaults});assert.deepEqual(after,before);}});
test('browser fixtures cannot forward unknown provider operations or writes',()=>{
 for(const name of ['homepage_my_requests','homepage_site_manage','homepage_design_read','homepage_design_save'])assert.equal(fixtureRouteKind(DB+'/rest/v1/rpc/'+name,'POST'),'rpc');
 assert.equal(fixtureRouteKind(DB+'/rest/v1/rpc/homepage_site_owner_update','POST'),'block-provider');assert.equal(fixtureRouteKind(DB+'/auth/v1/token','POST'),'block-provider');assert.equal(fixtureRouteKind(DB+'/rest/v1/profiles','GET'),'block-provider');
 assert.equal(fixtureRouteKind('https://ekodi.kr/cdn-cgi/challenge-platform/h/g/precursor/abc/0.1:2:x/y','POST'),'edge-challenge');assert.equal(fixtureRouteKind('https://ekodi.kr/cdn-cgi/other','POST'),'block-write');assert.equal(fixtureRouteKind('https://evil.invalid/cdn-cgi/challenge-platform/x','POST'),'block-write');
 assert.equal(fixtureRouteKind('https://ekodi.kr/mail/api/contact','POST'),'block-write');assert.equal(fixtureRouteKind('https://external.invalid/','GET',true),'block-navigation');assert.equal(fixtureRouteKind('https://ekodi.kr/homepage','GET',true),'public-asset');
});
test('serialized default helpers are self-contained and source version is explicit',()=>{const order=vm.runInNewContext('('+fieldSectionOrder.toString()+')')({lead:1},1,[['about','gallery','contact']]);assert.equal(Array.from(order).join(','),'gallery,contact,about');const derive=vm.runInNewContext('('+defaultHomepageDesignControls.toString()+')');assert.equal(derive(3,[]).font,'serif');new vm.Script(homepageDesignOwnerClient());assert.ok(ekodiBizHomepageServiceHtml().includes('data-homepage-owner-editor-version="'+HOMEPAGE_OWNER_EDITOR_VERSION+'"'));});


test('guarded release invokes owner proof sequentially on production only and retains its evidence', async()=>{
 const workflow=await readFile(new URL('../.github/workflows/verify-admin-production-ui-e2e.yml',import.meta.url),'utf8');
 const anchor='      - name: Verify deployed homepage owner design controls with inert fixtures';
 const start=workflow.indexOf(anchor);assert.ok(start>workflow.indexOf('      - name: Verify BBQCG guest/public production contracts'));
 const step=workflow.slice(start,workflow.indexOf('\n      - name:',start+anchor.length));
 assert.match(step,/if: \$\{\{ github\.event_name != 'pull_request' \}\}/);
 assert.match(step,/EKODI_HOMEPAGE_OWNER_SOURCE: production/);
 assert.match(step,/run: node scripts\/verify-homepage-owner-design-ui\.mjs/);
 assert.doesNotMatch(step,/always\(\)|continue-on-error|secrets\./);
 assert.match(workflow,/artifacts\/homepage-owner-design-ui/);
});
