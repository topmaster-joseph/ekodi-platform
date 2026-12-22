// 2026-12-23 회장 지시: 공개 자료실은 회원별 마이페이지 「자료실」로, 혜택 받은 점포에는 「우리 가게」 링크,
// 임원은 사이트관리 「문서 검토」에서 공유 문서 자체를 확인·검토한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { handleCgmaLibrary, matchBeneficiaries, storeKey, CGMA_LIBRARY_DOCUMENTS } from '../cgma-library-api.js';

function d1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (source, args = []) => ({
    bind:(...values) => stmt(source, values),
    async run() { const x = sql.prepare(source).run(...args); return { success:true, meta:{ changes:Number(x.changes || 0) } }; },
    async first() { return sql.prepare(source).get(...args) || null; },
    async all() { return { results:sql.prepare(source).all(...args) }; },
  });
  return { sql, prepare:source => stmt(source), async batch(list) { sql.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } } };
}
const SESSIONS = {
  chair:{ email:'chair@x.kr', officer:true, approver:true },
  officer:{ email:'officer@x.kr', officer:true, approver:false },
  member:{ email:'member@x.kr', officer:false, approver:false },
};
const STORES = { member:['만남 게임랜드'], officer:[], chair:['청계 꽃집'] };
function api(env) {
  let tick = 0;
  return async (who, method, path, body) => {
    const response = await handleCgmaLibrary(new Request(`https://ekodi.kr/api/control/storage/google/cgma-library${path}`, { method, headers:{ authorization:'Bearer t', 'content-type':'application/json' }, body:body ? JSON.stringify(body) : undefined }), env, {
      base:'/api/control/storage/google', json:(data, status = 200) => Response.json(data, { status }),
      session:async () => (SESSIONS[who] ? { session:SESSIONS[who] } : { response:Response.json({ error:'login' }, { status:401 }) }),
      myStores:async () => STORES[who] || [],
      now:() => new Date(Date.UTC(2026, 11, 23, 1, 0, tick++)).toISOString(),
    });
    return { status:response.status, data:await response.json(), cache:response.headers.get('cache-control') };
  };
}
const DOC = 'dorim-storefront-2026-final';

test('등록부: 최종보고서 한 건, 대상 14개 점포, 결과 페이지·PDF 경로', () => {
  const doc = CGMA_LIBRARY_DOCUMENTS.find(d => d.id === DOC);
  assert.ok(doc && doc.review);
  assert.equal(doc.beneficiaries.length, 14);
  assert.equal(doc.pageUrl, '/projects/dorim-storefront-2026/');
  assert.equal(doc.fileUrl, '/projects/dorim-storefront-2026/final-report-web.pdf');
  assert.equal(new Set(doc.beneficiaries.map(b => b.store)).size, 14);
});

test('대상 점포 판별: 공백·기호 무시, 짧은 별칭은 정확히 같을 때만', () => {
  const doc = CGMA_LIBRARY_DOCUMENTS[0];
  assert.equal(storeKey(' 1ST 퍼스트! '), '1st퍼스트');
  assert.deepEqual(matchBeneficiaries(doc, ['만남 게임랜드']).map(m => m.store), ['만남게임랜드']);
  assert.deepEqual(matchBeneficiaries(doc, ['순이네밥상 목포대점']).map(m => m.anchor), ['s10']);
  assert.deepEqual(matchBeneficiaries(doc, ['153']).map(m => m.store), ['일오삼(153)']);
  assert.deepEqual(matchBeneficiaries(doc, ['고깃집']).map(m => m.store), ['고깃집']);
  assert.equal(matchBeneficiaries(doc, ['청계고깃집']).length, 0, '세 글자 별칭은 포함만으로 맞추지 않는다');
  assert.equal(matchBeneficiaries(doc, ['1530카페']).length, 0);
  assert.equal(matchBeneficiaries(doc, []).length, 0);
});

test('정회원: 공유 문서와 내 점포 대상 링크를 받고, 대상이 아니면 링크만 빠진다', async () => {
  const call = api({ DB:d1() });
  const mine = await call('member', 'GET', '/mine');
  assert.equal(mine.status, 200);
  assert.equal(mine.cache, 'no-store');
  assert.equal(mine.data.beneficiary, true);
  assert.deepEqual(mine.data.documents[0].mine, [{ store:'만남게임랜드', pageUrl:'/projects/dorim-storefront-2026/#s01' }]);
  const chair = await call('chair', 'GET', '/mine');
  assert.equal(chair.data.beneficiary, false);
  assert.equal(chair.data.documents[0].mine.length, 0);
  assert.equal(chair.data.documents[0].fileUrl, '/projects/dorim-storefront-2026/final-report-web.pdf');
  assert.equal((await call('nobody', 'GET', '/mine')).status, 401);
});

test('임원만 검토: 확인 완료·보완 필요(의견 필수), 임원별 마지막 판단 + 감사 기록', async () => {
  const env = { DB:d1() }, call = api(env);
  assert.equal((await call('member', 'GET', '/reviews')).status, 403);
  assert.equal((await call('member', 'POST', `/reviews/${DOC}`, { decision:'confirmed' })).status, 403);
  let list = await call('officer', 'GET', '/reviews');
  assert.equal(list.status, 200);
  assert.equal(list.data.documents[0].reviews.length, 0);
  assert.equal(list.data.documents[0].stores.length, 14);
  assert.equal((await call('officer', 'POST', `/reviews/${DOC}`, { decision:'maybe' })).status, 400);
  assert.equal((await call('officer', 'POST', `/reviews/${DOC}`, { decision:'needs_change', comment:'  ' })).status, 400);
  assert.equal((await call('officer', 'POST', '/reviews/unknown-doc', { decision:'confirmed' })).status, 404);
  assert.equal((await call('officer', 'POST', `/reviews/${DOC}`, { decision:'needs_change', comment:'12번 점포 사진 확인 필요' })).status, 200);
  assert.equal((await call('officer', 'POST', `/reviews/${DOC}`, { decision:'confirmed', comment:'' })).status, 200);
  assert.equal((await call('chair', 'POST', `/reviews/${DOC}`, { decision:'confirmed', comment:'확인했습니다' })).status, 200);
  list = await call('chair', 'GET', '/reviews');
  const reviews = list.data.documents[0].reviews;
  assert.equal(reviews.length, 2, '임원마다 한 줄');
  assert.deepEqual(reviews.map(r => [r.reviewer, r.decision, r.mine]).sort(), [['chair@x.kr', 'confirmed', true], ['officer@x.kr', 'confirmed', false]]);
  const audit = env.DB.sql.prepare('SELECT reviewer_email,decision FROM cgma_library_review_audit ORDER BY id').all();
  assert.equal(audit.length, 3, '고친 기록도 남는다');
  assert.equal(audit[0].decision, 'needs_change');
  assert.equal((await call('officer', 'DELETE', `/reviews/${DOC}`)).status, 405);
});

test('마이페이지: 「자료실」 탭은 모두에게, 「문서 검토」는 임원 줄에만; 화면은 textContent 로만 그린다', () => {
  const src = readFileSync(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../prototypes/cgma-my.html', import.meta.url), 'utf8');
  const constants = src.slice(src.indexOf('const MY_GROUP='), src.indexOf('const PLATFORM_ORIGIN='));
  const groupsSrc = src.slice(src.indexOf('export function menuGroups'), src.indexOf('export function initialTab')).replace('export function', 'function');
  const menuGroups = runInNewContext(constants + groupsSrc + ';menuGroups');
  const member = menuGroups({ memberMenu:{ groups:[] } });
  assert.ok(member.my[0].items.some(i => i.key === 'my-library' && i.localPanel === 'library'));
  assert.equal(member.site.length, 0);
  const officer = menuGroups({ memberMenu:{ groups:[{ id:'w', label:'업무', items:[{ key:'accounting', href:'/cgma/admin/accounting' }] }] } });
  const docs = officer.site.find(g => g.id === 'cgma-docs');
  assert.ok(docs && docs.items[0].key === 'doc-review' && docs.items[0].localPanel === 'doc-review');
  const body = src.slice(src.indexOf('// ── 맞춤형 자료실'), src.indexOf('async function memberMinutes'));
  assert.doesNotMatch(body, /innerHTML/);
  assert.match(body, /LIBRARY_API='\/storage\/api\/control\/storage\/google\/cgma-library'/);
  assert.match(src, /show\('home'\);beneficiaryBanner\(\);/);
  assert.match(src, /if\(kind==='library'\)return memberLibrary\(\)/);
  assert.match(src, /if\(kind==='doc-review'\)return officerDocReview\(box,run\)/);
  const sitePath = runInNewContext(src.slice(src.indexOf('export function sitePath'), src.indexOf('function resourceKind')).replace('export ', '') + ';sitePath');
  assert.equal(sitePath('/projects/x/', 'cgma.or.kr'), '/projects/x/');
  assert.equal(sitePath('/projects/x/', 'ekodi.kr'), '/cgma/projects/x/');
  const rows = runInNewContext(src.slice(src.indexOf('const RESOURCE_KIND='), src.indexOf('export function sitePath')) + src.slice(src.indexOf('function resourceKind'), src.indexOf('let libraryRequest')) + src.slice(src.indexOf('export function libraryRows'), src.indexOf('async function memberLibrary')).replace('export ', '') + ';libraryRows');
  const out = rows([{ id:'bylaws', section:'essential', title:'정관' }, { id:'urban-ordinance', section:'urban', title:'조례', sort_order:10 }, { id:'parking-petition', section:'essential', title:'주차장', sort_order:10 }]);
  assert.deepEqual(JSON.parse(JSON.stringify(out.map(r => [r.id, r.kind]))), [['parking-petition', '회원·운영'], ['urban-ordinance', '도시재생']]);
  assert.equal(out[0].href, '/resource?id=parking-petition');
  assert.match(html, /\.my-lib-banner\{/);
  assert.match(html, /<a href="\/cgma\/#news">공지·소식<\/a>/);
  assert.doesNotMatch(html, /#resources/);
});

test('저장소 제어에 자료실 API가 회의록과 같은 상인회 세션 기준으로 연결된다', () => {
  const ctrl = readFileSync(new URL('../google-drive-storage-control.js', import.meta.url), 'utf8');
  assert.match(ctrl, /import \{ handleCgmaLibrary, CGMA_LIBRARY_PATH \} from '\.\/cgma-library-api\.js';/);
  assert.match(ctrl, /return handleCgmaLibrary\(request, env, \{\n\s+base:BASE, json, adminSession:cheonggyeAdminSession, supabaseJson:cheonggyeSupabaseJson,\n\s+workspaceSlugs:CHEONGGYE_WORKSPACE_SLUGS, adminRoles:CHEONGGYE_WORKSPACE_ADMIN_ROLES,/);
});
