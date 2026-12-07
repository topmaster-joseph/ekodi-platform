// Activity-time points on legacy operating spaces (#6739). Pages under
// /ekodichurch and /ekodimission are served with tenant readability only (no
// shared Shell bundle), so nothing started presence there (owner report
// 2026-12-07: 에코디교회 stayed at 0 P). Map the space root to its points site.
const SPACE_SITES={ekodichurch:'church',ekodimission:'mission'};
export function spaceSiteFor(pathname){
  const root=String(pathname||'').split('/').filter(Boolean)[0]?.toLowerCase()||'';
  return Object.prototype.hasOwnProperty.call(SPACE_SITES,root)?SPACE_SITES[root]:'';
}
if(typeof location!=='undefined'&&location.hostname.toLowerCase()==='ekodi.kr'){
  const siteId=spaceSiteFor(location.pathname);
  if(siteId)import('/points-presence.js').then(m=>m.startPresence({siteId})).catch(()=>{});
}
