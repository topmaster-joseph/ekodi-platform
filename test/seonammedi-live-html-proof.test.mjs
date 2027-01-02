import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {expectedSeonamMediHtmlAtOrigin,normalizeSeonamMediLiveHtml,projectedSeonamMediPublishedHtmlForProof} from '../scripts/seonammedi-live-html-proof.mjs';
import {compareSeonamMediPublishedHtml} from '../scripts/seonammedi-release-html-alias.mjs';

const canonical='https://ekodi.kr/seonammedi';
const customer='https://seonammedi.kr';
const source='<!doctype html><html><head><meta name="twitter:card" content="summary_large_image">\n  <meta property="og:image" content="https://seonammedi.kr/seonammedi/assets/hero.png"></head><body><a href="/seonammedi/hero.png"><img src="/seonammedi/img.png"></a>\n</body></html>';
const adminExtension='<link rel="stylesheet" href="/site-publication-admin.css" data-ekodi-site-publication-admin-style><script src="/site-publication-admin.js" defer data-ekodi-site-publication-admin data-site-id="seonammedi"></script>';
const beacon='<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/v4bc70e2c01a94c73b74392e4234840661791215815920" integrity="sha512-L0ha0OXavK/8okipN9F8BtP84dg9DUhPERbBXzwI6dgTA55d2+yweo3pn5CSFYs45/r8md2+xvUPtTdvTNRfjA==" data-cf-beacon=\'{"version":"2024.11.0","token":"3a717d2e21e7479bac38f567ef8831ad","r":1,"spa":2}\' crossorigin="anonymous"></script>';

test('custom-domain projection rewrites only HTML asset src/href, never social metadata',()=>{
  const local=expectedSeonamMediHtmlAtOrigin(source,customer);
  assert.match(local,/href="\/hero.png"/);
  assert.match(local,/src="\/img.png"/);
  assert.match(local,/content="https:\/\/seonammedi.kr\/seonammedi\/assets\/hero.png"/);
  assert.equal(expectedSeonamMediHtmlAtOrigin(source,canonical),source);
  assert.throws(()=>expectedSeonamMediHtmlAtOrigin(source,'https://unknown.example'),/unexpected_seonammedi_html_verification_origin/);
});

test('canonical and customer homepage HTML are byte identical after allowlisted projections',()=>{
  for(const origin of [canonical,customer]){
    const expected=expectedSeonamMediHtmlAtOrigin(source,origin);
    const normal=normalizeSeonamMediLiveHtml(expected,{origin,page:'index.html'});
    assert.equal(normal.html,expected);
    const withBeacon=expected.replace('\n</body>', '\n'+beacon+'\n</body>');
    const normalized=normalizeSeonamMediLiveHtml(withBeacon,{origin,page:'index.html'});
    assert.equal(normalized.beacons,1);
    assert.equal(normalized.html,expected);
    // The repair must not disguise a regression of a literal backslash-n in head.
    assert.notEqual(normalizeSeonamMediLiveHtml(expected.replace('summary_large_image">\n','summary_large_image">\\n'),{origin,page:'index.html'}).html,expected);
  }
});

test('finance admin links stay byte-identical and tenant-local on both public mounts',async()=>{
  const finance=await readFile(new URL('../sites/seonammedi/public/finance/index.html',import.meta.url),'utf8');
  assert.equal((finance.match(/href="\.\.\/admin\/\?panel=finance"/g)||[]).length,2);
  assert.doesNotMatch(finance,/href="https:\/\/ekodi\.kr\/seonammedi\/admin\/\?panel=finance"/);
  for(const origin of [canonical,customer]){
    const projected=expectedSeonamMediHtmlAtOrigin(finance,origin);
    assert.equal((projected.match(/href="\.\.\/admin\/\?panel=finance"/g)||[]).length,2,'gateway must preserve both tenant-local finance links');
    assert.equal(normalizeSeonamMediLiveHtml(projected,{origin,page:'finance/index.html'}).html,projected,'normalizer must not hide HTML changes');
    const exact=compareSeonamMediPublishedHtml(finance,projected,['shared-site-header.css']);
    assert.equal(exact.matched,true,'finance must differ solely by the audited shared header mount alias: '+exact.reason);
    const url=new URL('../admin/?panel=finance',origin+'/finance/');
    assert.equal(url.href,origin+'/admin/?panel=finance');
  }
});

test('admin HTML normalizer accepts only the EKODI-owned publication module injector',()=>{
  const original='<html><head><title>Admin</title></head><body>Admin</body></html>';
  const injected=original.replace('</head>',adminExtension+'</head>');
  assert.equal(normalizeSeonamMediLiveHtml(injected,{origin:canonical,page:'admin/index.html'}).html,original);
  assert.throws(()=>normalizeSeonamMediLiveHtml(original,{origin:canonical,page:'admin/index.html'}),/publication_extension_contract_mismatch/);
  assert.throws(()=>normalizeSeonamMediLiveHtml(injected+adminExtension,{origin:canonical,page:'admin/index.html'}),/publication_extension_contract_mismatch/);
  assert.throws(()=>normalizeSeonamMediLiveHtml(injected,{origin:canonical,page:'index.html'}),/unexpected_site_publication_injection/);
});

test('unrecognized beacons and malformed trusted metadata are not silently stripped',()=>{
  const malicious=source.replace('\n</body>','\n'+beacon.replace('static.cloudflareinsights.com','evil.example')+'\n</body>');
  assert.notEqual(normalizeSeonamMediLiveHtml(malicious,{origin:canonical,page:'index.html'}).html,source);
  const malformed=source.replace('\n</body>','\n'+beacon.replace('"token":"3a717d2e21e7479bac38f567ef8831ad"','"token":"oops"')+'\n</body>');
  assert.throws(()=>normalizeSeonamMediLiveHtml(malformed,{origin:canonical,page:'index.html'}),/untrusted_cloudflare_beacon_metadata/);
  assert.throws(()=>normalizeSeonamMediLiveHtml(source,{origin:canonical,page:'other.html'}),/unexpected_seonammedi_html_verification_page/);
});

test('production release convergence requires private finance, not the retired public ledger API',async()=>{
  const verifier=await readFile(new URL('../scripts/verify-seonammedi-release-live.mjs',import.meta.url),'utf8');
  const finance=await readFile(new URL('../sites/seonammedi/public/finance/index.html',import.meta.url),'utf8');
  assert.ok(verifier.includes('finance_private_surface_notice_missing'));
  assert.ok(verifier.includes('finance_private_admin_handoff_missing'));
  assert.ok(verifier.includes('finance_private_ledger_exposure_detected'));
  assert.ok(!verifier.includes('finance_surface_contract_missing'),'retired public API must not block release');
  assert.ok(finance.includes('공개 회계 조회는 제공하지 않습니다.'));
  assert.equal(finance.split('href="../admin/?panel=finance"').length-1,2);
  assert.ok(finance.includes('href="../board/notices">공지</a>'),'Notice must still open the public board directly from finance fallback');
  for(const secret of ['/api/seonammedi/admin/finance','id="ledger"','id="raised"','id="spent"'])assert.ok(!finance.includes(secret),'no finance payload in public HTML: '+secret);
  assert.ok(verifier.includes('notices_surface_contract_missing'),'notice contract must remain enforced');
});

test('production release verifier retains exact generated HTML byte provenance checks',async()=>{
  const script=await readFile(new URL('../scripts/verify-seonammedi-release-live.mjs',import.meta.url),'utf8');
  assert.match(script,/publishedHtmlHashes/);
  assert.match(script,/published_artifact_digest_mismatch/);
  assert.match(script,/compareSeonamMediPublishedHtml/);
  assert.match(script,/normalizeSeonamMediLiveHtml/);
  assert.match(script,/html_digest_mismatch/);
  assert.match(script,/live_homepage_head_literal_escaped_whitespace/);
  assert.match(script,/name==='root'\?around\(published,match\.expectedOffset\):'\[redacted\]'/);
  assert.match(script,/name==='root'\?around\(normalized\.html,match\.actualOffset\):'\[redacted\]'/);
});

test('customer-domain search verification tags are the only extra head bytes tolerated',async()=>{
  const { verificationMetaTags } = await import('../search-engine-verification.js');
  const tags=verificationMetaTags('seonammedi.kr');
  assert.ok(tags.includes('naver-site-verification'));
  const expected=expectedSeonamMediHtmlAtOrigin(source,customer);
  const live=expected.replace(/<head\b[^>]*>/i,m=>m+tags);
  assert.equal(normalizeSeonamMediLiveHtml(live,{origin:customer,page:'index.html'}).html,expected);
  const tampered=expected.replace(/<head\b[^>]*>/i,m=>m+'<meta name="naver-site-verification" content="attacker0000">');
  assert.throws(()=>normalizeSeonamMediLiveHtml(tampered,{origin:customer,page:'index.html'}),/unexpected_search_verification_injection/);
  const moved=expected.replace('</head>',tags+'</head>');
  assert.throws(()=>normalizeSeonamMediLiveHtml(moved,{origin:customer,page:'index.html'}),/unexpected_search_verification_injection/);
  assert.notEqual(normalizeSeonamMediLiveHtml(live,{origin:canonical,page:'index.html'}).html,expected,'canonical mount never receives verification tags');
});

test('owner-approved English host projection is exact, origin-scoped and rejects unapproved mutations',()=>{
  const original='<head><link rel="canonical" href="https://xn--3e0b8b58jw4co4mnpll3k.kr/"><meta property="og:url" content="https://xn--3e0b8b58jw4co4mnpll3k.kr/"><script type="application/ld+json">{"url":"https://xn--3e0b8b58jw4co4mnpll3k.kr/notices/3"}</script><a href="/seonammedi/shared-site-header.css">Link</a><a href="https://outside.example/x">Other</a></head>';
  const converted=projectedSeonamMediPublishedHtmlForProof(original,customer);
  assert.ok(converted.includes('href="https://seonammedi.kr/"'));
  assert.ok(converted.includes('content="https://seonammedi.kr/"'));
  assert.ok(converted.includes('https://seonammedi.kr/notices/3'));
  assert.ok(converted.includes('href="https://outside.example/x"'));
  const lookalike=original.replace('https://outside.example/x','https://xn--3e0b8b58jw4co4mnpll3k.kr.evil.example/x');
  const projection=projectedSeonamMediPublishedHtmlForProof(lookalike,customer);
  assert.ok(projection.includes('https://xn--3e0b8b58jw4co4mnpll3k.kr.evil.example/x'),'unregistered lookalike must never be projected');
  assert.equal(projectedSeonamMediPublishedHtmlForProof(original,canonical),original);
  assert.throws(()=>projectedSeonamMediPublishedHtmlForProof(original,'https://untrusted.example'),/unexpected_seonammedi_html_verification_origin/);
  const live=converted.replace('href="/seonammedi/shared-site-header.css"','href="/shared-site-header.css"');
  assert.equal(compareSeonamMediPublishedHtml(converted,live,['shared-site-header.css']).matched,true);
  for(const tampered of [
    live.replace('https://outside.example/x','https://evil.example/x'),
    live.replace('notices/3','notices/4'),
    live.replace('Link','Replaced'),
    live.replace('</head>','<script>alert(1)</script></head>')
  ])assert.equal(compareSeonamMediPublishedHtml(converted,tampered,['shared-site-header.css']).matched,false);
});
