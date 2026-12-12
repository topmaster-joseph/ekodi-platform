// EKODI TREND source catalog and watchlist (2026-12-05). No credentials, no private data.
// mode: upstream_limited = 연동했지만 최근 수집에서 원출처가 응답하지 않음, live_adapter = 실제 조회 중, linked_service = 에코디 다른 서비스가 수집 중(링크 연계), credential_required = 인증키·승인 필요(미연동),
// catalog_only = 출처 안내만(미연동), no_official_api = 공식 공개 API 없음(미연동).
// 미연동 기관을 연동 완료로 표시하지 않는다. 확인 기준일 2026-12-05.
const src=(id,name,scope,url,mode,role,note='')=>Object.freeze({id,name,scope,url,mode,role,note});
export const TREND_SOURCES=Object.freeze([
  src('wikipedia-pageviews','Wikimedia Pageviews (ko·en Wikipedia)','world','https://wikimedia.org/api/rest_v1/','live_adapter','attention','무료·무인증, 일별 조회수(관심도 대리지표)'),
  src('gdelt-doc','GDELT DOC 2.0','world','https://www.gdeltproject.org/','live_adapter','news','무료·무인증, 최근 3개월 뉴스 언급량(전체 기사 대비 비율)'),
  src('openalex','OpenAlex','world','https://openalex.org/','live_adapter','research','무료 일일 한도 내 사용(키 없으면 $0.10/일). 한도 도달 시 다음 날까지 자동 잠금'),
  src('world-bank','World Bank WDI (에코디통계 경유)','world','https://data.worldbank.org/','live_adapter','context','에코디통계 /stats 의 공식 지표로 연결'),
  src('naver-datalab','네이버 데이터랩 검색어트렌드','kr','https://api.ncloud-docs.com/docs/naver-api-hub-search-trend','credential_required','search','NAVER API HUB(네이버 클라우드) 키 등록 시 자동 연동 — 2026-07-31부터 개발자센터 신규 발급 중단. 연동되면 한국 검색 관심이 변화 속도·지속성에 반영'),
  src('naver-shopping-insight','네이버 쇼핑인사이트','kr','https://guide.ncloud-docs.com/docs/apihub-overview','credential_required','consumer','데이터랩과 같은 키로 자동 연동. 쇼핑 10개 분야 클릭 추이(상품·유통·소비 탭)'),
  src('kosis','KOSIS 국가통계포털','kr','https://ekodi.kr/stats','credential_required','statistics','에코디통계가 연동한 주민등록인구를 \'우리 지역\'에서 사용(중복 수집 없음)'),
  src('sgis','SGIS 통계지리정보서비스','kr','https://ekodi.kr/stats','credential_required','local','에코디통계가 연동한 무안군 읍면별 인구·사업체(청계면 포함)를 \'우리 지역\'에서 사용'),
  src('ecos','한국은행 ECOS','kr','https://ekodi.kr/stats','credential_required','statistics','에코디통계가 연동한 기준금리·물가·환율을 \'우리 지역\' 경제 여건에 사용'),
  src('public-data','공공데이터포털(소상공인 상가·상권정보 등)','kr','https://www.data.go.kr/','credential_required','local','서비스별 활용신청 필요'),
  src('sbiz','소상공인시장진흥공단 상권정보','kr','https://sg.sbiz.or.kr/','credential_required','local','공공데이터포털 활용신청 필요'),
  src('mss','중소벤처기업부·기업마당 지원사업','kr','https://ekodi.kr/support','linked_service','policy','에코디 지원사업(/support)이 기업마당 공고를 수집 중 — 트렌드 대응 제안에서 연결(중복 수집 안 함)'),
  src('local-gov','지방자치단체 공개 데이터(전남·목포·무안)','kr','https://www.data.go.kr/','catalog_only','local','개별 데이터셋 검토 후 연동'),
  src('google-trends','Google Trends','world','https://trends.google.com/','no_official_api','search','일반 공개 API 없음(알파 API는 승인제). 비공식 수집은 하지 않음'),
  src('google-news','Google News','world','https://news.google.com/','no_official_api','news','공식 API 없음. 뉴스 언급량은 GDELT 사용'),
  src('oecd','OECD Data Explorer','world','https://data-explorer.oecd.org/','catalog_only','statistics',''),
  src('imf','IMF Data','world','https://data.imf.org/','catalog_only','statistics',''),
  src('un-data','UN Data','world','https://data.un.org/','catalog_only','statistics',''),
  src('fred','FRED (St. Louis Fed)','world','https://fred.stlouisfed.org/docs/api/fred/','credential_required','statistics','무료 API 키 필요'),
  src('arxiv','arXiv API','world','https://info.arxiv.org/help/api/','live_adapter','research','무료·무인증(3초당 1회), 연도별 프리프린트 수로 OpenAlex 연구 동향을 교차검증'),
  src('github','GitHub 저장소 검색 API','world','https://docs.github.com/rest/search/search','live_adapter','technology','무료(무인증 분당 10회, 토큰 등록 시 30회), 연도별 신규 공개 저장소 수 = 개발 활동 지표'),
  src('youtube','YouTube Data API','world','https://developers.google.com/youtube/v3','credential_required','media','Google Cloud API 키·할당량 필요'),
  src('ekodi-internal','에코디 자체 데이터(통계·몰·교육·비즈 등)','kr','https://ekodi.kr/stats','catalog_only','internal','서비스별 집계·익명화 정책 확정 후 연동')
]);

// 12 service areas (spec §3). Each is an independent module id; new ones can be appended.
export const TREND_DOMAINS=Object.freeze([
  ['world','세계 트렌드','World'],['korea','대한민국 트렌드','Korea'],['region','지역사회·지역경제','Local communities'],
  ['economy','경제·금융·산업','Economy & industry'],['ai','AI·로봇·미래기술','AI & future tech'],['consumer','상품·유통·소비','Consumer & retail'],
  ['smallbiz','소상공인·창업·상권','Small business'],['society','사회·문화·교육·종교','Society & culture'],['population','인구·복지·의료','Population & health'],
  ['environment','환경·에너지·기후','Environment & energy'],['policy','정책·행정·국제관계','Policy & global affairs'],['opportunity','미래 기회·신사업','Opportunities']
].map(([id,ko,en])=>Object.freeze({id,ko,en})));

// EKODI watchlist: the "today" and radar views rank these topics only, and say so on screen.
// ko/en are search phrases; the Wikipedia article is resolved live and shown as provenance.
const t=(id,domain,ko,en,stats=null)=>Object.freeze({id,domain,ko,en,stats});
export const TREND_WATCHLIST=Object.freeze([
  t('supply-chain','world','공급망','Supply chain','world'),t('immigration','world','이민','Immigration','population'),
  t('hallyu','korea','한류','Korean Wave','korea'),t('low-fertility','korea','저출산','Sub-replacement fertility','population'),
  t('local-extinction','region','지방 소멸','Rural depopulation','region'),t('urban-regeneration','region','도시재생','Urban renewal','region'),
  t('interest-rate','economy','기준금리','Interest rate','economy'),t('semiconductor','economy','반도체','Semiconductor','economy'),
  t('generative-ai','ai','생성형 인공지능','Generative artificial intelligence'),t('humanoid','ai','휴머노이드','Humanoid robot'),
  t('ecommerce','consumer','전자상거래','E-commerce','economy'),t('subscription','consumer','구독 경제','Subscription business model'),
  t('self-employed','smallbiz','자영업','Self-employment','economy'),t('franchise','smallbiz','프랜차이즈','Franchising'),
  t('edtech','society','에듀테크','Educational technology','education'),t('single-household','society','1인 가구','Single-person household','population'),
  t('aging','population','고령화','Population ageing','population'),t('telemedicine','population','원격의료','Telehealth','health'),
  t('climate-change','environment','기후 변화','Climate change','environment'),t('renewable','environment','재생 에너지','Renewable energy','environment'),
  t('carbon-neutral','policy','탄소 중립','Carbon neutrality','environment'),t('data-privacy','policy','개인정보 보호','Information privacy'),
  t('physical-ai','opportunity','피지컬 AI','Physical artificial intelligence'),t('quantum','opportunity','양자 컴퓨터','Quantum computing')
]);
export const watchlistById=id=>TREND_WATCHLIST.find(x=>x.id===id)||null;
export const TREND_CATALOG_AS_OF='2026-12-11';
