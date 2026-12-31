// LEDGER-EVIDENCE-001 (2026-12-26 소유자 지시): 수입·지출 내역마다 증빙 이미지(영수증·이체확인·계산서 사진)를 붙이는 공통 모듈.
// - 이미지는 비공개 R2, 목록은 D1(ledger_evidence)에 둔다. 공개 원장·공개 화면에는 이미지도 목록도 내보내지 않는다.
// - 권한 확인은 부르는 쪽(원장별 관리자 세션)이 먼저 한다. scope는 기관별 원장 키이며 다른 기관의 증빙은 읽히지 않는다.
// - 삭제하면 이미지는 지우고, 누가 언제 올리고 지웠는지만 남긴다.
export const EVIDENCE_MAX_FILES = 10;
// 가장자리 보안의 본문 한도(2MB) 안에 들도록 화면이 줄여서 보낸다.
export const EVIDENCE_MAX_BYTES = 1_900_000;
const EXTENSIONS = Object.freeze({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' });
// 같은 데이터베이스에서 목록을 함께 읽는 모듈도 쓴다.
export const EVIDENCE_SCHEMA = Object.freeze([
  `CREATE TABLE IF NOT EXISTS ledger_evidence (id TEXT PRIMARY KEY, scope TEXT NOT NULL, entry_id TEXT NOT NULL, r2_key TEXT NOT NULL, content_type TEXT NOT NULL, size INTEGER NOT NULL DEFAULT 0, uploaded_by TEXT NOT NULL, uploaded_at TEXT NOT NULL, deleted_by TEXT, deleted_at TEXT)`,
  `CREATE INDEX IF NOT EXISTS ledger_evidence_entry ON ledger_evidence(scope, entry_id, uploaded_at)`,
]);
const readySchemas = new WeakSet();
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });

async function ensureSchema(db) {
  if (readySchemas.has(db)) return;
  await db.batch(EVIDENCE_SCHEMA.map(q => db.prepare(q)));
  readySchemas.add(db);
}
const requireStore = store => {
  if (!store?.db || !store?.bucket) throw fail(503, 'EVIDENCE_STORAGE_UNAVAILABLE', '증빙 저장소를 사용할 수 없습니다. 잠시 뒤 다시 시도해 주세요.');
};

// 파일 이름이나 보낸 형식이 아니라 실제 내용의 머리 바이트로 이미지인지 확인한다.
export function sniffImageType(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const at = (i, ...v) => v.every((x, n) => b[i + n] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  return '';
}
export function checkEvidenceImage(bytes) {
  if (!bytes?.byteLength) throw fail(422, 'EVIDENCE_EMPTY', '올릴 이미지를 선택해 주세요.');
  if (bytes.byteLength > EVIDENCE_MAX_BYTES) throw fail(422, 'EVIDENCE_TOO_LARGE', '이미지가 너무 큽니다. 1.9MB 이하로 줄여 올려 주세요.');
  const type = sniffImageType(bytes);
  if (!type) throw fail(422, 'EVIDENCE_NOT_IMAGE', 'JPG·PNG·WEBP 이미지만 올릴 수 있습니다.');
  return type;
}

export async function listEvidence(store, scope, entryId = '') {
  requireStore(store);
  await ensureSchema(store.db);
  const statement = entryId
    ? store.db.prepare(`SELECT id,entry_id,uploaded_at FROM ledger_evidence WHERE scope=? AND entry_id=? AND deleted_at IS NULL ORDER BY uploaded_at,id`).bind(scope, entryId)
    : store.db.prepare(`SELECT id,entry_id,uploaded_at FROM ledger_evidence WHERE scope=? AND deleted_at IS NULL ORDER BY uploaded_at,id`).bind(scope);
  const out = {};
  for (const row of (await statement.all()).results || []) (out[row.entry_id] ||= []).push({ id: row.id, uploadedAt: row.uploaded_at });
  return out;
}

// 여러 내역의 증빙을 한 번에 읽는다(D1 한 질의의 값 수 한도 때문에 나눠 읽는다).
export async function listEvidenceForEntries(store, scope, entryIds) {
  requireStore(store);
  await ensureSchema(store.db);
  const ids = [...new Set(entryIds.map(String))], out = {};
  for (let i = 0; i < ids.length; i += 90) {
    const part = ids.slice(i, i + 90);
    const rows = await store.db.prepare(`SELECT id,entry_id,uploaded_at FROM ledger_evidence WHERE scope=? AND entry_id IN (${part.map(() => '?').join(',')}) AND deleted_at IS NULL ORDER BY uploaded_at,id`).bind(scope, ...part).all();
    for (const row of rows.results || []) (out[row.entry_id] ||= []).push({ id: row.id, uploadedAt: row.uploaded_at });
  }
  return out;
}

export async function assertEvidenceRoom(store, scope, entryId) {
  const have = entryId ? ((await listEvidence(store, scope, entryId))[entryId] || []).length : 0;
  if (have >= EVIDENCE_MAX_FILES) throw fail(422, 'EVIDENCE_LIMIT', `증빙은 한 내역에 ${EVIDENCE_MAX_FILES}장까지 올릴 수 있습니다.`);
}

export async function addEvidence(store, { scope, entryId, bytes, actor }) {
  requireStore(store);
  const type = checkEvidenceImage(bytes);
  await ensureSchema(store.db);
  await assertEvidenceRoom(store, scope, entryId);
  const id = crypto.randomUUID(), uploadedAt = new Date().toISOString();
  const key = `ledger-evidence/${scope}/${encodeURIComponent(entryId)}/${id}.${EXTENSIONS[type]}`;
  await store.bucket.put(key, bytes, { httpMetadata: { contentType: type } });
  try {
    await store.db.prepare(`INSERT INTO ledger_evidence(id,scope,entry_id,r2_key,content_type,size,uploaded_by,uploaded_at) VALUES(?,?,?,?,?,?,?,?)`)
      .bind(id, scope, entryId, key, type, bytes.byteLength, actor, uploadedAt).run();
  } catch (error) {
    await store.bucket.delete(key).catch(() => {});
    throw error;
  }
  return { id, uploadedAt };
}

async function evidenceRow(store, scope, id, entryId = '') {
  requireStore(store);
  await ensureSchema(store.db);
  const row = await store.db.prepare(`SELECT id,entry_id,r2_key,content_type FROM ledger_evidence WHERE id=? AND scope=? AND deleted_at IS NULL`).bind(id, scope).first();
  if (!row || (entryId && row.entry_id !== entryId)) throw fail(404, 'EVIDENCE_NOT_FOUND', '증빙 이미지를 찾을 수 없습니다.');
  return row;
}
export async function evidenceImageResponse(store, { scope, id, entryId }) {
  const row = await evidenceRow(store, scope, id, entryId);
  const object = await store.bucket.get(row.r2_key);
  if (!object) throw fail(404, 'EVIDENCE_NOT_FOUND', '증빙 이미지를 찾을 수 없습니다.');
  return new Response(object.body, { headers: { 'content-type': row.content_type, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' } });
}
export async function removeEvidence(store, { scope, id, entryId, actor }) {
  const row = await evidenceRow(store, scope, id, entryId);
  await store.bucket.delete(row.r2_key);
  await store.db.prepare(`UPDATE ledger_evidence SET deleted_by=?,deleted_at=? WHERE id=? AND scope=?`).bind(actor, new Date().toISOString(), id, scope).run();
  return { id, entryId: row.entry_id };
}
