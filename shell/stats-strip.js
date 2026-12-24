/* EKODI-STATS-001 (2026-12-25, owner: 「에코디로 시작하는 모든 사이트와 에코디통계 기능을 사용할 수
   있게 설정된 사이트에서는 항상 활용」): a small '에코디통계 한눈에' card above the shared footer.
   On  : site name/brand starts with 에코디/EKODI, or <html|body data-ekodi-stats="on">.
   Off : data-ekodi-stats="off", private/admin paths, the /stats page itself.
   Data: https://ekodi.kr/stats/api/brief (public official figures, no credentials, failures omitted).
   Strict CSP: no inline style, textContent only, one first-party stylesheet. */
(()=>{
'use strict';
if(window.__EKODI_STATS_STRIP_BOOTED)return;window.__EKODI_STATS_STRIP_BOOTED=true;
const VERSION='2',ORIGIN='https://ekodi.kr',API=ORIGIN+'/stats/api/brief',ATTR='data-ekodi-stats-strip';
const PRIVATE=new Set(['admin','auth','api','my','control','work','oauth','mail','messenger','mcp','login','logout','callback','pay','checkout','sign','stats','trend']);
const flag=()=>String(document.documentElement.dataset.ekodiStats||document.body?.dataset?.ekodiStats||'').trim().toLowerCase();
function siteName(){const m=document.querySelector('meta[property="og:site_name"],meta[name="application-name"]');
  return String(m?.content||document.querySelector('[data-ekodi-user-ui-footer] .ekodi-user-ui-footer__brand, footer [class*="brand"]')?.textContent||document.title||'').trim();}
function eligible(){
  const f=flag();if(f==='off')return false;
  const seg=location.pathname.split('/').filter(Boolean)[0]||'';if(PRIVATE.has(seg))return false;
  if(f==='on')return true;
  return /^(에코디|ekodi)/i.test(siteName().replace(/^[\s|·\-]+/,''));
}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=String(text);return n;}
function anchor(){return document.querySelector('[data-ekodi-user-ui-footer]')||document.querySelector('footer')||null;}
function render(data){
  // 2026-12-25 fix: the loader <script> carries data-ekodi-stats-strip-loader, the card is section['+ATTR+']; never confuse the two.
  if(!data?.ok||!Array.isArray(data.items)||!data.items.length||document.querySelector('section['+ATTR+']'))return;
  const en=String(document.documentElement.lang||'').toLowerCase().startsWith('en');
  const box=el('section','ekodi-stats-strip');box.setAttribute(ATTR,'v'+VERSION);box.setAttribute('aria-label',en?'EKODI Statistics at a glance':'에코디통계 한눈에');
  const head=el('div','ekodi-stats-strip__head');head.append(el('strong','',en?'EKODI Statistics':'에코디통계 한눈에'));
  const more=el('a','ekodi-stats-strip__more',en?'More →':'더 보기 →');more.href=data.link||ORIGIN+'/stats';head.append(more);box.append(head);
  const grid=el('div','ekodi-stats-strip__grid');
  for(const x of data.items.slice(0,5)){const c=el('div','ekodi-stats-strip__item');c.append(el('span','ekodi-stats-strip__label',en?x.en:x.ko));
    const v=el('strong','ekodi-stats-strip__value',Number(x.value).toLocaleString('ko-KR',{maximumFractionDigits:2}));v.append(el('small','',x.unit));c.append(v);
    c.append(el('span','ekodi-stats-strip__basis',x.source+' · '+x.basis));grid.append(c);}
  box.append(grid);
  const a=anchor();if(a&&a.parentNode)a.parentNode.insertBefore(box,a);else (document.body||document.documentElement).append(box);
}
function boot(){
  if(!eligible())return;
  if(!document.querySelector('link[data-ekodi-stats-strip-style]')){const l=document.createElement('link');l.rel='stylesheet';l.href=ORIGIN+'/shell/stats-strip.css?v='+VERSION;l.dataset.ekodiStatsStripStyle=VERSION;(document.head||document.documentElement).append(l);}
  fetch(API,{credentials:'omit',mode:'cors',cache:'default'}).then(r=>r.ok?r.json():null).then(render).catch(()=>{});
}
window.EKODIStatsStrip=Object.freeze({version:VERSION,eligible});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,300),{once:true});else setTimeout(boot,300);
})();
