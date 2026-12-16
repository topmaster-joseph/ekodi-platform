'use strict';
(()=>{
  const root=document.getElementById('centralTracks'),status=document.getElementById('centralStatus');
  const query=document.getElementById('search'),category=document.getElementById('categoryFilter');
  if(!root||!status||!query||!category)return;
  let tracks=[],loaded=false;
  const node=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n};
  function draw(){
    if(!loaded)return;
    const q=query.value.trim().toLowerCase(),c=category.value;
    const filtered=tracks.filter(t=>(!c||t.category===c)&&(!q||(t.title+' '+t.artist).toLowerCase().includes(q)));
    root.replaceChildren();
    status.textContent=tracks.length?'권리 확인된 중앙 카탈로그 · 공개 재생은 아직 준비 중':'권리 확인을 마친 공개 음원이 아직 등록되지 않았습니다.';
    if(!filtered.length){root.append(node('p',tracks.length?'검색 조건과 일치하는 중앙 음원이 없습니다.':'등록된 음원이 없습니다. 내 음악은 계속 이용할 수 있습니다.','muted'));return}
    for(const t of filtered){const row=node('article','','central-track');row.append(node('strong',t.title),node('p',t.artist+' · '+t.category,'small'),node('p',t.licenseLabel,'notice'));root.append(row)}
  }
  async function load(){
    status.textContent='중앙 카탈로그 확인 중…';
    try{
      const r=await fetch('/music/api/catalog',{method:'GET',credentials:'omit',cache:'no-store',headers:{accept:'application/json'}});
      if(!r.ok)throw new Error('catalog_http');
      const d=await r.json();
      if(d.ok!==true||d.schemaVersion!==1||d.playbackEnabled!==false||!Array.isArray(d.tracks))throw new Error('catalog_schema');
      tracks=d.tracks.filter(t=>t&&['title','artist','category','licenseLabel'].every(k=>typeof t[k]==='string'));
      loaded=true;draw();
    }catch{loaded=false;root.replaceChildren();status.textContent='중앙 카탈로그를 불러오지 못했습니다. 내 음악 재생은 계속 이용할 수 있습니다.';const retry=node('button','다시 확인');retry.type='button';retry.addEventListener('click',load,{once:true});root.append(retry)}
  }
  query.addEventListener('input',draw);category.addEventListener('change',draw);void load();
})();
