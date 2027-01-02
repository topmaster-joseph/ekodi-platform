// SITE-ADMIN-HUB-SPLIT-001 (2026-12-25 소유자 지시)
// 「사이트관리」 바로 아래 1차 메뉴는 실제 기능 이름, 2차 메뉴는 그 화면 안에 있던 탭·구역이다. 누르면 설명 없이 내용이 바로 보인다.
// 이 표는 이미 권한이 걸러진 메뉴(adminHub)를 다시 배치만 한다 — 메뉴를 새로 만들거나 권한을 주지 않는다.
//  - from  : 원래 메뉴 키. 그 계정에 없는 메뉴면 자리도 생기지 않는다. 표에 없는 새 메뉴는 맨 뒤에 그대로 남는다.
//  - view  : 공통 모듈(shell/site-admin-hub.js)이 같은 출처 프레임 안에서 적용하는 보기.
//      hide  숨길 선택자(겹치는 제목·설명·안쪽 탭 줄·다른 2차 메뉴의 구역)
//      click 켤 안쪽 탭, active 이미 켜졌는지 보는 선택자, off 끌 안쪽 탭, open 펼쳐 둘 접힌 구역
//      form  등록이 끝나면(양식이 다시 그려지면) 같은 화면의 첫 2차 메뉴(목록)로 돌아간다
//      studio 화면 높이에 맞춰 쓰는 작업 화면(방송 준비실) — 높이를 내용에 맞추지 않는다
const pane = (from, key, label, view = {}) => ({ from, key, label, view });
const main = (id, label, panes) => ({ id, label, panes });
// EVENT-PRESENTER-TAB-001 (2027-01-02 소유자 지시: 모임·행사별 「진행화면」 탭은 항상 필요하다)
// 토요모임은 「모임」의 첫 화면이, 행사는 저마다 마지막 탭이 「진행화면」이다. 전용 진행화면이 없는 모임은 방송 준비실을 그 모임으로 고정해 연다
// (같은 화면을 새로 만들지 않는다). needs: 그 모임 메뉴를 볼 수 있는 계정에만 보인다. 새 행사를 넣을 때도 이 탭을 함께 넣는다(테스트가 확인).
const STUDIO = { studio: 'wide' };
// 2027-01-03: console=1 은 교회 진행화면과 같은 배치(원고 · 방송화면 · 넘기기)로 연다. 높이는 내용에 맞춘다.
const presenter = (needs, query) => ({ ...pane('live-broadcast', `${needs}-presenter`, '진행화면', { query: { ...query, console: '1' } }), needs });
// SITE-ADMIN-HUB-3LEVEL-001 (2026-12-26 소유자 지시: 기능별 탭과 행사별 탭이 섞이고 겹친다)
// 1차 = 기능(모임·방송·재정…), 2차 = 대상(토요모임·송년모임, 방송·채널 연결…), 3차 = 그 대상에서 하는 일. 새 행사는 1차가 아니라 「행사」의 2차로 넣는다.
const set = (id, label, panes) => panes.map((p) => ({ ...p, set: { id, label } }));

const prep = (view) => ({ ...view, hide: ['.panel-tabs', '#reviewCard .preview-head', '.output-card>p', '.status-card>small', ...(view.hide || [])] });
// 성탄·송년 토요모임 신청 관리: 구역(section) 하나씩만 보인다.
const YEAREND_SECTIONS = ['sa-list', 'sa-notice', 'sa-share', 'sa-edit', 'sa-photo'];
const yearend = (keep) => ({ hide: ['.se-admin-head h1', '[data-sa-body]>section>h2', 'section[aria-labelledby="sa-photo"]>.se-note', '.se-find>summary',
  ...(keep === 'sa-list' ? [] : ['section[aria-label="참석 현황"]']), ...YEAREND_SECTIONS.filter((s) => s !== keep).map((s) => `section[aria-labelledby="${s}"]`)],
  ...(keep === 'sa-share' ? { open: '.se-find' } : {}) }); // 순서지 고치기는 펼쳐 둔다
const ACTIVITY_SETTINGS = ['section[aria-label="성탄행사 운영 설정"]', '#coopPartnerAdmin'];
const ACTIVITY_LIST = ['.activity-table-wrap', '.activity-payment-summary', '#activitySearch', '#activityStatusFilter', '#activityCheckinFilter', '#activityMessageButton', '#activityShareButton', '#mainPanel>.empty'];
const activity = (view) => ({ ...view, hide: ['.activity-context>strong', '.activity-add h2', '.activity-add>summary', '.activity-add .editor-shell>.empty', 'section[aria-label="성탄행사 운영 설정"]>h3', ...view.hide] });
const channel = (id) => ({ click: `[data-cct-tab="${id}"]`, hide: ['.cct-tabs', '.channel-workbench>.empty', '.cct-links>h2', '.csb>p', '#channel-overview>p', '#channel-account-section>p', '#channelAccountForm>.empty', '#channelAiForm>.empty'] });
const finance = (id) => ({ click: `[data-bank-tab="${id}"]`, hide: ['[data-bank-tabs]', '#mainPanel>.panel-head h2', '#mainPanel>.bank-help'] });
const ledger = (view) => ({ ...view, hide: ['.accounting-title-row', '.accounting-eyebrow', '.sla-head h2', '.sla-add>summary', ...view.hide] });
const LEDGER_LIST = { hide: ['.sla-add'] };
const LEDGER_NEW = { hide: ['.sla-head', '.sla-search', '.sla-table-wrap'], open: '.sla-add', form: true };
const DOC_HIDE = ['#mainPanel>h2', '.confirmation-new>summary', '.confirmation-new~.empty'];
const confirmation = (kind, form) => ({ click: `[data-confirmation-kind="${kind}"]`, active: `[data-confirmation-kind="${kind}"].primary`,
  hide: ['#mainPanel>.actions', '.confirmation-new>summary', '.confirmation-new>.empty', ...(form ? ['#mainPanel>h2', '#mainPanel>.table-wrap', '#mainPanel>h2+.empty'] : ['.confirmation-new'])],
  ...(form ? { open: '.confirmation-new', form: true } : {}) });
const minutes = (view) => ({ click: `.mn-tabs [data-view="${view}"]`, hide: ['.mn-head'] });
const services = (hide) => ({ hide: ['.tenant-service-overview', '.tenant-service-preview', '.tenant-service-recommendation', '.tenant-notification-metrics>h3', '.tenant-notification-metrics>h3+p', '.tenant-o2o>h3', '.tenant-o2o>h3+p', ...hide] });
const PLAIN = { hide: ['#mainPanel>h2', '#mainPanel>h2+.empty:has(+form)', '#mainPanel>h2+.empty:has(+.service-list)', '.service-list+.empty'] };
const members = (view) => ({ ...view, hide: ['#mainPanel>.panel-head', '.table-wrap~.empty', ...view.hide] });

// SITE-ADMIN-INSURANCE-MY-001 (2026-12-28 소유자 지시): 에코디보험 관리자 화면(/insurance/admin)을 에코디보험 마이페이지 「사이트관리」 안으로.
// 1차 = 관리 대메뉴, 2차 = 그 소메뉴. 화면은 한 번만 불러오고, 관리자 화면이 프레임 안에서 만든 보기 버튼([data-ins-view])을 눌러 바꾼다.
const ins = (main, sub, label) => pane('home', `${main}-${sub}`, label, { click: `[data-ins-view="${main}.${sub}"]`, active: `[data-ins-view="${main}.${sub}"][aria-selected="true"]` });
export const SITE_ADMIN_HUB_LAYOUTS = Object.freeze({
  insurance: [
    main('duty', '의무보험', [ins('duty', 'due', '기한 · 체크리스트'), ins('duty', 'conn', '보험사 연결상태')]),
    main('consult', '상담관리', [ins('consult', 'new', '신규'), ins('consult', 'working', '확인중'), ins('consult', 'contacted', '연락완료'), ins('consult', 'closed', '종료'), ins('consult', 'all', '전체')]),
    main('practice', '보험업무', [ins('practice', 'rel', '보험사 · GA 관계'), ins('practice', 'conn', '업무 연결')]),
    main('advisor', '설계사 사이트', [ins('advisor', 'site', '내 설계사 사이트'), ins('advisor', 'wonder', '본사 원더 업무')]),
    main('network', '제휴 · 상품', [ins('network', 'partner', '제휴사'), ins('network', 'catalog', '상품자료')]),
    main('support', '고객지원', [ins('support', 'links', '업무별 공식 링크'), ins('support', 'share', '안내문 공유'), ins('support', 'notices', '공지사항'), ins('support', 'i18n', '다국어 현황'), ins('support', 'checks', '지원센터 점검')]),
  ],
  // SITE-ADMIN-LIKE-CHURCH-001 (2027-01-03 소유자 지시: 선교회 사이트관리 메뉴·배치를 에코디교회처럼)
  // 윗줄 = 묶음(모임·행사·회원명부·재정·소통·행정) + 설정 메뉴(묶지 않고 바로), 아랫줄 = 그 묶음의 화면. 교회와 같은 이름·같은 순서를 쓴다.
  // 셋째 줄은 한 화면에 할 일이 여럿인 곳(채널관리·재정·문서·지난 행사)에만 생긴다.
  ekodimission: [
    main('gathering', '모임', [
      ...set('presenter', '진행화면', [presenter('saturday', { activity: 'saturday' })]),
      // 2027-01-03 소유자 지시: 「모임 목록」·「자료 만들기」를 「모임자료」 하나로 합치고 「모임 정보 입력」 탭은 없앤다(각 줄의 「고치기」에서 바로 고친다).
      ...set('saturday', '모임자료', [pane('saturday', 'saturday', '모임자료', prep({ off: '.panel-tabs [aria-expanded="true"]' }))]),
      // 「찬양설정」은 담당자 명단으로 따로 허용되므로 withPraiseMenu(site-member-menu.js)가 이 자리에 넣는다.
      ...set('live', '방송설정', [
        pane('live-broadcast', 'live-broadcast', '방송 준비실', STUDIO),
        // 2027-01-02: 채널관리 안에 준비실을 한 번 더 넣어 열던 방식은 휴대폰에서 빈칸으로 남았다. 준비실의 송출 탭을 바로 연다.
        pane('live-broadcast', 'publishing-live', '송출 채널 · 스트림 키', { ...STUDIO, query: { studioTab: 'delivery' } }),
      ]),
      // 채널 계정이 먼저다: 예전 주소(/admin/publishing)는 같은 화면을 여는 첫 메뉴로 이어진다.
      ...set('accounts', '채널관리', [
        pane('publishing', 'publishing', '채널 계정', channel('overview')),
        pane('publishing', 'publishing-links', '링크 확인', channel('links')),
        pane('publishing', 'publishing-auto', '자동게시', channel('settings')),
        pane('publishing', 'publishing-jobs', '게시 기록', channel('jobs')),
      ]),
      ...set('growth', '검색·홍보', [pane('publishing', 'publishing-growth', '검색·홍보', channel('growth'))]),
    ]),
    main('events', '행사', [
      ...set('yearend', '송년모임', [
        pane('yearend', 'yearend', '신청자', yearend('sa-list')),
        pane('yearend', 'yearend-share', '나눔 순서지', yearend('sa-share')),
        pane('yearend', 'yearend-notice', '공지문', yearend('sa-notice')),
        pane('yearend', 'yearend-edit', '모임 설정', yearend('sa-edit')),
        pane('yearend', 'yearend-photo', '식당 사진', yearend('sa-photo')),
        presenter('yearend', { activity: 'event', title: '에코디선교회 성탄·송년 토요모임' }),
      ]),
      ...set('christmas', '성탄행사', [
        pane('christmas', 'christmas', '신청자', activity({ hide: [...ACTIVITY_SETTINGS, '.activity-add'] })),
        pane('christmas', 'christmas-settings', '행사 설정', activity({ hide: [...ACTIVITY_LIST, '.activity-add'] })),
        // 2026-12-27 소유자 지시: 행사별 진행화면 링크(진행자용 원고·넘기기·방송 화면). 같은 창에서 연다.
        pane('christmas', 'christmas-presenter', '진행화면', { link: '/ekodichurch/christmas/261225/presenter/' }),
      ]),
      ...set('activities', '그 밖의 행사', [
        pane('activities', 'activities', '신청자 명단', activity({ hide: [...ACTIVITY_SETTINGS, '.activity-add'] })),
        pane('activities', 'activities-new', '참가자 추가', activity({ hide: [...ACTIVITY_LIST, ...ACTIVITY_SETTINGS], open: '.activity-add', form: true })),
        presenter('activities', { activity: 'event' }),
      ]),
    ]),
    main('roster', '회원명부', [
      ...set('roster', '명부', [pane('roster', 'roster', '명부', ledger(LEDGER_LIST))]),
      ...set('roster-new', '회원 등록', [pane('roster', 'roster-new', '회원 등록', ledger(LEDGER_NEW))]),
      // 2026-12-27 소유자 지시: 첫 화면에 있던 회원 등록 신청 승인을 이곳으로 옮겼다.
      ...set('member-requests', '등록 신청', [pane('member-requests', 'member-requests', '회원 등록 신청', { hide: ['.mission-tier-note'] })]),
    ]),
    main('money', '재정', [
      ...set('ledger', '수입지출 원장', [
        pane('ledger', 'ledger', '원장', ledger(LEDGER_LIST)),
        pane('ledger', 'ledger-new', '항목 등록', ledger(LEDGER_NEW)),
      ]),
      ...set('finance', '회계관리', [
        pane('finance', 'finance', '계좌', finance('accounts')),
        pane('finance', 'finance-ledger', '거래내역', finance('ledger')),
        pane('finance', 'finance-reports', '회계보고서', finance('reports')),
        pane('finance', 'finance-transfers', '이체', finance('transfers')),
      ]),
      ...set('confirmations', '지급 · 수령 확인', [
        pane('confirmations', 'confirmations', '지급확인서', confirmation('payment', false)),
        pane('confirmations', 'confirmations-new', '지급 작성', confirmation('payment', true)),
        pane('confirmations', 'receipts', '수령확인서', confirmation('receipt', false)),
        pane('confirmations', 'receipts-new', '수령 작성', confirmation('receipt', true)),
      ]),
    ]),
    main('news', '소통', [
      ...set('sosik', '소식지 관리', [
        pane('sosik', 'sosik', '소식지 관리', { hide: ['#nlTitle', '.lead'] }),
      ]),
      ...set('mail', '메일', [
        pane('mail', 'mail', '메일', { hide: ['#mainPanel>.empty+.empty', '#mainPanel>.table-wrap+.empty'] }),
      ]),
    ]),
    main('papers', '행정', [
      ...set('documents', '문서보관', [
        pane('documents', 'documents', '문서 목록', { hide: [...DOC_HIDE, '.confirmation-new'] }),
        pane('documents', 'documents-new', '문서 등록', { hide: [...DOC_HIDE, '#docSearch', '.doc-table', '#docOverviewLink', '#docSearch+.empty'], open: '.confirmation-new', form: true }),
      ]),
      ...set('edocs', '전자문서 · 서명', [
        pane('edocs', 'edocs', '전자문서 · 서명', { hide: ['.cgma-edoc-intro'] }),
      ]),
      ...set('minutes', '회의록', [
        pane('minutes', 'minutes', '회의록 목록', minutes('list')),
        pane('minutes', 'minutes-new', '새 회의록', minutes('new')),
        pane('minutes', 'minutes-settings', '회의록 설정', minutes('settings')),
      ]),
      // SITE-HISTORY-MANAGE-001 (2026-12-27 소유자 지시): 연혁관리는 사이트관리 안에 고정한다.
      ...set('history', '연혁관리', [pane('history', 'history', '연혁관리')]),
      ...set('services', '서비스설정', [
        pane('services', 'services', '서비스 사용', services(['.tenant-o2o', '.tenant-notification-metrics'])),
        pane('services', 'services-qr', '현장 QR', services(['.tenant-services', '.tenant-notification-metrics'])),
        pane('services', 'services-notice', '알림 현황', services(['.tenant-services', '.tenant-o2o'])),
      ]),
    ]),
    main('access', '사용자 · 권한', [
      ...set('members', '사용자 목록', [pane('members', 'members', '사용자 목록', members({ hide: ['#memberAccessForm'] }))]),
      ...set('members-new', '사용자 등록', [pane('members', 'members-new', '사용자 등록', members({ hide: ['.access-filter-tabs', '#memberFilterEmpty', '#mainPanel>.table-wrap'], form: true }))]),
    ]),
    main('chrome', '헤더 · 푸터', [...set('chrome', '헤더 · 푸터', [pane('chrome', 'chrome', '헤더 · 푸터', PLAIN)])]),
    main('design', '사이트 디자인', [...set('design', '사이트 디자인', [pane('design', 'design', '사이트 디자인', PLAIN)])]),
    main('languages', '다국어', [...set('languages', '다국어', [pane('languages', 'languages', '다국어', PLAIN)])]),
  ],
});
// 2026-12-25 화면 전수 확인: 스스로 하는 일이 없는 메뉴는 뺀다. 업무(안내 한 줄만 있는 빈 화면), 운영 홈·운영 상태·변경 기록(다른 메뉴로 가는 링크 모음),
// 마케팅 AI(채널관리와 같은 화면). 예전 주소(?admin=marketing)는 채널관리로 이어진다.
export const SITE_ADMIN_HUB_DROPPED = Object.freeze({ ekodimission: Object.freeze({ work: '', overview: '', status: '', records: '', marketing: 'publishing' }) });
// 다른 탭으로 합쳐진 2차 메뉴의 예전 주소(?admin=키)는 합쳐진 탭으로 이어진다.
const MERGED = Object.freeze({ ekodimission: Object.freeze({ 'saturday-edit': 'saturday', 'saturday-output': 'saturday' }) });

// 같은 화면을 다른 값으로 여는 메뉴. 경로는 바꾸지 않고 정해 둔 값만 더한다.
function withQuery(href, query) {
  if (!query) return href;
  const url = new URL(href, 'https://ekodi.kr');
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  return url.pathname + url.search;
}

export function layoutSiteAdminHub(adminHub, subject = '') {
  const layout = Object.hasOwn(SITE_ADMIN_HUB_LAYOUTS, subject) ? SITE_ADMIN_HUB_LAYOUTS[subject] : null;
  if (!layout || !Array.isArray(adminHub?.groups)) return adminHub;
  const dropped = SITE_ADMIN_HUB_DROPPED[subject] || {};
  const source = new Map(adminHub.groups.flatMap((g) => (g.items || []).map((i) => [i.key, i])));
  // 대신 열 화면(예: 채널관리)이 이 계정에 없으면 원래 메뉴를 그대로 남긴다.
  const placed = new Set(Object.keys(dropped).filter((k) => !dropped[k] || source.has(dropped[k])));
  // 송출 채널은 준비실 메뉴에서 바로 열므로, 채널관리가 없는 계정에 생기는 「채널설정」을 겹쳐 두지 않는다.
  if (source.has('live-broadcast')) placed.add('live-channel');
  const groups = [];
  for (const m of layout) {
    const items = [];
    for (const p of m.panes) {
      const item = source.get(p.from);
      if (!item || (p.needs && !source.has(p.needs))) continue;
      placed.add(p.from);
      // 읽기만 허용된 계정(접근권한 표)에는 등록 양식을 보이지 않고, 이름에 (읽기)를 그대로 붙인다.
      if (item.readOnly && p.view.form) continue;
      // view.link: 그 행사 메뉴를 볼 수 있는 계정에만 보이는 바로가기(진행화면 등) — 같은 사이트 경로만.
      const link = typeof p.view.link === 'string' && p.view.link.startsWith('/') && !p.view.link.startsWith('//') ? p.view.link : '';
      if (p.view.link && (!link || item.readOnly)) continue;
      items.push({ key: p.key, label: item.readOnly ? `${p.label} (읽기)` : p.label, href: link || withQuery(item.href, p.view.query), top: link ? true : item.top === true, view: p.view, ...(p.set ? { set: p.set } : {}), ...(item.readOnly ? { readOnly: true } : {}) });
    }
    if (items.length) groups.push({ id: m.id, label: m.label, items });
  }
  for (const g of adminHub.groups) {
    const rest = (g.items || []).filter((i) => !placed.has(i.key));
    if (rest.length) groups.push({ ...g, id: `more-${g.id}`, items: rest });
  }
  const aliases = Object.fromEntries(Object.entries({ ...dropped, ...(MERGED[subject] || {}) }).filter(([, to]) => to && groups.some((g) => g.items.some((i) => i.key === to))));
  return Object.freeze({ ...adminHub, groups, aliases });
}
