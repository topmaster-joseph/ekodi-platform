// EKODI-LINK-PREVIEW-004 (owner rule 2027-01-01: "공개되는 시점에 미리보기 이미지를 만들어"):
// a public site without a drawn image (link-preview-sites.js) gets one the moment it is public.
//
//   GET /shell/assets/og/auto/{first path segment}.png
//
// The card is drawn from the live page itself: it must answer 200 and be indexable, and the name is the
// page's own <title>. Nothing in the image URL is ever printed as text, so nobody can make EKODI publish
// a card with words of their choice, and a private or unfinished page keeps the platform card.
// The Worker has no font engine: letters come from shell/assets/og/glyphs (scripts/build-link-preview-glyphs.py).
import { LINK_PREVIEW_AUTO_BASE, linkPreviewAutoKey } from './link-preview-sites.js';

export const LINK_PREVIEW_PALETTE = Object.freeze([['#1f4e5f', '#f6d186'], ['#4a3b6b', '#f4cfd6'], ['#2f5a45', '#f0dfa0'], ['#6b3a2e', '#ffd9b0'], ['#23395b', '#a9d6e5'], ['#54452f', '#ead7a4']]);
export const linkPreviewPalette = key => LINK_PREVIEW_PALETTE[[...key].reduce((sum, c) => sum + c.charCodeAt(0), 0) % LINK_PREVIEW_PALETTE.length];

const WIDTH = 1200, HEIGHT = 630, LEFT = 80, MAX_TEXT = 1040, ROW = WIDTH / 2; // 4 bits per pixel
const SIZES = { t: { width: 120, height: 140 }, s: { width: 40, height: 44 } };
const ORIGIN = 'https://ekodi.kr';
const DEFAULT_ASSET = '/assets/og/ekodi-default.png';

// "함무시찰회 · 목포노회" -> "함무시찰회"; "EKODI | 구독" -> "구독".
export function cardName(title) {
  const text = String(title || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n) || 32)).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .normalize('NFC').replace(/\s+/g, ' ').trim();
  const parts = text.split(/\s+[|·—–-]\s+/).map(part => part.trim()).filter(Boolean);
  const own = parts.find(part => !/^(ekodi|에코디)$/i.test(part)) || parts[0] || '';
  return own.slice(0, 60);
}

async function inflate(bytes) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
}

async function loadGlyphs(text, set, readAsset) {
  const glyphs = new Map();
  const wanted = new Map();
  for (const ch of new Set(text)) {
    const code = ch.codePointAt(0);
    if (code > 0xffff) continue;
    const pack = (code >> 8).toString(16).padStart(2, '0');
    wanted.set(pack, (wanted.get(pack) || new Set()).add(code));
  }
  await Promise.all([...wanted].map(async ([pack, codes]) => {
    const buffer = await readAsset(`/assets/og/glyphs/${set}${pack}.bin`);
    if (!buffer) return;
    const view = new DataView(buffer), count = view.getUint16(0, true), base = 2 + count * 9;
    await Promise.all(Array.from({ length: count }, async (_, i) => {
      const at = 2 + i * 9, code = view.getUint16(at, true);
      if (!codes.has(code)) return;
      const from = base + view.getUint32(at + 3, true);
      glyphs.set(String.fromCharCode(code), { advance: view.getUint8(at + 2), bits: await inflate(new Uint8Array(buffer, from, view.getUint16(at + 7, true))) });
    }));
  }));
  return glyphs;
}

const measure = (text, glyphs, scale) => [...text].reduce((sum, ch) => sum + glyphs.get(ch).advance, 0) / scale;

// Words stay whole where they fit; a longer word is cut at the edge.
function wrap(text, glyphs, scale) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next, glyphs, scale) <= MAX_TEXT) { line = next; continue; }
    if (line) lines.push(line);
    line = '';
    for (const ch of word) {
      if (line && measure(line + ch, glyphs, scale) > MAX_TEXT) { lines.push(line); line = ''; }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines;
}

// Palette indexes: 0 background, 1-3 title shades, 4-6 accent shades.
function drawText(pixels, text, glyphs, { set, x, y, scale = 1, color }) {
  const { width, height } = SIZES[set];
  const level = (bits, gx, gy) => bits[(gy * width + gx) >> 2] >> (6 - ((gx & 3) << 1)) & 3;
  for (const ch of text) {
    const { advance, bits } = glyphs.get(ch);
    for (let gy = 0; gy < height; gy += scale) for (let gx = 0; gx < width; gx += scale) {
      const shade = scale === 1 ? level(bits, gx, gy)
        : level(bits, gx, gy) + level(bits, gx + 1, gy) + level(bits, gx, gy + 1) + level(bits, gx + 1, gy + 1) + 2 >> 2;
      if (!shade) continue;
      const px = Math.round(x) + gx / scale, py = y + gy / scale;
      if (px >= WIDTH || py >= HEIGHT) continue;
      const at = py * (ROW + 1) + 1 + (px >> 1);
      pixels[at] = px & 1 ? pixels[at] & 0xf0 | shade + color : pixels[at] & 0x0f | shade + color << 4;
    }
    x += advance / scale;
  }
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
function chunk(type, data) {
  const out = new Uint8Array(data.length + 12), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < data.length + 8; i++) crc = CRC[(crc ^ out[i]) & 255] ^ crc >>> 8;
  view.setUint32(data.length + 8, ~crc >>> 0);
  return out;
}
const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
const blend = (from, to, t) => from.map((v, i) => Math.round(v + (to[i] - v) * t));

// Returns PNG bytes, or null when the name has no letter the glyph packs know.
export async function renderLinkPreviewCard({ name, address, key, readAsset }) {
  const title = await loadGlyphs(name + ' ', 't', readAsset), small = await loadGlyphs(address, 's', readAsset);
  const text = [...name].map(ch => title.has(ch) ? ch : ' ').join('').replace(/\s+/g, ' ').trim();
  if (!text || (text.match(/[^ ]/g).length * 2 < name.replace(/\s/g, '').length)) return null;
  let scale = 1, lines = wrap(text, title, 1);
  if (lines.length > 2) { scale = 2; lines = wrap(text, title, 2).slice(0, 3); }
  const lineHeight = 132 / scale;
  const pixels = new Uint8Array((ROW + 1) * HEIGHT); // leading filter byte 0 on every row
  let y = Math.round((HEIGHT - lines.length * lineHeight - 90) / 2);
  for (const line of lines) { drawText(pixels, line, title, { set: 't', x: LEFT, y, scale, color: 0 }); y += lineHeight; }
  for (let row = y + 18; row < y + 24; row++) pixels.fill(0x66, row * (ROW + 1) + 1 + LEFT / 2, row * (ROW + 1) + 1 + LEFT / 2 + 48);
  drawText(pixels, [...address].filter(ch => small.has(ch)).join(''), small, { set: 's', x: LEFT - 2, y: y + 42, color: 3 });
  const [background, accent] = linkPreviewPalette(key).map(rgb), white = [255, 255, 255];
  const palette = [background, ...[1, 2, 3].map(n => blend(background, white, n / 3)), ...[1, 2, 3].map(n => blend(background, accent, n / 3))].flat();
  const header = new Uint8Array(13), view = new DataView(header.buffer);
  view.setUint32(0, WIDTH); view.setUint32(4, HEIGHT); header.set([4, 3, 0, 0, 0], 8);
  const packed = new Uint8Array(await new Response(new Blob([pixels]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return new Uint8Array(await new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', header), chunk('PLTE', Uint8Array.from(palette)), chunk('IDAT', packed), chunk('IEND', new Uint8Array())]).arrayBuffer());
}

// The name of the page when it is public right now, else ''.
export async function publicPageName(response) {
  if (response?.status !== 200 || !/text\/html/i.test(response.headers.get('content-type') || '')) return '';
  if (/\bnoindex\b/i.test(response.headers.get('x-robots-tag') || '')) return '';
  const html = await response.text();
  const end = html.search(/<\/head>/i), head = end < 0 ? html.slice(0, 65536) : html.slice(0, end);
  for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) if (/\bname\s*=\s*["']?robots\b/i.test(tag) && /\bnoindex\b/i.test(tag)) return '';
  return cardName((/<title\b[^>]*>([^<]*)/i.exec(head) || [])[1]);
}

// fetchPage(request) answers the site's page; readAsset(path) reads a file of the Shell worker.
export async function linkPreviewCardResponse(request, { fetchPage, readAsset }) {
  const url = new URL(request.url);
  if (!['GET', 'HEAD'].includes(request.method) || !url.pathname.startsWith(new URL(LINK_PREVIEW_AUTO_BASE).pathname)) return null;
  const key = (/\/([a-z0-9][a-z0-9-]{0,63})\.png$/.exec(url.pathname) || [])[1] || '';
  const reply = (body, type, maxAge, state) => new Response(request.method === 'HEAD' ? null : body, { headers: {
    'content-type': type, 'cache-control': `public, max-age=${maxAge}`, 'x-content-type-options': 'nosniff', 'x-ekodi-link-preview-card': state } });
  let reason = 'no-site';
  if (linkPreviewAutoKey(`/${key}`) === key && key) {
    try {
      const headers = new Headers({ accept: 'text/html' });
      for (const name of ['cf-connecting-ip', 'user-agent']) if (request.headers.get(name)) headers.set(name, request.headers.get(name));
      let page = await fetchPage(new Request(`${ORIGIN}/${key}`, { headers, redirect: 'manual' }));
      const location = [301, 302, 307, 308].includes(page.status) ? new URL(page.headers.get('location') || '/', ORIGIN).toString() : '';
      if (location === `${ORIGIN}/${key}/`) page = await fetchPage(new Request(location, { headers, redirect: 'manual' }));
      const status = page.status, name = await publicPageName(page);
      reason = name ? 'name-not-drawable' : `page-not-public-${status}`;
      const png = name && await renderLinkPreviewCard({ name, address: `ekodi.kr/${key}`, key, readAsset });
      if (png) return reply(png, 'image/png', 86400, 'drawn');
    } catch (error) { reason = 'error'; console.error('link preview card skipped', error); }
  }
  // Not public (yet): the platform card, kept only briefly so that publication shows at once.
  return reply(await readAsset(DEFAULT_ASSET), 'image/png', 60, `platform; ${reason}`);
}

// Shared Site entry point: null for every other path. fetchPage(request) answers a page of this same site.
export async function handleLinkPreviewCard(request, env, ctx, fetchPage) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/shell/assets/og/auto/') || !env?.SHELL?.fetch) return null;
  const cache = typeof caches === 'undefined' ? null : caches.default;
  const cacheKey = new Request(`${url.origin}${url.pathname}`);
  const hit = request.method === 'GET' && await cache?.match(cacheKey).catch(() => null);
  if (hit) return new Response(hit.body, hit);
  const response = await linkPreviewCardResponse(request, {
    // Asset-first pages (/notifications, ...) never reach the Worker routes: read them from Static Assets.
    fetchPage: async page => {
      const answer = await fetchPage(page.clone());
      return answer.status === 404 && env.ASSETS?.fetch ? env.ASSETS.fetch(page) : answer;
    },
    readAsset: async path => {
      const asset = await env.SHELL.fetch(new Request(`${ORIGIN}${path}`));
      return asset.ok ? asset.arrayBuffer() : null;
    },
  });
  if (response && cache && request.method === 'GET' && response.status === 200) ctx?.waitUntil?.(cache.put(cacheKey, response.clone()).catch(() => {}));
  return response;
}
