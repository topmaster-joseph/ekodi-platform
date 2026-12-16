#!/usr/bin/env node
// EKODI 예약작업 전수조사: GitHub Actions schedule, Cloudflare Worker crons, Supabase pg_cron.
// 사용: node scripts/scheduled-jobs-inventory.mjs [--json] [--write-doc]
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const REGISTRY = join(ROOT, 'config/scheduled-jobs-registry.json');
const DOC = join(ROOT, 'docs/EKODI-SCHEDULED-JOBS.md');

function walk(dir, pred, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.wrangler', 'dist'].includes(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, pred, out); else if (pred(e.name, p)) out.push(p);
  }
  return out;
}
const rel = p => relative(ROOT, p).split('\\').join('/');

export function inventory() {
  const jobs = [];
  const wfDir = join(ROOT, '.github/workflows');
  for (const f of readdirSync(wfDir).filter(n => /\.ya?ml$/.test(n)).sort()) {
    const text = readFileSync(join(wfDir, f), 'utf8');
    const name = (text.match(/^name:\s*(.+)$/m) || [, f])[1].trim().replace(/^['"]|['"]$/g, '');
    const lines = text.split('\n');
    lines.forEach((l, i) => {
      const m = l.match(/^\s*-\s*cron:\s*['"]([^'"]+)['"]/);
      if (m) jobs.push({ id: `gha:${f}:${m[1]}`, platform: 'GitHub Actions', source: `.github/workflows/${f}`, name, cron: m[1], timezone: 'UTC' });
    });
  }
  for (const p of walk(ROOT, n => /^wrangler.*\.toml$/.test(n)).sort()) {
    const text = readFileSync(p, 'utf8');
    const m = text.match(/^\s*crons\s*=\s*\[([^\]]*)\]/m);
    if (!m) continue;
    const name = (text.match(/^name\s*=\s*"([^"]+)"/m) || [, rel(p)])[1];
    for (const c of [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]))
      jobs.push({ id: `cf:${rel(p)}:${c}`, platform: 'Cloudflare Worker', source: rel(p), name, cron: c, timezone: 'UTC' });
  }
  for (const p of walk(join(ROOT, 'supabase'), n => n.endsWith('.sql')).sort()) {
    const text = readFileSync(p, 'utf8');
    for (const m of text.matchAll(/cron\.schedule\(\s*'([^']+)'\s*,\s*'([^']+)'/g))
      jobs.push({ id: `pg:${m[1]}:${m[2]}`, platform: 'Supabase pg_cron', source: rel(p), name: m[1], cron: m[2], timezone: 'UTC' });
  }
  return jobs;
}

// UTC 크론을 한국시간 설명으로 (분·시 필드 위주, 복잡한 식은 원문 병기)
export function describeKst(cron) {
  const [mi, hr, dom, mon, dow] = cron.trim().split(/\s+/);
  const W = ['일', '월', '화', '수', '목', '금', '토'];
  const hourList = String(hr).split(',').map(Number);
  // 한국시간이 다음 날로 넘어가는 시각이면 요일도 하루 뒤로 (단일 요일·단일 시각일 때)
  const nextDay = /^\d$/.test(dow) && hourList.length === 1 && Number.isFinite(hourList[0]) && hourList[0] + 9 >= 24;
  const kstDow = /^\d$/.test(dow) ? (Number(dow) + (nextDay ? 1 : 0)) % 7 : null;
  const dayText = dom !== '*' || mon !== '*'
    ? (dom !== '*' && mon === '*' && dow === '*' ? `매월 ${dom}일` : `일 ${dom} · 월 ${mon} · 요일 ${dow}`)
    : dow === '*' ? '매일' : kstDow !== null ? `매주 ${W[kstDow]}요일` : dow === '1-5' ? '평일(월~금, UTC 기준)' : `요일 ${dow}(UTC)`;
  const pad = n => String(n).padStart(2, '0');
  if (mi === '*' && hr === '*') return '1분마다';
  if (/^\*\/\d+$/.test(mi) && hr === '*') return `${mi.slice(2)}분마다`;
  if (/^\*\/\d+$/.test(hr) && /^\d+$/.test(mi)) return `${hr.slice(2)}시간마다 ${pad(mi)}분 (${dayText})`;
  if (hr === '*' && /^[\d,]+$/.test(mi)) return `매시 ${mi.split(',').map(pad).join('·')}분`;
  const expandHours = h => h.split(',').flatMap(part => {
    if (/^\d+-\d+$/.test(part)) { const [a, b] = part.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); }
    if (/^\d+\/\d+$/.test(part)) { const [a, s] = part.split('/').map(Number); const r = []; for (let x = a; x < 24; x += s) r.push(x); return r; }
    return /^\d+$/.test(part) ? [Number(part)] : [NaN];
  });
  if (/^[\d,]+$/.test(mi)) {
    const hs = expandHours(hr);
    if (hs.every(Number.isFinite)) {
      const kst = hs.map(h => (h + 9) % 24);
      const shift = '';
      const times = kst.flatMap(h => mi.split(',').map(m => `${pad(h)}:${pad(m)}`));
      return `${dayText} ${times.length > 6 ? times[0] + ' ~ ' + times.at(-1) + ` (${times.length}회)` : times.join(', ')}${shift}`;
    }
  }
  return `원문 UTC: ${cron}`;
}

// 하루 평균 실행 횟수(대략) — 부하·사용량 검토용
export function runsPerDay(cron) {
  const [mi, hr, dom, , dow] = cron.trim().split(/\s+/);
  const count = (f, max) => f === '*' ? max : f.startsWith('*/') ? Math.ceil(max / Number(f.slice(2)))
    : f.split(',').reduce((a, p) => a + (p.includes('-') ? Number(p.split('-')[1]) - Number(p.split('-')[0]) + 1
      : p.includes('/') ? Math.ceil((max - Number(p.split('/')[0])) / Number(p.split('/')[1])) : 1), 0);
  let n = count(mi, 60) * count(hr, 24);
  if (dow !== '*') n = n * dow.split(',').length / 7;
  if (dom !== '*') n = n / 30;
  return n;
}
// SCHED-PHASE-001 (2026-12-06): 거버너(schedule-governor)는 '빈도'를 관리한다 —
// 사다리의 모든 단계가 분은 그대로 두고 시간 간격만 늘린다('17 * * * *' ->
// '17 */2 * * *'). 그래서 같은 분에 여러 작업이 몰리는 '위상' 은 어느 단계에서도
// 그대로 남는다. 2026-12-06 측정: :17 에 6개가 동시에 깨어나 API 할당량을 한꺼번에
// 소진했고, 그날 세 번 바닥났다. 아래 두 함수는 그 위상을 잰다. 순수 함수라
// 경계를 단위 시험으로 고정할 수 있다.

/** 크론이 '한 시간 안에서' 깨어나는 분들. 매시 도는 작업만 뜻이 있다. */
export function minutesFired(cron) {
  const parts = String(cron || '').trim().split(/\s+/);
  if (parts.length < 5) return [];
  const [mi, hr] = parts;
  if (hr !== '*') return []; // 매시가 아니면 시간당 부하가 아니다
  if (mi === '*') return Array.from({ length: 60 }, (_, i) => i);
  if (/^\*\/\d+$/.test(mi)) {
    const step = Number(mi.slice(2));
    if (!Number.isFinite(step) || step <= 0) return [];
    const out = []; for (let m = 0; m < 60; m += step) out.push(m); return out;
  }
  if (!/^[\d,]+$/.test(mi)) return [];
  const out = [];
  for (const part of mi.split(',')) {
    const n = Number(part);
    if (Number.isInteger(n) && n >= 0 && n < 60 && !out.includes(n)) out.push(n);
  }
  return out.sort((a, b) => a - b);
}

/** 분마다 몇 개의 매시 작업이 깨어나는지. 많이 몰린 순으로 돌려준다. */
export function hourlyMinuteLoad(jobs = []) {
  const byMinute = new Map();
  for (const job of Array.isArray(jobs) ? jobs : []) {
    for (const minute of minutesFired(job?.cron)) {
      if (!byMinute.has(minute)) byMinute.set(minute, []);
      byMinute.get(minute).push(job.source || job.id || String(job?.name || '?'));
    }
  }
  return [...byMinute.entries()]
    .map(([minute, sources]) => ({ minute, count: sources.length, sources: sources.sort() }))
    .sort((a, b) => b.count - a.count || a.minute - b.minute);
}

export function readRegistry() { return existsSync(REGISTRY) ? JSON.parse(readFileSync(REGISTRY, 'utf8')) : { jobs: [] }; }

export function renderDoc(registry) {
  const fmt = n => n >= 1 ? String(Math.round(n)) : n.toFixed(2);
  const rows = registry.jobs.map(j => `| ${j.platform} | \`${j.source}\` | ${j.name} | \`${j.cron}\` | ${describeKst(j.cron)} | ${fmt(runsPerDay(j.cron))} | ${j.purpose} | ${j.reason} |`);
  const sum = pf => Math.round(registry.jobs.filter(pf).reduce((a, j) => a + runsPerDay(j.cron), 0));
  const heavy = registry.jobs.filter(j => runsPerDay(j.cron) >= 96).map(j => `${j.name}(${Math.round(runsPerDay(j.cron))}회/일)`).join(', ');
  const unknown = registry.jobs.filter(j => /확인필요/.test(j.reason)).length;
  return `# EKODI 예약작업 전체 기록

> 이 문서는 \`config/scheduled-jobs-registry.json\`에서 자동 생성됩니다. 직접 고치지 말고 레지스트리를 고친 뒤 \`node scripts/scheduled-jobs-inventory.mjs --write-doc\`을 실행하세요.
> 자동 점검: \`test/scheduled-jobs-registry.test.mjs\` — 저장소의 모든 예약작업이 레지스트리에 있고, 목적·이유가 적혀 있으며, 이 문서가 최신인지 확인합니다.

- 기준일: ${registry.asOf}
- 전체 예약작업: **${registry.jobs.length}건** (GitHub Actions ${registry.jobs.filter(j => j.platform === 'GitHub Actions').length} · Cloudflare Worker ${registry.jobs.filter(j => j.platform === 'Cloudflare Worker').length} · Supabase ${registry.jobs.filter(j => j.platform === 'Supabase pg_cron').length})
- 이유가 아직 확인되지 않은 항목: **${unknown}건** (\`확인필요\`) — 알게 되는 대로 레지스트리의 \`reason\`을 채웁니다.
- 하루 실행 횟수(대략): GitHub Actions **${sum(j => j.platform === 'GitHub Actions')}회**, Cloudflare Worker·Supabase **${sum(j => j.platform !== 'GitHub Actions')}회**
- 자주 도는 작업(하루 96회 이상): ${heavy} — Cloudflare 크론 실행이 무료 요금제 요청 한도에 얼마나 잡히는지는 공식 문서 확인필요
- 시간은 모두 UTC로 설정되어 있고, 표의 "한국시간" 열은 +9시간으로 환산한 값입니다.

## 운영 원칙

1. 예약작업을 새로 만들거나 시각을 바꾸는 PR은 레지스트리에 **목적(purpose)·이유(reason)·결정일(decided)**을 함께 적는다. 빠지면 자동 점검이 실패한다.
2. 시각을 바꾸기 전에 Cloudflare 사용량 정책 CF-QUOTA-001(\`config/cloudflare-production-quota-guard.json\`, 무료 요금제 하루 요청 100,000건)을 확인한다.
3. 정각(:00)은 GitHub 예약 실행이 몰리는 시간이므로 가능하면 피한다.
4. 개별 결정 문서가 있으면 \`decisionDoc\`에 연결한다 (예: Shared Site 배포 시각).
5. **자동 조절:** 에코디 오케스트레이터가 매일 09:53 KST에 사용량(CF-QUOTA-001)과 감시 실패를 보고 \`config/schedule-governor-policy.json\`에 정한 작업만 정해진 범위 안에서 늦추거나 되돌린다. 모든 판단은 \`docs/EKODI-SCHEDULE-GOVERNOR-LOG.md\`에 남는다 (EKODI-SCHED-GOVERNOR-001).

## 목록

| 플랫폼 | 위치 | 작업 | 크론(UTC) | 한국시간 | 하루 실행 | 목적 | 이유·근거 |
|---|---|---|---|---|---|---|---|
${rows.join('\n')}
`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = new Set(process.argv.slice(2));
  if (args.has('--json')) { console.log(JSON.stringify(inventory(), null, 2)); }
  else if (args.has('--write-doc')) { writeFileSync(DOC, renderDoc(readRegistry())); console.log('wrote', rel(DOC)); }
  else { for (const j of inventory()) console.log([j.platform, j.source, j.cron, describeKst(j.cron), j.name].join('\t')); }
}
