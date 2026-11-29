import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cleanAnonymousSalesGoal,EKODIBIZ_GOAL_PRIVACY_CONTRACT,validateSalesLeadOrderBinding}
  from '../ekodibiz-sales-goal-privacy.js';

test('ordinary Korean goals and punctuation remain supported',()=>{
  const cases=[
    '  지역 상권 문의를 예약으로 연결하고 싶어요. ',
    'AI 교육 신청자를 늘리고 싶습니다',
    '2026년 12월 행사 기획 및 홍보를 돕고 싶어요',
    '온라인 개업팩을 만들고 싶어요',
    'QR 기반 고객 전환율 분석'
  ];
  for(const goal of cases){
    assert.equal(cleanAnonymousSalesGoal(goal),goal.trim());
  }
  assert.equal(cleanAnonymousSalesGoal('상담  \n  예약'), '상담 예약');
  assert.equal(EKODIBIZ_GOAL_PRIVACY_CONTRACT.mode,'free-text-contact-screened');
  assert.equal(EKODIBIZ_GOAL_PRIVACY_CONTRACT.anonymizationGuaranteed,false);
});

test('email and Korean mobile or landline numbers are rejected before persistence',()=>{
  for(const s of [
    '문의처 kim@example.com 고객 찾기',
    '010-3501-8542로 전화 주세요',
    '01035018542 연락 주세요',
    '+82 10 1234 5678 연락 주세요',
    '061-453-8295로 예약',
    '02-1234-5678 번호를 홍보'
  ])assert.throws(()=>cleanAnonymousSalesGoal(s),/goal_contains_contact_data/,s);
});

test('high-confidence identifiers and pasted secrets are rejected',()=>{
  for(const s of [
    '내 계좌 12345678901234 로 입금',
    '고객 카드번호 1111111111111111',
    '고객 주민번호 900101-1234567',
    '카드 1234-5678-9999-0000',
    'Bearer abcd.efgh.ijklmnopqrstuvwxyz1234',
    'sk-proj-abcd1234567890 secret',
    'ghp_AAAAAAAAAAAAAAAAAAAA',
    'password: ABCD1234',
    'API_KEY=SHARED',
    'https://example.org/?token=myprivatekey',
    'refresh_token:1234',
  ])assert.throws(()=>cleanAnonymousSalesGoal(s),/goal_contains_contact_data/,s);
});

test('strict field sizes and empty/non-text input fail safely',()=>{
  for(const s of ['', '  ', undefined, null, 100])assert.throws(()=>cleanAnonymousSalesGoal(s),/goal_required/);
  assert.equal(cleanAnonymousSalesGoal('A'.repeat(4000)).length,4000);
  assert.throws(()=>cleanAnonymousSalesGoal('A'.repeat(4001)),/goal_too_long/);
});

test('original Durable Object lead must match order claim before storage',()=>{
  const lead={leadId:'LEAD-EXAMPLE123',goal:'지역 상인 대상 교육',recommendedOfferId:'launch-online'};
  const order={orderId:'EB-ABC1234-123456',leadId:lead.leadId,goal:lead.goal,
    offer:{id:'growth-30'}};
  const result=validateSalesLeadOrderBinding(order,lead);
  assert.equal(result.linked,true);
  assert.equal(result.fromOriginalRecord,true);
  assert.equal(result.customerDataReturned,false);
  assert.equal('goal' in result,false);
  assert.equal(validateSalesLeadOrderBinding({...order,leadId:null},null).linked,false);
  for(const broken of [
    {...order,leadId:'LEAD-OTHER123'},
    {...order,leadId:'../another-workspace'},
    {...order,goal:'다른 상담 요청'}
  ])assert.throws(()=>validateSalesLeadOrderBinding(broken,lead),/lead_order_mismatch/);
  assert.throws(()=>validateSalesLeadOrderBinding(order,null),/lead_order_mismatch/);
});

test('public Worker uses the validator and does not falsely guarantee anonymity',()=>{
  const worker=readFileSync(new URL('../ekodibiz-worker.js',import.meta.url),'utf8');
  const app=readFileSync(new URL('../ekodibiz/app.js',import.meta.url),'utf8');
  assert.match(worker,/from '\.\/ekodibiz-sales-goal-privacy\.js'/);
  assert.match(worker,/return cleanAnonymousSalesGoal\(value\);/);
  assert.match(worker,/containsContactData: null/);
  assert.match(worker,/privacyScreening: 'basic-patterns-passed'/);
  assert.match(worker,/personalDataStored: null/);
  assert.match(worker,/fullAnonymizationGuaranteed: false/);
  assert.match(worker,/source: 'ekodi\.kr\/ekodibiz'/);
  assert.match(worker,/validateSalesLeadOrderBinding\(order, originalLead\)/);
  assert.match(worker,/lead_id_conflict/);
  assert.match(worker,/order_id_conflict/);
  assert.match(worker,/financeApprovalRequestedAt\) return json/);
  assert.match(app,/goal_contains_contact_data/);
  assert.doesNotMatch(worker,/personalDataMode: 'anonymous-goal-only'/);
});
