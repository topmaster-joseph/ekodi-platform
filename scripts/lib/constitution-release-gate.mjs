// CONSTITUTION-RELEASE-GATE-001 (owner-approved 2026-12-04 13:10 KST).
// Observed 2026-12-04: #10874 changed CONSTITUTION.md (C2) without the
// `constitution-approved` label. Its `constitution` check failed, but release
// provenance recovery merged #10875 anyway because only `test` and the
// orchestration gate were release-blocking. This pure helper makes the
// constitution check release-blocking exactly when a protected path changes.
// Ordinary changes are unaffected (their recovery PRs never run the check).

export const CONSTITUTION_CHECK_NAME = 'constitution';
export const CONSTITUTION_APPROVAL_LABEL = 'constitution-approved';

const normalize = value => String(value || '').trim().replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/{2,}/g, '/');

function matcher(rawPattern) {
  const pattern = normalize(rawPattern);
  if (!pattern || pattern.startsWith('/') || pattern.split('/').includes('..')) throw new Error(`invalid protected path: ${rawPattern}`);
  if (!pattern.includes('*')) return file => normalize(file) === pattern;
  if (pattern.endsWith('/**') && pattern.indexOf('*') === pattern.length - 2) {
    const prefix = pattern.slice(0, -2);
    return file => normalize(file).startsWith(prefix);
  }
  throw new Error(`unsupported protected path pattern: ${rawPattern}`);
}

export function protectedConstitutionFiles(files, protectedPaths) {
  if (!Array.isArray(protectedPaths) || !protectedPaths.length) throw new Error('constitution changeControl.protectedPaths missing');
  const matchers = protectedPaths.map(matcher);
  return [...new Set((Array.isArray(files) ? files : []).map(normalize).filter(Boolean))].filter(file => matchers.some(match => match(file)));
}

// Latest github-actions `constitution` check run on the exact SHA decides.
export function constitutionReleaseDecision({ files, protectedPaths, checkRuns }) {
  const touched = protectedConstitutionFiles(files, protectedPaths);
  if (!touched.length) return Object.freeze({ required: false, state: 'not_required', touched: [] });
  const runs = (Array.isArray(checkRuns) ? checkRuns : [])
    .filter(run => run?.name === CONSTITUTION_CHECK_NAME && run?.app?.slug === 'github-actions');
  if (runs.some(run => run.status !== 'completed')) return Object.freeze({ required: true, state: 'pending', touched });
  if (!runs.length) return Object.freeze({ required: true, state: 'pending', touched });
  const latest = [...runs].sort((a, b) => String(b.completed_at || '').localeCompare(String(a.completed_at || '')) || Number(b.id || 0) - Number(a.id || 0))[0];
  return Object.freeze({ required: true, state: latest.conclusion === 'success' ? 'approved' : 'owner_approval_required', touched });
}
