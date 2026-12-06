/* EKODI PRINT — authenticated, RLS-scoped intake and manual production tracking.
   No automatic payment or third-party printer mutation. */
'use strict';
(function(){
  const $=id=>document.getElementById(id);
  const API='https://renzehysxirjilvdxacv.supabase.co';
  const KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const SESSION_KEY='sb-renzehysxirjilvdxacv-auth-token';
  const PRODUCTS={cards:'명함',banners:'현수막',flyers:'전단지',posters:'포스터',stickers:'스티커',booklets:'리플릿·책자'};
  const EVENTS={artwork_reviewed:'파일·시안 검수',payment_verified:'결제 확인(증빙 필요)',vendor_ordered:'제작업체 발주 확인',production_started:'제작 진행',shipped:'발송 확인',completed:'수령 완료',issue_opened:'추가 확인 필요'};
  const panel=$('orderPanel'), form=$('printOrderForm'), status=$('orderStatus'), history=$('printOrderList');
  let currentKind='banners', currentSpec='3000×900 mm', currentQuantity=100, currentDesign={}, requestKey=crypto.randomUUID(), busy=false;
  const el=(tag,txt='',cls='')=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e};
  const clean=(value,max=500)=>String(value??'').trim().slice(0,max);
  const ownId=id=>/^[a-f0-9-]{36}$/i.test(String(id||''));
  const statusText=(node,value,isError=false)=>{node.textContent=value;node.dataset.error=String(Boolean(isError))};
  const loginUrl=()=>{
    const target=location.origin+location.pathname+location.search; // exact previous page, not /my
    return '/auth/?site=print&return_to='+encodeURIComponent(target);
  };
  $('printLogin').href=loginUrl();

  const PENDING_KEY='ekodi-print-pending-v1';
  function storePending(){
    // Only a short-lived product brief in THIS tab. No names, email, payment,
    // postal address, artwork bytes, or authorizing token is persisted.
    try{
      sessionStorage.setItem(PENDING_KEY,JSON.stringify({
        at:Date.now(),kind:currentKind,format:currentSpec,quantity:currentQuantity,
        design:{
          headline:clean(currentDesign.headline||'',80),
          subtitle:clean(currentDesign.subtitle||'',100),
          details:clean(currentDesign.details||'',220),
          background:clean(currentDesign.background||'',9),
          accent:clean(currentDesign.accent||'',9),
          finish:clean(currentDesign.finish||'',60)
        }
      }));
    }catch{}
  }
  function restorePending(){
    try{
      const saved=JSON.parse(sessionStorage.getItem(PENDING_KEY)||'null');
      sessionStorage.removeItem(PENDING_KEY);
      if(!saved||Date.now()-Number(saved.at)>3600000||!PRODUCTS[saved.kind])return;
      open(saved);
      sessionStorage.removeItem(PENDING_KEY);
      statusText(status,'로그인 전 준비했던 제작 규격을 복원했습니다. 인쇄 파일은 개인정보 보호를 위해 다시 선택해 주세요.');
    }catch{}
  }

  function session(){
    try{
      const raw=localStorage.getItem(SESSION_KEY);
      const stored=JSON.parse(raw||'null');
      const s=stored?.currentSession||stored?.session||stored;
      if(!s?.access_token||!ownId(s?.user?.id))return null;
      const expires=Number(s.expires_at||0);
      if(expires && expires*1000<Date.now()+30000)return null;
      return {token:s.access_token,userId:s.user.id,email:clean(s.user.email,255)};
    }catch{return null}
  }
  async function rest(path,{method='GET',body,headers={}}={}){
    const auth=session();
    if(!auth)throw Error('login_required');
    const response=await fetch(API+path,{
      method,cache:'no-store',
      headers:{apikey:KEY,authorization:'Bearer '+auth.token,...(body?{'content-type':'application/json'}:{}),...headers},
      ...(body?{body:JSON.stringify(body)}:{})
    });
    if(response.status===401||response.status===403)throw Error('authorization_required');
    if(response.status===404||response.status===503)throw Error('intake_unavailable');
    if(!response.ok) {
      // Avoid showing database internals / PII in browser status messages.
      if(response.status===409)throw Error('duplicate_request');
      throw Error('request_failed_'+response.status);
    }
    const text=await response.text();
    return text?JSON.parse(text):null;
  }
  function friendlyError(error){
    const code=String(error?.message||'');
    if(code==='login_required'||code==='authorization_required')return '에코디 통합 로그인이 필요합니다. 로그인한 뒤 이 페이지로 돌아옵니다.';
    if(code==='intake_unavailable')return '인쇄 주문 원장 배포가 아직 완료되지 않았습니다. 현재 시안 제작만 이용할 수 있습니다.';
    if(code==='duplicate_request')return '동일한 요청이 이미 접수된 것으로 보입니다. 내 요청 목록을 새로고침해 주세요.';
    if(code.startsWith('request_failed_'))return '접수 또는 조회를 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.';
    return '처리에 실패했습니다. 입력 내용과 연결 상태를 확인해 주세요.';
  }
  function promptLogin(){
    const url=loginUrl();
    $('printLogin').href=url;
    $('printLogin').hidden=false;
    statusText($('memberStatus'),'견적 요청·조회는 에코디 통합 로그인 후 가능합니다.');
  }
  let preflightRevision=0;
  function paintPreflight(result){
    const summary=$('printPreflightSummary'), details=$('printPreflightDetails');
    summary.textContent=result.summary;
    details.replaceChildren();
    for(const note of result.notes)details.append(el('li',note));
    $('printPreflightPanel').dataset.status=result.allowed?(result.dpi!==null&&result.dpi<result.recommendedDpi?'review':'checked'):'blocked';
  }
  function resetPreflight(){
    $('printPreflightSummary').textContent='파일을 선택하면 파일 내부 형식과 인쇄 크기 대비 해상도를 검사합니다.';
    $('printPreflightDetails').replaceChildren(el('li','시안 확인은 실제 인쇄용 파일 인증이 아닙니다. 최종 제작업체 검수는 별도로 진행합니다.'));
    $('printPreflightPanel').dataset.status='idle';
  }
  async function inspectArtwork(file){
    if(!window.EKODIPrintPreflight?.inspect)throw Error('print_preflight_unavailable');
    return window.EKODIPrintPreflight.inspect(file,{productKey:currentKind,formatLabel:currentSpec});
  }
  async function updatePreflight(){
    const sequence=++preflightRevision;
    const file=$('artworkFile').files?.[0]||null;
    if(!file){resetPreflight();return;}
    $('printPreflightSummary').textContent='선택한 파일의 내부 형식과 이미지 크기를 확인하고 있습니다.';
    try{
      const result=await inspectArtwork(file);
      if(sequence===preflightRevision)paintPreflight(result);
    }catch{
      if(sequence===preflightRevision)paintPreflight({
        allowed:false,summary:'파일 사전 점검을 완료하지 못했습니다. 다른 PDF/JPG/PNG 파일을 선택해 주세요.',
        notes:['개인 파일 내용은 서버로 전송하지 않았습니다.']
      });
    }
  }
  $('artworkFile').addEventListener('change',()=>{updatePreflight().catch(()=>{});});

  let adminPreparedOwner=null;
  function open(spec, adminOwner=null){
    if(busy)return false;
    adminPreparedOwner=adminOwner;
    currentKind=PRODUCTS[spec?.kind]?spec.kind:'cards';
    currentSpec=clean(spec?.format||'명함 양면 90×50 mm',120);
    currentQuantity=Number.isInteger(+spec?.quantity)&&+spec.quantity>0?+spec.quantity:200;
    currentDesign=spec?.design && typeof spec.design==='object'?spec.design:{};
    requestKey=crypto.randomUUID();
    if(adminOwner){try{sessionStorage.removeItem(PENDING_KEY)}catch{}}
    else storePending();
    panel.hidden=false;
    updatePreflight().catch(()=>{});
    form.scrollIntoView({behavior:'smooth',block:'start'});
    statusText(status,PRODUCTS[currentKind]+' · '+currentSpec+' · '+currentQuantity+'개 견적을 요청할 수 있습니다. 실제 제작은 견적 승인과 별도 결제 확인 이후 진행됩니다.');
    return true;
  }
  window.EKODIPrintOrders={open:spec=>open(spec)};
  // Quick ordering is a private UI convenience, not a new authority or order ledger.
  // The existing customer RLS and explicit consent remain the only submission path.
  const quick=el('section','','order-dashboard');
  quick.id='printAdminQuickOrder'; quick.hidden=true;
  quick.setAttribute('aria-labelledby','printAdminQuickTitle');
  $('products').parentElement.after(quick);
  let quickEpoch=0;
  const sameAuth=auth=>{const now=session();return !!now&&now.userId===auth.userId&&now.token===auth.token;};
  async function confirmedAdmin(auth){
    if(!auth||!sameAuth(auth))return false;
    try{return (await rest('/rest/v1/rpc/is_platform_admin'))===true&&sameAuth(auth);}
    catch{return false;}
  }
  function hideQuick(){
    ++quickEpoch;
    quick.hidden=true;quick.replaceChildren();
  }
  function cancelPrepared(){
    if(!adminPreparedOwner)return;
    adminPreparedOwner=null;
    panel.hidden=true;form.reset();resetPreflight();
    try{sessionStorage.removeItem(PENDING_KEY)}catch{}
  }
  const formats={
    cards:'90×50 mm',banners:'3000×900 mm',flyers:'A4 210×297 mm',
    posters:'A3 297×420 mm',stickers:'60×40 mm',booklets:'A5 148×210 mm'
  };
  const defaultQty={cards:200,banners:1,flyers:100,posters:1,stickers:100,booklets:10};
  const designExt={'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'};
  async function designHash(file){
    const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
    return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
  }
  function designPath(row,auth){
    if(row.owner_id!==auth.userId||!ownId(row.id)||!designExt[row.mime_type])throw Error('invalid_design');
    return auth.userId+'/'+row.id+'.'+designExt[row.mime_type];
  }
  async function readDesign(row,auth){
    if(!sameAuth(auth))throw Error('authorization_required');
    const response=await fetch(API+'/storage/v1/object/authenticated/ekodi-print-designs/'+designPath(row,auth),{
      headers:{apikey:KEY,authorization:'Bearer '+auth.token},cache:'no-store'
    });
    if(!response.ok)throw Error('design_file_unavailable');
    const blob=await response.blob();
    if(blob.size!==row.byte_size||await designHash(blob)!==row.sha256||!sameAuth(auth))throw Error('design_file_unverified');
    return new File([blob],'EKODI-design-'+row.id+'.'+designExt[row.mime_type],{type:row.mime_type});
  }
  async function registerDesign(auth,kind,title,format,file){
    if(!file||!designExt[file.type]||file.size<1||file.size>20*1024*1024)throw Error('invalid_file');
    if(!window.EKODIPrintPreflight?.inspect)throw Error('print_preflight_unavailable');
    const report=await window.EKODIPrintPreflight.inspect(file,{productKey:kind,formatLabel:format});
    if(!report.allowed)throw Error('invalid_file');
    const hash=await designHash(file);
    if(!await confirmedAdmin(auth))throw Error('authorization_required');
    const query=new URLSearchParams({select:'id,owner_id,product_key,title,format_label,mime_type,byte_size,sha256',owner_id:'eq.'+auth.userId,product_key:'eq.'+kind,title:'eq.'+title,format_label:'eq.'+format,sha256:'eq.'+hash,limit:'1'});
    let row=(await rest('/rest/v1/print_saved_designs?'+query))[0];
    if(!row){
      const metadata={id:crypto.randomUUID(),owner_id:auth.userId,product_key:kind,title,format_label:format,mime_type:file.type,byte_size:file.size,sha256:hash};
      if(!sameAuth(auth))throw Error('authorization_required');
      const result=await rest('/rest/v1/print_saved_designs?select=id,owner_id,product_key,title,format_label,mime_type,byte_size,sha256',{method:'POST',body:metadata,headers:{prefer:'return=representation'}});
      row=result?.[0];
    }
    if(!row||row.sha256!==hash||row.byte_size!==file.size||row.mime_type!==file.type)throw Error('design_receipt_missing');
    if(!await confirmedAdmin(auth))throw Error('authorization_required');
    // A retry never replaces an existing immutable file. Verify existing bytes first.
    try{await readDesign(row,auth);return row;}catch(error){if(error.message!=='design_file_unavailable')throw error;}
    const response=await fetch(API+'/storage/v1/object/ekodi-print-designs/'+designPath(row,auth),{
      method:'POST',cache:'no-store',headers:{apikey:KEY,authorization:'Bearer '+auth.token,'content-type':file.type,'x-upsert':'false'},body:file
    });
    // Duplicate/ambiguous responses are accepted only if authenticated readback matches.
    if(!response.ok&&![400,409].includes(response.status))throw Error('upload_failed');
    await readDesign(row,auth);
    return row;
  }
  function renderQuick(auth,rows,epoch,savedRows=null){
    if(epoch!==quickEpoch||!sameAuth(auth))return;
    quick.replaceChildren();
    const heading=el('div','','heading'),h=el('h2','인쇄주문');
    h.id='printAdminQuickTitle';
    heading.append(h,el('p','최고관리자 · 품목별 기존 요청 정보 선택 또는 새 시안 파일로 견적 준비'));
    const f=el('form','','panel orderform');
    const wrap=(name,node)=>{const label=el('label',name);label.append(node);return label};
    const option=(value,label)=>{const o=el('option',label);o.value=value;return o};
    const kind=el('select');kind.required=true;
    for(const [k,label] of Object.entries(PRODUCTS))kind.append(option(k,label));
    kind.value='banners';
    const design=el('select');design.required=true;
    const title=el('input');title.required=true;title.maxLength=80;
    const spec=el('input');spec.required=true;spec.maxLength=120;
    const qty=el('input');qty.type='number';qty.min='1';qty.max='100000';qty.step='1';qty.required=true;
    const finish=el('select');for(const v of ['일반','무광','유광','업체 협의'])finish.append(option(v,v));
    const info=el('p','이전 요청을 선택하면 제목·규격·수량만 가져옵니다. 이전 요청의 원본 파일은 자동 복제하지 않으며 직접 첨부해야 합니다. 등록 시안은 비공개 원본을 다시 검증한 뒤 사용할 수 있습니다.','disclaimer');
    const libraryFile=el('input');libraryFile.type='file';libraryFile.accept='.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg';
    const saveButton=el('button','주문 전 시안 등록','button');saveButton.type='button';saveButton.disabled=savedRows===null;
    const libraryStatus=el('p',savedRows===null?'시안 보관함이 아직 연결되지 않았습니다. 기존 견적 기능은 이용할 수 있습니다.':'파일 등록만 수행하며 견적·주문·결제는 발생하지 않습니다.','status');libraryStatus.setAttribute('role','status');
    const saved=(savedRows||[]).filter(r=>r.owner_id===auth.userId&&ownId(r.id)&&PRODUCTS[r.product_key]&&designExt[r.mime_type]);
    const msg=el('p','','status');msg.setAttribute('role','status');
    const button=el('button','시안 확인 및 견적 요청','primary');button.type='submit';
    const owned=rows.filter(r=>r.owner_id===auth.userId&&ownId(r.id)&&PRODUCTS[r.product_key]);
    function applyDesign(){
      const selected=owned.find(r=>r.id===design.value&&r.product_key===kind.value);
      const registered=saved.find(r=>'saved:'+r.id===design.value&&r.product_key===kind.value);
      title.value=registered?registered.title:selected?clean(selected.headline||PRODUCTS[kind.value]+' 제작',80):'';
      spec.value=registered?registered.format_label:selected?clean(selected.format_label,120):formats[kind.value];
      qty.value=String(selected&&Number.isInteger(Number(selected.quantity))&&Number(selected.quantity)>0&&Number(selected.quantity)<=100000?Number(selected.quantity):defaultQty[kind.value]);
      finish.value=selected&&['일반','무광','유광','업체 협의'].includes(selected.finish)?selected.finish:'일반';
    }
    function populate(){
      design.replaceChildren(option('new','새 시안 파일 선택'));
      for(const r of saved.filter(r=>r.product_key===kind.value))
        design.append(option('saved:'+r.id,'보관함 · '+r.title+' · '+r.format_label+' (원본 확인 필요)'));
      for(const r of owned.filter(r=>r.product_key===kind.value))
        design.append(option(r.id,clean(r.headline||r.format_label||'이전 요청',80)+' · '+clean(r.format_label,120)));
      applyDesign();
    }
    kind.addEventListener('change',populate);design.addEventListener('change',applyDesign);
    populate();
    const two=el('div','','two');two.append(wrap('제작 규격 (mm 포함)',spec),wrap('주문 수량',qty));
    f.append(wrap('인쇄 품목',kind),wrap('시안 / 이전 요청',design),wrap('시안 제목',title),two,wrap('후가공',finish),info,wrap('등록할 원본 (PDF/PNG/JPG, 20MB 이하)',libraryFile),saveButton,libraryStatus,button,msg);
    saveButton.addEventListener('click',async()=>{
      if(saveButton.disabled||!sameAuth(auth))return;
      const file=libraryFile.files?.[0],name=clean(title.value,80),format=clean(spec.value,120),productKey=kind.value;
      if(!file||!name||!format||!PRODUCTS[productKey])return statusText(libraryStatus,'품목, 시안 제목, 규격 및 원본 파일을 선택해 주세요.',true);
      saveButton.disabled=true;button.disabled=true;
      try{
        const row=await registerDesign(auth,productKey,name,format,file);
        if(epoch!==quickEpoch||!sameAuth(auth))return;
        const current=saved.findIndex(r=>r.id===row.id);
        if(current<0)saved.push(row);else saved[current]=row;
        kind.value=productKey;populate();design.value='saved:'+row.id;applyDesign();libraryFile.value='';
        statusText(libraryStatus,'시안 등록 완료 · 원본 해시 확인 · 등록번호 '+row.id+' (주문 전)');
      }catch(error){if(epoch===quickEpoch)statusText(libraryStatus,'등록 완료를 확인하지 못했습니다. 원본과 제목·규격을 유지하여 다시 시도해 주세요.',true);}
      finally{if(epoch===quickEpoch){saveButton.disabled=false;button.disabled=false;}}
    });
    f.addEventListener('submit',async event=>{
      event.preventDefault();
      if(busy||button.disabled||!f.reportValidity())return;
      const q=Number(qty.value);
      if(!PRODUCTS[kind.value]||!clean(title.value,80)||!clean(spec.value,120)||!Number.isInteger(q)||q<1||q>100000)return statusText(msg,'시안 제목, 제작 규격 및 수량을 확인해 주세요.',true);
      const selectedSaved=saved.find(r=>'saved:'+r.id===design.value&&r.product_key===kind.value);
      const next={kind:kind.value,format:clean(spec.value,120),quantity:q,design:{headline:clean(title.value,80),finish:finish.value}};
      button.disabled=true;
      try{
        if(!await confirmedAdmin(auth)||epoch!==quickEpoch){
          cancelPrepared();hideQuick();return promptLogin();
        }
        const selectedFile=selectedSaved?await readDesign(selectedSaved,auth):null;
        if(busy||epoch!==quickEpoch||!sameAuth(auth))return;
        form.reset();resetPreflight();
        if(open(next,auth.userId)){
          $('serviceMode').value='ready_to_print';
          if(selectedFile){
            const transfer=new DataTransfer();transfer.items.add(selectedFile);$('artworkFile').files=transfer.files;
            await updatePreflight();
          }
          statusText(msg,selectedFile?'보관함 원본 검증 완료. 아래 견적 요청 내용을 확인해 주세요.':'아래 견적 요청서에 원본 파일을 첨부하고 내용을 확인한 뒤 접수해 주세요.');
          $('artworkFile').focus({preventScroll:true});
        }
      }catch(error){if(epoch===quickEpoch)statusText(msg,'보관함 원본을 불러오지 못했습니다. 원본 등록 또는 직접 첨부를 확인해 주세요.',true);}
      finally{button.disabled=false;}
    });
    quick.append(heading,f);quick.hidden=false;
  }
  window.addEventListener('storage',event=>{
    if(event.key===SESSION_KEY||event.key===null){cancelPrepared();hideQuick();loadOrders().catch(()=>{});}
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible'){hideQuick();loadOrders().catch(()=>{});}
  });
  $('cardOrderButton').addEventListener('click',()=>open({kind:'cards',format:'명함 양면 90×50 mm',quantity:200,design:{}}));
  $('closePrintOrder').addEventListener('click',()=>{if(busy)return;cancelPrepared();panel.hidden=true;});
  async function uploadArtwork(file,auth,requestId){
    const type=String(file?.type||'').toLowerCase();
    const extension=({'application/pdf':'pdf','image/png':'png','image/jpeg':'jpg'})[type];
    if(!extension||file.size<=0||file.size>20*1024*1024)throw Error('invalid_file');
    const path=auth.userId+'/'+requestId+'/'+crypto.randomUUID()+'.'+extension;
    const result=await fetch(API+'/storage/v1/object/ekodi-print-artwork/'+path,{
      method:'POST',cache:'no-store',
      headers:{apikey:KEY,authorization:'Bearer '+auth.token,'content-type':type,'x-upsert':'false'},
      body:file
    });
    if(!result.ok)throw Error('upload_failed');
    return path; // private path, never a public URL
  }

  async function storageList(ownerId,requestId){
    if(!ownId(ownerId)||!ownId(requestId))throw Error('invalid_file');
    const auth=session();if(!auth)throw Error('login_required');
    const res=await fetch(API+'/storage/v1/object/list/ekodi-print-artwork',{
      method:'POST',cache:'no-store',
      headers:{apikey:KEY,authorization:'Bearer '+auth.token,'content-type':'application/json'},
      body:JSON.stringify({prefix:ownerId+'/'+requestId+'/',limit:10,sortBy:{column:'created_at',order:'desc'}})
    });
    if(!res.ok)throw Error('files_unavailable');
    const items=await res.json();
    return (Array.isArray(items)?items:[]).filter(item=>/^[a-f0-9-]{36}\.(pdf|png|jpe?g)$/i.test(item.name||''));
  }
  async function downloadArtwork(ownerId,requestId,filename){
    if(!ownId(ownerId)||!ownId(requestId)||!/^[a-f0-9-]{36}\.(pdf|png|jpe?g)$/i.test(filename||''))throw Error('invalid_file');
    const auth=session();if(!auth)throw Error('login_required');
    const url=API+'/storage/v1/object/authenticated/ekodi-print-artwork/'+ownerId+'/'+requestId+'/'+filename;
    const res=await fetch(url,{headers:{apikey:KEY,authorization:'Bearer '+auth.token},cache:'no-store'});
    if(!res.ok)throw Error('files_unavailable');
    const blob=await res.blob(),href=URL.createObjectURL(blob);
    const link=el('a');link.href=href;link.download='EKODI-print-'+filename;document.body.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
  }
  function artworkControls(request,owner){
    const section=el('div','','print-upload-option');
    const show=el('button','첨부한 인쇄파일 보기','button');show.type='button';
    const list=el('div','','order-attachments');
    show.addEventListener('click',async()=>{
      show.disabled=true;list.replaceChildren();
      try{
        const rows=await storageList(request.owner_id,request.id);
        if(!rows.length)list.append(el('small','첨부파일이 없습니다.'));
        for(const f of rows){
          const download=el('button','PDF/이미지 파일 저장 · '+formatDate(f.created_at),'button');download.type='button';
          download.addEventListener('click',async()=>{
            try{await downloadArtwork(request.owner_id,request.id,f.name)}
            catch(error){statusText($('memberStatus'),friendlyError(error),true)}
          });list.append(download);
        }
      }catch(error){list.append(el('small','파일 목록을 확인할 수 없습니다.'));}
      finally{show.disabled=false;}
    });
    section.append(show,list);
    if(owner){
      const input=el('input');input.type='file';input.accept='.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg';
      const label=el('label','인쇄파일 추가 (20MB 이하)');label.append(input);
      const send=el('button','파일 추가 업로드','button');send.type='button';
      send.addEventListener('click',async()=>{
        const file=input.files?.[0];if(!file)return statusText($('memberStatus'),'업로드할 파일을 선택해 주세요.',true);
        send.disabled=true;
        try{await uploadArtwork(file,session(),request.id);input.value='';show.click();statusText($('memberStatus'),'비공개 인쇄파일을 첨부했습니다.');}
        catch(error){statusText($('memberStatus'),'인쇄파일 업로드를 확인하지 못했습니다. (20MB PDF/JPG/PNG만 허용)',true)}
        finally{send.disabled=false;}
      });
      section.append(label,send);
    }
    return section;
  }
  function deliveryForm(request,existing){
    const host=el('div','','delivery-card');
    if(existing){
      host.append(el('p','배송 정보가 비공개로 등록되어 있습니다. 변경은 인쇄 운영자에게 요청해 주세요.','order-state'));
      return host;
    }
    const form=el('form','','delivery-form');
    const name=field('수령인 이름');name.input.maxLength=80;
    const phone=field('연락처');phone.input.maxLength=24;
    const zip=field('우편번호');zip.input.maxLength=12;
    const addr=field('기본 배송지');addr.input.maxLength=240;
    const detail=field('상세 배송지');detail.input.maxLength=160;detail.input.required=false;
    const note=field('배송 참고사항');note.input.maxLength=200;note.input.required=false;
    const btn=el('button','비공개 배송지 등록','button primary');btn.type='submit';
    form.append(el('p','택배 배송지 (견적 승인 후에만 입력)'));
    for(const x of [name,phone,zip,addr,detail,note])form.append(x.label);
    form.append(btn);
    form.addEventListener('submit',async(event)=>{
      event.preventDefault();if(!form.checkValidity())return form.reportValidity();btn.disabled=true;
      try{
        await rest('/rest/v1/print_delivery_details',{method:'POST',body:{
          request_id:request.id,owner_id:session()?.userId,
          recipient_name:clean(name.input.value,80),recipient_phone:clean(phone.input.value,24),
          postcode:clean(zip.input.value,12),address_line1:clean(addr.input.value,240),
          address_line2:clean(detail.input.value,160),delivery_note:clean(note.input.value,200)
        },headers:{prefer:'return=minimal'}});
        await loadOrders();statusText($('memberStatus'),'배송지를 비공개로 등록했습니다.');
      }catch(error){statusText($('memberStatus'),friendlyError(error),true);btn.disabled=false;}
    });
    host.append(form);return host;
  }

  form.addEventListener('submit',async(event)=>{
    event.preventDefault();
    if(busy||!form.checkValidity())return form.reportValidity();
    const auth=session(), preparedOwner=adminPreparedOwner;
    if(!auth){cancelPrepared();promptLogin();statusText(status,'로그인이 필요합니다. 디자인 시안은 브라우저에 남아 있습니다.',true);return;}
    const file=$('artworkFile').files?.[0]||null;
    if($('serviceMode').value==='ready_to_print'&&!file)return statusText(status,'완성 파일 인쇄를 선택하셨습니다. PDF/JPG/PNG 파일을 첨부해 주세요.',true);
    if(file&&!['application/pdf','image/png','image/jpeg'].includes(file.type))return statusText(status,'PDF/JPG/PNG 파일만 첨부할 수 있습니다.',true);
    if(file&&file.size>20*1024*1024)return statusText(status,'파일 크기가 20MB를 초과합니다.',true);
    busy=true;$('submitPrintOrder').disabled=true;
    try{
      if(file){
        const report=await inspectArtwork(file);
        paintPreflight(report);
        if(!report.allowed){
          statusText(status,'인쇄파일 점검 실패: '+report.summary,true);
          return;
        }
      }
      if(!sameAuth(auth)||(preparedOwner&&(adminPreparedOwner!==preparedOwner||preparedOwner!==auth.userId||!await confirmedAdmin(auth)||adminPreparedOwner!==preparedOwner))){cancelPrepared();hideQuick();promptLogin();return;}
      statusText(status,'개인정보와 요청 내용을 확인하여 비공개로 접수하고 있습니다.');
      const payload={
        request_key:requestKey,owner_id:auth.userId,product_key:currentKind,
        service_mode:$('serviceMode').value,format_label:currentSpec,quantity:currentQuantity,
        finish:clean(currentDesign.finish||'일반',60),
        headline:clean(currentDesign.headline||PRODUCTS[currentKind]+' 제작',80),
        notes:clean($('orderNotes').value,1000),
        design_snapshot:{
          headline:clean(currentDesign.headline||'',80),subtitle:clean(currentDesign.subtitle||'',100),
          details:clean(currentDesign.details||'',220),contact:clean(currentDesign.contact||'',100),
          background:clean(currentDesign.background||'',9),accent:clean(currentDesign.accent||'',9)
        },
        fulfillment_mode:$('fulfillmentMode').value,terms_version:'print-request-2026-12'
      };
      const response=await rest('/rest/v1/print_requests?select=id,request_key,created_at',{
        method:'POST',body:payload,headers:{prefer:'return=representation'}
      });
      const request=Array.isArray(response)?response[0]:null;
      if(!ownId(request?.id))throw Error('receipt_missing');
      requestKey=crypto.randomUUID(); // never replay successful request
      adminPreparedOwner=null;
      panel.hidden=true;
      try{sessionStorage.removeItem(PENDING_KEY)}catch{}
      let uploadError=false;
      if(file){
        try{await uploadArtwork(file,auth,request.id)}
        catch(error){uploadError=true;}
      }
      form.reset();resetPreflight();await loadOrders();
      statusText($('memberStatus'),uploadError?'견적 요청은 접수됐으나 파일 첨부에 실패했습니다. 내 요청의 파일 추가 버튼으로 다시 첨부해 주세요.':file?'견적 요청과 비공개 파일 업로드가 접수됐습니다. 비용·발주 확정 전입니다.':'견적 요청이 접수됐습니다. 운영자 견적을 기다려 주세요. (결제·발주 전)',uploadError);
    }catch(error){
      statusText(status,friendlyError(error),true);
      if(error?.message==='login_required'||error?.message==='authorization_required')promptLogin();
    }finally{busy=false;$('submitPrintOrder').disabled=false;}
  });
  function formatDate(iso){
    const d=new Date(iso||'');return Number.isNaN(d.getTime())?'':d.toLocaleDateString('ko-KR',{year:'numeric',month:'short',day:'numeric'});
  }
  async function list(path){
    const result=await rest('/rest/v1/'+path);return Array.isArray(result)?result:[];
  }
  function cell(label,value){
    const div=el('div','', 'order-line');div.append(el('strong',label+': '),el('span',String(value??'')));return div;
  }
  function renderCustomer(rows,quotes,acceptances,events,delivery){
    history.replaceChildren();
    if(!rows.length){history.append(el('p','접수된 요청이 없습니다. 위에서 시안을 만든 뒤 견적·제작 요청을 접수해 보세요.'));return;}
    for(const item of rows){
      const card=el('article','','print-order-card');
      const header=el('div','','order-card-head');header.append(el('strong',PRODUCTS[item.product_key]||item.product_key),el('span',formatDate(item.created_at)));
      card.append(header,cell('제작',item.format_label+' · '+item.quantity+'개'),cell('서비스',({design_and_print:'디자인+인쇄',ready_to_print:'인쇄만',design_only:'디자인만'})[item.service_mode]||item.service_mode));
      const q=quotes.find(quote=>quote.request_id===item.id);
      const accepted=acceptances.some(a=>a.request_id===item.id);
      const milestones=events.filter(e=>e.request_id===item.id);
      if(!q){card.append(el('p','진행: 견적 확인 중','order-state'));}
      else{
        card.append(cell('확정 견적 제시',Number(q.total_krw).toLocaleString('ko-KR')+'원 (부가세 포함, 배송비 '+Number(q.shipping_krw).toLocaleString('ko-KR')+'원 포함)'));
        card.append(cell('유효기간',formatDate(q.valid_until)));
        if(q.quote_notes)card.append(cell('운영자 안내',q.quote_notes));
        if(!accepted && new Date(q.valid_until)>new Date()){
          const label=el('label','','terms');const cb=el('input');cb.type='checkbox';
          label.append(cb,el('span','견적 금액과 사양을 확인했습니다. 승인 자체는 결제 또는 인쇄 발주가 아닙니다.'));
          const button=el('button','이 금액으로 견적 승인','button primary');button.type='button';button.disabled=true;cb.addEventListener('change',()=>{button.disabled=!cb.checked;});
          button.addEventListener('click',async()=>{
            if(!cb.checked)return;button.disabled=true;
            try{
              await rest('/rest/v1/print_quote_acceptances',{method:'POST',body:{
                request_id:item.id,quote_id:q.id,owner_id:session()?.userId,
                agreed_total_krw:q.total_krw,terms_version:'print-quote-accept-2026-12'
              },headers:{prefer:'return=minimal'}});
              await loadOrders();
            }catch(error){statusText($('memberStatus'),friendlyError(error),true);button.disabled=false;}
          });
          card.append(label,button);
        }else if(accepted)card.append(el('p','견적 승인 완료 · 제작은 실제 결제 확인 후 진행','order-state'));
        else card.append(el('p','견적 유효기간이 종료됐습니다. 새 제작·견적 요청을 접수해 주세요.','order-state'));
      }
      if(milestones.length){const last=milestones[milestones.length-1];card.append(cell('제작 진행',EVENTS[last.event_key]||last.event_key));}
      if(accepted && item.fulfillment_mode==='courier')card.append(deliveryForm(item,delivery.find(x=>x.request_id===item.id)));
      card.append(artworkControls(item,true));
      history.append(card);
    }
  }
  function field(labelText,type='text',min,max){
    const label=el('label');label.append(el('span',labelText));
    const input=el('input');input.type=type;if(min!==undefined)input.min=String(min);if(max!==undefined)input.max=String(max);input.required=true;
    label.append(input);return {label,input};
  }
  function renderOperator(rows,quotes,acceptances,role){
    const host=$('printOperatorList');host.replaceChildren();
    if(!rows.length){host.append(el('p','확인할 인쇄 요청이 없습니다.'));return;}
    for(const item of rows){
      const quote=quotes.find(q=>q.request_id===item.id);
      const accepted=acceptances.some(a=>a.request_id===item.id);
      const article=el('article','','print-order-card');
      article.append(el('strong',(PRODUCTS[item.product_key]||item.product_key)+' · '+item.quantity+'개'),cell('신청',item.format_label+' / '+item.service_mode),cell('접수일',formatDate(item.created_at)));
      if(item.notes)article.append(cell('요청',item.notes));
      article.append(artworkControls(item,false));
      if(accepted&&item.fulfillment_mode==='courier'){
        const button=el('button','승인된 배송지 조회','button');button.type='button';
        button.addEventListener('click',async()=>{
          button.disabled=true;
          try{const rows=await list('print_delivery_details?select=recipient_name,recipient_phone,postcode,address_line1,address_line2,delivery_note&request_id=eq.'+item.id+'&limit=1');
            if(rows.length){article.append(cell('배송 수령인',rows[0].recipient_name+' / '+rows[0].recipient_phone));article.append(cell('비공개 배송지',rows[0].postcode+' '+rows[0].address_line1+' '+rows[0].address_line2));}
            else article.append(el('p','배송 정보 미입력'));
          }catch(error){statusText($('memberStatus'),friendlyError(error),true);}
        });article.append(button);
      }
      if(!quote){
        const form=el('form','','operator-form');
        const price=field('제작비·디자인비 합계 (원)', 'number',1,100000000);
        const shipping=field('배송비 (원)', 'number',0,10000000);shipping.input.value='0';
        const notes=field('견적 사양·주의사항');notes.input.maxLength=1000;
        const button=el('button','견적서 발행');button.type='submit';button.className='button primary';
        form.append(price.label,shipping.label,notes.label,button);
        form.addEventListener('submit',async(e)=>{
          e.preventDefault();
          if(!form.checkValidity())return form.reportValidity();
          button.disabled=true;
          try{
            const expiry=new Date(Date.now()+14*86400000).toISOString();
            await rest('/rest/v1/print_quotes',{method:'POST',body:{
              request_id:item.id,operator_id:session()?.userId,printing_krw:Number(price.input.value),
              shipping_krw:Number(shipping.input.value),quote_notes:clean(notes.input.value,1000),
              valid_until:expiry
            },headers:{prefer:'return=minimal'}});
            await loadOrders();
          }catch(error){statusText($('memberStatus'),friendlyError(error),true);button.disabled=false;}
        });article.append(form);
      }else{
        article.append(cell('제시 견적',Number(quote.total_krw).toLocaleString('ko-KR')+'원'));
        article.append(el('p',accepted?'고객 견적 승인 완료':'고객 승인 대기','order-state'));
        if(accepted){
          const f=el('form','','operator-form'),select=el('select');select.required=true;
          for(const [value,label] of Object.entries(EVENTS)){if(value==='payment_verified'&&role!=='manager')continue;const opt=el('option',label);opt.value=value;select.append(opt);}
          const evidence=field('증빙번호 / 업체 주문번호 / 결제 확인번호');
          evidence.input.minLength=8;evidence.input.maxLength=240;
          const note=field('진행 안내 (개인정보·계좌번호 입력 금지)');note.input.required=false;note.input.maxLength=500;
          const b=el('button','제작 기록 추가','button primary');b.type='submit';
          f.append(select,evidence.label,note.label,b);
          f.addEventListener('submit',async(event)=>{
            event.preventDefault();if(!f.checkValidity())return f.reportValidity();b.disabled=true;
            try{
              await rest('/rest/v1/print_fulfillment_events',{method:'POST',body:{
                request_id:item.id,actor_id:session()?.userId,event_key:select.value,
                evidence_ref:clean(evidence.input.value,240),note:clean(note.input.value,500)
              },headers:{prefer:'return=minimal'}});
              await loadOrders();
            }catch(error){statusText($('memberStatus'),'증빙·권한 또는 진행 순서를 확인해 주세요. '+friendlyError(error),true);b.disabled=false;}
          });article.append(f);
        }
      }
      host.append(article);
    }
  }
  async function loadOrders(){
    const auth=session();
    hideQuick();const epoch=quickEpoch;
    $('operatorPanel').hidden=true;$('printOperatorList').replaceChildren();
    $('managerActivationPanel').hidden=true;
    $('printLogin').hidden=!!auth;
    history.replaceChildren();
    if(!auth){cancelPrepared();return promptLogin();}
    statusText($('memberStatus'),'내 인쇄 요청과 견적을 확인하고 있습니다.');
    try{
      const ownerRows=await list('print_requests?select=id,owner_id,product_key,service_mode,format_label,quantity,finish,headline,notes,fulfillment_mode,created_at&owner_id=eq.'+auth.userId+'&order=created_at.desc&limit=30');
      const perms=await list('print_service_operators?select=role,active&user_id=eq.'+auth.userId+'&limit=1');
      const operator=perms.some(p=>p.active===true);
      const centralAdmin=await confirmedAdmin(auth);
      if(epoch!==quickEpoch||!sameAuth(auth))return;
      $('managerActivationPanel').hidden=operator||!centralAdmin;
      if(centralAdmin){
        let savedRows=null;
        try{savedRows=await list('print_saved_designs?select=id,owner_id,product_key,title,format_label,mime_type,byte_size,sha256&owner_id=eq.'+auth.userId+'&order=created_at.desc&limit=100');}catch{}
        if(epoch!==quickEpoch||!sameAuth(auth))return;
        renderQuick(auth,ownerRows,epoch,savedRows);
      }else cancelPrepared();
      const operatorRows=operator?await list('print_requests?select=id,owner_id,product_key,service_mode,format_label,quantity,finish,notes,fulfillment_mode,created_at&order=created_at.desc&limit=30'):ownerRows;
      // All results remain row-level filtered by the identity provider.
      const allIds=[...new Set([...ownerRows,...operatorRows].map(r=>r.id))].filter(ownId);
      const filter=allIds.length?'request_id=in.('+allIds.join(',')+')':'request_id=eq.00000000-0000-0000-0000-000000000000';
      const [quotes,acceptances,events,delivery]=await Promise.all([
        list('print_quotes?select=id,request_id,total_krw,shipping_krw,quote_notes,valid_until&'+filter),
        list('print_quote_acceptances?select=request_id,quote_id&'+filter),
        list('print_fulfillment_events?select=request_id,event_key,created_at&'+filter+'&order=created_at.asc'),
        list('print_delivery_details?select=request_id&'+filter)
      ]);
      if(epoch!==quickEpoch||!sameAuth(auth))return;
      renderCustomer(ownerRows,quotes,acceptances,events,delivery);
      $('operatorPanel').hidden=!operator;
      if(operator)renderOperator(operatorRows,quotes,acceptances,perms[0]?.role);
      statusText($('memberStatus'),'에코디 통합 회원 인증 확인 · 인쇄 요청 '+ownerRows.length+'건 (결제/발주 자동 실행 없음)');
    }catch(error){
      if(epoch!==quickEpoch)return;
      hideQuick();cancelPrepared();
      statusText($('memberStatus'),friendlyError(error),true);
      if(error?.message==='authorization_required')promptLogin();
    }
  }
  $('managerActivateConsent').addEventListener('change',checked=>{ $('activatePrintManager').disabled=!$('managerActivateConsent').checked; });
  $('activatePrintManager').addEventListener('click',async()=>{
    if(!$('managerActivateConsent').checked)return;
    const button=$('activatePrintManager');button.disabled=true;
    statusText($('managerActivateStatus'),'기존 에코디 관리자 권한을 서버에서 검증하고 있습니다.');
    try{
      const granted=await rest('/rest/v1/rpc/print_activate_manager',{method:'POST',body:{}});
      if(granted?.active!==true||granted?.role!=='manager')throw Error('activation_unverified');
      $('managerActivateConsent').checked=false;
      await loadOrders();
      statusText($('memberStatus'),'인쇄 관리자 역할이 기존 중앙 관리자 권한 검증과 감사기록을 통해 활성화됐습니다.');
    }catch(error){statusText($('managerActivateStatus'),'활성화할 수 없습니다. 중앙 플랫폼 관리자 인증상태와 보호 배포를 확인해 주세요.',true);}
    finally{button.disabled=!$('managerActivateConsent').checked;}
  });
  $('loadPrintOrders').addEventListener('click',loadOrders);
  if(session())restorePending();
  loadOrders().catch(()=>{});
})();
