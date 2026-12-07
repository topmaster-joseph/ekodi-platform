/* Private pre-order library. All reads/writes remain RLS-scoped; no order is created here. */
'use strict';
(()=>{
const $=id=>document.getElementById(id), panel=$('printDesignLibrary');
const API='https://renzehysxirjilvdxacv.supabase.co', KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_', SESSION='sb-renzehysxirjilvdxacv-auth-token';
const products={cards:'명함',banners:'현수막',flyers:'전단지',posters:'포스터',stickers:'스티커',booklets:'리플릿·책자'};
const formats={cards:'명함 양면 90×50 mm',banners:'현수막 3000×900 mm',flyers:'A4 세로 4분할 재단',posters:'A3',stickers:'업체 협의',booklets:'A5'};
const types={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'};
const presets=Object.freeze({
 'cgma-assembly-banner':{kind:'banners',title:'2026년 제3회 청계면상인회 정기총회 현수막',format:'3000×1000 mm',quantity:1,name:'2026_청계면상인회_정기총회_배너.png',bytes:1774273,hash:'b9b4121487468856b2a0e0072bb1158590a40e340631c83b7519352af274fbd9',type:'image/png',source:'/print/originals/cgma-assembly-2026-banner.png',notes:'일시 12월 17일(목) 오후 3~4시 · 장소 청계면도시재생센터 · 수량 1개 · 예산 4만원 이내 · 수령 희망 12월 16일까지 · 원본 2172×724 px(3 m 출력 시 약 18 PPI): 업체 검수·고해상도본 보완 필요'},
 'christmas-banner':{kind:'banners',title:'2026 에코디 성탄행사 현수막',format:'3000×1000 mm',quantity:1,name:'ekodi_christmas_banner_qr_verified.png',bytes:1906665,hash:'e0028026d01337df93b1ee0fa46bc443dc8e6276497a899e654d686bd3eed195',type:'image/png',source:'/print/originals/ekodi-christmas-2026-banner.png',notes:'실외용 · 사방 타공 및 끈 · 희망 수령일 12월 17일 · 규격 및 원본 해상도 업체 검수 필요'},
 'christmas-invitations':{kind:'flyers',title:'2026 성탄 말씀 초대장 500종',format:'A4 세로 4분할 재단 · 완성 90×140 mm',quantity:500,name:'ekodi_christmas_2026_500_verses_A4.pdf',bytes:2145537,hash:'e9f38e46a4419b193d5b3e903d6d621a3e4adb1bd3f89f392395f62b67aed96a',type:'application/pdf',notes:'125페이지 전체 각 1매 · 500종 서로 다른 성구 각 1장 · 컬러 · 재단 후 90×140 mm · 원지 125매(여유분 별도)'},
 'cmpmyi-joint-flyer':{kind:'flyers',title:'비비큐 무안청계점·피자마루 목포대점 공동 홍보전단지',format:'A4 세로 4분할 재단 · 원지 210×297 mm',quantity:null,name:'bbq-pizzamaru-a4-4up-flyer.png',bytes:1986826,hash:'4250b447abcc085a05ed9a8cb56e7fbd19209227c46802cee8c0ce44b097e840',type:'image/png',source:'/print/originals/bbq-pizzamaru-a4-4up-flyer.png',notes:'기존 승인 시안 · A4 1장에 전단지 4개 · QR 8개 판독 확인(ekodi.kr/bbqcg, ekodi.kr/pizzamaru) · 요거트퍼플 제외 · 수량은 최고관리자 선택'},
 'cmpmyi-joint-flyer-pdf':{kind:'flyers',title:'비비큐 무안청계점·피자마루 목포대점 공동 홍보전단지 (인쇄용 PDF)',format:'A4 세로 4분할 재단 · 원지 210×297 mm',quantity:null,name:'BBQ_PizzaMaru_phone_A4.pdf',bytes:2829041,hash:'cc53e6f5e2d6336729e514540355d59e32a8d9aa25e84b3bf4579c02d62e9ec6',type:'application/pdf',source:'/print/originals/bbq-pizzamaru-a4-4up-flyer.pdf',notes:'승인 PNG 원본과 픽셀 동일한 A4 1쪽 인쇄용 PDF · QR 8개 판독 확인 · 요거트퍼플 제외 · 수량은 최고관리자 선택'},
});
function presetFor(row){return Object.values(presets).find(p=>row&&row.product_key===p.kind&&row.sha256===p.hash&&row.byte_size===p.bytes);}
function presetStatus(message){$('printDesignPresetStatus').textContent=message;}
let sourceGen=0;
async function loadSource(p){
 /* Same-origin approved original: accepted only if bytes and SHA-256 match the pinned fingerprint. */
 const mine=++sourceGen;if(!p.source||!/^\/print\/originals\/[a-z0-9-]+\.(?:png|jpg|pdf)$/.test(p.source))return;
 try{const r=await fetch(p.source,{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('source');const b=await r.blob();
  if(mine!==sourceGen||presets[$('printDesignPreset').value]!==p)return;
  if(b.size!==p.bytes||await sha(b)!==p.hash)throw Error('source_integrity');
  if(mine!==sourceGen)return;const dt=new DataTransfer();dt.items.add(new File([b],p.name,{type:p.type}));$('printDesignUpload').files=dt.files;
  presetStatus('승인 원본 불러오기 완료 · 크기·SHA-256 일치 · 「시안 저장」을 누르면 비공개 보관함에 등록됩니다. '+p.notes);
 }catch(e){if(mine===sourceGen)presetStatus('승인 원본을 불러오지 못했습니다. 원본 파일을 직접 선택해 주세요. '+p.notes);}
}
function applyPreset(){
 const p=presets[$('printDesignPreset').value];sourceGen++;
 if(!p){presetStatus('');return;}
 $('printDesignKind').value=p.kind;$('printDesignName').value=p.title;$('printDesignFormat').value=p.format;$('printDesignUpload').value='';
 const registered=rows.find(r=>presetFor(r)===p);
 if(registered){$('printDesignFilter').value=p.kind;paint(registered.id);if(p.quantity){$('printDesignQty').value=p.quantity;$('printDesignQtyPreset').value=String(p.quantity);}details();}
 presetStatus((registered?'시안 메타데이터 확인 · 원본 다운로드 검증 후 사용 가능. ':'등록할 원본: ')+p.name+' · '+p.notes);
 if(!registered&&p.source){presetStatus('승인 원본 확인 중… '+p.name);loadSource(p);}
}
$('printDesignPreset').addEventListener('change',applyPreset);

const uuid=v=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v||'');
const clean=(v,n)=>String(v||'').trim().slice(0,n);
let rows=[],active='',generation=0,busy=false;
function session(){try{const raw=JSON.parse(localStorage.getItem(SESSION)||'null'),s=raw?.currentSession||raw?.session||raw;if(!uuid(s?.user?.id)||!s?.access_token||Number(s.expires_at||0)*1000<Date.now()+30000)return null;return {id:s.user.id,token:s.access_token};}catch{return null}}
function msg(s,error=false){const e=$('printDesignLibraryStatus');e.textContent=s;e.dataset.error=String(error);}
function same(a,g){return session()?.id===a.id&&generation===g;}
function check(a,g){if(!same(a,g))throw Error('session_changed');}
async function req(a,path,options={}){const headers={apikey:KEY,authorization:'Bearer '+a.token,...options.headers};return fetch(API+path,{...options,headers,cache:'no-store'});}
async function json(a,path,options={}){const r=await req(a,path,options);if(!r.ok)throw Error('http_'+r.status);return r.json();}
async function admin(a,g){if(await json(a,'/rest/v1/rpc/is_platform_admin')!==true)throw Error('forbidden');check(a,g);}
// Every signed-in member owns a private library (RLS: owner_id=auth.uid(), member quota). Event presets stay admin-only.
let adminView=false;
async function isAdmin(a){try{return (await json(a,'/rest/v1/rpc/is_platform_admin'))===true}catch{return false}}
const sha=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
function path(row,a){if(!uuid(row.id)||row.owner_id!==a.id||!['pdf','png','jpg'].includes(row.file_extension))throw Error('invalid_row');return a.id+'/'+row.id+'/original.'+row.file_extension;}
async function download(row,a){const r=await req(a,'/storage/v1/object/authenticated/ekodi-print-designs/'+path(row,a));if(!r.ok)throw Error('file_unavailable');const b=await r.blob();if(b.size!==row.byte_size||await sha(b)!==row.sha256)throw Error('file_integrity');return b;}
function selected(){return rows.find(r=>r.id===$('printDesignSelect').value);}
function details(){const r=selected(),n=Number($('printDesignQty').value),p=presetFor(r);$('printDesignDetail').textContent=r?r.format_label+' · '+r.file_name+' · '+Math.ceil(r.byte_size/1024).toLocaleString('ko-KR')+' KB (원본 확인 후 주문 가능)':'시안을 선택하세요.';const valid=Number.isInteger(n)&&n>=1&&n<=100000;const four=r?.product_key==='flyers'&&/A4/i.test(r.format_label)&&/4\s*(?:분할|장|up)/i.test(r.format_label);$('printDesignSheets').textContent=valid?'완성품 '+n.toLocaleString('ko-KR')+'개'+(four?' · A4 원지 '+Math.ceil(n/4).toLocaleString('ko-KR')+'매 이상 (여유분 별도)':''):'수량은 1~100,000 정수';if(p===presets['christmas-invitations']&&valid&&n!==500)$('printDesignSheets').textContent+=' · 서로 다른 500종 원본: 500장 외 수량은 인쇄할 페이지·반복 방식 별도 협의';}
let previewUrl='',previewGen=0;function clearPreview(){previewGen++;const box=$('printDesignPreview');if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}if(box){box.replaceChildren();box.hidden=true;}}
async function preview(){clearPreview();const box=$('printDesignPreview'),row=selected(),a=session(),g=generation,pg=previewGen;if(!box||!row||!a||active!==a.id)return;box.hidden=false;box.textContent='원본 무결성 확인 중…';try{const blob=await download(row,a);if(!same(a,g)||pg!==previewGen||selected()?.id!==row.id)return;box.replaceChildren();if(row.file_extension==='pdf'){box.textContent='PDF 원본 · '+Math.ceil(row.byte_size/1024).toLocaleString('ko-KR')+' KB · SHA-256 일치 확인. 전체 페이지는 「원본 확인·저장」으로 여세요.';return;}previewUrl=URL.createObjectURL(blob);const img=new Image();img.src=previewUrl;img.alt=row.title+' 미리보기';img.decoding='async';const cap=document.createElement('p');cap.textContent='SHA-256 일치 확인 · '+row.format_label;box.append(img,cap);}catch{if(pg===previewGen&&selected()?.id===row.id)box.textContent='원본을 확인하지 못했습니다. 권한·저장 상태를 확인하세요.';}}
function paint(choose=''){const select=$('printDesignSelect'),kind=$('printDesignFilter').value;select.replaceChildren(new Option('시안 선택',''));for(const r of rows.filter(r=>!kind||r.product_key===kind))select.append(new Option(products[r.product_key]+' · '+r.title,r.id));if(choose)select.value=choose;else if(select.options.length>1)select.selectedIndex=1;details();preview();}
async function list(a,g){const data=await json(a,'/rest/v1/print_design_library?select=*&owner_id=eq.'+a.id+'&order=created_at.desc&limit=500');check(a,g);rows=(Array.isArray(data)?data:[]).filter(r=>r.owner_id===a.id&&uuid(r.id)&&products[r.product_key]);}
function clear(){generation++;active='';rows=[];panel.hidden=true;$('printDesignRegister').reset();presetStatus('');paint();}
async function refresh(){const a=session();clear();if(!a)return;const g=generation;try{adminView=await isAdmin(a);check(a,g);$('printDesignPresetField').hidden=!adminView;if(!adminView)$('printDesignPreset').value='';active=a.id;panel.hidden=false;await list(a,g);paint();msg('시안 '+rows.length+'건'+(adminView?'':' · 회원 보관 한도 30건·150MB')+' · 견적과 별도로 관리합니다.');}catch(e){if(same(a,g)&&active===a.id)msg('시안함 저장소 연결을 확인하지 못했습니다. 보호 배포 상태를 확인하세요.',true);}}
async function run(fn){const a=session(),g=generation;if(busy)return;if(!a||active!==a.id){clear();return;}busy=true;for(const id of ['printDesignSave','printDesignDownload','printDesignQuote','printDesignReload','printDesignBatch'])$(id).disabled=true;try{check(a,g);await fn(a,g);}catch(e){if(same(a,g))msg(e&&(e.message==='delete_file'||e.message==='delete_row')?'삭제를 끝내지 못했습니다. 잠시 뒤 다시 삭제를 눌러 주세요. (원본이 먼저 지워졌다면 다시 눌러 목록에서도 정리됩니다)':e&&e.message==='quota'?'보관함 한도(회원 1인 30건·150MB)에 도달해 저장하지 못했습니다. 기존 시안으로 견적을 요청하거나 관리자에게 문의하세요.':'처리 확인 실패: 원본·권한·저장 상태를 확인하세요. 동일 원본 재등록은 중복을 방지합니다.',true);}finally{busy=false;for(const id of ['printDesignSave','printDesignDownload','printDesignQuote','printDesignReload','printDesignBatch'])$(id).disabled=false;}}
async function storeOriginal(a,g,{file,kind,title,format,preset}){
const ext=types[file?.type];
if(!products[kind]||!title||!format||!ext||!file.size||file.size>20971520)throw Error('invalid_file');
const report=await window.EKODIPrintPreflight.inspect(file,{productKey:kind,formatLabel:format});if(!report.allowed)throw Error('preflight');
const hash=await sha(file);check(a,g);
if(preset&&(kind!==preset.kind||file.type!==preset.type||file.size!==preset.bytes||hash!==preset.hash)){presetStatus('준비된 원본과 파일이 일치하지 않습니다. 정확한 원본을 선택하거나 직접 등록을 선택하세요.');throw Error('preset_integrity');}
const params=new URLSearchParams({select:'*',owner_id:'eq.'+a.id,product_key:'eq.'+kind,sha256:'eq.'+hash});
let matches=await json(a,'/rest/v1/print_design_library?'+params.toString());let row=matches.find(r=>r.title===title&&r.format_label===format);
if(!row){const body={id:crypto.randomUUID(),owner_id:a.id,product_key:kind,title,format_label:format,file_name:clean(file.name,180),file_extension:ext,sha256:hash,byte_size:file.size};const res=await req(a,'/rest/v1/print_design_library?select=*',{method:'POST',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify(body)});if(res.status===403)throw Error('quota');if(res.status===409){matches=await json(a,'/rest/v1/print_design_library?'+params.toString());row=matches.find(r=>r.title===title&&r.format_label===format);}else if(res.ok)row=(await res.json())[0];if(!row)throw Error('catalog_write');}
check(a,g);try{await download(row,a);}catch(e){if(e.message!=='file_unavailable')throw e;const upload=await req(a,'/storage/v1/object/ekodi-print-designs/'+path(row,a),{method:'POST',headers:{'content-type':file.type,'x-upsert':'false'},body:file});if(!upload.ok&&upload.status!==409)throw Error('upload');await download(row,a);}
return row;}
$('printDesignRegister').addEventListener('submit',event=>{event.preventDefault();if(!event.target.reportValidity())return;run(async(a,g)=>{
const file=$('printDesignUpload').files[0],kind=$('printDesignKind').value,title=clean($('printDesignName').value,80),format=clean($('printDesignFormat').value,120);
const preset=adminView?presets[$('printDesignPreset').value]:undefined;
const row=await storeOriginal(a,g,{file,kind,title,format,preset});
check(a,g);await list(a,g);$('printDesignFilter').value=kind;paint(row.id);const registeredPreset=presetFor(row);if(registeredPreset){if(registeredPreset.quantity){$('printDesignQty').value=registeredPreset.quantity;$('printDesignQtyPreset').value=String(registeredPreset.quantity);}details();presetStatus('실제 원본 저장·다운로드·SHA-256 일치 확인 완료');}$('printDesignUpload').value='';msg('시안 원본 등록 완료 · SHA-256 재검증 완료 · 주문/결제 없음');
});});
/* Super admin: register every prepared, pinned original in one pass (same private RLS path, no order). */
async function sourceFile(p){const r=await fetch(p.source,{cache:'no-store',credentials:'omit'});if(!r.ok)throw Error('source');const b=await r.blob();if(b.size!==p.bytes||await sha(b)!==p.hash)throw Error('source_integrity');return new File([b],p.name,{type:p.type});}
$('printDesignBatch').addEventListener('click',()=>run(async(a,g)=>{if(!adminView)throw Error('forbidden');const done=[],failed=[];
for(const [key,p] of Object.entries(presets)){if(!p.source||!/^\/print\/originals\/[a-z0-9-]+\.(?:png|jpg|pdf)$/.test(p.source)||rows.some(r=>presetFor(r)===p))continue;
 try{const file=await sourceFile(p);check(a,g);await storeOriginal(a,g,{file,kind:p.kind,title:p.title,format:p.format,preset:p});done.push(p.title);}catch(e){if(e.message==='session_changed')throw e;failed.push(p.title);}}
check(a,g);await list(a,g);$('printDesignFilter').value='';paint();const total=rows.filter(r=>presetFor(r)).length;
msg('준비된 원본 등록: 이번 '+done.length+'건 · 보관함 내 준비 시안 '+total+'건'+(failed.length?' · 실패 '+failed.length+'건('+failed.join(', ')+') 다시 시도하세요':'')+' · SHA-256 재검증 · 주문/결제 없음',failed.length>0);}));
$('printDesignKind').addEventListener('change',()=>{$('printDesignFormat').value=formats[$('printDesignKind').value]||'';});
$('printDesignFilter').addEventListener('change',()=>paint());
$('printDesignSelect').addEventListener('change',()=>{const row=selected(),p=presetFor(row);if(p?.quantity||(!p&&row?.product_key==='banners')){$('printDesignQty').value=p?.quantity||1;$('printDesignQtyPreset').value=String(p?.quantity||1);}details();preview();});
$('printDesignQty').addEventListener('input',()=>{$('printDesignQtyPreset').value='';details();});
$('printDesignQtyPreset').addEventListener('change',()=>{if($('printDesignQtyPreset').value)$('printDesignQty').value=$('printDesignQtyPreset').value;details();});
$('printDesignReload').addEventListener('click',()=>run(async(a,g)=>{await list(a,g);paint();msg('시안함을 새로고침했습니다.');}));
// Owner delete (RLS: own row/file only). File first while the catalogue row still authorizes it, then prove it is gone, then the row.
$('printDesignDelete').addEventListener('click',()=>run(async(a,g)=>{const row=selected();if(!row)throw Error('select');
  if(!confirm('「'+row.title+'」 시안을 보관함에서 삭제할까요?\n원본 파일도 함께 지워지며 되돌릴 수 없습니다.\n이미 요청한 인쇄 주문에는 영향이 없습니다.'))return;
  const p=path(row,a),del=await req(a,'/storage/v1/object/ekodi-print-designs',{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({prefixes:[p]})});
  if(!del.ok)throw Error('delete_file');
  if((await req(a,'/storage/v1/object/authenticated/ekodi-print-designs/'+p)).ok)throw Error('delete_file');
  const res=await req(a,'/rest/v1/print_design_library?id=eq.'+encodeURIComponent(row.id)+'&owner_id=eq.'+encodeURIComponent(a.id),{method:'DELETE',headers:{prefer:'return=representation'}});
  if(!res.ok||(await res.json()).length!==1)throw Error('delete_row');
  check(a,g);await list(a,g);paint();msg('「'+row.title+'」 시안과 원본 파일을 삭제했습니다. 남은 시안 '+rows.length+'건.');}));
$('printDesignDownload').addEventListener('click',()=>run(async(a,g)=>{const row=selected();if(!row)throw Error('select');const blob=await download(row,a);check(a,g);const href=URL.createObjectURL(blob),link=document.createElement('a');link.href=href;link.download=row.file_name;link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);msg('원본 무결성 확인 완료');}));
$('printDesignQuote').addEventListener('click',()=>run(async(a,g)=>{const row=selected(),quantity=Number($('printDesignQty').value);if(!row||!Number.isInteger(quantity)||quantity<1||quantity>100000)throw Error('invalid_qty');if(presetFor(row)===presets['christmas-invitations']&&quantity!==500&&quantity%500!==0){msg('500종 원본은 500장 단위로 요청하거나 인쇄할 페이지를 지정한 별도 원본을 등록해 주세요.',true);return;}const blob=await download(row,a);check(a,g);if(selected()?.id!==row.id)throw Error('selection_changed');const mime=Object.keys(types).find(k=>types[k]===row.file_extension);const file=new File([blob],row.file_name,{type:mime});const report=await window.EKODIPrintPreflight.inspect(file,{productKey:row.product_key,formatLabel:row.format_label});if(!report.allowed)throw Error('preflight');check(a,g);$('printOrderForm').reset();window.EKODIPrintOrders.open({kind:row.product_key,format:row.format_label,quantity,design:{headline:row.title}});$('serviceMode').value='ready_to_print';const dt=new DataTransfer();dt.items.add(file);$('artworkFile').files=dt.files;$('artworkFile').dispatchEvent(new Event('change'));$('orderNotes').value='등록 시안 '+row.id+' · SHA256 '+row.sha256+(presetFor(row)?' · '+presetFor(row).notes:'')+(presetFor(row)===presets['christmas-invitations']&&quantity>500?' · 전체 PDF '+(quantity/500)+'부 인쇄':'');msg('원본을 견적 요청 창에 연결했습니다. 최종 확인 후 접수하세요.');}));
window.addEventListener('storage',e=>{if(e.key===SESSION||e.key===null)refresh();});
refresh();
})();
