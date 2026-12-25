// EKODIBIZ-CHROME-001: 에코디비즈 머리글·바닥글 정본(ekodibiz-refund-policy-page.js)을 정적 화면에 옮긴다.
// 사용: node scripts/sync-ekodibiz-chrome.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { ekodiBizHeaderHtml, ekodiBizFooterHtml, EKODIBIZ_CHROME_CSS } from '../ekodibiz-refund-policy-page.js';

const root = new URL('../ekodibiz/', import.meta.url);
const css = ['/* EKODIBIZ-CHROME:CSS */', EKODIBIZ_CHROME_CSS, '/* /EKODIBIZ-CHROME:CSS */'];
const header = ['<!-- EKODIBIZ-CHROME:HEADER -->', ekodiBizHeaderHtml('agency'), '<!-- /EKODIBIZ-CHROME:HEADER -->'];
const footer = ['<!-- EKODIBIZ-CHROME:FOOTER -->', ekodiBizFooterHtml(), '<!-- /EKODIBIZ-CHROME:FOOTER -->'];
const plan = { 'style.css': [css], 'ai-agency.html': [css, header, footer], 'ai-agency-admin.html': [css, header, footer] };

export function syncedChrome() {
  return Object.entries(plan).map(([file, blocks]) => {
    const source = readFileSync(new URL(file, root), 'utf8');
    let next = source;
    for (const [open, body, close] of blocks) {
      const start = next.indexOf(open), end = next.indexOf(close);
      if (start < 0 || end < start) throw new Error(`${file}: missing marker ${open}`);
      next = next.slice(0, start) + `${open}\n${body.trim()}\n` + next.slice(end);
    }
    return { file, source, next, url: new URL(file, root) };
  });
}
if (process.argv[1]?.endsWith('sync-ekodibiz-chrome.mjs')) {
  const stale = syncedChrome().filter((x) => x.source !== x.next);
  if (process.argv.includes('--check')) { if (stale.length) { console.error('stale: ' + stale.map((x) => x.file).join(', ')); process.exitCode = 1; } }
  else for (const x of stale) { writeFileSync(x.url, x.next); console.log('synced ' + x.file); }
}
