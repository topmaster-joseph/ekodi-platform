// 2027 에코디 후쿠오카 선교여행 — 초기 제안값(issue #12047).
// 모든 값은 "기획안·의견수렴" 단계의 제안이며 확정 정보가 아니다.
// 운영 데이터의 정본은 Supabase activities.metadata.plan 이고, 이 파일은 (1) 마이그레이션 초기값,
// (2) 스키마 반영 전·DB 장애 시 공개 열람용 대체값으로만 쓴다. 개인정보·회계 원장은 넣지 않는다.
// 확인일: 2026-12-13 (KST). 확인되지 않은 정보는 "확인필요"로 표시한다.

const T=(ko,en,ja)=>({ko,en:en||ko,ja:ja||en||ko});

export const MISSION_TRIP_2027_FUKUOKA=Object.freeze({
  schema:'ekodi-mission-trip/v1',
  basic:{
    slug:'2027-fukuoka',
    title:T('2027 에코디 후쿠오카 선교여행','EKODI Fukuoka Mission Trip 2027','2027 エコディ福岡宣教旅行'),
    organizer:T('에코디선교회·에코디교회','EKODI Mission · EKODI Church','エコディ宣教会・エコディ教会'),
    theme:T('경계를 넘어, 복음으로 함께 살아가기','Across boundaries, living together by the gospel','境界を越えて、福音によって共に生きる'),
    verse:{ref:T('사도행전 1:8','Acts 1:8','使徒の働き 1:8'),
      text:T('오직 성령이 너희에게 임하시면 너희가 권능을 받고 예루살렘과 온 유대와 사마리아와 땅 끝까지 이르러 내 증인이 되리라 하시니라 (개역한글)','But you will receive power when the Holy Spirit has come upon you, and you will be my witnesses in Jerusalem and in all Judea and Samaria, and to the end of the earth. (paraphrase)','聖霊があなたがたの上に臨むとき、あなたがたは力を受けます。そして、エルサレム、ユダヤとサマリアの全土、さらに地の果てまで、わたしの証人となります。（要旨）')},
    country:'JP',city:T('후쿠오카','Fukuoka','福岡'),scope:'international',
    startDate:'2027-01-18',endDate:'2027-01-21',nights:3,days:4,
    dateLabel:T('2027년 1월 18일(월)~21일(목) · 3박 4일','Mon 18 – Thu 21 January 2027 · 4 days, 3 nights','2027年1月18日(月)〜21日(木)・3泊4日'),
    capacity:10,departure:T('전남 무안군 청계면','Cheonggye-myeon, Muan-gun, Jeonnam','全羅南道 務安郡 清渓面'),
    stage:'proposal',stageLabel:T('기획안 · 의견수렴 중','Draft plan · gathering feedback','企画案・意見募集中'),
    proposalNotice:T('아래 일정·비용·기관은 모두 제안값입니다. 관리자 승인과 실제 예약·협의 전까지 확정이 아닙니다.','All dates, costs and partners below are proposals. Nothing is final until approved and actually booked or agreed.','以下の日程・費用・訪問先はすべて提案です。承認と予約・協議が完了するまで確定ではありません。'),
    contact:T('에코디선교회 선교여행 담당(토요모임 운영진)','EKODI Mission trip coordinator (Saturday gathering team)','エコディ宣教会 宣教旅行担当'),
    hero:{credit:'',license:'',src:'',note:T('사용권이 확인된 실사 사진만 등록합니다. 현재는 확인된 사진이 없어 사진 없이 표시합니다.','Only photos with verified rights are shown. None are verified yet.','使用権を確認した写真のみ掲載します。現在は未掲載です。')}
  },
  proposal:{
    background:T('에코디선교회는 무안 청계면에서 이주민·유학생과 한 식탁을 나누는 선교를 이어 왔습니다. 가까운 이웃 일본, 특히 한국과 가장 가까운 대도시 후쿠오카에서 재일한인 교회와 일본 교회, 외국인 유학생 공동체를 직접 만나 배우고 동역의 길을 찾고자 합니다.','EKODI Mission has shared tables with migrants and international students in Cheonggye. We now want to meet Korean-Japanese churches, Japanese churches and international-student communities in Fukuoka, the closest Japanese city to Korea, to learn and find partnership.','エコディ宣教会は清渓面で移住者・留学生と食卓を分かち合ってきました。韓国に最も近い大都市・福岡で在日韓国人教会、日本の教会、留学生共同体に出会い、学び、協働の道を探ります。'),
    purpose:[T('일본 교회와 재일한인 교회의 현장을 듣고 배우기','Listen to and learn from Japanese and Korean-Japanese churches'),T('한일 성도의 교제와 지속 가능한 동역 관계 시작','Begin fellowship and lasting partnership between Korean and Japanese believers'),T('디아스포라·유학생 사역의 실제 모델 탐색','Explore real models of diaspora and student ministry'),T('지역 돌봄·사회적경제를 통한 희년 선교의 가능성 확인','Look at Jubilee mission through local care and social economy')],
    values:[
      {key:'ecclesia',title:T('에클레시아','Ecclesia','エクレシア'),body:T('일본 현지 교회 및 목회자와의 교류','Fellowship with local churches and pastors','現地教会・牧会者との交流')},
      {key:'koinonia',title:T('코이노니아','Koinonia','コイノニア'),body:T('한일 성도의 교제와 공동체 형성','Fellowship and community between Korean and Japanese believers','日韓の聖徒の交わりと共同体形成')},
      {key:'diaspora',title:T('디아스포라','Diaspora','ディアスポラ'),body:T('재일한인·이주민·외국인 유학생 사역','Ministry with Korean residents, migrants and international students','在日韓国人・移住者・留学生への働き')},
      {key:'jubilee',title:T('희년','Jubilee','ヨベル'),body:T('지역사회 돌봄·사회적경제·회복과 상생','Local care, social economy, restoration and mutual flourishing','地域のケア・社会的経済・回復と共生')}
    ],
    audience:T('에코디선교회·에코디교회 성도와 동역자, 선교에 관심 있는 청년·유학생(목표 10명)','Members and partners of EKODI Mission and Church, interested young adults and students (target 10)','エコディ宣教会・教会の信徒と同労者、関心のある青年・留学生（目標10名）'),
    effects:[T('일본 선교 현장에 대한 이해와 기도 제목 확보','Understanding of mission in Japan and concrete prayer needs'),T('현지 교회·기관과의 첫 협력 관계','First partnerships with local churches and organizations'),T('청계면 이주민·유학생 사역에 적용할 실천 과제','Practical ideas for ministry with migrants and students at home')],
    vision:T('1차 방문(2027) → 상호 방문·온라인 교류(2027~2028) → 유학생·청년 교환 프로그램과 공동 사역(2028 이후)을 단계적으로 검토합니다.','Visit (2027) → mutual visits and online exchange (2027–28) → student/youth exchange and joint ministry (2028+), step by step.','初回訪問(2027)→相互訪問・オンライン交流(2027〜28)→留学生・青年交流と共同の働き(2028〜)を段階的に検討します。'),
    history:[{date:'2026-12-13',note:T('초기 제안서 공개(기획안·의견수렴 단계)','Initial proposal published (draft, feedback stage)','初期提案書を公開（企画案・意見募集）')}]
  },
  schedule:{
    note:T('시간·장소는 협의 전 제안입니다. 이동시간·거리는 지도 서비스 기준 추정값입니다.','Times and places are proposals before coordination. Travel times and distances are estimates.','時間・場所は協議前の提案です。移動時間・距離は推定値です。'),
    days:[
      {day:1,date:'2027-01-18',title:T('경계를 넘어','Crossing boundaries','境界を越えて'),items:[
        {id:'d1-depart',time:'05:00',title:T('청계면 출발','Depart Cheonggye','清渓面 出発'),place:T('에코디교회(청계면)','EKODI Church, Cheonggye'),lat:34.9196,lng:126.4410,status:'tbd',transit:T('출발 공항·항구 결정 후 확정(아래 교통 탭)','Depends on chosen airport/port (see Transport)'),prep:T('여권·보험 확인','Passport and insurance check')},
        {id:'d1-arrive',time:'11:00',title:T('후쿠오카 입국','Arrive in Fukuoka','福岡 入国'),place:T('후쿠오카공항 국제선','Fukuoka Airport (international)','福岡空港 国際線'),lat:33.5859,lng:130.4510,status:'tbd',url:'https://www.fukuoka-airport.jp/',transit:T('국제선→하카타역 버스 약 15~20분(추정)','Int’l terminal → Hakata Stn by bus ~15–20 min (est.)')},
        {id:'d1-hakata',time:'14:00',title:T('하카타 역사·문화탐방','Hakata history & culture walk','博多 歴史・文化散策'),place:T('구시다신사 일대(외부 관람)·하카타 구시가지','Around Kushida Shrine (outside) & old Hakata'),lat:33.5930,lng:130.4106,status:'tbd',cost:0,prep:T('종교 시설은 외부 관람·문화 이해 목적으로만 방문','Religious sites viewed from outside, for cultural understanding only')},
        {id:'d1-worship',time:'17:30',title:T('개회예배·선교 오리엔테이션','Opening worship & orientation','開会礼拝・オリエンテーション'),place:T('숙소 회의실 또는 협력교회(협의 필요)','Lodging meeting room or partner church (TBD)'),status:'tbd'},
        {id:'d1-fellowship',time:'19:30',title:T('공동체 교제','Community fellowship','交わりの時'),place:T('하카타역 주변','Near Hakata Station'),lat:33.5902,lng:130.4207,status:'tbd'}
      ]},
      {day:2,date:'2027-01-19',title:T('교회와 공동체','Church and community','教会と共同体'),items:[
        {id:'d2-devotion',time:'07:30',title:T('아침 묵상','Morning devotion','朝の黙想'),status:'tbd'},
        {id:'d2-korean-church',time:'10:00',title:T('현지 한인교회 방문','Visit a local Korean church','現地韓国人教会 訪問'),place:T('후보: 후쿠오카비전처치 / 재일대한기독교회 후쿠오카교회','Candidates: Fukuoka Vision Church / KCCJ Fukuoka Church'),lat:33.5915,lng:130.4150,status:'negotiating',partner:'fukuoka-vision-church',prep:T('방문 승낙 전까지 확정 아님','Not final until the church agrees')},
        {id:'d2-pastors',time:'11:30',title:T('목회자·선교사 간담회','Pastors & missionaries roundtable','牧会者・宣教師との懇談会'),status:'tbd'},
        {id:'d2-japanese-church',time:'14:30',title:T('일본 현지 교회 방문','Visit a Japanese church','日本の教会 訪問'),place:T('후보: 후쿠오카성서교회(사와라구)','Candidate: Fukuoka Bible Church (Sawara-ku)'),lat:33.5495,lng:130.3640,status:'tbd',partner:'fukuoka-bible-church',prep:T('주소 근사 좌표 — 확인필요','Approximate coordinates — needs verification')},
        {id:'d2-ohori',time:'16:30',title:T('오호리공원 기도산책','Prayer walk at Ohori Park','大濠公園 祈りの散歩'),place:T('오호리공원','Ohori Park','大濠公園'),lat:33.5860,lng:130.3765,status:'tbd',cost:0,transit:T('지하철 공항선 오호리코엔역 하차(추정)','Subway Kuko Line, Ohorikoen Stn (est.)')},
        {id:'d2-seminar',time:'19:30',title:T('일본 선교 전략세미나','Japan mission strategy seminar','日本宣教 戦略セミナー'),status:'tbd'}
      ]},
      {day:3,date:'2027-01-20',title:T('디아스포라와 희년','Diaspora and Jubilee','ディアスポラとヨベル'),items:[
        {id:'d3-devotion',time:'07:30',title:T('아침 묵상','Morning devotion','朝の黙想'),status:'tbd'},
        {id:'d3-intl',time:'10:00',title:T('국제교류기관·유학생 지원기관 탐방','International exchange & student support visit','国際交流・留学生支援機関 訪問'),place:T('후보: 후쿠오카현 국제교류센터(아크로스 후쿠오카)','Candidate: Fukuoka International Exchange Foundation (ACROS)'),lat:33.5918,lng:130.4027,status:'tbd',partner:'fief-student-support',prep:T('공공기관 방문은 사전 신청·승낙 필수','Public offices require prior request and consent')},
        {id:'d3-dazaifu',time:'13:30',title:T('다자이후 역사·문화탐방','Dazaifu history & culture','太宰府 歴史・文化散策'),place:T('다자이후·규슈국립박물관','Dazaifu & Kyushu National Museum'),lat:33.5185,lng:130.5381,status:'tbd',url:'https://www.kyuhaku.jp/',transit:T('니시테쓰 덴진역→다자이후역 약 30~40분(추정)','Nishitetsu Tenjin → Dazaifu ~30–40 min (est.)')},
        {id:'d3-business',time:'16:30',title:T('지역상권·비즈니스 선교 탐방','Local business & marketplace mission','地域商店街・ビジネス宣教 訪問'),status:'tbd'},
        {id:'d3-vision',time:'19:30',title:T('에코디 일본 선교 비전회의','EKODI Japan mission vision meeting','エコディ日本宣教ビジョン会議'),status:'tbd'}
      ]},
      {day:4,date:'2027-01-21',title:T('다시 삶의 자리로','Back to our places','再び生活の場へ'),items:[
        {id:'d4-devotion',time:'07:30',title:T('아침 묵상','Morning devotion','朝の黙想'),status:'tbd'},
        {id:'d4-momochi',time:'09:30',title:T('모모치 해변 탐방','Momochi Seaside','シーサイドももち'),place:T('모모치 해변공원','Momochi Seaside Park','シーサイドももち海浜公園'),lat:33.5952,lng:130.3518,status:'tbd',cost:0},
        {id:'d4-review',time:'11:00',title:T('선교여행 평가','Trip review','振り返り'),status:'tbd'},
        {id:'d4-sending',time:'12:00',title:T('파송예배','Sending worship','派遣礼拝'),status:'tbd'},
        {id:'d4-return',time:'15:00',title:T('귀국 및 청계면 복귀','Return to Korea & Cheonggye','帰国・清渓面へ'),place:T('후쿠오카공항 국제선','Fukuoka Airport (international)'),lat:33.5859,lng:130.4510,status:'tbd'}
      ]}
    ]
  },
  transport:{
    checkedAt:'2026-12-13',
    note:T('추정 정보와 실시간 견적은 구분해 표시합니다. 실시간 견적은 아직 받지 않았습니다.','Estimates and live quotes are shown separately. No live quotes yet.','推定情報と見積もりは区別して表示します。見積もりは未取得です。'),
    options:[
      {key:'muan',mode:'air',title:T('무안공항 출발 항공','Flight from Muan','務安空港発 航空便'),status:'unavailable',
        fact:T('무안국제공항은 2024년 12월 29일 제주항공 참사 이후 폐쇄되어 있으며, 2026년 하계 정기 운항계획에 무안 노선이 없습니다. 2027년 1월 운항은 확인필요(재개항 시에만 검토).','Muan International Airport has been closed since the 29 Dec 2024 accident; no Muan routes in the 2026 summer schedule. January 2027 service needs verification.'),
        sources:[{title:'광주일보(다음뉴스) 2026-05-20',url:'https://v.daum.net/v/20260520211557457'}]},
      {key:'gimhae',mode:'air',title:T('김해공항(부산) 출발 항공','Flight from Gimhae (Busan)','金海空港発 航空便'),status:'estimate',
        fact:T('부산–후쿠오카 직항은 여러 항공사가 운항(비행 약 1시간). 2027년 1월 시간표·요금은 확인필요.','Several carriers fly Busan–Fukuoka (~1 h). January 2027 timetables and fares need verification.'),
        domestic:T('청계면→김해공항 자가용 약 3시간 30분·유류/통행료 추정 1인 약 3만~5만원(차량 분담 기준, 확인필요)','Cheonggye → Gimhae by car ~3.5 h (est.)'),
        sources:[{title:'Trip.com 부산–후쿠오카',url:'https://kr.trip.com/flights/airport-pus-fuk/'}]},
      {key:'incheon',mode:'air',title:T('인천공항 출발 항공','Flight from Incheon','仁川空港発 航空便'),status:'estimate',
        fact:T('인천–후쿠오카 직항 다수(비행 약 1시간 20분). 요금·시간표 확인필요.','Many Incheon–Fukuoka flights (~1 h 20 min). Fares need verification.'),
        domestic:T('청계면→인천공항 약 4시간(버스·자가용), 비용 확인필요','Cheonggye → Incheon ~4 h (est.)')},
      {key:'daegu',mode:'air',title:T('대구공항 출발 항공(참고)','Flight from Daegu (reference)'),status:'estimate',
        fact:T('대구시 공식 운항정보(2026.7 기준) 대구–후쿠오카 주 28편(티웨이항공).','Daegu city official data (Jul 2026): Daegu–Fukuoka 28 flights/week (T’way).'),
        sources:[{title:'대구광역시 운항 정보',url:'https://www.daegu.go.kr/tra/index.do?menu_id=00932894'}]},
      {key:'ferry',mode:'sea',title:T('부산항~하카타항 여객선','Busan–Hakata ferry','釜山〜博多 フェリー'),status:'estimate',
        fact:T('쾌속선 퀸비틀은 2024년 운항 중단 후 매각되어 현재 뉴카멜리아(야간 운항, 부산 22:30 출발→하카타 07:30 도착, 2026년 기사 기준)만 남아 있습니다. 1월 운항일·요금은 운항사 공식 확인필요.','Queen Beetle stopped in 2024 and was sold; only the overnight New Camellia remains (Busan 22:30 → Hakata 07:30 per 2026 reports). Verify January sailings with the operator.'),
        sources:[{title:'Loop 매거진(2026-06-21)',url:'https://loop.day/magazine/busan-fukuoka-new-camellia-ferry-complete-guide-2026'}]},
      {key:'local',mode:'local',title:T('일본 현지 대중교통·단체 차량','Local transit & group vehicle','現地公共交通・団体車両'),status:'estimate',
        fact:T('후쿠오카 시내는 지하철·니시테쓰 전철·버스로 이동 가능. 10명 단체 차량(전세버스) 견적은 확인필요.','Subway, Nishitetsu trains and buses cover the city. Group charter quotes need verification.')}
    ],
    durationAlternatives:[
      {key:'2n3d',label:T('2박 3일','3 days / 2 nights','2泊3日'),note:T('비용 절감, 기관 방문 축소','Cheaper, fewer visits')},
      {key:'3n4d',label:T('3박 4일(현재안)','4 days / 3 nights (current)','3泊4日（現案）'),note:T('균형안','Balanced')},
      {key:'4n5d',label:T('4박 5일','5 days / 4 nights','4泊5日'),note:T('여객선 왕복·여유 일정 가능','Allows ferry and slack time')}
    ]
  },
  lodging:{
    checkedAt:'',
    note:T('숙소 후보는 공식 예약 링크·1인당 가격·조식·취소조건·가격 확인 일시와 함께 관리자가 등록합니다. 현재 검증된 후보는 없습니다.','Lodging candidates will be added with official links, price, breakfast, cancellation terms and check time. None verified yet.','宿泊候補は公式予約リンク・価格・確認日時とともに登録します。現在は未登録です。'),
    criteria:[T('하카타역 또는 덴진 도보권','Walking distance to Hakata or Tenjin'),T('2인실 기준 1인 1박 5만원 이내 목표','Target ≤ KRW 50,000 per person per night (twin)'),T('단체 예약·회의 공간 가능 여부','Group booking and meeting space'),T('무료 취소 기한','Free-cancellation deadline')],
    candidates:[]
  },
  partners:{
    note:T('초기 조사 대상입니다. 방문 승낙 없이 확정으로 표시하지 않으며, 외부 기관 연락은 관리자 검토 후에만 합니다.','Initial research list. Nothing is marked confirmed without consent; contact happens only after admin review.','初期調査対象です。承諾なしに確定表示せず、連絡は管理者確認後に行います。'),
    items:[
      {key:'kccj-fukuoka',name:T('재일대한기독교회 후쿠오카교회','Korean Christian Church in Japan — Fukuoka Church','在日大韓基督教会 福岡教会'),denomination:T('재일대한기독교회(KCCJ)','KCCJ'),address:T('확인필요','Needs verification'),url:'https://kccj.jp/',urlNote:T('교단 총회 홈페이지(교회 개별 페이지 확인필요)','Denomination site; church page needs verification'),languages:'ko, ja',ministry:T('재일한인 교회','Korean-Japanese congregation'),purpose:T('재일한인 디아스포라 교회의 역사와 현재 듣기','Learn history and present of a Korean diaspora church'),contactStatus:'not_contacted',verified:false},
      {key:'fukuoka-vision-church',name:T('후쿠오카비전처치','Fukuoka Vision Church','福岡ビジョンチャーチ'),denomination:T('대한예수교장로회(고신) 파송 선교사 개척(2011)','Planted 2011 by missionaries of the Presbyterian Church in Korea (Kosin)'),address:T('福岡市博多区博多駅前3-5-23 4F (2차 출처, 확인필요)','4F 3-5-23 Hakataekimae, Hakata-ku (secondary source)'),lat:33.5915,lng:130.4150,url:'https://graceslist.org/?p=9489',urlNote:T('2차 출처(공식 홈페이지 확인필요)','Secondary listing; official site needs verification'),languages:'ko (ja·en 통역)',ministry:T('한국어 예배·일본어/영어 통역, 유학생·현지 취업 한국인','Korean worship with interpretation; students and Korean workers'),purpose:T('한인교회 방문·목회자 간담회','Church visit and pastors’ roundtable'),contactStatus:'not_contacted',verified:false},
      {key:'fukuoka-bible-church',name:T('후쿠오카성서교회','Fukuoka Bible Church','福岡聖書教会'),denomination:T('확인필요','Needs verification'),address:T('福岡市早良区干隈4-17-11','4-17-11 Hoshikuma, Sawara-ku, Fukuoka'),lat:33.5495,lng:130.3640,url:'https://fukuokabc.org/',phone:'092-866-5064',urlNote:T('FUKUOKA NOW 게재 정보(2차 출처, 확인필요)','Listed by Fukuoka Now (secondary)'),languages:'ja',ministry:T('예배·성경공부','Worship and Bible study'),purpose:T('일본 현지 교회 방문','Visit a Japanese church'),contactStatus:'not_contacted',verified:false},
      {key:'lifehouse-fukuoka',name:T('라이프하우스 후쿠오카','Lifehouse Fukuoka','ライフハウス福岡'),denomination:T('Lifehouse International Church(호주 ACC 계열)','Lifehouse International Church (ACC)'),address:T('福岡市中央区天神2-12-1 天神ビル11F (공식 홈페이지 기준)','Tenjin Building 11F, 2-12-1 Tenjin, Chuo-ku (official site)'),lat:33.5905,lng:130.4000,url:'https://mylifehouse.com/fukuoka',email:'fukuoka@mylifehouse.com',languages:'en, ja',ministry:T('이중언어 국제교회·유학생·가정','Bilingual international church; students and families'),purpose:T('국제교회의 다민족 공동체 사역 배우기','Learn multicultural ministry'),contactStatus:'not_contacted',verified:true},
      {key:'yokatopia',name:T('후쿠오카 요카토피아 국제교류재단','Fukuoka Yokatopia International Exchange Foundation','福岡よかトピア国際交流財団'),denomination:T('공익재단법인(후쿠오카시 관련)','Public interest foundation'),address:T('확인필요','Needs verification'),url:'https://www.fcif.or.jp/',languages:'ja, en, ko, zh, vi, ne',ministry:T('후쿠오카시 외국인 종합상담지원센터 운영(22개 언어)','Runs Fukuoka City Foreigner Support Center (22 languages)'),purpose:T('이주민 지원 현황 청취','Learn about migrant support'),contactStatus:'not_contacted',verified:true,
        sources:[{title:'후쿠오카시 보도자료',url:'https://www.city.fukuoka.lg.jp/shisei/kouhou-hodo/hodo-happyo/2023/documents/fukuokashigaikokujinsogosodanshiensentamadoguchidenosodanuketsukenokyushinitsuite.pdf'}]},
      {key:'fief-student-support',name:T('후쿠오카현 국제교류센터·유학생 서포트센터','Fukuoka International Exchange Foundation · Student Support Center','福岡県国際交流センター・留学生サポートセンター'),denomination:T('공익재단법인(1989년 설립)','Public interest foundation (est. 1989)'),address:T('福岡市中央区天神1-1-1 アクロス福岡 西オフィス3F(2022년 자료)','ACROS Fukuoka West Office 3F, 1-1-1 Tenjin (2022 data)'),lat:33.5918,lng:130.4027,url:'https://www.pref.fukuoka.lg.jp/',languages:'ja, en',ministry:T('유학생 생활·취업·교류 지원','Student life, jobs and exchange support'),purpose:T('유학생 지원 체계 배우기','Learn student-support systems'),contactStatus:'not_contacted',verified:true,
        sources:[{title:'후쿠오카현 자료(2022)',url:'https://www.pref.fukuoka.lg.jp/uploaded/life/649094_61409176_misc.pdf'}]},
      {key:'local-missionaries',name:T('일본 현지 선교사 및 지역사회 기관','Local missionaries & community groups','現地宣教師・地域団体'),address:T('조사 예정','To be researched'),contactStatus:'not_contacted',verified:false}
    ]
  },
  budget:{
    currency:'KRW',people:10,subsidyPerPerson:150000,subsidyStatus:'proposed',feeStatus:'proposed',
    fx:{krwPer100Jpy:820,source:T('언론 보도 원/엔 재정환율(100엔당 약 817~829원, 2026년 12월 초) 기준 계획용 가정값','Planning assumption from reported KRW/JPY cross rate (~817–829 per 100 JPY, early Dec 2026)'),checkedAt:'2026-12-13',url:'https://www.koreancenter.or.kr/news/articleView.html?idxno=1450612'},
    items:[
      {key:'air',label:T('왕복 항공료','Round-trip airfare','往復航空券'),kind:'per_person',amount:250000,note:T('출발 공항 결정 후 실견적','Live quote after airport is chosen')},
      {key:'lodging',label:T('숙박비(3박, 2인 1실)','Lodging (3 nights, twin)','宿泊費（3泊・2名1室）'),kind:'room',amount:100000,roomCapacity:2,nights:3},
      {key:'meals',label:T('식비','Meals','食費'),kind:'per_person',amount:100000},
      {key:'domestic',label:T('국내 이동비','Domestic travel (Korea)','国内移動費'),kind:'per_person',amount:60000},
      {key:'local',label:T('일본 현지 교통비','Local transport (Japan)','現地交通費'),kind:'per_person',amount:45000},
      {key:'insurance',label:T('여행자보험','Travel insurance','旅行保険'),kind:'per_person',amount:10000},
      {key:'fellowship',label:T('선교후원 및 교제비','Mission gifts & fellowship','宣教献金・交わり費'),kind:'per_person',amount:35000},
      {key:'reserve',label:T('입장료 및 예비비','Admissions & reserve','入場料・予備費'),kind:'per_person',amount:50000}
    ],
    publicSummary:{income:null,expense:null,note:T('입금·지출은 회계 담당자 확인 후 총액만 공개합니다.','Only verified totals are published.')}
  },
  polls:[
    {key:'duration',title:T('여행기간 선호','Preferred length','希望日数'),options:[{key:'2n3d',label:T('2박 3일','3 days')},{key:'3n4d',label:T('3박 4일','4 days')},{key:'4n5d',label:T('4박 5일','5 days')}]},
    {key:'dates',title:T('출발일 선호','Preferred dates','希望出発日'),options:[{key:'0111',label:T('1월 11일(월) 주간','Week of 11 Jan')},{key:'0118',label:T('1월 18일(월) 주간(현재안)','Week of 18 Jan (current)')},{key:'0125',label:T('1월 25일(월) 주간','Week of 25 Jan')}]},
    {key:'transport',title:T('항공·여객선 선호','Preferred transport','希望交通手段'),options:[{key:'gimhae',label:T('김해공항 항공','Gimhae flight')},{key:'incheon',label:T('인천공항 항공','Incheon flight')},{key:'ferry',label:T('부산~하카타 여객선','Busan–Hakata ferry')},{key:'daegu',label:T('대구공항 항공','Daegu flight')}]},
    {key:'fee',title:T('참가비 55만원(제안) 적정성','Is the proposed KRW 550,000 fee fair?','参加費55万ウォン（案）は適正？'),options:[{key:'ok',label:T('적정하다','Fair')},{key:'high',label:T('조금 부담된다','A bit high')},{key:'too_high',label:T('지원 확대가 필요하다','Needs more support')}]},
    {key:'partners',title:T('방문 희망기관(복수 선택)','Which visits matter most? (multi)','訪問希望先（複数）'),multi:true,options:[{key:'korean_church',label:T('재일한인교회','Korean-Japanese church')},{key:'japanese_church',label:T('일본 현지 교회','Japanese church')},{key:'intl_church',label:T('국제교회','International church')},{key:'student_support',label:T('유학생 지원기관','Student support')},{key:'community',label:T('지역사회·사회적경제','Community & social economy')}]},
    {key:'activities',title:T('희망 선교활동(복수 선택)','Preferred activities (multi)','希望する活動（複数）'),multi:true,options:[{key:'worship',label:T('연합예배·찬양','Joint worship')},{key:'prayer_walk',label:T('기도산책','Prayer walk')},{key:'table',label:T('유학생과 한 식탁','Meal with students')},{key:'seminar',label:T('선교 세미나','Mission seminar')},{key:'service',label:T('지역 봉사','Local service')}]}
  ],
  prep:{
    tasks:[
      {key:'plan',title:T('기본계획 수립 및 협력기관 조사','Base plan & partner research'),start:'2026-12-12',due:'2026-12-16',status:'in_progress',priority:'high',owner:T('선교여행 담당','Coordinator')},
      {key:'survey',title:T('참가 의향 및 의견수렴','Interest survey & feedback'),start:'2026-12-17',due:'2026-12-25',status:'todo',priority:'high'},
      {key:'booking',title:T('예약 및 협력기관 확정 추진','Bookings & partner confirmation'),start:'2026-12-26',due:'2026-12-31',status:'todo',priority:'high'},
      {key:'edu1',title:T('제1차 선교교육','Mission training 1'),start:'2027-01-03',due:'2027-01-03',status:'todo',priority:'medium'},
      {key:'edu2',title:T('제2차 선교교육 및 역할분담','Mission training 2 & roles'),start:'2027-01-10',due:'2027-01-10',status:'todo',priority:'medium'},
      {key:'sending',title:T('파송예배','Sending worship'),start:'2027-01-17',due:'2027-01-17',status:'todo',priority:'medium'},
      {key:'trip',title:T('선교여행','Mission trip'),start:'2027-01-18',due:'2027-01-21',status:'todo',priority:'high'},
      {key:'report',title:T('선교보고 및 회계결산','Report & accounts'),start:'2027-01-24',due:'2027-01-24',status:'todo',priority:'medium'},
      {key:'follow',title:T('후속 선교 교류','Follow-up exchange'),start:'2027-02-01',due:'',status:'todo',priority:'low'}
    ]
  },
  education:{
    topics:[T('일본 역사와 문화','Japanese history & culture'),T('일본 기독교 및 교회 현황','Christianity & churches in Japan'),T('재일한인과 디아스포라 이해','Korean residents & diaspora'),T('일본 종교문화 존중','Respecting Japanese religious culture'),T('기초 일본어 회화','Basic Japanese'),T('선교활동 에티켓','Mission etiquette'),T('출입국 및 여권 준비','Immigration & passports'),T('여행자보험','Travel insurance'),T('겨울철 기상 및 교통대책','Winter weather & transport'),T('현지 의료기관 및 긴급연락처','Medical & emergency contacts'),T('사고 및 일정 변경 대응','Incidents & schedule changes')],
    emergency:[
      {label:T('일본 경찰','Police (Japan)','警察'),value:'110'},
      {label:T('일본 소방·구급','Fire / ambulance (Japan)','消防・救急'),value:'119'},
      {label:T('외교부 영사콜센터(해외)','MOFA consular call center (from abroad)'),value:'+82-2-3210-0404'}
    ],
    links:[
      {title:T('외교부 해외안전여행','MOFA overseas travel safety'),url:'https://www.0404.go.kr/'},
      {title:T('주후쿠오카 대한민국 총영사관','Consulate General of Korea in Fukuoka'),url:'https://overseas.mofa.go.kr/jp-fukuoka-ko/index.do'},
      {title:T('일본정부관광국 Japan Safe Travel','JNTO Japan Safe Travel'),url:'https://www.japan.travel/ko/japan-safe-travel-information/'},
      {title:T('후쿠오카시 외국인 방재 정보','Fukuoka City disaster info for foreigners'),url:'https://www.city.fukuoka.lg.jp/bousai/bousaiforeigner_2_2_2.html'}
    ],
    safetyNote:T('2026년 7월 구마모토현 지진 이후 규슈 지역 시설 정보가 갱신되고 있습니다. 출발 전 외교부·JNTO 공지를 다시 확인합니다.','After the July 2026 Kumamoto earthquake, Kyushu facility information is being updated. Re-check MOFA and JNTO before departure.')
  },
  prayer:{
    common:[T('일본 교회와 재일한인 교회가 복음 안에서 든든히 서도록','For churches in Japan and Korean-Japanese churches'),T('만날 목회자·선교사·유학생과 좋은 만남이 이루어지도록','For good meetings with pastors, missionaries and students'),T('참가자의 건강·안전·재정이 채워지도록','For health, safety and provision for participants'),T('이번 방문이 지속적인 동역으로 이어지도록','That this visit becomes lasting partnership')],
    daily:[{date:'2027-01-18',ref:'사도행전 1:8'},{date:'2027-01-19',ref:'에베소서 2:19-22'},{date:'2027-01-20',ref:'레위기 25:10'},{date:'2027-01-21',ref:'마태복음 28:19-20'}],
    support:T('선교 후원은 에코디선교회 기존 후원 안내(ekodi.kr/mission/give)를 따릅니다. 이 페이지에서는 결제를 받지 않습니다.','Giving follows the existing EKODI Mission giving page. This page takes no payments.')
  },
  records:{journal:[],reports:[],note:T('여행 기간과 귀국 후 선교일지·사진·간증·회의록이 이곳에 쌓입니다.','Journals, photos, testimonies and minutes will appear here during and after the trip.')},
  ai:{
    roles:[
      {agent:'central',label:T('중앙 AI','Central AI'),duty:T('거버넌스·공통 기능·협업 조율','Governance & coordination')},
      {agent:'mission',label:T('선교회 사이트 AI','Mission site AI'),duty:T('기획·기관 조사·일정 제안','Planning, research, schedule proposals')},
      {agent:'church',label:T('교회 사이트 AI','Church site AI'),duty:T('예배·말씀·교육 연계','Worship, word & training')},
      {agent:'travel',label:T('여행정보 에이전트','Travel agent'),duty:T('항공·숙박·교통 검증','Verify flights, lodging, transport')},
      {agent:'finance',label:T('회계 에이전트','Finance agent'),duty:T('예산 비교·결산 검토','Budget & settlement review')},
      {agent:'community',label:T('소통 에이전트','Community agent'),duty:T('의견 요약·질문 분류','Summarize feedback, sort questions')},
      {agent:'safety',label:T('안전 에이전트','Safety agent'),duty:T('여행안전·준비사항 점검','Safety & readiness checks')},
      {agent:'content',label:T('콘텐츠 에이전트','Content agent'),duty:T('다국어 문서·보고서 작성','Multilingual documents & reports')}
    ],
    principle:T('AI의 조사·제안, 관리자 승인, 실제 실행 결과를 구분해 기록하며, AI 제안을 결정으로 자동 확정하지 않습니다.','AI research and proposals, admin approvals and real outcomes are recorded separately; AI never auto-confirms decisions.'),
    log:[{at:'2026-12-13',kind:'research',agent:'travel',note:T('무안공항 폐쇄·퀸비틀 운항 중단·뉴카멜리아 운항 사실 조사(출처 첨부)','Researched Muan closure, Queen Beetle suspension, New Camellia (sources attached)'),approved:false},{at:'2026-12-13',kind:'research',agent:'mission',note:T('현지 협력기관 7곳 초기 조사, 미검증 항목 확인필요 표시','Initial research on 7 partners; unverified items flagged'),approved:false}]
  }
});

export const MISSION_TRIP_SEEDS=Object.freeze({'2027-fukuoka':MISSION_TRIP_2027_FUKUOKA});
