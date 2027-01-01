// EKODI-EXPERT-COUNCIL-001 — 최고관리자 「AI 운영센터 → 운영 현황」 맨 위의 전문가 회의 카드.
(() => {
  'use strict';
  const SOURCE='/api/control/ai/v8/council';
  const token=()=>{try{return sessionStorage.getItem('ekodi-auth-token')||''}catch{return''}};
  const add=(parent,tag,text='',className='')=>{const el=document.createElement(tag);if(className)el.className=className;el.textContent=text;parent.append(el);return el};
  const day=v=>v&&!Number.isNaN(Date.parse(v))?new Date(v).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric'}):'확인필요';
  const PHASE={not_started:'첫 회의 전',idle:'다음 회의 대기',proposed:'승인 필요',running:'실행 중'};
  const OUTCOME={started:'진행 중',observed:'숫자 확인',observe_failed:'확인 실패',no_quorum:'의견 부족으로 보류',no_review:'검토 없음으로 보류',no_free_provider:'무료 AI 없음',vetoed:'보안 AI 거부',proposed:'승인 요청',running:'실행 중',improved:'효과 있음',not_improved:'효과 없음',not_executed:'게시 안 됨',declined:'거절',stopped:'중단',expired:'기한 지남'};
  let host=null,busy=false;
  async function call(body){
    const response=await fetch(SOURCE,{method:body?'POST':'GET',cache:'no-store',credentials:'same-origin',headers:{authorization:`Bearer ${token()}`,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
    const data=await response.json().catch(()=>null);
    if(!response.ok||!data?.ok)throw new Error(data?.code||String(response.status));
    return data;
  }
  function button(parent,label,body,confirmText){
    const el=add(parent,'button',label);el.type='button';
    el.addEventListener('click',async()=>{if(busy||(confirmText&&!window.confirm(confirmText)))return;busy=true;el.disabled=true;
      try{await call(body);await load()}catch(error){status(`처리하지 못했습니다 (${error.message}). 새로고침한 뒤 다시 눌러 주세요.`)}finally{busy=false;el.disabled=false}});
  }
  function status(message){const el=host?.querySelector('[data-council-status]');if(el)el.textContent=message}
  function render(data){
    const body=host.querySelector('[data-council-body]');body.replaceChildren();
    add(body,'p',`${data.paused?'일시정지':PHASE[data.phase]||data.phase} · 홈페이지 구독`,'ai-council-phase');
    const p=data.proposal;
    if(p){
      const card=add(body,'div','','ai-council-proposal');
      add(card,'strong',p.label);add(card,'p',p.title);add(card,'p',p.caption,'ai-council-caption');
      for(const v of data.votes||[])add(card,'p',v.agent==='security'?`${v.name}: ${v.valid?v.reason:'검토 없음'}`:`${v.name}: ${v.valid?`${v.label} — ${v.reason}`:'의견 없음'}`,'ai-council-vote');
      const row=add(card,'div','','ai-council-actions');
      if(data.phase==='proposed'){
        button(row,p.kind==='social'?'이 문구로 게시 승인':'진행 승인',{action:'approve',meetingId:data.meetingId},p.kind==='social'?'이 문구를 에코디몰 소셜 채널에 14일 동안 채널마다 한 번 게시합니다. 승인할까요?':'');
        button(row,'거절',{action:'decline',meetingId:data.meetingId});
      }else if(data.phase==='running'){add(row,'span',`${day(data.dueAt)}에 결과를 평가합니다`);button(row,'중단',{action:'stop',meetingId:data.meetingId},'이 안을 중단할까요?')}
    }
    if(data.phase!=='proposed'){
      const next=data.paused?'회의가 일시정지되어 있습니다':'다음 회의 오전 9시';
      add(body,'p',`지금 승인할 안이 없습니다 · ${next}`,'ai-council-empty');
    }
    const scores=add(body,'p','','ai-council-scores');
    scores.textContent=(data.scores||[]).map(s=>`${s.name} 제안 ${s.proposals} · 채택 ${s.adopted} · 효과 ${s.improved}`).join(' / ');
    const log=add(body,'details');add(log,'summary','최근 회의');
    for(const m of data.meetings||[]){const down=Object.entries(m.providers||{}).filter(([,p])=>p.down).map(([id])=>id).join(', ');add(log,'p',`${m.held_on} · ${OUTCOME[m.outcome]||m.outcome}${m.label?` · ${m.label}`:''} · ${m.summary}${down?` · 응답 없던 AI: ${down}`:''}`)}
    const foot=add(body,'div','','ai-council-actions');button(foot,data.paused?'회의 다시 시작':'회의 일시정지',{action:data.paused?'resume':'pause'});
  }
  async function load(){
    if(!token()){status('로그인 후 볼 수 있습니다.');return}
    status('불러오는 중입니다.');
    try{render(await call());status('')}catch(error){status(`회의 기록을 불러오지 못했습니다 (${error.message}).`)}
  }
  function mount(){
    const main=document.querySelector('#aiOpsPanel .ai-ops-main');if(!main)return false;if(main.querySelector('.ai-council-block'))return true;
    host=document.createElement('section');host.className='ai-ops-block ai-council-block';host.setAttribute('aria-label','전문가 회의');
    const head=add(host,'div','','ai-eval-heading');add(head,'h3','전문가 회의');const refresh=add(head,'button','새로고침');refresh.type='button';refresh.addEventListener('click',load);
    add(host,'p','','ai-council-status').setAttribute('data-council-status','');host.querySelector('[data-council-status]').setAttribute('role','status');
    add(host,'div').setAttribute('data-council-body','');main.prepend(host);load();return true;
  }
  const start=()=>{if(mount())return;const observer=new MutationObserver(()=>{if(mount())observer.disconnect()});observer.observe(document.body,{childList:true,subtree:true})};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
