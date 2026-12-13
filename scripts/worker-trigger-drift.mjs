// EKODI-TRIGGER-DRIFT-001: 저장소가 선언한 트리거와 운영이 실제로 들고 있는
// 트리거를 맞대어 본다.
//
// 왜 필요한가. scripts/guarded-worker-release.mjs 는 versions upload +
// versions deploy 로 워커를 올리고, 그 경로는 트리거(크론·라우트·커스텀 도메인)를
// 반영하지 않는다. 그래서 저장소의 크론을 바꿔도 운영은 그대로일 수 있고, 배포는
// 성공으로 보고된다. 2026-12-12 에 실제로 그렇게 지나갔다 — 발행 주기를 1분에서
// 5분으로 바꾸고 배포에 성공했는데 Cloudflare 의 크론은 1분 그대로였다.
//
// 반대 방향의 위험도 있다. `wrangler triggers deploy` 는 선언에 없는 라우트를
// 떼어낸다. 그래서 고치기 전에 "운영에만 있는 라우트" 를 먼저 알아야 한다.
// 이 모듈의 비교는 그 둘을 모두 이름 붙여 돌려준다.
//
// 비교는 순수 함수다. 네트워크는 호출하는 쪽이 맡는다.

export function declaredTriggers(tomlText) {
  const text = String(tomlText ?? '');
  const nameLine = /^\s*name\s*=\s*"([^"]+)"/m.exec(text);
  const cronLine = /^\s*crons\s*=\s*\[([^\]]*)\]/m.exec(text);
  const crons = cronLine
    ? [...cronLine[1].matchAll(/"([^"]+)"/g)].map(match => match[1].trim()).filter(Boolean)
    : null;

  // [[routes]] 블록은 여러 개일 수 있다. 각 블록의 pattern / custom_domain /
  // zone_name 을 그 블록 안에서만 읽는다 — 블록 경계를 무시하면 한 블록의
  // custom_domain 이 다른 블록에 묻어난다.
  const routes = [];
  for (const block of text.split(/^\s*\[\[routes\]\]\s*$/m).slice(1)) {
    const body = block.split(/^\s*\[/m)[0];
    const pattern = /^\s*pattern\s*=\s*"([^"]+)"/m.exec(body);
    if (!pattern) continue;
    routes.push(Object.freeze({
      pattern: pattern[1].trim(),
      customDomain: /^\s*custom_domain\s*=\s*true\s*$/m.test(body),
      zoneName: (/^\s*zone_name\s*=\s*"([^"]+)"/m.exec(body) || [, ''])[1] || '',
    }));
  }

  return Object.freeze({
    name: nameLine ? nameLine[1].trim() : '',
    crons,                                  // null = 크론 선언 자체가 없음
    routes: Object.freeze(routes),
    workersDev: /^\s*workers_dev\s*=\s*true\s*$/m.test(text),
  });
}

const norm = value => String(value ?? '').trim();
const uniqueSorted = values => [...new Set(values.map(norm).filter(Boolean))].sort();

// declared: declaredTriggers() 의 결과
// live: { crons: string[], routes: string[] } — 운영에서 읽어온 값
export function compareTriggers({ declared, live }) {
  const declaredCrons = uniqueSorted(declared?.crons || []);
  const liveCrons = uniqueSorted(live?.crons || []);
  const declaredRoutes = uniqueSorted((declared?.routes || []).map(route => route.pattern));
  const liveRoutes = uniqueSorted(live?.routes || []);

  const cronMissingInProduction = declaredCrons.filter(cron => !liveCrons.includes(cron));
  const cronOnlyInProduction = liveCrons.filter(cron => !declaredCrons.includes(cron));
  const routeMissingInProduction = declaredRoutes.filter(route => !liveRoutes.includes(route));
  // 이것이 `triggers deploy` 가 떼어낼 라우트다. 고치기 전에 반드시 봐야 한다.
  const routeOnlyInProduction = liveRoutes.filter(route => !declaredRoutes.includes(route));

  const findings = [];
  if (declared?.crons === null && liveCrons.length) {
    findings.push({
      kind: 'cron_undeclared',
      ko: '선언에 크론이 없는데 운영에는 있다',
      detail: liveCrons,
    });
  }
  if (cronMissingInProduction.length) {
    findings.push({
      kind: 'cron_not_applied',
      ko: '선언한 크론이 운영에 반영되지 않았다',
      detail: cronMissingInProduction,
    });
  }
  if (cronOnlyInProduction.length) {
    findings.push({
      kind: 'cron_stale_in_production',
      ko: '운영에만 남아 있는 크론이다',
      detail: cronOnlyInProduction,
    });
  }
  if (routeMissingInProduction.length) {
    findings.push({
      kind: 'route_not_applied',
      ko: '선언한 라우트가 운영에 붙어 있지 않다',
      detail: routeMissingInProduction,
    });
  }
  if (routeOnlyInProduction.length) {
    findings.push({
      kind: 'route_only_in_production',
      ko: 'triggers deploy 를 실행하면 떼어질 라우트다',
      detail: routeOnlyInProduction,
    });
  }

  return Object.freeze({
    name: norm(declared?.name),
    declaredCrons,
    liveCrons,
    declaredRoutes,
    liveRoutes,
    findings: Object.freeze(findings),
    inSync: findings.length === 0,
  });
}

// `triggers deploy` 를 지금 실행해도 라우트를 잃지 않는지. 크론 불일치는 고쳐야
// 할 대상이지 위험이 아니므로 여기서 보지 않는다.
export function safeToApplyTriggers(comparison) {
  return !(comparison?.findings || []).some(finding => finding.kind === 'route_only_in_production');
}

export function formatComparison(comparison) {
  const lines = [];
  const mark = comparison.inSync ? '일치' : '불일치';
  lines.push(`[${mark}] ${comparison.name || '(이름 없음)'}`);
  lines.push(`  크론  선언: ${comparison.declaredCrons.join(', ') || '(없음)'}`);
  lines.push(`        운영: ${comparison.liveCrons.join(', ') || '(없음)'}`);
  lines.push(`  라우트 선언: ${comparison.declaredRoutes.join(', ') || '(없음)'}`);
  lines.push(`        운영: ${comparison.liveRoutes.join(', ') || '(없음)'}`);
  for (const finding of comparison.findings) {
    lines.push(`  → ${finding.ko} [${finding.kind}]: ${finding.detail.join(', ')}`);
  }
  if (!comparison.inSync) {
    lines.push(`  → triggers deploy 즉시 실행 안전: ${safeToApplyTriggers(comparison) ? '예' : '아니오 (라우트가 떼어진다)'}`);
  }
  return lines.join('\n');
}
