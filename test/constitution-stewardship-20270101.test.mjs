import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ARTICLES } from '../constitution-ai-catalog.js';
import { buildConsentPayload } from '../auth-site/member-consent.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const text=read('CONSTITUTION.md');const c=JSON.parse(read('governance/constitution/constitution.json'));
const section=id=>text.split(`\n## ${id}. `)[1].split('\n## ')[0];

test('승계는 세 사람 중 두 사람의 확인이 필요하고, 권한과 이름을 주지 않는다',()=>{
  const p=c.stewardshipSuccessionPolicy,s=section('14');
  assert.equal(p.confirmationsRequired,2);assert.equal(p.deputy.maxDays,90);assert.match(s,/at most 90 days/);
  assert.equal(p.grantsSystemPermission,false);assert.match(s,/grants no permission by itself/);
  assert.match(s,/AI is never a steward, deputy or successor/);assert.match(s,/never in this repository/);
});
test('유출 통지는 72시간이고 사람이 판단한다',()=>{
  assert.equal(c.personalDataBreachPolicy.noticeDeadlineHours,72);assert.match(section('15'),/within 72 hours/);
  assert.match(section('15'),/AI may not decide that no notice is needed/);assert.equal(c.personalDataBreachPolicy.status,'procedure_pending');
});
test('만 14세 미만 가입은 실제 가입 처리에서도 막힌다',()=>{
  assert.equal(c.childYouthProtectionPolicy.guardianConsentUnderAge,14);
  const form=birth=>({required:{terms:true,privacy:true,age14:true},profile:{birth}});const now=new Date('2027-01-01T00:00:00Z');
  assert.equal(buildConsentPayload(form('2014-01-01'),now).error,'age_under_14');assert.equal(buildConsentPayload(form('2013-01-01'),now).ok,true);
});
test('이의 제기는 로그인 없이 받고 사람이 30일 안에 답한다',()=>{
  const p=c.appealHumanReviewPolicy;assert.equal(p.loginRequired,false);assert.equal(p.answerWithinDays,30);
  assert.match(section('17'),/A person reviews every appeal/);assert.match(read(p.fallbackContact),/개인정보 보호책임자/);
});
test('새 조항마다 쉬운 풀이가 있다',()=>{for(const s of ['14','15','16','17'])assert.ok(ARTICLES.some(a=>a.source===s),s)});
