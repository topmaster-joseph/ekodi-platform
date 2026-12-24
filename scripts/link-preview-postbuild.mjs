#!/usr/bin/env node
// EKODI-LINK-PREVIEW-001 (static layer): asset-first public HTML pages in dist/ are served by
// Static Assets before any Worker runs, so the runtime guarantee (link-preview-guarantee.js)
// never sees them (2026-12-14: /hub, /trade, /notifications/, /mokpo-presbytery/, /pyeonggongmok/
// had no og:image). Add the same missing Open Graph / Twitter card tags at build time.
// Worker-first pages are left to the runtime layer; noindex and non-public pages are skipped.
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFooterTrafficPublicPath } from '../footer-traffic-guarantee.js';
import { linkPreviewTags, LINK_PREVIEW_ORIGIN } from '../link-preview-guarantee.js';
import { mayShareNoindex } from '../link-preview-sites.js';
import { parseWorkerFirst, isWorkerFirst, parseHeaderRules, urlPathsForDistFile } from './footer-traffic-postbuild.mjs';

export const LINK_PREVIEW_STATIC_MARK = 'data-ekodi-link-preview="static-v1"';

function attrOf(tag, name) {
  const match = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return match ? (match[2] ?? match[3] ?? '') : '';
}

// Reads what the page already declares in <head>.
export function scanHead(html) {
  const head = (/<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html) || [])[1];
  if (head === undefined) return null;
  const found = { properties: new Set(), title: '', description: '', canonical: '', noindex: false };
  const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head);
  if (title) found.title = title[1];
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (attrOf(tag, 'property') || attrOf(tag, 'name')).trim().toLowerCase();
    if (!key) continue;
    if (key.startsWith('og:') || key.startsWith('twitter:')) found.properties.add(key);
    if (key === 'description' && !found.description) found.description = attrOf(tag, 'content');
    if (key === 'robots' && /\bnoindex\b/i.test(attrOf(tag, 'content'))) found.noindex = true;
  }
  for (const [tag] of head.matchAll(/<link\b[^>]*>/gi)) {
    if (/\brel\s*=\s*["']?canonical\b/i.test(tag) && !found.canonical) found.canonical = attrOf(tag, 'href');
  }
  return found;
}

export function injectLinkPreviewIntoHtml(html, urlPath) {
  if (html.includes(LINK_PREVIEW_STATIC_MARK)) return { html, changed: false, reason: 'present' };
  const found = scanHead(html);
  if (!found) return { html, changed: false, reason: 'no-head' };
  if (found.noindex && !mayShareNoindex(urlPath)) return { html, changed: false, reason: 'noindex' };
  const tags = linkPreviewTags(found, new URL(urlPath, LINK_PREVIEW_ORIGIN).toString());
  if (!tags) return { html, changed: false, reason: 'complete' };
  const marked = tags.replace('<meta ', `<meta ${LINK_PREVIEW_STATIC_MARK} `);
  const index = html.search(/<\/head>/i);
  return { html: html.slice(0, index) + marked + html.slice(index), changed: true, reason: 'injected' };
}

function noindexByHeaders(path, rules) {
  const re = pattern => new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
  return rules.some(rule => re(rule.pattern).test(path) && rule.headers.some(([name, value]) => name === 'x-robots-tag' && /\bnoindex\b/i.test(value)));
}

async function htmlFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await htmlFiles(path));
    else if (entry.name.endsWith('.html')) out.push(path);
  }
  return out;
}

export async function runLinkPreviewPostbuild({ root = fileURLToPath(new URL('..', import.meta.url)), dist = 'dist', wrangler = 'wrangler.site.toml' } = {}) {
  const distDir = join(root, dist);
  const workerFirst = parseWorkerFirst(await readFile(join(root, wrangler), 'utf8'));
  let headersText = '';
  try { headersText = await readFile(join(distDir, '_headers'), 'utf8'); } catch {}
  const headerRules = parseHeaderRules(headersText);
  const report = { injected: [], skipped: 0 };
  for (const file of (await htmlFiles(distDir)).sort()) {
    const paths = urlPathsForDistFile(relative(distDir, file));
    // The served address is the clean one: /hub.html answers 307 -> /hub, /x/index.html -> /x/.
    const primary = paths.find(path => !path.endsWith('.html')) || paths[0];
    if (!paths.every(isFooterTrafficPublicPath) || paths.some(path => isWorkerFirst(path, workerFirst)) || (!mayShareNoindex(primary) && paths.some(path => noindexByHeaders(path, headerRules)))) { report.skipped++; continue; }
    const result = injectLinkPreviewIntoHtml(await readFile(file, 'utf8'), primary);
    if (result.changed) { await writeFile(file, result.html); report.injected.push(primary); } else report.skipped++;
  }
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = await runLinkPreviewPostbuild();
  console.log(`✅ link-preview static: ${report.injected.length} pages completed (${report.skipped} skipped: worker-first, noindex, non-public or already complete)`);
}
