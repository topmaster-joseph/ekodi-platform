// 2027 에코디 후쿠오카 선교여행 — 초기 제안값(issue #12047).
// 모든 값은 "기획안·의견수렴" 단계의 제안이며 확정 정보가 아니다.
// 운영 데이터의 정본은 Supabase activities.metadata.plan 이고, 이 파일은 (1) 마이그레이션 초기값,
// (2) 스키마 반영 전·DB 장애 시 공개 열람용 대체값으로만 쓴다. 개인정보·회계 원장은 넣지 않는다.
// 확인일: 2026-12-13, 여객선·섬 배편·연초 영업은 2026-12-30 (KST). 확인되지 않은 정보는 "확인필요"로 표시한다.

const T=(ko,en,ja)=>({ko,en:en||ko,ja:ja||en||ko});

export const MISSION_TRIP_2027_FUKUOKA=Object.freeze({
  schema:'ekodi-mission-trip/v1',
  basic:{
    slug:'2027-fukuoka',
    title:T('2027 에코디 후쿠오카 선교여행','EKODI Fukuoka Mission Trip 2027','2027 エコディ福岡宣教旅行'),
    organizer:T('에코디선교회 주관','Hosted by EKODI Mission','エコディ宣教会 主管'),
    theme:T('경계를 넘어, 복음으로 함께 살아가기','Across boundaries, living together by the gospel','境界を越えて、福音によって共に生きる'),
    verse:{ref:T('사도행전 1:8','Acts 1:8','使徒の働き 1:8'),
      text:T('오직 성령이 너희에게 임하시면 너희가 권능을 받고 예루살렘과 온 유대와 사마리아와 땅 끝까지 이르러 내 증인이 되리라 하시니라 (개역한글)','But you will receive power when the Holy Spirit has come upon you, and you will be my witnesses in Jerusalem and in all Judea and Samaria, and to the end of the earth. (paraphrase)','聖霊があなたがたの上に臨むとき、あなたがたは力を受けます。そして、エルサレム、ユダヤとサマリアの全土、さらに地の果てまで、わたしの証人となります。（要旨）')},
    country:'JP',city:T('후쿠오카','Fukuoka','福岡'),scope:'international',
    startDate:'2027-01-17',endDate:'2027-01-20',nights:3,days:4,
    dateLabel:T('2027년 1월 17일(주일)~20일(수) · 3박 4일','Sun 17 – Wed 20 January 2027 · 4 days, 3 nights','2027年1月17日(日)〜20日(水)・3泊4日'),
    capacity:7,departure:T('전남 무안군 청계면','Cheonggye-myeon, Muan-gun, Jeonnam','全羅南道 務安郡 清渓面'),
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
    audience:T('에코디선교회·에코디교회 성도와 동역자, 선교에 관심 있는 청년·유학생(7명, 남자 3명·여자 4명 기준)','Members and partners of EKODI Mission and Church, interested young adults and students (7 people, planned for 3 men and 4 women)','エコディ宣教会・教会の信徒と同労者、関心のある青年・留学生（7名、男性3名・女性4名で計画）'),
    effects:[T('일본 선교 현장에 대한 이해와 기도 제목 확보','Understanding of mission in Japan and concrete prayer needs'),T('현지 교회·기관과의 첫 협력 관계','First partnerships with local churches and organizations'),T('청계면 이주민·유학생 사역에 적용할 실천 과제','Practical ideas for ministry with migrants and students at home')],
    vision:T('1차 방문(2027) → 상호 방문·온라인 교류(2027~2028) → 유학생·청년 교환 프로그램과 공동 사역(2028 이후)을 단계적으로 검토합니다.','Visit (2027) → mutual visits and online exchange (2027–28) → student/youth exchange and joint ministry (2028+), step by step.','初回訪問(2027)→相互訪問・オンライン交流(2027〜28)→留学生・青年交流と共同の働き(2028〜)を段階的に検討します。'),
    history:[{date:'2026-12-13',note:T('초기 제안서 공개(기획안·의견수렴 단계)','Initial proposal published (draft, feedback stage)','初期提案書を公開（企画案・意見募集）')},{date:'2026-12-28',note:T('부산 출발 배편과 온천체험을 넣어 일정을 간단히 정리','Simplified plan with the Busan ferry and a hot spring','釜山発フェリーと温泉体験を加えて日程を整理')},{date:'2026-12-30',note:T('1월 17일(주일) 저녁 출발·20일(수) 저녁 도착으로 변경, 에코디선교회 주관, 지원금을 1인당 비용의 30%로 조정','Dates moved to 17–20 January; hosted by EKODI Mission; subsidy set to 30% of the cost per person','1月17日(日)夜出発・20日(水)夕方到着に変更、エコディ宣教会主管、補助を1人費用の30%に調整')},{date:'2026-12-30',note:T('1월 3일(주일) 저녁 출발·6일(수) 저녁 도착으로 변경, 추천 명소를 중심에 두고 해변과 섬을 추가','Dates moved to 3–6 January; built around the recommended places, with beaches and islands added','1月3日(日)夜出発・6日(水)夕方到着に変更、おすすめの場所を中心に海辺と島を追加')},{date:'2026-12-30',note:T('현지 이동을 전철과 지하철 1일 승차권 중심으로 바꾸고 교통비·입장료를 낮춤','Local travel by train and subway day pass; transport and admission costs lowered','現地移動を電車と地下鉄1日乗車券中心に変更し、交通費と入場料を削減')},{date:'2026-12-30',note:T('특가 승선권 기준으로 배편 비용을 낮추고 선교회 지원을 1인 비용의 10%로 조정','Ferry cost lowered to the special fare; mission subsidy set to 10%','フェリー費用を特価基準に下げ、宣教会の補助を1人費用の10%に調整')},{date:'2026-12-30',note:T('1월 17일(주일) 저녁 출발·20일(수) 저녁 도착으로 다시 변경','Dates moved back to 17–20 January','1月17日(日)夜出発・20日(水)夕方到着に再変更')},{date:'2027-01-01',note:T('일정은 그대로 두고 숙소·식비·국내 이동비를 줄여 1인 참가비를 45만 7천원으로 조정','Same dates; lodging, meals and domestic travel trimmed, fee now KRW 457,000','日程はそのまま、宿泊・食費・国内移動費を減らし参加費を45万7千ウォンに調整')},{date:'2027-01-01',note:T('인원을 7명(남자 3명·여자 4명) 기준으로 바꾸고 참가비를 46만 9천원으로 조정','Planned for 7 people (3 men, 4 women); fee now KRW 469,000','7名(男性3名・女性4名)の計画に変更し、参加費を46万9千ウォンに調整')}]
  },
  schedule:{
    note:T('모두 제안입니다. 의견을 받아 고칩니다. 유효한 여권이 있는지 먼저 확인하고, 배와 숙소를 서둘러 확보해야 합니다. 배 시각은 선사 공식 시간표(2026-12-30 확인), 육로 이동시간은 추정값입니다.','Everything here is a proposal and will change with your feedback. Check first that your passport is valid; the ship and rooms should be secured soon. Ship times follow the operator timetable (checked 30 Dec 2026); road times are estimates.','すべて提案です。ご意見をいただいて直します。まず旅券の有効期限を確認し、船と宿を早めに確保します。船の時刻は運航会社の時刻表(2026-12-30確認)、陸路の時間は推定です。'),
    route:[T('청계면','Cheonggye','清渓面'),T('부산항','Busan Port','釜山港'),T('배에서 1박','Night on board','船中泊'),T('후쿠오카 2박','2 nights in Fukuoka','福岡2泊'),T('부산항','Busan Port','釜山港'),T('청계면','Cheonggye','清渓面')],
    // 소유자가 보낸 여행 후기 사진의 장소(main)와 추천 해변·섬. 사진은 저작권이 있어 싣지 않는다.
    spots:[
      {key:'ainoshima',kind:'main',day:3,title:T('아이노시마(고양이섬)','Ainoshima, the cat island','相島(猫の島)'),note:T('신구항에서 배로 17분, 편도 480엔','17 min by boat from Shingu Port, ¥480 one way','新宮港から船で17分、片道480円'),url:'https://www.crossroadfukuoka.jp/spot/11453'},
      {key:'fukuoka-tower',kind:'main',day:2,title:T('후쿠오카 타워','Fukuoka Tower','福岡タワー'),note:T('해 질 녘 바다와 야경, 1일 승차권 할인 900엔','Sunset sea and city lights, ¥900 with the subway day pass','夕暮れの海と夜景、1日乗車券割引で900円'),url:'https://www.fukuokatower.co.jp/charge/'},
      {key:'canal-city',kind:'main',day:2,title:T('캐널시티 하카타 분수쇼','Canal City Hakata fountain show','キャナルシティ博多 噴水ショー'),note:T('겨울 조명과 함께, 무료','With winter lights, free','冬のイルミネーションとともに、無料'),url:'https://yokanavi.com/events/271700'},
      {key:'port-tower',kind:'main',day:2,title:T('하카타 포트타워','Hakata Port Tower','博多ポートタワー'),note:T('항구를 내려다보는 전망실, 무료','Observation room over the port, free','港を見渡す展望室、無料'),url:'https://yokanavi.com/spots/27014'},
      {key:'shin-shin',kind:'main',day:2,title:T('신신라멘 텐진 본점','Shin-Shin Ramen, Tenjin','博多らーめん ShinShin 天神本店'),note:T('하카타 돈코쓰 라멘, 11시 개점','Hakata tonkotsu ramen, opens 11:00','博多とんこつラーメン、11時開店'),url:'https://r.gnavi.co.jp/89edff9u0000/'},
      {key:'namiha',kind:'main',day:3,title:T('나미하노유 온천','Namiha-no-yu hot spring','みなと温泉 波葉の湯'),note:T('하카타 부두 옆 노천탕','Open-air bath by Hakata pier','博多ふ頭の露天風呂'),url:'https://namiha.jp/'},
      {key:'momochi',kind:'beach',day:2,title:T('모모치 해변','Momochi Beach','百道浜'),note:T('타워 바로 앞 백사장','White sand right by the tower','タワー前の白い砂浜'),url:'https://www.crossroadfukuoka.jp/kr/spot/12437'},
      {key:'futamigaura',kind:'beach',day:null,title:T('이토시마 후타미가우라','Futamigaura, Itoshima','糸島 二見ヶ浦'),note:T('부부바위와 석양, 하카타·텐진에서 버스','Twin rocks and sunset, by bus from Hakata or Tenjin','夫婦岩と夕日、博多・天神からバス'),url:'https://www.crossroadfukuoka.jp/kr/spot/12456'},
      {key:'nokonoshima',kind:'island',day:null,title:T('노코노시마','Nokonoshima','能古島'),note:T('메이노하마에서 배로 10분, 겨울꽃 공원','10 min by ferry from Meinohama, winter flower park','姪浜から船で10分、冬の花の公園'),url:'https://nokonoshima.com/access'},
      {key:'shikanoshima',kind:'island',day:null,title:T('시카노시마','Shikanoshima','志賀島'),note:T('하카타 부두에서 배로 30분, 바닷길 산책','30 min by ferry from Hakata pier, seaside walks','博多ふ頭から船で30分、海辺の散策'),url:'https://www.city.fukuoka.lg.jp/higashi/miryoku-ibento/courses01.html'}
    ],
    days:[
      {day:1,date:'2027-01-17',title:T('예배 후 바다를 건너다','After Sunday worship, crossing by ship','主日礼拝の後、船で海を渡る'),
        highlights:[T('13:00 청계면 출발','13:00 leave Cheonggye','13:00 清渓面 出発'),T('19:40 승선, 22:30 출항','19:40 board, 22:30 sail','19:40 乗船、22:30 出港')],stay:T('배 안','On board','船中'),items:[
        {id:'d1-depart',time:'13:00',title:T('주일예배·파송기도 후 출발','Leave after Sunday worship and sending prayer','主日礼拝・派遣の祈り後 出発'),place:T('에코디교회(청계면)','EKODI Church, Cheonggye'),lat:34.9196,lng:126.4410,status:'tbd',transit:T('승합차 한 대로 부산항까지 약 3시간 30분(추정)','About 3.5 h to Busan Port in one shared van (est.)','ワゴン車1台で釜山港まで約3時間半(推定)'),prep:T('여권, 여행자보험, 두꺼운 겉옷, 목도리와 핫팩','Passport, insurance, warm coat, scarf and hand warmers','旅券、旅行保険、厚手の上着、マフラーとカイロ')},
        {id:'d1-checkin',time:'17:00',title:T('부산항 승선 수속','Check-in at Busan Port','釜山港 乗船手続き'),place:T('부산항 국제여객터미널','Busan Port International Passenger Terminal','釜山港国際旅客ターミナル'),lat:35.1174,lng:129.0490,status:'tbd',url:'https://koreaferry.kr/schedule/',prep:T('수속은 16:30~19:00, 이후에는 탑승 불가','Check-in 16:30–19:00; late arrivals cannot board','手続きは16:30〜19:00、以降は乗船不可')},
        {id:'d1-board',time:'19:40',title:T('뉴카멜리아호 승선','Board the New Camellia','ニューかめりあ 乗船'),prep:T('승선 시간 19:40~20:00','Boarding 19:40–20:00','乗船時間 19:40〜20:00'),status:'tbd'},
        {id:'d1-worship',time:'20:30',title:T('선상 개회예배·오리엔테이션','Opening worship on board','船上 開会礼拝・オリエンテーション'),place:T('뉴카멜리아호 선내(모임 공간 확인필요)','On board New Camellia (meeting space to be checked)','ニューかめりあ船内(集会場所は要確認)'),status:'tbd'},
        {id:'d1-sail',time:'22:30',title:T('부산항 출항','Sail from Busan','釜山港 出港'),place:T('선내 1박(2등 다인실, 좌식)','Night on board (2nd class shared room, floor mats)','船中泊(2等大部屋・座敷)'),status:'tbd'}
      ]},
      {day:2,date:'2027-01-18',title:T('항구에서 해변까지, 도시를 품다','From the port to the beach','港から海辺まで、街を抱いて'),
        highlights:[T('포트타워, 신신라멘, 한인교회','Port Tower, Shin-Shin Ramen, Korean church','ポートタワー、ShinShin、韓国人教会'),T('모모치 해변, 후쿠오카 타워, 캐널시티 분수쇼','Momochi Beach, Fukuoka Tower, Canal City fountains','百道浜、福岡タワー、キャナルシティ噴水')],stay:T('후쿠오카','Fukuoka','福岡'),items:[
        {id:'d2-arrive',time:'07:30',title:T('하카타항 입국','Arrive at Hakata Port','博多港 入国'),place:T('하카타항 국제터미널','Hakata Port International Terminal','博多港国際ターミナル'),lat:33.6082,lng:130.4000,status:'tbd'},
        {id:'d2-devotion',time:'08:30',title:T('아침 식사·묵상, 짐 맡기기','Breakfast, devotion, drop bags','朝食・黙想・荷物預け'),place:T('하카타역 주변','Near Hakata Station','博多駅周辺'),lat:33.5902,lng:130.4207,status:'tbd',transit:T('하카타항에서 하카타역까지 버스 260엔(이 구간은 전철이 없음), 역에서 지하철 1일 승차권 640엔 구입','Bus from the port to Hakata Station, ¥260 (no train on this stretch); buy the ¥640 one-day subway pass there','博多港から博多駅までバス260円(この区間は電車なし)、駅で地下鉄1日乗車券640円を購入')},
        {id:'d2-porttower',time:'10:00',title:T('하카타 포트타워에서 도시를 위한 기도','Pray for the city from Hakata Port Tower','博多ポートタワーで街のために祈る'),place:T('하카타 포트타워','Hakata Port Tower','博多ポートタワー'),status:'tbd',transit:T('지하철 고후쿠마치역에서 걸어서 약 20분(추정)','Subway to Gofukumachi, then about 20 min on foot (est.)','地下鉄 呉服町駅から徒歩約20分(推定)'),cost:0,url:'https://yokanavi.com/spots/27014',prep:T('입장 무료, 10:00~20:00. 수요일은 휴관이라 월요일에 방문','Free, 10:00–20:00. Closed on Wednesdays, so we go on Monday','入場無料、10:00〜20:00。水曜は休館のため月曜に訪問')},
        {id:'d2-lunch',time:'11:15',title:T('점심: 신신라멘','Lunch: Shin-Shin Ramen','昼食：ShinShinらーめん'),place:T('신신라멘 텐진 본점','Shin-Shin Ramen, Tenjin main shop','博多らーめん ShinShin 天神本店'),lat:33.5926,lng:130.3968,status:'tbd',transit:T('지하철 고후쿠마치역에서 덴진역으로','Subway from Gofukumachi to Tenjin','地下鉄 呉服町駅から天神駅へ'),url:'https://r.gnavi.co.jp/89edff9u0000/',prep:T('11시 개점, 줄이 길어 둘셋씩 나누어 앉을 수 있음','Opens 11:00; expect a queue and split seating','11時開店、行列のため分かれて着席の場合あり')},
        {id:'d2-korean-church',time:'13:30',title:T('현지 한인교회 방문·목회자 간담회','Visit a Korean church, meet pastors','現地韓国人教会 訪問・牧会者懇談'),place:T('후보: 후쿠오카비전처치 / 재일대한기독교회 후쿠오카교회','Candidates: Fukuoka Vision Church / KCCJ Fukuoka Church'),lat:33.5915,lng:130.4150,status:'tbd',transit:T('지하철 덴진역에서 하카타역으로','Subway from Tenjin to Hakata','地下鉄 天神駅から博多駅へ'),partner:'fukuoka-vision-church',prep:T('방문 승낙 전까지 확정 아님','Not final until the church agrees')},
        {id:'d2-momochi',time:'16:00',title:T('모모치 해변 기도산책','Prayer walk on Momochi Beach','百道浜 祈りの散歩'),place:T('시사이드 모모치 해변공원','Seaside Momochi Beach Park','シーサイドももち海浜公園'),status:'tbd',cost:0,url:'https://www.crossroadfukuoka.jp/kr/spot/12437',transit:T('지하철 니시진역에서 걸어서 약 25분','Subway to Nishijin, then about 25 min on foot','地下鉄 西新駅から徒歩約25分'),prep:T('비나 강한 바람이면 실내 나눔으로 변경','Moves indoors in rain or strong wind','雨や強風の場合は室内の分かち合いに変更')},
        {id:'d2-fukuokatower',time:'17:00',title:T('후쿠오카 타워에서 석양과 야경','Sunset and city lights from Fukuoka Tower','福岡タワーの夕日と夜景'),place:T('후쿠오카 타워','Fukuoka Tower','福岡タワー'),status:'tbd',url:'https://www.fukuokatower.co.jp/charge/',prep:T('지하철 1일 승차권을 보이면 어른 1,000엔에서 900엔. 09:30~22:00. 바닷바람에 대비해 따뜻하게','Show the subway day pass: adults ¥900 instead of ¥1,000. 9:30–22:00. Dress warmly for the sea wind','地下鉄1日乗車券の提示で大人1,000円が900円。9:30〜22:00。海風に備えて暖かく')},
        {id:'d2-canalcity',time:'19:30',title:T('캐널시티 분수쇼, 저녁 식탁과 하루 나눔','Canal City fountain show, dinner and sharing','キャナルシティ噴水ショー、夕食と一日の分かち合い'),place:T('캐널시티 하카타','Canal City Hakata','キャナルシティ博多'),status:'tbd',transit:T('지하철 구시다진자마에역 근처, 1일 승차권으로 이동','Near Kushida Shrine Station, on the day pass','地下鉄 櫛田神社前駅近く、1日乗車券で移動'),cost:0,url:'https://yokanavi.com/events/271700',prep:T('겨울 조명은 2월 28일까지. 분수쇼는 22시까지 무료','Winter lights until 28 February. Fountain shows free until 22:00','イルミネーションは2月28日まで。噴水ショーは22時まで無料')}
      ]},
      {day:3,date:'2027-01-19',title:T('섬을 걷고, 온천에서 쉬다','Walking an island, resting at a hot spring','島を歩き、温泉で休む'),
        highlights:[T('아이노시마(고양이섬) 산책','Ainoshima, the cat island','相島(猫の島) 散策'),T('나미하노유 온천, 일본교회 방문','Namiha-no-yu hot spring, Japanese church','波葉の湯、日本の教会 訪問')],stay:T('후쿠오카','Fukuoka','福岡'),items:[
        {id:'d3-devotion',time:'07:00',title:T('아침 묵상 후 신구항으로','Morning devotion, then to Shingu Port','朝の黙想の後、新宮港へ'),status:'tbd',transit:T('지하철(1일 승차권 640엔)로 가이즈카역, 니시테쓰 전철(360엔)로 갈아타 신구역. 08:45 마을버스 100엔, 신구항 08:57 도착','Subway (¥640 day pass) to Kaizuka, change to the Nishitetsu train (¥360) to Shingu. Community bus 08:45, ¥100, Shingu Port 08:57','地下鉄(1日乗車券640円)で貝塚駅、西鉄(360円)に乗り換え新宮駅。8:45のコミュニティバス100円、新宮港 8:57着'),prep:T('섬에 식당이 적으니 도시락과 물을 준비','Few places to eat on the island; bring lunch and water','島は食事処が少ないため弁当と水を用意')},
        {id:'d3-ainoshima',time:'09:20',title:T('아이노시마로: 섬 산책과 기도','To Ainoshima: island walk and prayer','相島へ：島の散策と祈り'),place:T('아이노시마(신구초)','Ainoshima, Shingu','相島(新宮町)'),status:'tbd',url:'https://www.crossroadfukuoka.jp/spot/11453',transit:T('배로 17분, 편도 480엔','17 min by boat, ¥480 one way','船で17分、片道480円'),prep:T('파도로 결항할 수 있어 아침에 확인하고, 결항하면 노코노시마나 다자이후로 변경. 고양이에게 먹이를 주지 않기','May be cancelled in rough seas; check that morning. If cancelled, go to Nokonoshima or Dazaifu. Please do not feed the cats','波で欠航の場合あり、当日朝に確認。欠航時は能古島または太宰府へ変更。猫に餌を与えない')},
        {id:'d3-return',time:'13:50',title:T('섬에서 나오는 배','Boat back from the island','島からの帰りの船'),status:'tbd',transit:T('신구항 14:07 도착, 14:25 마을버스로 신구역, 전철과 지하철로 고후쿠마치역','Shingu Port 14:07, community bus 14:25 to Shingu Station, then train and subway to Gofukumachi','新宮港 14:07着、14:25発コミュニティバスで新宮駅、電車と地下鉄で呉服町駅へ')},
        {id:'d3-onsen',time:'16:00',title:T('나미하노유 온천체험','Namiha-no-yu hot spring','波葉の湯 温泉体験'),place:T('미나토온천 나미하노유(하카타 부두)','Minato Onsen Namiha-no-yu, Hakata pier','みなと温泉 波葉の湯(博多ふ頭)'),status:'tbd',transit:T('지하철 고후쿠마치역에서 걸어서 약 20분(추정)','About 20 min on foot from Gofukumachi Station (est.)','地下鉄 呉服町駅から徒歩約20分(推定)'),url:'https://namiha.jp/faq',prep:T('평일 어른 1,100엔. 수건 지참, 참여는 자유. 문신이 있으면 입장 불가. 단체는 받지 않는다는 안내가 있어 7명 이용은 먼저 전화로 확인(092-271-4126)하고, 안 되면 후쓰카이치 온천으로 변경','Adults ¥1,100 on weekdays. Bring a towel; optional. No entry with tattoos. Groups are reportedly not accepted, so we call first (092-271-4126) and use Futsukaichi hot spring if needed','平日大人1,100円。タオル持参、参加は自由。タトゥーのある方は入館不可。団体は不可との案内があるため7名の利用は事前に電話で確認(092-271-4126)し、不可なら二日市温泉へ変更')},
        {id:'d3-japanese-church',time:'19:00',title:T('일본 현지 교회 방문·함께 기도','Visit a Japanese church and pray together','日本の教会 訪問・共に祈る'),place:T('후보: 후쿠오카성서교회(사와라구)','Candidate: Fukuoka Bible Church (Sawara-ku)'),lat:33.5495,lng:130.3640,status:'tbd',transit:T('지하철 1일 승차권으로 이동, 가까운 역은 확인필요','On the subway day pass; nearest station to be checked','地下鉄1日乗車券で移動、最寄り駅は要確認'),partner:'fukuoka-bible-church',prep:T('방문 승낙·위치 확인필요','Consent and location need verification')}
      ]},
      {day:4,date:'2027-01-20',title:T('다시 삶의 자리로','Back to our places','再び生活の場へ'),
        highlights:[T('12:30 하카타항 출항','12:30 sail from Hakata','12:30 博多港 出港'),T('18:30 부산항 도착','18:30 arrive in Busan','18:30 釜山港 到着')],items:[
        {id:'d4-sending',time:'08:00',title:T('아침 묵상·파송예배','Devotion & sending worship','朝の黙想・派遣礼拝'),status:'tbd'},
        {id:'d4-checkin',time:'10:30',title:T('하카타항 승선 수속','Check-in at Hakata Port','博多港 乗船手続き'),place:T('하카타항 국제터미널','Hakata Port International Terminal','博多港国際ターミナル'),lat:33.6082,lng:130.4000,status:'tbd',transit:T('하카타역에서 버스 260엔','Bus from Hakata Station, ¥260','博多駅からバス260円'),url:'https://koreaferry.kr/schedule/',prep:T('수속 10:30~11:30','Check-in 10:30–11:30','手続き10:30〜11:30')},
        {id:'d4-sail',time:'12:30',title:T('출항, 선상 평가와 일본 선교 비전 나눔','Sail; review and vision sharing on board','出港・船上で振り返りとビジョンの分かち合い'),status:'tbd'},
        {id:'d4-busan',time:'18:30',title:T('부산항 도착','Arrive in Busan','釜山港 到着'),place:T('부산항 국제여객터미널','Busan Port International Passenger Terminal','釜山港国際旅客ターミナル'),status:'tbd'},
        {id:'d4-return',time:'23:30',title:T('청계면 도착(추정)','Back in Cheonggye (est.)','清渓面 到着(推定)'),transit:T('입국 수속·저녁 식사 후 차량 약 3시간 30분','After immigration and dinner, about 3.5 h by car','入国手続き・夕食後、車で約3時間半'),status:'tbd'}
      ]}
    ]
  },
  transport:{
    checkedAt:'2026-12-13',
    note:T('추정 정보와 실시간 견적은 구분해 표시합니다. 실시간 견적은 아직 받지 않았습니다.','Estimates and live quotes are shown separately. No live quotes yet.','推定情報と見積もりは区別して表示します。見積もりは未取得です。'),
    options:[
      {key:'ferry',mode:'sea',title:T('부산항~하카타항 여객선 · 현재안','Busan–Hakata ferry · current plan','釜山〜博多 フェリー・現在の案'),status:'estimate',
        fact:T('뉴카멜리아호: 부산 22:30 출항→다음 날 07:30 도착, 하카타 12:30 출항→18:30 도착. 2027년 1월은 휴항일이 없습니다(선사 공식 시간표, 2026-12-30 확인). 예약할 때 다시 확인합니다. 단체 요금과 잔여 좌석은 확인필요. 고려훼리 1688-7447(12/30~31 상담 휴무).','New Camellia: Busan 22:30 → 07:30 next day; Hakata 12:30 → 18:30. No cancelled days in January 2027 (operator timetable, checked 30 Dec 2026); re-check when booking. Group fare and seats need verification.','ニューかめりあ：釜山22:30発→翌07:30着、博多12:30発→18:30着。2027年1月は運休日なし（運航会社時刻表、2026-12-30確認）。予約時に再確認。団体料金と空席は要確認。'),
        domestic:T('청계면→부산항 차량 약 3시간 30분(추정)','Cheonggye → Busan Port ~3.5 h by car (est.)'),
        sources:[{title:'고려훼리 운항 스케줄',url:'https://koreaferry.kr/schedule/'}]},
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
      {key:'local',mode:'local',title:T('일본 현지 대중교통·단체 차량','Local transit & group vehicle','現地公共交通・団体車両'),status:'estimate',
        fact:T('후쿠오카 시내는 지하철·니시테쓰 전철·버스로 이동 가능. 7명 단체 차량 견적은 확인필요.','Subway, Nishitetsu trains and buses cover the city. Group charter quotes need verification.')}
    ],
    durationAlternatives:[
      {key:'2n3d',label:T('2박 3일','3 days / 2 nights','2泊3日'),note:T('비용 절감, 기관 방문 축소','Cheaper, fewer visits')},
      {key:'3n4d',label:T('3박 4일(현재안)','4 days / 3 nights (current)','3泊4日（現案）'),note:T('배에서 1박 + 후쿠오카 2박','One night on board + two in Fukuoka','船中1泊＋福岡2泊')},
      {key:'4n5d',label:T('4박 5일','5 days / 4 nights','4泊5日'),note:T('후쿠오카 3박, 방문·쉼에 여유','Three nights in Fukuoka, more slack','福岡3泊、ゆとりある日程')}
    ]
  },
  lodging:{
    checkedAt:'',
    note:T('숙소 후보는 공식 예약 링크·1인당 가격·조식·취소조건·가격 확인 일시와 함께 관리자가 등록합니다. 현재 검증된 후보는 없습니다.','Lodging candidates will be added with official links, price, breakfast, cancellation terms and check time. None verified yet.','宿泊候補は公式予約リンク・価格・確認日時とともに登録します。現在は未登録です。'),
    criteria:[T('하카타역 또는 덴진 도보권','Walking distance to Hakata or Tenjin'),T('여럿이 쓰는 방 기준 1인 1박 3만원 이내 목표, 남녀 방 구분','Target ≤ KRW 30,000 per person per night (shared rooms, separate for men and women)'),T('단체 예약·회의 공간 가능 여부','Group booking and meeting space'),T('무료 취소 기한','Free-cancellation deadline')],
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
    currency:'KRW',people:7,subsidyRate:10,subsidyPerPerson:52000,subsidyStatus:'proposed',feeStatus:'proposed',
    fx:{krwPer100Jpy:820,source:T('언론 보도 원/엔 재정환율(100엔당 약 817~829원, 2026년 12월 초) 기준 계획용 가정값','Planning assumption from reported KRW/JPY cross rate (~817–829 per 100 JPY, early Dec 2026)'),checkedAt:'2026-12-13',url:'https://www.koreancenter.or.kr/news/articleView.html?idxno=1450612'},
    items:[
      {key:'ferry',label:T('왕복 배편(2등 다인실)','Round-trip ferry (2nd class shared room, surcharges & taxes)','往復フェリー（2等大部屋・燃油と税込）'),kind:'per_person',amount:225000,note:T('특가 7만 9천원(2026-12-30 화면)을 편도로 보고 왕복 15만 8천원에 유류할증료·터미널 이용료·출국세 약 6만 7천원(2026년 10~12월 기준)을 더함. 특가의 편도·왕복 구분, 1월 17일·20일 적용과 추가요금, 잔여 좌석은 확인필요. 2027-01-01에 본 일본만 요금표에는 1월 17일 출발이 없었음. 선사 정가는 편도 15만원','Special fare KRW 79,000 (seen 30 Dec 2026) taken as one way: KRW 158,000 return plus about KRW 67,000 fuel surcharge, terminal fees and departure tax (Oct–Dec 2026). Whether it is one way or return, whether it applies on 17 and 20 January, extra charges and seats need checking. The Ilbonman fare table seen on 1 Jan 2027 had no 17 January departure. Operator list fare is KRW 150,000 one way','特価79,000ウォン(2026-12-30確認)を片道とみて往復158,000ウォン、燃油・ターミナル料・出国税約67,000ウォン(2026年10〜12月)を加算。片道か往復か、1月17日・20日の適用と追加料金、空席は要確認。2027-01-01に確認した料金表に1月17日発はなし。運航会社の定価は片道150,000ウォン')},
      {key:'lodging',label:T('숙박비(2박, 다인실)','Lodging (2 nights in Fukuoka, shared rooms)','宿泊費（福岡2泊・相部屋）'),kind:'per_person',amount:60000,note:T('게스트하우스 다인실 1인 1박 3만원 기준. 남자 3명과 여자 4명이 방을 따로 씀. 1월 요금과 빈방은 확인필요','Guesthouse shared rooms at KRW 30,000 per person per night, one room for 3 men and one for 4 women. January rates and vacancies need checking','ゲストハウス相部屋1人1泊3万ウォン基準。男性3名と女性4名は別室。1月の料金と空室は要確認')},
      {key:'meals',label:T('식비','Meals','食費'),kind:'per_person',amount:70000,note:T('7,000원 × 10식. 편의점과 마트를 함께 이용','KRW 7,000 × 10 meals, partly from convenience stores and supermarkets','7,000ウォン×10食。コンビニとスーパーも利用')},
      {key:'domestic',label:T('국내 이동비','Domestic travel (Korea)','国内移動費'),kind:'per_person',amount:43000,note:T('승합차 한 대의 유류비·통행료·주차비 약 30만원을 7명이 나눈 어림값','Estimate: about KRW 300,000 for fuel, tolls and parking of one van, shared by 7','ワゴン車1台の燃料・通行料・駐車料約30万ウォンを7名で分けた概算')},
      {key:'local',label:T('일본 현지 교통비','Local transport (Japan)','現地交通費'),kind:'per_person',amount:31000,note:T('3,680엔 = 지하철 1일 승차권 640엔 × 2일, 니시테쓰 전철 왕복 720엔, 마을버스 왕복 200엔, 아이노시마 배 왕복 960엔, 항구 버스 왕복 520엔','¥3,680 = subway day pass ¥640 × 2, Nishitetsu train return ¥720, community bus return ¥200, Ainoshima boat return ¥960, port bus return ¥520','3,680円 = 地下鉄1日乗車券640円×2日、西鉄往復720円、コミュニティバス往復200円、相島渡船往復960円、港バス往復520円')},
      {key:'insurance',label:T('여행자보험','Travel insurance','旅行保険'),kind:'per_person',amount:10000},
      {key:'fellowship',label:T('선교후원 및 교제비','Mission gifts & fellowship','宣教献金・交わり費'),kind:'per_person',amount:35000},
      {key:'admission',label:T('입장료·온천체험','Admissions & hot spring','入場料・温泉体験'),kind:'per_person',amount:17000,note:T('2,000엔 = 후쿠오카 타워 900엔(1일 승차권 할인), 나미하노유 평일 1,100엔. 포트타워·해변·분수쇼는 무료','¥2,000 = Fukuoka Tower ¥900 (day pass discount), Namiha-no-yu ¥1,100 on weekdays. Port Tower, beach and fountain show are free')},
      {key:'reserve',label:T('예비비','Reserve','予備費'),kind:'per_person',amount:30000}
    ],
    publicSummary:{income:null,expense:null,note:T('입금·지출은 회계 담당자 확인 후 총액만 공개합니다.','Only verified totals are published.')}
  },
  polls:[
    {key:'course',quick:true,title:T('전체 일정','Overall plan','全体の日程'),options:[{key:'good',label:T('좋아요','Good','良い')},{key:'more_visits',label:T('방문을 더','More visits','訪問を増やす')},{key:'more_rest',label:T('여유를 더','More rest','ゆとりを増やす')}]},
    {key:'sea',quick:true,title:T('바다 나들이','A day by the sea','海の一日'),options:[{key:'ainoshima',label:T('아이노시마(현재안)','Ainoshima (current)','相島（現在の案）')},{key:'nokonoshima',label:T('노코노시마','Nokonoshima','能古島')},{key:'itoshima',label:T('이토시마 해변','Itoshima beach','糸島の海辺')}]},
    {key:'onsen',quick:true,title:T('온천체험','Hot spring','温泉体験'),options:[{key:'join',label:T('참여할게요','I’ll join','参加する')},{key:'rest',label:T('쉬고 있을게요','I’ll rest','休んで待つ')},{key:'other',label:T('다른 활동이 좋아요','Something else','別の活動が良い')}]},
    {key:'ferry',title:T('부산에서 배로 이동','By ship from Busan','釜山から船で移動'),options:[{key:'good',label:T('좋아요','Good','良い')},{key:'flight',label:T('비행기가 좋아요','Prefer flying','飛行機が良い')},{key:'any',label:T('상관없어요','Either is fine','どちらでも')}]},
    {key:'dates',title:T('출발일 선호','Preferred dates','希望出発日'),options:[{key:'0117',label:T('1월 17일(주일) 저녁(현재안)','Sun 17 Jan evening (current)','1月17日(日)夜(現在の案)')},{key:'0124',label:T('1월 24일(주일) 저녁','Sun 24 Jan evening','1月24日(日)夜')},{key:'later',label:T('다른 날짜','Another date','別の日程')}]},
    {key:'fee',title:T('참가비 46만 9천원(제안) 적정성','Is the proposed KRW 469,000 fee fair?','参加費46万9千ウォン（案）は適正？'),options:[{key:'ok',label:T('적정하다','Fair')},{key:'high',label:T('조금 부담된다','A bit high')},{key:'too_high',label:T('지원 확대가 필요하다','Needs more support')}]},
    {key:'partners',title:T('방문 희망기관(복수 선택)','Which visits matter most? (multi)','訪問希望先（複数）'),multi:true,options:[{key:'korean_church',label:T('재일한인교회','Korean-Japanese church')},{key:'japanese_church',label:T('일본 현지 교회','Japanese church')},{key:'intl_church',label:T('국제교회','International church')},{key:'student_support',label:T('유학생 지원기관','Student support')},{key:'community',label:T('지역사회·사회적경제','Community & social economy')}]},
    {key:'activities',title:T('희망 선교활동(복수 선택)','Preferred activities (multi)','希望する活動（複数）'),multi:true,options:[{key:'worship',label:T('연합예배·찬양','Joint worship')},{key:'prayer_walk',label:T('기도산책','Prayer walk')},{key:'table',label:T('유학생과 한 식탁','Meal with students')},{key:'seminar',label:T('선교 세미나','Mission seminar')},{key:'service',label:T('지역 봉사','Local service')}]}
  ],
  prep:{
    tasks:[
      {key:'plan',title:T('기본계획 수립 및 협력기관 조사','Base plan & partner research'),start:'2026-12-12',due:'2026-12-30',status:'in_progress',priority:'high',owner:T('선교여행 담당','Coordinator')},
      {key:'survey',title:T('참가 의향 및 의견수렴','Interest survey & feedback'),start:'2026-12-17',due:'2027-01-03',status:'in_progress',priority:'high'},
      {key:'booking',title:T('예약 및 협력기관 확정 추진','Bookings & partner confirmation'),start:'2026-12-30',due:'2027-01-05',status:'todo',priority:'high'},
      {key:'passport',title:T('참가자 여권·보험 확인','Check passports and insurance'),start:'2026-12-30',due:'2027-01-03',status:'todo',priority:'high'},
      {key:'edu1',title:T('선교교육 및 역할분담','Mission training & roles'),start:'2027-01-10',due:'2027-01-10',status:'todo',priority:'medium'},
      {key:'sending',title:T('파송예배','Sending worship'),start:'2027-01-17',due:'2027-01-17',status:'todo',priority:'medium'},
      {key:'trip',title:T('선교여행','Mission trip'),start:'2027-01-17',due:'2027-01-20',status:'todo',priority:'high'},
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
    daily:[{date:'2027-01-17',ref:'사도행전 1:8'},{date:'2027-01-18',ref:'레위기 25:10'},{date:'2027-01-19',ref:'에베소서 2:19-22'},{date:'2027-01-20',ref:'마태복음 28:19-20'}],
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
