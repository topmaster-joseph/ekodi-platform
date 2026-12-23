#!/usr/bin/env node
// EKODI-MAIL-SUBDOMAIN-RETIRE-001 (2026-12-23) — 옛 메일 하위도메인 은퇴 전 **읽기 전용** 확인.
//
// 소유자 결정(2026-12-23): 하위도메인은 쓰지 않는다(헌법 zeroSubdomain). mail.ekodi.kr 정리에 한해
// zero-subdomain 가드 예외를 승인하고 "읽기 전용 확인부터" 진행하라고 지시했다. 이 파일만 가드의
// ignoredFiles 에 올린다 — 앞선 api 하위도메인 은퇴 마이그레이션과 같은 방식이다.
//
// 이 스크립트는 Cloudflare 에 GET 만 보낸다. 지우거나 바꾸는 호출은 없다.
// 보고 내용: Worker 도메인 연결, 이 이름의 DNS 기록 종류(내용·IP 제외), 메일 수신(MX)이 이 이름을
// 가리키는지(개수만), 이 이름의 Worker 라우트. 결과는 다음 단계(정식 은퇴 절차)를 정하는 근거다.

export const LEGACY_MAIL_HOST = 'mail.ekodi.kr';

const api = 'https://api.cloudflare.com/client/v4';

async function getJson(path, token) {
  const response = await fetch(`${api}${path}`, { method: 'GET', headers: { authorization: `Bearer ${token}` } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false) throw new Error(`GET ${path.split('?')[0]} failed: ${response.status}`);
  return body.result || [];
}

export function summarize({ host = LEGACY_MAIL_HOST, workerDomains = [], dnsRecords = [], mxRecords = [], routes = [] } = {}) {
  const attached = workerDomains.filter((d) => d.hostname === host).map((d) => ({ service: d.service, environment: d.environment }));
  const dns = dnsRecords.filter((r) => r.name === host).map((r) => ({ type: r.type, proxied: Boolean(r.proxied) }));
  const mxToHost = mxRecords.filter((r) => String(r.content || '').toLowerCase() === host).length;
  const hostRoutes = routes.filter((r) => String(r.pattern || '').toLowerCase().startsWith(host)).map((r) => ({ pattern: r.pattern, script: r.script }));
  const webOnlyTypes = new Set(['A', 'AAAA', 'CNAME']);
  const safeToRetireDns = mxToHost === 0 && dns.every((r) => webOnlyTypes.has(r.type));
  return { host, workerDomainAttachments: attached, dnsRecords: dns, mxTotal: mxRecords.length, mxPointingAtHost: mxToHost, workerRoutes: hostRoutes, safeToRetireDns };
}

async function main() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const zone = process.env.ZONE_ID;
  if (!token || !account || !zone) throw new Error('CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID, ZONE_ID are required');
  const host = LEGACY_MAIL_HOST;
  const [workerDomains, dnsRecords, mxRecords, routes] = await Promise.all([
    getJson(`/accounts/${account}/workers/domains`, token),
    getJson(`/zones/${zone}/dns_records?name=${encodeURIComponent(host)}&per_page=100`, token),
    getJson(`/zones/${zone}/dns_records?type=MX&per_page=100`, token),
    getJson(`/zones/${zone}/workers/routes`, token),
  ]);
  console.log(`EKODI_MAIL_HOST_INSPECT ${JSON.stringify(summarize({ host, workerDomains, dnsRecords, mxRecords, routes }))}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => { console.error(error.message); process.exit(1); });
}
