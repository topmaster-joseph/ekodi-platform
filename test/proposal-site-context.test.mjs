import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  PROPOSAL_SITE_PROFILES,PROPOSAL_DOMAINS,PROPOSAL_GOALS,
  proposalSiteProfile,proposalSiteLaunchPath,createSiteProposalDraft,
  buildSiteProposalAiGuide,reviewProposalDraft,restoreImportedProposalDraft
} from '../proposal/core.js';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('public site profile registry shares one Proposal Studio with bounded, unique keys',()=>{
  assert.ok(PROPOSAL_SITE_PROFILES.length>=8);
  const ids=new Set();
  for(const profile of PROPOSAL_SITE_PROFILES){
    assert.match(profile.id,/^[a-z][a-z0-9_-]{0,32}$/);
    assert.equal(ids.has(profile.id),false);
    ids.add(profile.id);
    assert.ok(PROPOSAL_DOMAINS.some(x=>x.id===profile.domain));
    assert.ok(PROPOSAL_GOALS.some(x=>x.id===profile.goal));
    assert.ok(profile.name&&profile.help);
    assert.equal(Object.isFrozen(profile),true);
    assert.equal(proposalSiteProfile(profile.id),profile);
    assert.equal(proposalSiteLaunchPath(profile.id),
      profile.id==='general'?'/proposal/':'/proposal/?site='+profile.id);
  }
});

test('unknown or hostile query values are display-only general preset',()=>{
  for(const raw of ['evil','../admin','https://example.org','?site=church&admin=1','x'.repeat(500),'__proto__',null,'']){
    assert.equal(proposalSiteProfile(raw).id,'general');
    assert.equal(proposalSiteLaunchPath(raw),'/proposal/');
  }
  assert.equal(proposalSiteProfile('EKODIBIZ').id,'ekodibiz');
  assert.equal(proposalSiteProfile(' church ').id,'church');
});

test('site drafts reuse original reviewed model and remain unverified',()=>{
  for(const profile of PROPOSAL_SITE_PROFILES){
    const draft=createSiteProposalDraft({
      siteId:profile.id,title:'공통 테스트 문서',idea:'미확인 자료를 정리',
      sourceNames:['비공개 자료.txt']
    });
    assert.equal(draft.schema,'ekodi.proposal.draft.v1');
    assert.equal(draft.siteProfileHint,profile.id);
    assert.equal(draft.goal,profile.goal);
    assert.ok(draft.sections.every(x=>x.body===''));
    assert.equal(draft.sources[0].verification,'not_verified');
    assert.equal(reviewProposalDraft(draft).submissionReady,false);
    if(profile.domain!=='auto')assert.equal(draft.domain,profile.domain);
  }
});

test('explicit user domain and goal overrides never imply verified facts',()=>{
  const draft=createSiteProposalDraft({
    siteId:'church',title:'공동체 사역',domain:'nonprofit',goal:'funding'
  });
  assert.equal(draft.siteProfileHint,'church');
  assert.equal(draft.domain,'nonprofit');
  assert.equal(draft.goal,'funding');
  assert.equal(reviewProposalDraft(draft).submissionReady,false);
});

test('AI writing brief does not copy any authored body, contact details, sources or secrets',()=>{
  const draft=createSiteProposalDraft({
    siteId:'ekodibiz',title:'CONFIDENTIAL_TITLE_Z987',
    idea:'SENSITIVE_PERSON_J987 secret contact 010-0000-0000',
    sourceNames:['sensitive-private-contract.pdf','https://private.example/abc']
  });
  draft.sections[0].body='PRIVATE_CLIENT_DATA_K987';
  draft.decisions.totalBudget='WON_987654';
  const guide=buildSiteProposalAiGuide({siteId:'ekodibiz',draft});
  assert.match(guide,/AI 작성 지침/);
  assert.match(guide,/고객정보/);
  assert.match(guide,/자동/);
  for(const secret of ['CONFIDENTIAL_TITLE_Z987','SENSITIVE_PERSON_J987','010-0000-0000',
    'sensitive-private-contract.pdf','https://private.example/abc','PRIVATE_CLIENT_DATA_K987','WON_987654']){
    assert.equal(guide.includes(secret),false,secret);
  }
  assert.equal(guide.includes(draft.sections[0].name),true);
  const forged=buildSiteProposalAiGuide({siteId:'unknown',
    draft:{domain:'<script>alert(1)</script>',goal:'evil',title:'private_secret'}});
  assert.equal(forged.includes('<script>'),false);
  assert.equal(forged.includes('private_secret'),false);
});

test('imported JSON can only select a presentation preset and is never an attestation',()=>{
  const draft=createSiteProposalDraft({siteId:'mission',title:'선교 프로젝트',sourceNames:['자료.txt']});
  draft.sources[0].verification='verified';
  draft.siteProfileHint='../../admin';
  const imported=restoreImportedProposalDraft(JSON.parse(JSON.stringify(draft)));
  assert.equal(imported.sources[0].verification,'not_verified');
  assert.equal(proposalSiteProfile(imported.siteProfileHint).id,'general');
  assert.equal(imported.phase,'working_draft');
});

test('existing static UI and no-network security remain intact',()=>{
  const html=read('proposal/index.html'),client=read('proposal/client.js'),worker=read('site-worker.js');
  assert.match(html,/id="siteProfileInput"/);
  assert.match(html,/id="siteProfileNote"/);
  assert.match(html,/id="exportAiBrief"/);
  assert.match(client,/URLSearchParams\(location\.search\)\.get\('site'\)/);
  assert.match(client,/createSiteProposalDraft\(/);
  assert.match(client,/buildSiteProposalAiGuide\(/);
  assert.match(client,/syncSiteProfile\(\{updateFields:false\}\)/);
  assert.doesNotMatch(html,/<script(?![^>]*src=)/i);
  assert.doesNotMatch(client,/\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b|\binnerHTML\s*=/);
  assert.match(worker,/proposal-browser-draft/);
  assert.match(worker,/allow:'GET, HEAD'/);
});
