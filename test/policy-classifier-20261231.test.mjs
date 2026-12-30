import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyTopic,projectContents} from '../ekodi-policy-route.js';

test('정책 분야 분류: 2026-12 국무회의 안건이 기타로 빠지지 않는다',()=>{
 const cases=[
  ['G20 정상회의 참석 및 페루·미국 방문 주요 성과와 후속 조치 계획','foreign'],
  ['아세안·APEC 정상회의 참석 성과 및 후속조치 계획','foreign'],
  ['2027년 경제정책방향','economy'],
  ['3대 민생 프로젝트 추진방안','economy'],
  ['경제자유구역의 지정 및 운영에 관한 특별법 시행령 일부개정령안','economy'],
  ['산업용 지역요금제 추진계획(안)','energy'],
  ['영농형 태양광 발전사업의 활성화 및 지원에 관한 법률 시행령안','energy'],
  ['국가자원안보 특별법 일부개정법률 공포안','energy'],
  ['실내공기질 관리법 시행령 일부개정령안','energy'],
  ['국민 혜택 전달체계 현황 및 개선방안','welfare'],
  ['어린이 식생활안전관리 특별법 시행령 일부개정령안','welfare'],
  ['영예수여안','justice'],
  ['각종 기념일 등에 관한 규정 일부개정령안','justice'],
  ['주요 민생범죄 대응성과','justice'],
 ];
 for(const [t,id] of cases)assert.equal(classifyTopic(t),id,t);
 assert.equal(classifyTopic('알 수 없는 제목'),'etc');
});

test('부처보고 요약의 "(안)"을 부처로 오인하지 않는다',()=>{
 const items=projectContents([{ok:true,url:'https://www.korea.kr/briefing/stateCouncilView.do?newsId=1',date:'2026-12-22',title:'제54회 국무회의 브리핑',
  summary:'또한, △산업용 지역요금제 추진계획(안)(기후부), △2027년 경제정책방향(재경부)에 대한 부처보고가 있었다.',
  reports:[{title:'산업용 지역요금제 추진계획(안)',ministry:'기후부'}],agenda:[]}]);
 const reports=items.filter(i=>i.kind==='부처보고');
 assert.deepEqual(reports.map(r=>[r.title,r.ministry]),[['산업용 지역요금제 추진계획(안)','기후부'],['2027년 경제정책방향','재경부']]);
 assert.ok(!items.some(i=>i.ministry==='안'));
});

test('이전 규칙으로 저장된 스냅샷도 읽을 때 재분류·부처 오류를 바로잡는다',async()=>{
 const {loadContentsCached,CONTENTS_SNAPSHOT_SCHEMA}=await import('../ekodi-policy-route.js');
 const base={round:'제54회 국무회의',sourceUrl:'https://www.korea.kr/briefing/stateCouncilView.do?newsId=1',kind:'부처보고'};
 const snapshot={schema:CONTENTS_SNAPSHOT_SCHEMA,status:'source_loaded',ids:[],rounds:1,generatedAt:new Date().toISOString(),items:[
  {...base,title:'산업용 지역요금제 추진계획',ministry:'안',topic:'agri'},
  {...base,title:'산업용 지역요금제 추진계획(안)',ministry:'기후부',topic:'agri'},
  {...base,title:'2027년 경제정책방향 주요골자',ministry:'안',topic:'etc'}]};
 const r=await loadContentsCached({items:[]},{snapshot,cache:null});
 assert.deepEqual(r.items.map(i=>[i.title,i.ministry,i.topic]),[
  ['산업용 지역요금제 추진계획(안)','기후부','energy'],
  ['2027년 경제정책방향 주요골자(안)',null,'economy']]);
});
