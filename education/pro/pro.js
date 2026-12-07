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
function init(){const $=id=>document.getElementById(id),val=id=>$(id).value.trim();const a=$("audience"),t=$("topic");Object.keys(audiences).forEach(x=>a.add(new Option(x,x)));courses.forEach(x=>t.add(new Option(x.title,x.id)));const selected=()=>courses.find(x=>x.id===t.value)||courses[0],detail=()=>lessonText(selected(),a.value,$("level").value,Number($("duration").value));const draw=()=>{$("course").textContent=detail();$("course").style.whiteSpace="pre-line"};["audience","topic","level","duration"].forEach(id=>$(id).addEventListener("change",draw));draw();const out=$("output"),status=$("status");let filename="ekodi-education-draft";function sync(){const has=!!out.value.trim();["download","copy","print"].forEach(id=>$(id).disabled=!has);$("printContent").textContent=out.value}function show(s,name){out.value=s;filename=name;sync();status.textContent="초안 생성 완료 · 제출 전 내용을 검토하세요.";out.scrollIntoView({block:"center"});out.focus()}out.addEventListener("input",sync);function institution(){return "제안 기관: "+(val("organization")||"미정")+"\n예상 인원: "+(val("headcount")||"협의")+"명"}$("proposal").addEventListener("click",()=>show("에코디교육 맞춤형 교육 제안서 (초안)\n\n"+institution()+"\n\n1. 교육 목적\n기관별 직무에 필요한 AI 활용 역량과 책임 있는 활용 능력을 높인다.\n\n2. 교육과정\n"+detail()+"\n\n3. 운영 방식\n사전 수요 조사 → 실습 중심 교육 → 산출물 검토 → 만족도 및 후속 개선\n\n4. 강사 및 교육비\n강사 경력 증빙·교육일정·장소·강사수당·계약 조건은 기관과 협의 후 확정.\n\n5. 유의사항\n본 문서는 제안 초안이며 계약, 자격 인증 또는 교육 확정을 뜻하지 않습니다.","ekodi-proposal"));$("lesson").addEventListener("click",()=>show("강의계획서 (초안)\n\n"+institution()+"\n\n"+detail(),"ekodi-lesson"));$("resume").addEventListener("click",()=>show("전문강사 이력서 (초안 · 증빙 확인 후 제출)\n\n성명: "+val("name")+"\n전문 분야: "+val("specialty")+"\n\n학력·자격\n"+(val("credentials")||"증빙 확인 후 입력")+"\n\n출강·교육 실적\n"+(val("experience")||"증빙 확인 후 입력")+"\n\n프로젝트·성과\n"+(val("projects")||"증빙 확인 후 입력")+"\n\n연락처: "+(val("contact")||"제출 시 입력"),"ekodi-instructor-cv"));$("request").addEventListener("click",()=>show("교육·출강 문의 (초안)\n\n"+institution()+"\n교육 희망 주제: "+selected().title+"\n교육 대상: "+a.value+"\n교육 시간: "+$("duration").value+"분\n희망 일시·장소: 협의\n담당자 연락처: 제출 시 입력\n요청 사항: 교육과정 구성 및 비용, 일정 협의\n\n본 문의는 아직 접수·발송되지 않았습니다.","ekodi-education-request"));$("download").addEventListener("click",()=>{const u=URL.createObjectURL(new Blob(["\ufeff"+out.value],{type:"text/plain;charset=utf-8"}));const link=document.createElement("a");link.href=u;link.download=filename+".txt";link.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(out.value);status.textContent="복사했습니다."}catch{out.focus();out.select();status.textContent="자동 복사 불가 · 선택된 문서를 직접 복사하세요."}});$("print").addEventListener("click",()=>{sync();window.print()})}
if(typeof document!=="undefined")init();