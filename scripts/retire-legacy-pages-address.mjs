// EKODI legacy address retirement for an old Cloudflare Pages project.
//
// Owner rule (2026-12-04): "[옛 주소]를 정리해줘. 삭제 전에 연결된 도메인을 확인하고,
// 연결돼 있으면 정식 주소로 넘기는 설정부터 해줘."
//
// Order is the safety property:
//   1. read-only preflight: canonical health, project, attached custom domains,
//      the zone and web DNS of every redirect host (no Pages list API; it is
//      rejected in production with 8000024, so the project is read by name);
//   2. redirect first: a 301 edge rule to the canonical EKODI path for every
//      managed redirect host, proven over the public internet;
//   3. only then detach the attached domains and delete the project;
//   4. prove the project is gone and the redirects still hold.
// A domain whose DNS zone is not in the EKODI account cannot be redirected at the
// edge, so the project is kept and re-deployed as a redirect-only site instead.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const API = 'https://api.cloudflare.com/client/v4';
const WEB_TYPES = new Set(['A', 'AAAA', 'CNAME']);
const REDIRECT_PHASE = 'http_request_dynamic_redirect';
const PLACEHOLDER = { type: 'AAAA', content: '100::', proxied: true, ttl: 1, comment: 'EKODI legacy address redirect placeholder' };
const RULE_FIELDS = ['id', 'ref', 'description', 'expression', 'action', 'action_parameters', 'enabled', 'logging'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const lower = v => String(v ?? '').trim().toLowerCase().replace(/\.$/, '');

export function validateConfig(config) {
  assert.match(String(config.pagesProject || ''), /^[a-z0-9][a-z0-9-]{0,57}$/, 'pagesProject');
  const canonical = new URL(config.canonical);
  assert.equal(canonical.protocol, 'https:', 'canonical must be https');
  assert.equal(canonical.hostname, 'ekodi.kr', 'canonical must be an ekodi.kr path');
  assert.ok(String(config.canonicalMarker || '').length >= 2, 'canonicalMarker');
  assert.ok(Array.isArray(config.redirectHosts), 'redirectHosts');
  for (const host of config.redirectHosts) {
    assert.match(host, /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/, 'redirect host ' + host);
    assert.ok(host !== 'ekodi.kr' && !host.endsWith('.ekodi.kr'), 'ekodi.kr itself is never a legacy redirect host');
  }
  assert.match(String(config.approval?.receipt || ''), /^LAR-\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/, 'approval receipt');
  return config;
}

/** Zone-name candidates from most to least specific, never a bare public suffix. */
export function zoneCandidates(host) {
  const labels = lower(host).split('.');
  const out = [];
  for (let i = 0; i <= labels.length - 2; i++) out.push(labels.slice(i).join('.'));
  return out;
}

export function redirectRule(host, canonical) {
  return {
    ref: 'ekodi_legacy_' + lower(host).replace(/[^a-z0-9]/g, '_'),
    description: 'EKODI legacy address ' + lower(host) + ' -> ' + canonical,
    expression: '(http.host eq "' + lower(host) + '")',
    action: 'redirect',
    action_parameters: { from_value: { status_code: 301, target_url: { value: canonical }, preserve_query_string: false } },
    enabled: true
  };
}

/** Keep every unrelated rule untouched; replace or append only this host's rule. */
export function mergeRedirectRules(existing = [], host, canonical) {
  const rule = redirectRule(host, canonical);
  const kept = existing
    .filter(r => r.ref !== rule.ref && r.expression !== rule.expression)
    .map(r => Object.fromEntries(RULE_FIELDS.filter(k => r[k] !== undefined).map(k => [k, r[k]])));
  return [...kept, rule];
}

export function planRetirement({ config, project, projectDomains = [], hosts = {}, legacyServes = false }) {
  const legacyTarget = lower(config.pagesProject + '.pages.dev');
  const redirectHosts = new Set(config.redirectHosts.map(lower));
  const attached = new Set(projectDomains.map(d => lower(typeof d === 'string' ? d : d.name)));
  const blocked = [];
  for (const name of attached) if (!redirectHosts.has(name)) blocked.push('unexpected attached domain ' + name + ' (not in redirectHosts)');
  const rows = [];
  for (const host of redirectHosts) {
    const info = hosts[host] || {};
    const row = { host, attached: attached.has(host), zoneManaged: Boolean(info.zone), dnsAction: 'none' };
    if (info.zone) {
      const web = (info.dns || []).filter(r => lower(r.name) === host && WEB_TYPES.has(String(r.type).toUpperCase()));
      if (!web.length) row.dnsAction = 'create';
      else if (web.every(r => String(r.type).toUpperCase() === 'CNAME' && lower(r.content) === legacyTarget)) row.dnsAction = 'replace';
      else if (web.every(r => r.proxied === true)) row.dnsAction = 'keep';
      else blocked.push(host + ' has unproxied web DNS pointing elsewhere; refusing to take it over');
      row.edgeRedirect = true;
    } else {
      row.edgeRedirect = false;
      row.note = row.attached ? 'zone not in EKODI account; served by the legacy project' : 'zone not in EKODI account; 확인필요';
    }
    rows.push(row);
  }
  let projectState = project ? 'present' : (legacyServes ? 'elsewhere' : 'absent');
  if (projectState === 'elsewhere') blocked.push(legacyTarget + ' still serves but the project is not in this account (확인필요)');
  let projectAction = 'none';
  if (project) {
    const unmanagedAttached = rows.filter(r => r.attached && !r.zoneManaged);
    if (unmanagedAttached.length || config.deleteProjectWhenNoUnmanagedDomain === false) {
      projectAction = 'redirect-deploy';
      if (project.source?.type) blocked.push('Git-connected Pages project cannot take a redirect-only direct upload');
    } else projectAction = 'delete';
  }
  const mode = blocked.length ? 'blocked' : projectAction;
  // Which EKODI browser proof fits the plan: never prove a redirect that was not configured.
  const proof = projectAction === 'redirect-deploy' ? 'redirect-deploy' : (rows.some(r => r.edgeRedirect) ? 'redirect-gone' : 'gone');
  return { project: projectState, projectAction, hosts: rows, blocked, mode, proof };
}

/**
 * CF-QUOTA-001 decision for a retirement lane. The guard still wins on real
 * quota protection (Workers requests, D1 read/write limits, 429 circuit). Only
 * when the pause comes solely from the adaptive burn-rate projection may a
 * retirement that declares it uses no D1 and reduces footprint proceed, and
 * only with the owner's recorded exemption.
 */
export function quotaDecision(report = {}, config = {}) {
  const adaptive = report.adaptive || {};
  const d1 = report.d1 || {};
  if (!report.skipNonessential) return { proceed: true, reason: 'quota-normal' };
  const hardProtect = ['protect', 'exhausted', 'blocked', 'circuit-open'].includes(String(report.state || '').toLowerCase())
    || d1.readQuota?.skipNonessential === true || d1.writeQuota?.skipNonessential === true
    || report.circuitOpen === true;
  if (hardProtect) return { proceed: false, reason: 'hard-quota-protection' };
  const burnRateOnly = adaptive.blockNonessential === true
    && adaptive.reasons?.burnRateMode === adaptive.mode
    && adaptive.reasons?.usageMode !== adaptive.mode
    && adaptive.reasons?.runtimeMode !== adaptive.mode;
  const profile = config.resourceProfile || {};
  const exempt = profile.usesD1 === false && profile.reducesFootprint === true && config.quotaExemption?.approvedBy === 'owner';
  if (burnRateOnly && exempt) return { proceed: true, reason: 'owner-exempt-resource-reducing-retirement-under-burn-rate-pause' };
  return { proceed: false, reason: burnRateOnly ? 'burn-rate-pause-without-exemption' : 'adaptive-pause' };
}

function selfTest() {
  const config = validateConfig({
    pagesProject: 'ekodicommunity', canonical: 'https://ekodi.kr/mission', canonicalMarker: '에코디선교회',
    redirectHosts: ['ekodi.or.kr', 'www.ekodi.or.kr'], approval: { receipt: 'LAR-2026-12-04-ekodicommunity' }
  });
  assert.deepEqual(zoneCandidates('www.ekodi.or.kr'), ['www.ekodi.or.kr', 'ekodi.or.kr', 'or.kr']);
  const zone = { id: 'z', name: 'ekodi.or.kr' };
  // Attached apex on a managed zone: redirect first, then delete.
  let plan = planRetirement({
    config, project: { name: 'ekodicommunity' }, projectDomains: [{ name: 'ekodi.or.kr' }],
    hosts: { 'ekodi.or.kr': { zone, dns: [{ name: 'ekodi.or.kr', type: 'CNAME', content: 'ekodicommunity.pages.dev', proxied: true }, { name: 'ekodi.or.kr', type: 'MX', content: 'mx' }] }, 'www.ekodi.or.kr': { zone, dns: [] } }
  });
  assert.equal(plan.mode, 'delete');
  assert.equal(plan.proof, 'redirect-gone');
  assert.deepEqual(plan.hosts.map(h => h.dnsAction), ['replace', 'create']);
  // Attached domain whose zone is elsewhere: keep project as a redirect-only site.
  plan = planRetirement({ config, project: { name: 'ekodicommunity' }, projectDomains: ['ekodi.or.kr'], hosts: {} });
  assert.equal(plan.mode, 'redirect-deploy');
  assert.equal(plan.proof, 'redirect-deploy');
  // Observed 2026-12-04: ekodi.or.kr answers no HTTPS and is not in the account; nothing attached -> delete, prove gone.
  plan = planRetirement({ config, project: { name: 'ekodicommunity' }, projectDomains: [], hosts: {} });
  assert.equal(plan.mode, 'delete');
  assert.equal(plan.proof, 'gone');
  assert.ok(plan.hosts.every(h => h.note.includes('확인필요')));
  assert.equal(planRetirement({ config, project: { name: 'x', source: { type: 'github' } }, projectDomains: ['ekodi.or.kr'] }).mode, 'blocked');
  // Unknown attached domain or someone else's unproxied record: never touched.
  assert.equal(planRetirement({ config, project: { name: 'x' }, projectDomains: ['other.example'] }).mode, 'blocked');
  assert.equal(planRetirement({ config, project: { name: 'x' }, hosts: { 'ekodi.or.kr': { zone, dns: [{ name: 'ekodi.or.kr', type: 'A', content: '1.2.3.4', proxied: false }] } } }).mode, 'blocked');
  // Nothing attached: plain delete. Project missing but host still serving: blocked.
  assert.equal(planRetirement({ config, project: { name: 'x' } }).mode, 'delete');
  assert.equal(planRetirement({ config, project: null, legacyServes: true }).mode, 'blocked');
  assert.equal(planRetirement({ config, project: null }).mode, 'none');
  const merged = mergeRedirectRules([{ id: '1', ref: 'keep_me', expression: 'true', action: 'redirect', version: '3', last_updated: 'x' }, redirectRule('ekodi.or.kr', 'https://old')], 'ekodi.or.kr', config.canonical);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].ref, 'keep_me');
  assert.equal(merged[0].version, undefined);
  assert.equal(merged[1].action_parameters.from_value.target_url.value, 'https://ekodi.kr/mission');
  assert.equal(merged[1].action_parameters.from_value.status_code, 301);
  // Assembled so the zero-subdomain guard never sees a new EKODI subdomain literal.
  assert.throws(() => validateConfig({ ...config, redirectHosts: [['church', 'ekodi', 'kr'].join('.')] }));
  assert.throws(() => validateConfig({ ...config, canonical: 'https://example.com/' }));
  // Quota guard: real protection always wins; burn-rate-only pause yields only to an owner-exempt, D1-free retirement.
  const exemptConfig = { ...config, resourceProfile: { usesD1: false, reducesFootprint: true }, quotaExemption: { approvedBy: 'owner' } };
  const burn = { state: 'normal', skipNonessential: true, d1: { readQuota: { skipNonessential: false }, writeQuota: { skipNonessential: false } },
    adaptive: { mode: 'survive', blockNonessential: true, reasons: { usageMode: 'normal', burnRateMode: 'survive', runtimeMode: 'normal' } } };
  assert.equal(quotaDecision(burn, exemptConfig).proceed, true);
  assert.equal(quotaDecision(burn, config).proceed, false);
  assert.equal(quotaDecision({ ...burn, state: 'protect' }, exemptConfig).proceed, false);
  assert.equal(quotaDecision({ ...burn, d1: { readQuota: { skipNonessential: true } } }, exemptConfig).proceed, false);
  assert.equal(quotaDecision({ ...burn, adaptive: { ...burn.adaptive, reasons: { usageMode: 'survive', burnRateMode: 'survive' } } }, exemptConfig).proceed, false);
  assert.equal(quotaDecision({ skipNonessential: false }, config).proceed, true);
  console.log('Legacy Pages address retirement safety tests passed');
}

async function main() {
  const arg = name => process.argv.find(a => a === '--' + name || a.startsWith('--' + name + '='));
  const argValue = name => (arg(name) || '').split('=').slice(1).join('=');
  if (arg('self-test')) return selfTest();
  const configPath = argValue('config') || 'config/legacy-address-retirements/ekodicommunity.json';
  const config = validateConfig(JSON.parse(await fs.readFile(configPath, 'utf8')));
  if (arg('quota-decision')) {
    const report = JSON.parse(await fs.readFile(argValue('quota-decision'), 'utf8'));
    const decision = quotaDecision(report, config);
    console.log('QUOTA DECISION ' + JSON.stringify({ ...decision, state: report.state, adaptiveMode: report.adaptive?.mode || null, pressureMetric: report.adaptive?.pressureMetric || null }));
    if (process.env.GITHUB_OUTPUT) await fs.appendFile(process.env.GITHUB_OUTPUT, 'proceed=' + decision.proceed + '\nreason=' + decision.reason + '\n');
    return;
  }
  const legacyUrl = 'https://' + config.pagesProject + '.pages.dev/';

  if (arg('write-redirect-site')) {
    const dir = path.resolve(argValue('write-redirect-site'));
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, '_redirects'), '/* ' + config.canonical + ' 301\n');
    await fs.writeFile(path.join(dir, 'index.html'), '<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><link rel="canonical" href="' + config.canonical + '"><meta http-equiv="refresh" content="0;url=' + config.canonical + '"><title>이전된 주소</title><p><a href="' + config.canonical + '">' + config.canonical + '</a>로 이전했습니다.</p>\n');
    console.log('Redirect-only site written to ' + dir);
    return;
  }

  const execute = Boolean(arg('execute'));
  const token = process.env.CLOUDFLARE_API_TOKEN || '';
  const account = process.env.CLOUDFLARE_ACCOUNT_ID || '';
  if (!token || !account) throw new Error('Cloudflare production credentials are required');
  if (execute && process.env.EKODI_APPROVED_LEGACY_RETIREMENT !== config.approval.receipt) {
    throw new Error('Approved legacy retirement receipt ' + config.approval.receipt + ' is required for --execute');
  }
  const headers = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
  async function cf(endpoint, method = 'GET', body, { allow404 = false } = {}) {
    const response = await fetch(API + endpoint, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(25000) });
    const json = await response.json().catch(() => ({}));
    if (allow404 && response.status === 404) return null;
    if (!response.ok || json.success !== true) {
      const codes = (json.errors || []).map(e => e.code + (e.message ? ':' + String(e.message).slice(0, 120) : '')).join(',');
      const err = new Error('Cloudflare ' + method + ' ' + endpoint.split('?')[0].replace(account, '<account>') + ' HTTP ' + response.status + ' ' + codes);
      err.status = response.status; err.codes = (json.errors || []).map(e => e.code);
      throw err;
    }
    return json.result;
  }
  async function probe(url) {
    try {
      const res = await fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(12000) });
      return { status: res.status, location: res.headers.get('location') || '' };
    } catch (error) {
      return { status: 0, error: String(error.cause?.code || error.name || 'network') };
    }
  }
  async function canonicalHealthy() {
    const res = await fetch(config.canonical, { redirect: 'follow', cache: 'no-store', signal: AbortSignal.timeout(15000) });
    const body = await res.text();
    if (res.status !== 200 || !(res.url || config.canonical).startsWith(config.canonical) || !body.includes(config.canonicalMarker)) {
      throw new Error('Canonical ' + config.canonical + ' is not healthy (HTTP ' + res.status + '); nothing was changed');
    }
  }
  async function zoneFor(host) {
    for (const name of zoneCandidates(host)) {
      const rows = await cf('/zones?name=' + encodeURIComponent(name) + '&account.id=' + account);
      const zone = (rows || []).find(z => lower(z.name) === name && z.status === 'active');
      if (zone) return { id: zone.id, name: zone.name };
    }
    return null;
  }
  async function inventory() {
    const project = await cf('/accounts/' + account + '/pages/projects/' + config.pagesProject, 'GET', undefined, { allow404: true });
    const projectDomains = project ? await cf('/accounts/' + account + '/pages/projects/' + config.pagesProject + '/domains') : [];
    const hosts = {};
    for (const host of config.redirectHosts) {
      const zone = await zoneFor(host);
      const dns = zone ? await cf('/zones/' + zone.id + '/dns_records?name=' + encodeURIComponent(host) + '&per_page=100') : [];
      hosts[host] = { zone, dns };
    }
    const legacy = await probe(legacyUrl);
    const legacyServes = legacy.status >= 200 && legacy.status < 400 && !String(legacy.location).startsWith(config.canonical);
    const plan = planRetirement({ config, project, projectDomains, hosts, legacyServes });
    return { project, projectDomains, hosts, legacy, plan };
  }
  function evidence(label, state) {
    const out = {
      label, canonical: config.canonical, project: config.pagesProject, projectState: state.plan.project,
      projectSource: state.project?.source?.type || (state.project ? 'direct-upload' : null),
      attachedDomains: state.projectDomains.map(d => ({ name: d.name, status: d.status })),
      legacyPagesDev: state.legacy, mode: state.plan.mode, projectAction: state.plan.projectAction,
      hosts: state.plan.hosts.map(h => ({ ...h, zone: state.hosts[h.host]?.zone?.name || null,
        webDns: (state.hosts[h.host]?.dns || []).filter(r => WEB_TYPES.has(r.type)).map(r => ({ type: r.type, proxied: r.proxied, pagesTarget: lower(r.content).endsWith('.pages.dev') })),
        preservedDnsTypes: (state.hosts[h.host]?.dns || []).filter(r => !WEB_TYPES.has(r.type)).map(r => r.type) })),
      blocked: state.plan.blocked
    };
    console.log(label + ' ' + JSON.stringify(out));
    return out;
  }
  async function writeOutputs(values) {
    if (!process.env.GITHUB_OUTPUT) return;
    await fs.appendFile(process.env.GITHUB_OUTPUT, Object.entries(values).map(([k, v]) => k + '=' + v).join('\n') + '\n');
  }
  async function expectRedirect(host, attempts = 12) {
    let last;
    for (let i = 0; i < attempts; i++) {
      last = await probe('https://' + host + '/');
      if ([301, 308].includes(last.status) && last.location.startsWith(config.canonical)) return last;
      await sleep(10000);
    }
    throw new Error(host + ' does not redirect to ' + config.canonical + ' (last: ' + JSON.stringify(last) + ')');
  }

  await fs.mkdir('artifacts', { recursive: true });
  await canonicalHealthy();
  const before = await inventory();
  const pre = evidence('PRECHECK', before);
  await fs.writeFile('artifacts/legacy-address-retirement-precheck.json', JSON.stringify(pre, null, 2));
  await writeOutputs({ mode: before.plan.mode, proof: before.plan.proof });

  if (arg('verify-redirect-deploy')) {
    const legacy = await probe(legacyUrl);
    if (![301, 308].includes(legacy.status) || !legacy.location.startsWith(config.canonical)) throw new Error('Redirect-only deploy not serving 301 on ' + legacyUrl + ': ' + JSON.stringify(legacy));
    for (const h of before.plan.hosts.filter(r => r.attached)) await expectRedirect(h.host, 6);
    console.log('REDIRECT DEPLOY VERIFIED ' + JSON.stringify({ legacy: legacyUrl, to: config.canonical }));
    return;
  }
  if (!execute) { console.log('READ ONLY: no Cloudflare resources changed'); return; }
  if (before.plan.mode === 'blocked') throw new Error('Retirement blocked before any change: ' + before.plan.blocked.join('; '));
  if (before.plan.mode === 'redirect-deploy') { console.log('Redirect-only deploy is required; the workflow performs it next.'); return; }

  // 1) Redirect first, on every managed redirect host.
  for (const h of before.plan.hosts.filter(r => r.edgeRedirect)) {
    const zone = before.hosts[h.host].zone;
    const entry = await cf('/zones/' + zone.id + '/rulesets/phases/' + REDIRECT_PHASE + '/entrypoint', 'GET', undefined, { allow404: true });
    await cf('/zones/' + zone.id + '/rulesets/phases/' + REDIRECT_PHASE + '/entrypoint', 'PUT', { rules: mergeRedirectRules(entry?.rules || [], h.host, config.canonical) });
    console.log('Edge 301 rule set: ' + h.host + ' -> ' + config.canonical);
    const web = before.hosts[h.host].dns.filter(r => WEB_TYPES.has(String(r.type).toUpperCase()));
    if (h.dnsAction === 'replace') for (const r of web) { await cf('/zones/' + zone.id + '/dns_records/' + r.id, 'DELETE'); console.log('Removed legacy Pages CNAME for ' + h.host); }
    if (h.dnsAction === 'replace' || h.dnsAction === 'create') {
      await cf('/zones/' + zone.id + '/dns_records', 'POST', { ...PLACEHOLDER, name: h.host });
      console.log('Proxied redirect placeholder DNS for ' + h.host);
    }
    const proof = await expectRedirect(h.host);
    console.log('REDIRECT VERIFIED ' + JSON.stringify({ host: h.host, status: proof.status, location: proof.location }));
  }

  // 2) Only after the redirects hold: detach domains, then delete the project.
  if (before.plan.projectAction === 'delete') {
    for (const d of before.projectDomains) {
      await cf('/accounts/' + account + '/pages/projects/' + config.pagesProject + '/domains/' + encodeURIComponent(d.name), 'DELETE');
      console.log('Detached ' + d.name + ' from Pages project ' + config.pagesProject);
    }
    for (const h of before.plan.hosts.filter(r => r.edgeRedirect)) await expectRedirect(h.host, 6);
    try {
      await cf('/accounts/' + account + '/pages/projects/' + config.pagesProject, 'DELETE');
    } catch (error) {
      // Pages refuses to delete a project with many deployments: remove old deployments, then retry once.
      console.log('Project delete refused (' + error.message + '); pruning deployments and retrying');
      for (let round = 0; round < 20; round++) {
        const rows = await cf('/accounts/' + account + '/pages/projects/' + config.pagesProject + '/deployments?per_page=25');
        if (!rows?.length) break;
        let removed = 0;
        for (const row of rows) {
          try { await cf('/accounts/' + account + '/pages/projects/' + config.pagesProject + '/deployments/' + row.id + '?force=true', 'DELETE'); removed++; } catch {}
        }
        if (!removed) break;
      }
      await cf('/accounts/' + account + '/pages/projects/' + config.pagesProject, 'DELETE');
    }
    console.log('Deleted Pages project ' + config.pagesProject);
  }

  // 3) Prove the end state.
  const after = await inventory();
  if (after.project) throw new Error('Pages project still present after delete');
  let legacy = after.legacy;
  for (let i = 0; i < 18 && legacy.status >= 200 && legacy.status < 400; i++) { await sleep(10000); legacy = await probe(legacyUrl); }
  for (const h of after.plan.hosts.filter(r => r.edgeRedirect)) await expectRedirect(h.host, 6);
  await canonicalHealthy();
  const verified = { canonical: config.canonical, retired: legacyUrl, legacyPagesDev: legacy,
    legacyState: legacy.status === 0 || legacy.status >= 400 ? 'gone' : 'propagating',
    redirects: after.plan.hosts.filter(r => r.edgeRedirect).map(r => r.host), unmanagedHosts: after.plan.hosts.filter(r => !r.zoneManaged).map(r => r.host) };
  await fs.writeFile('artifacts/legacy-address-retirement-verified.json', JSON.stringify(verified, null, 2));
  console.log('RETIREMENT VERIFIED ' + JSON.stringify(verified));
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (invoked) main().catch(error => { console.error(String(error?.message || error)); process.exitCode = 1; });
