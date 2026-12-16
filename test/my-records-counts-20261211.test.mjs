// MY-RECORDS-002 (2026-12-11): 「내 기록 한눈에」 실제 숫자 — 본인 행만, 실패 시 숫자만 생략.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../my/records-counts.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../my/index.html', import.meta.url), 'utf8');
const { countFromContentRange, recordsLabel } = await import('../my/records-counts.js');

test('content-range parsing and Korean labels', () => {
  assert.equal(countFromContentRange('0-0/17'), 17);
  assert.equal(countFromContentRange('*/0'), 0);
  assert.equal(countFromContentRange(''), null);
  assert.equal(recordsLabel('points', 1500), '1,500점');
  assert.equal(recordsLabel('approvals', 0), '대기 없음');
  assert.equal(recordsLabel('approvals', 2), '2건 대기');
  assert.equal(recordsLabel('designs', 3), '3건');
  assert.equal(recordsLabel('prints', null), '');
});

test('every count is scoped to the signed-in member, never the operator-wide view', () => {
  assert.match(source, /print_design_library\?select=id&owner_id=eq\.\$\{a\.userId\}/);
  assert.match(source, /print_requests\?select=id&owner_id=eq\.\$\{a\.userId\}/);
  assert.match(source, /status=eq\.pending&assignee_person_id=eq\.\$\{personId\}/);
  assert.match(source, /window\.EKODI_MY_AUTH/);
  assert.doesNotMatch(source, /createClient|innerHTML|service_role/);
});

test('/my wires the four counted cards and loads the module before secondary features', () => {
  for (const k of ['points', 'designs', 'prints', 'approvals']) assert.match(html, new RegExp(`data-records-key="${k}"`));
  assert.match(html, /<script type="module" src="\/my\/records-counts\.js\?v=20261211-v1"><\/script>/);
});

test('browser run: paints counts for a signed-in member and stays silent on failures', async () => {
  const calls = [];
  const nodes = new Map();
  const mkLink = kind => { const kids = []; const strong = { after:node => kids.push(node) };
    return { kids, querySelector:sel => sel === 'strong' ? strong : sel === '.member-records-count' ? (kids[0] ? { remove:() => kids.shift() } : null) : null }; };
  for (const k of ['points', 'designs', 'prints', 'approvals']) nodes.set(k, mkLink(k));
  const listeners = {};
  globalThis.window = { EKODI_MY_CONFIG:{ dataEnabled:true, pointsEnabled:true, supabaseUrl:'https://x.supabase.co', supabasePublishableKey:'pk' },
    EKODI_MY_AUTH:{ isSignedIn:() => true, getAccessToken:() => 'tok', getUserId:() => '11111111-1111-1111-1111-111111111111' },
    addEventListener:(name, fn) => { listeners[name] = fn; } };
  globalThis.document = { readyState:'complete', addEventListener() {},
    querySelector:sel => { if (sel === '[data-ekodi-my-records]') return {}; const m = /data-records-key="(\w+)"/.exec(sel); return m ? nodes.get(m[1]) : null; },
    createElement:() => ({ dataset:{}, className:'', textContent:'' }) };
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url:String(url), auth:init.headers?.authorization });
    const u = String(url);
    const ok = (body, h = {}) => ({ ok:true, status:200, headers:{ get:n => h[n] ?? null }, json:async () => body });
    if (u.endsWith('/points-api/sites')) return ok({ sites:[{ id:'ekodi-church' }, { id:'mnubiz' }] });
    if (u.includes('/points-api/me?site=ekodi-church')) return ok({ balance:1200 });
    if (u.includes('/points-api/me?site=mnubiz')) return ok({ balance:300 });
    if (u.includes('print_design_library')) return ok([], { 'content-range':'0-0/4' });
    if (u.includes('print_requests')) return { ok:false, status:500, headers:{ get:() => null }, json:async () => ({}) };
    if (u.includes('rpc/my_approval_person_id')) return ok('22222222-2222-2222-2222-222222222222');
    if (u.includes('approval_requests')) return ok([], { 'content-range':'*/2' });
    throw new Error('unexpected ' + u);
  };
  await import(`../my/records-counts.js?run=${Date.now()}`);
  await listeners['ekodi:my-session']();
  await new Promise(r => setTimeout(r, 10));
  const text = k => nodes.get(k).kids.map(n => n.textContent).join('');
  assert.equal(text('points'), '1,500점');
  assert.equal(text('designs'), '4건');
  assert.equal(text('prints'), '', 'a failed count is omitted, card stays');
  assert.equal(text('approvals'), '2건 대기');
  assert.ok(calls.every(c => c.auth === 'Bearer tok'));
  delete globalThis.window; delete globalThis.document; delete globalThis.fetch;
});
