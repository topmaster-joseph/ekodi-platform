// EKODI-SUBDOMAIN-GUARD-LIB: zero-subdomain 가드의 순수 판정부.
//
// 가드 본체는 실행되는 스크립트라, import 하면 검사가 돌고 위반이 있으면
// process.exit(1) 로 부르는 쪽까지 죽는다 — 시험이 가드를 import 하면 그
// 위반 하나가 전체 시험 실행기를 멈춘다. 그래서 판정만 여기로 떼어 둔다.

export const ignoredFiles = new Set([
  'scripts/zero-subdomain-guard.mjs',
  'scripts/zero-subdomain-guard-lib.mjs',
  'supabase/migrations/20260920154500_retire_api_subdomain_mcp_resource.sql',
  // 2026-12-23 최고관리자 승인: 옛 메일 하위도메인 은퇴 전 읽기 전용 확인(GET 만). 은퇴 근거 수집 전용.
  'scripts/retire-mail-host-inspect.mjs',
]);

export const hostPattern = /(?<!@)\b(?:[a-z0-9-]+\.)+ekodi\.kr\b|\*\.ekodi\.kr\b/ig;

// `git status --porcelain` 한 줄은 상태 두 글자 + 공백 + 경로다. 전체를 trim()
// 하면 첫 줄의 앞 공백이 지워져 경로 첫 글자가 잘린다 — 2026-12-13 실제로 그렇게
// 'scripts/...' 가 'cripts/...' 로 보고됐다. 줄 단위로만 다룬다.
export function porcelainPaths(statusText) {
  return String(statusText ?? '')
    .split('\n')
    // 길이로 거르지 않는다: 경로가 없는 줄은 slice 후 빈 문자열이 되어
    // 아래 filter(Boolean) 이 거른다. 길이 검사를 따로 두면 실패할 수 없는
    // 보호가 되어 보호처럼 보이기만 한다.
    .map(line => {
      const path = line.slice(3).trim();
      // 이름이 바뀐 항목은 'R  old -> new' 로 나온다. 새 이름을 쓴다.
      const arrow = path.indexOf(' -> ');
      return arrow >= 0 ? path.slice(arrow + 4).trim() : path;
    })
    .map(path => path.replace(/^"(.*)"$/, '$1'))
    .filter(Boolean);
}

// 한 diff 안에서 파일별로 늘어난 호스트 참조를 센다. 커밋된 변경과
// 커밋되지 않은 변경에 같은 규칙을 적용하기 위해 꺼내 둔다.
export function newSubdomainReferences(diffText) {
  const removedHosts = new Map();
  const addedHosts = new Map();
  let currentFile = '';
  const countHost = (bucket, file, host) => {
    const key = `${file}\0${host.toLowerCase()}`;
    bucket.set(key, (bucket.get(key) || 0) + 1);
  };
  for (const line of String(diffText ?? '').split('\n')) {
    if (line.startsWith('+++ b/')) { currentFile = line.slice(6); continue; }
    if (!currentFile || ignoredFiles.has(currentFile) || line.startsWith('+++') || line.startsWith('---')) continue;
    const sign = line[0];
    if (sign !== '+' && sign !== '-') continue;
    const matches = [...line.slice(1).matchAll(hostPattern)].map(match => match[0]);
    for (const host of matches) countHost(sign === '+' ? addedHosts : removedHosts, currentFile, host);
  }
  const found = [];
  for (const [key, count] of addedHosts) {
    if (count <= (removedHosts.get(key) || 0)) continue;
    const [file, host] = key.split('\0');
    found.push({ file, host });
  }
  return found;
}


// 알림 문구. 가드 본체는 이 줄들을 출력만 한다 — 본문에 섞어 두면 "알림이
// 실제로 나오는가" 를 글자로만 확인하게 되고, 알림을 통째로 꺼도 모른다.
export function renderWorktreeNotice(notice) {
  const files = Array.isArray(notice?.files) ? notice.files.filter(Boolean) : [];
  if (!files.length) return [];
  const lines = [`⚠️  커밋되지 않은 변경 ${files.length}건은 이 검사에 포함되지 않았습니다 — 이 통과는 커밋된 내역에 대한 것입니다.`];
  for (const file of files.slice(0, 20)) lines.push(`    - ${file}`);
  if (files.length > 20) lines.push(`    … 외 ${files.length - 20}건`);
  const pending = Array.isArray(notice?.pending) ? notice.pending : [];
  if (pending.length) {
    lines.push('⚠️  그중 다음은 커밋하면 이 가드가 막습니다:');
    for (const { file, host } of pending) lines.push(`    - ${file}: ${host}`);
  }
  return lines;
}
