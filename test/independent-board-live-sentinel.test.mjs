import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyIndependentBoardLive, LIVE_BOARDS} from '../scripts/verify-independent-board-live.mjs';
import {readFile} from 'node:fs/promises';

function fixture({mismatch = false, subscription = true, leak = false, social = false, singlesLeak = false, privateLeak = false, privateHeaderLeak = false, privateHeaderValue = null, held = false, missionLeak = false} = {}) {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({path: url.pathname, method: options.method, authorization: options.headers.authorization});
    const path = url.pathname;
    const site = LIVE_BOARDS.find(x => path.startsWith(x.prefix))?.site;
    const id = 'site:' + site + ':main';
    const headers = {'content-type': 'application/json'};
    if(site==='cheonggye'&&held){
      const protectedHeaders={
        'content-type':'text/html; charset=utf-8',
        'x-ekodi-route':'regional-private-hold',
        'x-ekodi-region-publication':'private-owner-release-required',
        'cache-control':privateHeaderValue??(privateHeaderLeak?'public, max-age=3600':'private, no-store, max-age=0'),
        'x-robots-tag':'noindex, nofollow, noarchive, nosnippet',
      };
      return new Response('서비스 비공개',{status:privateLeak?200:404,headers:protectedHeaders});
    }
    if (site) {
      headers['x-ekodi-board-id'] = mismatch && site === 'cgma' ? 'site:cheonggye:main' : id;
      headers['x-ekodi-board-independent'] = 'true';
      if (path.endsWith('/api/health')) return new Response(JSON.stringify({
        ok: true, boardId: id, siteId: site, independent: true, aiIndependent: true,
      }), {status: 200, headers});
      if (site === 'ekodimission') {
        if (path.endsWith('/api/me')) return new Response(JSON.stringify({authenticated: false, tier: 'guest'}), {status: 200, headers});
        if (path.endsWith('/api/posts') || path.endsWith('/api/shared-schedules'))
          return new Response(JSON.stringify({error: 'authentication_required', tier: 'guest'}), {status: missionLeak ? 200 : 401, headers});
        if (path === '/ekodimission/board') return new Response('<h1>로그인이 필요합니다</h1>', {status: 401, headers: {...headers, 'content-type': 'text/html; charset=utf-8'}});
      }
      if (path.endsWith('/api/posts')) return new Response(JSON.stringify({boardId: id, items: []}), {status: 200, headers});
      if (path.endsWith('/api/config')) return new Response(JSON.stringify({siteId: 'cgma', allowAnonymousWrite: false}), {status: 200, headers});
      if (path.endsWith('/api/categories') || path.endsWith('/api/search')) return new Response(JSON.stringify({items: []}), {status: 200, headers});
      if (/\/api\/(memberships|snapshots|export)$/.test(path)) return new Response('', {status: leak ? 200 : 403, headers});
      return new Response('<!doctype html><title>Board</title>', {status: 200, headers: {'content-type': 'text/html'}});
    }
    if (path === '/singles/api/status') return new Response(JSON.stringify({
      service: 'ekodi-singles', messages_require_subscription: subscription,
      paid_brokerage_enabled: false, social_enabled: social, bank_transfer_enabled: false,
    }), {status: 200, headers});
    if (path === '/singles/api/public') return new Response(JSON.stringify({description_only: true}), {status: 200, headers});
    if (path.startsWith('/singles/api/')) return new Response('', {status: social ? (singlesLeak ? 200 : 401) : 503, headers});
    if (path.startsWith('/singles')) return new Response('<!doctype html><title>EKODI Singles</title>', {status: 200, headers: {'content-type': 'text/html'}});
    throw new Error('Unexpected URL ' + path);
  };
  return {calls, fetcher};
}

test('production sentinel validates every subpage with GET only and never sends authentication data', async () => {
  const {calls, fetcher} = fixture();
  const result = await verifyIndependentBoardLive({fetcher, sleep: async () => {}});
  assert.equal(result.ok, true);
  assert.equal(result.pathsChecked, 32);
  assert.deepEqual(result.boards, ['cgma', 'cheonggye', 'ekodimission', 'ekodichurch']);
  assert.deepEqual(result.privateBoards,[]); // 2026-12-29 owner decision: Cheonggye is public
  assert.ok(calls.every(c => c.method === 'GET' && c.authorization === undefined));
});

test('anonymous read of the login-only Mission board fails the production gate', async () => {
  const {fetcher} = fixture({missionLeak: true});
  await assert.rejects(() => verifyIndependentBoardLive({fetcher, sleep: async () => {}}), /ekodimission\/board\/api\/posts: expected 401, got HTTP 200/);
});

test('a 200 response from the wrong CGMA board instance is never accepted', async () => {
  const {fetcher} = fixture({mismatch: true});
  await assert.rejects(() => verifyIndependentBoardLive({fetcher, sleep: async () => {}}), /board ID/);
});

test('messages require a verified community subscription even while social features are disabled', async () => {
  const {fetcher} = fixture({subscription: false});
  await assert.rejects(() => verifyIndependentBoardLive({fetcher, sleep: async () => {}}), /subscription-gated/);
});

test('anonymous membership, snapshot or export data access fails the production gate', async () => {
  const {fetcher} = fixture({leak: true});
  await assert.rejects(() => verifyIndependentBoardLive({fetcher, sleep: async () => {}}), /expected 401\/403, got HTTP 200/);
});

test('Shared Site Core production deploy executes the read-only subpage sentinel after promotion', async () => {
  const workflow = await readFile(new URL('../.github/workflows/deploy-site-core.yml', import.meta.url), 'utf8');
  assert.match(workflow, /run: node scripts\/verify-independent-board-live\.mjs/);
  assert.ok(workflow.indexOf('Verify independent board subpages') > workflow.indexOf('\n  deploy:'));
});

test('Cloudflare HTTP 429 immediately stops the live sentinel without retries', async () => {
  let attempts = 0;
  const fetcher = async () => { attempts++; return new Response('', {status: 429}); };
  await assert.rejects(
    () => verifyIndependentBoardLive({fetcher, sleep: async () => {}}),
    /Cloudflare traffic guard 429/,
  );
  assert.equal(attempts, 1);
});

test('singles member features open: anonymous member and bank APIs must still be refused', async () => {
  const {fetcher} = fixture({social: true});
  const result = await verifyIndependentBoardLive({fetcher, sleep: async () => {}});
  assert.equal(result.singlesSocialEnabled, true);
  const leaking = fixture({social: true, singlesLeak: true}).fetcher;
  await assert.rejects(() => verifyIndependentBoardLive({fetcher: leaking, sleep: async () => {}}), /expected 401/);
});


test('a held Cheonggye board must stay 404 private no-store, not silently reopen',async()=>{
  await assert.rejects(
    () => verifyIndependentBoardLive({regionHold:true,fetcher:fixture({held:true,privateLeak:true}).fetcher,sleep:async()=>{}}),
    /cheonggye\/board\/api\/health: expected 404, got HTTP 200/
  );
  await assert.rejects(
    () => verifyIndependentBoardLive({regionHold:true,fetcher:fixture({held:true,privateHeaderLeak:true}).fetcher,sleep:async()=>{}}),
    /private no-store/
  );
});

test('Cache-Control directives may be reordered but both private and no-store remain mandatory',async()=>{
  for(const privateHeaderValue of ['no-store, private, max-age=0','max-age=0, PRIVATE, NO-STORE','private, max-age=0, no-store']){
    const result=await verifyIndependentBoardLive({regionHold:true,fetcher:fixture({held:true,privateHeaderValue}).fetcher,sleep:async()=>{}});
    assert.deepEqual(result.privateBoards,['cheonggye']);
  }
  for(const privateHeaderValue of ['private, max-age=0','no-store, public, max-age=0','public, max-age=0','']){
    await assert.rejects(
      () => verifyIndependentBoardLive({regionHold:true,fetcher:fixture({held:true,privateHeaderValue}).fetcher,sleep:async()=>{}}),
      /private no-store: missing (?:private|no-store)/
    );
  }
});
