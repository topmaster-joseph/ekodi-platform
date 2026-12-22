// 청계면상인회 맞춤형 자료실 · 공유 문서 확인검토 — 2026-12-23 회장 지시.
//  - 공개 홈페이지의 「공식 자료실」 목록은 없애고, 회원별 마이페이지 「자료실」 탭에서 목록으로 본다.
//  - 상인회가 받은 공유 문서(예: 목대 후문 상점간판·입면개선 사업 최종보고서)는 정회원에게 보이고,
//    그 사업의 혜택을 받은 점포 회원에게는 「우리 가게」 관련 링크가 마이페이지 첫 화면과 자료실 맨 위에 보인다.
//  - 임원은 사이트관리 「문서 검토」에서 공유 문서 자체를 열어 보고 「확인 완료」 또는 「보완 필요」와 의견을 남긴다.
//    임원마다 한 줄(마지막 판단)이 보이고, 고친 이력은 감사 기록으로 남는다.
//
// 대상 점포 판별(표시용): 로그인한 회원의 상인회 정회원·점포 신청 상호(site_access_requests, 본인 행만 읽힘)와
// 상인회 정회원 명단(원본 구글시트)에서 로그인 이름과 같은 성명의 상호를 모은 뒤, 문서의 대상 점포 이름·별칭과 맞춘다.
// 맞지 않으면 대상 표시만 빠지고 문서는 그대로 보인다(권한을 넓히지 않는다).
//
// API (BASE = /api/control/storage/google)
//   GET  {BASE}/cgma-library/mine                정회원·임원: 공유 문서 + 내 점포 대상 여부
//   GET  {BASE}/cgma-library/reviews             임원: 공유 문서별 임원 확인검토 현황
//   POST {BASE}/cgma-library/reviews/{docId}     임원: 내 확인검토 저장 {decision:'confirmed'|'needs_change', comment}
import { minutesSession } from './cgma-minutes-api.js';

export const CGMA_LIBRARY_PATH = '/cgma-library';
export const REVIEW_DECISIONS = Object.freeze(['confirmed', 'needs_change']);

// 공유 문서 등록부. 주소는 상인회 사이트 기준 경로(ekodi.kr 에서는 화면이 /cgma 를 앞에 붙인다).
export const CGMA_LIBRARY_DOCUMENTS = Object.freeze([
  Object.freeze({
    id:'dorim-storefront-2026-final',
    title:'국립목포대 도림캠퍼스 후문 상점간판 및 입면개선 사업 최종보고서',
    issuer:'국립목포대학교',
    issuedOn:'2026-12-15',
    category:'지원사업',
    summary:'공개모집으로 선정된 목대 후문 14개 점포의 간판·입면 개선 결과(2026년 8~11월). 디자인 콘셉트 「청계에서 펼쳐지는, 청춘 설계」, 점포별 시공 전·후 사진 수록.',
    pageUrl:'/projects/dorim-storefront-2026/',
    fileUrl:'/projects/dorim-storefront-2026/final-report-web.pdf',
    fileLabel:'최종보고서 전체(PDF 22쪽, 웹용 압축본)',
    review:true,
    beneficiaries:Object.freeze([
      { store:'만남게임랜드', anchor:'s01', aliases:['만남게임랜드', '만남게임'] },
      { store:'아트랜드', anchor:'s02', aliases:['아트랜드', 'artland'] },
      { store:'토스트굽는사람들', anchor:'s03-04', aliases:['토스트굽는사람들', '토스트생과일주스', '토스트앤생과일주스'] },
      { store:'일오삼(153)', anchor:'s03-04', aliases:['일오삼', '153'] },
      { store:'커피에빠지다', anchor:'s05-06', aliases:['커피에빠지다'] },
      { store:'동경야시장', anchor:'s05-06', aliases:['동경야시장'] },
      { store:'1ST퍼스트', anchor:'s07-08', aliases:['1st퍼스트', '1st헤어샵', '퍼스트헤어샵', '퍼스트헤어'] },
      { store:'고깃집', anchor:'s07-08', aliases:['고깃집', '고깃집국밥', '고깃집앤국밥'] },
      { store:'다마당구클럽·WITH포켓펍', anchor:'s09', aliases:['다마당구클럽', '다마당구', 'with포켓펍', '위드포켓펍'] },
      { store:'순이네밥상', anchor:'s10', aliases:['순이네밥상'] },
      { store:'풀코스', anchor:'s11', aliases:['풀코스'] },
      { store:'대패세끼', anchor:'s12', aliases:['대패세끼'] },
      { store:'목대부리또', anchor:'s13', aliases:['목대부리또', '부리또'] },
      { store:'대림식당', anchor:'s14', aliases:['대림식당'] },
    ].map(Object.freeze)),
  }),
]);

const LIMITS = Object.freeze({ comment:2000 });
// 상호 비교용: 공백·기호를 빼고 영문은 소문자로(한글·숫자·영문만 남긴다).
export const storeKey = value => String(value ?? '').toLowerCase().normalize('NFC').replace(/[^0-9a-z\uac00-\ud7a3]/g, '');

// 짧은 별칭(예: '153', '고깃집')은 상호와 똑같을 때만, 네 글자 이상 별칭은 상호 안에 들어 있어도 맞는 것으로 본다.
export function matchBeneficiaries(doc, storeNames = []) {
  const keys = [...new Set(storeNames.map(storeKey).filter(Boolean))];
  const out = [];
  for (const entry of doc.beneficiaries || []) {
    const hit = keys.find(key => entry.aliases.some(alias => { const a = storeKey(alias); return a && (key === a || (a.length >= 4 && key.includes(a))); }));
    if (hit) out.push({ store:entry.store, anchor:entry.anchor });
  }
  return out;
}

export function memberDocument(doc, myStores = []) {
  const mine = matchBeneficiaries(doc, myStores);
  return {
    id:doc.id, title:doc.title, issuer:doc.issuer, issuedOn:doc.issuedOn, category:doc.category, summary:doc.summary,
    pageUrl:doc.pageUrl, fileUrl:doc.fileUrl, fileLabel:doc.fileLabel, beneficiaryCount:(doc.beneficiaries || []).length,
    mine:mine.map(item => ({ store:item.store, pageUrl:`${doc.pageUrl}#${item.anchor}` })),
  };
}

const readySchemas = new WeakSet();
export async function ensureLibrarySchema(db) {
  if (readySchemas.has(db)) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_library_reviews (doc_id TEXT NOT NULL, reviewer_email TEXT NOT NULL, decision TEXT NOT NULL, comment TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(doc_id, reviewer_email))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_library_review_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, doc_id TEXT NOT NULL, reviewer_email TEXT NOT NULL, decision TEXT NOT NULL, comment TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`),
  ]);
  readySchemas.add(db);
}

// 내 상호 모으기: 실패해도 자료실은 열린다(대상 표시만 빠진다).
async function myStoreNames(request, env, deps) {
  if (deps.myStores) return deps.myStores(request, env);
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token.split('.').length !== 3 || !deps.supabaseJson) return [];
  const names = [];
  const [requests, user] = await Promise.all([
    deps.supabaseJson('/rest/v1/site_access_requests?select=business_name,status&site_key=eq.cgma&business_name=not.is.null&limit=20', token, env).catch(() => []),
    deps.supabaseJson('/auth/v1/user', token, env).catch(() => null),
  ]);
  for (const row of Array.isArray(requests) ? requests : []) if (row?.business_name && row.status !== 'rejected') names.push(String(row.business_name));
  const person = String(user?.user_metadata?.full_name || user?.user_metadata?.name || '').replace(/\s+/g, '');
  if (person && deps.rosterMembers) {
    try {
      const members = await deps.rosterMembers(env);
      for (const m of members || []) if (String(m?.name || '').replace(/\s+/g, '') === person && m.store) names.push(String(m.store));
    } catch (error) { console.warn('CGMA library roster lookup skipped', error?.message || error); }
  }
  return [...new Set(names)];
}

export async function handleCgmaLibrary(request, env, deps) {
  const url = new URL(request.url);
  const root = `${deps.base}${CGMA_LIBRARY_PATH}`;
  if (url.pathname !== root && !url.pathname.startsWith(`${root}/`)) return null;
  const reply = (data, status = 200) => { const response = deps.json(data, status); response.headers.set('cache-control', 'no-store'); return response; };
  const auth = await (deps.session || minutesSession)(request, env, deps);
  if (!auth.session) return auth.response;
  const { session } = auth;
  const sub = url.pathname.slice(root.length) || '/';
  try {
    if (sub === '/mine' && request.method === 'GET') {
      const stores = await myStoreNames(request, env, deps).catch(() => []);
      const documents = CGMA_LIBRARY_DOCUMENTS.map(doc => memberDocument(doc, stores));
      return reply({ ok:true, officer:session.officer, documents, beneficiary:documents.some(doc => doc.mine.length > 0) });
    }
    if (!session.officer) return reply({ error:'임원만 공유 문서를 검토할 수 있습니다.', code:'CGMA_LIBRARY_OFFICER_REQUIRED' }, 403);
    const db = env.DB;
    if (!db) return reply({ error:'검토 기록 저장소를 사용할 수 없습니다.', code:'CGMA_LIBRARY_DB_UNAVAILABLE' }, 503);
    await ensureLibrarySchema(db);
    const reviewable = CGMA_LIBRARY_DOCUMENTS.filter(doc => doc.review);
    if (sub === '/reviews' && request.method === 'GET') {
      const rows = await db.prepare(`SELECT doc_id,reviewer_email,decision,comment,updated_at FROM cgma_library_reviews ORDER BY updated_at DESC`).all();
      const byDoc = new Map();
      for (const r of rows.results || []) { if (!byDoc.has(r.doc_id)) byDoc.set(r.doc_id, []); byDoc.get(r.doc_id).push({ reviewer:r.reviewer_email, decision:r.decision, comment:r.comment, updatedAt:r.updated_at, mine:r.reviewer_email === session.email }); }
      const documents = reviewable.map(doc => ({ ...memberDocument(doc), stores:doc.beneficiaries.map(b => b.store), reviews:byDoc.get(doc.id) || [] }));
      return reply({ ok:true, me:session.email, decisions:REVIEW_DECISIONS, documents });
    }
    const match = sub.match(/^\/reviews\/([a-z0-9-]{3,80})$/);
    if (match && request.method === 'POST') {
      const doc = reviewable.find(item => item.id === match[1]);
      if (!doc) return reply({ error:'검토할 문서를 찾을 수 없습니다.', code:'CGMA_LIBRARY_NOT_FOUND' }, 404);
      const body = await request.json().catch(() => ({}));
      const decision = REVIEW_DECISIONS.includes(body?.decision) ? body.decision : '';
      if (!decision) return reply({ error:'「확인 완료」 또는 「보완 필요」를 골라 주세요.', code:'CGMA_LIBRARY_DECISION_REQUIRED' }, 400);
      const comment = String(body?.comment ?? '').replace(/\r\n?/g, '\n').trim().slice(0, LIMITS.comment);
      if (decision === 'needs_change' && !comment) return reply({ error:'보완이 필요한 내용을 적어 주세요.', code:'CGMA_LIBRARY_COMMENT_REQUIRED' }, 400);
      const now = (deps.now || (() => new Date().toISOString()))();
      await db.batch([
        db.prepare(`INSERT INTO cgma_library_reviews(doc_id,reviewer_email,decision,comment,created_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(doc_id,reviewer_email) DO UPDATE SET decision=excluded.decision, comment=excluded.comment, updated_at=excluded.updated_at`).bind(doc.id, session.email, decision, comment, now, now),
        db.prepare(`INSERT INTO cgma_library_review_audit(doc_id,reviewer_email,decision,comment,created_at) VALUES(?,?,?,?,?)`).bind(doc.id, session.email, decision, comment, now),
      ]);
      return reply({ ok:true, review:{ reviewer:session.email, decision, comment, updatedAt:now, mine:true } });
    }
    return reply({ error:'지원하지 않는 요청입니다.', code:'CGMA_LIBRARY_METHOD' }, 405);
  } catch (error) {
    console.error('CGMA library failed', error);
    return reply({ error:'자료실을 처리하지 못했습니다.', code:'CGMA_LIBRARY_FAILED' }, 500);
  }
}
