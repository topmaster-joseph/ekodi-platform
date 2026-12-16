import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {COMMON_DESIGN_MODULES as C,DESIGN_LAYOUTS as L,DESIGN_FIELDS as F,DESIGN_ENTITLEMENTS as E,fieldDesignModules,resolveHomepageDesign as resolve} from '../homepage-design-catalog.js';
import {renderDesignModule,homepageDesignLibraryResponse,designArtwork,HOMEPAGE_DESIGN_CSS} from '../homepage-design-view.js';
import {renderHomepageSiteHtml,fetchHomepageSite} from '../homepage-subscription-site.js';
import {ekodiBizHomepageServiceHtml,ekodiBizHomepageRoute,HOMEPAGE_PRICING} from '../ekodibiz-homepage-service-page.js';
import {homepageDesignOwnerClient} from '../homepage-design-client.js';
const site={published:true,plan:'S4',audience:'business',display_name:'검증용 공간',headline:'긴 이름과 이야기가 있는 공간의 홈페이지',intro:'실제 소개입니다.',phone:'010-1234-5678',address:'무안',hours:'11:00~22:00',links:[],hero:'hp-abcd1234/hero.jpg',gallery:[{path:'hp-abcd1234/a.jpg',caption:'공간'}],posts:[{title:'실제 소식',body:'등록 원문',created_at:'2026-12-01'}],events:[{title:'등록 일정',event_date:'2026-12-10',event_time:'11:00',place:'모임 공간'}]};

test('500 common modules and 500 per each of eleven fields have stable IDs and structural definitions',()=>{
 assert.equal(C.length,500);assert.equal(new Set(C.map(m=>m.id)).size,500);assert.equal(L.length,50);assert.equal(new Set(L.map(l=>JSON.stringify([l.kind,l.textShare,l.aspect,l.anchor,l.frame]))).size,50);assert.equal(F.length,11);
 let total=C.length;for(const field of F){const modules=fieldDesignModules(field.id);assert.equal(modules.length,500);assert.equal(new Set(modules.map(m=>m.id)).size,500);assert.equal(new Set(modules.map(m=>JSON.stringify([m.layout,m.sectionOrder]))).size,500);assert.deepEqual(modules,fieldDesignModules(field.id));total+=modules.length;}assert.equal(total,6000);
});
test('every common definition actually renders safe semantic content with its own spatial profile',()=>{
 const design=resolve(site,'hp-abcd1234');for(const m of C){const html=renderDesignModule(m.id,{title:'<script>제목</script>',body:'등록한 내용',artwork:true,items:[{title:'내용',body:'본문'}]},design);assert.ok(html.includes(`data-design-module="${m.id}"`));assert.ok(html.includes(`data-layout="${m.layout}"`));assert.ok(!html.includes('<script>제목</script>'));assert.ok(html.includes('&lt;script&gt;'));}
});
test('layout adapts long titles, lengthy copy and missing images',()=>{
 const html=renderDesignModule('common-about-07',{title:'가'.repeat(60),body:'나'.repeat(900)});assert.ok(html.includes('data-content-fit="long-title"'));assert.ok(html.includes('data-kind="poster"'));assert.ok(html.includes('data-empty-media="true"'));
 assert.ok(HOMEPAGE_DESIGN_CSS.includes('@media(max-width:700px)'));assert.ok(HOMEPAGE_DESIGN_CSS.includes('prefers-reduced-motion'));
});
test('deterministic site signature is stable while different sites get different artwork',()=>{
 assert.deepEqual(resolve(site,'hp-abcd1234'),resolve(site,'hp-abcd1234'));assert.notEqual(designArtwork(resolve(site,'hp-abcd1234').seed),designArtwork(resolve(site,'hp-abcd5678').seed));
 const old=renderHomepageSiteHtml({...site,published:false,design:{field:'food',index:500}},'hp-abcd1234').html;assert.ok(!old.includes(site.display_name));assert.ok(!old.includes('data-design-id='));
});
test('tier capabilities are enforced even against forged preference plan',()=>{
 const forged={plan:'S4',field:'food',index:500,theme:3,font:'serif',density:'airy',aspect:'16/9',radius:'round',alignment:'end',order:['news','gallery'],modules:{contact:'common-contact-50',hero:'common-hero-50'}};
 const s1=resolve({...site,plan:'S1'},'hp-abcd1234',forged);assert.ok(s1.module.index<=50);assert.equal(s1.aspect,'auto');assert.equal(s1.density,'balanced');assert.deepEqual(s1.modules,{});
 const s2=resolve({...site,plan:'S2'},'hp-abcd1234',forged);assert.equal(s2.module.index,500);assert.equal(s2.theme,3);assert.equal(s2.density,'balanced');assert.equal(s2.aspect,'auto');assert.equal(s2.modules.hero,50);assert.equal(s2.modules.contact,undefined);
 const s3=resolve({...site,plan:'S3'},'hp-abcd1234',forged);assert.equal(s3.density,'airy');assert.equal(s3.aspect,'auto');assert.equal(s3.order[0],'news');assert.equal(s3.modules.contact,50);
 const s4=resolve(site,'hp-abcd1234',forged);assert.equal(s4.aspect,'16/9');assert.equal(s4.radius,'round');assert.equal(HOMEPAGE_PRICING.plans.S1.monthly,9900);
});
test('all rich-site recipes retain real content and produce distinct render descriptions',()=>{
 const signatures=new Set();for(const m of fieldDesignModules('food')){const html=renderHomepageSiteHtml({...site,design:{field:'food',index:m.index}},'hp-abcd1234','https://media.example.invalid/').html;for(const text of ['검증용 공간','실제 소식','등록 일정','등록 원문','010-1234-5678'])assert.ok(html.includes(text));signatures.add(html.match(/<main[\s\S]*<\/main>/)[0]);assert.ok(!html.includes('data-homepage-site="preparing"'));}assert.equal(signatures.size,500);
});
test('gallery is paginated, plan-aware, read-only, and supports native GET/HEAD',async()=>{
 for(const search of ['?field=food&plan=S4','?field=food&plan=S4&design=food-500','?library=common&plan=S4','?library=common&plan=S4&module=common-faq-50']){const u=new URL('https://ekodi.kr/homepage/designs'+search),r=ekodiBizHomepageRoute(new Request(u),u),html=await r.text();assert.equal(r.status,200);assert.ok(html.includes('500'));assert.ok(html.length<150000);assert.ok(!html.includes('<script>'));}
 const r=homepageDesignLibraryResponse(new URL('https://ekodi.kr/homepage/designs?field=food&plan=S1'));const html=await r.text();assert.ok(!html.includes('design=food-051'));assert.ok(html.includes('design=food-001'));
 assert.equal(await homepageDesignLibraryResponse(new URL('https://ekodi.kr/homepage/designs'),{head:true}).text(),'');
});
test('site RPC adds only the published design projection and falls back if schema is unavailable',async()=>{
 const calls=[];const fetcher=async(url)=>{calls.push(url);return url.endsWith('homepage_site_public')?Response.json(site):Response.json({ok:true,plan:'S4',design:{field:'food',index:123}});};
 const result=await fetchHomepageSite('hp-abcd1234',{SUPABASE_URL:'https://db.example.invalid',SUPABASE_PUBLISHABLE_KEY:'public'},fetcher);assert.equal(result.design.index,123);assert.equal(calls.length,2);
 calls.length=0;await fetchHomepageSite('hp-abcd1234',{SUPABASE_URL:'https://db.example.invalid',SUPABASE_PUBLISHABLE_KEY:'public'},async(url)=>{calls.push(url);return Response.json({published:false});});assert.equal(calls.length,1);
 const fallback=await fetchHomepageSite('hp-abcd1234',{SUPABASE_URL:'https://db.example.invalid',SUPABASE_PUBLISHABLE_KEY:'public'},async(url)=>url.endsWith('homepage_site_public')?Response.json(site):new Response('',{status:404}));assert.equal(fallback.display_name,site.display_name);
});
test('script serialization compiles, preserves native owner save, and intake retains design choice',()=>{
 const html=ekodiBizHomepageServiceHtml();for(const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(match[1]);new vm.Script(homepageDesignOwnerClient());
 assert.ok(html.includes("options:{segment:audience().id,design:designPreference()||(audience().id==='church'?{field:'nonprofit'}:{})"));assert.ok(html.includes("rpc('homepage_design_save'"));assert.ok(html.includes('p_expected_revision:d.revision'));assert.ok(html.includes('data-design-restore'));assert.ok(html.includes('homepage-manager-rendered'));
});
test('unsafe content and images cannot create markup, script or editable preview',()=>{
 const html=renderHomepageSiteHtml({...site,display_name:'<img src=x onerror=alert(1)>',intro:'</script><script>bad()</script>',links:[{label:'unsafe',url:'javascript:alert(1)'}]},'hp-abcd1234').html;assert.ok(!html.includes('<script>bad()'));assert.ok(!html.includes('href="javascript:'));
 assert.ok(!renderDesignModule('common-hero-01',{title:'safe',image:'javascript:alert(1)'}).includes('src="javascript:'));
});
