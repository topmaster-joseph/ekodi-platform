// EKODI-CHURCHES-005 (2026-12-09, issue #11544 phase 4): private church site exposure policy.
// A church site prepared in advance must not leak before the church approves it. `noindex` alone is not
// privacy (brief §5), so before publication this policy makes the site indistinguishable from a site that
// does not exist, for everyone except (a) a verified manager of that church and (b) a holder of a signed,
// slug-scoped, expiring preview link issued for the church's representative.
//
// - Private slugs are opaque (`ch-` + 10 random base32 chars): the URL reveals neither church name nor region.
// - Unauthorised requests get the same 404 body a missing site gets, with no-store and noindex headers.
// - Authorised previews are no-store, noindex/noarchive, carry no Open Graph/Twitter metadata, and are
//   never listed in sitemaps, feeds, public APIs or search indexes.
// - Preview links are HMAC-SHA256 signed with a server secret; with no secret configured, nothing verifies
//   (fail closed). Lifetime is capped at 14 days and checks are constant-time.
// - Only state 'published' (after the church's verified representative approved) is public.

export const CHURCH_SITE_STATES = Object.freeze(['draft', 'preview', 'approved', 'published', 'withdrawn']);
export const PREVIEW_MAX_TTL_MS = 14 * 24 * 60 * 60 * 1000;
const B32 = 'abcdefghijkmnpqrstuvwxyz23456789';
const PRIVATE_SLUG = /^ch-[abcdefghijkmnpqrstuvwxyz23456789]{10}$/;

export function newPrivateChurchSlug(randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = randomBytes(10);
  let s = 'ch-';
  for (let i = 0; i < 10; i += 1) s += B32[bytes[i] % B32.length];
  return s;
}
export const isPrivateChurchSlug = (slug) => PRIVATE_SLUG.test(String(slug || ''));
export const isPublicChurchSite = (site) => Boolean(site && site.state === 'published' && site.approvedAt && site.approvedBy);

const enc = new TextEncoder();
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
function sameText(a, b) {
  const x = String(a); const y = String(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  return diff === 0;
}
const usableSecret = (secret) => typeof secret === 'string' && secret.length >= 32;

// Issues `<expiresMs>.<nonce>.<signature>`; the caller records nonce + recipient in the audit log.
export async function issueChurchPreviewToken({ secret, slug, ttlMs = 7 * 24 * 60 * 60 * 1000, now = Date.now(), nonce = '' } = {}) {
  if (!usableSecret(secret)) throw new Error('preview_secret_missing');
  if (!isPrivateChurchSlug(slug)) throw new Error('invalid_private_slug');
  if (!/^[a-z0-9]{8,32}$/.test(nonce)) throw new Error('invalid_nonce');
  const expires = now + Math.min(Math.max(ttlMs, 60 * 1000), PREVIEW_MAX_TTL_MS);
  return `${expires}.${nonce}.${await hmac(secret, `church-preview|${slug}|${expires}|${nonce}`)}`;
}

export async function verifyChurchPreviewToken({ secret, slug, token, now = Date.now(), revokedNonces = new Set() } = {}) {
  if (!usableSecret(secret) || !isPrivateChurchSlug(slug)) return false;
  const m = /^([0-9]{13})\.([a-z0-9]{8,32})\.([A-Za-z0-9_-]{43})$/.exec(String(token || ''));
  if (!m) return false;
  const expires = Number(m[1]);
  if (!(expires > now) || expires - now > PREVIEW_MAX_TTL_MS) return false;
  if (revokedNonces.has(m[2])) return false;
  return sameText(m[3], await hmac(secret, `church-preview|${slug}|${expires}|${m[2]}`));
}

export const PRIVATE_HEADERS = Object.freeze({
  'cache-control': 'private, no-store, max-age=0',
  'x-robots-tag': 'noindex, nofollow, noarchive, nosnippet, noimageindex',
  'referrer-policy': 'no-referrer',
  vary: 'cookie, authorization',
});

// Decides what a request for a church site may see. `viewer.managerWorkspaceId` must come from the
// server-verified membership; `previewOk` from verifyChurchPreviewToken. Returns one of:
//   { access: 'public' }                         published site, normal caching
//   { access: 'preview', headers, banner }       private preview, no metadata, no cache
//   { access: 'none', status: 404, headers }     identical to a site that does not exist
export function churchSiteAccess({ site = null, viewer = {}, previewOk = false } = {}) {
  const none = Object.freeze({ access: 'none', status: 404, headers: PRIVATE_HEADERS });
  if (!site || !CHURCH_SITE_STATES.includes(site.state) || site.state === 'withdrawn') return none;
  if (isPublicChurchSite(site)) return Object.freeze({ access: 'public' });
  const manager = Boolean(viewer.managerWorkspaceId && site.workspaceId && viewer.managerWorkspaceId === site.workspaceId);
  if (manager || (previewOk && ['preview', 'approved'].includes(site.state))) {
    return Object.freeze({ access: 'preview', status: 200, headers: PRIVATE_HEADERS, banner: '교회 승인 전 비공개 미리보기입니다. 검색·공유되지 않습니다.', openGraph: false });
  }
  return none;
}

// Filters any list that could leave the platform (sitemap, feeds, public API, AI-search manifests).
export function publicChurchSites(sites = []) {
  return (Array.isArray(sites) ? sites : []).filter(isPublicChurchSite);
}

// Publication requires the church's own verified representative; platform staff cannot self-approve.
export function canPublishChurchSite({ site, approver }) {
  if (!site || site.state !== 'approved') return { ok: false, code: 'NOT_APPROVED_STATE' };
  if (!approver || approver.verifiedRepresentativeOf !== site.workspaceId) return { ok: false, code: 'REPRESENTATIVE_REQUIRED' };
  return { ok: true };
}
