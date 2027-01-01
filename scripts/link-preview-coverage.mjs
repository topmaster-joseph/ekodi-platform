// EKODI-LINK-PREVIEW-003: lists public EKODI sites whose shared link would still show the platform-wide
// EKODI card. Sources: the service manifest, the public discovery routes and the tenant space list;
// with live=true also the production public registry (spaces that exist only in the database).
import { readFileSync } from 'node:fs';
import { linkPreviewSiteForPath } from '../link-preview-sites.js';
import { isFooterTrafficPublicPath } from '../footer-traffic-guarantee.js';
import { EKODI_SERVICE_MANIFEST } from '../ekodi-service-manifest.js';
import { DISCOVERY_PUBLIC_ROUTES } from '../discovery-layer.js';

// Not a site of their own: the platform home and its shared pages, signed-in tools, and internal space records.
export const LINK_PREVIEW_PLATFORM_ROOTS = Object.freeze(new Set([
  '', 'privacy', 'terms', 'space', 'preview', 'ekodi', 'business-coop', 'cg',
]));

const WORK_ROOT = 'work'; // /work is a public service home although its inner pages are not public surfaces.

export async function missingLinkPreviewSites({ live = false, fetchImpl = fetch } = {}) {
  const spaces = JSON.parse(readFileSync(new URL('../config/points-space-sites.json', import.meta.url), 'utf8'));
  const candidates = [
    ...EKODI_SERVICE_MANIFEST.services.map(s => ({ url: s.url, name: s.name || s.label || s.id })),
    ...DISCOVERY_PUBLIC_ROUTES.map(r => ({ url: r.path, name: r.label || r.title || r.path })),
    ...spaces.sites.map(s => ({ url: `/${s.id}`, name: s.name || s.id })),
  ];
  if (live) {
    const response = await fetchImpl('https://ekodi.kr/public-registry.json');
    if (!response.ok) throw new Error(`public registry answered ${response.status}`);
    for (const r of (await response.json()).resources) if (r.type === 'site' || r.type === 'page') candidates.push({ url: r.path, name: r.name });
  }
  const missing = new Map();
  for (const { url, name } of candidates) {
    let target;
    try { target = new URL(url, 'https://ekodi.kr'); } catch { continue; }
    if (target.hostname !== 'ekodi.kr') continue;
    const root = target.pathname.split('/').filter(Boolean)[0]?.toLowerCase() || '';
    if (LINK_PREVIEW_PLATFORM_ROOTS.has(root) || (root !== WORK_ROOT && !isFooterTrafficPublicPath(`/${root}`))) continue;
    if (linkPreviewSiteForPath(target.pathname) || !/^[a-z0-9][a-z0-9_-]*$/.test(root)) continue;
    if (!missing.has(root)) missing.set(root, { key: root, name, path: `/${root}` });
  }
  return [...missing.values()];
}
