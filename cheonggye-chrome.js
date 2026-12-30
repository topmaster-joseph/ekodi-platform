// 청계잇다·청계패스 공통 머리글과 사진 첫 화면(2026-12-29 회장 지시: 왼쪽 이름에 링크, 오른쪽 끝에 로그인, 실사 이미지 수준의 디자인).
// 사진은 에코디가 이미 쓰는 연출 이미지다. 실제 청계 사진으로 오해하지 않게 화면에 「연출 이미지」라고 적는다.
const SITES = {
  connect: { name: '청계잇다', home: '/cgconnect', nav: [['지역소식', '/cgconnect#news'], ['청계패스', '/cgpass'], ['참여·제안', '/cgconnect/proposals'], ['예산 참여', '/cgpass/sponsor']] },
  pass: { name: '청계패스', home: '/cgpass', nav: [['쿠폰 보기', '/cgma/my/pass'], ['이용 안내', '/cgpass'], ['예산 참여', '/cgpass/sponsor'], ['청계잇다', '/cgconnect']] },
};
export const PHOTOS = Object.freeze({
  street: { src: '/cgmurrc/img/street.webp', width: 800, height: 600 },
  shop: { src: '/gongbang/img/startup.webp', width: 900, height: 675 },
  shelf: { src: '/gongbang/img/market.webp', width: 900, height: 675 },
  maker: { src: '/gongbang/img/partner.webp', width: 900, height: 675 },
  plan: { src: '/cgmurrc/img/hero.webp', width: 1344, height: 768 },
});
// origin: 상인회 자체 주소(cgma.or.kr)로도 열리는 화면은 사진과 다른 서비스 링크를 ekodi.kr 전체 주소로 적는다.
export const photo = (id, { eager = false, origin = '' } = {}) => { const p = PHOTOS[id]; return `<img src="${origin}${p.src}" width="${p.width}" height="${p.height}" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`; };
export function cheonggyeHeader(site, path = '', { origin = '' } = {}) {
  const s = SITES[site], to = h => h.startsWith('/cgma/') ? h : origin + h;
  return `<header class="cg-head" data-ekodi-user-header-root><div class="cg-head__in"><a class="cg-head__brand" href="${to(s.home)}">${s.name}</a><nav class="cg-head__nav" aria-label="${s.name} 주요 메뉴">${s.nav.map(([t, h]) => `<a href="${to(h)}"${h === path ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav><div class="cg-head__auth" data-ekodi-header-actions></div></div></header>`;
}
export const cheonggyeHero = (id, body, { origin = '' } = {}) => `<section class="cg-hero">${photo(id, { eager: true, origin })}<div class="cg-hero__in">${body}</div><small class="cg-hero__note">연출 이미지</small></section>`;
export const cheonggyeStyle = `<style>
.cg-head{width:100%;background:#fffdf9;border-bottom:1px solid #e4dfd3}.cg-head__in{width:min(1120px,calc(100% - 32px));min-height:68px;margin:0 auto;display:grid;grid-template-columns:auto 1fr auto;align-items:center;column-gap:28px}
.cg-head a{text-decoration:none;color:#16312a}.cg-head__brand{min-height:44px;display:inline-flex;align-items:center;font-size:21px;font-weight:850;letter-spacing:-.04em;white-space:nowrap}
.cg-head__nav{display:flex;justify-content:flex-end;gap:4px;min-width:0}.cg-head__nav a{min-height:44px;display:inline-flex;align-items:center;padding:0 12px;font-size:15px;font-weight:650;color:#3b5249;white-space:nowrap}.cg-head__nav a:hover{color:#0f3a2b}.cg-head__nav a[aria-current="page"]{color:#0f3a2b;font-weight:850;box-shadow:inset 0 -2px #a8793b}
.cg-head__auth{display:flex;justify-content:flex-end;align-items:center;min-width:52px;min-height:44px;font-size:15px;font-weight:750;white-space:nowrap}.cg-head__auth .ekodi-unified-auth{margin:0}
.cg-hero{position:relative;isolation:isolate;overflow:hidden;display:flex;align-items:flex-end;min-height:clamp(330px,46vw,470px);border-radius:20px;background:#13251f;color:#fff;box-shadow:0 24px 60px -28px rgba(16,34,27,.55)}
.cg-hero>img{position:absolute;inset:0;z-index:-2;width:100%;height:100%;object-fit:cover}.cg-hero:before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,rgba(9,20,16,.08) 0%,rgba(9,20,16,.42) 42%,rgba(9,20,16,.9) 100%)}
.cg-hero__in{width:100%;padding:clamp(22px,4.5vw,46px)}.cg-hero h1{margin:0 0 10px;max-width:16em;font-size:clamp(30px,5.2vw,52px);line-height:1.2;letter-spacing:-.045em;font-weight:850;color:#fff;text-wrap:balance}.cg-hero p{margin:0;max-width:38em;font-size:clamp(16px,1.8vw,18px);line-height:1.65;color:#eef3ef}
.cg-hero__note{position:absolute;top:12px;right:14px;font-size:12px;color:#fff;text-shadow:0 1px 4px #000}.cg-hero__go{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}.cg-hero__go a{min-height:50px;display:inline-flex;align-items:center;justify-content:center;padding:0 22px;border-radius:10px;background:#f3e3c3;color:#1b2c25;text-decoration:none;font-weight:800}.cg-hero__go a+a{background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.6)}
.cg-head a:focus-visible,.cg-hero a:focus-visible{outline:3px solid #c08a3e;outline-offset:2px}
@media(max-width:760px){.cg-head__in{grid-template-columns:minmax(0,1fr) auto;column-gap:12px;min-height:0;padding-top:4px}.cg-head__auth{grid-column:2;grid-row:1}.cg-head__nav{grid-column:1/-1;grid-row:2;justify-content:space-between;gap:0;flex-wrap:wrap}.cg-head__nav a{padding:0 2px}.cg-hero{border-radius:16px;min-height:380px}.cg-hero__go a{flex:1 1 100%}}
</style>`;
