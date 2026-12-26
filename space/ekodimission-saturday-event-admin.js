/* 토요모임 특별행사 신청 관리 (#13091). 권한은 서버가 매번 다시 확인한다. */
(()=>{
  'use strict';
  const root=document.querySelector('[data-saturday-event-admin]');
  if(!root)return;
  if(new URLSearchParams(location.search).get('embed')==='my')document.documentElement.classList.add('se-embed');
  const date=root.dataset.saturdayEventAdmin,base='/ekodimission/board/api/saturday/event',query='?date='+date,publicUrl='https://ekodi.kr/mission/saturday/'+date;
  const $=s=>root.querySelector(s),state=$('[data-sa-state]'),form=$('[data-sa-form]');
  const LABEL={join:'참석',cancel:'불참',maybe:'미정'};
  let data=null,run=0,busy=false;
  const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
  const say=(text,kind='')=>{state.textContent=text;state.dataset.state=kind};
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
  const won=v=>v===null||v===undefined?null:v.toLocaleString('ko-KR')+'원';
  const when=v=>{const d=new Date(v);return Number.isNaN(d.getTime())?'':d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})};
  async function call(path,options={}){
    const response=await fetch(base+path,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(20000),...options,
      headers:{accept:'application/json',authorization:'Bearer '+token(),...(options.body?{'content-type':'application/json'}:{})}});
    const result=await response.json().catch(()=>null);
    if(!response.ok||!result?.ok){const error=new Error(result?.error||'service_unavailable');error.status=response.status;error.field=result?.field;throw error}
    return result;
  }
  function notice(){
    const e=data.event,d=new Date(e.date+'T00:00:00Z'),[h,m]=e.time.split(':').map(Number);
    const day=(d.getUTCMonth()+1)+'월 '+d.getUTCDate()+'일('+'일월화수목금토'[d.getUTCDay()]+')';
    const time=(h>=12?'오후 ':'오전 ')+(h%12||12)+'시'+(m?' '+m+'분':'');
    return ['에코디선교회 '+e.title,'',...(e.theme?[e.theme,'']:[]),...(e.intro?[e.intro,'']:[]),'▪ 일시: '+day+' '+time,...(e.departure?['▪ 출발: '+e.departure]:[]),'▪ 장소: '+e.venue+(e.address?' ('+e.address+')':''),
      ...(e.noticeProgram||e.program?['▪ 내용: '+(e.noticeProgram||e.program)]:[]),'','▶ 참석 신청',publicUrl,'',
      '원활한 식사 준비를 위해 미리 참석 여부를 알려주시기 바랍니다.','','에코디선교회'].join('\n');
  }
  const FIELDS=[['h','공개 정보'],['title','행사명'],['theme','주제'],['time','시작','time'],['endsAt','마침','time'],['venue','식사 장소'],['address','주소'],['departure','출발 안내'],['mapUrl','지도 링크','url'],['afterPlace','나눔 장소'],
    ['program','내용'],['noticeProgram','공지문에 넣을 내용'],['scripture','말씀'],['venueNote','장소 안내 문구','wide'],['intro','소개','wide'],['contact','문의처'],
    ['h','운영자만 보는 정보'],['expected','예상 인원(명)','number'],['budget','내부 예산(원)','number'],['mealPrice','1인 식사비(원)','number'],['cafePrice','1인 카페비(원)','number']];
  function paintForm(){
    form.replaceChildren();
    for(const [key,label,type] of FIELDS){
      if(key==='h'){form.append(el('h3',label));continue}
      const box=el('label',label,'se-field'+(type==='wide'?' se-wide':'')),input=document.createElement('input');
      input.name=key;input.type=type&&type!=='wide'?type:'text';
      if(type==='number'){input.min='0';input.inputMode='numeric'}
      const value=type==='number'?data.private[key]:data.event[key];input.value=value??'';
      box.append(input);form.append(box);
    }
    const open=el('label',undefined,'se-check se-wide'),box=document.createElement('input');box.type='checkbox';box.name='registrationOpen';box.checked=data.registrationSwitch;
    open.append(box,el('span','온라인 신청을 받습니다. 체크를 풀고 저장하면 마감됩니다.'));
    const actions=el('div',undefined,'se-actions se-wide'),save=el('button','저장','button primary');save.type='submit';actions.append(save);form.append(open,actions);
  }
  function paint({keepForm=false}={}){
    const s=data.summary,p=data.private;
    $('[data-sa-title]').textContent=data.event.title+' 신청 관리';
    const money=(value,extra)=>[won(value)??'단가 입력 필요',extra];
    const stats=[['실제 참석 예정',s.headcount+'명','본인 '+s.join+' + 동반 '+s.companions],['미정',s.maybe+'건','동반 포함 '+s.maybeHeadcount+'명'],['불참',s.cancel+'건',''],['전체 응답',s.responses+'건',p.expected===null?'':'예상 '+p.expected+'명(잠정)'],
      ['예상 식사비',...money(s.cost.meal,'')],['예상 카페비',...money(s.cost.cafe,'')],['예상 합계',...money(s.cost.total,s.costWithMaybe.total===null||!s.maybeHeadcount?'':'미정 포함 '+won(s.costWithMaybe.total))],
      ['내부 예산',won(p.budget)??'입력 필요',s.budgetLeft===null?'':s.budgetLeft<0?won(-s.budgetLeft)+' 초과':won(s.budgetLeft)+' 여유']];
    $('[data-sa-stats]').replaceChildren(...stats.map(([label,value,extra])=>{const d=el('div');const dd=el('dd',value);if(extra)dd.append(el('small',extra));d.append(el('dt',label),dd);return d}));
    $('[data-sa-note]').textContent=data.plannedWithoutForm?'정기참여나 홈에서 참석으로 표시했지만 이 신청서는 내지 않은 회원이 '+data.plannedWithoutForm+'명 있습니다. 위 인원에는 넣지 않았습니다.':'';
    const rows=data.applicants.map((a,i)=>{
      const tr=el('tr',undefined,'se-person'),name=el('td',a.name);
      if(a.sameName)name.append(el('small','같은 이름 있음'));
      const manage=el('td',undefined,'se-noprint'),button=el('button','삭제');button.type='button';button.setAttribute('aria-label',a.name+' 신청 삭제');
      button.addEventListener('click',()=>removeRow(button,a));manage.append(button);
      const phone=el('td');if(a.phone){const link=el('a',a.phone);link.href='tel:'+a.phone.replace(/[^+\d]/g,'');phone.append(link)}else phone.append(el('small','연락처 없음'));
      const edit=el('button','수정');edit.type='button';edit.setAttribute('aria-label',a.name+' 신청 수정');edit.addEventListener('click',()=>tr.replaceWith(editor(a)));manage.prepend(edit,' ');
      tr.append(el('td',String(i+1)),name,phone,el('td',LABEL[a.attendance]),el('td',a.companions?a.companions+'명':'-',a.companions?'se-has':'se-none'),el('td',a.mealNote||'-',a.mealNote?'se-has':'se-none'),el('td',when(a.createdAt)),manage);
      return tr;
    });
    if(!rows.length){const tr=el('tr'),td=el('td','아직 신청이 없습니다.');td.colSpan=8;tr.append(td);rows.push(tr)}
    rows.push(editor(null));
    $('[data-sa-rows]').replaceChildren(...rows);
    $('[data-sa-notice]').value=notice();
    const photo=$('[data-sa-photo]');photo.hidden=!data.event.photoUrl;if(data.event.photoUrl)photo.src=data.event.photoUrl;
    $('[data-sa-photo-remove]').hidden=!data.event.photoUrl;
    if(!keepForm)paintForm();
    $('[data-sa-body]').hidden=false;
  }
  // 신청 대신 등록(a 없음)·수정. 마감되었거나 지난 모임도 저장된다.
  function editor(a){
    const tr=el('tr',undefined,'se-noprint se-editor'),input=(name,value,label,type='text')=>{const n=document.createElement('input');n.name=name;n.type=type;n.value=value;n.placeholder=label;n.setAttribute('aria-label',label);n.style.cssText='width:100%;min-width:64px;box-sizing:border-box';return n};
    const name=input('name',a?.name||'','이름'),phone=input('phone',a?.phone||'','연락처(필수)','tel'),count=input('companions',String(a?.companions||0),'추가 인원','number'),pick=document.createElement('select');
    phone.required=true;phone.inputMode='tel';count.min='0';count.max='10';count.inputMode='numeric';
    const extra=el('label',undefined,'se-count');extra.append(el('span','추가 인원'),count);
    // 대신 등록은 늘 「참석」으로 넣는다. 참석 여부는 등록한 뒤 「수정」에서만 바꾼다.
    pick.setAttribute('aria-label','참석 여부');for(const [k,t] of Object.entries(LABEL)){const o=el('option',t);o.value=k;o.selected=k===(a?.attendance||'join');pick.append(o)}
    const save=el('button',a?'저장':'대신 등록');save.type='button';
    save.addEventListener('click',async()=>{
      if(!phone.value.trim()){say('연락처를 입력해 주세요.','error');phone.focus();return}
      save.disabled=true;
      try{data=await call('/admin'+query,{method:'POST',body:JSON.stringify({...(a?{id:a.id}:{}),name:name.value,phone:phone.value,attendance:pick.value,companions:Number(count.value||0)})});paint({keepForm:true});say(a?'신청을 수정했습니다.':'신청을 등록했습니다.')}
      catch(error){save.disabled=false;say({invalid_name:'이름을 확인해 주세요.',invalid_phone:'연락처를 확인해 주세요.',invalid_companions:'추가 인원은 0~10명입니다.'}[error.message]||'저장하지 못했습니다. 다시 시도해 주세요.','error')}
    });
    const cell=(...n)=>{const d=el('td');d.append(...n);return d};
    tr.append(el('td',a?'':'+'),cell(name),cell(phone),a?cell(pick):el('td',''),cell(extra),el('td',a?.mealNote||''),el('td',''),cell(save));return tr;
  }
  async function removeRow(button,a){
    if(button.dataset.sure!=='1'){button.dataset.sure='1';button.textContent='한 번 더 누르면 삭제';setTimeout(()=>{button.dataset.sure='';button.textContent='삭제'},4000);return}
    button.disabled=true;
    try{data=await call('/admin'+query+'&id='+a.id,{method:'DELETE'});paint({keepForm:true});say(a.name+' 님의 신청을 삭제했습니다.')}
    catch{button.disabled=false;say('삭제하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.','error')}
  }
  async function load(keepForm=false){
    const mine=++run;
    if(!token()){$('[data-sa-login]').hidden=false;$('[data-sa-body]').hidden=true;say('선교회 운영관리자로 로그인해 주세요.');return}
    try{
      const next=await call('/admin'+query);if(mine!==run)return;
      data=next;$('[data-sa-login]').hidden=true;paint({keepForm});if(!share)void loadShare();
      say(data.event.registrationOpen?'신청을 받고 있습니다.':data.event.upcoming?'신청을 마감한 상태입니다.':'지난 모임입니다.');
    }catch(error){
      if(mine!==run)return;
      if(error.status===401||error.status===403){$('[data-sa-body]').hidden=true;$('[data-sa-login]').hidden=error.status===403}
      say(error.status===403?'이 계정에는 선교회 운영관리 권한이 없습니다.':error.status===401?'로그인이 만료되었습니다. 다시 로그인해 주세요.':'명단을 불러오지 못했습니다. 잠시 뒤 새로고침을 눌러 주세요.','error');
    }
  }
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;busy=true;
    const body={registrationOpen:form.elements.registrationOpen.checked};
    for(const [key,,type] of FIELDS)if(key!=='h'){const v=form.elements[key].value.trim();body[key]=type==='number'?(v===''?null:Number(v)):v}
    try{data=await call('/admin'+query,{method:'PUT',body:JSON.stringify(body)});paint();say('저장했습니다. 신청 화면과 일정표에 바로 반영됩니다.')}
    catch(error){const label=FIELDS.find(f=>f[0]===error.field)?.[1];say(error.message==='invalid_event'?(label?'「'+label+'」 값을 확인해 주세요.':'행사명, 장소, 시작·마침 시각을 확인해 주세요.'):'저장하지 못했습니다. 다시 시도해 주세요.','error')}
    finally{busy=false;state.scrollIntoView({block:'center'})}
  });
  const copy=async(button,text)=>{const label=button.textContent;try{await navigator.clipboard.writeText(text)}catch{const t=$('[data-sa-notice]'),old=t.value;t.value=text;t.select();document.execCommand('copy');t.value=old}button.textContent='복사했습니다';setTimeout(()=>{button.textContent=label},1800)};
  $('[data-sa-copy-notice]').addEventListener('click',e=>copy(e.currentTarget,notice()));
  $('[data-sa-copy-link]').addEventListener('click',e=>copy(e.currentTarget,publicUrl));
  $('[data-sa-refresh]').addEventListener('click',()=>void load(true));
  $('[data-sa-print]').addEventListener('click',()=>window.print());
  $('[data-sa-csv]').addEventListener('click',()=>{
    // 엑셀이 수식으로 읽지 않도록 =,+,-,@ 로 시작하는 값은 앞에 작은따옴표를 붙인다.
    const cell=v=>'"'+String(v??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';
    const lines=[['번호','이름','연락처','참석 여부','동반 인원','식사 요청','신청 시각'],...data.applicants.map((a,i)=>[i+1,a.name,a.phone,LABEL[a.attendance],a.companions,a.mealNote,when(a.createdAt)])];
    const a=el('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download='토요모임-신청자-'+date+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  });
  $('[data-sa-photo-file]').addEventListener('change',async e=>{
    const file=e.target.files[0];if(!file)return;
    if(!$('[data-sa-photo-rights]').checked){say('사용할 수 있는 사진인지 먼저 표시해 주세요.','error');e.target.value='';return}
    try{
      say('사진을 올리고 있습니다.');
      const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'}),scale=Math.min(1,1280/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
      canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
      let image='';for(const q of [.82,.7,.55]){image=canvas.toDataURL('image/jpeg',q);if(image.length<850000)break}
      await call('/photo'+query,{method:'PUT',body:JSON.stringify({image,rightsConfirmed:true})});
      await load(true);say('식당 사진을 올렸습니다.');
    }catch{say('사진을 올리지 못했습니다. JPG 사진으로 다시 시도해 주세요.','error')}
    e.target.value='';
  });
  $('[data-sa-photo-remove]').addEventListener('click',async()=>{try{await call('/photo'+query,{method:'DELETE'});await load(true);say('식당 사진을 내렸습니다.')}catch{say('사진을 내리지 못했습니다.','error')}});
  // 말씀 · 나눔 순서지: 초안을 검토해 고치고, 공개해야 참석자에게 보인다.
  let share=null;
  const shareForm=$('[data-sa-share-form]'),shareState=$('[data-sa-share-state]'),shareToggle=$('[data-sa-share-toggle]');
  function paintShare(message=''){
    shareState.textContent=message||(share.open?'공개 중입니다. 신청 화면에서도 열 수 있습니다.':'검토 전 초안입니다. 공개해야 참석자에게 보입니다.');
    shareToggle.hidden=false;shareToggle.textContent=share.open?'공개 중지':'검토 완료 · 공개';
    shareForm.replaceChildren(...share.sections.map((section,i)=>{
      const box=el('fieldset',undefined,'se-share-edit'),legend=el('legend',(i+1)+'. '+section.title);box.append(legend);
      for(const [key,label,tag] of [['title','제목','input'],['time','시각','input'],['body','내용 (줄 앞에 - 를 붙이면 목록이 됩니다)','textarea']]){
        const field=el('label',label,'se-field'),input=document.createElement(tag);input.name=key+i;
        if(key==='time')input.type='time';if(tag==='textarea')input.rows=8;
        input.value=section[key];field.append(input);box.append(field);
      }
      return box;
    }));
    const save=el('button','순서지 저장','button primary');save.type='submit';shareForm.append(save);
  }
  async function loadShare(){try{share=(await call('/share'+query)).share;paintShare()}catch{shareState.textContent='나눔 순서지를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.'}}
  async function saveShare(open,message){
    // 고치던 내용도 함께 저장한다. 제목과 내용을 모두 비운 순서는 뺀다.
    const sections=share.sections.map((_,i)=>({title:shareForm.elements['title'+i].value,time:shareForm.elements['time'+i].value,body:shareForm.elements['body'+i].value})).filter(s=>s.title.trim()||s.body.trim());
    try{share=(await call('/share'+query,{method:'PUT',body:JSON.stringify({open,sections})})).share;paintShare(message)}
    catch(error){shareState.textContent=error.message==='invalid_share'?'제목이 비었거나 내용이 2,000자를 넘는 순서가 있습니다.':'저장하지 못했습니다. 다시 시도해 주세요.'}
    shareState.scrollIntoView({block:'center'});
  }
  shareForm.addEventListener('submit',e=>{e.preventDefault();void saveShare(share.open,'저장했습니다.'+(share.open?' 공개 화면에 바로 반영됩니다.':' 아직 공개 전입니다.'))});
  shareToggle.addEventListener('click',()=>void saveShare(!share.open));
  let seen=null;
  const authChanged=()=>{const now=token();if(now===seen)return;seen=now;void load(Boolean(data))};
  window.addEventListener('ekodi:mission-auth-changed',authChanged);
  setTimeout(()=>{if(seen===null){seen=token();void load()}},2500);
  if(token())authChanged();
})();
