// Private views: no content or role is inferred from client identity. API checks every access.
const ROOT='/cgma/my/deliberation-api';
const labels={membership:'회원 확대·소통',marketing:'공동홍보·마케팅',university:'목포대학교 협력','urban-regeneration':'도시재생·지역협력','digital-education':'AI·디지털 교육',governance:'회계·운영 투명성',other:'기타 제안'};
const won=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const pct=n=>n==null?'—':(100*n).toFixed(1)+'%';
function node(tag,text='',attrs={}){
 const e=document.createElement(tag);e.textContent=text;for(const [k,v] of Object.entries(attrs)){if(k==='class')e.className=v;else e.setAttribute(k,v)}return e;
}
const heading=(text,level='h2')=>node(level,text);
function field(root,label,value,type='text',choices=null){
 const wrap=node('label','',{class:'delib-field'});wrap.append(node('span',label));let el;
 if(choices){el=node('select');for(const [v,t] of choices){const op=node('option',t,{value:v});el.append(op)}el.value=value??''}
 else if(type==='textarea'){el=node('textarea','',{rows:'3',maxlength:'4000'});el.value=value??''}
 else{el=node('input','',{type});if(type==='number'){el.min='0';el.step='1';el.max='1000000000'}el.value=value??''}
 wrap.append(el);root.append(wrap);return el;
}
const button=(root,label,fn)=>{const b=node('button',label,{type:'button',class:'my-tab'});b.addEventListener('click',async()=>{b.disabled=true;try{await fn()}finally{b.disabled=false}});root.append(b);return b};
function section(root,title){const card=node('section','',{class:'my-card'});card.append(heading(title,'h3'));root.append(card);return card}
function table(root,columns,rows){const t=node('table','',{class:'delib-table'}),head=node('thead'),tr=node('tr');for(const col of columns)tr.append(node('th',col,{scope:'col'}));head.append(tr);t.append(head);const body=node('tbody');for(const row of rows){const r=node('tr');for(const x of row)r.append(node('td',String(x??'')));body.append(r)}t.append(body);root.append(t)}
const statusText={AUTH_REQUIRED:'로그인이 필요합니다.',FORBIDDEN:'현재 계정으로는 이 자료를 볼 수 없습니다.',NOT_AVAILABLE:'권한 검증 연결이 아직 준비되지 않았습니다.',SERVICE_UNAVAILABLE:'저장 또는 조회 연결 오류입니다. 입력을 보존하고 다시 시도해 주세요.',SURVEY_CLOSED:'의견수렴 기간이 종료되었거나 아직 시작되지 않았습니다.',REVISION_CONFLICT_OR_CLOSED:'다른 곳에서 변경되었거나 의견수렴이 종료되었습니다. 새로고침 후 확인해 주세요.',EMPTY_FEEDBACK:'의견을 입력해 주세요.',INVALID_INPUT:'입력값과 날짜·금액을 확인해 주세요.',INSUFFICIENT_RESPONSES:'개별 응답 보호를 위해 5건 이상 수렴 후 요약을 공개할 수 있습니다.'};
async function api(token,path,body,signal){
 const r=await fetch(ROOT+path,{method:body===undefined?'GET':'PUT',headers:{authorization:'Bearer '+token,accept:'application/json',...(body===undefined?{}:{'content-type':'application/json'})},cache:'no-store',credentials:'omit',signal,...(body===undefined?{}:{body:JSON.stringify(body)})});
 const d=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(statusText[d.error]||'요청을 처리할 수 없습니다.');e.status=r.status;throw e}return d;
}
const topics={meeting:'임원회의',estimate:'2027년 예산안',amendment:'정관 개정안',result:'처리 결과'};
function budgetView(root,rows){
 if(!rows?.length){root.append(node('p','편성 내역이 없습니다.'));return}
 const pending=rows.some(r=>r.amount==null);
 const sum=dir=>rows.filter(r=>r.direction===dir&&r.amount!=null).reduce((a,r)=>a+Number(r.amount),0);
 const diff=sum('in')-sum('out');
 const nav=node('div'),panel=node('div');root.append(nav,panel);
 const tabs={all:'총괄표',in:'수입내역',out:'지출내역'};
 function show(k){
  for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.key===k));
  panel.replaceChildren();
  const value=n=>n==null?'미정':won(n);
  if(k==='all')table(panel,['구분','금액'],[[pending?'이월금 제외 수입':'수입 합계',won(sum('in'))],['지출 합계',won(sum('out'))],pending?['전년도 이월금','미정']:['예산 차액',won(diff)]]);
  else table(panel,['항목','예산액'],rows.filter(r=>r.direction===k).map(r=>[r.name,value(r.amount)]));
  if(pending)panel.append(node('p','이월금 확정 전입니다. 수입·지출 차액은 확정 후 계산합니다.'));
 }
 for(const [key,label] of Object.entries(tabs))button(nav,label,()=>show(key)).dataset.key=key;
 show('all');
}
export async function deliberationMenu(token){
 try{const {permissions:p}=await api(token,'/access',undefined,AbortSignal.timeout(5000));const items=[];
 if(p?.feedback===true)for(const [id,label] of Object.entries({...topics,feedback:'의견수렴'}))items.push({key:'delib-'+id,label,local:true});
 if(p?.budget===true)items.push({key:'delib-budget',label:'2027 예산 검토',local:true});
 if(p?.plan===true)items.push({key:'delib-plan',label:'2027 실행계획',local:true});
 return items.length?{id:'cgma-deliberation',label:'2027 사업·예산',items}:null;
 }catch{return null}
}
export async function renderDeliberation(root,key,token,signal){
 root.replaceChildren();root.append(heading({'delib-feedback':'2027 사업·예산 의견수렴','delib-budget':'2027 예산 검토 및 시뮬레이션','delib-plan':'2027년 실행계획 · 회장 전용'}[key]||topics[key.slice(6)]||'2027년 사업'));
 const notice=node('p','조회 중입니다.',{role:'status','aria-live':'polite'});root.append(notice);
 const call=(p,b)=>api(token,p,b,signal);
 const report=e=>{if(signal?.aborted)return;if(e.status===401||e.status===403){root.replaceChildren(node('p',e.message));return}notice.textContent=e.message};
 const guard=fn=>async()=>{try{await fn()}catch(e){report(e)}};
 try{
  const topic=key.slice(6);
  if(Object.hasOwn(topics,topic)){
   const {record}=await call('/bulletin/'+topic);if(signal?.aborted)return;
   if(!record){notice.textContent='아직 정회원에게 공유된 내용이 없습니다.';return}
   notice.textContent='정회원 공유 · '+new Date(record.updatedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
   if(topic==='estimate')budgetView(root,record.value.rows);
   else{
    const text=node('p',record.value.text);text.style.whiteSpace='pre-wrap';root.append(text);
    if(topic==='amendment')root.append(node('a','현행 정관 보기',{href:'?tab=my-bylaws'}));
   }
   return;
  }
  if(key==='delib-feedback'){
   const d=await call('/feedback');if(signal?.aborted)return;let rev=d.record?.revision||0;const v=d.record?.value||{projects:[],comment:''};
   notice.textContent=d.open?'의견수렴 중 · 정회원 본인 의견만 표시합니다.':'현재 의견수렴을 받지 않습니다.';
   root.append(node('p','이 의견은 사업계획 수립을 위한 자문이며 총회 의결을 대체하지 않습니다. '+(d.deadline?'마감: '+new Date(d.deadline).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'')));
   const controls=[];
   for(const [project,label] of Object.entries(d.projects||{})){
    const p=v.projects.find(x=>x.project===project)||{},card=section(root,label);
    const choice=field(card,'의견',p.choice||'','text',[['','미응답'],['approve','찬성'],['revise','수정'],['oppose','반대'],['defer','보류']]);
    const priority=field(card,'우선순위(1~5, 5가 가장 높음)',p.priority??0,'number');priority.max='5';
    const budget=field(card,'제안 예산(선택)',p.proposedBudget??'','number');
    const comment=field(card,'제안 내용',p.comment||'','textarea');
    const participate=field(card,'사업 참여 의사',p.participation?'yes':'no','text',[['no','미정 / 없음'],['yes','참여 희망']]);
    controls.push({project,choice,priority,budget,comment,participate});
   }
   const free=field(section(root,'자유 제안'),'의견 및 건의사항',v.comment||'','textarea');
   if(d.summary?.value){const s=d.summary.value;section(root,'회장 승인 공유 요약').append(node('p','연결된 정회원 '+s.eligible+'명 · 참여 '+s.responded+'명 · 응답률 '+pct(s.responseRate)))}
   const b=button(root,rev?'의견 수정 제출':'의견 제출',guard(async()=>{const projects=controls.filter(c=>c.choice.value).map(c=>({project:c.project,choice:c.choice.value,priority:Number(c.priority.value),proposedBudget:c.budget.value===''?null:Number(c.budget.value),comment:c.comment.value,participation:c.participate.value==='yes'}));const r=await call('/feedback',{revision:rev,value:{projects,comment:free.value}});rev=r.record.revision;notice.textContent='제출 완료 · 수정 버전 '+rev;}));
   if(!d.open){for(const x of root.querySelectorAll('input,select,textarea'))x.disabled=true;b.disabled=true}
  }else if(key==='delib-budget'){
   const ref=await call('/references');if(signal?.aborted)return;notice.textContent=ref.source+' · '+new Date(ref.asOf).toLocaleString('ko-KR');
   table(section(root,'2026년 결산 참고자료'),['구분','항목','금액','자료 기준일'],ref.ledger2026.map(x=>[x.kind,x.category,won(x.amount),x.through]));
   budgetView(section(root,'2027년 편성 참고자료'),ref.budget2027);
   section(root,'검토 방향').append(node('p','자체재원 중 상권 활성화·공동마케팅·상인 교육 35~40% 이상, 예비비 10% 목표를 검토합니다. 지원금은 확정 목적사업으로 분리하고, 이월금에 의존하는 반복 지출을 줄입니다.'));
   const choices=[['conservative','보수형'],['base','기준형'],['growth','성장형']];
   const saved=await Promise.all(choices.map(async ([s,l])=>({s,l,...await call('/simulation/'+s)})));if(signal?.aborted)return;
   table(section(root,'저장 시나리오 비교'),['시나리오','자체재원','자체잔액','활성화 비율'],saved.map(x=>[x.l,x.record?won(x.record.value.result.own):'미저장',x.record?won(x.record.value.result.ownBalance):'—',x.record?pct(x.record.value.result.activationShare):'—']));
   const fields={existingMembers:'기존 정회원 수',newMembers:'신규 정회원 수',annualFee:'연회비(원)',joiningFee:'가입비(원)',paymentRate:'납부율(%)',carry:'이월금',confirmedSponsorship:'확정 후원금',otherConfirmed:'기타 확정수입',restrictedGrant:'확정 목적사업 지원금'};
   for(const item of saved){
    const card=section(root,item.l+' 시뮬레이션 · 가정값'),prior=item.record?.value?.input||{};let rev=item.record?.revision||0;
    const inputs={};for(const [k,l] of Object.entries(fields))inputs[k]=field(card,l,k==='paymentRate'?(prior[k]??10000)/100:prior[k]??0,'number');
    inputs.paymentRate.max='100';inputs.paymentRate.step='0.01';
    const expenses=[['activation','own','자체 상권활성화·홍보·교육'],['operations','own','자체 운영·교류'],['reserve','own','예비비'],['grant','restricted','목적사업 지출']];
    const ei=expenses.map(([id,fund,label])=>({id,fund,category:id==='grant'?'activation':id,el:field(card,label,prior.expenses?.find(x=>x.id===id)?.amount??0,'number')}));
    const output=node('p','',{role:'status'});card.append(output);
    const make=()=>({...Object.fromEntries(Object.entries(inputs).map(([k,e])=>[k,Math.round(Number(e.value)*(k==='paymentRate'?100:1))])),expenses:ei.map(x=>({id:x.id,fund:x.fund,category:x.category,amount:Number(x.el.value)}))});
    const preview=()=>{const d=make(),own=d.carry+Math.round((d.existingMembers+d.newMembers)*d.annualFee*d.paymentRate/10000)+Math.round(d.newMembers*d.joiningFee*d.paymentRate/10000)+d.confirmedSponsorship+d.otherConfirmed;const spent=d.expenses.filter(x=>x.fund==='own').reduce((a,x)=>a+x.amount,0);output.textContent='예상 자체재원 '+won(own)+' · 잔액 '+won(own-spent)+' · 목적사업 잔액 '+won(d.restrictedGrant-d.expenses[3].amount)};
    for(const e of card.querySelectorAll('input'))e.addEventListener('input',preview);preview();
    button(card,'시나리오 저장',guard(async()=>{const r=await call('/simulation/'+item.s,{revision:rev,value:make()});rev=r.record.revision;const x=r.record.value.result;output.textContent='저장 완료 · 자체잔액 '+won(x.ownBalance)+' · 활성화 '+pct(x.activationShare)+' · 예비비 '+pct(x.reserveShare)+' · 목적사업 잔액 '+won(x.restrictedBalance)+(x.warnings.length?' · 점검: '+x.warnings.map(w=>({OWN_SHORTFALL:'자체재원 부족',RESTRICTED_SHORTFALL:'목적사업 부족',CARRY_DEPENDENCE:'이월금 의존',ACTIVATION_BELOW_TARGET:'활성화 목표 미달',RESERVE_BELOW_TARGET:'예비비 목표 미달'}[w]||w)).join(', '):'')}));
   }
  }else if(key==='delib-plan'){
   const d=await call('/plan');if(signal?.aborted)return;let rev=d.record?.revision||0,srev=d.summary?.revision||0;const plan=d.record?.value||d.defaultPlan;
   const publish=section(root,'정회원 자료 관리');
   publish.append(node('p','개인정보와 내부 검토 내용은 제외해 주세요. 예산안은 게시 당시의 항목별 금액만 공유됩니다.'));
   for(const [id,label] of Object.entries(topics)){
    let revision=d.publications?.[id]?.revision||0;
    const prev=d.publications?.[id]?.value;
    const card=section(publish,label);
    const input=id==='estimate'?field(card,'이월금 (미정이면 비워 두세요)',prev?.carry??'','number'):field(card,id==='result'?'안건별 반영 여부와 사유':id==='amendment'?'현행 조문 · 개정안 · 사유 · 시행 예정일':'회의 일시 · 장소 · 논의 내용',prev?.text||'','textarea');
    const status=node('p',prev?.published?'게시 중':'미게시',{role:'status'});card.append(status);
    for(const published of [true,false])button(card,published?'정회원에게 게시':'게시 중단',guard(async()=>{
     if(!input.checkValidity()){input.reportValidity();return}
     if(!window.confirm(label+(published?'을 정회원에게 공유하시겠습니까?':' 게시를 중단하시겠습니까?')))return;
     const value=id==='estimate'?{published,carry:input.value===''?null:Number(input.value)}:{published,text:input.value};
     const res=await call('/bulletin/'+id,{revision,value});revision=res.record.revision;
     status.textContent=published?'게시 중':'미게시';
    }));
   }
   notice.textContent=d.stats.responded?'실제 응답에 근거한 회장 검토 자료':'의견수렴 전 초안 · 실제 의견 없음';
   const overview=section(root,'참여 현황');overview.append(node('p','연결된 정회원 '+d.stats.eligible+'명 · 참여 '+d.stats.responded+'명 · 미참여 '+d.stats.unanswered+'명 · 응답률 '+pct(d.stats.responseRate)),node('p','명부 기준일 '+d.rosterAsOf+' · 응답률은 인증 연결된 고유 정회원 기준입니다. 미응답은 찬반에 포함하지 않습니다.'));
   if(d.coverage)overview.append(node('p','활성 명부 '+d.coverage.activeRosterEntries+'개 항목 · 인증 연결 '+d.coverage.linkedRosterEntries+'개 · 미연결 '+d.coverage.unlinkedRosterEntries+'개 (명부 항목 수와 사람 수는 다를 수 있음)'));
   table(overview,['사업','찬성','수정','반대','보류','평균 우선순위'],Object.entries(d.stats.projects).map(([k,x])=>[labels[k],x.approve,x.revise,x.oppose,x.defer,x.answered?(x.priorityTotal/x.answered).toFixed(1):'—']));
   const management=section(root,'의견수렴 관리');const open=field(management,'설문 상태',plan.open?'open':'closed','text',[['closed','종료 / 미시작'],['open','접수 중']]);
   const deadline=field(management,'마감(한국시간, 선택)',plan.deadline?new Date(Date.parse(plan.deadline)+9*3600000).toISOString().slice(0,16):'','datetime-local');
   for(const row of d.responses){const c=section(root,'제출 의견 · 수정 '+row.revision);for(const p of row.feedback.projects)c.append(node('p',labels[p.project]+' · '+({approve:'찬성',revise:'수정',oppose:'반대',defer:'보류'}[p.choice])+' · '+p.comment+(p.proposedBudget==null?'':' · '+won(p.proposedBudget))));c.append(node('p',row.feedback.comment))}
   const controls=plan.projects.map(p=>{const card=section(root,labels[p.project]||p.project);const evidence=d.defaultPlan.projects.find(x=>x.project===p.project);if(evidence)card.append(node('p','최신 의견 근거: '+evidence.reason));const f={};for(const [k,label] of Object.entries({goal:'목표',activities:'세부 활동',owner:'담당 직책 / 확정 담당자',partner:'협력기관',metric:'성과지표',risk:'위험 및 대응',followup:'후속 조치',reason:'의견 반영 및 판단 사유'}))f[k]=field(card,label,p[k]||'','textarea');
    f.decision=field(card,'채택 여부',p.decision,'text',[['draft','검토 전'],['adopt','채택'],['revise','보완'],['defer','보류'],['reject','기각']]);
    f.progress=field(card,'진척 상태',p.progress,'text',[['not-started','미착수'],['in-progress','진행 중'],['done','완료'],['blocked','차단']]);
    f.start=field(card,'시작일',p.start,'date');f.end=field(card,'종료일',p.end,'date');f.unitCost=field(card,'단가',p.unitCost,'number');f.quantity=field(card,'횟수 / 수량',p.quantity,'number');f.fund=field(card,'재원',p.fund,'text',[['own','자체재원'],['restricted','목적사업']]);return {project:p.project,f}});
   const note=field(section(root,'회장 검토 기록'),'의결·후속 사항',plan.note||'','textarea');
   button(root,'회장 전용 실행계획 저장',guard(async()=>{const projects=controls.map(({project,f})=>({project,...Object.fromEntries(Object.entries(f).map(([k,e])=>[k,['unitCost','quantity'].includes(k)?Number(e.value):e.value]))}));const value={projects,note:note.value,open:open.value==='open',deadline:deadline.value?new Date(deadline.value+'+09:00').toISOString():''};const r=await call('/plan',{revision:rev,value});rev=r.record.revision;notice.textContent='회장 전용 계획 저장 완료 · 의결 또는 집행은 별도 절차입니다.'}));
   button(root,'참여율 요약만 회원에게 공개',guard(async()=>{if(!window.confirm('개별 의견을 제외한 참여율 요약을 공개하시겠습니까?'))return;const r=await call('/summary-publish',{revision:srev,value:{}});srev=r.record.revision;notice.textContent='비식별 참여율 요약 공개 완료.'}));
  }
 }catch(e){report(e)}
}
