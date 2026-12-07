import { LEAFLET_JS, LEAFLET_CSS } from './local-region-forest-leaflet-vendor.js';
function clientMain(){
  const root=document.querySelector('[data-forest-project-root]');
  if(!root)return;
  const history=root.querySelector('[data-forest-history]');
  const phase=root.querySelector('[data-forest-phase]');
  const status=root.querySelector('[data-forest-status]');
  const latest=root.querySelector('[data-forest-latest]');
  const latestDate=root.querySelector('[data-forest-latest-date]');
  const next=root.querySelector('[data-forest-next]');
  const categoryLabels={administration:'행정협의',research:'자료조사',field:'현장활동',participation:'주민참여',campus:'목포대',forest:'산림활동',commerce:'상권연계',media:'언론·홍보'};
  const statusLabels={completed:'완료',in_progress:'진행중',planned:'예정',waiting:'회신·대기'};
  const date=value=>{if(!value)return'';const d=new Date(value+'T00:00:00');return Number.isNaN(d.getTime())?value:d.toLocaleDateString('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit'})};
  const el=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=String(text);return node};
  function safeHref(value){try{const url=new URL(String(value||''),location.origin);return ['http:','https:'].includes(url.protocol)?url.href:''}catch{return''}}
  function render(data){
    const project=data.project||{};
    const records=Array.isArray(data.records)?data.records:[];
    phase.textContent=project.phase||'준비 중';
    status.textContent=project.statusText||'추진현황을 정리하고 있습니다.';
    latest.textContent=records[0]?.title||'등록된 활동이 없습니다.';
    latestDate.textContent=date(records[0]?.occurredOn||'');
    const nextRecord=records.find(item=>item.nextAction);
    next.textContent=project.nextStep||nextRecord?.nextAction||'다음 단계를 협의 중입니다.';
    history.replaceChildren();
    for(const record of records){
      const item=el('article','timeline-item');
      item.append(el('div','timeline-date',date(record.occurredOn)));
      const body=el('div','timeline-content');
      body.append(el('h3','',record.title));
      const meta=el('div','timeline-meta');
      meta.append(el('span','chip',categoryLabels[record.category]||record.category||'기록'),el('span','chip status',statusLabels[record.status]||record.status||''));
      if(record.place)meta.append(el('span','chip',record.place));
      body.append(meta);
      if(record.summary)body.append(el('p','',record.summary));
      if(Array.isArray(record.organizations)&&record.organizations.length)body.append(el('p','',record.organizations.join(' · ')));
      if(Array.isArray(record.evidence)&&record.evidence.length){
        const evidence=el('div','evidence');
        for(const source of record.evidence){
          const href=safeHref(source?.url);
          const node=href?document.createElement('a'):document.createElement('span');
          node.textContent=source?.label||source?.type||'근거자료';
          if(href){node.href=href;node.target='_blank';node.rel='noopener noreferrer'}
          evidence.append(node);
        }
        body.append(evidence);
      }
      if(record.nextAction)body.append(el('div','timeline-next','다음 조치 · '+record.nextAction));
      item.append(body);history.append(item);
    }
    if(!history.children.length)history.append(el('div','loading','공개된 추진이력이 없습니다.'));
  }
  const schedule=root.querySelector('[data-forest-schedule]');
  function renderSchedule(records){
    if(!schedule)return;
    const planned=records.filter(item=>item.status==='planned'||item.status==='in_progress');
    schedule.replaceChildren();
    for(const record of planned){const item=el('article','timeline-item');item.append(el('div','timeline-date',date(record.occurredOn)));const body=el('div','timeline-content');body.append(el('h3','',record.title));if(record.place)body.append(el('p','',record.place));item.append(body);schedule.append(item)}
    if(!schedule.children.length)schedule.append(el('div','loading','공개된 예정 활동이 없습니다.'));
  }
  fetch('/api/local-operations/cheonggye/projects/forest',{cache:'no-store'})
    .then(async response=>{const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'이력을 불러오지 못했습니다.');return data})
    .then(data=>{render(data);renderSchedule(Array.isArray(data.records)?data.records:[])})
    .catch(error=>{history.replaceChildren(el('div','loading',error.message));phase.textContent='확인필요';status.textContent='추진현황을 불러오지 못했습니다.';latest.textContent='확인필요';next.textContent='확인필요'});

  // ── 탭: 선택한 내용만 표시, 주소(/cheonggye/forest/<tab>)와 동기화
  const tabLinks=[...root.querySelectorAll('[data-forest-tab]')];
  const panels=[...root.querySelectorAll('[data-forest-tab-panel]')];
  function activate(key,push){
    if(!panels.some(panel=>panel.dataset.forestTabPanel===key))key='overview';
    for(const link of tabLinks){const on=link.dataset.forestTab===key;link.setAttribute('aria-selected',String(on));if(on)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current')}
    for(const panel of panels)panel.hidden=panel.dataset.forestTabPanel!==key;
    root.dataset.forestActiveTab=key;
    if(push)history_.pushState({tab:key},'',key==='overview'?'/cheonggye/forest':'/cheonggye/forest/'+key);
    if(key==='map')ensureMap();
  }
  const history_=window.history;
  for(const link of tabLinks)link.addEventListener('click',event=>{if(event.metaKey||event.ctrlKey||event.shiftKey)return;event.preventDefault();activate(link.dataset.forestTab,true)});
  root.querySelector('[data-forest-tabs]')?.addEventListener('keydown',event=>{
    const index=tabLinks.indexOf(document.activeElement);if(index<0)return;
    const next=event.key==='ArrowRight'?index+1:event.key==='ArrowLeft'?index-1:null;if(next===null)return;
    event.preventDefault();const target=tabLinks[(next+tabLinks.length)%tabLinks.length];target.focus();activate(target.dataset.forestTab,true);
  });
  addEventListener('popstate',()=>{const key=location.pathname.split('/')[3]||'overview';activate(key,false)});

  // ── 후보지 데이터: 공개 API(관리자 검증값) 우선, 실패 시 페이지에 포함된 기준값
  let parcelData=null;
  try{parcelData=JSON.parse(document.getElementById('forest-parcels-data')?.textContent||'null')}catch{parcelData=null}
  const list=root.querySelector('[data-forest-parcel-list]');
  const search=root.querySelector('[data-forest-search]');
  const ownerFilter=root.querySelector('[data-forest-owner-filter]');
  const compareResult=root.querySelector('[data-forest-compare-result]');
  const fmt=n=>n==null?'확인필요':Number(n).toLocaleString('ko-KR');
  const ownerById=id=>(parcelData?.ownershipClasses||[]).find(item=>item.id===id)||{label:'소유구분 미확인',color:'#9aa3a0'};
  function parcels(){return Array.isArray(parcelData?.parcels)?parcelData.parcels:[]}
  function applyFilter(){
    const q=String(search?.value||'').replace(/\s+/g,'').toLowerCase();const owner=ownerFilter?.value||'';
    for(const item of list?.querySelectorAll('[data-parcel-item]')||[]){
      const parcel=parcels().find(p=>p.id===item.dataset.parcelItem);
      const ok=(!q||String(parcel?.lot||'').replace(/\s+/g,'').toLowerCase().includes(q))&&(!owner||parcel?.ownership===owner);
      item.hidden=!ok;
    }
    syncLayers();
  }
  search?.addEventListener('input',applyFilter);ownerFilter?.addEventListener('change',applyFilter);
  function selected(){return [...(list?.querySelectorAll('[data-forest-compare]:checked')||[])].map(input=>input.value)}
  function renderCompare(){
    const ids=selected();if(!compareResult)return;
    if(!ids.length){compareResult.replaceChildren(el('p','note','필지를 선택하면 비교합니다. 조성 가능 면적은 현장조사·협의 후 판단합니다.'));return}
    const chosen=parcels().filter(p=>ids.includes(p.id));
    const total=chosen.reduce((a,p)=>a+(Number(p.areaSqm)||0),0);
    const unknown=chosen.filter(p=>p.areaSqm==null).length;
    const developable=chosen.every(p=>p.developableSqm!=null)?chosen.reduce((a,p)=>a+Number(p.developableSqm),0):null;
    const pending=chosen.filter(p=>p.evaluation?.status!=='scored').length;
    compareResult.replaceChildren(
      el('p','','선택 '+chosen.length+'필지 · 공부면적 합계 '+fmt(total)+'㎡'+(unknown?' (면적 미확인 '+unknown+'건 제외)':'')),
      el('p','','조성 가능 면적: '+(developable==null?'확인필요(현장조사·협의 전)':fmt(developable)+'㎡')+' · 시범숲 목표 '+fmt(parcelData?.pilotTarget?.min)+'~'+fmt(parcelData?.pilotTarget?.max)+'㎡'),
      el('p','note','적합도 평가: '+(pending?'평가 보류 '+pending+'필지(근거자료 없는 항목은 점수를 확정하지 않습니다)':'평가 완료'))
    );
  }
  list?.addEventListener('change',event=>{if(event.target.matches('[data-forest-compare]'))renderCompare()});
  list?.addEventListener('click',event=>{const item=event.target.closest('[data-parcel-item]');if(!item||event.target.matches('input'))return;focusParcel(item.dataset.parcelItem)});
  function focusParcel(id){
    for(const item of list?.querySelectorAll('[data-parcel-item]')||[])item.classList.toggle('is-active',item.dataset.parcelItem===id);
    list?.querySelector('[data-parcel-item="'+CSS.escape(id)+'"]')?.scrollIntoView({block:'nearest'});
    const layer=layers.get(id);
    if(layer&&map){map.fitBounds(layer.getBounds(),{maxZoom:17});layer.openPopup()}
    else if(emptyNote){emptyNote.querySelector('p').textContent='도림리 '+(parcels().find(p=>p.id===id)?.lot||'')+' — 공식 경계 미확보로 지도에 표시하지 않습니다.'}
  }
  function download(name,type,text){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  function csvCell(value){const text=value==null?'':String(value);return /[",\n\r]/.test(text)?'"'+text.replace(/"/g,'""')+'"':text}
  root.querySelectorAll('[data-forest-export]').forEach(button=>button.addEventListener('click',()=>{
    const rows=parcels();const stamp=new Date().toISOString().slice(0,10);
    if(button.dataset.forestExport==='geojson'){
      download('cheonggye-forest-candidates-'+stamp+'.geojson','application/geo+json',JSON.stringify({type:'FeatureCollection',features:rows.map(p=>({type:'Feature',id:p.id,geometry:p.geometry||null,properties:{lot:p.lot,address:p.address,pnu:p.pnu,ownership:ownerById(p.ownership).label,areaSqm:p.areaSqm,schoolIncludedSqm:p.schoolIncludedSqm,boundary:p.geometry?'공식 경계':'경계 미확인',boundarySource:p.boundarySource,crs:p.crs,verifiedOn:p.verifiedOn}}))},null,1));
    }else{
      const head=['지번','주소','PNU','소유구분','공부면적(㎡)','학교시설 편입(㎡)','편입 외(㎡, 사용가능면적 아님)','경계','최종 검증일'];
      const body=rows.map(p=>[p.lot,p.address,p.pnu||'확인필요',ownerById(p.ownership).label,p.areaSqm??'확인필요',p.schoolIncludedSqm??'',p.areaSqm!=null&&p.schoolIncludedSqm!=null?p.areaSqm-p.schoolIncludedSqm:'',p.geometry?'공식 경계':'경계 미확인',p.verifiedOn||'미검증']);
      download('cheonggye-forest-candidates-'+stamp+'.csv','text/csv;charset=utf-8','﻿'+[head,...body].map(r=>r.map(csvCell).join(',')).join('\r\n'));
    }
  }));
  root.querySelector('[data-forest-print]')?.addEventListener('click',()=>print());
  const layout=root.querySelector('[data-forest-map-layout]');const toggle=root.querySelector('[data-forest-view-toggle]');
  if(layout){layout.dataset.mobileView='map';toggle?.addEventListener('click',()=>{const next=layout.dataset.mobileView==='map'?'list':'map';layout.dataset.mobileView=next;toggle.textContent=next==='map'?'목록 보기':'지도 보기';if(next==='map'&&map)setTimeout(()=>map.invalidateSize(),50)})}

  // ── 지도: Leaflet(지연 로딩). 공식 경계가 있는 필지만 그리고, 없는 경계는 절대 생성하지 않는다.
  const canvas=root.querySelector('[data-forest-map]');const emptyNote=canvas?.querySelector('.map-empty');
  const radiusSelect=root.querySelector('[data-forest-radius]');const basemapSelect=root.querySelector('[data-forest-basemap]');
  let map=null,loading=null,baseLayer=null,radiusLayer=null,measure=null;const layers=new Map();
  function loadLeaflet(){
    if(window.L)return Promise.resolve(window.L);
    if(loading)return loading;
    loading=new Promise((resolve,reject)=>{
      const css=document.createElement('link');css.rel='stylesheet';css.href='/cheonggye/local-region-forest-leaflet.css?v=1.9.4';
      const js=document.createElement('script');js.src='/cheonggye/local-region-forest-leaflet.js?v=1.9.4';
      js.onload=()=>resolve(window.L);js.onerror=()=>reject(new Error('지도 라이브러리를 불러오지 못했습니다.'));
      document.head.append(css,js);
    });
    return loading;
  }
  const BASEMAPS={
    osm:['https://tile.openstreetmap.org/{z}/{x}/{y}.png','© OpenStreetMap contributors'],
    satellite:['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}','Tiles © Esri'],
  };
  function setBasemap(L){const key=BASEMAPS[basemapSelect?.value]?basemapSelect.value:'osm';if(baseLayer)map.removeLayer(baseLayer);baseLayer=L.tileLayer(BASEMAPS[key][0],{maxZoom:19,attribution:BASEMAPS[key][1]}).addTo(map)}
  function syncLayers(){
    if(!map)return;
    const visible=new Set([...(list?.querySelectorAll('[data-parcel-item]:not([hidden])')||[])].map(item=>item.dataset.parcelItem));
    for(const [id,layer] of layers){if(visible.has(id))layer.addTo(map);else map.removeLayer(layer)}
  }
  function drawRadius(L){
    if(radiusLayer){map.removeLayer(radiusLayer);radiusLayer=null}
    const anchor=parcelData?.anchor;
    if(!Array.isArray(anchor?.coordinate))return;
    radiusLayer=L.layerGroup([L.marker([anchor.coordinate[1],anchor.coordinate[0]]).bindPopup(anchor.label),L.circle([anchor.coordinate[1],anchor.coordinate[0]],{radius:Number(radiusSelect?.value||500),color:'#164733',fill:false,dashArray:'6 6'})]).addTo(map);
  }
  async function ensureMap(){
    if(map||!canvas)return;
    try{
      const L=await loadLeaflet();
      map=L.map(canvas,{zoomControl:true}).setView([34.913,126.433],14);
      setBasemap(L);basemapSelect?.addEventListener('change',()=>setBasemap(L));
      const bounds=[];
      for(const parcel of parcels()){
        if(!parcel.geometry)continue;
        const owner=ownerById(parcel.ownership);
        const layer=L.geoJSON({type:'Feature',geometry:parcel.geometry},{style:{color:owner.color,weight:2,fillColor:owner.color,fillOpacity:.28}}).bindPopup('도림리 '+parcel.lot+' · '+owner.label+' · '+fmt(parcel.areaSqm)+'㎡');
        layer.on('click',()=>focusParcel(parcel.id));layers.set(parcel.id,layer);layer.addTo(map);bounds.push(layer.getBounds());
      }
      if(bounds.length){map.fitBounds(bounds.reduce((a,b)=>a.extend(b)))}
      drawRadius(L);radiusSelect?.addEventListener('change',()=>drawRadius(L));
      if(emptyNote&&!bounds.length)emptyNote.querySelector('p').textContent='공식 경계 확보 필지가 없어 배경지도만 표시합니다. 지도 중심은 청계면 일대 참고 위치이며 기준점이 아닙니다.';
      if(emptyNote&&bounds.length)emptyNote.hidden=true;
      root.querySelector('[data-forest-measure]')?.addEventListener('click',event=>{
        if(measure){map.removeLayer(measure.line);map.off('click',measure.onClick);measure=null;event.currentTarget.textContent='거리·면적 측정';return}
        const points=[];const line=L.polyline([],{color:'#b9672d'}).addTo(map);
        const onClick=e=>{points.push(e.latlng);line.setLatLngs(points);let d=0;for(let i=1;i<points.length;i++)d+=points[i-1].distanceTo(points[i]);
          let area=0;if(points.length>=3){const R=6378137,rad=Math.PI/180;for(let i=0;i<points.length;i++){const p1=points[i],p2=points[(i+1)%points.length];area+=(p2.lng-p1.lng)*rad*(2+Math.sin(p1.lat*rad)+Math.sin(p2.lat*rad))}area=Math.abs(area*R*R/2)}
          line.bindTooltip('거리 '+fmt(Math.round(d))+'m'+(area?' · 면적 약 '+fmt(Math.round(area))+'㎡':''),{permanent:true}).openTooltip()};
        map.on('click',onClick);measure={line,onClick};event.currentTarget.textContent='측정 종료';
      });
      syncLayers();
    }catch(error){if(emptyNote)emptyNote.querySelector('p').textContent=error.message+' 목록과 공식 지적도 링크를 이용해 주세요.'}
  }
  fetch('/api/local-operations/cheonggye/projects/forest/parcels',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{if(data&&Array.isArray(data.parcels)){parcelData=data;applyFilter();renderCompare()}}).catch(()=>{});
  activate(root.dataset.forestActiveTab||'overview',false);
}
export function localRegionForestLeafletAsset(kind){
  const css=kind==='css';
  return new Response(css?LEAFLET_CSS:LEAFLET_JS,{headers:{'content-type':css?'text/css; charset=utf-8':'text/javascript; charset=utf-8','cache-control':'public, max-age=86400','x-content-type-options':'nosniff','x-ekodi-route':'local-region-forest-leaflet'}});
}
export function localRegionForestPublicScript(){
  return new Response('(()=>{const __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});\n('+clientMain.toString()+')();})();',{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
}
