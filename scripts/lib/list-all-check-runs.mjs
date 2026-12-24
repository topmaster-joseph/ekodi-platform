// CHECK-RUNS-PAGINATION-001 (2026-12-24): GitHub returns at most 100 check runs per page. A change
// that touches many sites had 129, so the required `test` run sat on page 2 and a fully green
// release (#13220) was parked as "check-runs-pending". Read every page; the pass criteria are
// unchanged. Any failed or incomplete page makes the whole lookup fail (never a partial answer).
const PER_PAGE = 100;
const MAX_PAGES = 10;
/** getPage(suffix): requests `…/check-runs?per_page=100` + suffix and resolves { ok, status, data }. */
export async function listAllCheckRuns(getPage) {
  const runs = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { ok, status, data } = await getPage(page > 1 ? `&page=${page}` : '');
    if (!ok) return { ok: false, status, runs: [] };
    const batch = Array.isArray(data?.check_runs) ? data.check_runs : [];
    runs.push(...batch);
    if (batch.length < PER_PAGE) return { ok: true, status, runs };
  }
  return { ok: false, status: 'too_many_check_runs', runs: [] };
}
