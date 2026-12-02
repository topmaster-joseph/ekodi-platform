import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {homepageSamplePhoto,homepageAudiencePhoto,HOMEPAGE_SAMPLE_PHOTOS,HOMEPAGE_PHOTO_VERSION} from '../homepage-design-photo.js';
import {ekodiBizHomepageServiceHtml,HOMEPAGE_PRICING} from '../ekodibiz-homepage-service-page.js';
import {homepageDesignLibraryResponse} from '../homepage-design-view.js';
import {DESIGN_FIELDS,DESIGN_ENTITLEMENTS} from '../homepage-design-catalog.js';
import {renderHomepageSiteHtml} from '../homepage-subscription-site.js';
test('every field and audience has an owned photo sample and bounded real WebP assets',async()=>{
 const keys=new Set(Object.keys(HOMEPAGE_SAMPLE_PHOTOS));let total=0;
 for(const f of DESIGN_FIELDS){const p=homepageSamplePhoto(f.id);assert.ok(keys.has(p.key));assert.ok(p.src.startsWith('https://ekodi.kr/homepage/media/v1/'));assert.ok(p.alt.endsWith('예시'));}
 for(const id of ['personal','business','institution','community','organization','event'])assert.ok(homepageAudiencePhoto(id).thumb.endsWith('-480.webp'));
 for(const key of keys)for(const width of [480,1200]){const b=await fs.readFile(new URL(`../homepage-media/v1/${key}-${width}.webp`,import.meta.url));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<230000);total+=b.length;}
 assert.ok(total<1500000,'the entire seven-photo set must stay below 1.5MB');
});
test('photo gallery stays read-only, within tier limits, and preserves the chosen design at intake',async()=>{
 for(const plan of Object.keys(DESIGN_ENTITLEMENTS)){const html=await homepageDesignLibraryResponse(new URL('https://ekodi.kr/homepage/designs?field=food&plan='+plan)).text();assert.ok(html.includes(HOMEPAGE_PHOTO_VERSION));assert.equal((html.match(/class="tile"/g)||[]).length,12);assert.ok(html.includes('AI로 만든 사진'));assert.ok(!html.includes('<script>'));assert.ok(html.length<150000);}
 const blocked=await homepageDesignLibraryResponse(new URL('https://ekodi.kr/homepage/designs?field=food&plan=S1&design=food-500')).text();assert.ok(!blocked.includes('href="/homepage?design=food-500'));
 const chosen=await homepageDesignLibraryResponse(new URL('https://ekodi.kr/homepage/designs?field=food&plan=S4&design=food-500')).text();assert.ok(chosen.includes('/homepage?design=food-500&amp;plan=S4#apply'));
});
test('photo-first landing retains transparent pricing and private customer renderers never inherit sample photos',()=>{
 const html=ekodiBizHomepageServiceHtml();assert.ok(html.includes('photo-hero'));assert.equal((html.match(/class="audience-choice photo-choice"/g)||[]).length,6);assert.ok(html.indexOf('id="designSelectionImage"')<html.indexOf('id="plan"'));assert.ok(html.includes('12개월 이용 합계 118,800원'));assert.equal(HOMEPAGE_PRICING.plans.S1.monthly,9900);assert.ok(html.includes('준비 중인 기능은 제공 전까지 청구하지 않습니다.'));
 const site=renderHomepageSiteHtml({published:true,plan:'S1',display_name:'내 가게',intro:'직접 쓴 글',links:[]},'hp-abc12345').html;assert.ok(!site.includes('/homepage/media/'));assert.ok(site.includes('직접 쓴 글'));
});


test('public photos stay below reserved homepage namespace and do not claim tenant roots',async()=>{const registry=await fs.readFile(new URL('../platform-route-registry.js',import.meta.url),'utf8');assert.ok(registry.includes("'homepage'"));for(const field of DESIGN_FIELDS)assert.equal(new URL(homepageSamplePhoto(field.id).src).pathname.split('/')[1],'homepage');const build=await fs.readFile(new URL('../scripts/build.mjs',import.meta.url),'utf8');assert.ok(build.includes('`${output}homepage/media`'));});
