const audiences={
"공무원·공공기관":"공문·민원·회의 등 비식별 행정 예제",
"대학 교직원":"학사·행정·교육지원 업무 예제",
"교사·교육자":"수업설계·학습자료·평가 예제",
"소상공인":"매장 운영·고객응대·홍보 예제",
"예비창업자":"고객문제·사업모델·서비스 기획 예제",
"청년·대학생":"진로·취업·프로젝트 예제",
"일반 주민":"생활정보·문서·일정 예제",
"중장년·시니어":"스마트폰·생활 편의·안전 예제",
"청소년":"학습·창작·디지털 시민성 예제",
"기업·재직자":"직무 문서·협업·업무개선 예제",
"지역공동체·비영리":"지역 의제·행사·공익활동 예제",
"메이커스페이스":"디자인·콘텐츠·제작기획 예제"};
export const courses=[
["ai-basic","생성형 AI 입문과 디지털 활용","질문 작성·답변 검증·기본 활용","생활/직무 질문 카드와 검증 체크리스트","명확한 목표·조건·출력 형식으로 질문을 다시 쓰고 답변의 오류를 확인한다."],
["office","AI 행정·사무업무 혁신","보고서·회의록·안내문·문서 요약","업무문서 1종과 검토 체크리스트","가상 회의록에서 결정사항과 담당 업무를 정리하고 원문과 대조한다."],
["prompt","프롬프트 설계와 AI 협업","역할·맥락·제약·평가 기준·반복 개선","직무별 프롬프트 템플릿","동일한 과제를 서로 다른 프롬프트로 수행하고 품질 기준으로 비교한다."],
["sns","AI SNS 콘텐츠와 홍보 디자인","대상 분석·홍보 문구·이미지·게시 계획","홍보 콘텐츠 3종과 게시 계획","가상 행사 또는 상품을 선택하여 문구와 이미지 기획안을 만든다."],
["business","AI 소상공인 경영과 마케팅","고객분석·메뉴·리뷰·매출 데이터 해석","매장 개선 실행계획","가상 판매 데이터와 리뷰를 분석해 개선 가설과 검증 방법을 정한다."],
["startup","AI 창업과 서비스 기획","문제정의·고객 인터뷰·가치제안·사업모델","1페이지 사업계획","가상의 고객 인터뷰를 구분하고 실제 검증해야 할 가설을 작성한다."],
["data","AI 데이터 분석과 시각화","표 정리·요약통계·차트·해석","분석표와 요약 보고서","공개 또는 합성 데이터에서 결측치와 이상치를 확인하고 차트를 설명한다."],
["automation","노코드 업무 자동화와 에이전틱 AI","반복업무 흐름·권한·사람 승인·오류 복구","자동화 흐름도와 안전 점검표","가상 업무를 입력-판단-승인-실행-검증 단계로 나누고 실패 시나리오를 시험한다."],
["web","AI 홈페이지·웹서비스 기획","사용자 여정·정보구조·프로토타입·검증","서비스 화면 시안","개인정보 없이 목적별 페이지 구조를 만들고 모바일 접근성을 점검한다."],
["literacy","AI 윤리·보안·팩트체크","환각·저작권·개인정보·편향·출처 확인","책임 있는 AI 이용 지침","모의 답변의 주장과 원문 출처를 대조하고 위험한 입력을 제거한다."],
["career","AI 진로·취업·역량 개발","직무탐색·이력서·포트폴리오·면접","개인 역량 개발 계획","가상의 채용요건을 역량별로 분해하고 사실 기반 이력서 초안을 작성한다."],
["community","AI 지역사회 문제해결","지역 의제·이해관계자·공개자료·실행계획","지역 프로젝트 제안서","공개 자료로 지역 의제를 정의하고 주민 참여 및 성과 지표를 설계한다."],
["teaching","AI 수업설계와 교육 콘텐츠","학습목표·교안·실습·퀴즈·피드백","미니 수업안과 평가 문항","학습목표와 평가 문항을 연결하고 부정확한 AI 생성 자료를 수정한다."],
["maker","AI 디자인·메이커 콘텐츠 제작","아이디어·시안·인쇄 규격·저작권","제작용 시안 기획서","제품 또는 행사에 맞는 디자인 지시문과 인쇄 전 점검표를 작성한다."],
["mobile","스마트폰 생활 AI와 디지털 안전","음성질문·번역·생활정보·피싱 예방","생활 AI 활용 카드","가상의 문자와 생활정보를 확인하고 개인정보 없이 음성 질문을 연습한다."],
["research","AI 연구·학술자료 활용","검색·문헌정리·인용·연구윤리","문헌 검토 표와 검증 기록","공개 논문 초록에서 주장과 근거를 구별하고 실제 원문을 확인한다."]
].map(([id,title,subject,output,exercise])=>({id,title,subject,output,exercise}));
export function schedule(minutes){if(![60,120,180,360,720,1440].includes(minutes))throw new Error("invalid duration");const sessionCount=minutes<=360?1:minutes/360;const per=minutes/sessionCount;const labels=["목표·사전진단","핵심 개념·시연","안내 실습","대상별 적용 과제","결과 검토·피드백","실천·평가"];return Array.from({length:sessionCount},(_,i)=>{let weights=[.1,.2,.25,.25,.1,.1];let times=weights.map(w=>Math.floor(per*w));times[5]+=per-times.reduce((a,b)=>a+b,0);return {session:i+1,focus:sessionCount===1?"기본 과정":["기초·안전한 활용","직무 적용·협업","통합 프로젝트","성과 검증·발표"][i],items:labels.map((label,j)=>({label,minutes:times[j]}))}})}
export function lessonText(c,a,level,minutes){return ["과정명: "+c.title,"교육 대상: "+a,"수준: "+level,"교육시간: "+minutes+"분 (휴식·식사 별도)","교육내용: "+c.subject,"대상별 적용: "+audiences[a],"학습목표: 선택한 업무에서 AI를 안전하게 활용하고 산출물을 검증한다.","실습: "+c.exercise,"결과물: "+c.output,"난이도 조정: "+({입문:"강사 시연 및 단계별 따라하기, 쉬운 용어",실무:"독립 실습과 직무별 결과물, 동료 검토",심화:"복합 과제, 실패 복구·평가·개선"}[level]),"시간표:",...schedule(minutes).flatMap(s=>["회차 "+s.session+" · "+s.focus,...s.items.map(x=>x.minutes+"분 · "+x.label)]),"준비물: 인터넷 연결 기기, 기관 승인 AI 도구, 비식별 실습자료","평가: 사전/사후 자기평가, 실습 결과물 체크리스트, 만족도 및 실천계획","안전: 개인정보·기밀·미공개 자료 입력 금지, 출처와 결과 검증, 저작권 확인"].join("\n")}
export const practicePrompts={
"ai-basic":["지역 문화행사 방문을 계획하는 사람에게 확인이 필요한 정보와 질문 5개를 제안해 줘. 확인하지 못한 사실은 모른다고 표시해.","구체적 목적·조건·형식이 있는가? 확인이 필요한 정보가 명시됐는가?"],
"office":["아래 합성 회의 메모를 결정사항/담당자/기한/미확정 사항으로 표로 정리해. 메모: 홍보물 초안 월요일 검토, 예산은 미확정, 담당자는 A팀.","원문에 없는 담당자·기한·금액을 만들어내지 않았는가?"],
"prompt":["당신은 교육기획 보조자다. 초보자 20명, 2시간, 무료 도구라는 조건으로 교육안을 표로 작성하고 각 과정의 검증 기준을 붙여 줘.","역할·목표·제약·산출형식과 평가 기준이 포함됐는가?"],
"sns":["가상 지역 북마켓을 홍보하는 30자 제목, 100자 소개, 이미지 생성 지시문을 작성해. 날짜와 장소는 미정으로 표시해.","대상·행동유도·가독성·사실·이미지 권리가 확인됐는가?"],
"business":["합성 매장 데이터: 월 매출 40, 화 25, 수 50, 목 30, 금 60(만원). 요일 차이를 해석하고 검증 가능한 개선 실험 두 가지를 제안해.","단위·표본 기간·인과 추론 한계·실험 지표가 명확한가?"],
"startup":["가상 청년 창업자의 지역 배달 서비스 아이디어를 고객문제·가치제안·검증 질문·최소 실험으로 정리해.","고객에 대한 가정과 확인된 사실이 구분됐는가?"],
"data":["합성 수치 A: 12, B: 18, C: 미입력, D: 30을 표로 만들고 결측치 처리에 따른 평균 차이와 적합한 차트를 설명해.","결측값을 0으로 임의 치환하지 않았는가? 계산을 재검증했는가?"],
"automation":["가상 수강문의 업무를 접수→분류→초안→사람 승인→전송→기록으로 설계해. 실패·중복·개인정보 위험과 복구를 표시해.","자동 발송 전 승인, 중복 방지, 실패 시 복구가 있는가?"],
"web":["가상의 주민교육 웹사이트를 모바일 우선으로 설계해. 홈·교육목록·상세·문의 화면과 접근성 체크리스트를 작성해.","목적별 동선, 실제 접수 여부, 개인정보 최소화가 명시됐는가?"],
"literacy":["가상 AI 답변: 모든 생성형 AI 결과는 정확하며 자유롭게 재사용 가능하다. 주장을 분리하고 검증할 공식 출처 유형과 위험을 정리해.","주장별 근거와 불확실성, 개인정보·저작권 위험이 구분됐는가?"],
"career":["가상 채용공고: 문서 작성, 협업, 데이터 정리. 필요한 역량과 실제 경험을 연결할 질문을 작성해. 없는 이력은 추가하지 마.","허위 경력 없이 경험·역량·근거가 연결됐는가?"],
"community":["가상 마을의 고령 주민 디지털 소외 문제를 이해관계자·가설·소규모 참여 프로그램·성과지표로 정리해.","주민 의견 수렴과 실행 가능성, 개인정보 보호를 고려했는가?"],
"teaching":["초보자 60분 AI 입문 수업을 학습목표 3개·실습·형성평가·오답 피드백으로 설계해.","목표와 평가 문항이 연결되고 초보자에게 적절한가?"],
"maker":["가상 지역축제 A4 홍보물 디자인 브리프를 작성해. 여백·해상도·가독성·저작권 체크를 포함하고 실제 인쇄 규격은 업체에 확인하도록 해.","시안 규격과 인쇄업체 확인 사항, 이미지 권리를 분리했는가?"],
"mobile":["가상 문자: 당첨금을 받으려면 링크에 개인정보를 입력하세요. 안전한 확인 절차를 쉬운 한국어 5단계로 설명해.","링크 클릭·개인정보 입력 대신 공식 채널 확인을 안내했는가?"],
"research":["합성 연구초록의 주장: 소규모 설문에서 AI 활용과 업무 만족도의 상관이 관찰됐다. 주장·근거·한계·추가 검증을 표로 정리해.","상관관계를 인과로 단정하지 않고 실제 논문 출처를 확인하도록 했는가?"]};
export function workbookText(c,a,level,minutes){const [prompt,check]=practicePrompts[c.id];return ["실습 워크북 · "+c.title,"대상: "+a+" / 수준: "+level+" / "+minutes+"분","1. 학습 목표: "+c.subject,"2. 실습 상황: "+audiences[a],"3. 예제 프롬프트 (합성 자료): "+prompt,"4. 직접 수행: "+c.exercise,"5. 산출물: "+c.output,"6. 결과 검토: "+check,"7. 재실습: 요구 조건을 한 가지 바꿔 답변을 비교하고 원본·출처를 확인한다.","8. 기록: 사용한 질문 / AI 결과 / 수정 사항 / 최종 산출물 / 추가 검증 사항","9. 강사 평가: 목표 적합성·사실성·실무 적용성·안전성 각 0~2점 (0 미충족, 1 일부, 2 충족), 개선점 한 가지 작성.","10. 실천 과제: 기관이 허용한 환경에서 개인정보 없는 새 예제로 적용한다."].join("\n")}


/* The existing instructor cookie is the only source of this UI mode.
   It does not identify an individual, grant roles, or authorize the desk API. */
export function sessionMode(value){return value?.instructor===true?"instructor":value?.instructor===false?"public":"unknown"}
function initTabs(){
  const $=id=>document.getElementById(id);
  const tabs=Array.from($("pro-tabs").querySelectorAll('[role="tab"]'));
  const panels=tabs.map(t=>$(t.getAttribute("aria-controls")));
  const output=$("document");
  let active=null,studioTab=null,verified=false,mode="unknown",sequence=0;
  const allowed=id=>tabs.some(t=>t.getAttribute("aria-controls")===id&&!t.hidden);
  function select(id,{focus=false,scroll=false}={}){
    active=allowed(id)?id:null;
    const first=tabs.find(t=>!t.hidden);
    for(const t of tabs){const chosen=t.getAttribute("aria-controls")===active;
      t.setAttribute("aria-selected",String(chosen));t.tabIndex=chosen||(!active&&t===first)?0:-1;}
    for(const panel of panels)panel.hidden=panel.id!==active;
    output.hidden=!(active&&active===studioTab&&$("output").value.trim());
    if(focus&&active)$(`tab-${active}`).focus();
    if(scroll&&active)$(active).scrollIntoView({block:"start"});
  }
  function applyMode(next){
    mode=next;
    for(const element of document.querySelectorAll("[data-role-view]"))element.hidden=element.dataset.roleView!==mode;
    $("return-instructor").hidden=!(verified&&mode==="public");
    $("session-note").textContent=mode==="instructor"?"강사 인증 확인 · 운영 화면":mode==="public"?"공개 교육 안내":"강사 세션 확인 중…";
    $("session-recovery").hidden=true;
    if(active&&!allowed(active))select(null);else select(active);
  }
  function open(id,opts){if(allowed(id))select(id,opts);}
  for(const t of tabs){
    t.addEventListener("click",()=>open(t.getAttribute("aria-controls"),{scroll:true}));
    t.addEventListener("keydown",event=>{
      const visible=tabs.filter(x=>!x.hidden);let i=visible.indexOf(t);
      if(event.key==="ArrowRight")i=(i+1)%visible.length;
      else if(event.key==="ArrowLeft")i=(i+visible.length-1)%visible.length;
      else if(event.key==="Home")i=0;
      else if(event.key==="End")i=visible.length-1;
      else return;
      event.preventDefault();open(visible[i].getAttribute("aria-controls"),{focus:true});
    });
  }
  for(const button of document.querySelectorAll("[data-open-tab]"))button.addEventListener("click",()=>open(button.dataset.openTab,{focus:true,scroll:true}));
  $("switch-public").addEventListener("click",()=>applyMode("public"));
  $("switch-instructor").addEventListener("click",()=>{if(verified)check();});
  $("public-fallback").addEventListener("click",()=>applyMode("public"));
  async function check(){
    const current=++sequence;verified=false;applyMode("unknown");
    try{
      const r=await fetch(new URL("../study/live/unlock/session",location.href),{credentials:"same-origin",cache:"no-store",signal:AbortSignal.timeout(8000)});
      if(!r.ok)throw Error("session status");
      const next=sessionMode(await r.json());if(next==="unknown")throw Error("session format");
      if(current!==sequence)return;
      verified=next==="instructor";applyMode(next);
      const target=location.hash.slice(1);
      if(target&&allowed(target))open(target);
    }catch{
      if(current!==sequence)return;
      $("session-note").textContent="강사 인증 상태를 확인하지 못했습니다.";
      $("session-recovery").hidden=false;
    }
  }
  $("session-retry").addEventListener("click",check);
  select(null);void check();
  return {revealDocument(origin){studioTab=origin==="resume"?"instructor":origin==="request"?"inquiry":"designer";open(studioTab);}};
}

function init(){const tabs=initTabs();const $=id=>document.getElementById(id),val=id=>$(id).value.trim();const a=$("audience"),t=$("topic");Object.keys(audiences).forEach(x=>a.add(new Option(x,x)));courses.forEach(x=>t.add(new Option(x.title,x.id)));const selected=()=>courses.find(x=>x.id===t.value)||courses[0],detail=()=>lessonText(selected(),a.value,$("level").value,Number($("duration").value));const draw=()=>{$("course").textContent=detail()};["audience","topic","level","duration"].forEach(id=>$(id).addEventListener("change",draw));draw();const out=$("output"),status=$("status");let filename="ekodi-education-draft";function sync(){const has=!!out.value.trim();if(!has)$("document").hidden=true;["download","copy","print"].forEach(id=>$(id).disabled=!has);$("printContent").textContent=out.value}function show(s,name){out.value=s;filename=name;sync();status.textContent="초안 생성 완료 · 제출 전 내용을 검토하세요.";tabs.revealDocument(name==="ekodi-instructor-cv"?"resume":name==="ekodi-education-request"?"request":"designer");out.scrollIntoView({block:"center"});out.focus()}out.addEventListener("input",sync);function institution(){return "제안 기관: "+(val("organization")||"미정")+"\n예상 인원: "+(val("headcount")||"협의")+"명"}$("proposal").addEventListener("click",()=>show("에코디교육 맞춤형 교육 제안서 (초안)\n\n"+institution()+"\n\n1. 교육 목적\n기관별 직무에 필요한 AI 활용 역량과 책임 있는 활용 능력을 높인다.\n\n2. 교육과정\n"+detail()+"\n\n3. 운영 방식\n사전 수요 조사 → 실습 중심 교육 → 산출물 검토 → 만족도 및 후속 개선\n\n4. 강사 및 교육비\n강사 경력 증빙·교육일정·장소·강사수당·계약 조건은 기관과 협의 후 확정.\n\n5. 유의사항\n본 문서는 제안 초안이며 계약, 자격 인증 또는 교육 확정을 뜻하지 않습니다.","ekodi-proposal"));$("lesson").addEventListener("click",()=>show("강의계획서 (초안)\n\n"+institution()+"\n\n"+detail(),"ekodi-lesson"));$("workbook").addEventListener("click",()=>show(workbookText(selected(),a.value,$("level").value,Number($("duration").value)),"ekodi-workbook"));$("resume").addEventListener("click",()=>show("전문강사 이력서 (초안 · 증빙 확인 후 제출)\n\n성명: "+val("name")+"\n전문 분야: "+val("specialty")+"\n\n학력·자격\n"+(val("credentials")||"증빙 확인 후 입력")+"\n\n출강·교육 실적\n"+(val("experience")||"증빙 확인 후 입력")+"\n\n프로젝트·성과\n"+(val("projects")||"증빙 확인 후 입력")+"\n\n연락처: "+(val("contact")||"제출 시 입력"),"ekodi-instructor-cv"));$("request").addEventListener("click",()=>show("교육·출강 문의 (초안)\n\n"+institution()+"\n교육 희망 주제: "+selected().title+"\n교육 대상: "+a.value+"\n교육 시간: "+$("duration").value+"분\n희망 일시·장소: 협의\n담당자 연락처: 제출 시 입력\n요청 사항: 교육과정 구성 및 비용, 일정 협의\n\n본 문의는 아직 접수·발송되지 않았습니다.","ekodi-education-request"));$("download").addEventListener("click",()=>{const u=URL.createObjectURL(new Blob(["\ufeff"+out.value],{type:"text/plain;charset=utf-8"}));const link=document.createElement("a");link.href=u;link.download=filename+".txt";link.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(out.value);status.textContent="복사했습니다."}catch{out.focus();out.select();status.textContent="자동 복사 불가 · 선택된 문서를 직접 복사하세요."}});$("print").addEventListener("click",()=>{sync();window.print()})}
if(typeof document!=="undefined")init();