import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ORDER_SHEETS} from '../christmas-2026-order-sheets.js';
import {buildSlides,openingState,worshipSheet} from '../christmas-261225-deck.js';
import {christmasWorship} from '../christmas-261225-api.js';
import {christmasWorshipPage,CHRISTMAS_WORSHIP_PATH,CHRISTMAS_STUDIO_SRC,CHECKIN_QR_URL} from '../christmas-261225-page.js';
import {isFirstPartyChurchStudioFrame} from '../platform-security-policy.js';
import {connectChapelRoom,pushChapelRoom,CHAPEL_LIVE_PATH,CHRISTMAS_LIVE_PATH} from '../chapel-261224-room.js';
import {messageBlocks} from '../christmas-2026-message.js';
import {renderLivePanel} from '../christmas-2026-live-panel.js';
const message='말씀 「시험 제목」\n본문 · 설교자\n비공개 서론\n■ 말씀 나눔\n1. 첫 대지 (사 9:2)\n비공개 설명\n■ 묵상 질문\n* 비공개 질문';
function world(){
 const store=new Map(),w={store,text:message,down:false,user:{id:'u',email_confirmed_at:'t',email:'joseph@ekodi.kr'}};
 const env={R2_BUCKET:{get:async k=>store.has(k)?{json:async()=>JSON.parse(store.get(k))}:null,put:async(k,v)=>{store.set(k,v)}}};
 const sources={sheets:async()=>ORDER_SHEETS,message:async()=>{if(w.down)throw Error('GOOGLE_DOWN');return {id:'doc_12345678',text:w.text}}};
 w.call=async(path,body,headers={authorization:'Bearer x'})=>{
  const r=await christmasWorship(new Request('https://ekodi.kr/',body===undefined?{headers}:{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body)}),path,env,async()=>w.user,sources,async s=>{w.pushed=s;if(w.roomDown)throw Error('x');return 4});
  return {status:r.status,data:await r.json()};
 };
 return w;
}
test('screens follow the order sheet, and the message section comes from the private original',()=>{
 const s=buildSlides({blocks:messageBlocks(message)}),rows=worshipSheet().rows;
 assert.deepEqual([...new Set(s.map(x=>x.step))],[-1,...rows.keys()]);
 const at=t=>s.find(x=>x.title===t);
 assert.equal(at('시험 제목').script,'본문 · 설교자\n\n비공개 서론');assert.equal(at('1. 첫 대지').foot,'사 9:2');assert.equal(at('묵상 질문').script,'· 비공개 질문');
 assert.equal(at('기쁘다 구주 오셨네').lines[0],'새찬송가 115장');
 assert.equal(s.filter(x=>x.title==='성탄의 고백').length,4);
});
test('the congregation receives only the current screen — never the script or what comes next',async()=>{
 const w=world(),pub=async()=>JSON.stringify((await w.call('public',undefined,{})).data);
 assert.deepEqual(JSON.parse(await pub()),JSON.parse(JSON.stringify(openingState())));
 const d=(await w.call('open',{})).data;assert.equal(d.code,'');assert.match(d.docUrl,/doc_12345678/);
 assert.doesNotMatch(await pub(),/첫 대지|비공개/);
 const i=d.slides.findIndex(s=>s.title==='시험 제목');
 assert.deepEqual((await w.call('move',{index:i,rev:d.rev})).data,{ok:true,viewers:4});
 assert.doesNotMatch(await pub(),/첫 대지|비공개/);assert.deepEqual(Object.keys(w.pushed),['index','count','step','rev','qr','slide','order']);
 w.roomDown=true;assert.deepEqual((await w.call('move',{index:i+1,rev:d.rev})).data,{ok:true,viewers:null});assert.match(await pub(),/첫 대지/);assert.doesNotMatch(await pub(),/비공개/);
 assert.equal((await w.call('move',{index:999,rev:d.rev})).status,400);
});
test('edits of the original are picked up; a stale screen list is refused; an outage opens the last copy',async()=>{
 const w=world(),a=(await w.call('open',{})).data;
 w.text=message.replace('첫 대지','바뀐 대지');const b=(await w.call('open',{})).data;assert.ok(b.slides.some(s=>s.title==='1. 바뀐 대지'));
 assert.equal((await w.call('move',{index:1,rev:a.rev})).data.code,'DECK_CHANGED');
 w.down=true;const c=(await w.call('open',{})).data;assert.equal(c.code,'GOOGLE_DOWN');assert.equal(c.rev,b.rev);
 const fresh=world();fresh.down=true;assert.equal((await fresh.call('open',{})).status,200);
});
test('screen wording can be edited, split by blank lines and restored',async()=>{
 const w=world(),a=(await w.call('open',{})).data,key=a.slides.find(s=>s.title==='기쁘다 구주 오셨네').key;
 const b=(await w.call('save',{key,rev:a.rev,title:'새 제목',body:'1절\n\n2절'})).data;assert.deepEqual(b.slides.filter(s=>s.key===key).map(s=>s.lines),[['1절'],['2절']]);
 assert.equal((await w.call('save',{key,rev:b.rev,title:' ',body:''})).status,400);assert.equal((await w.call('save',{key:'없음',rev:b.rev,title:'x',body:''})).status,400);
 assert.equal((await w.call('save',{key,rev:b.rev,reset:true})).data.rev,a.rev);
});
test('only the preacher accounts open it',async()=>{
 const w=world();assert.equal((await w.call('open',{},{})).status,401);
 for(const u of [{...w.user,email:'other@ekodi.kr'},{...w.user,email_confirmed_at:null}]){w.user=u;assert.equal((await w.call('open',{})).status,403)}
 assert.equal(w.store.size,0);
});
test('pages: valid scripts, one shared live viewer, no message text; the room is separate from the chapel',async()=>{
 for(const suffix of ['','presenter/']){
  const html=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH+suffix).text();
  for(const part of html.split('<script>').slice(1))new Function(part.split('</script>')[0]);
  if(!suffix)assert.match(html,/\.screen body>:not\(main\)/);
  assert.match(html,/<script>var __name=f=>f;\(function start/,'functions sent as text must survive the bundler');
  assert.equal(html.includes('/live/church/?mode=viewer&amp;embed=church-online'),!suffix);assert.equal(html.includes('id="broadcast"'),!!suffix);
 }
 // The studio is framed inside the presenter; only that page may lend camera and microphone to it.
 const host=christmasWorshipPage(CHRISTMAS_WORSHIP_PATH+'presenter/');assert.match(host.headers.get('permissions-policy'),/camera=\(self\)/);assert.equal(christmasWorshipPage(CHRISTMAS_WORSHIP_PATH).headers.get('permissions-policy'),null);
 const studio=new URL('https://ekodi.kr'+CHRISTMAS_STUDIO_SRC),asked=new Request(studio,{headers:{'sec-fetch-dest':'iframe','sec-fetch-site':'same-origin'}});
 assert.equal(isFirstPartyChurchStudioFrame(studio,asked,new Headers({'content-type':'text/html'})),true);
 assert.equal(christmasWorshipPage(CHRISTMAS_WORSHIP_PATH.slice(0,-1)).status,308);assert.equal(christmasWorshipPage('/ekodichurch/christmas/'),null);
 const names=[],env={CHAPEL_ROOM:{idFromName:n=>{names.push(n);return n},get:()=>({fetch:async()=>Response.json({count:1})})}};
 for(const p of [CHAPEL_LIVE_PATH,CHRISTMAS_LIVE_PATH])await connectChapelRoom(new Request('https://ekodi.kr'+p,{headers:{upgrade:'websocket'}}),env);
 await pushChapelRoom(env,{});await pushChapelRoom(env,{},CHRISTMAS_LIVE_PATH);
 assert.deepEqual(names,['261224','261225-christmas','261224','261225-christmas']);
 for(const f of ['platform-router-entry-worker.js','site-worker.js'])assert.match(readFileSync(new URL('../'+f,import.meta.url),'utf8'),/christmasWorshipPage\(url\.pathname,url\.search\)/);
 assert.match(readFileSync(new URL('../wrangler.site.toml',import.meta.url),'utf8'),/pattern = "ekodi\.kr\/ekodichurch\/christmas\/261225\*"/);
 assert.match(renderLivePanel(),/data-christmas-order-admin hidden href="\/ekodichurch\/christmas\/261225\/presenter\/"/);
});
test('a viewer who arrives early or hits a failed room keeps waiting and joins the next broadcast',()=>{
 const js=readFileSync(new URL('../tenant-live.js',import.meta.url),'utf8');
 assert.match(js,/throw lastError\}catch\(error\)\{[^}]*waitNextBroadcast\(\)\}/);assert.equal(js.split("waitNextBroadcast();return}").length>=5,true);
});
test('a misspelled or short address reaches the same screen and keeps ?screen=1',()=>{
 const to=(path,search='')=>{const r=christmasWorshipPage(path,search);return r&&[r.status,r.headers.get('location')]};
 for(const p of ['/ekodichurch/chrismas/261225/','/ekodichurch/chrismas/261225','/church/chrismas/261225/','/church/christmas/261225/'])assert.deepEqual(to(p,'?screen=1'),[302,CHRISTMAS_WORSHIP_PATH+'?screen=1']);
 assert.deepEqual(to('/ekodichurch/chrismas/261225/presenter/'),[302,CHRISTMAS_WORSHIP_PATH+'presenter/']);
 assert.deepEqual(to('/ekodichurch/christmas/261225','?screen=1'),[308,CHRISTMAS_WORSHIP_PATH+'?screen=1']);
 for(const p of ['/church/christmas/2026','/ekodichurch/chrismas/2612259','/ekodichurch/chrismas/'])assert.equal(to(p),null);
 assert.match(readFileSync(new URL('../wrangler.site.toml',import.meta.url),'utf8'),/pattern = "ekodi\.kr\/ekodichurch\/chrismas\/261225\*"/);
});
test('presenter on a phone: compact controls, larger script box, nothing covering 「다음」',async()=>{
 const html=await christmasWorshipPage('/ekodichurch/christmas/261225/presenter/').text(),phone=html.slice(html.indexOf('@media(max-width:700px)'),html.indexOf('@media screen{#paper'));
 assert.match(phone,/main \.turn button\{min-height:46px/);assert.match(phone,/button,select,a\.btn\{min-height:36px/);
 assert.match(phone,/#read\{height:calc\(100dvh - 170px\)/);assert.match(phone,/\.ekodi-assist\{display:none!important\}/);
 assert.doesNotMatch(await christmasWorshipPage('/ekodichurch/christmas/261225/').text(),/\.ekodi-assist\{display:none!important\}\}@media screen/);
});

test('screens carry matching pictures, and the reader is named at the bottom',()=>{
 const s=buildSlides(),pic=t=>s.find(x=>x.title===t).image;
 assert.match(pic('기쁘다 구주 오셨네'),/img\/joy\.svg$/);assert.match(pic('참 반가운 성도여'),/shepherds/);assert.match(pic('고요한 밤 거룩한 밤'),/silent/);
 const read=s.find(x=>x.title==='성경봉독');assert.equal(read.kicker,'');assert.match(read.foot,/\n정성 자매$/);
 for(const x of s.filter(x=>x.image))assert.equal(christmasWorshipPage(x.image).headers.get('content-type'),'image/svg+xml;charset=utf-8');
});
test('picture, wording and script are edited together; the script stays private and untouched fields keep following the original',async()=>{
 const w=world(),a=(await w.call('open',{})).data,at=t=>a.slides.findIndex(s=>s.title===t),point=a.slides[at('1. 첫 대지')];
 const u='u-'+'a'.repeat(64);
 let d=(await w.call('save',{key:point.key,rev:a.rev,...point.edit,script:'고친 비공개 원고',images:['silent']})).data;
 const i=d.slides.findIndex(s=>s.key===point.key);assert.equal(d.slides[i].script,'고친 비공개 원고');
 await w.call('move',{index:i,rev:d.rev});assert.match(w.pushed.slide.image,/silent/);assert.doesNotMatch(JSON.stringify(w.pushed),/비공개/);
 w.text=message.replace('첫 대지','바뀐 대지');d=(await w.call('open',{})).data;assert.equal(d.slides[i].title,'1. 바뀐 대지');assert.equal(d.slides[i].script,'고친 비공개 원고');
 const key=d.slides[at('기쁘다 구주 오셨네')].key;
 d=(await w.call('save',{key,rev:d.rev,images:[u,u.replaceAll('a','b')],full:true})).data;assert.deepEqual(d.slides.filter(s=>s.key===key).map(s=>[s.full,s.lines.length,s.image.slice(-3)]),[[true,0,'aaa'],[true,0,'bbb']]);
 for(const images of [['../x'],['https://x.invalid/a.jpg'],['constructor'],'joy'])assert.equal((await w.call('save',{key,rev:d.rev,images})).status,400);
});
test('uploads: preacher only, JPEG only, readable by address',async()=>{
 const store=new Map(),env={R2_BUCKET:{get:async k=>store.has(k)?{arrayBuffer:async()=>store.get(k)}:null,put:async(k,v)=>{store.set(k,v)}}};
 const send=(bytes,email='joseph@ekodi.kr')=>christmasWorship(new Request('https://ekodi.kr/',{method:'POST',headers:{authorization:'Bearer x','content-type':'image/jpeg'},body:bytes}),'image',env,async()=>({id:'u',email_confirmed_at:'t',email}),{});
 const jpeg=new Uint8Array([0xff,0xd8,0xff,1,2]);
 assert.equal((await send(jpeg,'other@ekodi.kr')).status,403);assert.equal((await send(new TextEncoder().encode('<svg onload=1>'))).status,400);assert.equal((await send(new Uint8Array(6*1024*1024+1).fill(0xff))).status,400);assert.equal(store.size,0);
 const {name}=await(await send(jpeg)).json(),get=p=>christmasWorship(new Request('https://ekodi.kr/'),p,env,async()=>null,{});
 const file=await get('image/'+name.slice(2));assert.equal(file.headers.get('content-type'),'image/jpeg');assert.deepEqual(new Uint8Array(await file.arrayBuffer()),jpeg);
 assert.equal((await get('image/'+'0'.repeat(64))).status,404);
});

test('on a PC the script box and the screen share one grid row, so they are always the same size',async()=>{
 const css=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH+'presenter/').text();
 assert.match(css,/"read screen"/);assert.match(css,/#read,#editbox\{grid-area:read;align-self:stretch;height:0;min-height:100%\}/);assert.match(css,/#slide,#studio\{grid-area:screen/);
});

test('바로 추가하기: added pictures follow the original screens one by one and can be removed',async()=>{
 const w=world(),a=(await w.call('open',{})).data,key=a.slides.find(s=>s.title==='기쁘다 구주 오셨네').key,u=c=>'u-'+c.repeat(64);
 let d=(await w.call('save',{key,rev:a.rev,extra:[u('a'),u('b')]})).data;
 assert.deepEqual(d.slides.filter(s=>s.key===key).map(s=>[!!s.full,s.image.slice(-3),s.page,s.pages]),[[false,'svg',1,3],[true,'aaa',2,3],[true,'bbb',3,3]]);
 assert.equal((await w.call('save',{key,rev:d.rev,extra:['/x']})).status,400);assert.equal((await w.call('save',{key,rev:d.rev,extra:Array(13).fill(u('a'))})).status,400);
 assert.equal((await w.call('save',{key,rev:d.rev,extra:[]})).data.rev,a.rev);
});

test('opening the broadcast lays out script, screen and studio in three columns with the start button first',async()=>{
 const html=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH+'presenter/').text();
 assert.match(html,/grid-template-areas:"send tools tools" "step head live" "read screen live" "edit print live"/);
 assert.match(html,/id="nextslide"/);
 assert.match(html,/broadcast-actions\{order:-9!important/);
 assert.doesNotMatch(await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH).text(),/id="nextslide"/);
});

test('the screen can carry a movable camera picture and the presenter keeps control of it',async()=>{
 const host=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH+'presenter/').text(),seen=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH).text();
 for(const html of [host,seen]){assert.match(html,/<div id="cam" hidden><video muted autoplay playsinline>/);assert.match(html,/function camBox\(/)}
 assert.match(host,/id="camera"[^>]*>카메라 보이기/);assert.match(host,/휴대폰 카메라 \(QR 연결\)/);
 // 영상은 같은 컴퓨터의 두 창 사이에서만 오간다. 스크린 주소는 카메라 권한을 요구하지 않는다.
 assert.doesNotMatch(seen,/getUserMedia/);
 assert.equal((await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH)).headers.get('permissions-policy'),null);
 // 방송실 안의 링크가 방송실을 밀어내지 않게 새 탭으로 연다.
 assert.match(host,/a\.target='_blank'/);
});
test('WeChat viewers get the slide first, Chinese labels and no dependence on newer browser features',async()=>{
 const html=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH).text();
 assert.match(html,/MicroMessenger/);assert.match(html,/观看直播视频/);assert.match(html,/北京时间上午10点/);
 assert.match(html,/self\.BroadcastChannel\?/);assert.match(html,/if\(AbortSignal\.timeout\)/);
 assert.doesNotMatch(html,/(?:src|href)="https?:/);
});

test('the attendance QR sits on the screen, moves like the camera and opens the Christmas meeting for check-in',async()=>{
 const host=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH+'presenter/').text(),seen=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH).text();
 for(const html of [host,seen])assert.match(html,/<div id="att" hidden><svg/);
 assert.equal(CHECKIN_QR_URL,'https://ekodi.kr/checkin?site=church');
 assert.match(host,/action:'open_session'/);assert.match(host,/2026-12-25T02:00:00\.000Z/);
 assert.match(host,/id="attend"/);assert.match(host,/\/checkin\/manage\?site=church/);
 assert.doesNotMatch(seen,/open_session/);
});

test('service pages stay free of the statistics card and offer the multi-channel guide to the presenter only',async()=>{
 const host=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH+'presenter/').text(),seen=await christmasWorshipPage(CHRISTMAS_WORSHIP_PATH).text();
 for(const html of [host,seen])assert.match(html,/<html[^>]*data-ekodi-stats="off"/);
 assert.match(host,/facebook\.com\/live\/producer/);assert.doesNotMatch(seen,/facebook\.com\/live\/producer/);
});
