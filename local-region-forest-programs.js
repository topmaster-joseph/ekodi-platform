// 청계 국민의숲(가칭) 연계사업·제도 조사 (조사 기준일 아래 PROGRAMS_AS_OF)
// 원칙: 'facts'는 출처에 적힌 제도 내용만 담는다. 'application'과 'nextStep'은 에코디 AI의 응용 제안이며
// 제도 사실과 구분해 표시한다. 출처가 언론·민간·2차 자료인 값은 status를 'unverified'(확인필요)로 둔다.

export const PROGRAMS_AS_OF='2026-12-08';

export const PROGRAM_CATEGORIES={
  people:'인력 양성·자격',
  operation:'운영·위탁',
  funding:'공모·재원',
  facility:'시설 조성',
  welfare:'이용자 지원',
  partnership:'협력·참여',
};

export const LINKED_PROGRAMS=Object.freeze([
  {
    id:'forest-education-experts',category:'people',
    name:'산림교육전문가 — 숲해설가·유아숲지도사·숲길등산지도사',
    facts:[
      '산림교육법상 산림교육전문가는 산림청 지정 양성기관에서 전문과정을 이수한 사람으로, 숲해설가·유아숲지도사·숲길등산지도사로 구분됩니다.',
      '교육시간은 공통과정 36시간 이상에 분야별 과정(숲해설가 134시간, 유아숲지도사 169시간, 숲길등산지도사 109시간 이상)을 더합니다.',
      '광주·전남권 숲해설가 양성기관 예: (사)숲해설가광주전남협회(지정번호 제숲해설-2012-06호), 광주전남생명의숲(2026년 숲해설가 양성과정 11기 모집 공지).',
    ],
    application:'승달산 후보지 해설·안내 인력을 지역 주민·목포대 학생·상인 가운데서 양성합니다. 숲길등산지도사는 승달산 등산로 안전 안내와 연결할 수 있습니다.',
    nextStep:'광주·전남 양성기관의 2027년 모집 일정을 확인하고, 주민·학생 수강 수요를 조사합니다.',
    status:'confirmed',
    sources:[
      {label:'산림청 · 산림교육전문가란',url:'https://www.forest.go.kr/kfsweb/kfi/kfs/cms/cmsView.do?cmsId=FC_000873&mn=AR02_04_05_01',type:'official'},
      {label:'숲교육포털 · 양성기관 소개',url:'https://edu.forest.go.kr/contentViewer.do?cntnsId=47&menuId=007002',type:'official'},
      {label:'산림청 · 양성기관 지정 현황',url:'https://www.forest.go.kr/kfsweb/kfi/kfs/cms/cmsView.do?cmsId=FC_001200&mn=AR02_04_05_02',type:'official'},
    ],
  },
  {
    id:'forest-healing-instructor',category:'people',
    name:'산림치유지도사 1급·2급',
    facts:[
      '산림청장이 발급하는 국가자격으로 1급과 2급으로 나뉩니다.',
      '산림청장이 지정한 양성기관에서 교육을 받은 뒤 한국산림복지진흥원의 과정별 검증평가에 합격해야 합니다.',
      '자격기준(관련 학과·과목)은 「산림치유지도사의 등급별 자격기준에 관한 세부규정」(2026. 2. 6. 개정 별표)에 있습니다.',
    ],
    application:'주민·고령층 대상 치유형 숲 프로그램(걷기·명상·휴식)을 운영할 인력입니다. 의료행위가 아니라 산림치유 프로그램임을 분명히 합니다.',
    nextStep:'교육시간·양성기관 목록은 최신 고시로 확인합니다(확인필요).',
    status:'confirmed',
    sources:[
      {label:'경상북도 · 산림치유지도사 안내',url:'https://www.gb.go.kr/page/13919/12593.do',type:'official'},
      {label:'법제처 · 산림치유지도사 등급별 자격기준 세부규정 별표2',url:'https://www.law.go.kr/LSW/flDownload.do?flSeq=161426935',type:'official'},
    ],
  },
  {
    id:'forest-welfare-business',category:'operation',
    name:'산림복지전문업 등록과 산림교육 운영사업 위탁',
    facts:[
      '산림복지전문업은 산림복지전문가·자본금·사무실 등 기준을 갖춰 등록하면 숲해설업·유아숲교육업·산림치유업 등을 민간이 운영할 수 있게 한 제도입니다.',
      '산림청 「2026년도 산림교육 운영사업 지침」은 숲해설·유아숲교육 사업을 산림복지전문업을 통해 운영하도록 정하고 있습니다.',
      '2026년 영암국유림관리소 산림교육 운영사업(숲해설)과 목포시 숲해설 위탁운영이 발주되었습니다(입찰정보 집계 사이트 기준).',
      '한국산림복지진흥원은 2026년 민간 산림복지 창업 아카데미를 운영했습니다.',
    ],
    application:'청계면상인회 또는 지역 협동조합이 산림복지전문업(숲해설업 등)으로 등록하면, 국민의숲 프로그램 운영과 인근 국유림·지자체 숲해설 위탁에 참여할 수 있습니다. 운영권 확정은 적법한 의결·협약에 따릅니다.',
    nextStep:'등록 요건(전문가 인원·자본금·사무실)을 한국산림복지진흥원 기준으로 확인하고, 2027년 영암국유림관리소 발주 일정을 나라장터에서 확인합니다.',
    status:'unverified',
    sources:[
      {label:'2026년도 산림교육 운영사업 지침(나라장터 첨부)',url:'https://www.g2b.go.kr/pn/pnp/pnpe/UntyAtchFile/downloadFile.do?bidPbancNo=R26BK01275755&bidPbancOrd=000&fileType=&fileSeq=1&prcmBsneSeCd=03',type:'official'},
      {label:'산림복지전문업 숲해설업 전남 입찰 목록(민간 집계)',url:'https://www.sankun.com/bid-list/산림복지전문업(숲해설업)/전라남도',type:'secondary'},
      {label:'공공데이터포털 · 산림복지전문업 사업자 정보',url:'https://www.data.go.kr/data/15128818/fileData.do',type:'official'},
    ],
  },
  {
    id:'green-fund',category:'funding',
    name:'복권기금 녹색자금 공모사업(한국산림복지진흥원)',
    facts:[
      '2027년도 사업은 취약지역 녹색인프라 확충(234억 원)과 취약계층 숲체험·교육 지원으로 나뉘며, 2026년 7월 13일~24일 녹색자금통합관리시스템으로 접수했습니다.',
      '선정 결과 230곳(총 360억 원)이 확정되었고, 선정기관은 2027년 말까지 무장애 나눔길 조성과 산림복지전문업을 통한 숲체험·교육을 추진합니다.',
    ],
    application:'국민의숲 후보지 접근로를 무장애 나눔길로, 주민·아동·장애인 대상 숲체험을 녹색자금 프로그램으로 설계할 수 있습니다.',
    nextStep:'2028년도 공모(예년 기준 6~7월, 확인필요)에 맞춰 토지사용 협의와 운영주체를 먼저 확정합니다.',
    status:'confirmed',
    sources:[
      {label:'환경일보 · 2027년도 녹색자금 공모(2026-06-29)',url:'https://www.hkbs.co.kr/news/articleView.html?idxno=826643',type:'press'},
      {label:'시사저널 · 2027년도 녹색자금 230개 선정',url:'https://www.sisajournal.com/news/articleView.html?idxno=391591',type:'press'},
    ],
  },
  {
    id:'forest-kindergarten',category:'facility',
    name:'유아숲체험원 조성·등록',
    facts:[
      '산림교육법 제12조에 따라 지방자치단체장이 조성하면 산림청장에게, 법인·개인이 조성하면 시·도지사에게 등록합니다.',
      '유아숲체험원에는 유아숲지도사가 배치되어 숲놀이·관찰학습 프로그램을 운영합니다.',
    ],
    application:'후보지 일부를 인근 어린이집·유치원과 연계한 유아숲으로 활용할 수 있습니다. 경사·안전·접근로 조건이 맞는 필지에서만 검토합니다.',
    nextStep:'무안군 산림 부서와 유아숲 수요·조성 계획을 협의합니다.',
    status:'confirmed',
    sources:[
      {label:'산림청 · 산림교육전문가 역할(유아숲지도사)',url:'https://www.forest.go.kr/kfsweb/kfi/kfs/cms/cmsView.do?cmsId=FC_000873&mn=AR02_04_05_01',type:'official'},
      {label:'금천구 유아숲 교육 조례안(산림교육법 제12조 인용)',url:'https://council.geumcheon.go.kr/cserver/data/burok/06/VC/4K/06VC4K00.pdf',type:'official'},
    ],
  },
  {
    id:'living-forest',category:'facility',
    name:'도시숲·생활숲(마을숲·학교숲) 조성',
    facts:[
      '「도시숲 등의 조성 및 관리에 관한 법률」은 도시숲·생활숲(마을숲·경관숲·학교숲)·가로수를 구분합니다.',
      '도시숲 정의에서는 면(面) 지역과 자연공원 구역이 제외됩니다.',
    ],
    application:'청계면은 면 지역이므로 「도시숲」 사업 대상이 아닐 수 있습니다. 대신 마을숲·학교숲 같은 생활숲 경로와 목포대·청계중 학교숲 연계를 우선 검토합니다.',
    nextStep:'무안군과 생활숲 사업 대상 여부를 확인합니다(확인필요).',
    status:'confirmed',
    sources:[
      {label:'e-나라지표 · 전국 도시숲 현황(정의 포함)',url:'https://www.index.go.kr/unify/idx-info.do?idxCd=2808',type:'official'},
    ],
  },
  {
    id:'forest-welfare-voucher',category:'welfare',
    name:'산림복지서비스이용권(산림바우처)',
    facts:[
      '2026년 이용권은 1인 10만 원이며, 기초생활수급자·차상위계층·한부모가족 등이 대상이고 추첨으로 선정합니다.',
      '2026년 신청은 1월 2일~30일이었고, 사용기한은 11월 30일까지(미사용분 소멸)였습니다.',
    ],
    application:'국민의숲 프로그램이 이용권 사용처가 되면 취약계층 주민이 부담 없이 참여할 수 있습니다. 사용처 등록 요건은 확인이 필요합니다.',
    nextStep:'사용처(제공기관) 등록 요건을 한국산림복지진흥원에 확인합니다(확인필요).',
    status:'confirmed',
    sources:[
      {label:'KB국민카드 · 산림복지서비스이용권 안내',url:'https://m.kbcard.com/BON/DVIEW/MBHV0201',type:'secondary'},
      {label:'비건뉴스 · 2026 이용권 사용기한',url:'https://www.vegannews.co.kr/news/article.html?no=401115',type:'press'},
    ],
  },
  {
    id:'esg-forest',category:'partnership',
    name:'기업 ESG·탄소중립 숲 협력',
    facts:[
      '산림청은 2021년부터 기업과 탄소중립·ESG 협력 업무협약을 맺어 왔으며, 2023년 기준 11개 기업과 협약했습니다.',
    ],
    application:'지역 기업·금융기관·대학이 나무 심기와 숲 관리에 참여하는 「주민상생숲」 후원 모델로 연결할 수 있습니다. 후원금 모집은 법적 요건과 운영주체 승인 후에만 합니다.',
    nextStep:'참여 가능한 지역 기업 목록을 만들고 협약 방식(현물·봉사·기부)을 정합니다.',
    status:'unverified',
    sources:[
      {label:'더나은미래 · 산림청 ESG 11개 기업 협력',url:'https://futurechosun.com/?p=83544',type:'press'},
    ],
  },
]);

export const SOURCE_TYPE_LABELS={official:'공식',press:'언론',secondary:'민간·2차'};
