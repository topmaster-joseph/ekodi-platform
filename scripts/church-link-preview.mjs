#!/usr/bin/env node
// EKODI-LINK-PREVIEW-002 for the Church Pages payload: these pages are served by Cloudflare Pages,
// so the runtime guarantee never sees them. Applied to the copied payload just before deployment, which
// also covers the weekly worship pages added later. The Church source repository is not modified.
// Usage: node scripts/church-link-preview.mjs <payload directory>
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { isFooterTrafficPublicPath } from '../footer-traffic-guarantee.js';
import { LINK_PREVIEW_ORIGIN, LINK_PREVIEW_SITE_NAME, linkPreviewTags, replacementPreviewImage } from '../link-preview-guarantee.js';
import { linkPreviewSiteForPath } from '../link-preview-sites.js';
import { scanHead } from './link-preview-postbuild.mjs';

const ROOT = '/ekodichurch/';
const PRIVATE = /^(?:my|mypage|presence|praise|community|assembly)\//;

export function churchLinkPreview(html, file) {
  const path = ROOT + file.replace(/(^|\/)index\.html$/, '$1');
  if (file === '404.html' || PRIVATE.test(file) || !isFooterTrafficPublicPath(path)) return html;
  const found = scanHead(html);
  if (!found) return html;
  const url = LINK_PREVIEW_ORIGIN + path;
  const end = html.search(/<\/head>/i);
  const head = html.slice(0, end)
    .replace(/(<meta\b[^>]*\b(?:property|name)="(?:og|twitter):image"[^>]*\bcontent=")([^"]*)(")/gi,
      (tag, open, image, close) => { const next = replacementPreviewImage(image, url); return next ? open + next + close : tag; })
    .replace(`<meta property="og:site_name" content="${LINK_PREVIEW_SITE_NAME}">`,
      `<meta property="og:site_name" content="${linkPreviewSiteForPath(path).name}">`);
  return head + linkPreviewTags(found, url) + html.slice(end);
}

export async function runChurchLinkPreview(dir) {
  const changed = [];
  for (const entry of await readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const path = join(entry.parentPath, entry.name);
    const file = relative(dir, path);
    const html = await readFile(path, 'utf8');
    const out = churchLinkPreview(html, file);
    if (out !== html) { await writeFile(path, out); changed.push(file); }
  }
  return changed.sort();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const changed = await runChurchLinkPreview(process.argv[2]);
  if (!changed.includes('index.html')) throw new Error('church home page did not receive its link preview image');
  console.log(`✅ church link preview: ${changed.length} pages`);
}
