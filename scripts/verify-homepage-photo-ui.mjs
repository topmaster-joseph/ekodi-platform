// EKODI-owned isolated Chromium: public photo/layout proof, no customer writes.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {ekodiBizHomepageServiceHtml} from '../ekodibiz-homepage-service-page.js';
import {homepageDesignLibraryResponse} from '../homepage-design-view.js';
import {HOMEPAGE_SAMPLE_PHOTOS,HOMEPAGE_PHOTO_VERSION} from '../homepage-design-photo.js';
const ORIGIN='https://ekodi.kr';
export const HOMEPAGE_PHOTO_ASSET_PATHS=new Set(Object.keys(HOMEPAGE_SAMPLE_PHOTOS).flatMap(key=>[480,1200].map(w=>'/homepage/media/v1/'+key+'-'+w+'.webp')));
export async function fulfillHomepagePhotoAsset(route){
 const request=route.request(),url=new URL(request.url());
 if(url.origin!==ORIGIN||!['GET','HEAD'].includes(request.method())||!HOMEPAGE_PHOTO_ASSET_PATHS.has(url.pathname))return false;
 const bytes=await fs.readFile(new URL('../homepage-media/v1/'+url.pathname.split('/').at(-1),import.meta.url));
 await route.fulfill({status:200,contentType:'image/webp',body:request.method()==='HEAD'?undefined:bytes});return true;
}
export async function verifyHomepagePhotoUi({source=process.env.EKODI_HOMEPAGE_OWNER_SOURCE||'production',artifactRoot='artifacts/homepage-owner-design-ui/photo-first'}={}){
 assert.ok(['repo','production'].includes(source));const {chromium}=await import('playwright');
 const browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:390,height:844},locale:'ko-KR'}),unexpected=[],errors=[],results=[];let quota=false;
 await fs.mkdir(artifactRoot,{recursive:true});let page;
 try{
  await context.route('**/*',async route=>{const r=route.request(),u=new URL(r.url());
   if(quota)return route.abort('blockedbyclient');
   if(!['GET','HEAD'].includes(r.method())){unexpected.push({kind:'blocked-write',path:u.pathname});return route.abort('blockedbyclient');}
   if(r.isNavigationRequest()&&u.origin!==ORIGIN){unexpected.push({kind:'external-navigation'});return route.abort('blockedbyclient');}
   if(source==='repo'){
    if(await fulfillHomepagePhotoAsset(route))return;
    if(u.origin===ORIGIN&&u.pathname==='/favicon.ico')return route.fulfill({status:204,body:''});
    if(u.origin===ORIGIN&&u.pathname==='/homepage')return route.fulfill({contentType:'text/html',body:ekodiBizHomepageServiceHtml()});
    if(u.origin===ORIGIN&&u.pathname==='/homepage/designs'){const response=homepageDesignLibraryResponse(u);return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});}
    unexpected.push({kind:'offline-network-attempt',path:u.pathname});return route.abort('blockedbyclient');
   }
   return route.continue();
  });
  page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()===429)quota=true;});
  async function load(url){const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});assert.equal(response.status(),200);assert.equal(await page.locator('[data-homepage-photo-version]').getAttribute('data-homepage-photo-version'),HOMEPAGE_PHOTO_VERSION);}
  async function checkPhotos(){const images=page.locator('img');assert.ok(await images.count()>0);for(const img of await images.all()){await img.scrollIntoViewIfNeeded();assert.equal(await img.evaluate(async el=>{try{await el.decode();return el.naturalWidth>0&&el.naturalHeight>0;}catch{return false;}}),true,'photo must decode successfully (responsive srcset may density-correct naturalWidth)');}await page.evaluate(()=>scrollTo(0,0));}
  await load(ORIGIN+'/homepage?photo_ui_version='+HOMEPAGE_PHOTO_VERSION);await checkPhotos();
  for(const width of [360,390,768,1366]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'landing overflow at '+width);if(width===390||width===1366)await page.screenshot({path:path.join(artifactRoot,'landing-'+width+'.png'),fullPage:true});}
  await page.locator('[name=audience][value=organization]').check();assert.ok((await page.locator('#designSelectionImage').getAttribute('src')).includes('organization-480.webp'));assert.equal(await page.locator('#plan').inputValue(),'S1');assert.match(await page.locator('#calcMonthly').innerText(),/9,900/);
  await page.locator('#designBrowse').click();await page.locator('.tiles .tile').first().waitFor();assert.ok(page.url().includes('field=organization'));assert.equal(await page.locator('.tiles .tile').count(),12);await checkPhotos();
  for(const width of [360,390,768,1366]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'gallery overflow at '+width);if(width===390||width===1366)await page.screenshot({path:path.join(artifactRoot,'gallery-'+width+'.png'),fullPage:true});}
  await page.getByRole('link',{name:'크게 보기·선택',exact:true}).first().click();await page.getByRole('link',{name:'이 디자인으로 신청하기',exact:true}).waitFor();await checkPhotos();
  await page.getByRole('link',{name:'이 디자인으로 신청하기',exact:true}).click();await page.locator('#designChoice').waitFor({state:'attached'});assert.equal(await page.locator('#designChoice').inputValue(),'organization-001');assert.equal(await page.locator('#plan').inputValue(),'S1');assert.equal(await page.locator('[name=audience]:checked').inputValue(),'organization');
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);assert.equal(quota,false);
  results.push({photoDecode:true,viewports:[360,390,768,1366],audiencePreview:true,selectionRoundtrip:true,pricePreserved:true});
 }catch(error){if(page){await page.screenshot({path:path.join(artifactRoot,'failure.png'),fullPage:true}).catch(()=>{});}await fs.writeFile(path.join(artifactRoot,'failure.json'),JSON.stringify({error:error.message,source,unexpected,errors},null,2));throw error;}
 finally{await context.close();await browser.close();}
 const report={ok:true,assetSource:source,photoVersion:HOMEPAGE_PHOTO_VERSION,liveCustomerWrites:0,realAccountAuthentication:false,results};await fs.writeFile(path.join(artifactRoot,'result.json'),JSON.stringify(report,null,2));console.log('EKODI_HOMEPAGE_PHOTO_UI='+JSON.stringify(report));return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await verifyHomepagePhotoUi();
