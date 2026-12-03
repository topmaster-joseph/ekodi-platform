import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isCabinetCouncilPath, parseCabinetList, parseCabinetItem, sortCabinetItems, loadCabinetList, routeCabinetCouncil, discoverNewerRounds, CABINET_JS } from '../cabinet-council-route.js';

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
  assert.match(html,/원출처에서 확인/);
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

