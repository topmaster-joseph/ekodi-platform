import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newPrivateChurchSlug, isPrivateChurchSlug, issueChurchPreviewToken, verifyChurchPreviewToken, churchSiteAccess,
  publicChurchSites, canPublishChurchSite, PRIVATE_HEADERS, PREVIEW_MAX_TTL_MS,
} from '../church-private-site.js';

const SECRET = 'x'.repeat(40);
const NOW = Date.parse('2026-12-09T00:00:00Z');
const slug = 'ch-abcdefghjk';

test('private slugs are opaque and well-formed', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) { const s = newPrivateChurchSlug(); assert.ok(isPrivateChurchSlug(s), s); seen.add(s); }
  assert.ok(seen.size > 195);
  for (const bad of ['mokpo-church', 'ch-ABCDEFGHJK', 'ch-abc', 'ch-abcdefghjk1', '']) assert.equal(isPrivateChurchSlug(bad), false, bad);
  assert.equal(isPrivateChurchSlug('ch-abcdefghjl'), false, "'l' excluded from alphabet");
  assert.equal(isPrivateChurchSlug('mokpo-church'), false);
});

test('preview links: signed, scoped, expiring, revocable, fail closed without a secret', async () => {
  const token = await issueChurchPreviewToken({ secret: SECRET, slug, now: NOW, nonce: 'n0nce123' });
  assert.equal(await verifyChurchPreviewToken({ secret: SECRET, slug, token, now: NOW + 1000 }), true);
  assert.equal(await verifyChurchPreviewToken({ secret: SECRET, slug: 'ch-zzzzzzzzzz', token, now: NOW }), false, 'other site');
  assert.equal(await verifyChurchPreviewToken({ secret: 'y'.repeat(40), slug, token, now: NOW }), false, 'other secret');
  assert.equal(await verifyChurchPreviewToken({ secret: SECRET, slug, token, now: NOW + 8 * 864e5 }), false, 'expired after 7 days');
  assert.equal(await verifyChurchPreviewToken({ secret: SECRET, slug, token, now: NOW, revokedNonces: new Set(['n0nce123']) }), false, 'revoked');
  const tampered = token.replace(/^\d+/, String(NOW + PREVIEW_MAX_TTL_MS - 1));
  assert.equal(await verifyChurchPreviewToken({ secret: SECRET, slug, token: tampered, now: NOW }), false, 'expiry tamper');
  assert.equal(await verifyChurchPreviewToken({ secret: '', slug, token, now: NOW }), false);
  await assert.rejects(issueChurchPreviewToken({ secret: 'short', slug, nonce: 'n0nce123' }), /preview_secret_missing/);
  await assert.rejects(issueChurchPreviewToken({ secret: SECRET, slug: 'mokpo-church', nonce: 'n0nce123' }), /invalid_private_slug/);
  const long = await issueChurchPreviewToken({ secret: SECRET, slug, now: NOW, nonce: 'n0nce456', ttlMs: 90 * 864e5 });
  assert.equal(Number(long.split('.')[0]) - NOW, PREVIEW_MAX_TTL_MS, 'capped at 14 days');
});

test('access: unpublished sites look exactly like missing sites to everyone else', () => {
  const draft = { state: 'draft', workspaceId: 'ws-1' };
  const missing = churchSiteAccess({ site: null });
  for (const site of [draft, { ...draft, state: 'preview' }, { ...draft, state: 'approved' }, { ...draft, state: 'withdrawn' }, { state: 'published', workspaceId: 'ws-1' }]) {
    const r = churchSiteAccess({ site, viewer: { managerWorkspaceId: 'ws-other' } });
    assert.deepEqual(r, missing, site.state);
  }
  assert.equal(missing.status, 404);
  assert.match(PRIVATE_HEADERS['x-robots-tag'], /noindex/);
  assert.match(PRIVATE_HEADERS['cache-control'], /no-store/);
  assert.equal(churchSiteAccess({ site: draft, previewOk: true }).access, 'none', 'draft is not previewable by link');
  const p = churchSiteAccess({ site: { ...draft, state: 'preview' }, previewOk: true });
  assert.equal(p.access, 'preview'); assert.equal(p.openGraph, false); assert.equal(p.headers, PRIVATE_HEADERS);
  assert.equal(churchSiteAccess({ site: draft, viewer: { managerWorkspaceId: 'ws-1' } }).access, 'preview', 'own manager');
  assert.equal(churchSiteAccess({ site: { state: 'published', workspaceId: 'ws-1', approvedAt: 't', approvedBy: 'u' } }).access, 'public');
});

test('only approved+published sites reach sitemaps, feeds and public APIs', () => {
  const list = [{ state: 'published', approvedAt: 't', approvedBy: 'u' }, { state: 'published' }, { state: 'approved', approvedAt: 't', approvedBy: 'u' }, { state: 'draft' }];
  assert.equal(publicChurchSites(list).length, 1);
  assert.deepEqual(publicChurchSites(null), []);
});

test('publication needs the church\'s own verified representative; platform staff cannot self-approve', () => {
  const site = { state: 'approved', workspaceId: 'ws-1' };
  assert.deepEqual(canPublishChurchSite({ site, approver: { verifiedRepresentativeOf: 'ws-1' } }), { ok: true });
  assert.equal(canPublishChurchSite({ site, approver: { platformRole: 'super_admin' } }).code, 'REPRESENTATIVE_REQUIRED');
  assert.equal(canPublishChurchSite({ site, approver: { verifiedRepresentativeOf: 'ws-2' } }).code, 'REPRESENTATIVE_REQUIRED');
  assert.equal(canPublishChurchSite({ site: { ...site, state: 'preview' }, approver: { verifiedRepresentativeOf: 'ws-1' } }).code, 'NOT_APPROVED_STATE');
});
