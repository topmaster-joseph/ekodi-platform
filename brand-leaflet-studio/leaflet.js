/* EKODI Print · Brand Leaflet Studio (web port of the MyMuseum Studio desktop app).
 * Browser-local only: form values in localStorage, reference images in IndexedDB. Nothing is uploaded.
 * CSP-safe: generated markup carries no style attributes; dynamic values go through CSSOM. */
(()=>{
'use strict';
const $=s=>document.querySelector(s);
const FIELDS=[...document.querySelectorAll('[data-k]')];
const DEFAULTS={};FIELDS.forEach(f=>DEFAULTS[f.dataset.k]=f.value);
const KEY={brand:'ekodi-leaflet-brand',use:'ekodi-leaflet-use'};
const THEMES={
  white:['#f3efe8','#1a1a1a','#c8452d'],
  night:['#14161f','#f1ece1','#e9b44c'],
  moss :['#e6e9d8','#1f2a1f','#4a6b3a'],
  rose :['#f6e8e3','#2b1d24','#c4456b']
};
const SERIF='"Noto Serif KR","Nanum Myeongjo","AppleMyungjo","Batang",serif';
const SANS='"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const FONTS={
  serif:[SERIF,SANS],
  sans :[SANS,SANS],
  soft :['"Gowun Batang","Nanum Myeongjo","AppleMyungjo",serif','"Gowun Dodum","Nanum Gothic","Apple SD Gothic Neo",sans-serif']
};
const HEX=/^#[0-9a-f]{6}$/i;
const st={coverSeed:11,workSeed:23,coverImg:null,workImg:null,pick:null,page:0,coverId:null,workId:null};
const V=()=>{const o={};FIELDS.forEach(f=>o[f.dataset.k]=f.value);
  ['cBg','cInk','cAcc'].forEach((k,i)=>{if(!HEX.test(o[k]))o[k]=THEMES.white[i]});
  if(!FONTS[o.font])o.font='serif';return o};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const br=s=>esc(s).replace(/\n/g,'<br>');
const pairs=(s,n)=>s.split('\n').map(l=>l.split('|').map(p=>p.trim())).filter(a=>a[0]).slice(0,n);
const say=(t,err)=>{const el=$('#status');if(el){el.textContent=t||'';el.dataset.error=String(!!err)}};

/* ----- 참고 이미지 저장소 (IndexedDB) ----- */
const DB={
  db:null,
  open(){return this.db||(this.db=new Promise((ok,no)=>{
    if(!window.indexedDB)return no(Error('no-idb'));
    const r=indexedDB.open('ekodi-leaflet',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('refs',{keyPath:'id'});
    r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);
  }))},
  async tx(mode,fn){const db=await this.open();return new Promise((ok,no)=>{
    const t=db.transaction('refs',mode),s=t.objectStore('refs'),out=fn(s);
    t.oncomplete=()=>ok(out&&out.result!==undefined?out.result:undefined);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)})},
  all(){return this.tx('readonly',s=>s.getAll())},
  put(r){return this.tx('readwrite',s=>s.put(r))},
  del(id){return this.tx('readwrite',s=>s.delete(id))}
};
let refs=[];

/* ----- 로고 ----- */
function logo(kind,v){
  const a=v.cAcc,i=v.cInk,b=v.cBg;
  const body={
    dot:`<circle cx="50" cy="50" r="28" fill="${a}"/><circle cx="50" cy="50" r="44" fill="none" stroke="${i}" stroke-width="3"/>`,
    arch:`<path d="M22 88V50a28 28 0 0 1 56 0v38z" fill="${a}"/><path d="M10 88h80" stroke="${i}" stroke-width="4"/>`,
    frame:`<rect x="12" y="12" width="76" height="76" fill="none" stroke="${i}" stroke-width="4"/><rect x="33" y="33" width="34" height="34" fill="${a}"/>`,
    half:`<path d="M10 62a40 40 0 0 1 80 0z" fill="${a}"/><path d="M6 70h88M20 80h60" stroke="${i}" stroke-width="3"/>`,
    initial:`<circle cx="50" cy="50" r="44" fill="${i}"/><text x="50" y="66" text-anchor="middle" font-size="46" font-weight="900" fill="${b}">${esc([...(v.name||'').trim()][0]||'')}</text><circle cx="78" cy="22" r="8" fill="${a}"/>`
  }[kind]||'';
  return `<svg class="lf-logo-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
}

/* ----- 작품(추상화) 생성 ----- */
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function hexHue(hex){
  const r=parseInt(hex.slice(1,3),16)/255,g=parseInt(hex.slice(3,5),16)/255,b=parseInt(hex.slice(5,7),16)/255;
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;let h=0;
  if(d){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60;if(h<0)h+=360}
  return h;
}
const artCache={};
function art(seed,style,w,h,v){
  const key=[seed,style,w,h,v.cBg,v.cInk,v.cAcc].join();
  if(artCache[key])return artCache[key];
  const hue=hexHue(v.cAcc);
  const c=[v.cAcc,`hsl(${hue+40},62%,60%)`,`hsl(${hue+200},38%,30%)`,v.cInk,v.cBg];
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d'),r=rng(seed*977+3);
  g.fillStyle=c[4];g.fillRect(0,0,w,h);
  if(style==='fields'){
    const n=3+Math.floor(r()*2);let y=h*.05;
    for(let i=0;i<n;i++){const hh=(h*.9/n)*(.75+r()*.5),col=c[Math.floor(r()*4)];
      g.save();g.shadowColor=col;g.shadowBlur=40;g.fillStyle=col;g.globalAlpha=.93;
      g.fillRect(w*.1+r()*w*.06,y,w*.8-r()*w*.12,hh*.86);g.restore();y+=hh*.92}
  }else if(style==='circles'){
    for(let i=0;i<16;i++){const x=r()*w,y=r()*h,rad=w*(.04+r()*.24),col=c[Math.floor(r()*4)];
      g.globalAlpha=.55+r()*.4;g.beginPath();g.arc(x,y,rad,0,7);
      if(r()<.7){g.fillStyle=col;g.fill()}else{g.strokeStyle=col;g.lineWidth=2+r()*6;g.stroke()}}
    g.globalAlpha=1;g.strokeStyle=c[3];g.lineWidth=2;
    for(let i=0;i<4;i++){g.beginPath();g.moveTo(r()*w,r()*h);g.lineTo(r()*w,r()*h);g.stroke()}
  }else{
    for(let i=0;i<8;i++){const base=h*.1+i*(h*.11),amp=h*(.03+r()*.07),f=(.004+r()*.008)*800/w,ph=r()*6;
      g.fillStyle=c[i%4];g.globalAlpha=.9;g.beginPath();g.moveTo(0,h);
      for(let x=0;x<=w;x+=6)g.lineTo(x,base+Math.sin(x*f+ph)*amp);
      g.lineTo(w,h);g.closePath();g.fill()}
  }
  g.globalAlpha=1;
  for(let i=0;i<5000;i++){g.fillStyle=r()<.5?'rgba(0,0,0,.05)':'rgba(255,255,255,.07)';g.fillRect(r()*w,r()*h,1.5,1.5)}
  return artCache[key]=cv.toDataURL('image/jpeg',.9);
}
function imgSrc(img,w,h){ // 업로드 사진을 비율에 맞게 잘라 dataURL로
  if(img._c&&img._c[0]===w+'x'+h)return img._c[1];
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d');
  const s=Math.max(w/img.width,h/img.height);g.drawImage(img,(w-img.width*s)/2,(h-img.height*s)/2,img.width*s,img.height*s);
  img._c=[w+'x'+h,cv.toDataURL('image/jpeg',.9)];return img._c[1];
}
const safeSrc=s=>/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)?s:'';

/* ----- 리플릿 그리기 ----- */
function render(){
  syncUse();
  const v=V(),[hf,bf]=FONTS[v.font];
  const root=document.documentElement.style;
  root.setProperty('--bg',v.cBg);root.setProperty('--ink',v.cInk);root.setProperty('--accent',v.cAcc);
  root.setProperty('--headf',hf);root.setProperty('--bodyf',bf);

  const brandRow=`<div class="brandrow">${logo(v.logo,v)}<span>${esc(v.name)}</span></div>`;
  const coverSrc=st.coverImg?imgSrc(st.coverImg,600,640):art(st.coverSeed,v.coverStyle,600,640,v);
  const workSrc=st.workImg?imgSrc(st.workImg,600,720):art(st.workSeed,v.wStyle,600,720,v);
  const spare=refs.filter(r=>r.id!==st.coverId&&r.id!==st.workId);
  const exh=pairs(v.exh,4).map((p,i)=>`<div class="item">${spare[i]?`<img class="thumb" alt="" src="${safeSrc(spare[i].src)}">`:''}<span class="n">${String(i+1).padStart(2,'0')}</span><b>${esc(p[0])}</b><span>${esc(p[1]||'')}${p[2]?' · '+esc(p[2]):''}</span></div>`).join('');
  const moodImgs=refs.slice(0,6).map(r=>`<div><img alt="" src="${safeSrc(r.src)}"></div>`).join('');
  const chip=hex=>`<i data-bgc="${hex}"></i>`;
  const mood=`<div class="panel-p mood">
     <div class="mood-head"><div><p class="kicker">Mood board</p><div class="h1">참고 무드보드</div></div>${brandRow}</div><div class="rule"></div>
     ${moodImgs?`<div class="mood-grid">${moodImgs}</div>`:`<div class="mood-empty">② 참고 자료에 이미지를 넣으면 여기에 모입니다</div>`}
     <div class="mood-chips">${chip(v.cBg)}${chip(v.cInk)}${chip(v.cAcc)}
       <span class="muted">${esc(v.cBg.toUpperCase())} · ${esc(v.cInk.toUpperCase())} · ${esc(v.cAcc.toUpperCase())}</span></div></div>`;
  const info=pairs(v.info,4).map(p=>`<div class="info"><small>${esc(p[0])}</small><b>${esc(p[1]||'')}</b></div>`).join('');
  const kws=v.kw.split(',').map(s=>s.trim()).filter(Boolean).map(k=>`<span class="kw">${esc(k)}</span>`).join('');
  const sw=(n,hex)=>`<div class="sw">${chip(hex)}<div><b>${n}</b><span>${hex.toUpperCase()}</span></div></div>`;

  const outside=`
   <div class="panel-p"><!-- 안쪽 접힘면 : 관람 안내 -->
     <p class="kicker">Visit</p><div class="h2">관람 안내</div><div class="rule"></div>
     ${info}
     <div class="mt22"><p class="kicker">Contact</p>
       <div>${esc(v.addr)}<br>${esc(v.tel)}<br>${esc(v.web)}</div></div>
     <div class="foot"><span>${esc(v.en)}</span><span>${esc(v.issue)}</span></div>
   </div>
   <div class="panel-p p-center"><!-- 뒷표지 -->
     <div class="logo120">${logo(v.logo,v)}</div>
     <div class="h1 back-name">${esc(v.name)}</div>
     <div class="muted spaced">${esc(v.en)}</div>
     <div class="rule center"></div>
     <div class="hf tag17">${esc(v.tag)}</div>
     <div class="back-contact">${esc(v.sns)}<br>${esc(v.web)}</div>
   </div>
   <div class="panel-p p-flush"><!-- 표지 -->
     <img class="art cover-art" alt="" src="${coverSrc}">
     <div class="cover-body">
       <p class="kicker">${esc(v.issue)}</p>
       <div class="h1 cover-title">${esc(v.title)}</div>
       <div class="muted cover-sub">${esc(v.sub)}</div>
     </div>
     <div class="foot">${brandRow}<span></span></div>
   </div>`;
  const inside=`
   <div class="panel-p"><!-- 인사말 -->
     <p class="kicker">Welcome</p><div class="h1 greet-title">${esc(v.gTitle)}</div><div class="rule"></div>
     <div class="greet-body">${br(v.greet)}</div>
     <div class="foot">${brandRow}<span></span></div>
   </div>
   <div class="panel-p"><!-- 이달의 작품 -->
     <p class="kicker">Work of the month</p>
     <img class="art work-art" alt="" src="${workSrc}">
     <div class="h2">${esc(v.wTitle)}</div>
     <div class="work-artist">${esc(v.wArtist)}</div>
     <div class="work-desc">${br(v.wDesc)}</div>
   </div>
   <div class="panel-p"><!-- 전시 소식 -->
     <p class="kicker">Exhibitions</p><div class="h2">전시 소식</div><div class="rule"></div>
     ${exh}
     <div class="foot"><span>${esc(v.name)}</span><span>${esc(v.sns)}</span></div>
   </div>`;
  const guide=`
   <div class="panel-p p-left">
     <p class="kicker">Brand identity</p>
     <div class="logo150">${logo(v.logo,v)}</div>
     <div class="h1">${esc(v.name)}</div>
     <div class="muted spaced28">${esc(v.en)}</div>
     <div class="rule"></div><div class="hf tag18">${esc(v.tag)}</div>
   </div>
   <div class="panel-p">
     <p class="kicker">Color</p><div class="h2">컬러</div><div class="rule"></div>
     ${sw('배경',v.cBg)}${sw('글자',v.cInk)}${sw('포인트',v.cAcc)}
     <p class="kicker gap">Keywords</p>${kws}
   </div>
   <div class="panel-p">
     <p class="kicker">Typography</p><div class="h2">글꼴</div><div class="rule"></div>
     <div class="hf type-sample">가나다<br>Aa</div>
     <div class="hf type-head">제목 글꼴 — ${esc(v.name)}</div>
     <div class="type-body">본문 글꼴 — ${esc(v.gTitle)}. ${esc(v.tag)}.</div>
     <p class="kicker gap">Tone</p>
     <div class="tone">짧고 차분하게, 도슨트가 속삭이듯. 설명보다 질문을 남기는 말투.</div>
   </div>`;
  const sheet=(i,body)=>`<div class="wrap${i===st.page?'':' hide'}"><div class="sheet">${body}</div></div>`;
  const host=$('#sheets');
  host.innerHTML=sheet(0,outside)+sheet(1,inside)+sheet(2,guide)+sheet(3,mood);
  applyScale();
  host.querySelectorAll('[data-bgc]').forEach(el=>{if(HEX.test(el.dataset.bgc))el.style.background=el.dataset.bgc});
  document.querySelectorAll('#toolbar [data-p]').forEach(b=>{const on=+b.dataset.p===st.page;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  try{localStorage.setItem(KEY.brand,JSON.stringify(v))}catch(e){}
}
function scale(){
  const s=$('#stage'),w=(s.clientWidth-16)/1122;
  if(window.matchMedia('(max-width:900px)').matches)return Math.max(.2,Math.min(1,w));
  return Math.max(.2,Math.min(1.6,(s.clientWidth-32)/1122,(s.clientHeight-32)/794))||1;
}
function applyScale(){
  const sz=scale();
  document.querySelectorAll('#sheets .wrap').forEach(w=>{
    w.style.width=1122*sz+'px';w.style.height=794*sz+'px';
    w.firstElementChild.style.transform=`scale(${sz})`;
  });
}

/* ----- 이벤트 ----- */
let raf=0;const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(render)};
FIELDS.forEach(f=>f.addEventListener('input',()=>{
  if(['cBg','cInk','cAcc'].includes(f.dataset.k))$('#theme').value='custom';
  schedule();
}));
$('#theme').addEventListener('change',e=>{
  const t=THEMES[e.target.value];if(!t)return;
  ['cBg','cInk','cAcc'].forEach((k,i)=>document.querySelector(`[data-k=${k}]`).value=t[i]);render();
});
document.querySelector('[data-k=coverStyle]').addEventListener('input',()=>{st.coverId=null;saveUse()});
document.querySelector('[data-k=wStyle]').addEventListener('input',()=>{st.workId=null;saveUse()});
$('#coverSeed').onclick=()=>{st.coverId=null;st.coverSeed=Math.floor(Math.random()*1e6);saveUse();render()};
$('#workSeed').onclick=()=>{st.workId=null;st.workSeed=Math.floor(Math.random()*1e6);saveUse();render()};
$('#coverPick').onclick=()=>{st.pick='cover';$('#pf').click()};
$('#workPick').onclick=()=>{st.pick='work';$('#pf').click()};
$('#pf').onchange=e=>{addFiles(e.target.files,st.pick);e.target.value=''};

/* ----- 탭 / 페이지 ----- */
function tab(n){$('#tabInput').hidden=n!==1;$('#tabRef').hidden=n!==2;
  $('#t1').classList.toggle('on',n===1);$('#t2').classList.toggle('on',n===2)}
$('#t1').onclick=()=>tab(1);$('#t2').onclick=()=>tab(2);
document.querySelectorAll('#toolbar [data-p]').forEach(b=>b.onclick=()=>{st.page=+b.dataset.p;render()});

/* ----- 참고 자료 ----- */
const imgCache={};
function imgOf(id){const r=refs.find(x=>x.id===id);if(!r)return null;
  if(!imgCache[id]){const im=new Image();im.onload=schedule;im.src=safeSrc(r.src);imgCache[id]=im}
  return imgCache[id].complete&&imgCache[id].naturalWidth?imgCache[id]:null}
function syncUse(){st.coverImg=st.coverId?imgOf(st.coverId):null;st.workImg=st.workId?imgOf(st.workId):null}
function saveUse(){try{localStorage.setItem(KEY.use,JSON.stringify({coverId:st.coverId,workId:st.workId,coverSeed:st.coverSeed,workSeed:st.workSeed}))}catch(e){}}
function listRefs(){
  $('#refList').innerHTML=refs.map(r=>`<div class="ref"><img alt="참고 이미지" src="${safeSrc(r.src)}" data-z="${esc(r.id)}"><div class="rb">
    <button type="button" data-a="cover" data-id="${esc(r.id)}" class="${st.coverId===r.id?'on':''}">표지로</button>
    <button type="button" data-a="work" data-id="${esc(r.id)}" class="${st.workId===r.id?'on':''}">작품으로</button>
    <button type="button" data-a="color" data-id="${esc(r.id)}">색 추출</button>
    <button type="button" data-a="del" data-id="${esc(r.id)}">삭제</button></div></div>`).join('');
}
function addFiles(files,use){
  [...files].filter(f=>/^image\//.test(f.type)).forEach(f=>{
    const im=new Image(),url=URL.createObjectURL(f);
    im.onload=async()=>{
      URL.revokeObjectURL(url);
      const s=Math.min(1,1600/Math.max(im.width,im.height)),cv=document.createElement('canvas');
      cv.width=Math.round(im.width*s);cv.height=Math.round(im.height*s);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
      const r={id:'r'+Date.now()+Math.floor(Math.random()*1e4),src:cv.toDataURL('image/jpeg',.85),at:Date.now()};
      refs.push(r);
      try{await DB.put(r)}catch(e){say('이 브라우저에서는 참고 이미지를 저장할 수 없어 이번 작업 중에만 유지됩니다.')}
      if(use==='cover')st.coverId=r.id;
      else if(use==='work')st.workId=r.id;
      else if(!st.coverId)st.coverId=r.id;       // 자동: 표지
      else if(!st.workId)st.workId=r.id;         // 자동: 이달의 작품
      saveUse();listRefs();render();
      if(refs.length===1&&$('#autoColor').checked)extractColors(r.id,true); // 자동: 색 추출
    };
    im.onerror=()=>{URL.revokeObjectURL(url);say('이미지를 읽지 못했습니다: '+f.name)};
    im.src=url;
  });
}
$('#drop').onclick=()=>$('#rf').click();
$('#rf').onchange=e=>{addFiles(e.target.files,null);e.target.value=''};
$('#drop').ondragover=e=>{e.preventDefault();$('#drop').classList.add('over')};
$('#drop').ondragleave=()=>$('#drop').classList.remove('over');
$('#drop').ondrop=e=>{e.preventDefault();$('#drop').classList.remove('over');addFiles(e.dataTransfer.files,null)};
$('#refList').onclick=async e=>{
  const z=e.target.dataset.z;if(z){const r=refs.find(x=>x.id===z);if(r){$('#lbi').src=safeSrc(r.src);$('#lb').hidden=false}return}
  const a=e.target.dataset.a,id=e.target.dataset.id;if(!a)return;
  if(a==='cover'){st.coverId=st.coverId===id?null:id}
  else if(a==='work'){st.workId=st.workId===id?null:id}
  else if(a==='del'){refs=refs.filter(r=>r.id!==id);delete imgCache[id];if(st.coverId===id)st.coverId=null;if(st.workId===id)st.workId=null;try{await DB.del(id)}catch(e){}}
  else if(a==='color'){extractColors(id);return}
  saveUse();listRefs();render();
};
$('#lb').onclick=()=>{$('#lb').hidden=true};
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#lb').hidden=true});

function extractColors(id,silent){
  const ref=refs.find(r=>r.id===id);if(!ref)return;
  const im=new Image();
  im.onload=()=>{
    const cv=document.createElement('canvas');cv.width=cv.height=48;const g=cv.getContext('2d');g.drawImage(im,0,0,48,48);
    const d=g.getImageData(0,0,48,48).data,b={};
    for(let i=0;i<d.length;i+=4){const k=(d[i]>>5)+','+(d[i+1]>>5)+','+(d[i+2]>>5);const o=(b[k]=b[k]||{n:0,r:0,g:0,b:0});o.n++;o.r+=d[i];o.g+=d[i+1];o.b+=d[i+2]}
    const cs=Object.values(b).sort((x,y)=>y.n-x.n).slice(0,10).map(o=>{const r=o.r/o.n,g=o.g/o.n,bl=o.b/o.n,mx=Math.max(r,g,bl),mn=Math.min(r,g,bl);
      return{r,g,b:bl,l:(0.299*r+0.587*g+0.114*bl)/255,s:mx?(mx-mn)/mx:0}});
    const hex=c=>'#'+[c.r,c.g,c.b].map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
    const light=[...cs].sort((a,b)=>b.l-a.l)[0],dark=[...cs].sort((a,b)=>a.l-b.l)[0];
    const acc=[...cs].sort((a,b)=>b.s*(1-Math.abs(b.l-.5))-a.s*(1-Math.abs(a.l-.5)))[0];
    let bg=hex(light),ink=hex(dark);
    if(light.l-dark.l<.45){const lb=light.l>.5;bg=lb?hex(light):'#14161f';ink=lb?'#1a1a1a':'#f1ece1'}
    const set=(k,v)=>document.querySelector(`[data-k=${k}]`).value=v;
    set('cBg',bg);set('cInk',ink);set('cAcc',hex(acc));$('#theme').value='custom';render();
    say('참고 이미지에서 브랜드 색을 가져왔습니다.');if(!silent)tab(1);
  };
  im.src=safeSrc(ref.src);
}

/* ----- 저장 / 불러오기 ----- */
const doPrint=()=>{say('인쇄 창에서 "PDF로 저장", 여백 "없음", "배경 그래픽" 켜기를 선택하세요.');window.print()};
$('#print').onclick=doPrint;

/* ----- 인쇄용 PDF 생성 (브라우저 안에서만, 외부 라이브러리 없음) -----
 * 각 지면을 SVG foreignObject로 300 PPI 캔버스에 그린 뒤 JPEG 페이지로 묶는다. */
const PPI_SCALE=3.125;                                  // 1122 px(96dpi) → 3506 px ≈ 300 PPI on 297 mm
const PRINT_FORMAT='A4 3단 접지 리플릿 · 297×210 mm';
let cssCache='';
async function sheetCanvas(index){
  if(!cssCache){const r=await fetch('/print/leaflets/leaflet.css',{cache:'force-cache'});if(!r.ok)throw Error('css');cssCache=(await r.text()).replace(/@page[^}]*\}/g,'').replace(/@media screen\{[^{}]*\{[^}]*\}\}/g,'');} // no fold guides in the print file
  const src=document.querySelectorAll('#sheets .sheet')[index];if(!src)throw Error('sheet');
  const clone=src.cloneNode(true);clone.style.transform='none';
  const rs=document.documentElement.style,vars=['--bg','--ink','--accent','--headf','--bodyf'].map(k=>k+':'+rs.getPropertyValue(k)).join(';');
  const W=Math.round(1122*PPI_SCALE),H=Math.round(794*PPI_SCALE);
  // Built as text (not setAttribute) so the page CSP never sees an inline style; the SVG image document is isolated.
  const attr=v=>v.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
  const css=cssCache.replace(/<\//g,'<\\/').replace(/]]>/g,']]&gt;');
  const xhtml='<div xmlns="http://www.w3.org/1999/xhtml" style="'+attr(vars+';width:1122px;height:794px;transform:scale('+PPI_SCALE+');transform-origin:0 0')+'"><style><![CDATA['+css+']]></style>'+new XMLSerializer().serializeToString(clone)+'</div>';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'"><foreignObject x="0" y="0" width="'+W+'" height="'+H+'">'+xhtml+'</foreignObject></svg>';
  // data: (not blob:) — Chromium taints canvases drawn from blob: SVG with foreignObject.
  const url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
  {
    const im=new Image();im.decoding='sync';im.src=url;
    await new Promise((ok,no)=>{im.onload=ok;im.onerror=()=>no(Error('svg_image'))});
    if(im.decode)await im.decode().catch(()=>{});
    const cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
    g.fillStyle='#fff';g.fillRect(0,0,W,H);g.drawImage(im,0,0,W,H);
    await new Promise(r=>setTimeout(r,120));g.drawImage(im,0,0,W,H);   // Safari: embedded images decode on the 2nd paint
    return cv;
  }
}
const jpegOf=cv=>new Promise((ok,no)=>{try{cv.toBlob(b=>b?ok(b):no(Error('jpeg')),'image/jpeg',.9)}catch(e){no(e)}});
function pdfOf(pages){ // pages: [{jpeg:Uint8Array,w,h}] → A4 landscape PDF, one full-bleed image per page
  const enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const put=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);len+=b.length};
  const obj=(n,body,stream)=>{offs[n]=len;put(n+' 0 obj\n'+body);if(stream){put('\nstream\n');put(stream);put('\nendstream')}put('\nendobj\n')};
  const A4W=841.89,A4H=595.28,n=pages.length,kids=[];
  put('%PDF-1.4\n');put(new Uint8Array([37,226,227,207,211,10]));
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');
  pages.forEach((p,i)=>kids.push((4+i*3)+' 0 R'));
  obj(2,'<< /Type /Pages /Count '+n+' /Kids ['+kids.join(' ')+'] >>');
  obj(3,'<< /Producer (EKODI Print Brand Leaflet Studio) /Creator (ekodi.kr/print/leaflets) >>');
  pages.forEach((p,i)=>{
    const pg=4+i*3,ct=pg+1,im=pg+2,draw=enc.encode('q '+A4W+' 0 0 '+A4H+' 0 0 cm /Im0 Do Q');
    obj(pg,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+A4W+' '+A4H+'] /Resources << /XObject << /Im0 '+im+' 0 R >> >> /Contents '+ct+' 0 R >>');
    obj(ct,'<< /Length '+draw.length+' >>',draw);
    obj(im,'<< /Type /XObject /Subtype /Image /Width '+p.w+' /Height '+p.h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+p.jpeg.length+' >>',p.jpeg);
  });
  const total=4+n*3,xref=len;let x='xref\n0 '+total+'\n0000000000 65535 f \n';
  for(let i=1;i<total;i++)x+=String(offs[i]).padStart(10,'0')+' 00000 n \n';
  put(x+'trailer\n<< /Size '+total+' /Root 1 0 R /Info 3 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
let making=false;
async function makePdf(indexes){
  if(making)throw Error('busy');making=true;
  const btns=['#order','#order2','#pdf','#pdf2','#saveDesign'].map(s=>$(s)).filter(Boolean);btns.forEach(b=>b.disabled=true);
  const keep=st.page;
  try{
    render();await (document.fonts?document.fonts.ready:Promise.resolve());
    const pages=[];
    for(const i of indexes){
      say('인쇄용 PDF를 만드는 중입니다… ('+(pages.length+1)+'/'+indexes.length+'쪽)');
      const cv=await sheetCanvas(i);
      pages.push({jpeg:new Uint8Array(await (await jpegOf(cv)).arrayBuffer()),w:cv.width,h:cv.height});
      cv.width=cv.height=1;                                            // free mobile canvas memory early
    }
    const blob=pdfOf(pages);
    if(blob.size>20*1024*1024)throw Error('too_large');
    return blob;
  }finally{making=false;st.page=keep;btns.forEach(b=>b.disabled=false)}
}
const pdfFail=e=>{
  const m=e&&e.message==='too_large'?'PDF가 20MB를 넘었습니다. 참고 이미지 수를 줄여 다시 시도하세요.'
    :e&&e.message==='busy'?'이미 PDF를 만드는 중입니다.'
    :'이 브라우저에서는 PDF 자동 생성이 되지 않았습니다. 「인쇄 창」으로 PDF를 저장한 뒤 인쇄 주문센터에서 첨부해 주세요.';
  say(m,true);
};
const fileStamp=()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'-'+z(d.getHours())+z(d.getMinutes())};
const printTitle=()=>{const v=V();return (v.name.trim()+' · '+v.title.trim()).replace(/^ · | · $/g,'').slice(0,80)||'브랜드 리플릿'};
function quantity(){const n=Number($('#qty').value);return Number.isInteger(n)&&n>=1&&n<=100000?n:null}
async function downloadPdf(){
  try{const blob=await makePdf([0,1,2,3]);const a=document.createElement('a'),url=URL.createObjectURL(blob);
    a.href=url;a.download='브랜드리플릿_'+fileStamp()+'.pdf';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
    say('PDF 4쪽(겉면·안쪽면·브랜드 가이드·무드보드)을 만들었습니다. '+Math.ceil(blob.size/1024).toLocaleString('ko-KR')+' KB');
  }catch(e){pdfFail(e)}
}
$('#pdf').onclick=downloadPdf;$('#pdf2').onclick=downloadPdf;

/* ----- 인쇄 주문으로 넘기기: 같은 출처 IndexedDB 1회 전달 (URL·서버에 파일을 싣지 않음) ----- */
function handoffPut(rec){return new Promise((ok,no)=>{
  if(!window.indexedDB)return no(Error('no_idb'));
  const r=indexedDB.open('ekodi-print-handoff',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('files');r.onerror=()=>no(r.error);
  r.onsuccess=()=>{const t=r.result.transaction('files','readwrite');t.objectStore('files').put(rec,'leaflet');
    t.oncomplete=()=>{r.result.close();ok()};t.onerror=t.onabort=()=>{r.result.close();no(t.error)}};
})}
async function startOrder(){
  const q=quantity();if(!q){say('인쇄 수량은 1~100,000 사이의 정수로 입력하세요.',true);tab(1);$('#qty').focus();return}
  let blob;try{blob=await makePdf([0,1])}catch(e){pdfFail(e);return}
  try{await handoffPut({blob,at:Date.now(),name:'brand-leaflet-'+fileStamp()+'.pdf',title:printTitle(),format:PRINT_FORMAT,quantity:q})}
  catch{say('이 브라우저에서는 파일을 주문센터로 넘길 수 없습니다. 「PDF 파일 만들기」로 저장한 뒤 주문센터에서 첨부해 주세요.',true);return}
  say('인쇄용 PDF를 만들었습니다. 인쇄 주문센터로 이동합니다…');
  location.assign('/print/orders/#leaflet-handoff');
}
$('#order').onclick=startOrder;$('#order2').onclick=startOrder;

/* ----- '내 시안' 보관함 저장 (RLS: 로그인 회원 본인 소유만, 회원 한도 30건·150MB, 관리자 무제한) ----- */
const SB={api:'https://renzehysxirjilvdxacv.supabase.co',key:'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',session:'sb-renzehysxirjilvdxacv-auth-token'};
const isUuid=v=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v||'');
function sbSession(){try{const raw=JSON.parse(localStorage.getItem(SB.session)||'null'),s=raw&&(raw.currentSession||raw.session||raw);
  if(!s||!isUuid(s.user&&s.user.id)||!s.access_token||Number(s.expires_at||0)*1000<Date.now()+30000)return null;return{id:s.user.id,token:s.access_token}}catch{return null}}
const sbReq=(a,path,o={})=>fetch(SB.api+path,{...o,cache:'no-store',headers:{apikey:SB.key,authorization:'Bearer '+a.token,...(o.headers||{})}});
async function sbJson(a,path,o){const r=await sbReq(a,path,o);if(!r.ok)throw Error('http_'+r.status);return r.json()}
const sha256=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
const memberCheck=()=>sbSession();
async function verifyStored(a,row){
  const r=await sbReq(a,'/storage/v1/object/authenticated/ekodi-print-designs/'+a.id+'/'+row.id+'/original.pdf');
  if(!r.ok)return false;const b=await r.blob();return b.size===row.byte_size&&await sha256(b)===row.sha256;
}
async function saveDesign(){
  const a=memberCheck();if(!a){$('#saveRow').hidden=true;say('내 시안 보관함은 에코디 통합 로그인 후 사용할 수 있습니다. 「인쇄 주문」을 누르면 로그인 안내로 이어집니다.',true);return}
  let blob;try{blob=await makePdf([0,1])}catch(e){pdfFail(e);return}
  const btn=$('#saveDesign');btn.disabled=true;
  try{
    say('내 시안 보관함에 저장하는 중입니다…');
    const hash=await sha256(blob),title=printTitle();
    const params=new URLSearchParams({select:'*',owner_id:'eq.'+a.id,product_key:'eq.booklets',sha256:'eq.'+hash});
    let row=(await sbJson(a,'/rest/v1/print_design_library?'+params)).find(r=>r.title===title&&r.format_label===PRINT_FORMAT);
    if(!row){
      const body={id:crypto.randomUUID(),owner_id:a.id,product_key:'booklets',title,format_label:PRINT_FORMAT,file_name:'brand-leaflet-'+fileStamp()+'.pdf',file_extension:'pdf',sha256:hash,byte_size:blob.size};
      const res=await sbReq(a,'/rest/v1/print_design_library?select=*',{method:'POST',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify(body)});
      if(res.status===403)throw Error('quota');
      if(res.ok)row=(await res.json())[0];
      else if(res.status===409)row=(await sbJson(a,'/rest/v1/print_design_library?'+params)).find(r=>r.title===title&&r.format_label===PRINT_FORMAT);
      if(!row)throw Error('catalog_write');
    }
    if(!(await verifyStored(a,row))){
      const up=await sbReq(a,'/storage/v1/object/ekodi-print-designs/'+a.id+'/'+row.id+'/original.pdf',{method:'POST',headers:{'content-type':'application/pdf','x-upsert':'false'},body:blob});
      if(!up.ok&&up.status!==409)throw Error('upload');
      if(!(await verifyStored(a,row)))throw Error('integrity');
    }
    say('「'+title+'」을(를) 내 시안 보관함에 저장했습니다 · 원본 SHA-256 재검증 완료. 보관함에서 다시 선택해 견적을 요청할 수도 있습니다.');
  }catch(e){say(e&&e.message==='quota'?'보관함 한도(회원 1인 30건·150MB)에 도달해 저장하지 못했습니다. 「인쇄 주문」으로 바로 견적을 요청할 수 있습니다.':'내 시안 저장을 완료하지 못했습니다. 로그인 상태와 연결을 확인한 뒤 다시 시도하세요. (같은 원본은 중복 저장되지 않습니다)',true)}
  finally{btn.disabled=false}
}
$('#saveDesign').onclick=saveDesign;
$('#saveRow').hidden=!memberCheck();
window.addEventListener('storage',e=>{if(e.key===SB.session||e.key===null)$('#saveRow').hidden=!memberCheck()});
$('#exp').onclick=()=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(V(),null,2)],{type:'application/json'}));
  a.href=url;a.download='브랜드리플릿_설정.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('#imp').onclick=()=>$('#jf').click();
$('#jf').onchange=e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  if(f.size>200000){say('설정 파일이 너무 큽니다.');return}
  f.text().then(t=>{const o=JSON.parse(t);if(!o||typeof o!=='object')throw Error('bad');load(o);$('#theme').value='custom';render();say('설정 파일을 불러왔습니다.')})
   .catch(()=>say('설정 파일을 읽지 못했습니다. 이 스튜디오에서 저장한 .json 파일인지 확인하세요.'))};
$('#reset').onclick=()=>{if(confirm('입력 내용을 처음 상태로 되돌릴까요? (참고 이미지는 유지됩니다)')){load(DEFAULTS);$('#theme').value='white';render()}};
function load(o){FIELDS.forEach(f=>{const v=o[f.dataset.k];if(typeof v!=='string')return;
  if(f.tagName==='SELECT'&&![...f.options].some(x=>x.value===v))return;
  if(f.type==='color'&&!HEX.test(v))return;
  f.value=v.slice(0,2000)})}
let rt=0;window.addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(applyScale,80)});
window.addEventListener('beforeprint',()=>document.querySelectorAll('#sheets .wrap').forEach(w=>{w.style.width='';w.style.height=''}));
window.addEventListener('afterprint',applyScale);

/* ----- 시작 ----- */
try{const s=localStorage.getItem(KEY.brand);if(s){load(JSON.parse(s));$('#theme').value='custom'}}catch(e){}
try{const u=JSON.parse(localStorage.getItem(KEY.use)||'{}');['coverId','workId'].forEach(k=>{if(typeof u[k]==='string')st[k]=u[k]});
  ['coverSeed','workSeed'].forEach(k=>{if(Number.isFinite(u[k]))st[k]=u[k]})}catch(e){}
render();
DB.all().then(rows=>{refs=(rows||[]).filter(r=>r&&typeof r.id==='string'&&safeSrc(r.src)).sort((a,b)=>(a.at||0)-(b.at||0));
  if(st.coverId&&!refs.some(r=>r.id===st.coverId))st.coverId=null;
  if(st.workId&&!refs.some(r=>r.id===st.workId))st.workId=null;
  listRefs();render()}).catch(()=>{});
document.fonts&&document.fonts.ready.then(render);
})();
