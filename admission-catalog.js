// 에코디입시(EKODI ADMISSION) 자료. 화면(admission-route.js)과 나눠 두어 대학을 더할 때 이 파일만 늘린다.
// 원칙: 대학 공식 요강에서 사람이 대조한 사실만 적는다. 확정되지 않은 값은 '확인필요'로 두고 추정하지 않는다.
// 합격 예측·유료 상담·개인정보 수집은 하지 않는다. 모든 문구는 [한국어, English].
export const ADMISSION_CHECKED='2026-12-28';
const t=(ko,en)=>Object.freeze([ko,en]);

export const MOKPO_2027=Object.freeze({
  id:'mokpo',name:t('국립목포대학교','Mokpo National University'),term:t('2027학년도 정시모집','2027 regular admission (정시)'),
  sources:Object.freeze({
    guide:'https://ipsi.mokpo.ac.kr/ipsi/798/subview.do',notices:'https://ipsi.mokpo.ac.kr/ipsi/796/subview.do',
    overseas:'https://ipsi.mokpo.ac.kr/ipsi/825/subview.do',results:'https://ipsi.mokpo.ac.kr/ipsi/900/subview.do',
    home:'https://ipsi.mokpo.ac.kr/',kosaf:'https://www.kosaf.go.kr/',neis:'https://apply.neis.go.kr/',scholarship:'https://scholarship.mokpo.ac.kr/',
    intl:'https://iiee.mokpo.ac.kr/iiee/index.do',intlNews:'http://www.enewstoday.co.kr/news/articleView.html?idxno=2474049'
  }),
  // start/end 는 한국시간. end 가 없으면 하루 일정. dateOnly 는 시각이 요강에 없는 일정.
  schedule:Object.freeze([
    {id:'kosaf1',start:'2026-11-24T00:00:00+09:00',end:'2027-01-07T23:59:59+09:00',when:t('2026.11.24(화) ~ 2027.1.7(목)','Nov 24, 2026 – Jan 7, 2027'),title:t('국가장학금 1차 신청','National scholarship, round 1'),note:t('신입생도 신청할 수 있습니다. 마감 시각은 한국장학재단에서 확인하세요.','New students may apply too. Check the closing hour with KOSAF.')},
    {id:'apply',start:'2027-01-04T09:00:00+09:00',end:'2027-01-07T18:00:00+09:00',when:t('2027.1.4(월) 09:00 ~ 1.7(목) 18:00','Jan 4 09:00 – Jan 7 18:00, 2027'),title:t('원서접수(인터넷)','Online application'),note:t('결제한 뒤에는 고칠 수 없고, 수험번호가 나와야 접수가 끝난 것입니다.','No edits after payment. You are done only when an exam number is issued.')},
    {id:'docs',start:'2027-01-04T09:00:00+09:00',end:'2027-01-13T18:00:00+09:00',when:t('2027.1.4(월) ~ 1.13(수) 18:00','Jan 4 – Jan 13 18:00, 2027'),title:t('증빙서류 제출','Supporting documents'),note:t('등기우편 또는 방문. 우편은 기한 안의 소인까지 인정합니다.','Registered mail or in person. Postmark within the deadline is accepted.')},
    {id:'interview',start:'2027-01-30T00:00:00+09:00',end:'2027-01-30T23:59:59+09:00',when:t('2027.1.30(토) 예정','Jan 30, 2027 (planned)'),title:t('면접(성인학습자전형만)','Interview (adult learner track only)'),note:t('장소와 시간은 대학 홈페이지에만 공지합니다. 결시하면 불합격입니다.','Place and time are posted only on the university site. Absence means rejection.')},
    {id:'result',start:'2027-02-05T18:00:00+09:00',end:'2027-02-05T23:59:59+09:00',when:t('2027.2.5(금) 18:00 예정','Feb 5 18:00, 2027 (planned)'),title:t('합격자 발표','Results'),note:t('개별 통보가 없으니 홈페이지에서 직접 확인하세요.','No individual notice. Check the site yourself.')},
    {id:'kosaf2',start:'2027-02-02T00:00:00+09:00',end:'2027-03-16T23:59:59+09:00',when:t('2027.2.2(화) ~ 3.16(화)','Feb 2 – Mar 16, 2027'),title:t('국가장학금 2차 신청(신입생)','National scholarship, round 2 (new students)'),note:t('가구원 동의와 서류는 3.23(화)까지입니다.','Household consent and documents by Mar 23.')},
    {id:'enroll',start:'2027-02-10T00:00:00+09:00',end:'2027-02-12T16:00:00+09:00',when:t('2027.2.10(수) ~ 2.12(금) 16:00','Feb 10 – Feb 12 16:00, 2027'),title:t('합격자 등록','Enrollment'),note:t('기간을 넘기면 합격이 취소됩니다. 등록금이 0원이어도 「등록하기」를 눌러야 합니다.','Missing it cancels admission. Press “등록하기” even if tuition is 0 won.')},
    {id:'extra',start:'2027-02-13T00:00:00+09:00',end:'2027-02-17T18:00:00+09:00',when:t('2027.2.13(토) ~ 2.17(수) 18:00','Feb 13 – Feb 17 18:00, 2027'),title:t('충원 합격자 발표','Waitlist results'),note:t('전화를 3회까지 받지 않으면 등록 의사가 없는 것으로 봅니다.','Missing up to 3 calls counts as declining.')},
    {id:'extraEnroll',start:'2027-02-18T00:00:00+09:00',end:'2027-02-18T20:00:00+09:00',when:t('2027.2.18(목) 20:00까지','Until Feb 18 20:00, 2027'),title:t('충원 합격자 등록','Waitlist enrollment'),note:t('자세한 일정은 합격자 발표 때 공지합니다.','Details are announced with the results.')}
  ].map(Object.freeze)),
  // seats: 숫자는 요강의 확정 표기, 'carry' 는 수시 미충원 이월인원이 있을 때만 모집.
  tracks:Object.freeze([
    {id:'csat',group:'가·다',seats:63,fee:20000,name:t('수능일반','CSAT general'),how:t('수능 100%','CSAT 100%'),who:t('고등학교 졸업(예정)자 또는 동등 학력. 한국사 응시 필수','High-school graduates or equivalent. Korean History section required'),tip:t('가군 34명, 다군 29명. 수능 성적이 없으면 학생부 환산점수만 반영되어 1,000점 중 최대 200점입니다.','34 seats in group 가, 29 in 다. Without a CSAT score only school records count, up to 200 of 1,000 points.')},
    {id:'local',group:'가',seats:3,fee:20000,name:t('지역인재(수능) · 약학과','Regional talent (CSAT) · Pharmacy'),how:t('수능 100%','CSAT 100%'),who:t('호남권 고등학교에서 입학부터 졸업까지 전 과정을 이수한 사람','Completed all of high school in the Honam region'),tip:t('2022학년도 이후 중학교 입학자는 비수도권 중학교 이수와 거주 요건이 더 있습니다. 수학은 미적분 또는 기하, 과학탐구는 화학 또는 생명과학을 포함한 2과목이 필요합니다.','Extra middle-school and residence rules apply if you entered middle school in 2022 or later. Calculus or geometry, plus two sciences including chemistry or biology, are required.')},
    {id:'localNeed',group:'가',seats:1,fee:0,name:t('지역인재(기초-수능) · 약학과','Regional talent (low income) · Pharmacy'),how:t('수능 100%','CSAT 100%'),who:t('지역인재 자격 + 기초생활수급·차상위·한부모가족 지원대상','Regional talent criteria plus basic-livelihood, near-poverty or single-parent support status'),tip:t('전형료가 면제됩니다. 증명서는 지원자 본인 기준으로 발급받으세요.','No application fee. Certificates must be issued for the applicant.')},
    {id:'need',group:'가',seats:'carry',fee:0,name:t('기초 및 차상위','Low-income support'),how:t('수능 100%','CSAT 100%'),who:t('기초생활수급·차상위·한부모가족 지원대상','Basic-livelihood, near-poverty or single-parent support status'),tip:t('전형료가 면제됩니다. 요강에는 간호학과·약학과에 표시되어 있습니다.','No application fee. The guide marks Nursing and Pharmacy.')},
    {id:'rural',group:'가',seats:'carry',fee:20000,name:t('농어촌학생','Rural student'),how:t('수능 100%','CSAT 100%'),who:t('농어촌·도서벽지 학교 6년(본인·부모 거주) 또는 12년(본인 거주) 이수자','6 years (with parents) or 12 years of schooling and residence in rural areas'),tip:t('검정고시와 특수목적고 출신은 제외됩니다. 요강에는 윤리교육과·약학과에 표시되어 있습니다.','GED and special-purpose high schools are excluded. The guide marks Ethics Education and Pharmacy.')},
    {id:'college',group:'나',seats:4,fee:24500,name:t('교과일반(2년제 전문학사 · 담양)','School record (2-year associate degree · Damyang)'),how:t('학생부 100%(교과 90 + 출석 10)','School record 100% (grades 90 + attendance 10)'),who:t('고등학교 졸업(예정)자 또는 동등 학력','High-school graduates or equivalent'),tip:t('스마트조선해양·에너지학부, 토목환경과(야간), 농수산식품학부, 외식조리제빵과 각 1명. 정시 군별 지원 횟수에 포함됩니다.','One seat each in four departments. It counts toward the one-per-group limit.')},
    {id:'adult',group:'다',seats:'carry',fee:45000,name:t('성인학습자','Adult learner'),how:t('면접 100%','Interview 100%'),who:t('재직자(자영업 포함)·취업예정자 또는 2027.3.1 기준 만 25세 이상','Employed (incl. self-employed), about to be employed, or 25+ as of Mar 1, 2027'),tip:t('면접은 10분 이내의 개별면접입니다. 최근 6개월 안에 찍은 증명사진을 원서에 넣으세요.','Individual interview within 10 minutes. Attach an ID photo taken in the last 6 months.')},
    {id:'worker',group:'다',seats:'carry',fee:28000,name:t('특성화고졸재직자','Vocational high school graduate, employed'),how:t('서류 100%','Documents 100%'),who:t('특성화고 등을 졸업하고 2027.3.1 기준 산업체 근무경력 3년 이상인 재직자','Vocational high-school graduates with 3+ years of work as of Mar 1, 2027'),tip:t('군 의무복무 기간도 재직기간에 들어갑니다. 자기소개서가 필요합니다.','Mandatory military service counts. A personal statement is required.')},
    {id:'mature',group:'다',seats:'carry',fee:28000,name:t('만학도','Mature student (30+)'),how:t('서류 100%','Documents 100%'),who:t('2027.3.1 기준 만 30세 이상','Aged 30 or over as of Mar 1, 2027'),tip:t('주민등록초본과 자기소개서가 필요합니다. 서식은 대학 홈페이지에 따로 공지합니다.','Resident abstract and personal statement required. The form is posted on the university site.')},
    {id:'overseas',group:'-',seats:'some',fee:40000,name:t('재외국민 및 외국인(전기)','Overseas Koreans and foreigners (spring)'),how:t('면접 100%','Interview 100%'),who:t('부모의 국외 근무 등으로 외국에서 중·고교 과정을 이수한 사람, 초·중·고 전 과정을 외국에서 이수한 사람 등','Studied middle/high school abroad because of a parent’s overseas work, or completed all 12 years abroad, etc.'),tip:t('1.4(월)~1.7(목) 18:00까지 창구에서 접수합니다. 서류를 우편으로 보내면 1.7 18:00까지 도착해야 합니다. 면접은 1.23(토) 예정입니다.','Apply at the counter Jan 4 – Jan 7 18:00. Mailed documents must ARRIVE by then. Interview planned Jan 23.')},
    {id:'intl',group:'-',seats:'check',fee:null,name:t('외국인 유학생(부모 모두 외국인)','International student (both parents foreign)'),how:t('별도 요강','Separate guide'),who:t('본인과 부모가 모두 외국인','Applicant and both parents are foreign nationals'),tip:t('국제교류교육원의 별도 요강으로 뽑습니다. 3월 입학 모집은 2026.10.1~10.15로 예고되었으므로 지금 받는지, 다음 모집이 언제인지 061-450-6193에 먼저 확인하세요.','Selected under a separate guide by the International Exchange Center. March intake was announced for Oct 1–15, 2026, so call +82-61-450-6193 first to ask about the next intake.')}
  ].map(Object.freeze)),
  lifeMajors:Object.freeze(['레저스포츠지도','상담심리치료','국제차문화','금융세무부동산','스마트에너지','스마트조선시스템','다문화융합','도자공예(담양·주간)']),
  // 수능일반 모집단위(정시 수능일반 인원). 합계는 테스트가 34·29와 맞는지 확인한다.
  units:Object.freeze([
    ['가','국어국문·문예창작학부',1],['가','글로벌커뮤니케이션학부',1],['가','인문콘텐츠학부',1],['가','간호학과',10],['가','반도체공학과',1],['가','기계조선해양공학부',1],['가','전기공학과',1],['가','건축·토목·환경공학부',1],['가','도시계획 및 조경학부',1],['가','건축학과',1],['가','에너지화학공학과',1],['가','스마트모빌리티학부(담양)',1],['가','경영학부',1],['가','경제무역학부',1],['가','영어교육과',1],['가','수학교육과',1],['가','약학과',8],['가','AI컴퓨터·보안학과',1],
    ['다','법·경찰학부',1],['다','행정·언론미디어학부',1],['다','지적학과',1],['다','사회복지학과',1],['다','관광학과',1],['다','식품·제약공학부',1],['다','원예산림학부',1],['다','수산생명의학과',1],['다','아동학과',1],['다','식품영양학과',1],['다','패션의류학과',1],['다','예술크리에이티브학부(담양)',1],['다','음악공연기획과',1],['다','아트앤디자인학부',1],['다','체육학과',3],['다','교육학과',1],['다','윤리교육과',1],['다','환경교육과',1],['다','글로벌자율전공학부',9]
  ].map(Object.freeze)),
  docs:Object.freeze([
    [t('2023~2026학년도 졸업(예정)','Graduated 2023–2026 school years'),t('온라인 제공에 동의하면 공통서류가 없습니다.','Agree to online provision: no common documents.')],
    [t('2004~2022학년도 졸업','Graduated 2004–2022 school years'),t('1.7(목) 18:00까지 온라인 생성신청 시스템에서 먼저 신청하고, 받은 인증번호를 원서에 입력합니다.','Request online records by Jan 7 18:00, then enter the code in the application.')],
    [t('그 이전 졸업 · 온라인 미동의','Earlier graduates or no consent'),t('입학원서 출력본, 학교장 직인이 있는 학교생활기록부','Printed application and school record with the principal’s seal')],
    [t('검정고시(온라인 제출 불가)','GED (not available online)'),t('입학원서, 합격증명서, 성적증명서. 고교 재학 이력이 있으면 학교생활기록부도 냅니다.','Application, pass certificate, score report; school record if you attended high school.')],
    [t('외국 고등학교 졸업','Foreign high school'),t('입학원서, 졸업(예정)·성적증명서 원본, 아포스티유 또는 영사확인, 공증 한글 번역(영어 제외)','Application, original graduation and transcript, apostille or consular confirmation, notarized Korean translation (except English)')],
    [t('성인학습자 추가','Adult learner, extra'),t('재직자는 재직증명서(자영업은 사업자등록증)와 4대보험 가입확인서, 취업예정자는 채용확약서, 만 25세 이상은 주민등록초본','Employment proof (or business registration) and social-insurance proof; hiring letter; or resident abstract if 25+')],
    [t('만학도 추가','Mature student, extra'),t('주민등록초본, 자기소개서','Resident abstract, personal statement')],
    [t('특성화고졸재직자 추가','Vocational graduate, extra'),t('재직기간이 적힌 재직증명서, 4대보험 가입확인서, 자기소개서. 경력을 합치면 건강보험 자격득실확인서도 냅니다.','Employment certificate with dates, social-insurance proof, personal statement; health-insurance history to combine jobs.')]
  ].map(Object.freeze)),
  money:Object.freeze([
    [t('등록금 전액 지원','Full tuition support'),t('2027년 이후 지방 국립대 신입생이 대상입니다. 의대·치대·한의대·약대·수의대는 제외됩니다.','For new students of regional national universities from 2027. Medicine, dentistry, Korean medicine, pharmacy and veterinary medicine are excluded.')],
    [t('꼭 할 일 두 가지','Two things you must do'),t('① 기간 안에 국가장학금을 본인이 신청하고 ② 「추가 지원 약정」까지 해야 전액이 채워집니다.','① Apply for the national scholarship yourself, on time. ② Sign the “additional support agreement” to be covered in full.')],
    [t('돌려줘야 하는 경우','When you must pay back'),t('자퇴·제적 등으로 다른 학교로 옮기면 받은 추가 지원금을 전액 돌려줘야 합니다.','If you withdraw or are expelled and move elsewhere, the additional support is reclaimed in full.')],
    [t('둘째 학기부터','From the second semester'),t('직전 학기 12학점 이상, 80점 이상이어야 합니다. 기초·차상위는 70점입니다.','12+ credits and a score of 80+ in the previous semester (70+ for low-income students).')],
    [t('외국인 유학생 장학금(입학 학기)','International students (first semester)'),t('TOPIK 4급 이상 등록금 전액, 3급 수업료Ⅱ 전액. 한국 국적 취득자는 제외됩니다. 국가장학금 대상 여부는 확인필요입니다.','TOPIK 4+: full tuition. TOPIK 3: full “tuition II”. Naturalized Koreans excluded. Eligibility for the national scholarship needs checking.')],
    [t('문의','Contact'),t('한국장학재단 1599-2000, 국립목포대 국가장학금 061-450-2045, 교내장학금 061-450-2047','KOSAF 1599-2000; Mokpo +82-61-450-2045 (national), -2047 (campus)')]
  ].map(Object.freeze)),
  contacts:Object.freeze([[t('입학관리과','Admissions'),'061-450-6000'],[t('재외국민·외국인 접수','Overseas applicants'),'061-450-6003'],[t('국제교류교육원','International Exchange Center'),'061-450-6193'],[t('담양캠퍼스','Damyang campus'),'061-380-8461']].map(Object.freeze))
});
export const ADMISSION_UNIVERSITIES=Object.freeze([MOKPO_2027]);

// 화면과 테스트가 같은 함수를 쓴다(브라우저에는 toString 으로 실린다 — 바깥 변수를 참조하거나 안에 함수를 만들지 말 것: 배포 묶음 도구가 __name 호출을 끼워 넣는다).
// 결과는 '지원자격이 맞을 수 있는 전형'이며 합격 가능성이 아니다.
export function matchTracks(a){
  if(a.susi==='yes')return {blocked:true,ids:[]};
  if(a.person==='foreign')return {blocked:false,ids:['intl','overseas']};
  if(a.person==='overseas')return {blocked:false,ids:['overseas']};
  var ids=[],adult=a.age==='25'||a.age==='30'||a.work!=='none';
  if(a.csat==='yes'){ids.push('csat');if(a.local==='yes')ids.push('local');if(a.need==='yes'){if(a.local==='yes')ids.push('localNeed');ids.push('need')}}
  if(a.age==='30')ids.push('mature');
  if(adult)ids.push('adult');
  if(a.voc==='yes'&&a.work==='job3')ids.push('worker');
  ids.push('college');
  if(a.csat!=='yes')ids.push('csat');
  return {blocked:false,ids:ids};
}
export function scheduleState(item,now){
  var s=Date.parse(item.start),e=Date.parse(item.end),day=86400000,kst=32400000,today=Math.floor((now+kst)/day);
  if(now>e)return {state:'done',days:0};
  if(now>=s)return {state:'open',days:Math.floor((e+kst)/day)-today};
  return {state:'soon',days:Math.floor((s+kst)/day)-today};
}

// 지방 국립대 30개교(한국장학재단 「지방 국립대학 전액장학금」 지원 대학). 2026-12-28 확인.
// level: official = 대학 공식 화면·요강, report = 언론 보도·입시자료(대학 원문은 미대조), check = 마감 시각 미확인.
// close 는 원서접수 마감(한국시간). 모르면 null 로 두고 추정하지 않는다. url 은 확인한 대학 주소만 쓰고, 없으면 대입정보포털로 보낸다.
export const ADIGA_URL='https://www.adiga.kr/';
export const REGIONAL_SOURCE='https://www.kosaf.go.kr/ko/scholar.do?pg=scholarship05_12_19&naviParam=JH%2C02%2C07%2C01';
const R=(region,name,level,open,close,url,more={})=>Object.freeze({region,name,level,open,close,url,...more});
const O='2027-01-04T09:00:00+09:00',O10='2027-01-04T10:00:00+09:00',D=(d,h)=>`2027-01-0${d}T${h}:00:00+09:00`;
export const REGIONAL_REGIONS=Object.freeze([['gangwon',t('강원','Gangwon')],['chungcheong',t('대전·충청','Daejeon·Chungcheong')],['honam',t('광주·전라','Gwangju·Jeolla')],['daegu',t('대구·경북','Daegu·Gyeongbuk')],['busan',t('부산·경남','Busan·Gyeongnam')],['jeju',t('제주','Jeju')]].map(Object.freeze));
export const REGIONAL_NATIONALS=Object.freeze([
  R('gangwon','강원대학교','check',null,null,'https://admission.kangwon.ac.kr/',{note:t('춘천·삼척과 강릉·원주 캠퍼스의 요강이 따로 있습니다.','Separate guides for Chuncheon/Samcheok and Gangneung/Wonju.')}),
  R('gangwon','춘천교육대학교','check',null,null,null),
  R('chungcheong','충남대학교','report',O,D(7,18),'http://ipsi.cnu.ac.kr/',{result:t('2.4(목)','Feb 4')}),
  R('chungcheong','국립한밭대학교','report',O10,D(7,18),null,{result:t('2.5(금) 15:00 이후','Feb 5 after 15:00'),adult:t('만학도·특성화고졸 재직자(야간). 수시 결원이 있을 때만 다군에서 모집','Mature and employed tracks (evening), group 다, only if seats remain')}),
  R('chungcheong','국립공주대학교','official',O,D(7,18),'https://ipsi.kongju.ac.kr/kor/article/ATCL23610cb7d/16477',{adult:t('요강에 성인학습자·특성화고졸재직자 전형이 있음. 모집인원은 확인필요','Guide lists adult and employed tracks; check seats')}),
  R('chungcheong','공주교육대학교','check',null,null,null),
  R('chungcheong','충북대학교','report',O,D(7,19),'https://www.chungbuk.ac.kr/',{result:t('2.5(금) 17:00','Feb 5 17:00')}),
  R('chungcheong','한국교원대학교','official','2027-01-05T10:00:00+09:00',D(7,18),'https://www.knue.ac.kr/ipsi/index.do',{note:t('다른 대학보다 하루 늦은 1.5(화) 10:00에 시작합니다.','Opens a day later, Jan 5 10:00.')}),
  R('chungcheong','국립한국교통대학교','report',O,D(7,18),null),
  R('chungcheong','청주교육대학교','check',null,null,null),
  R('honam','국립목포대학교','official',O,D(7,18),MOKPO_2027.sources.guide,{result:t('2.5(금) 18:00','Feb 5 18:00'),adult:t('성인학습자·만학도·특성화고졸재직자. 이월인원이 있을 때만 모집','Adult, mature and employed tracks, only if seats remain'),note:t('자세한 내용은 이 사이트의 다른 탭에 있습니다.','See the other tabs on this site.')}),
  R('honam','전남대학교','check',null,null,'https://admission.jnu.ac.kr/',{note:t('접수 기간은 1.4~1.7로 확인했고, 마감 시각은 확인필요입니다.','Dates Jan 4–7 confirmed; closing hour needs checking.'),result:t('1.28(목)','Jan 28')}),
  R('honam','국립순천대학교','check',null,null,'https://www.scnu.ac.kr/iphak/',{adult:t('수시에 성인학습자·만학도 전형이 있었음. 정시 모집 여부는 확인필요','Adult and mature tracks existed in the early round; check for this round')}),
  R('honam','국립목포해양대학교','check',null,null,'https://www.mmu.ac.kr/main'),
  R('honam','광주교육대학교','check',null,null,null),
  R('honam','전북대학교','report',O,D(7,19),'https://enter.jbnu.ac.kr/',{result:t('2.5(금) 14:00','Feb 5 14:00')}),
  R('honam','국립군산대학교','check',null,null,'https://www.kunsan.ac.kr/index.kunsan?menuCd=DOM_000001213005000000'),
  R('honam','전주교육대학교','report',O,D(7,17),null),
  R('daegu','경북대학교','report',O,D(6,18),'http://ipsi1.knu.ac.kr/',{result:t('2.5(금) 16:00','Feb 5 16:00'),adult:t('특성화고졸재직자(농산업학과). 이월인원이 있을 때만 모집','Employed track (Agricultural Industry), only if seats remain'),note:t('다른 대학보다 하루 빨리 마감합니다. 서류는 1.7(목) 18:00까지이며 방문 제출은 받지 않습니다.','Closes a day EARLIER than others. Documents by Jan 7 18:00, no in-person delivery.')}),
  R('daegu','대구교육대학교','check',null,null,null),
  R('daegu','국립경국대학교','report',O,D(7,21),'https://ipsi.gknu.ac.kr/',{note:t('최종 모집인원은 12.31에 공지할 예정입니다.','Final seats to be posted on Dec 31.')}),
  R('daegu','국립금오공과대학교','check',null,null,'https://www.kumoh.ac.kr/ipsi/intro.do'),
  R('busan','부산대학교','report',O10,D(7,17),'http://go.pusan.ac.kr/',{result:t('2.5(금)','Feb 5'),note:t('부산교육대학교가 2027년 1학기부터 부산대학교로 통합됩니다.','Busan National University of Education merges into PNU from spring 2027.')}),
  R('busan','부산교육대학교(부산대로 통합)','check',null,null,'http://go.pusan.ac.kr/'),
  R('busan','국립부경대학교','check',null,null,null),
  R('busan','국립한국해양대학교','check',null,null,null),
  R('busan','경상국립대학교','official',null,D(7,18),'https://www.gnu.ac.kr/new/cm/cntnts/cntntsView.do?mi=4942&cntntsId=2828',{result:t('2.5(금) 16:00','Feb 5 16:00'),note:t('서류는 1.8(금) 18:00까지 도착해야 합니다.','Documents must arrive by Jan 8 18:00.')}),
  R('busan','국립창원대학교','official',O,D(7,18),'https://www.changwon.ac.kr/intro/ipsi/intro.html'),
  R('busan','진주교육대학교','check',null,null,null),
  R('jeju','제주대학교','check',null,null,'https://ibsi.jejunu.ac.kr/')
]);
