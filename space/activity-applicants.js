/* 활동 신청현황 공통 화면 (ACTIVITY-APPLICANTS-001). 서버가 이미 가린 값만 받아 글자로 그린다. */
(()=>{
  'use strict';
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
  function mount(box,url,{onCount=()=>{},headers=()=>({accept:'application/json'})}={}){
    let run=0;
    async function load(){
      const mine=++run;
      if(!box.childElementCount)box.replaceChildren(el('p','신청현황을 불러오고 있습니다.','aa-note'));
      try{
        const response=await fetch(url,{headers:headers(),cache:'no-store',signal:AbortSignal.timeout(12000)});
        const data=await response.json().catch(()=>null);
        if(mine!==run)return;
        if(!response.ok||!data?.ok||!Array.isArray(data.rows))throw new Error('unavailable');
        onCount(data.total);
        const out=[];
        if(!data.total)out.push(el('p','아직 신청이 없습니다.','aa-note'));
        if(data.rows.length){
          const table=el('table',undefined,'aa-table'),head=el('thead'),line=el('tr'),body=el('tbody');
          for(const name of ['번호','이름','연락처']){const th=el('th',name);th.scope='col';line.append(th)}
          head.append(line);
          for(const row of data.rows){const tr=el('tr');tr.append(el('td',String(row.no)+(row.operatorOnly?'*':'')),el('td',row.name),el('td',row.phone||'비공개'));body.append(tr)}
          table.append(head,body);out.push(table);
        }
        if(data.rows.some(row=>row.operatorOnly))out.push(el('p','* 표시는 운영자에게만 보입니다. 신청현황 안내 전에 접수되어 다른 분에게는 건수로만 나옵니다.','aa-note'));
        if(data.unnamed)out.push(el('p',(data.rows.length?'이 밖에 ':'')+data.unnamed+'건은 신청현황 안내 전에 접수되어 건수로만 표시합니다.','aa-note'));
        out.push(el('p','개인정보 보호를 위해 이름과 연락처 일부를 가렸습니다.','aa-note'));
        box.replaceChildren(...out);
      }catch{
        if(mine!==run)return;
        const retry=el('button','다시 불러오기','button secondary');retry.type='button';retry.addEventListener('click',()=>{box.replaceChildren();void load()});
        box.replaceChildren(el('p','신청현황을 불러오지 못했습니다.','aa-note'),retry);
      }
    }
    void load();
    return load;
  }
  // 신청서 하나에 「신청하기 | 신청현황」 탭을 붙인다. 신청 마감 뒤에도 신청현황은 그대로 보인다.
  function attachTabs(form,url){
    const bar=el('div',undefined,'aa-tabs'),panel=el('div',undefined,'aa-panel'),count=el('span',undefined,'aa-count'),buttons=[];
    bar.setAttribute('role','tablist');bar.setAttribute('aria-label','활동 신청');panel.hidden=true;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-label','신청현황');
    const select=on=>{form.hidden=on===1;panel.hidden=on!==1;buttons.forEach((b,i)=>{b.setAttribute('aria-selected',String(i===on));b.tabIndex=i===on?0:-1})};
    ['신청하기','신청현황'].forEach((label,i)=>{
      const button=el('button',label);button.type='button';button.setAttribute('role','tab');if(i)button.append(count);
      button.addEventListener('click',()=>select(i));
      button.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();select(1-i);buttons[1-i].focus()}});
      buttons.push(button);bar.append(button);
    });
    form.before(bar);form.after(panel);select(location.hash==='#status'?1:0);
    return mount(panel,url,{onCount:n=>{count.textContent=n+'건'}});
  }
  window.EKODIActivityApplicants=Object.freeze({mount,attachTabs});
  for(const box of document.querySelectorAll('[data-activity-applicants]'))mount(box,box.dataset.activityApplicants);
})();
