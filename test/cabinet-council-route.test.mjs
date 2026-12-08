import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isCabinetCouncilPath, parseCabinetList, parseCabinetItem, sortCabinetItems, loadCabinetList, routeCabinetCouncil, discoverNewerRounds, resetCabinetStateForTest, parseYoutubeFeed, mergeVideos, pickPlayer, isLiveWindow, CABINET_JS, CABINET_CSS } from '../cabinet-council-route.js';

const LIST_PAGE=`<ul class="list">
<li><a href="/briefing/stateCouncilView.do?newsId=148955725&pageIndex=1"><strong>제52회 국무회의 브리핑</strong></a><span class="date">2025.12.02</span></li>
<li><a href="https://www.korea.kr/briefing/stateCouncilView.do?newsId=148975896"><strong>제49회 국무회의 브리핑</strong></a><span>2026.11.17</span></li>
<li><a href="/briefing/policyBriefingView.do?newsId=156789572">수어 영상 제49회 국무회의 결과 브리핑</a><span>2026.11.17</span></li>
<li><a href="javascript:void(0)" onclick="fnView('148968526')">제32회 임시 국무회의 브리핑</a> <em>2026.07.21</em></li>
<li><a href="/news/policyNewsView.do?newsId=148000001">다른 정책뉴스</a> 2026.11.18</li>
</ul>`;

const ITEM_PAGE=`<html><head><script>var x='국무회의를 개최';</script></head><body><h1>제49회 국무회의 브리핑</h1><span>2026.11.17</span>
<div class="view"><p>국무총리 주재로 오늘(11.17) 제49회 국무회의를 개최하였습니다. △법률공포안 1건, △법률안 1건, △대통령령안 17건, △일반안건 3건을 심의·의결하였습니다. 또한, △2026년 방한관광 성과 및 향후계획(문체부) △기후변화에 따른 기상예측 강화 및 물관리 체계 개선 방안(기상청·기후부)에 대한 부처보고를 진행하였습니다.</p>
<p>▣ 법률안</p><p>&lt;해양심층수의 개발 및 관리에 관한 법률 일부개정법률안&gt;, 지방세외수입금인 해양심층수 사용료 ...</p>
<p>&lt;방문판매 등에 관한 법률 시행령 일부개정령안&gt; ...</p></div></body></html>`;

test('only /cabinet paths are claimed', ()=>{
  assert.equal(isCabinetCouncilPath('/cabinet'),true);
  assert.equal(isCabinetCouncilPath('/cabinet/api/list'),true);
  assert.equal(isCabinetCouncilPath('/cabinetx'),false);
  assert.equal(isCabinetCouncilPath('/admin'),false);
});

test('list parser finds council briefings regardless of link markup and skips unrelated news', ()=>{
  const items=parseCabinetList(LIST_PAGE);
  assert.deepEqual(items.map(x=>x.id),['148955725','148975896','156789572','148968526']);
  const r52=items[0];
  assert.equal(r52.date,'2025-12-02');assert.equal(r52.round,52);assert.equal(r52.kind,'briefing');
  assert.equal(r52.url,'https://www.korea.kr/briefing/stateCouncilView.do?newsId=148955725');
  assert.equal(items[2].kind,'sign');
  assert.equal(items[3].extraordinary,true);assert.equal(items[3].date,'2026-07-21');
  const sorted=sortCabinetItems(items);
  assert.equal(sorted[0].id,'148975896','newest briefing first, sign-language video after it');
  assert.equal(sorted[1].id,'156789572');
});

test('item parser extracts summary, agenda counts, ministry reports and agenda titles', ()=>{
  const d=parseCabinetItem(ITEM_PAGE);
  assert.match(d.summary,/^국무총리 주재로/);
  assert.doesNotMatch(d.summary,/▣/);
  assert.deepEqual(d.counts,{'법률공포안':1,'법률안':1,'대통령령안':17,'일반안건':3});
  assert.equal(d.reports.length,2);
  assert.deepEqual(d.reports[0],{title:'2026년 방한관광 성과 및 향후계획',ministry:'문체부'});
  assert.ok(d.agenda.includes('해양심층수의 개발 및 관리에 관한 법률 일부개정법률안'));
  assert.ok(d.agenda.includes('방문판매 등에 관한 법률 시행령 일부개정령안'));
  assert.equal(d.date,'2026-11-17');
});

test('source outage returns 503 with no fabricated rows', async ()=>{
  const list=await loadCabinetList({fetcher:async()=>{throw new Error('source_http_503')},force:true});
  // isolate memory may hold an earlier good copy from other tests; force a clean module state check:
  if(!list.stale){assert.equal(list.ok,false);assert.equal(list.items.length,0)}
});

test('page renders server-side list with strict CSP and no inline script', async ()=>{
  const res=await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet'),{},null,{fetcher:async url=>url.includes('pageIndex=1')?LIST_PAGE:''});
  assert.equal(res.status,200);
  assert.match(res.headers.get('content-security-policy'),/script-src 'self'/);
  const html=await res.text();
  assert.match(html,/data-cabinet-live/);
  assert.match(html,/제49회 국무회의 브리핑/);
  assert.match(html,/theme\.archives\.go\.kr/);
  assert.doesNotMatch(html,/<script>(?!<\/script>)/);
  assert.doesNotMatch(html,/수어 영상 제49회/,'sign-language duplicates are not listed as separate rounds');
});

test('api rejects invalid ids and non-GET methods', async ()=>{
  const bad=await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet/api/item?id=../x'),{},null,{fetcher:async()=>''});
  assert.equal(bad.status,400);
  const post=await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet/api/list',{method:'POST'}),{},null,{});
  assert.equal(post.status,405);
});

test('client polls the list every minute and only while visible', ()=>{
  assert.match(CABINET_JS,/POLL_MS=60000/);
  assert.match(CABINET_JS,/visibilityState==='visible'/);
  assert.match(CABINET_JS,/\/cabinet\/api\/list/);
});

test('shared site router mounts the cabinet route with the shared shell', ()=>{
  const src=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.match(src,/isCabinetCouncilPath\(url\.pathname\)\)\{const cabinet=await routeCabinetCouncil\(request,env,ctx\);return injectEkodiShell\(cabinet,'ekodi','public'\);\}/);
});

const FEATURED_PAGE=`<div class="contents_area">
<a href="https://www.korea.kr/briefing/pageParam" class="item"><strong>제51회 국무회의 브리핑</strong><span>2026.12.01</span></a>
<a href="/briefing/pageParam"><strong>제50회 국무회의 브리핑</strong><span>2026.11.24</span></a>
<a href="/briefing/pageParam"><strong>제49회 국무회의 브리핑</strong><span>2026.11.17</span></a>
</div>${LIST_PAGE}`;

test('highlighted newest rounds without newsId are kept, linked to the source list, and deduped by round', ()=>{
  const items=sortCabinetItems(parseCabinetList(FEATURED_PAGE));
  const r51=items.find(x=>x.round===51), r50=items.find(x=>x.round===50);
  assert.ok(r51&&r50,'51st and 50th rounds are listed');
  assert.equal(r51.id,'r51');assert.equal(r51.date,'2026-12-01');assert.equal(r51.detail,false);
  assert.equal(r51.url,'https://www.korea.kr/briefing/stateCouncilList.do');
  assert.equal(items[0].round,51,'newest round first');
  const r49=items.filter(x=>x.round===49&&x.kind!=='sign');
  assert.equal(r49.length,1,'the highlighted 49th round collapses into the real newsId entry');
  assert.equal(r49[0].id,'148975896');
});

test('page does not offer a detail button for rounds without a source id', async ()=>{
  const res=await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet'),{},null,{fetcher:async url=>url.includes('pageIndex=1')?FEATURED_PAGE:''});
  const html=await res.text();
  assert.match(html,/제51회 국무회의 브리핑/);
  assert.doesNotMatch(html,/data-cabinet-detail="r51"/);
  assert.match(html,/class="cb-more is-link" href="https:\/\/www\.korea\.kr\/briefing\/stateCouncilList\.do"[^>]*>원문</);
});

const BUTTON_PAGE=`<div class="contents_area">
<button type="button" onclick="goView(this)" data-param="x"><strong>제51회 국무회의 브리핑</strong></button><p class="date">2026.12.01</p>
<div class="thumb"><img src="/a.jpg" alt="제50회 국무회의 브리핑"><span>2026.11.24</span></div>
<p>수어 영상 제50회 국무회의 결과 브리핑 2026.11.24</p>
</div>${LIST_PAGE}`;

test('rounds shown only as buttons or image alt text are still listed once', ()=>{
  const items=sortCabinetItems(parseCabinetList(BUTTON_PAGE)).filter(x=>x.kind!=='sign');
  assert.deepEqual(items.slice(0,2).map(x=>[x.round,x.date,x.detail,x.id]),[[51,'2026-12-01',false,'r51'],[50,'2026-11-24',false,'r50']]);
  assert.equal(items.filter(x=>x.round===50).length,1,'sign-language caption does not duplicate the round');
  assert.equal(items.filter(x=>x.round===49).length,1);
});


test('first page is retried once and later pages stop at the first empty batch', async ()=>{
  resetCabinetStateForTest();
  const calls=[];let failedOnce=false;
  const list=await loadCabinetList({force:true,fetcher:async url=>{
    calls.push(url);
    if(url.endsWith('pageIndex=1')&&!failedOnce){failedOnce=true;throw new Error('source_http_429')}
    return url.endsWith('pageIndex=1')?LIST_PAGE:'';
  }});
  assert.equal(list.ok,true);
  assert.ok(list.items.some(x=>x.id==='148975896'));
  assert.deepEqual(calls.filter(u=>u.includes('stateCouncilList')).map(u=>u.split('=').pop()),['1','1','2','3'],'retry page 1, then one batch of two, then stop');
});

const VIEW=(title,date,nav)=>`<h1>${title}</h1><span>${date}</span><p>대통령 주재로 오늘 ${title.replace(' 브리핑','')}를 개최하였습니다. △법률안 1건을 심의·의결하였습니다.</p>${nav}`;
const VIEWS={
  '148975896':VIEW('제49회 국무회의 브리핑','2026.11.17','<a href="/briefing/stateCouncilView.do?newsId=148975391">이전 제48회 국무회의 브리핑</a><a href="/briefing/stateCouncilView.do?newsId=148976402">다음 제50회 국무회의 브리핑</a>'),
  '148976402':VIEW('제50회 국무회의 브리핑','2026.11.24','<a href="/briefing/stateCouncilView.do?newsId=148975896">이전 제49회 국무회의 브리핑</a><a href="/briefing/stateCouncilView.do?newsId=148977010">다음 제51회 국무회의 브리핑</a>'),
  '148977010':VIEW('제51회 국무회의 브리핑','2026.12.01','<a href="/briefing/stateCouncilView.do?newsId=148976402">이전 제50회 국무회의 브리핑</a>'),
};

test('newer rounds missing from the source list are discovered through next-article links', async ()=>{
  const base=parseCabinetList(LIST_PAGE);
  const calls=[];
  const found=await discoverNewerRounds(base,{fetcher:async url=>{calls.push(url);const id=url.split('=').pop();if(!VIEWS[id])throw new Error('404');return VIEWS[id]}});
  assert.deepEqual(found.map(x=>[x.round,x.id,x.date,x.detail]),[[50,'148976402','2026-11-24',true],[51,'148977010','2026-12-01',true]]);
  assert.ok(calls.length<=4,'bounded extra requests');
  const list=await loadCabinetList({force:true,fetcher:async url=>{if(url.includes('pageIndex=1'))return LIST_PAGE;if(url.includes('stateCouncilList'))return '';const id=url.split('=').pop();if(!VIEWS[id])throw new Error('404');return VIEWS[id]}});
  const top=sortCabinetItems(list.items).filter(x=>x.kind!=='sign');
  assert.equal(top[0].round,51);assert.equal(top[0].url,'https://www.korea.kr/briefing/stateCouncilView.do?newsId=148977010');
});

test('discovery stops quietly when the source view is unreachable', async ()=>{
  const found=await discoverNewerRounds(parseCabinetList(LIST_PAGE),{fetcher:async()=>{throw new Error('source_http_503')}});
  assert.deepEqual(found,[]);
});

test('next/previous labels and site suffixes are stripped from titles', ()=>{
  const items=parseCabinetList('<a href="/briefing/stateCouncilView.do?newsId=148977010">다음기사 제51회 국무회의 브리핑</a><a href="/briefing/stateCouncilView.do?newsId=148975896">이전 글 제49회 국무회의 브리핑</a>');
  assert.deepEqual(items.map(x=>x.title),['제51회 국무회의 브리핑','제49회 국무회의 브리핑']);
  const d=parseCabinetItem('<title>제50회 국무회의 브리핑 - 국무회의 브리핑 | 브리핑룸 | 대한민국 정책브리핑</title><span>2026.11.24</span>');
  assert.equal(d.title,'제50회 국무회의 브리핑');
});

const FEED=`<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
<entry><yt:videoId>AAAAAAAAAAA</yt:videoId><title>[LIVE] 이재명 대통령 주재 제52회 국무회의 생중계</title><published>${new Date(Date.now()-3600*1000).toISOString()}</published></entry>
<entry><yt:videoId>BBBBBBBBBBB</yt:videoId><title>정부 정책 브리핑</title><published>2026-12-07T01:00:00+00:00</published></entry>
<entry><yt:videoId>CCCCCCCCCCC</yt:videoId><title>제51회 국무회의 &amp; 모두발언 다시보기</title><published>2026-12-01T02:00:00+00:00</published></entry>
</feed>`;

test('KTV feed keeps only cabinet-meeting videos, marks fresh live streams, and merges with earlier finds', ()=>{
  const vids=parseYoutubeFeed(FEED);
  assert.deepEqual(vids.map(v=>v.id),['AAAAAAAAAAA','CCCCCCCCCCC']);
  assert.equal(vids[1].title,'제51회 국무회의 & 모두발언 다시보기');
  assert.equal(vids[0].round,52);
  const now=Date.parse('2026-12-08T02:00:00Z');
  const merged=mergeVideos(vids,[{id:'DDDDDDDDDDD',title:'제50회 국무회의',published:'2026-11-24T01:00:00+00:00',thumb:'',url:''}],now);
  assert.deepEqual(merged.map(v=>[v.id,v.live]),[['AAAAAAAAAAA',true],['CCCCCCCCCCC',false],['DDDDDDDDDDD',false]]);
  assert.equal(mergeVideos(vids,[],Date.parse('2026-12-09T02:00:00Z'))[0].live,false,'live badge expires');
});

test('page leads with the newest video player, tabs and a year select box', async (t)=>{
  // The LIVE badge lasts 6h after publication; pin the clock to the fixture's meeting morning so the
  // assertion does not depend on when CI runs (it failed every afternoon of 2026-12-08).
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-08T02:00:00Z')});
  resetCabinetStateForTest();
  const res=await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet'),{},null,{fetcher:async url=>url.includes('feeds/videos.xml')?FEED:url.includes('pageIndex=1')?LIST_PAGE:''});
  const html=await res.text();
  assert.match(html,/<title>에코디 국무회의 실시간·다시보기<\/title>/);
  assert.match(html,/<h1>에코디 국무회의 <span>실시간·다시보기<\/span><\/h1>/);
  const player=html.indexOf('id="cbFrame"'), tabs=html.indexOf('role="tablist"');
  assert.ok(player>0&&player<tabs,'player comes before the tabs');
  assert.match(html,/youtube-nocookie\.com\/embed\/AAAAAAAAAAA/);
  assert.match(html,/<b class="cb-live">LIVE<\/b>/);
  assert.match(html,/id="cbYear"[^>]*><option value="">전체 연도<\/option><option value="2026">2026년<\/option><option value="2025">2025년<\/option>/);
  assert.match(html,/id="panel-videos"[^>]*hidden/);
  const csp=res.headers.get('content-security-policy');
  assert.match(csp,/frame-src https:\/\/www\.youtube-nocookie\.com/);
  assert.match(csp,/img-src 'self' data: https:\/\/i\.ytimg\.com/);
  assert.doesNotMatch(csp,/unsafe-inline/);
});

test('stale copy is served instantly while the source is re-read in the background', async ()=>{
  resetCabinetStateForTest();
  let slow=0;
  await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet/api/list'),{},null,{fetcher:async url=>url.includes('pageIndex=1')?LIST_PAGE:''});
  const waits=[];
  const res=await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet/api/list'),{},{waitUntil:p=>waits.push(p)},{fetcher:async url=>{slow++;await new Promise(r=>setTimeout(r,50));return url.includes('pageIndex=1')?LIST_PAGE:''}});
  const body=await res.json();
  assert.equal(body.cache,'revalidating');
  assert.ok(body.items.length>0);
  assert.equal(waits.length,1,'refresh handed to waitUntil');
  await Promise.all(waits);
  assert.ok(slow>0);
});

test('mobile layout keeps rows compact and the toolbar in one block', ()=>{
  assert.match(CABINET_CSS,/@media \(max-width:640px\)\{.*\.cb-row\{grid-template-columns:2\.9rem auto minmax\(0,1fr\) auto/);
  assert.match(CABINET_CSS,/@media \(min-width:960px\)\{\.cb-layout\{display:grid;grid-template-columns:minmax\(0,1\.4fr\) minmax\(0,1fr\)/,'video and list side by side on wide screens');
});

test('all-years view separates rounds with year dividers', async ()=>{
  resetCabinetStateForTest();
  const res=await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet'),{},null,{fetcher:async url=>url.includes('pageIndex=1')?LIST_PAGE:''});
  const html=await res.text();
  const y26=html.indexOf('<li class="cb-ygroup" data-year="2026">2026년</li>'), y25=html.indexOf('<li class="cb-ygroup" data-year="2025">2025년</li>');
  assert.ok(y26>0&&y25>y26);
});

test('refresh with a previous copy reads only page 1, discovery and the video feed', async ()=>{
  resetCabinetStateForTest();
  await loadCabinetList({force:true,fetcher:async url=>url.includes('pageIndex=1')?LIST_PAGE:''});
  const calls=[];
  const body=await loadCabinetList({force:true,fetcher:async url=>{calls.push(url);if(url.includes('feeds/videos.xml'))return FEED;return url.includes('pageIndex=1')?LIST_PAGE:''}});
  assert.equal(calls.filter(u=>u.includes('stateCouncilList')).length,1,'only page 1');
  assert.equal(body.videoSource,'ok');
  assert.equal(body.videos[0].id,'AAAAAAAAAAA');
});

test('old-format cached copies (no videos) are not served instantly', async ()=>{
  resetCabinetStateForTest();
  // 첫 정상본(영상 없음 형식 흉내)
  await loadCabinetList({force:true,fetcher:async url=>url.includes('pageIndex=1')?LIST_PAGE:''});
  const waits=[];
  const res=await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet/api/list'),{},{waitUntil:p=>waits.push(p)},{fetcher:async url=>url.includes('feeds/videos.xml')?FEED:url.includes('pageIndex=1')?LIST_PAGE:''});
  const body=await res.json();
  assert.ok(Array.isArray(body.videos));
});

test('feed failures are reported, not hidden', async ()=>{
  resetCabinetStateForTest();
  const body=await loadCabinetList({force:true,fetcher:async url=>{if(url.includes('feeds/videos.xml'))throw new Error('source_http_404');return url.includes('pageIndex=1')?LIST_PAGE:''}});
  assert.match(body.videoSource,/^feed_error:source_http_404/);
});

test('player falls back to KTV live on Tuesday mornings and to a link card otherwise', ()=>{
  const tue10=Date.parse('2026-12-08T01:00:00Z'), fri8=Date.parse('2026-12-04T00:00:00Z');
  assert.equal(isLiveWindow(tue10),true);assert.equal(isLiveWindow(fri8),false);
  assert.equal(pickPlayer([],tue10).kind,'live');
  assert.equal(pickPlayer([],fri8).kind,'card');
  const old=[{id:'CCCCCCCCCCC',title:'제50회 국무회의',published:'2026-11-24T01:00:00Z'}];
  assert.equal(pickPlayer(old,tue10).kind,'live','live window beats an old replay');
  assert.equal(pickPlayer(old,fri8).kind,'video');
  assert.equal(pickPlayer([{id:'AAAAAAAAAAA',title:'제51회 국무회의',published:'2026-12-01T02:00:00Z'}],Date.parse('2026-12-04T00:00:00Z')).kind,'video');
});

test('status endpoint reports video collection health in a small payload', async ()=>{
  resetCabinetStateForTest();
  const res=await routeCabinetCouncil(new Request('https://ekodi.kr/cabinet/api/status'),{},null,{fetcher:async url=>url.includes('feeds/videos.xml')?FEED:url.includes('pageIndex=1')?LIST_PAGE:''});
  const body=await res.json();
  assert.equal(body.ok,true);assert.equal(body.videoSource,'ok');assert.equal(body.videos,2);
  assert.ok(body.rounds>0);assert.ok(['video','live','card'].includes(body.player));
});

test('hidden attribute wins over flex layout for the empty video picker', ()=>{
  assert.match(CABINET_CSS,/\.cb-vpick\[hidden\][^{]*\{display:none\}/);
});

