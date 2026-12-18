// 교육기회 공식 출처 레지스트리와 검토된 공고 (기준일 2026-12-08, 수동 검토).
// 자동 수집기가 아니다: 확인한 공고만 등록하고, 출처·게시일·마감일·지원자격을 확인하지 못한 값은 "확인필요"로 둔다.
// 지원서 제출·메시지 발송·계약은 하지 않는다(별도 승인).
export const REVIEWED_AT='2026-12-08';
export const SOURCES=Object.freeze([
{region:'무안군',org:'무안군청 (평생학습·교육 관련 부서)',kind:'지자체 공고',url:'https://www.muan.go.kr/',check:'고시공고·채용공고 게시판, 평생학습 강사 모집',status:'담당부서·게시판 경로 확인필요'},
{region:'무안군',org:'국립목포대학교 (평생교육원·교직원 교육)',kind:'대학',url:'https://www.mokpo.ac.kr/',check:'평생교육원 강사 초빙, 교직원 연수',status:'2026.11 교직원 AI교육 출강 이력 있음'},
{region:'목포시',org:'목포시 평생학습포털',kind:'지자체 평생학습',url:'https://lifelong.mokpo.go.kr/',check:'평생학습 강좌·강사 모집, 강사은행 운영 여부',status:'강사은행 운영 여부 확인필요'},
{region:'목포시',org:'목포시청',kind:'지자체 공고',url:'https://www.mokpo.go.kr/',check:'고시공고·채용, 디지털배움터 운영기관(목포시립도서관) 소식',status:'확인필요'},
{region:'전라남도',org:'전라남도청 (전남형 평생학습 배달강좌 등)',kind:'광역 지자체',url:'https://www.jeonnam.go.kr/',check:'평생학습 배달강좌 강사, 위탁교육 공고',status:'확인필요'},
{region:'전라남도',org:'전남인재평생교육진흥원',kind:'광역 평생교육기관',url:'',check:'강사 모집·강사 양성과정·위탁교육',status:'공식 누리집 주소 확인필요'},
{region:'전라남도',org:'전남신용보증재단',kind:'소상공인 지원기관',url:'',check:'소상공인 교육·컨설팅 강사 풀',status:'공식 누리집 주소 확인필요'},
{region:'전국',org:'소상공인시장진흥공단',kind:'소상공인 교육사업',url:'https://www.semas.or.kr/',check:'소상공인 교육 강사·컨설턴트 모집',status:'확인필요'},
{region:'전국',org:'나라장터 (조달청)',kind:'교육 용역 입찰',url:'https://www.g2b.go.kr/',check:'"교육 용역"·"AI 교육" 키워드 입찰공고',status:'입찰 참가 자격(사업자) 확인필요 — 계약 주체는 EKODIBIZ 체계'},
{region:'전국',org:'디지털배움터 (과학기술정보통신부·NIA)',kind:'디지털 역량교육',url:'',check:'지역 운영기관별 강사·보조강사 모집',status:'공식 누리집 주소 확인필요'},
{region:'전국',org:'나라일터 (인사혁신처)',kind:'공공 채용',url:'https://www.gojobs.go.kr/',check:'공공기관 강사·전문임기제 공고',status:'확인필요'}
]);
// fit: 정찬균 강사 전문분야(생성형 AI 실무·소상공인·지역사회·교육설계) 기준 0~3.
export const NOTICES=Object.freeze([
{kind:'instructor',verified:false,title:'디지털배움터 강사/보조강사 모집(전남 전 지역)',org:'(주)에스엘아이평생교육원',region:'전라남도',posted:'2026-11-05',deadline:'2026-11-20',eligibility:'초대졸 이상, 신입/경력(상세 원공고 확인필요)',documents:'확인필요',source:'https://job.incruit.com/jobdb_info/jobpost.asp?job=2611050001845',sourceNote:'민간 채용사이트 게시 — 운영기관 원공고 확인필요',fit:3},
{kind:'learner',verified:false,title:'2026년 AI 전문강사 양성과정 교육생 모집 (곡성군·전남과학대)',org:'곡성군',region:'전라남도',posted:'2026-09-17',deadline:'2026-09-30',eligibility:'15명 모집, 수료 후 유급 강의 연계(보도 기준)',documents:'확인필요',source:'https://news.mtn.co.kr/news-detail/2026091710322928521',sourceNote:'언론 보도 — 곡성군 원공고 확인필요',fit:2},
{kind:'instructor',verified:true,title:'국립목포해양대학교 평생교육원 2026학년도 1학기 신규 교육과정(강사) 공개모집',org:'국립목포해양대학교 평생교육원',region:'목포시',posted:'확인필요',deadline:'2026-01-09',eligibility:'선박·해양 관련 분야',documents:'방문·우편 접수(원공고)',source:'https://www.mmu.ac.kr/upload/board/214/eoer/ll/er/main/7cc0d36625ea4a71b27c77319c971f2a.pdf',sourceNote:'기관 원공고(PDF)',fit:0}
]);
// Korea-local deadline; no verified live/open status from a date alone.
export function noticeStatus(n,now=new Date()){
  if(n.kind==='learner')return '제외';
  const date=typeof now==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(now)?new Date(now+'T00:00:00+09:00'):new Date(now);
  if(!Number.isFinite(date.getTime())||!/^\d{4}-\d{2}-\d{2}$/.test(n.deadline))return '확인필요';
  const today=new Date(date.getTime()+9*3600e3).toISOString().slice(0,10);
  if(n.deadline<today)return '마감';
  if(n.verified!==true||!['instructor','pool','contract'].includes(n.kind)||!/^https:\/\//.test(n.source||''))return '확인필요';
  if(n.deadline===today){
    if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(n.deadlineTime||''))return '마감시간 확인필요';
    if(date.getTime()>=Date.parse(n.deadline+'T'+n.deadlineTime+':00+09:00'))return '마감';
  }
  return '모집 중';
}
// 중복 방지: 같은 기관+제목은 하나로 본다.
export const noticeKey=n=>(n.org+'|'+n.title).replace(/\s+/g,'').toLowerCase();
