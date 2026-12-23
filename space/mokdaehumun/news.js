// 조합 첫 화면의 「새 소식」: 전체공개 글과 회의록 요약·결정사항만 불러온다. 실패하면 안내만 남긴다.
const box=document.getElementById('news-list');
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
try{
  const r=await fetch('/api/mokdaehumun/channel/public');if(!r.ok)throw Error('load');
  const {posts}=await r.json();
  box.replaceChildren(...(posts.length?posts.slice(0,30).map(card):[el('p',{className:'org-empty'},'아직 올라온 소식이 없습니다.')]));
  const target=location.hash.startsWith('#news-')&&document.getElementById(location.hash.slice(1));if(target)target.scrollIntoView();
}catch{box.replaceChildren(el('p',{className:'org-empty'},'소식을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.'))}
