import { canonicalDriveStatus, upsertCanonicalGoogleDoc, exportCanonicalGoogleDoc, ensureCanonicalGoogleDoc, deleteCanonicalDriveFile, readCanonicalDriveFile, readCanonicalDriveMetadata, verifyCanonicalBackupDriveAcl, writeCanonicalDriveFile, writeCanonicalDriveStream } from './canonical-drive-writer.js';

const STORAGE_PREFIX = '/api/storage/v1';
// The storage control plane is reached privately through the STORAGE service
// binding when present, otherwise through its canonical apex path.
const STORAGE_CONTROL_ORIGIN = 'https://ekodi.kr/storage';
const STORAGE_INTERNAL_ORIGIN = 'https://storage.internal';
const MAX_INLINE_BYTES = 50 * 1024 * 1024;
const RETENTION_CLASSES = new Set(['temporary', 'operational', 'business_record', 'permanent']);
const encoder = new TextEncoder();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

function constantTimeEqual(a, b) {
  const aa = encoder.encode(String(a || ''));
  const bb = encoder.encode(String(b || ''));
  if (aa.length !== bb.length || aa.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < aa.length; i += 1) diff |= aa[i] ^ bb[i];
  return diff === 0;
}

function sharedKeyAuthorized(request,env) {
  const expected=String(env.EKODI_STORAGE_GATEWAY_KEY||'').trim();
  const supplied=String(request.headers.get('x-ekodi-storage-key')||'').trim();
  return expected && constantTimeEqual(expected,supplied);
}
function authorized(request, env) {
  // Only canonical Storage Worker may trust the private service-binding
  // virtual host. Its public API proxy must independently require a key.
  if(new URL(request.url).hostname==='storage.internal')return true;
  return sharedKeyAuthorized(request,env);
}

function localCanonicalRuntime(env) {
  return Boolean(env.DB && env.STORAGE_CREDENTIAL_KEY && env.GOOGLE_DRIVE_CLIENT_SECRET);
}

function storageControlFetch(env, pathAndSearch, init) {
  if (env?.STORAGE?.fetch) return env.STORAGE.fetch(new Request(`${STORAGE_INTERNAL_ORIGIN}${pathAndSearch}`, init));
  return fetch(`${STORAGE_CONTROL_ORIGIN}${pathAndSearch}`, init);
}

async function proxyToStorageControl(request, env) {
  const source = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete('host');
  const init = { method: request.method, headers, redirect: 'manual' };
  if (!['GET', 'HEAD'].includes(request.method)) init.body = await request.clone().arrayBuffer();
  const response = await storageControlFetch(env, source.pathname + source.search, init);
  return new Response(response.body, { status: response.status, headers: response.headers });
}

function validateRecord(body) {
  if (!body || typeof body !== 'object') throw new Error('STORAGE_INVALID_BODY');
  for (const key of ['spaceId', 'serviceId', 'recordType', 'createdBy', 'retentionClass']) {
    if (!String(body[key] || '').trim()) throw new Error(`STORAGE_MISSING_${key.toUpperCase()}`);
  }
  if (!RETENTION_CLASSES.has(String(body.retentionClass))) throw new Error('STORAGE_INVALID_RETENTION');
}

function decodeBody(body) {
  if (typeof body.contentText === 'string') {
    const bytes = encoder.encode(body.contentText);
    if (bytes.byteLength > MAX_INLINE_BYTES) throw new Error('STORAGE_PAYLOAD_TOO_LARGE');
    return bytes;
  }
  if (typeof body.contentBase64 === 'string') {
    const binary = atob(body.contentBase64);
    if (binary.length > MAX_INLINE_BYTES) throw new Error('STORAGE_PAYLOAD_TOO_LARGE');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  throw new Error('STORAGE_CONTENT_REQUIRED');
}

async function audit(env, record, requestId, result, status) {
  if (!env.DB) return;
  await env.DB.prepare(`INSERT INTO storage_audit_logs
    (request_id, space_id, service_id, storage_route, record_type, retention_class, source_module_id, drive_file_id, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(
      String(requestId || crypto.randomUUID()),
      String(record.spaceId || ''),
      String(record.serviceId || ''),
      String(record.storageRoute || ''),
      String(record.recordType || ''),
      String(record.retentionClass || ''),
      String(record.sourceModuleId || ''),
      String(result?.id || ''),
      status,
      new Date().toISOString(),
    ).run();
}

function errorStatus(message) {
  if (message.includes('PAYLOAD_TOO_LARGE')) return 413;
  if (message.includes('ROUTE_REQUIRED') || message.includes('MISSING') || message.includes('REQUIRED') || message.includes('INVALID')) return 400;
  if (message.includes('NOT_READY') || message.includes('DB_MISSING') || message.includes('CREDENTIAL_KEY_MISSING')) return 503;
  if (message.includes('DRIVE_MISMATCH')) return 409;
  return 502;
}

async function storeViaControlPlane(env, record, requestId) {
  const key = String(env.EKODI_STORAGE_GATEWAY_KEY || '').trim();
  if (!key) throw new Error('STORAGE_GATEWAY_KEY_MISSING');
  const response = await storageControlFetch(env, `${STORAGE_PREFIX}/records`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-ekodi-storage-key': key,
      'x-request-id': requestId,
    },
    body: JSON.stringify(record),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.code || `STORAGE_CONTROL_HTTP_${response.status}`);
  return payload;
}

export async function storeEkodiDurableRecord(env, record = {}, options = {}) {
  validateRecord(record);
  const requestId = String(options.requestId || crypto.randomUUID());
  if (!localCanonicalRuntime(env)) return storeViaControlPlane(env, record, requestId);

  const bytes = decodeBody(record);
  let result = null;
  try {
    // Prefer the existing resumable Drive writer for encrypted archives above
    // 4 MiB; preserve the canonical Storage gateway and audit boundaries.
    const upload = {
      storageRoute: record.storageRoute,
      serviceId: record.serviceId,
      title: record.title || `${record.recordType}-${new Date().toISOString()}.json`,
      mimeType: record.mimeType || 'application/octet-stream',
      bytes,
      spaceId: record.spaceId,
      recordType: record.recordType,
      createdBy: record.createdBy,
      retentionClass: record.retentionClass,
      sourceModuleId: record.sourceModuleId || 'ekodi',
      subfolderPath: record.subfolderPath || '',
    };
    result = bytes.byteLength > 4 * 1024 * 1024
      ? await writeCanonicalDriveStream(env, { ...upload, body: bytes, size: bytes.byteLength })
      : await writeCanonicalDriveFile(env, { ...upload, bytes });
    await audit(env, { ...record, storageRoute: result.storageRoute }, requestId, result, 'stored');
    return {
      ok: true,
      requestId,
      systemOfRecord: 'google_workspace_shared_drive',
      driveName: result.canonicalDriveName || 'EKODI',
      file: result,
    };
  } catch (error) {
    await audit(env, record, requestId, result, 'failed').catch(() => {});
    throw error;
  }
}


function archiveRecord(body = {}) {
  validateRecord(body);
  const key = String(body.r2Key || '').trim();
  if (!key || key.startsWith('/') || key.includes('..') || key.includes('\\')) throw new Error('STORAGE_INVALID_R2_KEY');
  return { ...body, r2Key:key };
}

async function archiveR2ToCanonicalDrive(env, body = {}, requestId = crypto.randomUUID()) {
  if (!env.R2_BUCKET) throw new Error('STORAGE_R2_NOT_READY');
  const record = archiveRecord(body);
  const object = await env.R2_BUCKET.get(record.r2Key);
  if (!object?.body) throw new Error('STORAGE_R2_OBJECT_NOT_FOUND');
  let result = null;
  try {
    result = await writeCanonicalDriveStream(env, {
      storageRoute:record.storageRoute,
      serviceId:record.serviceId,
      title:record.title || record.r2Key.split('/').pop() || 'recording.webm',
      mimeType:record.mimeType || object.httpMetadata?.contentType || 'video/webm',
      body:object.body,
      size:object.size,
      spaceId:record.spaceId,
      recordType:record.recordType,
      createdBy:record.createdBy,
      retentionClass:record.retentionClass,
      sourceModuleId:record.sourceModuleId || 'ekodi-live',
      subfolderPath:record.subfolderPath || '',
    });
    await audit(env,{...record,storageRoute:result.storageRoute},requestId,result,'stored');
    return {ok:true,requestId,systemOfRecord:'google_workspace_shared_drive',driveName:result.canonicalDriveName||'EKODI',source:{provider:'r2',key:record.r2Key,size:object.size},file:result};
  } catch (error) {
    await audit(env,record,requestId,result,'failed').catch(()=>{});
    throw error;
  }
}

export async function handleStorageGateway(request, env = {}) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(STORAGE_PREFIX)) return null;

  // The public API Worker has no Google credential material and proxies into
  // a privileged Storage service binding. Authorize at THIS public boundary
  // before dispatch: the internal binding intentionally trusts service callers.
  if (!localCanonicalRuntime(env)) {
    const publicHealth=request.method==='GET' && url.pathname===`${STORAGE_PREFIX}/health`;
    if (!publicHealth && !sharedKeyAuthorized(request,env)) {
      return json({error:'Storage Gateway 인증이 필요합니다.',code:'STORAGE_UNAUTHORIZED'},401);
    }
    return proxyToStorageControl(request,env);
  }

  if (request.method === 'GET' && url.pathname === `${STORAGE_PREFIX}/health`) {
    const status = await canonicalDriveStatus(env);
    return json({
      ok: true,
      version: '1.1.0',
      service: 'ekodi-storage-control',
      canonicalStore: 'google_workspace_shared_drive',
      driveName: 'EKODI',
      canonicalDriveReady: status.ready,
      routeSummary: status.routes || [],
      directExternalDriveAccess: false,
    });
  }

  if (!authorized(request, env)) return json({ error: 'Storage Gateway 인증이 필요합니다.', code: 'STORAGE_UNAUTHORIZED' }, 401);

  if (request.method === 'GET' && url.pathname === `${STORAGE_PREFIX}/policy`) {
    return json({
      version: '1.0.0',
      canonicalStore: 'google_workspace_shared_drive',
      canonicalControlPlane: 'ekodi.kr/storage',
      credentialsSource: 'encrypted_storage_connections',
      routeSource: 'storage_routes',
      operationalStore: 'd1_or_supabase',
      deliveryStore: 'cloudflare_r2',
      directExternalDriveAccess: false,
    });
  }

  if (request.method === 'POST' && url.pathname === `${STORAGE_PREFIX}/archive-r2`) {
    let body;
    try { body = await request.json(); }
    catch { return json({ error:'JSON 요청이 필요합니다.', code:'STORAGE_INVALID_JSON' },400); }
    try {
      const result = await archiveR2ToCanonicalDrive(env,body,request.headers.get('x-request-id') || crypto.randomUUID());
      return json(result,201);
    } catch (error) {
      console.error('Storage R2 archive error',error);
      const message=String(error?.message || 'STORAGE_ARCHIVE_ERROR');
      return json({ error:'R2 녹화본을 공유드라이브로 보관하지 못했습니다.', code:message.split(':')[0] },errorStatus(message));
    }
  }

  // Owner backup privacy gate: only the existing server-to-server key may
  // request a read-only inherited-membership audit. Never expose identities.
  if(request.method==='GET'&&url.pathname===`${STORAGE_PREFIX}/backup-acl`){
    try{
      return json(await verifyCanonicalBackupDriveAcl(env));
    }catch(error){
      const code=String(error?.message||'CANONICAL_BACKUP_ACL_UNVERIFIED').split(':')[0];
      return json({ok:false,status:'access_not_verified',code},errorStatus(code));
    }
  }

  // Same server-only storage credential as /files/:id. Return factual Google
  // metadata (drive, parent, size), not any caller-supplied receipt assertion.
  if (request.method === 'GET' && url.pathname.startsWith(`${STORAGE_PREFIX}/file-provenance/`)) {
    try {
      const fileId=decodeURIComponent(url.pathname.slice(`${STORAGE_PREFIX}/file-provenance/`.length));
      return json({ok:true,...await readCanonicalDriveMetadata(env,fileId)});
    } catch (error) {
      const message=String(error?.message||'STORAGE_FILE_PROVENANCE_ERROR');
      return json({error:'공유드라이브 파일의 위치를 검증하지 못했습니다.',code:message.split(':')[0]},errorStatus(message));
    }
  }

  if (request.method === 'GET' && url.pathname.startsWith(`${STORAGE_PREFIX}/files/`)) {
    const fileId=decodeURIComponent(url.pathname.slice(`${STORAGE_PREFIX}/files/`.length));
    try {
      const result=await readCanonicalDriveFile(env,fileId);
      return new Response(result.body,{status:200,headers:{'content-type':result.mimeType||'application/octet-stream','cache-control':'private, max-age=300','x-content-type-options':'nosniff'}});
    } catch (error) {
      const message=String(error?.message||'STORAGE_FILE_READ_ERROR');
      return json({error:'공유드라이브 파일을 읽지 못했습니다.',code:message.split(':')[0]},errorStatus(message));
    }
  }

  if (request.method === 'POST' && url.pathname === `${STORAGE_PREFIX}/delete-file`) {
    let body;
    try { body = await request.json(); }
    catch { return json({ error:'JSON 요청이 필요합니다.', code:'STORAGE_INVALID_JSON' },400); }
    try {
      return json(await deleteCanonicalDriveFile(env,String(body?.fileId || '')),200);
    } catch (error) {
      const message=String(error?.message || 'STORAGE_DELETE_ERROR');
      return json({ error:'공유드라이브 파일 삭제에 실패했습니다.', code:message.split(':')[0] },errorStatus(message));
    }
  }

  if (request.method === 'POST' && (url.pathname === `${STORAGE_PREFIX}/docs/upsert` || url.pathname === `${STORAGE_PREFIX}/docs/export` || url.pathname === `${STORAGE_PREFIX}/docs/ensure`)) {
    let body;
    try { body = await request.json(); }
    catch { return json({ error: 'JSON 요청이 필요합니다.', code: 'STORAGE_INVALID_JSON' }, 400); }
    try {
      const result = url.pathname.endsWith('/upsert')
        ? await upsertCanonicalGoogleDoc(env, { storageRoute: body?.storageRoute, title: body?.title, text: body?.text, fileId: body?.fileId, recordType: body?.recordType, sourceModuleId: body?.sourceModuleId, subfolderPath: body?.subfolderPath })
        : url.pathname.endsWith('/ensure')
          ? await ensureCanonicalGoogleDoc(env, { storageRoute: body?.storageRoute, title: body?.title, text: body?.text, recordType: body?.recordType, sourceModuleId: body?.sourceModuleId, subfolderPath: body?.subfolderPath })
          : await exportCanonicalGoogleDoc(env, body?.fileId);
      return json({ ok: true, ...result }, 200);
    } catch (error) {
      const message = String(error?.message || 'STORAGE_ERROR');
      return json({ error: '구글문서 연동에 실패했습니다.', code: message.split(':')[0] }, errorStatus(message));
    }
  }
  if (request.method === 'POST' && url.pathname === `${STORAGE_PREFIX}/records`) {
    let body;
    try { body = await request.json(); }
    catch { return json({ error: 'JSON 요청이 필요합니다.', code: 'STORAGE_INVALID_JSON' }, 400); }
    try {
      const result = await storeEkodiDurableRecord(env, body, { requestId: request.headers.get('x-request-id') || undefined });
      return json(result, 201);
    } catch (error) {
      console.error('Storage Gateway error', error);
      const message = String(error?.message || 'STORAGE_ERROR');
      return json({ error: '공유드라이브 저장 처리에 실패했습니다.', code: message.split(':')[0] }, errorStatus(message));
    }
  }

  return json({ error: 'Storage Gateway endpoint not found', code: 'STORAGE_NOT_FOUND' }, 404);
}

export const STORAGE_GATEWAY_CONTRACT = Object.freeze({
  version: '1.0.0',
  prefix: STORAGE_PREFIX,
  canonicalStore: 'google_workspace_shared_drive',
  canonicalControlPlane: 'ekodi.kr/storage',
  credentialsSource: 'encrypted_storage_connections',
  routeSource: 'storage_routes',
  driveName: 'EKODI',
  maxInlineBytes: MAX_INLINE_BYTES,
  directExternalDriveAccess: false,
});
