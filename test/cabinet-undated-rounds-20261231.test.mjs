import test from 'node:test';
import assert from 'node:assert/strict';
import {sortCabinetItems,fillUndatedRounds,roundKey} from '../cabinet-council-route.js';

const B=(id,round,date,extra={})=>({id,title:`제${round}회 국무회의 브리핑`,date,year:date?Number(date.slice(0,4)):null,round,extraordinary:false,kind:'briefing',detail:true,...extra});

test('날짜를 못 읽은 최신 원문(제56회)이 목록 맨 뒤로 밀리지 않는다',()=>{
 const items=[B('148978505',54,'2026-12-22'),B('148978020',53,'2026-12-15'),B('148957333',56,'2025-12-30'),B('148978933',56,''),B('148978708',55,'',{extraordinary:true})];
 assert.deepEqual(sortCabinetItems(items).slice(0,3).map(x=>x.id),['148978933','148978708','148978505']);
});

test('상단 영역의 날짜로 같은 회차 원문의 날짜를 채우되, 지난해 같은 번호와 섞지 않는다',()=>{
 const items=[B('148978505',54,'2026-12-22'),B('148957333',56,'2025-12-30'),B('148978933',56,''),
  {id:'r56',title:'제56회 국무회의 브리핑',date:'2026-12-29',year:2026,round:56,extraordinary:false,kind:'briefing',detail:false}];
 fillUndatedRounds(items);
 assert.equal(items[2].date,'2026-12-29');
 assert.equal(items[1].date,'2025-12-30');
 assert.notEqual(roundKey(items[1]),roundKey(items[3]));
 assert.equal(roundKey(items[2]),roundKey(items[3]));
});

test('이미 더 새 원문이 날짜와 함께 있으면 오래된 무날짜 원문에 최신 날짜를 붙이지 않는다',()=>{
 const items=[B('148957333',56,''),B('148978505',54,'2026-12-22'),
  {id:'r56',title:'제56회 국무회의 브리핑',date:'2026-12-29',year:2026,round:56,extraordinary:false,kind:'briefing',detail:false}];
 fillUndatedRounds(items);
 assert.equal(items[0].date,'');
});

test('원문 날짜 재확인이 실패해도 가장 최근 원문(제56회)이 12.24 회차보다 위에 온다',async()=>{
 const items=[B('148978505',54,'2026-12-22'),{id:'r55t',title:'제55회 임시국무회의 결과 브리핑',date:'2026-12-24',year:2026,round:55,extraordinary:true,kind:'briefing',detail:false},
  {id:'156795300',title:'영상 제55회 임시국무회의 결과 브리핑',date:'2026-12-24',year:2026,round:55,extraordinary:true,kind:'sign',detail:true},B('148978933',56,'')];
 assert.equal(sortCabinetItems(items)[0].id,'148978933');
});

test('「영상 제N회 … 결과 브리핑」 문구는 별도 회차로 만들지 않는다',async()=>{
 const {parseCabinetList}=await import('../cabinet-council-route.js');
 const html='<div><a href="/briefing/policyBriefingView.do?newsId=156795300">영상 제55회 임시국무회의 결과 브리핑</a><span>2026.12.24</span></div><p>영상 제55회 임시국무회의 결과 브리핑 2026.12.24</p>';
 assert.ok(!parseCabinetList(html).some(x=>x.kind==='briefing'));
});

test('이전 정상본의 상단 영역 항목(newsId 없음)은 다음 갱신으로 이어지지 않는다',async()=>{
 const {loadCabinetList}=await import('../cabinet-council-route.js');
 const row='<a href="/briefing/stateCouncilView.do?newsId=148978505">제54회 국무회의 브리핑</a> 2026.12.22';
 let page=row+'<a href="https://www.korea.kr/briefing/pageParam">제55회 임시국무회의 결과 브리핑</a> 2026.12.24';
 const fetcher=async url=>/stateCouncilList/.test(url)?'<html>'+page+'</html>':/youtube/.test(url)?'<feed></feed>':'<html></html>';
 const a=await loadCabinetList({fetcher,force:true});
 assert.ok(a.items.some(x=>x.detail===false&&x.round===55));
 page=row;
 const b=await loadCabinetList({fetcher,force:true});
 assert.ok(!b.items.some(x=>x.detail===false&&x.round===55),JSON.stringify(b.items));
});

test('상단 영역의 긴 요약 끝에 붙은 날짜도 읽되, 다음 회차의 날짜를 가져오지 않는다',async()=>{
 const {parseCabinetList}=await import('../cabinet-council-route.js');
 const long='대통령 주재로 국무회의를 개최하였습니다. '.repeat(20);
 // 실제 정책브리핑 상단처럼 링크 하나가 제목·긴 요약·날짜를 모두 감싸 링크 단계에서는 걸러지는 경우
 const html='<div class="featured"><a href="https://www.korea.kr/briefing/pageParam"><strong>제56회 국무회의 브리핑</strong><p>'+long+'</p><span>2026.12.29</span></a>'
  +'<a href="https://www.korea.kr/briefing/pageParam"><strong>제57회 국무회의 브리핑</strong><p>'+long+'</p></a></div>';
 const items=parseCabinetList(html);
 const r56=items.find(x=>x.round===56);
 assert.equal(r56?.date,'2026-12-29');
 assert.ok(!items.some(x=>x.round===57&&x.date==='2026-12-29'));
});
