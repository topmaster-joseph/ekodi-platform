// EKODI-AUTOMATION-APP-001 (owner decision 2026-12-06): a dedicated, read-only EKODI GitHub App
// gives automation its own REST budget (installation limit: 5,000/h and up, separate from the
// workflow GITHUB_TOKEN). Only GET traffic moves to it; every write keeps the existing token so
// release behaviour (merges, dispatches, which workflows a push triggers) is unchanged.
import { createSign } from 'node:crypto';

export const READ_ONLY_PERMISSIONS = Object.freeze({
  contents: 'read', pull_requests: 'read', checks: 'read', statuses: 'read', actions: 'read', metadata: 'read',
});

const b64url = value => Buffer.from(value).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

export function appJwt(appId, privateKeyPem, nowSec = Math.floor(Date.now() / 1000)) {
  const id = String(appId || '').trim();
  if (!/^\d+$/.test(id)) throw new Error('app_id_invalid');
  if (!/BEGIN (RSA )?PRIVATE KEY/.test(String(privateKeyPem || ''))) throw new Error('private_key_invalid');
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ iat: nowSec - 60, exp: nowSec + 540, iss: id }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  return `${header}.${payload}.${b64url(signer.sign(privateKeyPem))}`;
}

export function isGetRequest(init = {}) {
  return String(init.method || 'GET').toUpperCase() === 'GET';
}

// Returns a short-lived, repo-scoped, read-only installation token, or '' when the app is not
// configured or anything fails (callers then keep using GITHUB_TOKEN — never a hard failure).
export async function mintReadToken({ appId, privateKey, repo, fetchImpl = fetch } = {}) {
  if (!appId || !privateKey || !repo) return '';
  try {
    const jwt = appJwt(appId, privateKey);
    const headers = { authorization: `Bearer ${jwt}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };
    const inst = await fetchImpl(`https://api.github.com/repos/${repo}/installation`, { headers });
    if (!inst.ok) return '';
    const { id } = await inst.json();
    if (!id) return '';
    const name = String(repo).split('/')[1];
    const tok = await fetchImpl(`https://api.github.com/app/installations/${id}/access_tokens`, {
      method: 'POST', headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify({ repositories: [name], permissions: READ_ONLY_PERMISSIONS }),
    });
    if (!tok.ok) return '';
    const data = await tok.json();
    return typeof data?.token === 'string' ? data.token : '';
  } catch { return ''; }
}
