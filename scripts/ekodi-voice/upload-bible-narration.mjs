// BIBLE-NARRATION-KRV-001: 녹음한 장별 음원과 절 시작 시각을 R2에 올린다.
// 모든 버킷의 합이 무료 저장량(10GB) 안에 머물 때만 올린다. 음원을 먼저, 목록(json)을 나중에 올려
// 목록이 보이면 음원도 반드시 있게 한다.
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const BUCKET = 'ekodi-storage';
export const PREFIX = '_bible/narration/krv/v1';
export const STORAGE_CEILING = 9 * 1000 ** 3;

export function uploadPlan(names) {
  return names.filter(name => /^(male|female)\/[A-Z0-9]{3}\/\d{1,3}\.(mp3|json)$/.test(name))
    .sort((a, b) => Number(a.endsWith('.json')) - Number(b.endsWith('.json')) || a.localeCompare(b));
}

async function main(root) {
  const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
  if (!token || !account) throw new Error('missing_cloudflare_credentials');
  const api = `https://api.cloudflare.com/client/v4/accounts/${account}/r2`;
  const headers = { authorization: `Bearer ${token}` };
  const get = async path => { const r = await fetch(api + path, { headers }); if (!r.ok) throw new Error(`r2_read_failed:${path}:${r.status}`); return (await r.json()).result; };
  let used = 0;
  for (const { name } of (await get('/buckets')).buckets) {
    const usage = await get(`/buckets/${name}/usage`);
    used += Number(usage.payloadSize || 0) + Number(usage.metadataSize || 0);
  }
  const files = uploadPlan(readdirSync(root, { recursive: true }).map(f => String(f).replaceAll('\\', '/')));
  const adding = files.reduce((sum, f) => sum + readFileSync(`${root}/${f}`).length, 0);
  console.log(`R2 사용 ${(used / 1e9).toFixed(2)}GB · 추가 ${(adding / 1e6).toFixed(0)}MB · 파일 ${files.length}개`);
  if (!files.length) throw new Error('nothing_to_upload');
  if (used + adding > STORAGE_CEILING) throw new Error('free_storage_ceiling_reached');
  for (const file of files) {
    for (let attempt = 1; ; attempt += 1) {
      const response = await fetch(`${api}/buckets/${BUCKET}/objects/${PREFIX}/${file}`, {
        method: 'PUT', body: readFileSync(`${root}/${file}`),
        headers: { ...headers, 'content-type': file.endsWith('.mp3') ? 'audio/mpeg' : 'application/json; charset=utf-8' },
      }).catch(error => ({ ok: false, status: error.message }));
      if (response.ok) break;
      if (attempt === 5) throw new Error(`upload_failed:${file}:${response.status}`);
      await new Promise(done => setTimeout(done, attempt * 3000));
    }
  }
  console.log('저장 완료');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
