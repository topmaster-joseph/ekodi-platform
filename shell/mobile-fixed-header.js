(()=>{
'use strict';
if(window.__EKODI_USER_UI_HEADER_BOOTED)return;
if(window.__EKODI_MOBILE_FIXED_HEADER_BOOTED)return;
window.__EKODI_MOBILE_FIXED_HEADER_BOOTED=true;

const MOBILE_MAX=768;
const STYLE_ID='ekodi-mobile-fixed-header-style';
const SPACER_ATTR='data-ekodi-mobile-header-spacer';
const HEADER_SELECTORS=[
  '[data-ekodi-fixed-header]',
  '.site-header',
  '.topbar',
  '.app-header',
  '.main-header',
  '.mobile-header',
  '.page-header',
  '.global-header',
  '.nav-header',
  '.header-wrap',
  '.header',
  'header[role="banner"]',
  'body > header',
  'body header:first-of-type'
];
const INLINE_FIXED=[['position','fixed'],['top','0'],['left','0'],['right','0'],['width','100%'],['max-width','none'],['z-index','2147482000'],['box-sizing','border-box'],['transform','none']];
let activeHeader=null;
let spacer=null;
let resizeObserver=null;
let mutationObserver=null;

function isMobile(){return window.matchMedia(`(max-width:${MOBILE_MAX}px)`).matches;}
function isAdminSurface(){return String(document.documentElement.dataset.ekodiShellSurface||'').trim().toLowerCase()==='admin';}
function installStyle(){
  if(document.getElementById(STYLE_ID))return;
  const style=document.createElement('style');
  style.id=STYLE_ID;
  style.textContent=`@media(max-width:${MOBILE_MAX}px){
    .ekodi-mobile-fixed-header{
      position:fixed!important;
      top:0!important;
      left:0!important;
      right:0!important;
      width:100%!important;
      max-width:none!important;
      z-index:2147482000!important;
      box-sizing:border-box!important;
      padding-top:calc(var(--ekodi-mobile-header-base-padding-top,0px) + env(safe-area-inset-top,0px))!important;
      transform:none!important;
    }
    [${SPACER_ATTR}]{display:block!important;width:100%!important;min-width:0!important;pointer-events:none!important;visibility:hidden!important;grid-column:1/-1!important;flex:0 0 auto!important}
    html{scroll-padding-top:calc(var(--ekodi-mobile-fixed-header-height,0px) + 12px)}
  }`;
  (document.head||document.documentElement).append(style);
}
function visible(element){
  if(!element||!element.isConnected)return false;
  const css=getComputedStyle(element);
  if(css.display==='none'||css.visibility==='hidden')return false;
  const rect=element.getBoundingClientRect();
  return rect.width>0&&rect.height>0;
}
function findHeader(){
  for(const selector of HEADER_SELECTORS){
    const nodes=document.querySelectorAll(selector);
    for(const node of nodes){if(visible(node))return node;}
  }
  return null;
}
function updateSpacer(){
  if(!activeHeader||!spacer||!isMobile())return;
  const height=Math.max(0,Math.ceil(activeHeader.getBoundingClientRect().height));
  spacer.style.height=`${height}px`;
  spacer.style.flexBasis=`${height}px`;
  document.documentElement.style.setProperty('--ekodi-mobile-fixed-header-height',`${height}px`);
}
function detach(){
  if(resizeObserver){resizeObserver.disconnect();resizeObserver=null;}
  if(activeHeader){
    activeHeader.classList.remove('ekodi-mobile-fixed-header');
    activeHeader.style.removeProperty('--ekodi-mobile-header-base-padding-top');
    activeHeader.removeAttribute('data-ekodi-mobile-fixed');
    if(activeHeader.hasAttribute('data-ekodi-mobile-fixed-inline')){for(const [k] of INLINE_FIXED)activeHeader.style.removeProperty(k);activeHeader.removeAttribute('data-ekodi-mobile-fixed-inline');}
  }
  if(spacer){spacer.remove();spacer=null;}
  activeHeader=null;
  document.documentElement.style.removeProperty('--ekodi-mobile-fixed-header-height');
}
function attach(header){
  if(!header||!isMobile())return;
  if(activeHeader===header&&spacer?.isConnected){updateSpacer();return;}
  detach();
  activeHeader=header;
  const computed=getComputedStyle(header);
  header.style.setProperty('--ekodi-mobile-header-base-padding-top',computed.paddingTop||'0px');
  header.classList.add('ekodi-mobile-fixed-header');
  header.setAttribute('data-ekodi-mobile-fixed','true');
  // A strict CSP (style-src without 'unsafe-inline') blocks the injected <style>, leaving a static header
  // plus a spacer: double top gap. CSSOM writes are CSP-safe, so pin the header directly in that case.
  if(getComputedStyle(header).position!=='fixed'){
    for(const [k,v] of INLINE_FIXED)header.style.setProperty(k,v,'important');
    header.setAttribute('data-ekodi-mobile-fixed-inline','true');
  }
  spacer=document.createElement('div');
  spacer.setAttribute(SPACER_ATTR,'true');
  spacer.setAttribute('aria-hidden','true');
  header.insertAdjacentElement('afterend',spacer);
  resizeObserver=new ResizeObserver(updateSpacer);
  resizeObserver.observe(header);
  requestAnimationFrame(updateSpacer);
}
function enforce(){
  if(isAdminSurface()){detach();return;}
  installStyle();
  if(!isMobile()){detach();return;}
  const header=findHeader();
  if(header)attach(header);
}
function schedule(){requestAnimationFrame(enforce);}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',enforce,{once:true});
else enforce();
window.addEventListener('resize',schedule,{passive:true});
window.addEventListener('orientationchange',schedule,{passive:true});
mutationObserver=new MutationObserver(schedule);
mutationObserver.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-ekodi-shell-surface']});
})();

/* EKODI-MOBILE-COMPACT-001: hide consecutive duplicate text (e.g. a title repeated right below itself).
 * Only adjacent, text-only siblings with identical short text are affected; the first one stays.
 * Opt out: <html data-ekodi-mobile-compact="off"> or data-ekodi-keep-duplicate on the element. */
(()=>{
'use strict';
if(window.__EKODI_DUPLICATE_TEXT_GUARD_BOOTED)return;
window.__EKODI_DUPLICATE_TEXT_GUARD_BOOTED=true;
const ATTR='data-ekodi-duplicate-text';
const TEXT_TAGS=new Set(['H1','H2','H3','H4','H5','H6','P','SPAN','STRONG','SMALL','DIV','LI']);
function root(){const html=document.documentElement;return html.dataset.ekodiMobileCompact==='off'||String(html.dataset.ekodiShellSurface||'').toLowerCase()==='admin';}
function norm(text){return String(text||'').replace(/\s+/g,' ').trim();}
function textOnly(element){
  if(!element||!TEXT_TAGS.has(element.tagName))return false;
  if(element.hasAttribute('data-ekodi-keep-duplicate'))return false;
  if(element.querySelector('a,button,input,select,textarea,img,svg,video,iframe,[role="button"],[role="tab"]'))return false;
  if(element.children.length>2)return false;
  return true;
}
function markBoxed(){
  document.querySelectorAll('main > :is(section,.section,article),[role="main"] > :is(section,.section,article),[data-ekodi-user-canvas] > :is(section,.section,article)').forEach(section=>{
    const css=getComputedStyle(section);
    const bg=css.backgroundColor;const hasBg=(bg&&bg!=='transparent'&&!/rgba\([^)]*,\s*0\)$/.test(bg))||css.backgroundImage!=='none';
    const hasBorder=parseFloat(css.borderLeftWidth)>0&&css.borderLeftStyle!=='none';
    if(hasBg||hasBorder||css.boxShadow!=='none')section.setAttribute('data-ekodi-mobile-boxed','');
  });
}
function sweep(){
  if(root())return;
  try{markBoxed();}catch{}
  const scope=document.querySelector('main,[role="main"],[data-ekodi-user-canvas]')||document.body;
  if(!scope)return;
  scope.querySelectorAll('h1,h2,h3,h4,h5,h6').forEach(heading=>{
    const label=norm(heading.textContent);
    if(label.length<2||label.length>60||!textOnly(heading))return;
    let next=heading.nextElementSibling;
    while(next&&next.getAttribute(ATTR)==='hidden')next=next.nextElementSibling;
    if(next&&textOnly(next)&&norm(next.textContent)===label)next.setAttribute(ATTR,'hidden');
    const prev=heading.previousElementSibling;
    if(prev&&prev.getAttribute(ATTR)!=='hidden'&&textOnly(prev)&&!/^H[1-6]$/.test(prev.tagName)&&norm(prev.textContent)===label)prev.setAttribute(ATTR,'hidden');
  });
}
let timer=0;
function schedule(){clearTimeout(timer);timer=setTimeout(sweep,120);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();
window.addEventListener('load',schedule,{once:true});
try{new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true});}catch{}
})();
