// LEDGER-EVIDENCE-001 (2026-12-26): 수입·지출 내역별 증빙 이미지 공통 화면. 찍기·고르기·크게 보기·삭제.
// 부르는 화면이 load(id)→Blob, upload(Blob)→목록, remove(id)→목록 을 넘긴다. 이미지는 로그인 토큰으로만 읽는다.
export const EVIDENCE_ACCEPT='image/*';
// 2026-12-28 회장 요청: 휴대폰에서 빨리 올라가도록 글자가 읽히는 가장 작은 크기로 줄인다.
const MAX_BYTES=450_000,MAX_AREA=1_900_000,MAX_SIDE=6000;
const el=(tag,attrs={},...kids)=>{const n=document.createElement(tag);for(const[k,v]of Object.entries(attrs)){if(v==null||v===false)continue;if(k==='class')n.className=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else n.setAttribute(k,v===true?'':v)}for(const k of kids)if(k!=null)n.append(k);return n};
const urls=new Map();

// 긴 영수증·화면 갈무리도 글자가 읽히도록 한 변이 아니라 전체 넓이로 줄이고, 위치정보(EXIF)는 다시 저장하며 없앤다.
export async function prepareImage(file){
  const bitmap=await createImageBitmap(file).catch(()=>null);
  if(!bitmap)throw new Error(`「${file.name||'선택한 파일'}」은 이 기기에서 이미지로 열 수 없습니다. JPG·PNG 사진으로 올려 주세요.`);
  let scale=Math.min(1,Math.sqrt(MAX_AREA/(bitmap.width*bitmap.height)),MAX_SIDE/Math.max(bitmap.width,bitmap.height));
  try{
    for(let round=0;round<5;round+=1,scale*=.8){
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const quality of [.7,.55]){
        const blob=await new Promise(done=>canvas.toBlob(done,'image/jpeg',quality));
        if(blob&&blob.size<=MAX_BYTES)return blob;
      }
    }
  }finally{bitmap.close?.()}
  throw new Error('이미지를 올릴 수 있는 크기로 줄이지 못했습니다.');
}
// 사이트 보안정책(img-src 'self' data:)이 blob: 주소를 막으므로 data: 주소로 보인다.
const dataUrl=blob=>new Promise((done,fail)=>{const r=new FileReader();r.onload=()=>done(r.result);r.onerror=()=>fail(r.error);r.readAsDataURL(blob)});
async function imageUrl(id,load){if(!urls.has(id))urls.set(id,await dataUrl(await load(id)));return urls.get(id)}
const drop=id=>urls.delete(id);

// 「사이트관리」 안에서는 화면이 내용 길이만큼 긴 틀(iframe)에 들어 있어, 지금 눈에 보이는 부분에 맞춰 띄운다.
function placeInView(box){
  try{
    const frame=window.frameElement;if(!frame)return;
    const r=frame.getBoundingClientRect(),top=Math.max(0,-r.top),height=Math.min(window.parent.innerHeight,r.bottom)-Math.max(0,r.top);
    if(height<200)return;
    box.style.margin=`${Math.round(top+height*.03)}px auto 0`;box.style.height=`${Math.round(height*.94)}px`;
  }catch{}
}

function openViewer(title,url){
  const back=document.activeElement;
  const box=el('dialog',{class:'lev-viewer','aria-label':title},el('div',{class:'lev-bar'},el('strong',{},title),el('a',{href:url,download:`${title.replace(/[^가-힣a-zA-Z0-9 ._-]/g,' ').replace(/\s+/g,' ').trim()||'증빙'}.jpg`},'저장'),el('button',{type:'button',onclick:()=>box.close()},'닫기')),el('div',{class:'lev-view'},el('img',{src:url,alt:title})));
  box.addEventListener('click',e=>{if(e.target===box)box.close()});
  box.addEventListener('close',()=>{box.remove();back?.focus?.()});
  document.body.append(box);placeInView(box);box.showModal();
}

export function evidencePanel({title,noun='증빙',items=[],canManage=true,canDelete=canManage,load,upload,remove,onItems=()=>{},onError=()=>{},onClose=null}){
  styles();
  let list=items,busy=false;
  const status=el('p',{class:'lev-status',role:'status','aria-live':'polite'});
  const photos=el('div',{class:'lev-list'});
  const say=(text,kind='')=>{status.textContent=text;status.dataset.kind=kind};
  const setBusy=v=>{busy=v;root.toggleAttribute('data-busy',v);root.querySelectorAll('input,button').forEach(n=>{n.disabled=v})};
  const failed=e=>{say(e.message,'error');onError(e)};
  async function send(input){
    const files=[...(input.files||[])];input.value='';if(!files.length||busy)return;
    setBusy(true);let done=0;
    try{for(const file of files){say(`⏳ ${noun} 업로드하는 중입니다… (${done+1}/${files.length})`);list=await upload(await prepareImage(file));done+=1;onItems(list)}draw();setBusy(false);say(`${noun} ${done}장을 올렸습니다.`,'ok')}
    catch(e){draw();setBusy(false);failed(done?Object.assign(new Error(`${done}장은 올렸고 나머지는 올리지 못했습니다. ${e.message}`),{code:e.code,status:e.status}):e)}
  }
  async function erase(item){
    if(busy||!confirm('이 이미지를 삭제합니다. 삭제한 이미지는 되돌릴 수 없습니다.'))return;
    setBusy(true);say('삭제하는 중입니다.');
    try{list=await remove(item.id);drop(item.id);onItems(list);draw();setBusy(false);say(`${noun} 1장을 삭제했습니다.`,'ok')}catch(e){setBusy(false);failed(e)}
  }
  function draw(){
    photos.replaceChildren(...(list.length?list.map((item,i)=>{
      const name=`${noun} ${i+1}`,img=el('img',{alt:name}),open=el('button',{type:'button',class:'lev-thumb','aria-label':`${name} 크게 보기`},img);
      imageUrl(item.id,load).then(u=>{img.src=u;open.addEventListener('click',()=>openViewer(`${title} ${name}`,u))}).catch(()=>{open.replaceChildren('불러오지 못함');open.classList.add('lev-missing')});
      return el('figure',{},open,el('figcaption',{},el('span',{},String(item.uploadedAt||'').slice(0,10)),canDelete?el('button',{type:'button',class:'lev-delete','aria-label':`${name} 삭제`,onclick:()=>erase(item)},'삭제'):null));
    }):[el('p',{class:'lev-empty'},`등록된 ${noun} 없음`)]));
  }
  const pick=(label,attrs)=>{const input=el('input',{type:'file',accept:EVIDENCE_ACCEPT,...attrs,onchange:()=>send(input)});return el('label',{class:'lev-pick'},label,input)};
  const root=el('div',{class:'lev-panel'},el('strong',{class:'lev-title'},title),photos,
    canManage||onClose?el('div',{class:'lev-actions'},canManage?pick('이미지 선택',{multiple:true}):null,canManage?pick('사진 찍기',{capture:'environment'}):null,onClose?el('button',{type:'button',onclick:onClose},'닫기'):null):null,status);
  draw();
  return root;
}

function styles(){
  if(document.querySelector('style[data-ledger-evidence]'))return;
  document.head.append(el('style',{'data-ledger-evidence':''},`.lev-panel{display:grid;gap:8px;padding:8px;background:#f5f8fb;border-radius:8px;min-width:0;color:#1f2933}.lev-title{font-size:.9rem;overflow-wrap:anywhere}.lev-list{display:flex;flex-wrap:wrap;gap:8px}.lev-list figure{margin:0;width:104px}.lev-thumb{display:grid;place-items:center;width:104px;height:104px;padding:0;border:1px solid #c9ced6;border-radius:8px;background:#fff;overflow:hidden;cursor:zoom-in;font:inherit;font-size:.75rem;color:#52606d}.lev-thumb img{width:100%;height:100%;object-fit:cover}.lev-thumb img:not([src]){visibility:hidden}.lev-missing{cursor:default}.lev-list figcaption{display:flex;justify-content:space-between;align-items:center;gap:4px;font-size:.74rem;color:#52606d;margin-top:2px}.lev-panel .lev-delete{font:inherit;color:#b42318;background:none;border:0;padding:6px 2px;cursor:pointer}.lev-empty,.lev-status{margin:0;font-size:.85rem;color:#52606d}.lev-status:empty{display:none}.lev-status[data-kind=error]{color:#b42318}.lev-status[data-kind=ok]{color:#1b7a3d}.lev-actions{display:flex;flex-wrap:wrap;gap:6px}.lev-pick,.lev-actions>button{position:relative;display:inline-flex;align-items:center;min-height:38px;box-sizing:border-box;padding:0 14px;border:1px solid #c9ced6;border-radius:8px;background:#fff;color:#1f2933;font:inherit;font-size:.9rem;cursor:pointer}.lev-pick:first-child{background:#1f4f8f;border-color:#1f4f8f;color:#fff}.lev-pick input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.lev-pick:focus-within{outline:2px solid #1f4f8f;outline-offset:2px}.lev-panel[data-busy] .lev-actions{opacity:.5;pointer-events:none}.lev-viewer{width:min(96vw,1000px);height:min(94vh,1200px);max-width:none;max-height:none;padding:0;border:0;border-radius:10px;background:#111;color:#fff;overflow:hidden}.lev-viewer[open]{display:flex;flex-direction:column}.lev-viewer::backdrop{background:rgba(0,0,0,.7)}.lev-bar{display:flex;align-items:center;gap:8px;padding:8px 10px}.lev-bar strong{flex:1;min-width:0;font-size:.9rem;overflow-wrap:anywhere}.lev-bar a,.lev-bar button{flex:none;font:inherit;font-size:.88rem;padding:7px 12px;border:1px solid #666;border-radius:8px;background:#222;color:#fff;text-decoration:none;cursor:pointer}.lev-view{flex:1;min-height:0;overflow:auto;display:grid;place-items:center}.lev-view img{max-width:100%;height:auto}`));
}
