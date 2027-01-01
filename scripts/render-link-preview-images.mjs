#!/usr/bin/env node
// Renders shell/assets/og/sites/{key}.jpg (1200x630) for link-preview-sites.js.
// Needs a local Chrome (CHROME_BIN, default google-chrome) and a Korean font (Noto Sans CJK KR).
// Usage: node scripts/render-link-preview-images.mjs [key ...]
//        node scripts/render-link-preview-images.mjs --sync [--live]
//   --sync registers every public site that has no entry yet (scripts/link-preview-coverage.mjs) and draws its
//   image; --live also reads https://ekodi.kr/public-registry.json. A site without a DESIGN row gets a plain card.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LINK_PREVIEW_SITES } from '../link-preview-sites.js';
import { linkPreviewPalette } from '../link-preview-card.js';
import { missingLinkPreviewSites } from './link-preview-coverage.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
// [tagline, background, accent, photo, photo position or 'band', photo note]. Photos are images the site already publishes.
const DESIGN = {
  'christmas-2026-mission': ['2026 성탄기념예배 및 식탁나눔', '#7a1f2b', '#f2cf86', 'space/christmas-2026-hero.jpg', 'band'],
  'christmas-2026-church': ['2026 성탄기념예배 및 식탁나눔', '#17402f', '#f2cf86', 'space/christmas-2026-hero.jpg', 'band'],
  church: ['말씀으로 삶을 읽고 함께 살아내는 공동체', '#1f3a5f', '#e3c27a'],
  mission: ['곁을 내어주는 선교, 함께 먹는 복음', '#315c46', '#f0d9a6'],
  ekodibiz: ['프로그램 개발 · 무역 · 컨설팅 · AI 운영', '#16324f', '#7fc4b0'],
  homepage: ['개인·기관·단체 홈페이지를 월 구독으로', '#24483f', '#f0b878', 'experience/gongbang/img/market.webp'],
  bible: ['성경을 읽고, 이야기하고, 살아보는 대화', '#1c4438', '#ecd08c'],
  print: ['디자인부터 인쇄 요청까지', '#184a48', '#c9a45c'],
  singles: ['서로를 존중하며 이어 가는 만남 공동체', '#8b5048', '#ffd9c7', 'sites/ekodi-singles/public/donghaeng-couple.webp', '50% 32%'],
  lab: ['연구가 현장에서 작동하도록', '#123c32', '#9fd3b8'],
  books: ['신학과 현장 연구를 기록하는 서점', '#4a3426', '#e8c98d'],
  publishing: ['출판상담 · 제작 · 유통 · 스튜디오', '#241a14', '#e2b36c', 'publishing/hero.webp', 'band'],
  edu: ['가르치고 양성하고 세우다', '#234a7d', '#ffd27a'],
  learn: ['스스로 배우고 함께 자라는 학습', '#2f5d8a', '#bfe3c6'],
  insurance: ['보험점검 · 청구 준비 · 상담 안내', '#182231', '#e58a7f'],
  'village-dorim3': ['에코디 마을공동체', '#3c6b3f', '#f3dc8f'],
  village: ['마을의 소식과 일을 함께 나누는 공간', '#26563a', '#d9e8a8'],
  cgma: ['오늘도 청계에서 만나요', '#0f4c5c', '#ffc857'],
  cgmurrc: ['주민이 제안하고 함께 논의합니다', '#285b44', '#d4e8c2', 'prototypes/cgmurrc-img/garden.webp'],
  mnubiz: ['동문을 연결하고 경험을 나누는 네트워크', '#0d2c4a', '#d9b56d'],
  mokdaehumun: ['총회 공지 · 행사 일정 · 사업 안내', '#5a3a1e', '#ffd08a'],
  policy: ['정책을 원출처와 추진단계로 안내합니다', '#1e2f4d', '#8fc1e8'],
  stats: ['공식 통계를 출처와 기준일까지 함께', '#123f5a', '#7fd6d0'],
  admission: ['성인·만학도·외국인을 위한 무료 길잡이', '#5c1737', '#f3cfa0', 'education/photos/ecosystem/learn-study.webp', '62% 40%'],
  trend: ['세상의 변화를 읽고 내일을 발견하다', '#1a1f3d', '#c9a24a'],
  gongbang: ['상상을 현실로, 창작을 일상으로', '#2a1d14', '#e6b980', 'experience/gongbang/img/hero.webp'],
  invest: ['투자정보 안내', '#14342b', '#cdb46a'],
  ai: ['필요한 AI는 바로 쓰고, 없으면 함께 만드는', '#2b2a5e', '#a8b8ff'],
  live: ['라이브 방송 전문서비스', '#07111f', '#ff7a6b'],
  funding: ['누구나 후원하고 함께 만드는 펀딩', '#1d5a44', '#f6b98a'],
  jubilee: ['함께하는 유통', '#2f5a2c', '#f5d77c', 'sites/business-cooperative/public/images/jubilee-hero-1280-bb3fdd3958.webp'],
  open: ['함께하는 유통', '#1c3f63', '#ffb765', 'sites/business-cooperative/public/images/open-hero-1280-90d31bae48.webp'],
  guro: ['악취 피해 해결을 위한 주민 연명', '#3a3f45', '#f0c36a'],
  volunteer: ['현장 참여와 나눔을 연결합니다', '#6b4410', '#ffd58a'],
  journal: ['정신과 실천, 배움의 공개 기록', '#3b3a36', '#d8c9a3'],
  raonsiuteo: ['함께 배우고 함께 살아가는 공간', '#3d5a80', '#f7d6a0'],
  pyeonggongmok: ['평생공부하는 목회자', '#4b3b2a', '#e5cfa0'],
  bnslove: ['함께 이어가는 만남과 나눔', '#6a2f3b', '#f5c9b8'],
  seonammedi: ['공식자료 · 활동이력 · 시민 의견', '#0b3d66', '#8fd0e8'],
  promotion: ['행사와 소식, 상품을 한눈에', '#0d223c', '#ffbf69'],
  management: ['경영 AI · 조직 운영', '#143337', '#93d1c4'],
  life: ['오늘의 질문, 당신의 삶을 함께 생각합니다', '#4a3563', '#f0cfe0'],
  community: ['관심으로 만나고, 함께 시작하고', '#35524a', '#f2cda0'],
  cafe: ['아직 문을 열지 않은 카페', '#0a2633', '#e0b78a'],
  mall: ['상품 하나부터 나만의 쇼핑몰까지', '#183a30', '#ff9d5c'],
  jadam: ['목포대 후문', '#4a2c14', '#ffcf70'],
  pizzamaru: ['목포대 후문', '#7a2318', '#ffd27a'],
  yogurt: ['목포대 후문', '#4b2a66', '#e5c8f5'],
  bbqcg: ['전남광주통합특별시 무안군 청계면', '#111342', '#ff8a80'],
  cmpmyi: ['BBQ · 피자마루 등 매장 안내', '#3b2f2a', '#ffc98a'],
  sosik: ['에코디에서 발행한 소식을 한곳에서', '#2d4a5e', '#f5d99a'],
  support: ['지원금 · 장학금 · 공모를 한 번에', '#1f4f5c', '#ffd98a'],
  delivery: ['주문·배달 경로를 한곳에서', '#33415c', '#ffb48a'],
  qtin: ['함께 신청하는 월간 묵상지', '#3f5b3a', '#f2e0a6'],
  cgpass: ['청계 매장 할인쿠폰과 적립', '#0f5a4a', '#ffd166', 'experience/gongbang/img/startup.webp', '50% 50%', '연출 이미지'],
  cgconnect: ['청계의 소식과 사람을 잇는 지역플랫폼', '#1d4f63', '#bfe8c9', 'prototypes/cgmurrc-img/street.webp', '50% 50%', '연출 이미지'],
  trade: ['기술과 공급, 시장을 잇는 국제무역', '#14304a', '#9cc9e6'],
  marketing: ['가게와 기관의 홍보를 돕는 AI', '#3a2358', '#ffc2a1'],
  author: ['내 안의 것을 세상으로', '#4a2545', '#f5cfa0'],
  business: ['사업의 문제를 찾아 실행까지 연결합니다', '#1b2f45', '#a9d6c5'],
  work: ['지역의 일과 사람을 연결합니다', '#2c4a3a', '#f2d48f'],
  social: ['조직별 공식 채널과 최신 소식을 한곳에', '#27356b', '#ffb9a8'],
  energy: ['햇빛부터 전기차까지 에너지의 흐름을 읽다', '#1d4a3a', '#ffd95e'],
  shop: ['온라인 판매를 위한 쇼핑 플랫폼', '#5a2f22', '#ffcf9a'],
  money: ['흩어진 금융생활을 안전하게 정리', '#16423c', '#e6cf8b'],
  media: ['영상과 콘텐츠를 만들고 나누는 공간', '#2a1f3f', '#ffa98f'],
  hub: ['에코디 서비스를 한곳에서', '#1d2b3f', '#9fd0ff'],
  developer: ['외부 개발 연동 규격과 공개 계약', '#12202e', '#7fe0c0'],
  experience: ['에코디의 세계를 탐험하는 가상 체험', '#33255c', '#bfe0ff'],
  history: ['에코디가 걸어온 길', '#43352a', '#ecd2a0'],
  research: ['논문 연구지원과 전문가 컨설팅', '#1a3c40', '#a8dcd0'],
  tax: ['세금과 증빙 정리', '#2f3b46', '#f0cf8e'],
  travel: ['함께 떠나고 함께 맞이하는 여행', '#0f4f66', '#ffd9a0'],
  video: ['흩어진 영상을 한 서재에', '#2b2233', '#f2b8a0'],
  cinema: ['영화 한 편, 밥 한 끼, 이야기 하나', '#333642', '#f0d69e', 'culture-studio/images/cinema.webp', 'band'],
  reading: ['한 권을 읽고, 서로의 이야기를 듣다', '#2f4a3a', '#f0d69e', 'culture-studio/images/reading.webp', 'band'],
  music: ['음악을 만들고 함께 나누는 공간', '#4b1f3a', '#ffd0b0'],
  photos: ['사진을 모으고 함께 나누는 공간', '#234a55', '#ffe0a8'],
  'mokpo-presbytery': ['노회와 선교부 소식', '#3a2c4a', '#e8d2a0'],
  hammu: ['목포노회', '#3c4a2f', '#f0dca0'],
  ekodipay: ['모든 에코디 서비스를 위한 결제 창구', '#152a4a', '#8fd6b5'],
};
// A new site gets its own card at once: its name on a color picked from its key. Add a DESIGN row to refine it.
const designOf = site => DESIGN[site.key] || ['', ...linkPreviewPalette(site.key)];
const esc = value => String(value).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function html(site) {
  const [tagline, background, accent, photo, position = '50% 50%', note = ''] = designOf(site);
  const band = position === 'band'; // wide photo on top, text below
  const width = photo && !band ? 620 : 1040;
  return `<!doctype html><html lang="ko"><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;background:${background};color:#fff;font-family:"Noto Sans CJK KR","Noto Sans KR",sans-serif;word-break:keep-all}
main{position:absolute;inset:0 auto 0 0;width:${width + 80}px;padding:0 0 0 80px;display:flex;flex-direction:column;justify-content:center}
h1{font-weight:900;font-size:120px;line-height:1.16;letter-spacing:-.035em;max-width:${width}px;text-wrap:balance}
p{margin-top:26px;font-size:${photo ? 36 : 44}px;line-height:1.4;font-weight:500;color:${accent};max-width:${width}px;text-wrap:balance}
small{margin-top:40px;font-size:28px;color:rgba(255,255,255,.72)}
img{position:absolute;right:0;top:0;width:440px;height:630px;object-fit:cover;object-position:${position}}
em{position:absolute;right:16px;bottom:14px;padding:4px 10px;border-radius:6px;background:rgba(0,0,0,.55);font-style:normal;font-size:20px}
${band ? 'main{top:auto;height:290px}img{width:1200px;height:340px;object-position:50% 25%}p{margin-top:10px}small{margin-top:12px}' : ''}
</style><main><h1>${esc(site.name)}</h1>${tagline ? `<p>${esc(tagline)}</p>` : ''}<small>ekodi.kr${esc(site.paths[0])}</small></main>${photo ? `<img src="${pathToFileURL(join(root, photo))}" alt="">` : ''}${note ? `<em>${esc(note)}</em>` : ''}
<script>const h=document.querySelector('h1');for(let s=${band ? 84 : photo ? 100 : 124};s>=48;s-=4){h.style.fontSize=s+'px';if(h.scrollWidth<=${width}&&Math.round(h.offsetHeight/(s*1.16))<=${band ? 1 : 2})break}</script></html>`;
}

const args = process.argv.slice(2);
const only = args.filter(arg => !arg.startsWith('--'));
const sites = [...LINK_PREVIEW_SITES];
if (args.includes('--sync')) {
  const added = await missingLinkPreviewSites({ live: args.includes('--live') });
  const table = join(root, 'link-preview-sites.js');
  const quote = value => `'${String(value).replace(/[\\']/g, '\\$&')}'`;
  const rows = added.map(site => `  { key: ${quote(site.key)}, name: ${quote(site.name)}, paths: [${quote(site.path)}] },\n`).join('');
  if (rows) writeFileSync(table, readFileSync(table, 'utf8').replace(/\]\);\n/, () => `${rows}]);\n`));
  for (const site of added) { sites.push({ key: site.key, name: site.name, paths: [site.path] }); only.push(site.key); }
  if (!only.length) { console.log('every public site already has its own preview image'); process.exit(0); }
}
const out = join(root, 'shell/assets/og/sites');
const work = mkdtempSync(join(tmpdir(), 'og-'));
mkdirSync(out, { recursive: true });
for (const site of sites) {
  if (only.length && !only.includes(site.key)) continue;
  const page = join(work, `${site.key}.html`);
  writeFileSync(page, html(site));
  execFileSync(process.env.CHROME_BIN || 'google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
    '--force-device-scale-factor=1', '--window-size=1200,630', `--screenshot=${join(out, `${site.key}.jpg`)}`, pathToFileURL(page).href], { stdio: 'ignore' });
  console.log(site.key);
}
