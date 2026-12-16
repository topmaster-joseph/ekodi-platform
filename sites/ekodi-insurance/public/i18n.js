/* EKODI Insurance native i18n.
 * - Follows the platform language system (window.EKODIUserLanguage, cookie
 *   ekodi_locale on .ekodi.kr, localStorage ekodi_user_locale) so a choice made
 *   on /insurance, /insurance/advisor, /insurance/support or any EKODI site is kept.
 * - Translates Korean source text with the insurance catalog (i18n-catalog.js),
 *   which is the per-service registry entry for the central language registry.
 * - Adds a visible "한국어 | English" toggle to the insurance header.
 * New locales (vi, zh-CN, ne, id, th) only need a catalog entry plus central
 * publication; this engine never shows a locale that has no catalog. */
(() => {
  'use strict';
  if (window.EKODIInsuranceI18n) return;
  const REG = window.EKODI_INSURANCE_I18N || { sourceLocale: 'ko-KR', catalogs: {} };
  const SOURCE = 'ko-KR';
  const STORAGE_KEY = 'ekodi_user_locale';
  const COOKIE_KEY = 'ekodi_locale';
  const KO = /[가-힣]/;
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const SKIP = 'script,style,noscript,template,svg,code,pre,textarea,[data-ins-native],[data-ins-i18n-ignore],[data-ekodi-language-control],.ins-lang-toggle';
  const textOriginals = new Map();
  const attrOriginals = new Map();
  let active = SOURCE;
  let applying = false;
  let observer = null;
  let installing = false;
  let appliedOnce = false;
  const page = () => (location.pathname.replace(/^\/insurance/, '').replace(/\/$/, '') || '/');

  const ALIASES = { ko: 'ko-KR', 'ko-kr': 'ko-KR', en: 'en', 'en-us': 'en', 'en-gb': 'en' };
  for (const locale of Object.keys(REG.catalogs || {})) ALIASES[locale.toLowerCase()] = locale;
  const normalize = (value) => ALIASES[String(value || '').trim().toLowerCase()] || ALIASES[String(value || '').trim().toLowerCase().split('-')[0]] || '';
  const available = () => [SOURCE, ...Object.keys(REG.catalogs || {})];
  const shell = () => window.EKODIUserLanguage;
  const shellReady = (locale) => { const s = shell(); return !s || typeof s.isLocaleReady !== 'function' ? true : s.isLocaleReady(locale); };
  // Native locales ship a reviewed catalog in code and are published in config/language-registry.js.
  // They must not disappear when the runtime readiness API is briefly unavailable (CF quota circuit, 404).
  const NATIVE = () => [...(REG.nativeLocales || [SOURCE])].filter((locale) => available().includes(locale));
  const PREF_KEY = 'ekodi_insurance_locale';
  const readPref = () => { try { return normalize(localStorage.getItem(PREF_KEY)); } catch { return ''; } };
  const writePref = (locale) => { try { localStorage.setItem(PREF_KEY, locale); } catch {} };
  const selectable = () => available().filter((locale) => locale === SOURCE || NATIVE().includes(locale) || shellReady(locale));
  let ensuring = false;
  function ensureNativeReady() {
    const s = shell();
    if (ensuring || !s?.setReadyLocales || !s.getReadyLocales) return;
    const current = [...s.getReadyLocales()];
    const missing = NATIVE().filter((locale) => !current.includes(locale));
    if (!missing.length) return;
    ensuring = true;
    try { s.setReadyLocales([...current, ...missing]); } finally { ensuring = false; }
    const pref = readPref();
    if (pref && pref !== normalize(s.getLocale?.())) s.setLocale(pref);
  }

  function readCookie() { try { const hit = document.cookie.split(';').map((v) => v.trim()).find((v) => v.startsWith(`${COOKIE_KEY}=`)); return hit ? normalize(decodeURIComponent(hit.slice(COOKIE_KEY.length + 1))) : ''; } catch { return ''; } }
  function readStorage() { try { return normalize(localStorage.getItem(STORAGE_KEY)); } catch { return ''; } }
  function initialLocale() {
    if (shell()?.getLocale) return normalize(shell().getLocale()) || SOURCE;
    let query = ''; try { query = normalize(new URL(location.href).searchParams.get('lang')); } catch {}
    return query || readCookie() || readStorage() || normalize(navigator.languages?.[0] || navigator.language) || SOURCE;
  }
  function persist(locale) {
    try { localStorage.setItem(STORAGE_KEY, locale); } catch {}
    try { const domain = /(^|\.)ekodi\.kr$/.test(location.hostname) ? '; Domain=.ekodi.kr' : ''; document.cookie = `${COOKIE_KEY}=${encodeURIComponent(locale)}${domain}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`; } catch {}
  }

  const clean = (value) => String(value || '').replace(/\s+/g, ' ').trim();
  function compiledPatterns(catalog) {
    if (!catalog.__compiled) catalog.__compiled = (catalog.patterns || []).map(([source, replacement]) => [new RegExp(`^${source}$`), replacement]);
    return catalog.__compiled;
  }
  function translate(value, locale = active) {
    const catalog = REG.catalogs?.[locale];
    const key = clean(value);
    if (!catalog || !key || !KO.test(key)) return null;
    if (Object.prototype.hasOwnProperty.call(catalog.text || {}, key)) return catalog.text[key];
    for (const [regex, replacement] of compiledPatterns(catalog)) if (regex.test(key)) return key.replace(regex, (...groups) => replacement.replace(/\$(\d)/g, (_, i) => translate(groups[Number(i)], locale) ?? groups[Number(i)]));
    return null;
  }
  const skipped = (element) => !element || Boolean(element.closest(SKIP));

  function translateTree(rootNode) {
    if (!rootNode || active === SOURCE) return;
    applying = true;
    try {
      if (rootNode.nodeType === Node.TEXT_NODE) { translateText(rootNode); return; }
      const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT);
      let node; while ((node = walker.nextNode())) translateText(node);
      const elements = rootNode.querySelectorAll ? [rootNode, ...rootNode.querySelectorAll('[placeholder],[title],[aria-label],[alt]')] : [];
      for (const element of elements) translateAttrs(element);
    } finally { applying = false; }
  }
  function translateText(node) {
    if (skipped(node.parentElement)) return;
    const original = textOriginals.has(node) ? textOriginals.get(node) : node.nodeValue;
    const translated = translate(original);
    if (translated == null) return;
    const lead = original.match(/^\s*/)[0], tail = original.match(/\s*$/)[0];
    if (!textOriginals.has(node)) textOriginals.set(node, original);
    const next = `${lead}${translated}${tail}`;
    if (node.nodeValue !== next) node.nodeValue = next;
  }
  function translateAttrs(element) {
    if (!element?.getAttribute || skipped(element.parentElement) || element.closest('[data-ins-native],[data-ins-i18n-ignore],.ins-lang-toggle')) return;
    for (const name of ATTRS) {
      if (!element.hasAttribute(name)) continue;
      let stored = attrOriginals.get(element);
      const original = stored?.has(name) ? stored.get(name) : element.getAttribute(name);
      const translated = translate(original);
      if (translated == null) continue;
      if (!stored) { stored = new Map(); attrOriginals.set(element, stored); }
      if (!stored.has(name)) stored.set(name, original);
      element.setAttribute(name, translated);
    }
  }
  function restore() {
    applying = true;
    for (const [node, original] of textOriginals) if (node.isConnected) node.nodeValue = original;
    for (const [element, attrs] of attrOriginals) if (element.isConnected) for (const [name, value] of attrs) element.setAttribute(name, value);
    textOriginals.clear(); attrOriginals.clear();
    applying = false;
  }
  function applyMeta() {
    const meta = REG.meta?.[page()];
    if (!meta) return;
    const pick = (field) => (active === SOURCE ? meta[field]?.[SOURCE] : meta[field]?.[active]) || meta[field]?.[SOURCE];
    if (pick('title')) document.title = pick('title');
    const desc = document.querySelector('meta[name="description"]');
    if (desc && pick('description')) desc.setAttribute('content', pick('description'));
  }
  function applyNativePairs() {
    for (const node of document.querySelectorAll('[data-ko][data-en]')) node.textContent = active === 'en' ? node.dataset.en : node.dataset.ko;
  }
  function apply(locale) {
    const next = available().includes(locale) ? locale : SOURCE;
    const changed = next !== active;
    // INS-I18N-PERF-001: one language click reaches here twice (shell event + setLocale).
    // Re-restoring and re-translating the whole page for the same locale froze slow phones.
    if (!changed && appliedOnce) { syncToggle(); return; }
    appliedOnce = true;
    restore();
    active = next;
    document.documentElement.lang = active === SOURCE ? 'ko' : active;
    document.documentElement.dataset.insuranceLocale = active;
    applyMeta(); applyNativePairs();
    if (active !== SOURCE && document.body) translateTree(document.body);
    syncToggle();
    if (changed) window.dispatchEvent(new CustomEvent('ekodi-insurance:locale', { detail: { locale: active } }));
  }
  function setLocale(locale) {
    const next = normalize(locale) || SOURCE;
    writePref(next);
    ensureNativeReady();
    const s = shell();
    if (s?.setLocale) { s.setLocale(next); apply(normalize(s.getLocale?.()) || next); return active; }
    persist(next); apply(next); return active;
  }

  // Prefer the insurance page's own header. The shared shell may prepend a temporary fallback
  // <header> that it later removes; installing into it made the toggle disappear in production.
  function header() {
    for (const selector of ['.advisor-topbar', '.topbar', 'body > header:not([class*="ekodi-user-ui"]):not([data-ekodi-user-header-fallback])']) {
      const node = document.querySelector(selector);
      if (node) return node;
    }
    return null;
  }
  function syncToggle() {
    const box = document.querySelector('.ins-lang-toggle');
    if (!box || !box.isConnected || !header()?.contains(box)) { if (!installing) { installing = true; try { box?.remove(); installToggle(); } finally { installing = false; } } return; }
    const choices = selectable();
    const hide = choices.length < 2;
    if (box.hidden !== hide) box.hidden = hide;
    for (const button of box.querySelectorAll('button')) {
      const pressed = String(button.dataset.locale === active);
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
      const off = !choices.includes(button.dataset.locale);
      if (button.hidden !== off) button.hidden = off;
    }
  }
  function installToggle() {
    const host = header();
    if (!host) return;
    if (host.querySelector('.ins-lang-toggle')) return syncToggle();
    const box = document.createElement('div');
    box.className = 'ins-lang-toggle';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Language / 언어');
    const shortLabels = { 'ko-KR': 'KO', en: 'EN', vi: 'VI', 'zh-CN': '中', ne: 'NE', id: 'ID', th: 'TH' };
    const labels = { 'ko-KR': '한국어', en: 'English', vi: 'Tiếng Việt', 'zh-CN': '中文', ne: 'नेपाली', id: 'Bahasa', th: 'ไทย' };
    available().forEach((locale, index) => {
      if (index) { const sep = document.createElement('span'); sep.textContent = '|'; sep.setAttribute('aria-hidden', 'true'); box.append(sep); }
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.locale = locale; button.lang = locale === SOURCE ? 'ko' : locale;
      const full = document.createElement('span'); full.className = 'lang-full'; full.textContent = labels[locale] || locale;
      const short = document.createElement('span'); short.className = 'lang-short'; short.setAttribute('aria-hidden', 'true'); short.textContent = shortLabels[locale] || locale.slice(0, 2).toUpperCase();
      button.setAttribute('aria-label', labels[locale] || locale);
      button.append(full, short);
      button.addEventListener('click', () => setLocale(locale));
      box.append(button);
    });
    const slot = host.querySelector('.ins-header-actions');
    if (slot) slot.prepend(box); else host.append(box);
    syncToggle();
  }
  function observe() {
    if (observer || !document.body) return;
    observer = new MutationObserver((records) => {
      if (!document.querySelector('.ins-lang-toggle')?.isConnected) syncToggle();
      if (applying || active === SOURCE) return;
      for (const record of records) {
        if (record.type === 'characterData') { if (!textOriginals.has(record.target)) translateTree(record.target); continue; }
        if (record.type === 'attributes') { attrOriginals.get(record.target)?.delete(record.attributeName); translateAttrs(record.target); continue; }
        for (const node of record.addedNodes) translateTree(node);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function missing() {
    if (active === SOURCE) return [];
    const out = new Set();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node; while ((node = walker.nextNode())) { if (skipped(node.parentElement) || node.parentElement?.closest('[hidden]')) continue; const value = clean(node.nodeValue); if (KO.test(value)) out.add(value); }
    return [...out];
  }
  function boot() {
    // Native catalog owns these regions; keep the platform auto-catalog from rewriting them.
    for (const node of document.querySelectorAll('main,.topbar,.advisor-topbar,body > footer')) node.setAttribute('data-ekodi-auto-i18n-ignore', 'insurance-native');
    installToggle();
    ensureNativeReady();
    apply(normalize(readPref()) && !shell() ? readPref() : initialLocale());
    observe();
    window.addEventListener('ekodi:locale-change', (event) => {
      const locale = normalize(event.detail?.locale) || SOURCE;
      // A readiness drop is not the visitor's choice; any other change (incl. other EKODI sites) is.
      if (!['readiness-change', 'unsupported-locale-fallback', 'initial'].includes(event.detail?.source)) writePref(locale);
      apply(locale);
    });
    window.addEventListener('ekodi:user-header-ready', syncToggle);
    // The shared shell resolves published locales asynchronously and records them on <html>;
    // re-sync whenever that readiness changes instead of relying on a fixed polling window.
    try { new MutationObserver(() => { ensureNativeReady(); syncToggle(); const s = shell(); if (s?.getLocale && normalize(s.getLocale()) !== active) apply(normalize(s.getLocale()) || SOURCE); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ekodi-ready-locales'] }); } catch {}
    let checks = 0; const timer = setInterval(() => { ensureNativeReady(); syncToggle(); if (shell() && normalize(shell().getLocale?.()) !== active) apply(normalize(shell().getLocale())); if (++checks > 20) clearInterval(timer); }, 500);
  }
  window.EKODIInsuranceI18n = Object.freeze({
    version: REG.version || 'unversioned',
    getLocale: () => active,
    lang: () => (active === SOURCE ? 'ko' : active),
    setLocale, translate: (value, locale) => translate(value, normalize(locale) || active), missing,
    locales: () => available(), plannedLocales: () => [...(REG.plannedLocales || [])]
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();
