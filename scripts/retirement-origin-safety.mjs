// EKODI-RETIREMENT-ORIGIN-SAFETY-001
//
// 도메인 은퇴(커스텀 도메인 분리)는 되돌릴 수 있지만, 그 호스트를 "아직 네트워크로
// 불러오고 있는" 정규 경로가 있으면 분리되는 순간 그 경로가 끊긴다.
//
// EKODI의 정규 경로는 두 가지 방식으로 구현된다.
//   1) 서비스 바인딩(binding) — 같은 계정 안에서 직접 호출한다. 호스트 이름은
//      Host 헤더로만 쓰이므로 커스텀 도메인을 떼도 경로는 살아 있다.
//   2) 네트워크 호출 — legacyHost 실행 표면이나 마케팅 정규 프록시(sourceOrigin)는
//      실제로 그 호스트를 https 로 불러온다. 떼면 즉시 끊긴다.
//
// 은퇴 설정은 (2)에 해당하는 호스트를 대상으로 삼아서는 안 된다. 이 파일은 그 규칙만
// 순수 함수로 표현하며, 저장소의 어떤 호스트 이름도 문자열로 담지 않는다. 판단 근거는
// 모두 호출하는 쪽이 넘긴 실제 설정에서 나온다.

function normalizeHost(value) {
  return String(value || '').trim().toLowerCase().replace(/\.$/, '');
}

function originHost(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    return normalizeHost(new URL(raw).hostname);
  } catch {
    return '';
  }
}

// 실행 표면 중 legacyHost 를 가진 것만 네트워크 의존이다. binding 으로만 연결된
// 표면은 virtualHost 를 들고 있어도 네트워크로 그 호스트를 부르지 않는다.
export function legacyBackedHosts(executionSurfaces = []) {
  const hosts = [];
  for (const surface of Array.isArray(executionSurfaces) ? executionSurfaces : []) {
    const host = normalizeHost(surface?.legacyHost);
    if (host) hosts.push(host);
  }
  return hosts;
}

// 마케팅 정규 프록시는 sourceOrigin 을 실제로 가져온다. hiddenOrigins 는 응답 본문의
// 문자열을 가리는 용도일 뿐이라 네트워크 의존이 아니다.
export function proxiedOriginHosts(projections = []) {
  const hosts = [];
  for (const projection of Array.isArray(projections) ? projections : []) {
    const host = originHost(projection?.sourceOrigin);
    if (host) hosts.push(host);
  }
  return hosts;
}

export function networkBackedHosts({ executionSurfaces = [], projections = [] } = {}) {
  return [...new Set([
    ...legacyBackedHosts(executionSurfaces),
    ...proxiedOriginHosts(projections),
  ])].sort();
}

// 은퇴 스크립트가 쓰는 것과 같은 규칙으로 대상 호스트 이름을 만든다.
export function retirementTargetHost(label, rootDomain) {
  const normalizedLabel = normalizeHost(label);
  const normalizedRoot = normalizeHost(rootDomain);
  if (!normalizedLabel || !normalizedRoot) return '';
  return `${normalizedLabel}.${normalizedRoot}`;
}

// 은퇴 설정에서 아직 네트워크로 쓰이는 호스트를 골라낸다. 빈 배열이면 안전하다.
export function unsafeRetirementTargets(config = {}, networkBacked = []) {
  const blocked = new Set(networkBacked.map(normalizeHost).filter(Boolean));
  const rootDomain = config?.rootDomain;
  const targets = Array.isArray(config?.targets) ? config.targets : [];
  const findings = [];
  for (const target of targets) {
    const host = retirementTargetHost(target?.label, rootDomain);
    if (!host) continue;
    if (blocked.has(host)) findings.push({ label: normalizeHost(target?.label), host });
  }
  return findings;
}

export function formatUnsafeRetirementTargets(findings = []) {
  if (!findings.length) return '';
  const lines = ['은퇴 대상 중 정규 경로가 아직 네트워크로 불러오는 호스트가 있습니다:'];
  for (const finding of findings) {
    lines.push(`  - ${finding.label}: ${finding.host} 는 정규 경로의 원본이므로 분리하면 그 경로가 끊깁니다`);
  }
  lines.push('원본을 플랫폼으로 옮긴 뒤에 은퇴시키십시오.');
  return lines.join('\n');
}
