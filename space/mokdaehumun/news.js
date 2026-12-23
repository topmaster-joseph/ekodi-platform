// 조합 첫 화면: 탭 전환과, 전체공개 글(회의록은 요약·결정사항)을 종류에 맞는 탭에 넣는 일을 한다.
const LISTS={news:document.getElementById('news-list'),minutes:document.getElementById('minutes-list'),event:document.getElementById('event-list')};
const KIND={notice:'공지',project:'사업 안내',minutes:'회의록',event:'일정'};
const el=(tag,props={},...kids)=>{const n=Object.assign(document.createElement(tag),props);n.append(...kids.flat().filter(Boolean));return n};
const day=v=>{const d=new Date(v);return isNaN(d)?'':d.toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',year:'numeric',month:'long',day:'numeric'})};
function card(p){
  const when=p.on?day(p.on+'T00:00:00+09:00')+(p.time?' '+p.time:''):day(p.publishedAt);
  return el('article',{id:'news-'+p.id},el('small',{},[KIND[p.kind],when,p.place,p.amendedAt?'고침 '+day(p.amendedAt):''].filter(Boolean).join(' · ')),el('h3',{},p.title),
    p.summary&&el('p',{className:'org-pre'},p.summary),
    p.decisions?.length&&el('div',{},el('h4',{},'결정사항'),el('ol',{},p.decisions.map(d=>el('li',{},d)))),
    p.body&&el('details',{},el('summary',{},'자세히 보기'),el('p',{className:'org-pre'},p.body)),
    p.links?.map(l=>el('p',{},el('a',{href:l.url,rel:'noopener noreferrer',target:'_blank'},l.label))),
    p.membersOnly&&el('p',{},el('a',{href:'/mokdaehumun/my#post-'+p.id},'회의록 전문 보기 (조합원 로그인)')));
}
const bar=document.getElementById('mk-tabs'),panels=[...document.querySelectorAll('.tab-panel')];
function show(move){
  const id=decodeURIComponent(location.hash.slice(1)),target=id?document.getElementById(id):null,panel=target?.closest('.tab-panel')||panels[0];
  for(const p of panels)p.hidden=p!==panel;
  for(const a of bar.querySelectorAll('a[href^="#"]'))a.getAttribute('href')==='#'+panel.id?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
  if(!move)return;
  if(!target||target===panel)scrollTo(0,0);else target.scrollIntoView();
}
// 탭과 본문 안의 「관련 예산 보기」 같은 링크 모두 여기서 처리한다. 뒤로 가기로 이전 탭에 돌아간다.
document.addEventListener('click',e=>{
  const a=e.target.closest('main a[href^="#"]');if(!a||e.ctrlKey||e.metaKey||e.shiftKey)return;
  e.preventDefault();const hash=a.getAttribute('href');if(hash!==location.hash)history.pushState(null,'',hash);show(true);
});
addEventListener('popstate',()=>show(true));addEventListener('hashchange',()=>show(true));
show(location.hash!=='');
try{
  const r=await fetch('/api/mokdaehumun/channel/public');if(!r.ok)throw Error('load');
  for(const p of (await r.json()).posts.slice(0,100))(LISTS[p.kind]||LISTS.news).append(card(p));
  if(location.hash.startsWith('#news-'))show(true); // 단톡방 링크의 글은 불러온 뒤에야 생긴다.
}catch{LISTS.news.replaceChildren(el('p',{className:'org-empty'},'새 글을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.'))}
