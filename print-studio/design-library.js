/* Private pre-order library. All reads/writes remain RLS-scoped; no order is created here. */
'use strict';
(()=>{
const $=id=>document.getElementById(id), panel=$('printDesignLibrary');
const API='https://renzehysxirjilvdxacv.supabase.co', KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_', SESSION='sb-renzehysxirjilvdxacv-auth-token';
const products={cards:'명함',banners:'현수막',flyers:'전단지',posters:'포스터',stickers:'스티커',booklets:'리플릿·책자'};
const formats={cards:'명함 양면 90×50 mm',banners:'현수막 3000×900 mm',flyers:'A4 세로 4분할 재단',posters:'A3',stickers:'업체 협의',booklets:'A5'};
const types={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'};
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
const sha=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
function path(row,a){if(!uuid(row.id)||row.owner_id!==a.id||!['pdf','png','jpg'].includes(row.file_extension))throw Error('invalid_row');return a.id+'/'+row.id+'/original.'+row.file_extension;}
async function download(row,a){const r=await req(a,'/storage/v1/object/authenticated/ekodi-print-designs/'+path(row,a));if(!r.ok)throw Error('file_unavailable');const b=await r.blob();if(b.size!==row.byte_size||await sha(b)!==row.sha256)throw Error('file_integrity');return b;}
function selected(){return rows.find(r=>r.id===$('printDesignSelect').value);}
function details(){const r=selected(),n=Number($('printDesignQty').value);$('printDesignDetail').textContent=r?r.format_label+' · '+r.file_name+' · '+Math.ceil(r.byte_size/1024).toLocaleString('ko-KR')+' KB (원본 확인 후 주문 가능)':'시안을 선택하세요.';const valid=Number.isInteger(n)&&n>=1&&n<=100000;const four=r?.product_key==='flyers'&&/A4/i.test(r.format_label)&&/4\s*(?:분할|장|up)/i.test(r.format_label);$('printDesignSheets').textContent=valid?'완성품 '+n.toLocaleString('ko-KR')+'개'+(four?' · A4 원지 '+Math.ceil(n/4).toLocaleString('ko-KR')+'매 이상 (여유분 별도)':''):'수량은 1~100,000 정수';}
function paint(choose=''){const select=$('printDesignSelect'),kind=$('printDesignFilter').value;select.replaceChildren(new Option('시안 선택',''));for(const r of rows.filter(r=>!kind||r.product_key===kind))select.append(new Option(products[r.product_key]+' · '+r.title,r.id));if(choose)select.value=choose;details();}
async function list(a,g){const data=await json(a,'/rest/v1/print_design_library?select=*&owner_id=eq.'+a.id+'&order=created_at.desc&limit=500');check(a,g);rows=(Array.isArray(data)?data:[]).filter(r=>r.owner_id===a.id&&uuid(r.id)&&products[r.product_key]);}
function clear(){generation++;active='';rows=[];panel.hidden=true;$('printDesignRegister').reset();paint();}
async function refresh(){const a=session();clear();if(!a)return;const g=generation;try{await admin(a,g);active=a.id;panel.hidden=false;await list(a,g);paint();msg('시안 '+rows.length+'건 · 견적과 별도로 관리합니다.');}catch(e){if(same(a,g)&&active===a.id)msg('시안함 저장소 연결을 확인하지 못했습니다. 보호 배포 상태를 확인하세요.',true);}}
async function run(fn){const a=session(),g=generation;if(busy)return;if(!a||active!==a.id){clear();return;}busy=true;for(const id of ['printDesignSave','printDesignDownload','printDesignQuote','printDesignReload'])$(id).disabled=true;try{await admin(a,g);await fn(a,g);}catch(e){if(same(a,g))msg('처리 확인 실패: 원본·권한·저장 상태를 확인하세요. 동일 원본 재등록은 중복을 방지합니다.',true);}finally{busy=false;for(const id of ['printDesignSave','printDesignDownload','printDesignQuote','printDesignReload'])$(id).disabled=false;}}
$('printDesignRegister').addEventListener('submit',event=>{event.preventDefault();if(!event.target.reportValidity())return;run(async(a,g)=>{
const file=$('printDesignUpload').files[0],kind=$('printDesignKind').value,title=clean($('printDesignName').value,80),format=clean($('printDesignFormat').value,120),ext=types[file?.type];
if(!products[kind]||!title||!format||!ext||!file.size||file.size>20971520)throw Error('invalid_file');
const report=await window.EKODIPrintPreflight.inspect(file,{productKey:kind,formatLabel:format});if(!report.allowed)throw Error('preflight');
const hash=await sha(file);check(a,g);
const params=new URLSearchParams({select:'*',owner_id:'eq.'+a.id,product_key:'eq.'+kind,sha256:'eq.'+hash});
let matches=await json(a,'/rest/v1/print_design_library?'+params.toString());let row=matches.find(r=>r.title===title&&r.format_label===format);
if(!row){const body={id:crypto.randomUUID(),owner_id:a.id,product_key:kind,title,format_label:format,file_name:clean(file.name,180),file_extension:ext,sha256:hash,byte_size:file.size};const res=await req(a,'/rest/v1/print_design_library?select=*',{method:'POST',headers:{'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify(body)});if(res.status===409){matches=await json(a,'/rest/v1/print_design_library?'+params.toString());row=matches.find(r=>r.title===title&&r.format_label===format);}else if(res.ok)row=(await res.json())[0];if(!row)throw Error('catalog_write');}
check(a,g);try{await download(row,a);}catch(e){if(e.message!=='file_unavailable')throw e;const upload=await req(a,'/storage/v1/object/ekodi-print-designs/'+path(row,a),{method:'POST',headers:{'content-type':file.type,'x-upsert':'false'},body:file});if(!upload.ok&&upload.status!==409)throw Error('upload');await download(row,a);}
check(a,g);await list(a,g);$('printDesignFilter').value=kind;paint(row.id);$('printDesignUpload').value='';msg('시안 원본 등록 완료 · SHA-256 재검증 완료 · 주문/결제 없음');
});});
$('printDesignKind').addEventListener('change',()=>{$('printDesignFormat').value=formats[$('printDesignKind').value]||'';});
$('printDesignFilter').addEventListener('change',()=>paint());
$('printDesignSelect').addEventListener('change',details);
$('printDesignQty').addEventListener('input',()=>{$('printDesignQtyPreset').value='';details();});
$('printDesignQtyPreset').addEventListener('change',()=>{if($('printDesignQtyPreset').value)$('printDesignQty').value=$('printDesignQtyPreset').value;details();});
$('printDesignReload').addEventListener('click',()=>run(async(a,g)=>{await list(a,g);paint();msg('시안함을 새로고침했습니다.');}));
$('printDesignDownload').addEventListener('click',()=>run(async(a,g)=>{const row=selected();if(!row)throw Error('select');const blob=await download(row,a);check(a,g);const href=URL.createObjectURL(blob),link=document.createElement('a');link.href=href;link.download=row.file_name;link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);msg('원본 무결성 확인 완료');}));
$('printDesignQuote').addEventListener('click',()=>run(async(a,g)=>{const row=selected(),quantity=Number($('printDesignQty').value);if(!row||!Number.isInteger(quantity)||quantity<1||quantity>100000)throw Error('invalid_qty');const blob=await download(row,a);check(a,g);if(selected()?.id!==row.id)throw Error('selection_changed');const mime=Object.keys(types).find(k=>types[k]===row.file_extension);const file=new File([blob],row.file_name,{type:mime});const report=await window.EKODIPrintPreflight.inspect(file,{productKey:row.product_key,formatLabel:row.format_label});if(!report.allowed)throw Error('preflight');check(a,g);$('printOrderForm').reset();window.EKODIPrintOrders.open({kind:row.product_key,format:row.format_label,quantity,design:{headline:row.title}});$('serviceMode').value='ready_to_print';const dt=new DataTransfer();dt.items.add(file);$('artworkFile').files=dt.files;$('artworkFile').dispatchEvent(new Event('change'));$('orderNotes').value='등록 시안 '+row.id+' · SHA256 '+row.sha256;msg('원본을 견적 요청 창에 연결했습니다. 최종 확인 후 접수하세요.');}));
window.addEventListener('storage',e=>{if(e.key===SESSION||e.key===null)refresh();});
refresh();
})();
