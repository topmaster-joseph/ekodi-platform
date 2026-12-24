(() => {
  const params = new URLSearchParams(location.search);
  const interactive = params.get('manage') === '1' || params.get('review') === '1';
  const directAdmin = params.get('site') === 'admin' && params.get('direct') === '1';
  const preopenedAdminBridge = params.get('direct') === '1' && params.get('bridge') === 'preopened';
  const root = document.documentElement;
  document.documentElement.dataset.identityManage = params.get('manage') === '1' ? '1' : '0';
  document.documentElement.dataset.seamlessSso = interactive ? '0' : '1';
  document.documentElement.dataset.adminDirectBridge = directAdmin || preopenedAdminBridge ? '1' : '0';

  // LOGIN-DIRECT-CHOOSER-20261224 (owner request): the card opens straight on the login-method
  // chooser, titled with the site the person came from. The name is known before the first
  // paint, so it never changes from a platform label to a site label while loading.
  const PATH_NAMES = {
    jadam: '자담치킨 목포대점', bbqcg: 'BBQ 무안청계점', pizzamaru: '피자마루 목포대점', yogurt: '요거트퍼플 목포대점',
    cheonggye: '청계잇다', cgpass: '청계패스', cgma: '청계면상인회', cgmurrc: '청계면 도시재생 주민협의체',
    mokdaehumun: '청계목대후문자율상권조합', mnubiz: '국립목포대학교 경영동문회', 'mokpo-presbytery': '목포노회',
    'mokpo-mission': '목포노회 선교부', seonammedi: '서남권국립의대', guro: '구로마을', raonsiuteo: '라온시우터',
    bnslove: 'BNS LOVE', jubilee: '희년세상협동조합', 'jubilee-distribution': '희년세상협동조합',
    open: '열린유통협동조합', 'open-distribution': '열린유통협동조합', 'business-coop': '사업자 협동조합',
    church: '에코디교회', ekodichurch: '에코디교회', churches: 'EKODI CHURCH', mission: '에코디선교회', ekodimission: '에코디선교회',
    bible: '에코디성경읽기', community: '에코디커뮤니티', village: '에코디 마을공동체', singles: '에코디 동행', volunteer: '에코디 자원봉사',
    ekodibiz: '에코디비즈', business: '에코디 비즈니스', management: '에코디경영', ekodimall: '에코디몰', mall: '에코디몰',
    shop: '에코디상점', books: '에코디서점', publishing: '에코디출판', author: '에코디 작가', journal: '에코디저널', print: '에코디인쇄',
    funding: '에코디 펀딩', ekodipay: '에코디페이', qtin: '큐티인 신청', gongbang: '에코디공방', ekodilab: '에코디연구소', edu: '에코디교육',
    learn: '에코디 배움터', media: '에코디미디어', social: '에코디소셜', energy: '에코디에너지', work: '에코디워크', messenger: '에코디메신저',
    mail: '에코디 메일', live: '에코디 라이브', meet: '에코디 영상모임', cloud: '에코디 클라우드', cafe: '에코디카페', ekodicafe: '에코디카페',
    delivery: '에코디 배달허브', 'local-commerce': '지역상권 상품권', invest: '에코디투자', money: '에코디머니', support: '에코디 지원사업 AI',
    insurance: '에코디보험', homepage: '에코디 홈페이지', policy: '에코디정책', stats: '에코디통계', trend: '에코디 트렌드', life: '오늘의 질문',
    ai: '에코디 모두의 AI', checkin: '출석체크', my: '마이에코디', admin: 'EKODI 관리자',
  };
  // Login links that carry no usable page, by service id.
  const SITE_NAMES = {
    'cgma-client': 'cgma', 'jadam-client': 'jadam', 'pizzamaru-client': 'pizzamaru', 'yogurt-client': 'yogurt',
    coop: 'business-coop', biz: 'ekodibiz', trade: 'ekodibiz/trade', marketing: 'ekodibiz/marketing-ai', pay: 'ekodipay',
    lab: 'ekodilab', 'mall-seller': 'mall',
  };
  const DEEP_NAMES = {
    'ekodibiz/trade': '에코디 무역', 'ekodibiz/marketing-ai': '에코디 마케팅 AI', 'mokpo-presbytery/mission': '목포노회 선교부',
    'live/church': '에코디교회',
  };
  const HOST_NAMES = {
    'seonammedi.kr': 'seonammedi', 'xn--3e0b8b58jw4co4mnpll3k.kr': 'seonammedi', 'cgma.or.kr': 'cgma', 'cgma.ekodi.kr': 'cgma',
    'jadam.ekodi.kr': 'jadam', 'jadam.ai.ekodi.kr': 'jadam', 'pizzamaru.ekodi.kr': 'pizzamaru', 'pizzamaru.ai.ekodi.kr': 'pizzamaru',
    'yogurt.ekodi.kr': 'yogurt', 'yogurt.ai.ekodi.kr': 'yogurt', 'yogurtpurple.ekodi.kr': 'yogurt',
  };
  const own = (map, key) => (Object.hasOwn(map, key) ? map[key] : '');
  const byKey = key => own(DEEP_NAMES, key) || own(PATH_NAMES, key);
  function nameFromPage(raw) {
    try {
      const target = new URL(raw);
      const host = target.hostname.replace(/^www\./, '');
      if (own(HOST_NAMES, host)) return byKey(HOST_NAMES[host]);
      if (host !== 'ekodi.kr') return '';
      const [first = '', second = ''] = target.pathname.toLowerCase().split('/').filter(Boolean);
      // A page on the way back (/auth, /my?return_to=…) is named after the page behind it.
      const next = target.searchParams.get('return_to');
      if ((first === 'auth' || first === 'my') && next) return nameFromPage(next) || byKey(first);
      if (first === 'meet' && second) return byKey(second) || byKey(first);
      return byKey(`${first}/${second}`) || byKey(first);
    } catch { return ''; }
  }
  function siteName(query) {
    const site = String(query.get('site') || '').toLowerCase();
    if (site === 'admin') return PATH_NAMES.admin;
    return nameFromPage(query.get('return_to') || query.get('returnTo') || document.referrer)
      || byKey(own(SITE_NAMES, site) || site) || '에코디';
  }
  // Kakao/Naver come back with only ?code&state; the page that started the login is in the tab.
  const callback = params.has('state') && (params.has('code') || params.has('error'));
  let named = params;
  if (callback) {
    try { named = new URLSearchParams(JSON.parse(sessionStorage.getItem('ekodi.federated.pending') || '{}').search || ''); } catch {}
  }
  const name = siteName(named);
  window.EKODI_LOGIN_SITE_NAME = name;
  document.title = `${name} 로그인`;

  // Already signed in (or just back from Kakao/Naver): no chooser, only a short progress line.
  let stored = false;
  try { stored = Boolean(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token')); } catch {}
  const choosing = params.get('select_account') === '1' || params.get('switch') === '1' || params.get('ekodi_email_action') === 'reset';
  const passing = callback || (stored && !choosing);
  root.dataset.loginEntry = passing ? 'passing' : 'choose';

  const paint = () => {
    const title = document.getElementById('serviceName');
    const status = document.querySelector('#authStatus span');
    if (!title || !status) return false;
    title.textContent = name;
    if (passing) status.textContent = '로그인 확인 중입니다…';
    return true;
  };
  const observer = new MutationObserver(() => { if (paint()) observer.disconnect(); });
  observer.observe(root, { childList: true, subtree: true });
})();
