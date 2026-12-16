import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyBoardWriteGateProduction, BOARD_WRITE_GATE_CONTRACT } from '../scripts/verify-board-write-gate-production.mjs';
import { LIVE_BOARDS } from '../scripts/verify-independent-board-live.mjs';

function fixture({ postStatus = 401, error = 'authentication_required', seonamStatus = 401,
  commentsDisabledSite = '', anonymousWriteAllowed = false, holdLifted = false, legacyStatus = 410 } = {}) {
  const requests = [];
  const fetcher = async (url, options) => {
    const target = new URL(url), path = target.pathname, method = options.method;
    requests.push({ url: target.href, method, headers: options.headers, body: options.body });
    if (target.hostname === 'seonammedi.kr') {
      if (!target.pathname.includes('/voices-fresh')) return Response.json({ error: 'legacy_citizen_board_retired' }, { status: legacyStatus });
      return Response.json({ error: 'google_login_required' }, { status: seonamStatus });
    }
    const site = path.split('/')[1];
    if (site === 'cheonggye' && !holdLifted) {
      return Response.json({ error: 'not_found' }, { status: 404, headers: {
        'x-ekodi-route': 'regional-private-hold', 'x-ekodi-region-publication': 'private-owner-release-required' } });
    }
    const id = 'site:' + site + ':main';
    const headers = { 'x-ekodi-board-id': id };
    if (method === 'GET' && path.endsWith('/api/config')) {
      return Response.json({ siteId: site, allowAnonymousWrite: anonymousWriteAllowed,
        commentsEnabled: site !== commentsDisabledSite }, { headers });
    }
    if (method === 'GET' && path.endsWith('/api/posts')) {
      if (site === 'ekodimission') return Response.json({ error: 'authentication_required' }, { status: 401, headers });
      return Response.json({ boardId: id, items: [] }, { headers });
    }
    const disabled = site === commentsDisabledSite && path.endsWith('/comments');
    return Response.json({ error: disabled ? 'comments_disabled' : error }, {
      status: disabled ? 409 : postStatus, headers,
    });
  };
  return { fetcher, requests };
}

test('safe live canary covers all four public boards plus SeonamMedi post/reply', async () => {
  const f = fixture();
  const result = await verifyBoardWriteGateProduction({ fetcher: f.fetcher });
  assert.equal(result.ok, true);
  assert.equal(result.contract, BOARD_WRITE_GATE_CONTRACT);
  assert.deepEqual(result.publicBoards, LIVE_BOARDS.map(x => x.site));
  assert.equal(result.negativeChecks, LIVE_BOARDS.length * 2 + 4);
  assert.equal(result.persistentWrites, 0);
  // The held region is probed with 3 requests (config + post + comment) instead of 4.
  assert.equal(f.requests.length, LIVE_BOARDS.length * 4 - 1 + 4);
  const writes = f.requests.filter(x => x.method === 'POST');
  assert.equal(writes.length, result.negativeChecks);
  assert.ok(writes.every(x => x.body === '{}'));
  assert.ok(writes.every(x => !('authorization' in x.headers)));
  assert.ok(f.requests.every(x => x.headers['cache-control'] === 'no-store'));
  assert.ok(f.requests.every(x => !('cookie' in x.headers)));
});

test('disabled comments are treated as closed for all users, without false 401 claims', async () => {
  const f = fixture({ commentsDisabledSite: 'cgma' });
  const result = await verifyBoardWriteGateProduction({ fetcher: f.fetcher });
  const disabled = result.checks.find(x => x.site === 'cgma' && x.operation === 'comment-disabled');
  assert.deepEqual(disabled, { site: 'cgma', operation: 'comment-disabled', status: 409 });
});

test('anonymous insert or bypass does not pass, even if empty payload is rejected as invalid', async () => {
  for (const status of [200, 201, 400, 403, 429]) {
    const f = fixture({ postStatus: status, error: 'title_and_body_required' });
    await assert.rejects(() => verifyBoardWriteGateProduction({ fetcher: f.fetcher }));
  }
});

test('a generic auth proxy response must not be confused with board-local 401', async () => {
  const f = fixture({ error: 'unrelated_auth_error' });
  await assert.rejects(() => verifyBoardWriteGateProduction({ fetcher: f.fetcher }), /authentication error/);
});

test('legacy anonymous-write config advertised as active fails regression', async () => {
  const f = fixture({ anonymousWriteAllowed: true });
  await assert.rejects(() => verifyBoardWriteGateProduction({ fetcher: f.fetcher }), /anonymous writing/);
});

test('SeonamMedi citizen voices must be explicitly rejected as Google login required', async () => {
  const f = fixture({ seonamStatus: 400 });
  await assert.rejects(() => verifyBoardWriteGateProduction({ fetcher: f.fetcher }), /HTTP 401/);
});

test('SeonamMedi legacy citizen board reopening for writes fails', async () => {
  for (const legacyStatus of [200, 201, 401]) {
    await assert.rejects(() => verifyBoardWriteGateProduction({ fetcher: fixture({ legacyStatus }).fetcher }), /stay retired/);
  }
});

test('regional publication hold is proven, and a held board answering publicly fails', async () => {
  const f = fixture();
  const result = await verifyBoardWriteGateProduction({ fetcher: f.fetcher });
  assert.ok(result.checks.some(x => x.site === 'cheonggye' && x.hold === true && x.status === 404));
  await assert.rejects(() => verifyBoardWriteGateProduction({ fetcher: fixture({ holdLifted: true }).fetcher }), /regional publication hold/);
});

test('a login-required board list that answers publicly fails', async () => {
  const base = fixture();
  const fetcher = async (url, options) => {
    if (new URL(url).pathname === '/ekodimission/board/api/posts' && options.method === 'GET') {
      return Response.json({ boardId: 'site:ekodimission:main', items: [] });
    }
    return base.fetcher(url, options);
  };
  await assert.rejects(() => verifyBoardWriteGateProduction({ fetcher }), /login-required list/);
});
