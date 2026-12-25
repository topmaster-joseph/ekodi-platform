// TOSS-MERCHANT-REVIEW-001: The registered public EKODIBIZ homepage must expose
// the verified customer telephone in every localized legal footer before re-review.
// EKODIBIZ is a public same-origin landing page. The central identity service
// persists its own session; this page never consumes the extra one-use proof.
// Remove that proof from the address before public rendering, without disturbing
// ordinary #business/<area> links or the selected ?business= return route.
function discardUnusedAuthProof(){
  try{
    const fragment=new URLSearchParams(location.hash.replace(/^#/,'')); 
    if(fragment.has('ekodi_token'))history.replaceState(null,document.title,location.pathname+location.search);
  }catch{}
}
discardUnusedAuthProof();

const TEXT={
  'ko-KR':{
    title:'에코디비즈 | EKODIBIZ',description:'에코디비즈는 프로그램 개발, 태양광, 쇼핑몰, 컨설팅, 무역, 도서출판, AI·디지털 운영을 연결하는 비즈니스 파트너입니다.',
    brandHome:'에코디비즈 첫 화면으로 이동',navLabel:'주요 메뉴',navBusiness:'사업분야',languageLabel:'언어',languageSelect:'언어 선택',
    heroTitle:'가치를 발견하고,<br><span>실행 가능한 사업으로.</span>',heroLead:'에코디비즈는 기술과 사업 운영을 연결해 사람과 조직의 가능성이 실제 성과로 이어지도록 돕습니다.',missionLabel:'우리가 존재하는 이유',missionStatement:'우리는 필요한 사업의 길을 함께 찾아 사람과 현장과 기술을 정직하게 연결하고, 그 성과가 지역으로 돌아가게 한다.',inquiry:'사업 문의',
    businessTitle:'필요한 기술보다,<br>필요한 결과에서 시작합니다.',viewDetail:'자세히 보기',
    businessHomepage:'홈페이지 제작·구독 안내',businessHomepageSummary:'개인·기관·단체의 홈페이지를 제작비 0원, 월 9,900원부터 시작합니다.',
    businessSoftware:'프로그램 개발',businessSoftwareSummary:'웹·앱·업무 시스템을 실제 운영 흐름에 맞게 설계하고 구축합니다.',
    businessSolar:'태양광',businessSolarSummary:'사업성 검토부터 파트너 연결과 운영 정보까지 태양광 사업의 실행을 돕습니다.',
    businessMall:'쇼핑몰',businessMallSummary:'상품 발견, 판매 접점, 제휴와 운영을 연결해 지속 가능한 커머스 흐름을 만듭니다.',
    businessConsulting:'컨설팅',businessConsultingSummary:'문제 진단에서 실행 계획, 성과 점검까지 사업의 다음 행동을 함께 설계합니다.',
    businessTrade:'무역',businessTradeSummary:'기술·공급망·시장을 신뢰로 연결하며 글로벌 B2B 거래와 파트너십을 지원합니다.',
    businessPublishing:'도서출판',businessPublishingSummary:'기획·편집·전자책·유통을 연결해 지식과 콘텐츠가 독자에게 닿도록 돕습니다.',
    businessAiOps:'AI · 디지털 운영',businessAiOpsSummary:'업무·고객·콘텐츠·데이터를 연결해 반복 가능한 디지털 운영 흐름을 설계합니다.',
    businessMarketing:'마케팅 · 커머스',businessMarketingSummary:'브랜드 메시지부터 콘텐츠와 판매 접점까지 하나의 성장 흐름으로 연결합니다.',
    principleTitle:'공개 정보는 선명하게.<br>협업은 필요한 자리에서 깊게.',principleBody:'사업분야를 선택하면 상세 정보와 해당 분야 관계자 업무공간을 확인할 수 있습니다.',
    backToBusiness:'← 사업분야 전체 보기',areaInquiry:'이 분야 사업 문의',partnerLogin:'관계자 로그인',partnerLoginNote:'이 분야의 협력 파트너는 관계자 로그인으로 업무공간을 이용할 수 있습니다.',
    detailStep1:'현황과 목표를 함께 확인합니다.',detailStep2:'실행 가능한 구조와 다음 행동을 설계합니다.',detailStep3:'운영 결과를 확인하고 필요한 개선을 이어갑니다.',
    photoNote:'사진은 이해를 돕기 위한 AI 연출 이미지입니다.',navHomepage:'홈페이지 구독',navAgency:'AI 구매·결제 위탁',navUniversity:'대학 계약조회',heroAgency:'AI 서비스 구매·결제 위탁신청',serviceTag:'바로 이용',businessPrint:'에코디인쇄',businessPrintSummary:'명함·현수막·전단지·포스터의 시안을 만들고 인쇄 견적까지 확인합니다.',
    merchantName:'30일 자동홍보팩',
    merchantStatus:'상담·견적 후 계약',
    merchantIntro:'사업자를 위한 에코디비즈의 홍보·마케팅 지원 용역입니다. 상담과 견적을 거쳐 계약한 뒤 진행합니다.',
    merchantScope:'서비스 내용',
    merchantScopeBody:'사업·고객 현황 진단, 30일 홍보 캘린더 구성, 채널별 콘텐츠 초안, 랜딩페이지 메시지와 성과 측정 지표 제안',
    merchantForm:'제공 형태',
    merchantFormBody:'상담 및 협의 후 전자문서·디지털 결과물로 제공합니다. 고객별 작업 범위와 전달 방법은 견적서·계약서에 명시합니다.',
    merchantPeriod:'서비스 제공 기간',
    merchantPeriodBody:'‘30일’은 홍보 계획안의 대상 기간입니다. 실제 용역 착수일, 수행 기간, 결과물 인도 일정은 계약 체결 전에 개별 견적서·계약서에서 확정하여 안내합니다.',
    merchantPrice:'이용요금·결제',
    merchantPriceBody:'현재 가격 미확정·개별 견적 방식입니다. 이 페이지에서는 주문·카드결제를 받지 않으며, 요금은 견적서로 안내합니다.',
    merchantRefund:'취소·환불',
    merchantRefundBody:'개별 계약 조건과 관계 법령에 따라 처리하며, 법령상 소비자 권리는 제한하지 않습니다. <a href="https://ekodi.kr/ekodibiz/refund">에코디비즈 환불정책 보기</a>',
    merchantSeller:'판매주체 구분',
    merchantSellerBody:'이 안내는 에코디비즈가 직접 제공하는 무형 용역에 한합니다. 실물상품·외부 판매자·제휴상품은 여기에서 결제하지 않으며, 판매주체와 결제계약을 별도로 확인합니다.',
    merchantInquiry:'서비스 견적 문의',
    merchantNote:'결제 전에 서비스 내용·기간·요금·환불조건을 서면으로 확정합니다.',
    footerTagline:'Turn value into a business.',privacy:'개인정보처리방침',terms:'이용약관',refund:'환불정책',footerNavLabel:'푸터 메뉴',generalSubject:'에코디비즈 사업 문의',
    footerCompany:'<span>에코디비즈 · 정찬균</span><span>사업자등록번호 213-13-01959</span><span class="fb">통신판매업신고 2023-전남무안-0153</span><br><span class="fa">전남광주통합특별시 무안군 청계면 백련동1길 17-4, 건물 1층</span><br><span><a id="footerEmail">joseph@ekodibiz.kr</a></span><span><a href="tel:+821035018542">010-3501-8542</a></span>'
  },  en:{
    title:'EKODIBIZ | Business in Action',description:'EKODIBIZ connects software development, solar energy, commerce, consulting, global trade, publishing and AI-powered digital operations.',
    brandHome:'Go to the EKODIBIZ home page',navLabel:'Main navigation',navBusiness:'Business Areas',languageLabel:'Language',languageSelect:'Select language',
    heroTitle:'Discover value.<br><span>Turn it into a business that works.</span>',heroLead:'EKODIBIZ connects technology with business operations so promising ideas for people and organizations can become measurable outcomes.',missionLabel:'Why we are here',missionStatement:'We connect people, real work and technology with integrity so that business progress creates lasting value for the communities it serves.',inquiry:'Business Inquiry',
    businessTitle:'We start with the outcome,<br>not with the technology.',viewDetail:'View details',
    businessHomepage:'Website subscriptions',businessHomepageSummary:'Websites for individuals, institutions and groups, from KRW 9,900 per month with no setup fee.',
    businessSoftware:'Software Development',businessSoftwareSummary:'We design and build web, app and operational systems around real workflows.',
    businessSolar:'Solar Energy',businessSolarSummary:'We support solar projects from feasibility review to partner connection and operational information.',
    businessMall:'Commerce',businessMallSummary:'We connect product discovery, sales touchpoints, affiliates and operations into a sustainable commerce flow.',
    businessConsulting:'Consulting',businessConsultingSummary:'From diagnosis to action plans and outcome reviews, we design the next move with you.',
    businessTrade:'Global Trade',businessTradeSummary:'We connect technology, supply chains and markets through trusted global B2B trade and partnerships.',
    businessPublishing:'Publishing',businessPublishingSummary:'We connect planning, editing, ebooks and distribution so knowledge and content reach readers.',
    businessAiOps:'AI · Digital Operations',businessAiOpsSummary:'We connect work, customers, content and data into repeatable digital operations.',
    businessMarketing:'Marketing · Commerce',businessMarketingSummary:'We connect brand messaging, content and sales touchpoints into one growth flow.',
    principleTitle:'Keep public information clear.<br>Go deeper where collaboration begins.',principleBody:'Choose a business area to see its details and the workspace for authorized partners in that field.',
    backToBusiness:'← View all business areas',areaInquiry:'Inquire about this area',partnerLogin:'Partner Sign In',partnerLoginNote:'Authorized partners in this area can sign in to use their workspace.',
    detailStep1:'We clarify the current situation and goal together.',detailStep2:'We design an executable structure and the next action.',detailStep3:'We review results and continue the improvements that matter.',
    photoNote:'Photos are AI-generated illustrations.',navHomepage:'Website Plans',navAgency:'AI Purchasing',navUniversity:'Universities',heroAgency:'Request AI Purchasing',serviceTag:'Available now',businessPrint:'EKODI Print',businessPrintSummary:'Create business cards, banners, flyers and posters, then check your print quote.',
    merchantName:'30-Day Promotion Pack',
    merchantStatus:'Contract after consultation and quote',
    merchantIntro:'A promotion and marketing support service for businesses, provided by EKODIBIZ. Work begins after a consultation, a quote and a signed contract.',
    merchantScope:'What is included',
    merchantScopeBody:'Review of your business and customers, a 30-day promotion calendar, draft content for each channel, and proposed landing-page messages and performance measures',
    merchantForm:'Delivery format',
    merchantFormBody:'Delivered as electronic documents and digital files after consultation. The scope of work and delivery method for each customer are stated in the quote and contract.',
    merchantPeriod:'Service period',
    merchantPeriodBody:'“30 days” is the period covered by the promotion plan. The start date, working period and delivery schedule are confirmed in your quote and contract before signing.',
    merchantPrice:'Fees and payment',
    merchantPriceBody:'Pricing is not fixed; each project is quoted individually. Orders and card payments are not accepted on this page, and fees are provided in a written quote.',
    merchantRefund:'Cancellation and refunds',
    merchantRefundBody:'Handled under your contract terms and applicable law, without limiting your statutory consumer rights. <a href="https://ekodi.kr/ekodibiz/refund">View the EKODIBIZ refund policy</a>',
    merchantSeller:'Who provides this service',
    merchantSellerBody:'This information covers only intangible services provided directly by EKODIBIZ. Physical goods, third-party sellers and affiliate products are not paid for here; their seller and payment contract are confirmed separately.',
    merchantInquiry:'Request a quote',
    merchantNote:'Scope, period, fees and refund terms are confirmed in writing before any payment.',
    footerTagline:'Turn value into a business.',privacy:'Privacy Policy',terms:'Terms of Use',refund:'Refund Policy',footerNavLabel:'Footer navigation',generalSubject:'EKODIBIZ Business Inquiry',
    footerCompany:'<span>EKODIBIZ · Jung Chan-gyun</span><span>Business Registration No. 213-13-01959</span><span class="fb">E-commerce Registration 2023-전남무안-0153</span><br><span class="fa">1F, 17-4 Baengnyeondong 1-gil, Cheonggye-myeon, Muan-gun, Republic of Korea</span><br><span><a id="footerEmail">joseph@ekodibiz.kr</a></span><span><a href="tel:+821035018542">010-3501-8542</a></span>'
  },  'zh-CN':{
    title:'EKODIBIZ | 让价值成为事业',description:'EKODIBIZ连接软件开发、太阳能、商城、咨询、国际贸易、出版、投资以及AI数字化运营。',
    brandHome:'前往 EKODIBIZ 首页',navLabel:'主导航',navBusiness:'业务领域',languageLabel:'语言',languageSelect:'选择语言',
    heroTitle:'发现价值，<br><span>把它变成可执行的事业。</span>',heroLead:'EKODIBIZ连接技术与业务运营，让个人和组织的潜力转化为真实成果。',missionLabel:'我们存在的意义',missionStatement:'我们以诚信连接人、真实需求与技术，使商业成果回馈所在社区。',inquiry:'业务咨询',
    businessTitle:'不从技术本身开始，<br>从真正需要的结果开始。',viewDetail:'查看详情',
    businessHomepage:'网站制作与订阅',businessHomepageSummary:'个人、机构与团体网站，零制作费，每月9,900韩元起。',
    businessSoftware:'软件开发',businessSoftwareSummary:'围绕真实运营流程设计并构建网站、应用和业务系统。',
    businessSolar:'太阳能',businessSolarSummary:'从可行性评估到合作伙伴连接和运营信息，支持太阳能项目落地。',
    businessMall:'商城',businessMallSummary:'连接商品发现、销售触点、联盟合作与运营，形成可持续的电商流程。',
    businessConsulting:'咨询',businessConsultingSummary:'从问题诊断到执行计划与成果复盘，共同设计下一步行动。',
    businessTrade:'国际贸易',businessTradeSummary:'以信任连接技术、供应链与市场，支持全球B2B交易与合作。',
    businessPublishing:'图书出版',businessPublishingSummary:'连接策划、编辑、电子书与发行，让知识和内容触达读者。',
    businessAiOps:'AI · 数字化运营',businessAiOpsSummary:'连接工作、客户、内容与数据，设计可重复运行的数字化流程。',
    businessMarketing:'营销 · 商务',businessMarketingSummary:'把品牌信息、内容和销售触点连接成一条增长链路。',
    principleTitle:'公开信息保持清晰。<br>合作从需要深入的地方开始。',principleBody:'选择业务领域后，可以查看详细信息及该领域授权合作伙伴的工作空间。',
    backToBusiness:'← 查看全部业务领域',areaInquiry:'咨询此业务',partnerLogin:'合作伙伴登录',partnerLoginNote:'该领域的合作伙伴登录后即可使用工作空间。',
    detailStep1:'共同确认现状与目标。',detailStep2:'设计可执行的结构和下一步行动。',detailStep3:'复盘运营结果并持续改进。',
    photoNote:'图片为AI生成的示意图。',navHomepage:'网站订阅',navAgency:'AI 代购代付',navUniversity:'大学合同查询',heroAgency:'申请 AI 服务代购代付',serviceTag:'立即使用',businessPrint:'EKODI 印刷',businessPrintSummary:'制作名片、横幅、传单和海报样稿，并查看印刷报价。',
    footerTagline:'Turn value into a business.',privacy:'隐私政策',terms:'使用条款',refund:'退款政策',footerNavLabel:'页脚导航',generalSubject:'EKODIBIZ 业务咨询',
    footerCompany:'<span>EKODIBIZ · Jung Chan-gyun</span><span>营业登记号 213-13-01959</span><span class="fb">通信销售申报 2023-전남무안-0153</span><br><span class="fa">1F, 17-4 Baengnyeondong 1-gil, Cheonggye-myeon, Muan-gun, Republic of Korea</span><br><span><a id="footerEmail">joseph@ekodibiz.kr</a></span><span><a href="tel:+821035018542">010-3501-8542</a></span>'
  },  ja:{
    title:'EKODIBIZ | 価値を事業へ',description:'EKODIBIZはソフトウェア開発、太陽光、EC、コンサルティング、国際貿易、出版、投資、AIデジタル運営をつなぎます。',
    brandHome:'EKODIBIZのトップへ',navLabel:'メインナビゲーション',navBusiness:'事業分野',languageLabel:'言語',languageSelect:'言語を選択',
    heroTitle:'価値を見つけ、<br><span>実行できる事業へ。</span>',heroLead:'EKODIBIZは技術と事業運営をつなぎ、人と組織の可能性を実際の成果へ結びつけます。',missionLabel:'私たちが存在する理由',missionStatement:'私たちは人と現場と技術を誠実につなぎ、事業の成果が地域社会に還元されるよう支えます。',inquiry:'事業お問い合わせ',
    businessTitle:'必要な技術ではなく、<br>必要な成果から始めます。',viewDetail:'詳しく見る',
    businessHomepage:'ホームページ制作・月額サービス',businessHomepageSummary:'個人・機関・団体のサイトを初期制作費0ウォン、月額9,900ウォンから。',
    businessSoftware:'ソフトウェア開発',businessSoftwareSummary:'実際の業務フローに合わせてWeb、アプリ、業務システムを設計・構築します。',
    businessSolar:'太陽光',businessSolarSummary:'事業性の検討からパートナー連携、運営情報まで太陽光事業の実行を支援します。',
    businessMall:'EC・ショッピングモール',businessMallSummary:'商品発見、販売接点、提携、運営をつなぎ、持続可能なコマースの流れを作ります。',
    businessConsulting:'コンサルティング',businessConsultingSummary:'課題診断から実行計画、成果確認まで次の行動を共に設計します。',
    businessTrade:'国際貿易',businessTradeSummary:'技術、サプライチェーン、市場を信頼でつなぎ、グローバルB2B取引と提携を支援します。',
    businessPublishing:'出版',businessPublishingSummary:'企画、編集、電子書籍、流通をつなぎ、知識とコンテンツを読者へ届けます。',
    businessAiOps:'AI · デジタル運営',businessAiOpsSummary:'業務、顧客、コンテンツ、データをつなぎ、繰り返し運用できるデジタルフローを設計します。',
    businessMarketing:'マーケティング · コマース',businessMarketingSummary:'ブランドメッセージ、コンテンツ、販売接点を一つの成長フローにつなぎます。',
    principleTitle:'公開情報は明確に。<br>協業は必要な場所で深く。',principleBody:'事業分野を選ぶと、詳細情報とその分野の認可された関係者向けワークスペースを確認できます。',
    backToBusiness:'← 事業分野一覧へ',areaInquiry:'この分野について問い合わせる',partnerLogin:'関係者ログイン',partnerLoginNote:'この分野の協力パートナーは、ログインしてワークスペースを利用できます。',
    detailStep1:'現状と目標を一緒に確認します。',detailStep2:'実行できる構造と次の行動を設計します。',detailStep3:'運営結果を確認し、必要な改善を続けます。',
    photoNote:'写真はAIで作成したイメージです。',navHomepage:'ホームページ購読',navAgency:'AI購入・決済代行',navUniversity:'大学契約照会',heroAgency:'AIサービス購入・決済代行を申し込む',serviceTag:'すぐに利用',businessPrint:'EKODI印刷',businessPrintSummary:'名刺・横断幕・チラシ・ポスターのデザインを作成し、印刷の見積もりまで確認できます。',
    footerTagline:'Turn value into a business.',privacy:'プライバシーポリシー',terms:'利用規約',refund:'返金ポリシー',footerNavLabel:'フッターナビゲーション',generalSubject:'EKODIBIZ 事業お問い合わせ',
    footerCompany:'<span>EKODIBIZ · Jung Chan-gyun</span><span>事業者登録番号 213-13-01959</span><span class="fb">通信販売業届出 2023-전남무안-0153</span><br><span class="fa">1F, 17-4 Baengnyeondong 1-gil, Cheonggye-myeon, Muan-gun, Republic of Korea</span><br><span><a id="footerEmail">joseph@ekodibiz.kr</a></span><span><a href="tel:+821035018542">010-3501-8542</a></span>'
  },  ne:{
    title:'EKODIBIZ | मूल्यलाई व्यवसायमा',description:'EKODIBIZ ले सफ्टवेयर विकास, सौर्य ऊर्जा, कमर्स, परामर्श, विश्वव्यापी व्यापार, प्रकाशन, लगानी र AI डिजिटल सञ्चालनलाई जोड्छ।',
    brandHome:'EKODIBIZ गृहपृष्ठमा जानुहोस्',navLabel:'मुख्य नेभिगेसन',navBusiness:'व्यवसाय क्षेत्र',languageLabel:'भाषा',languageSelect:'भाषा छान्नुहोस्',
    heroTitle:'मूल्य पहिचान गर्नुहोस्,<br><span>र त्यसलाई कार्यान्वयनयोग्य व्यवसाय बनाउनुहोस्।</span>',heroLead:'EKODIBIZ ले प्रविधि र व्यवसाय सञ्चालनलाई जोडेर व्यक्ति र संस्थाको सम्भावनालाई वास्तविक नतिजामा रूपान्तरण गर्न मद्दत गर्छ।',missionLabel:'हामी किन यहाँ छौँ',missionStatement:'हामी मानिस, स्थानीय काम र प्रविधिलाई इमानदारीपूर्वक जोड्छौँ र व्यवसायबाट सिर्जित मूल्य समुदायमै फर्कियोस् भन्ने लक्ष्य राख्छौँ।',inquiry:'व्यवसाय सोधपुछ',
    businessTitle:'प्रविधिबाट होइन,<br>आवश्यक नतिजाबाट सुरु गर्छौं।',viewDetail:'विवरण हेर्नुहोस्',
    businessHomepage:'वेबसाइट निर्माण र सदस्यता',businessHomepageSummary:'व्यक्ति, संस्था र समूहका लागि वेबसाइट। निर्माण शुल्क शून्य, मासिक ९,९०० वोनबाट।',
    businessSoftware:'सफ्टवेयर विकास',businessSoftwareSummary:'वास्तविक कार्यप्रवाहअनुसार वेब, एप र सञ्चालन प्रणाली डिजाइन र निर्माण गर्छौं।',
    businessSolar:'सौर्य ऊर्जा',businessSolarSummary:'सम्भाव्यता समीक्षा, साझेदार जडान र सञ्चालन जानकारीसम्म सौर्य परियोजनाको कार्यान्वयनमा सहयोग गर्छौं।',
    businessMall:'कमर्स',businessMallSummary:'उत्पादन खोज, बिक्री सम्पर्क, सहकार्य र सञ्चालनलाई जोडेर दिगो कमर्स प्रवाह बनाउँछौं।',
    businessConsulting:'परामर्श',businessConsultingSummary:'समस्या पहिचानदेखि कार्ययोजना र नतिजा समीक्षा सम्म अर्को कदम सँगै डिजाइन गर्छौं।',
    businessTrade:'विश्वव्यापी व्यापार',businessTradeSummary:'प्रविधि, आपूर्ति शृंखला र बजारलाई विश्वासमार्फत जोडेर B2B व्यापार र साझेदारी समर्थन गर्छौं।',
    businessPublishing:'पुस्तक प्रकाशन',businessPublishingSummary:'योजना, सम्पादन, ईबुक र वितरणलाई जोडेर ज्ञान र सामग्री पाठकसम्म पुर्‍याउँछौं।',
    businessAiOps:'AI · डिजिटल सञ्चालन',businessAiOpsSummary:'काम, ग्राहक, सामग्री र डाटालाई जोडेर दोहोर्याउन सकिने डिजिटल सञ्चालन बनाउँछौं।',
    businessMarketing:'मार्केटिङ · कमर्स',businessMarketingSummary:'ब्रान्ड सन्देश, सामग्री र बिक्री सम्पर्कलाई एउटै वृद्धि प्रवाहमा जोड्छौं।',
    principleTitle:'सार्वजनिक जानकारी स्पष्ट राख्छौं।<br>सहकार्य चाहिने ठाउँमा गहिरो हुन्छ।',principleBody:'व्यवसाय क्षेत्र छानेपछि विस्तृत जानकारी र अधिकृत साझेदार कार्यक्षेत्र हेर्न सकिन्छ।',
    backToBusiness:'← सबै व्यवसाय क्षेत्र',areaInquiry:'यस क्षेत्रबारे सोध्नुहोस्',partnerLogin:'साझेदार लगइन',partnerLoginNote:'यस क्षेत्रका साझेदारहरूले लगइन गरेर कार्यक्षेत्र प्रयोग गर्न सक्छन्।',
    detailStep1:'हालको अवस्था र लक्ष्य सँगै स्पष्ट गर्छौं।',detailStep2:'कार्यान्वयनयोग्य संरचना र अर्को कदम डिजाइन गर्छौं।',detailStep3:'नतिजा समीक्षा गरी आवश्यक सुधार जारी राख्छौं।',
    photoNote:'तस्बिरहरू AI द्वारा बनाइएका नमुना हुन्।',navHomepage:'वेबसाइट सदस्यता',navAgency:'AI खरिद सेवा',navUniversity:'विश्वविद्यालय सम्झौता',heroAgency:'AI सेवा खरिदका लागि आवेदन',serviceTag:'अहिले उपलब्ध',businessPrint:'EKODI प्रिन्ट',businessPrintSummary:'भिजिटिङ कार्ड, ब्यानर, पर्चा र पोस्टर बनाएर छपाइको मूल्य हेर्न सकिन्छ।',
    footerTagline:'Turn value into a business.',privacy:'गोपनीयता नीति',terms:'प्रयोग सर्त',refund:'फिर्ता नीति',footerNavLabel:'फुटर नेभिगेसन',generalSubject:'EKODIBIZ व्यवसाय सोधपुछ',
    footerCompany:'<span>EKODIBIZ · Jung Chan-gyun</span><span>व्यवसाय दर्ता नं. 213-13-01959</span><span class="fb">ई-कमर्स दर्ता 2023-전남무안-0153</span><br><span class="fa">1F, 17-4 Baengnyeondong 1-gil, Cheonggye-myeon, Muan-gun, Republic of Korea</span><br><span><a id="footerEmail">joseph@ekodibiz.kr</a></span><span><a href="tel:+821035018542">010-3501-8542</a></span>'
  },  vi:{
    title:'EKODIBIZ | Biến giá trị thành kinh doanh',description:'EKODIBIZ kết nối phát triển phần mềm, năng lượng mặt trời, thương mại, tư vấn, thương mại quốc tế, xuất bản, đầu tư và vận hành số bằng AI.',
    brandHome:'Đi tới trang chủ EKODIBIZ',navLabel:'Điều hướng chính',navBusiness:'Lĩnh vực kinh doanh',languageLabel:'Ngôn ngữ',languageSelect:'Chọn ngôn ngữ',
    heroTitle:'Khám phá giá trị,<br><span>biến thành hoạt động kinh doanh có thể triển khai.</span>',heroLead:'EKODIBIZ kết nối công nghệ với vận hành kinh doanh để tiềm năng của con người và tổ chức trở thành kết quả thực tế.',missionLabel:'Lý do chúng tôi hiện diện',missionStatement:'Chúng tôi kết nối con người, nhu cầu thực tế và công nghệ một cách minh bạch để giá trị kinh doanh quay trở lại cộng đồng.',inquiry:'Liên hệ kinh doanh',
    businessTitle:'Không bắt đầu từ công nghệ,<br>mà từ kết quả cần đạt được.',viewDetail:'Xem chi tiết',
    businessHomepage:'Thiết kế và thuê bao website',businessHomepageSummary:'Website cho cá nhân, cơ quan và tổ chức, từ 9.900 KRW/tháng, phí khởi tạo 0 KRW.',
    businessSoftware:'Phát triển phần mềm',businessSoftwareSummary:'Thiết kế và xây dựng web, ứng dụng và hệ thống vận hành theo quy trình thực tế.',
    businessSolar:'Năng lượng mặt trời',businessSolarSummary:'Hỗ trợ dự án từ đánh giá khả thi đến kết nối đối tác và thông tin vận hành.',
    businessMall:'Thương mại điện tử',businessMallSummary:'Kết nối khám phá sản phẩm, điểm bán, liên kết và vận hành thành một dòng thương mại bền vững.',
    businessConsulting:'Tư vấn',businessConsultingSummary:'Từ chẩn đoán vấn đề đến kế hoạch hành động và rà soát kết quả, cùng thiết kế bước tiếp theo.',
    businessTrade:'Thương mại quốc tế',businessTradeSummary:'Kết nối công nghệ, chuỗi cung ứng và thị trường bằng niềm tin để hỗ trợ giao dịch B2B toàn cầu.',
    businessPublishing:'Xuất bản sách',businessPublishingSummary:'Kết nối lập kế hoạch, biên tập, ebook và phân phối để nội dung đến được với độc giả.',
    businessAiOps:'AI · Vận hành số',businessAiOpsSummary:'Kết nối công việc, khách hàng, nội dung và dữ liệu thành quy trình số có thể lặp lại.',
    businessMarketing:'Marketing · Thương mại',businessMarketingSummary:'Kết nối thông điệp thương hiệu, nội dung và điểm bán thành một dòng tăng trưởng thống nhất.',
    principleTitle:'Thông tin công khai rõ ràng.<br>Hợp tác đi sâu đúng nơi cần thiết.',principleBody:'Chọn một lĩnh vực để xem chi tiết và không gian làm việc dành cho đối tác được cấp quyền.',
    backToBusiness:'← Xem tất cả lĩnh vực',areaInquiry:'Liên hệ về lĩnh vực này',partnerLogin:'Đăng nhập đối tác',partnerLoginNote:'Đối tác trong lĩnh vực này có thể đăng nhập để dùng không gian làm việc.',
    detailStep1:'Cùng làm rõ hiện trạng và mục tiêu.',detailStep2:'Thiết kế cấu trúc có thể triển khai và hành động tiếp theo.',detailStep3:'Rà soát kết quả vận hành và tiếp tục cải thiện.',
    photoNote:'Hình ảnh minh họa được tạo bằng AI.',navHomepage:'Gói trang web',navAgency:'Mua hộ dịch vụ AI',navUniversity:'Hợp đồng đại học',heroAgency:'Đăng ký mua hộ dịch vụ AI',serviceTag:'Dùng ngay',businessPrint:'EKODI In ấn',businessPrintSummary:'Tạo mẫu danh thiếp, băng rôn, tờ rơi, áp phích và xem báo giá in.',
    footerTagline:'Turn value into a business.',privacy:'Chính sách quyền riêng tư',terms:'Điều khoản sử dụng',refund:'Chính sách hoàn tiền',footerNavLabel:'Điều hướng chân trang',generalSubject:'EKODIBIZ Liên hệ kinh doanh',
    footerCompany:'<span>EKODIBIZ · Jung Chan-gyun</span><span>Mã đăng ký kinh doanh 213-13-01959</span><span class="fb">Đăng ký thương mại điện tử 2023-전남무안-0153</span><br><span class="fa">1F, 17-4 Baengnyeondong 1-gil, Cheonggye-myeon, Muan-gun, Republic of Korea</span><br><span><a id="footerEmail">joseph@ekodibiz.kr</a></span><span><a href="tel:+821035018542">010-3501-8542</a></span>'
  }
};
const SUPPORTED=['ko-KR','en','zh-CN','ja','ne','vi'];
const BUSINESS={
  software:{title:'businessSoftware',summary:'businessSoftwareSummary'},
  solar:{title:'businessSolar',summary:'businessSolarSummary'},
  mall:{title:'businessMall',summary:'businessMallSummary',login:'mall'},
  consulting:{title:'businessConsulting',summary:'businessConsultingSummary'},
  trade:{title:'businessTrade',summary:'businessTradeSummary',login:'trade'},
  publishing:{title:'businessPublishing',summary:'businessPublishingSummary'},
  'ai-ops':{title:'businessAiOps',summary:'businessAiOpsSummary'},
  marketing:{title:'businessMarketing',summary:'businessMarketingSummary'}
};
const $=selector=>document.querySelector(selector);
const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function normalizeLocale(value){
  const raw=String(value||'').trim();if(!raw)return null;
  if(raw.toLowerCase().startsWith('ko'))return 'ko-KR';
  if(raw.toLowerCase().startsWith('zh'))return 'zh-CN';
  if(raw.toLowerCase().startsWith('ja'))return 'ja';
  if(raw.toLowerCase().startsWith('ne'))return 'ne';
  if(raw.toLowerCase().startsWith('vi'))return 'vi';
  if(raw.toLowerCase().startsWith('en'))return 'en';
  return SUPPORTED.includes(raw)?raw:null;
}
function cookieLocale(){const hit=document.cookie.split(';').map(v=>v.trim()).find(v=>v.startsWith('ekodi_locale='));return hit?decodeURIComponent(hit.slice('ekodi_locale='.length)):null}
// EKODIBIZ sub pages link here with ?lang=en because their own text is Korean only.
function initialLocale(){return normalizeLocale(new URLSearchParams(location.search).get('lang')||cookieLocale()||localStorage.getItem('ekodi_locale')||localStorage.getItem('ekodibiz.locale')||navigator.language)||'ko-KR'}
let locale=initialLocale();
// Copy that a locale has not translated falls back to English, never to a mixed Korean page.
function text(){return {...TEXT.en,...(TEXT[locale]||TEXT['ko-KR'])}}
function gmailHref(subject){return `https://mail.google.com/mail/?view=cm&fs=1&to=ekodibiz%40gmail.com&su=${encodeURIComponent(subject)}`}
// Auth handoff uses the fragment for a one-time proof, so preserve the selected
// business area in a validated query parameter rather than a #business/... hash.
function commonLogin(slug){
  const auth=new URL('https://ekodi.kr/auth/');
  const returnTo=new URL('https://ekodi.kr/ekodibiz/');
  returnTo.searchParams.set('business',slug);
  auth.searchParams.set('site','biz');
  auth.searchParams.set('return_to',returnTo.href);
  return auth.href;
}
function scopedLogin(site,returnTo){
  const auth=new URL('https://ekodi.kr/auth/');
  auth.searchParams.set('site',site);
  auth.searchParams.set('return_to',returnTo);
  return auth.href;
}
function partnerHref(slug){
  const type=BUSINESS[slug]?.login;
  if(type==='trade')return scopedLogin('trade','https://ekodi.kr/ekodibiz/trade');
  if(type==='mall')return scopedLogin('mall','https://ekodi.kr/ekodimall/admin/');
  return commonLogin(slug);
}
function persistLocale(){
  localStorage.setItem('ekodi_locale',locale);localStorage.setItem('ekodibiz.locale',locale);
  const domain=location.hostname==='ekodi.kr'||location.hostname.endsWith('.ekodi.kr')?'; Domain=.ekodi.kr; Secure':'';
  document.cookie=`ekodi_locale=${encodeURIComponent(locale)}; Path=/; Max-Age=31536000; SameSite=Lax${domain}`;
}
function detailSlug(){
  // "All areas" must override any post-login ?business=... fallback.
  if(location.hash==='#business')return null;
  const match=location.hash.match(/^#business\/([a-z0-9-]+)$/);
  if(match?.[1]&&Object.hasOwn(BUSINESS,match[1]))return match[1];
  const selected=new URLSearchParams(location.search).get('business');
  return selected&&Object.hasOwn(BUSINESS,selected)?selected:null;
}
function renderDetail(slug){
  const t=text();const meta=BUSINESS[slug];if(!meta)return;
  const photo=$('#detailPhoto');photo.src=`https://ekodi.kr/shell/assets/ekodibiz/${slug}.webp`;photo.hidden=false;
  $('#detailTitle').textContent=t[meta.title];$('#detailLead').textContent=t[meta.summary];
  const steps=[t.detailStep1,t.detailStep2,t.detailStep3];
  $('#detailHighlights').innerHTML=steps.map((value,index)=>`<article><b>${String(index+1).padStart(2,'0')}</b><p>${escapeHtml(value)}</p></article>`).join('');
  $('#detailInquiry').href=gmailHref(`${t[meta.title]} · ${t.generalSubject}`);
  $('#detailLogin').href=partnerHref(slug);
}
function renderRoute(scroll=true){
  const slug=detailSlug();const home=$('#homeView');const detail=$('#detailView');
  if(slug){home.hidden=true;detail.hidden=false;renderDetail(slug);if(scroll)window.scrollTo({top:0,behavior:'auto'});return}
  home.hidden=false;detail.hidden=true;
  if(location.hash==='#business'&&scroll)requestAnimationFrame(()=>$('#business')?.scrollIntoView({behavior:'smooth',block:'start'}));
}
function applyLocale({persist=false,announce=false}={}){
  const t=text();
  document.documentElement.lang=locale;document.documentElement.dataset.ekodiLocale=locale;document.title=t.title;
  const meta=document.querySelector('meta[name="description"]');if(meta)meta.content=t.description;
  document.querySelectorAll('[data-i18n]').forEach(el=>{const value=t[el.dataset.i18n];if(value!=null)el.textContent=value});
  document.querySelectorAll('[data-i18n-html]').forEach(el=>{const value=t[el.dataset.i18nHtml];if(value!=null)el.innerHTML=value});
  document.querySelectorAll('[data-i18n-aria]').forEach(el=>{const value=t[el.dataset.i18nAria];if(value!=null)el.setAttribute('aria-label',value)});
  document.querySelectorAll('[data-biz-locale]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.bizLocale===locale)));
  $('#businessInquiry').href=gmailHref(t.generalSubject);
  $('#footerEmail')?.setAttribute('href',gmailHref(t.generalSubject).replace('ekodibiz%40gmail.com','joseph%40ekodibiz.kr'));renderRoute(false);
  if(persist)persistLocale();
  if(announce)window.dispatchEvent(new CustomEvent('ekodi:locale-change',{detail:{locale,source:'ekodibiz'}}));
}
window.addEventListener('ekodi:locale-change',event=>{
  const next=normalizeLocale(event.detail?.locale);if(!next||next===locale)return;
  locale=next;applyLocale({persist:true,announce:false});
});
// LANG-KO-EN-001: the visible switch offers Korean and English only.
document.querySelectorAll('[data-biz-locale]').forEach(el=>el.addEventListener('click',()=>{
  const next=normalizeLocale(el.dataset.bizLocale);if(!next||next===locale)return;
  locale=next;applyLocale({persist:true,announce:true});
}));
window.addEventListener('hashchange',()=>renderRoute(true));
applyLocale();
