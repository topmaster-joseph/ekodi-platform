(() => {
  'use strict';
  const tabs = [...document.querySelectorAll('[data-pub-tab]')];
  if (!tabs.length) return;
  const panels = tabs.map(t => document.getElementById(t.getAttribute('aria-controls')));
  const byHash = hash => hash === '#community' ? 'talk' : hash === '#consultation' ? 'consult' : hash === '#pricing' ? 'services' : /^#ws-|^#workspace$/.test(hash) ? 'work' : null;
  function show(id,focus=false) {
    const selected=tabs.find(t=>t.dataset.pubTab===id) || tabs[0];
    tabs.forEach((t,i)=>{const on=t===selected;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;panels[i].hidden=!on;});
    if(focus)selected.focus();
  }
  tabs.forEach((t,i)=>{
    t.addEventListener('click',()=>{show(t.dataset.pubTab);const hash=t.dataset.pubTab==='work'?'#workspace':t.dataset.pubTab==='services'?'#pricing':t.dataset.pubTab==='talk'?'#community':'#consultation';history.replaceState(null,'',hash);});
    t.addEventListener('keydown',e=>{
      const next=e.key==='ArrowRight'?(i+1)%tabs.length:e.key==='ArrowLeft'?(i+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:-1;
      if(next<0)return;e.preventDefault();show(tabs[next].dataset.pubTab,true);
    });
  });
  document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a)return;const u=new URL(a.href,location.href);if(u.origin===location.origin&&u.pathname===location.pathname){const group=byHash(u.hash);if(group)show(group);}},true);
  window.addEventListener('hashchange',()=>{const group=byHash(location.hash);if(group){show(group);document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'});}});
  show(byHash(location.hash)||'work');
  if(byHash(location.hash))requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'}));
})();