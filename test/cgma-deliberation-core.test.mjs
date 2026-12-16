import test from 'node:test';
import assert from 'node:assert/strict';
import {deliberationPermissions,calculateDeliberationBudget,normalizeDeliberationFeedback,summarizeDeliberation} from '../cgma-deliberation-core.js';
const member={tenant:'cgma',verified:true,active:true,personId:'fixture-a',accountAllowed:true,fullMember:true};
test('strict member / officer / chair permissions without platform-admin bypass',()=>{
  assert.deepEqual(deliberationPermissions(member),{feedback:true,budget:false,plan:false});
  assert.deepEqual(deliberationPermissions({...member,office:'treasurer',officeVerified:true}),{feedback:true,budget:true,plan:false});
  assert.equal(deliberationPermissions({...member,office:'chair',officeVerified:true}).plan,false);
  assert.equal(deliberationPermissions({...member,office:'chair',officeVerified:true,chairAccountVerified:true}).plan,true);
  for(const c of [{platformAdmin:true},{...member,tenant:'other'},{...member,active:false},{...member,accountAllowed:false},{...member,verified:false}]) assert.deepEqual(deliberationPermissions(c),{feedback:false,budget:false,plan:false});
  assert.equal(deliberationPermissions({...member,fullMember:false}).feedback,false);
});
const input={existingMembers:50,newMembers:20,annualFee:60000,joiningFee:50000,paymentRate:10000,carry:1000000,confirmedSponsorship:0,otherConfirmed:0,restrictedGrant:300000,expenses:[{id:'a',fund:'own',category:'activation',amount:2500000},{id:'b',fund:'restricted',category:'activation',amount:400000}]};
test('dues and admission separate, restricted funding cannot cover own budget',()=>{
  const x=calculateDeliberationBudget(input);assert.equal(x.dues,4200000);assert.equal(x.admission,1000000);assert.equal(x.own,6200000);assert.equal(x.restrictedBalance,-100000);assert.ok(x.warnings.includes('RESTRICTED_SHORTFALL'));
});
test('invalid amounts and duplicate expense rows rejected',()=>{
  assert.throws(()=>calculateDeliberationBudget({...input,paymentRate:10001}));
  assert.throws(()=>calculateDeliberationBudget({...input,annualFee:-1}));
  assert.throws(()=>calculateDeliberationBudget({...input,expenses:[input.expenses[0],input.expenses[0]]}));
  assert.throws(()=>calculateDeliberationBudget({...input,annualFee:'60000'}));
});
const feedback=(choice='approve')=>({projects:[{project:'marketing',choice,priority:5}],comment:''});
test('feedback validates choices and unique projects',()=>{
  assert.throws(()=>normalizeDeliberationFeedback(feedback('yes')));
  assert.throws(()=>normalizeDeliberationFeedback({projects:[...feedback().projects,...feedback().projects]}));
});
test('one canonical member latest response, non-response distinct, no fabricated consensus',()=>{
  const x=summarizeDeliberation(['a','a','b','c'],[{personId:'a',revision:1,feedback:feedback()},{personId:'a',revision:2,feedback:feedback('oppose')},{personId:'outsider',revision:1,feedback:feedback()}]);
  assert.equal(x.eligible,3);assert.equal(x.responded,1);assert.equal(x.unanswered,2);
  assert.equal(x.projects.marketing.approve,0);assert.equal(x.projects.marketing.oppose,1);
  assert.equal(summarizeDeliberation(['a'],[]).status,'no-responses');
  assert.equal(summarizeDeliberation([],[]).responseRate,null);
});
