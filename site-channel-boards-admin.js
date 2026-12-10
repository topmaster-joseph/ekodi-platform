// CHANNEL-STATUS-BOARD-010 · 최고관리자 '사이트별 채널 자동화 현황'.
// 각 사이트 관리자 현황판과 같은 부품(channel-status-board-ui.js)·같은 API로 사이트마다 그려, 여기서 바로 켜고 끈다.
import { CHANNEL_STATUS_BOARD_CSS, channelStatusRows, channelStatusBoardHtml, bindChannelStatusBoard } from './channel-status-board-ui.js';

const API = '/marketing-publish-api';
const SITE_LABELS = { 'ekodi-church':'에코디교회', ekodimission:'에코디선교회', cgma:'청계면상인회', 'ekodi-biz':'에코디비즈', ekodimall:'에코디몰', jadam:'자담치킨 목포대점', pizzamaru:'피자마루 목포대점', yogurt:'요거트퍼플 목포대점', 'cheonggye-local':'청계면 지역' };
const token = () => (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ekodi-auth-token')) || '';

async function api(site, path, options = {}) {
  const q = site ? `${path.includes('?') ? '&' : '?'}subject_type=tenant&subject_key=${encodeURIComponent(site)}` : '';
  const response = await fetch(`${API}${path}${q}`, { ...options, cache:'no-store', credentials:'same-origin', headers:{ 'content-type':'application/json', authorization:`Bearer ${token()}`, ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP_${response.status}`);
  return data;
}

export async function loadSiteBoards(root) {
  const status = root.querySelector('.scb-status');
  status.textContent = '사이트 목록을 불러오는 중…';
  try {
    const { sites = [] } = await api('', '/v1/admin/channel-sites');
    const boards = await Promise.all(sites.map(async ({ key }) => {
      try {
        const [c, j] = await Promise.all([api(key, '/v1/channels'), api(key, '/v1/jobs')]);
        const rows = channelStatusRows({ publishChannels:c.channels || [], jobs:j.jobs || [] });
        return { key, rows, html:channelStatusBoardHtml({ rows, siteLabel:SITE_LABELS[key] || key, siteKey:key }) };
      } catch (error) { return { key, rows:[], html:`<section class="csb"><h2>${SITE_LABELS[key] || key}</h2><p>불러오지 못했습니다 (${String(error.message).slice(0,60)})</p></section>` }; }
    }));
    boards.sort((a, b) => Number(b.rows.some(r => ['failing','reconnect','off'].includes(r.state))) - Number(a.rows.some(r => ['failing','reconnect','off'].includes(r.state))));
    const on = boards.reduce((n, b) => n + b.rows.filter(r => r.autoOn).length, 0), total = boards.reduce((n, b) => n + b.rows.length, 0);
    status.textContent = `사이트 ${boards.length}곳 · 채널 ${total}개 중 자동게시 켜짐 ${on}개. 확인이 필요한 사이트가 위에 옵니다.`;
    root.querySelector('.scb-list').innerHTML = boards.map(b => b.html).join('');
    root.querySelectorAll('.csb').forEach(board => bindChannelStatusBoard(board, { api, onChanged:() => loadSiteBoards(root) }));
  } catch (error) {
    status.textContent = error.message === 'SUPER_ADMIN_REQUIRED' ? '최고관리자만 볼 수 있습니다.' : `현황을 불러오지 못했습니다: ${error.message}`;
  }
}

// '검색노출·홍보 현황 > 홍보 채널 연결' 탭(#ekodiSocialAccountRegistry) 맨 위에 붙인다. 메뉴 구조는 바꾸지 않는다.
function mount() {
  const panel = document.getElementById('ekodiSocialAccountRegistry');
  if (!panel || document.getElementById('ekodiSiteChannelBoards')) return Boolean(panel);
  const root = document.createElement('div');
  root.id = 'ekodiSiteChannelBoards';
  root.innerHTML = `<style>${CHANNEL_STATUS_BOARD_CSS}#ekodiSiteChannelBoards{margin:0 0 20px}.scb-head{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 12px}.scb-head h2{margin:0;font-size:1.15rem}.scb-status{color:#475467}</style>
    <div class="scb-head"><h2>사이트별 채널 자동화 현황</h2><button type="button" class="scb-reload">새로고침</button><span class="scb-status" role="status"></span></div><div class="scb-list"></div>`;
  panel.prepend(root);
  root.querySelector('.scb-reload').onclick = () => loadSiteBoards(root);
  let loaded = false;
  const show = () => { if (!loaded && panel.offsetParent !== null && !panel.hidden) { loaded = true; loadSiteBoards(root); } };
  new MutationObserver(show).observe(panel, { attributes:true, attributeFilter:['hidden','class','style'] });
  show();
  return true;
}
if (typeof document !== 'undefined') {
  if (!mount()) { const observer = new MutationObserver(() => { if (mount()) observer.disconnect(); }); observer.observe(document.body, { childList:true, subtree:true }); }
}
