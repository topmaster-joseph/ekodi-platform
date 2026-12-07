#!/usr/bin/env node
// EKODI-CREDENTIAL-BROKER-20261206 — 에코디 자체 키 발급 장치.
// - governance/security/credential-broker-profiles.json 에 PR로 승인된 프로필만 발급한다.
// - 존 하나로 범위를 좁힌 최소 권한 키를 만료일과 함께 만들고, 발급 직후 실제 동작을 검증한다.
// - 값은 즉시 마스킹하고 GitHub 비밀값으로만 저장한다(gh CLI가 저장소 공개키로 암호화).
// - 새 키가 저장된 뒤에만 같은 프로필의 이전 키를 폐기한다. 실패하면 이전 키를 그대로 둔다.
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

export const PROFILES_PATH = 'governance/security/credential-broker-profiles.json';
const CF = 'https://api.cloudflare.com/client/v4';
// 발급 장치가 절대 만들 수 없는 권한: 키 발급·계정 관리·결제·구성원·DNS 전체 소유 등.
export const FORBIDDEN_PERMISSION = /(API Tokens|Account Settings|Billing|Memberships|User Details|Account Rulesets Write|Zone Settings Write|Workers Scripts Write|DNS Write|SSL and Certificates Write|Access: )/i;
export const PROTECTED_SECRETS = new Set([
  'CLOUDFLARE_TOKEN_ISSUER', 'EKODI_SECRETS_ADMIN_TOKEN', 'EKODI_RELEASE_WORKFLOWS_TOKEN', 'CLOUDFLARE_API_TOKEN', 'GITHUB_TOKEN',
]);
export const MAX_TTL_DAYS = 90;
export const TOKEN_NAME_PREFIX = 'ekodi-broker:';
export const RENEW_BEFORE_DAYS = 14;
export const ISSUER_WARN_DAYS = 30;

// CREDENTIAL-AUTO-ROTATE-20261208: 만료 임박 판단(순수 함수, 테스트 대상).
export function rotationPlan(profiles, tokens, now = Date.now(), renewBeforeDays = RENEW_BEFORE_DAYS) {
  return profiles.map(p => {
    const mine = (tokens || []).filter(t => t?.name?.startsWith(`${TOKEN_NAME_PREFIX}${p.id}:`) && t.status !== 'expired');
    const latest = mine.map(t => Date.parse(t.expires_on || '')).filter(Number.isFinite).sort((a, b) => b - a)[0];
    const daysLeft = Number.isFinite(latest) ? Math.floor((latest - now) / 86400000) : null;
    return { id: p.id, daysLeft, due: daysLeft === null || daysLeft <= renewBeforeDays };
  });
}

export function validateProfiles(doc) {
  const errors = [];
  if (!doc || doc.version !== 1 || !Array.isArray(doc.profiles)) return ['profiles document must be version 1 with a profiles array'];
  if (doc.issuer?.issuerSecret !== 'CLOUDFLARE_TOKEN_ISSUER') errors.push('issuerSecret must be CLOUDFLARE_TOKEN_ISSUER');
  const ids = new Set(), targets = new Set();
  for (const p of doc.profiles) {
    const at = `profile ${p?.id || '?'}`;
    if (!/^[a-z0-9][a-z0-9-]{2,48}$/.test(p?.id || '')) errors.push(`${at}: id must be kebab-case`);
    if (ids.has(p.id)) errors.push(`${at}: duplicate id`); ids.add(p.id);
    if (p.provider !== 'cloudflare') errors.push(`${at}: only cloudflare is supported`);
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(p.zone || '')) errors.push(`${at}: must be scoped to exactly one zone`);
    // 발급 장치 키는 'API 토큰 편집' 하나만 가지므로 존 조회 권한이 없다 → 존 ID를 승인 목록에 고정한다.
    if (!/^[a-f0-9]{32}$/.test(p.zoneId || '')) errors.push(`${at}: zoneId (32 hex) is required`);
    if (!String(p.purpose || '').trim()) errors.push(`${at}: purpose is required`);
    if (!Array.isArray(p.permissions) || !p.permissions.length || p.permissions.length > 4) errors.push(`${at}: 1-4 permissions required`);
    for (const perm of p.permissions || []) if (FORBIDDEN_PERMISSION.test(perm)) errors.push(`${at}: forbidden permission ${perm}`);
    if (!Number.isInteger(p.ttlDays) || p.ttlDays < 1 || p.ttlDays > MAX_TTL_DAYS) errors.push(`${at}: ttlDays must be 1-${MAX_TTL_DAYS}`);
    if (!/^[A-Z][A-Z0-9_]{3,63}$/.test(p.targetSecret || '')) errors.push(`${at}: targetSecret must be UPPER_SNAKE`);
    if (PROTECTED_SECRETS.has(p.targetSecret)) errors.push(`${at}: targetSecret ${p.targetSecret} is protected`);
    if (targets.has(p.targetSecret)) errors.push(`${at}: targetSecret reused`); targets.add(p.targetSecret);
    if (p.afterIssueDispatch && !/^[a-z0-9-]+\.yml$/.test(p.afterIssueDispatch)) errors.push(`${at}: afterIssueDispatch must be a workflow file name`);
  }
  return errors;
}

export function buildTokenRequest(profile, { zoneId, permissionIds, now = Date.now() }) {
  const expires = new Date(now + profile.ttlDays * 86400000);
  return {
    name: `${TOKEN_NAME_PREFIX}${profile.id}:${new Date(now).toISOString().slice(0, 10)}`,
    policies: [{
      effect: 'allow',
      resources: { [`com.cloudflare.api.account.zone.${zoneId}`]: '*' },
      permission_groups: permissionIds.map(id => ({ id })),
    }],
    expires_on: expires.toISOString().replace(/\.\d{3}Z$/, 'Z'),
  };
}

async function cf(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(`${CF}${path}`, {
    method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const msg = (data.errors || []).map(e => `${e.code}:${e.message}`).join(', ');
    throw new Error(`Cloudflare ${method} ${path.replace(/[a-f0-9]{32}/g, ':id')} failed (${res.status}) ${msg}`);
  }
  return data.result;
}

function audit(event) { console.log(JSON.stringify({ broker: 'ekodi-credential-broker', at: new Date().toISOString(), ...event })); }

async function issue(profile, { issuer, repo, dryRun }) {
  const groups = await cf('/user/tokens/permission_groups', { token: issuer });
  const permissionIds = profile.permissions.map(name => {
    const match = groups.find(g => g.name === name);
    if (!match) throw new Error(`permission group not found: ${name}`);
    return match.id;
  });
  const request = buildTokenRequest(profile, { zoneId: profile.zoneId, permissionIds });
  if (dryRun) { audit({ action: 'dry-run', profile: profile.id, name: request.name, expires_on: request.expires_on, permissions: profile.permissions }); return; }

  const created = await cf('/user/tokens', { token: issuer, method: 'POST', body: request });
  const value = created?.value;
  if (!value) throw new Error('issued token value missing');
  console.log(`::add-mask::${value}`);
  const verify = await cf('/user/tokens/verify', { token: value });
  if (verify?.status !== 'active') throw new Error(`issued token not active (${verify?.status})`);
  // 새 키가 실제로 지정 존을 보는지 확인(존 ID 오기·권한 누락을 저장 전에 잡는다).
  const zone = await cf(`/zones/${profile.zoneId}`, { token: value }).catch(async (error) => {
    await cf(`/user/tokens/${created.id}`, { token: issuer, method: 'DELETE' }).catch(() => {});
    throw new Error(`issued token cannot read zone ${profile.zone}; revoked (${error.message})`);
  });
  if (zone?.name !== profile.zone) {
    await cf(`/user/tokens/${created.id}`, { token: issuer, method: 'DELETE' }).catch(() => {});
    throw new Error(`zoneId does not belong to ${profile.zone}; revoked`);
  }

  const set = spawnSync('gh', ['secret', 'set', profile.targetSecret, '--repo', repo], { input: value, encoding: 'utf8' });
  if (set.status !== 0) {
    await cf(`/user/tokens/${created.id}`, { token: issuer, method: 'DELETE' }).catch(() => {});
    throw new Error(`GitHub secret write failed for ${profile.targetSecret}; new token revoked, previous token kept`);
  }

  const all = await cf('/user/tokens?per_page=100', { token: issuer });
  const stale = all.filter(t => t.name?.startsWith(`${TOKEN_NAME_PREFIX}${profile.id}:`) && t.id !== created.id);
  for (const t of stale) await cf(`/user/tokens/${t.id}`, { token: issuer, method: 'DELETE' });
  audit({ action: 'issued', profile: profile.id, tokenName: request.name, expires_on: request.expires_on, targetSecret: profile.targetSecret, revokedPrevious: stale.length });
}

async function main() {
  const doc = JSON.parse(await readFile(PROFILES_PATH, 'utf8'));
  const errors = validateProfiles(doc);
  if (errors.length) { for (const e of errors) console.error(`::error::${e}`); process.exit(1); }
  if (process.argv.includes('--validate-only')) { audit({ action: 'validated', profiles: doc.profiles.map(p => p.id) }); return; }
  const issuer = process.env.CLOUDFLARE_TOKEN_ISSUER;
  if (process.argv.includes('--check-due')) {
    // 읽기 전용: 어떤 키도 만들거나 지우지 않는다. 결과는 회전 요청 PR 여부만 결정한다.
    if (!issuer) { console.error('::error::CLOUDFLARE_TOKEN_ISSUER secret is not registered.'); process.exit(1); }
    const tokens = await cf('/user/tokens?per_page=100', { token: issuer });
    const plan = rotationPlan(doc.profiles, tokens);
    const self = await cf('/user/tokens/verify', { token: issuer });
    const issuerDays = self?.expires_on ? Math.floor((Date.parse(self.expires_on) - Date.now()) / 86400000) : null;
    if (issuerDays !== null && issuerDays <= ISSUER_WARN_DAYS) console.log(`::warning::발급 장치 키(CLOUDFLARE_TOKEN_ISSUER)가 ${issuerDays}일 뒤 만료됩니다. 새로 만들어 등록해야 합니다.`);
    audit({ action: 'rotation-check', plan, issuerDaysLeft: issuerDays });
    if (process.env.GITHUB_OUTPUT) {
      const { appendFile } = await import('node:fs/promises');
      await appendFile(process.env.GITHUB_OUTPUT, `due=${plan.filter(p => p.due).map(p => p.id).join(' ')}\nissuer_days=${issuerDays ?? ''}\n`);
    }
    return;
  }
  const repo = process.env.GITHUB_REPOSITORY;
  if (!issuer) { console.error('::error::CLOUDFLARE_TOKEN_ISSUER secret is not registered (one-time owner setup).'); process.exit(1); }
  if (!repo || !process.env.GH_TOKEN) { console.error('::error::GitHub secret writer token is not available.'); process.exit(1); }
  const only = (process.env.EKODI_BROKER_PROFILE || '').trim();
  const selected = doc.profiles.filter(p => !only || p.id === only);
  if (!selected.length) { console.error(`::error::unknown profile ${only}`); process.exit(1); }
  for (const p of selected) await issue(p, { issuer, repo, dryRun: process.env.EKODI_BROKER_DRY_RUN === 'true' });
  const dispatch = [...new Set(selected.map(p => p.afterIssueDispatch).filter(Boolean))];
  if (process.env.GITHUB_OUTPUT && dispatch.length) {
    const { appendFile } = await import('node:fs/promises');
    await appendFile(process.env.GITHUB_OUTPUT, `dispatch=${dispatch.join(' ')}\n`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(error => { console.error(`::error::${error.message}`); process.exit(1); });
