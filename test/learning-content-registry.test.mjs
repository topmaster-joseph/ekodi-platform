import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildContentRegistry, evaluateContentUse, CONTENT_FIELDS, USE_PURPOSES } from '../learning-content-registry.js';
import { handleLearningControl, LEARNING_FABRIC_CATALOG } from '../learning-control.js';

const registry = buildContentRegistry({ tracks: LEARNING_FABRIC_CATALOG });
const call = async (path, init) => {
  const res = await handleLearningControl(new Request(`https://ekodi.kr${path}`, init), {});
  return [res.status, await res.json()];
};

test('registry references existing learning tracks and education courses without copying originals', () => {
  const catalog = JSON.parse(readFileSync(new URL('../education/courses/catalog.json', import.meta.url), 'utf8'));
  const skills = LEARNING_FABRIC_CATALOG.flatMap((t) => t.skills);
  assert.equal(registry.length, skills.length + catalog.courses.length);
  for (const entry of registry) {
    for (const key of ['id', 'field', 'level', 'language', 'version', 'source', 'creator', 'verification', 'visibility', 'license', 'rights', 'competencies']) {
      assert.ok(key in entry, `${entry.id} missing ${key}`);
    }
    assert.ok(CONTENT_FIELDS.some((f) => f.id === entry.field), `${entry.id} has unknown field`);
    assert.ok(entry.source.ref, 'every entry points at its original');
    assert.equal(entry.body, undefined, 'registry holds metadata, not content bodies');
    for (const p of USE_PURPOSES) assert.ok(entry.rights[p.id], `${entry.id} lacks a ${p.id} rule`);
  }
  assert.equal(new Set(registry.map((e) => e.id)).size, registry.length);
});

test('nothing is marked verified just because EKODI or an AI produced it', () => {
  assert.ok(registry.every((e) => e.verification !== 'verified'));
  const flagged = registry.find((e) => e.id === 'edu.course.foreign-worker-cold-safety-2026');
  assert.equal(flagged.verification, 'issues_found');
  assert.equal(flagged.license, 'third-party-unverified');
});

test('use rights are decided per purpose and fail closed', () => {
  const own = registry.find((e) => e.license === 'ekodi-original');
  const third = registry.find((e) => e.license === 'third-party-unverified');
  assert.deepEqual(evaluateContentUse(own, 'personal_learning'), { allowed: true, reason: 'open_use' });
  assert.equal(evaluateContentUse(own, 'teaching').reason, 'grant_required');
  assert.equal(evaluateContentUse(own, 'teaching', ['educator_teaching']).allowed, true);
  assert.equal(evaluateContentUse(own, 'redistribute', ['educator_teaching', 'educator_edit']).allowed, false);
  assert.equal(evaluateContentUse(own, 'commercial').reason, 'rights_not_verified');
  for (const p of USE_PURPOSES) assert.equal(evaluateContentUse(third, p.id, ['educator_teaching']).allowed, false);
  assert.equal(evaluateContentUse({ ...own, verification: 'withdrawn' }, 'personal_learning').reason, 'content_withdrawn');
  assert.equal(evaluateContentUse(own, 'resell').reason, 'unknown_purpose');
});

test('content API lists public metadata and never exposes raw rights rules or owner-only links', async () => {
  const [status, body] = await call('/api/learning/content');
  assert.equal(status, 200);
  assert.equal(body.summary.total, registry.length);
  const text = JSON.stringify(body);
  assert.doesNotMatch(text, /docs\.google\.com|drive\.google\.com|editUrl|ownerFolderUrl/);
  assert.ok(body.entries.every((e) => !('rights' in e) && e.uses));
  const [, filtered] = await call('/api/learning/content?field=safety');
  assert.ok(filtered.entries.length >= 1 && filtered.entries.every((e) => e.field === 'safety'));
});

test('content use endpoint: open use 200, grant use needs login 401, unverified 403, unknown 404', async () => {
  assert.equal((await call('/api/learning/content/learn.ai-foundations.ai-literacy/use?purpose=personal_learning'))[0], 200);
  const [s401, b401] = await call('/api/learning/content/learn.ai-foundations.ai-literacy/use?purpose=teaching');
  assert.equal(s401, 401);
  assert.equal(b401.reason, 'learning_auth_required');
  assert.equal((await call('/api/learning/content/edu.course.foreign-worker-cold-safety-2026/use?purpose=teaching'))[0], 403);
  assert.equal((await call('/api/learning/content/learn.ai-foundations.ai-literacy/use?purpose=resell'))[0], 400);
  assert.equal((await call('/api/learning/content/does-not-exist'))[0], 404);
});

test('learn page shows the library from the server registry with honest status text', () => {
  const page = readFileSync(new URL('../learning-page.js', import.meta.url), 'utf8');
  assert.match(page, /id="contentLibraryTitle">콘텐츠 라이브러리</);
  assert.match(page, /fetch\('\/api\/learning\/content'/);
  assert.match(page, /^loadContentLibrary\(\);$/m);
  assert.match(page, /권리 미확인/);
});

// 3단계: 무료 교육자 이용권 — 에코디교육 등록 강사 명단으로만 부여
const withFetch = async (instructorEmail, run) => {
  const original = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const u = String(input?.url || input);
    if (u.includes('/auth/v1/user')) return new Response(JSON.stringify({ id: 'u1', email: 'user@example.com', email_confirmed_at: '2026-01-01' }), { status: 200 });
    if (u.includes('/identities')) {
      if (instructorEmail === 'down') return new Response('{}', { status: 503 });
      return new Response(JSON.stringify({ person: { ekodiId: 'E1', verifiedEmails: [instructorEmail] } }), { status: 200 });
    }
    return new Response(JSON.stringify({ person: { ekodiId: 'E1' }, ekodiId: 'E1' }), { status: 200 });
  };
  try { return await run(); } finally { globalThis.fetch = original; }
};
const authed = (path, env) => handleLearningControl(new Request(`https://ekodi.kr${path}`, { headers: { authorization: 'Bearer t' } }), env).then(async (r) => [r.status, await r.json()]);
const ENV = { EDU_INSTRUCTOR_EMAILS: 'teacher@example.com' };

test('registered instructor receives free educator grants and may use EKODI content for teaching', async () => {
  await withFetch('teacher@example.com', async () => {
    const [s, b] = await authed('/api/learning/content/grants', ENV);
    assert.equal(s, 200);
    assert.deepEqual(b.grants, ['educator_teaching', 'educator_edit']);
    assert.equal(b.paid, false);
    assert.equal((await authed('/api/learning/content/learn.ai-foundations.ai-literacy/use?purpose=teaching', ENV))[0], 200);
    assert.equal((await authed('/api/learning/content/learn.ai-foundations.ai-literacy/use?purpose=redistribute', ENV))[0], 403);
    assert.equal((await authed('/api/learning/content/edu.course.foreign-worker-cold-safety-2026/use?purpose=teaching', ENV))[0], 403);
  });
});

test('non-instructor or unreachable identity service gets no educator grant (fail closed)', async () => {
  for (const who of ['someone@example.com', 'down']) {
    await withFetch(who, async () => {
      const [s, b] = await authed('/api/learning/content/learn.ai-foundations.ai-literacy/use?purpose=teaching', ENV);
      assert.ok(s === 403 || s === 401, `${who} must not teach: ${s}`);
      if (s === 403) assert.equal(b.reason, 'grant_required');
    });
  }
  assert.equal((await call('/api/learning/content/grants'))[0], 401);
});

test('educator grant helper only grants for a matched instructor', async () => {
  const { educatorGrants } = await import('../learning-content-registry.js');
  assert.deepEqual(educatorGrants(null), []);
  assert.deepEqual(educatorGrants({ email: 'teacher@example.com' }), ['educator_teaching', 'educator_edit']);
});
