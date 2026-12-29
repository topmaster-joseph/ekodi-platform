// PR-FILES-PAGINATION-001 (2026-12-25): GitHub returns at most 100 changed files per page, in path
// order. Release #13228 changed 213 files, so lanes for sites late in the alphabet (publishing,
// mall, social, support, work…) were never dispatched, and protected-file checks saw only the
// first page. Collect every page; a failed page or an over-long list is an error, never a partial list.
const PER_PAGE = 100;
const MAX_PAGES = 30; // GitHub itself stops at 3,000 files.
/** firstPage: parsed first response. getPage(suffix): resolves the parsed array for `…?per_page=100` + suffix. */
export async function completePullFiles(firstPage, getPage) {
  if (!Array.isArray(firstPage)) throw new Error('PR file list is not an array');
  const files = [...firstPage];
  let batch = firstPage;
  for (let page = 2; batch.length === PER_PAGE; page++) {
    if (page > MAX_PAGES) throw new Error('PR file list exceeds bounded inspection');
    batch = await getPage(`&page=${page}`);
    if (!Array.isArray(batch)) throw new Error(`PR file page ${page} is not an array`);
    files.push(...batch);
  }
  return files;
}

// EMPTY-DIFF-LANDED-001: the squash commit of a PR whose merge landed although GitHub kept it open.
// The converger always squashes with the PR title as the subject, optionally followed by "(#number)".
/** commits: newest-first `GET /commits` list of main. Returns the matching commit or null. */
export function landedSquashCommit(commits, pr) {
  const title = String(pr?.title || '').trim();
  const opened = Date.parse(pr?.created_at || '');
  if (!title || !Number.isFinite(opened) || !Array.isArray(commits)) return null;
  return commits.find(item => {
    const subject = String(item?.commit?.message || '').split('\n')[0].trim();
    return (subject === title || subject === `${title} (#${pr.number})`)
      && Date.parse(item?.commit?.committer?.date || '') >= opened;
  }) || null;
}
