// One-off, read-only harvest of BBQ HQ product photos (bbq.co.kr) for the BBQ 무안청계점 store page.
// Owner-approved 2026-12-12 ("2번 허용"): the HQ image host does not answer outside BBQ's own web app,
// so photos are fetched once from a CI runner and stored same-origin as EKODI store assets.
// No login, no form input, GET only. Output: artifacts/bbq-menu-images/{manifest.json,<id>.<ext>}
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const OUT = process.env.OUT_DIR || 'artifacts/bbq-menu-images';
const START = 'https://bbq.co.kr/categories/17';
await fs.mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ locale: 'ko-KR', viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const seenImages = new Map();
const bodies = new Map();
page.on('response', async (res) => {
  const t = res.headers()['content-type'] || '';
  if (!t.startsWith('image/') || !res.ok()) return;
  seenImages.set(res.url(), t);
  if (/bbqorder|bbq\.co\.kr/.test(res.url()) && !bodies.has(res.url()) && bodies.size < 400) { try { bodies.set(res.url(), { type: t, body: await res.body() }); } catch {} }
});
const log = [];
async function settle() {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  for (let i = 0; i < 25; i++) { await page.mouse.wheel(0, 1600); await page.waitForTimeout(250); }
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
}
const products = new Map();
async function collect(label) {
  const rows = await page.$$eval('a[href*="/products/"]', (as) => as.map((a) => {
    const img = a.querySelector('img');
    const text = (a.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
    return { href: a.href, alt: img ? img.alt : '', text, src: img ? (img.currentSrc || img.src) : '' };
  }));
  for (const row of rows) {
    const id = (row.href.match(/products\/(\d+)/) || [])[1];
    if (!id) continue;
    const prev = products.get(id);
    if (!prev || (!prev.src && row.src)) products.set(id, { id, ...row, category: label });
  }
}
for (let attempt = 1; ; attempt++) {
  try { await page.goto(START, { waitUntil: 'domcontentloaded', timeout: 60000 }); break; }
  catch (e) { if (attempt >= 4) throw e; await page.waitForTimeout(15000 * attempt); }
}
await settle();
const categories = new Set([START]);
for (const href of await page.$$eval('a[href*="/categories/"]', (as) => as.map((a) => a.href))) {
  if (/^https:\/\/bbq\.co\.kr\/categories\/\d+$/.test(href)) categories.add(href);
}
for (const url of categories) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await settle();
    await collect(url);
    log.push({ url, products: products.size });
  } catch (error) { log.push({ url, error: String(error.message || error).slice(0, 200) }); }
}
let pageImages = null;
page.on('response', async (res) => {
  if (!pageImages) return;
  const t = res.headers()['content-type'] || '';
  if (!t.startsWith('image/') || !res.ok() || !/static\.bbqorder\.co\.kr/.test(res.url())) return;
  try { const body = await res.body(); pageImages.push({ url: res.url(), type: t, body }); } catch {}
});
for (const p of products.values()) {
  if (p.src && !p.src.startsWith('data:')) continue;
  try {
    pageImages = [];
    await page.goto(p.href, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {});
    // The product's own photo is the largest on-screen picture served from the menu image host.
    const cands = await page.evaluate(() => {
      const out = [];
      const norm = (u) => { try { const x = new URL(u, location.href); if (x.pathname.startsWith('/_next/image')) return x.searchParams.get('url') || u; return x.href; } catch { return u; } };
      for (const el of document.querySelectorAll('img')) { const r = el.getBoundingClientRect(); out.push({ src: norm(el.currentSrc || el.src), area: Math.round(r.width * r.height), top: Math.round(r.top + scrollY), kind: 'img' }); }
      for (const el of document.querySelectorAll('*')) { const bg = getComputedStyle(el).backgroundImage; const m = bg && bg.match(/url\("?([^")]+)"?\)/); if (m) { const r = el.getBoundingClientRect(); out.push({ src: norm(m[1]), area: Math.round(r.width * r.height), top: Math.round(r.top + scrollY), kind: 'bg' }); } }
      return out.filter((c) => /static\.bbqorder\.co\.kr\/menu\//.test(c.src) && c.area > 0).sort((a, b) => b.area - a.area || a.top - b.top);
    });
    if (products.size && !p.loggedCands) { console.log('CANDS', p.id, JSON.stringify(cands.slice(0, 5))); }
    const best = cands[0];
    if (best) {
      p.src = best.src;
      const cached = pageImages.find((x) => x.url === best.src);
      if (cached) bodies.set(best.src, { type: cached.type, body: cached.body });
    }
    p.pageImageCount = pageImages.length;
  } catch (e) { p.pageError = String(e.message || e).slice(0, 120); }
  pageImages = null;
}
const manifest = [];
let n = 0;
for (const p of products.values()) {
  if (!p.src || p.src.startsWith('data:')) { manifest.push({ ...p, file: null }); continue; }
  try {
    let got = bodies.get(p.src);
    if (!got) {
      const res = await page.request.get(p.src, { headers: { referer: 'https://bbq.co.kr/' }, timeout: 30000 });
      const t = res.headers()['content-type'] || '';
      if (!res.ok() || !t.startsWith('image/')) { manifest.push({ ...p, file: null, status: res.status(), type: t }); continue; }
      got = { type: t, body: await res.body() };
    }
    const type = got.type;
    const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.includes('avif') ? 'avif' : 'jpg';
    const file = `${p.id}.${ext}`;
    await fs.writeFile(path.join(OUT, file), got.body);
    // Small same-origin thumbnail (192px WebP) printed to the job log: the session can read logs but not artifacts.
    try { const thumb = await sharp(got.body).resize(192, 192, { fit: 'cover' }).webp({ quality: 78 }).toBuffer(); console.log(`THUMB ${p.id} ${thumb.toString('base64')}`); } catch (e) { console.log(`THUMBERR ${p.id} ${String(e.message).slice(0, 80)}`); }
    manifest.push({ ...p, file, type }); n++;
  } catch (error) { manifest.push({ ...p, file: null, error: String(error.message || error).slice(0, 160) }); }
}
const hosts = [...new Set([...seenImages.keys()].map((u) => new URL(u).host))];
await fs.writeFile(path.join(OUT, 'manifest.json'), JSON.stringify({ harvestedAt: new Date().toISOString(), start: START, log, imageHosts: hosts, products: manifest }, null, 1));
console.log('MANIFEST ' + JSON.stringify(manifest.map((m) => ({ id: m.id, alt: m.alt, text: (m.text || []).slice(0, 4), src: String(m.src || '').slice(0, 160), file: m.file, pageImageCount: m.pageImageCount, pageError: m.pageError, status: m.status, error: m.error }))));
console.log(JSON.stringify({ ok: n > 0, products: products.size, images: n, categories: categories.size, imageHosts: hosts }));
await browser.close();
