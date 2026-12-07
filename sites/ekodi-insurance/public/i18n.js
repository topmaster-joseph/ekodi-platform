/* EKODI Insurance language layer (INS-I18N-001)
 * - One insurance language registry aligned with the platform locale codes
 *   (config/language-registry.js): ko-KR and en are published; others are
 *   registered as "planned" so new catalogs can be added without code changes.
 * - Preference order matches the EKODI shell: ?lang → ekodi_locale cookie →
 *   ekodi_user_locale storage → browser language. A user's explicit choice is
 *   written back to the same cookie/storage so it follows the user across
 *   /insurance, /insurance/advisor and every other EKODI site.
 * - Reviewed catalogs (i18n-en.js) translate text nodes, selected attributes,
 *   <title> and meta description. Dynamic content is re-translated through a
 *   MutationObserver. Elements marked [data-i18n-skip] (user-entered text) are
 *   never translated.
 */
(()=>{
'use strict';
if(window.EKODIInsuranceI18n)return;
const SOURCE='ko-KR';
const STORAGE_KEY='ekodi_user_locale';
const COOKIE_KEY='ekodi_locale';
const PARAM_KEY='lang';
const LOCALES=Object.freeze([
  Object.freeze({locale:'ko-KR',aliases:['ko','ko-kr'],short:'한국어',htmlLang:'ko',status:'source'}),
  Object.freeze({locale:'en',aliases:['en','en-us','en-gb'],short:'English',htmlLang:'en',status:'published'}),
  Object.freeze({locale:'vi',aliases:['vi','vi-vn'],short:'Tiếng Việt',htmlLang:'vi',status:'planned'}),
  Object.freeze({locale:'zh-CN',aliases:['zh','zh-cn','zh-hans'],short:'中文',htmlLang:'zh-CN',status:'planned'}),
  Object.freeze({locale:'ne',aliases:['ne','ne-np'],short:'नेपाली',htmlLang:'ne',status:'planned'}),
  Object.freeze({locale:'id',aliases:['id','id-id','in'],short:'Bahasa Indonesia',htmlLang:'id',status:'planned'}),
  Object.freeze({locale:'th',aliases:['th','th-th'],short:'ไทย',htmlLang:'th',status:'planned'})
]);
const CATALOGS=window.__EKODI_INSURANCE_I18N__||{};
const ALIASES=new Map();
for(const item of LOCALES){ALIASES.set(item.locale.toLowerCase(),item.locale);for(const a of item.aliases)ALIASES.set(a,item.locale);}
const normalize=value=>ALIASES.get(String(value||'').trim().toLowerCase())||'';
const published=()=>LOCALES.filter(item=>item.status!=='planned'&&(item.locale===SOURCE||CATALOGS[item.locale]));
const isPublished=locale=>published().some(item=>item.locale===locale);
const norm=value=>String(value||'').replace(/\s+/g,' ').trim();
const ATTRS=['placeholder','title','aria-label','alt'];
const originalText=new Map();
const originalAttr=new Map();
let active=SOURCE;
let applying=false;
let scheduled=false;
const original={title:document.title,description:document.querySelector('meta[name="description"]')?.getAttribute('content')||''};

function readCookie(){try{const hit=String(document.cookie||'').split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE_KEY+'='));return normalize(hit?decodeURIComponent(hit.slice(COOKIE_KEY.length+1)):'');}catch{return'';}}
function readStorage(){try{return normalize(localStorage.getItem(STORAGE_KEY));}catch{return'';}}
function browserLocale(){for(const lang of navigator.languages||[navigator.language]){const hit=normalize(lang)||normalize(String(lang||'').split('-')[0]);if(hit)return hit;}return SOURCE;}
function initial(){
  let query='';try{query=normalize(new URL(location.href).searchParams.get(PARAM_KEY));}catch{}
  const pick=query||readCookie()||readStorage()||browserLocale();
  return isPublished(pick)?pick:SOURCE;
}
function persist(locale){
  try{localStorage.setItem(STORAGE_KEY,locale);}catch{}
  try{const domain=/(^|\.)ekodi\.kr$/.test(location.hostname)?'; Domain=.ekodi.kr':'';document.cookie=`${COOKIE_KEY}=${encodeURIComponent(locale)}${domain}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol==='https:'?'; Secure':''}`;}catch{}
}
function lookup(text,locale=active){
  const catalog=CATALOGS[locale];if(!catalog)return'';
  const key=norm(text);if(!key)return'';
  const hit=catalog.items?.[key];if(typeof hit==='string')return hit;
  for(const [pattern,replacement] of catalog.patterns||[]){const re=new RegExp(`^${pattern}$`);if(re.test(key))return key.replace(re,replacement);}
  return'';
}
function skipped(element,textNode=false){return!element||Boolean(element.closest(textNode?'script,style,noscript,template,code,pre,textarea,[data-i18n-skip],[data-ins-lang-toggle]':'script,style,noscript,template,[data-i18n-skip],[data-ins-lang-toggle]'));}
function restore(){
  applying=true;
  for(const [node,value] of originalText)if(node.isConnected)node.nodeValue=value;
  for(const [element,attrs] of originalAttr)if(element.isConnected)for(const [name,value] of attrs)element.setAttribute(name,value);
  originalText.clear();originalAttr.clear();
  document.title=original.title;
  document.querySelector('meta[name="description"]')?.setAttribute('content',original.description);
  applying=false;
}
function translateTree(root=document.body){
  if(!root||active===SOURCE)return;
  applying=true;
  try{
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
    while((node=walker.nextNode())){
      if(originalText.has(node)||skipped(node.parentElement,true))continue;
      const value=node.nodeValue||'';if(!/[가-힣]/.test(value))continue;
      const next=lookup(value);if(!next)continue;
      originalText.set(node,value);
      node.nodeValue=(value.match(/^\s*/)?.[0]||'')+next+(value.match(/\s*$/)?.[0]||'');
    }
    const scope=root.querySelectorAll?root:document;
    for(const element of scope.querySelectorAll('[placeholder],[title],[aria-label],[alt]')){
      if(skipped(element))continue;
      for(const name of ATTRS){
        if(!element.hasAttribute(name))continue;
        const value=element.getAttribute(name)||'';if(!/[가-힣]/.test(value))continue;
        const next=lookup(value);if(!next)continue;
        let stored=originalAttr.get(element);if(!stored){stored=new Map();originalAttr.set(element,stored);}
        if(!stored.has(name))stored.set(name,value);
        element.setAttribute(name,next);
      }
    }
    const title=lookup(original.title);if(title)document.title=title;
    const description=lookup(original.description);if(description)document.querySelector('meta[name="description"]')?.setAttribute('content',description);
  }finally{applying=false;}
}
function renderToggles(){
  for(const host of document.querySelectorAll('[data-ins-lang-toggle]')){
    const items=published();
    if(host.dataset.rendered!==items.map(i=>i.locale).join('|')){
      host.replaceChildren();
      host.setAttribute('role','group');
      host.setAttribute('aria-label','Language / 언어');
      items.forEach((item,index)=>{
        if(index){const sep=document.createElement('span');sep.className='ins-lang-sep';sep.setAttribute('aria-hidden','true');sep.textContent='|';host.append(sep);}
        const button=document.createElement('button');
        button.type='button';button.className='ins-lang-option';button.lang=item.htmlLang;button.dataset.locale=item.locale;button.textContent=item.short;
        button.addEventListener('click',()=>setLocale(item.locale));
        host.append(button);
      });
      host.dataset.rendered=items.map(i=>i.locale).join('|');
    }
    for(const button of host.querySelectorAll('button[data-locale]'))button.setAttribute('aria-pressed',String(button.dataset.locale===active));
  }
}
function syncLinks(){
  // Keep the chosen language on links between the two insurance sites so a
  // shared link opens in the language that was being viewed.
  for(const link of document.querySelectorAll('a[data-ins-keep-lang]')){
    try{const url=new URL(link.getAttribute('href'),location.href);if(active===SOURCE)url.searchParams.delete(PARAM_KEY);else url.searchParams.set(PARAM_KEY,active);link.setAttribute('href',url.pathname+url.search+url.hash);}catch{}
  }
}
function apply(locale,{save=true,emit=true}={}){
  const next=isPublished(normalize(locale))?normalize(locale):SOURCE;
  const changed=next!==active;
  if(changed||next===SOURCE)restore();
  active=next;
  const meta=LOCALES.find(item=>item.locale===next);
  document.documentElement.lang=meta?.htmlLang||'ko';
  document.documentElement.dataset.insLocale=next;
  if(save)persist(next);
  translateTree();
  renderToggles();
  syncLinks();
  if(emit&&changed)window.dispatchEvent(new CustomEvent('ekodi:insurance-locale-change',{detail:{locale:next}}));
  return next;
}
function setLocale(locale){
  const next=apply(locale,{save:true,emit:true});
  try{const url=new URL(location.href);if(url.searchParams.has(PARAM_KEY)){url.searchParams.set(PARAM_KEY,next);history.replaceState(history.state,'',url);}}catch{}
  return next;
}
function schedule(){if(scheduled||applying)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;translateTree();renderToggles();syncLinks();});}
window.EKODIInsuranceI18n=Object.freeze({
  locales:LOCALES,
  published:()=>published().map(item=>item.locale),
  getLocale:()=>active,
  setLocale,
  t:(text)=>active===SOURCE?String(text):(lookup(text)||String(text)),
  isEnglish:()=>active==='en',
  refresh:schedule
});
function boot(){
  apply(initial(),{save:false,emit:true});
  new MutationObserver(()=>{if(!applying)schedule();}).observe(document.body,{childList:true,subtree:true,characterData:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
