// CHANNEL-STATUS-BOARD-010 · 최고관리자 '사이트별 채널 자동화 현황'.
// 각 사이트 관리자 현황판과 같은 부품(channel-status-board-ui.js)·같은 API로 사이트마다 그려, 여기서 바로 켜고 끈다.
import { CHANNEL_STATUS_BOARD_CSS, channelStatusRows, channelStatusBoardHtml, bindChannelStatusBoard } from './channel-status-board-ui.js';
import { CHANNEL_CENTER_TABS_CSS, channelLinkCheckRows, channelLinkCheckHtml } from './channel-center-tabs-ui.js';

const API = '/marketing-publish-api';
const SITE_LABELS = { 'ekodi-church':'에코디교회', ekodimission:'에코디선교회', cgma:'청계면상인회', 'ekodi-biz':'에코디비즈', ekodimall:'에코디몰', jadam:'자담치킨 목포대점', pizzamaru:'피자마루 목포대점', yogurt:'요거트퍼플 목포대점', 'cheonggye-local':'청계면 지역' };
// CHANNEL-CENTER-TABS-001: 각 사이트 관리자 「채널관리」로 바로 가는 주소(모르는 사이트는 링크를 만들지 않는다).
export const SITE_CHANNEL_ADMIN_PATHS = Object.freeze({ 'ekodi-church':'/ekodichurch/admin/publishing', ekodimission:'/ekodimission/admin/publishing', cgma:'/cgma/admin/publishing', 'ekodi-biz':'/ekodibiz/admin/publishing', ekodimall:'/ekodimall/admin/', jadam:'/jadam/admin', pizzamaru:'/pizzamaru/admin', yogurt:'/yogurt/admin' });
const token = () => (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('ekodi-auth-token')) || '';

async function api(site, path, options = {}) {
  const q = site ? `${path.includes('?') ? '&' : '?'}subject_type=tenant&subject_key=${encodeURIComponent(site)}` : '';
  const response = await fetch(`${API}${path}${q}`, { ...options, cache:'no-store', credentials:'same-origin', headers:{ 'content-type':'application/json', authorization:`Bearer ${token()}`, ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP_${response.status}`);
  return data;
}

// 사이트별 상태: needs = 꺼짐·실패·재연결·링크 확인 필요 중 하나라도 있음.
export function siteChannelSummary(boards) {
  const needs = boards.filter(b => b.needs).length;
  return { sites:boards.length, needs, ok:boards.length - needs,
    channels:boards.reduce((n, b) => n + b.rows.length, 0), on:boards.reduce((n, b) => n + b.rows.filter(r => r.autoOn).length, 0),
    linkProblems:boards.reduce((n, b) => n + b.links.filter(r => !r.ok).length, 0) };
}

function applyFilter(root, filter) {
  root.dataset.scbFilter = filter;
  root.querySelectorAll('[data-scb-filter]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.scbFilter === filter)));
  root.querySelector('.scb-list').hidden = filter === 'links';
  root.querySelector('.scb-links').hidden = filter !== 'links';
  root.querySelectorAll('.scb-site').forEach(site => { site.hidden = filter === 'needs' ? site.dataset.needs !== 'true' : filter === 'ok' ? site.dataset.needs === 'true' : false; });
}

export async function loadSiteBoards(root) {
  const status = root.querySelector('.scb-status');
  status.textContent = '사이트 목록을 불러오는 중…';
  try {
    const { sites = [] } = await api('', '/v1/admin/channel-sites');
    const boards = await Promise.all(sites.map(async ({ key }) => {
      const label = SITE_LABELS[key] || key, adminHref = SITE_CHANNEL_ADMIN_PATHS[key] || '';
      try {
        const [c, j] = await Promise.all([api(key, '/v1/channels'), api(key, '/v1/jobs')]);
        const publishChannels = c.channels || [], jobs = j.jobs || [];
        const rows = channelStatusRows({ publishChannels, jobs });
        const links = channelLinkCheckRows({ connections:null, publishChannels, jobs });
        const needs = rows.some(r => ['failing','reconnect','off'].includes(r.state)) || links.some(r => !r.ok);
        return { key, label, adminHref, rows, links, needs, html:channelStatusBoardHtml({ rows, siteLabel:label, siteKey:key }), linkHtml:channelLinkCheckHtml({ rows:links, siteLabel:label, adminHref }) };
      } catch (error) {
        const failed = `<section class="csb"><h2>${label}</h2><p>불러오지 못했습니다 (${String(error.message).slice(0,60)})</p></section>`;
        return { key, label, adminHref, rows:[], links:[], needs:true, html:failed, linkHtml:failed };
      }
    }));
    boards.sort((a, b) => Number(b.needs) - Number(a.needs));
    const sum = siteChannelSummary(boards);
    status.textContent = `사이트 ${sum.sites}곳 · 채널 ${sum.channels}개 중 자동게시 켜짐 ${sum.on}개 · 확인 필요 사이트 ${sum.needs}곳 · 링크 확인 필요 ${sum.linkProblems}개`;
    const counts = { all:sum.sites, needs:sum.needs, ok:sum.ok, links:sum.linkProblems };
    root.querySelectorAll('[data-scb-filter]').forEach(button => { const n = button.querySelector('.cct-count'); if (n) { n.textContent = String(counts[button.dataset.scbFilter] ?? ''); n.classList.toggle('bad', ['needs','links'].includes(button.dataset.scbFilter) && Number(counts[button.dataset.scbFilter]) > 0); } });
    const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
    root.querySelector('.scb-list').innerHTML = boards.map(b => `<div class="scb-site" data-site="${esc(b.key)}" data-needs="${b.needs}">${b.adminHref ? `<a class="scb-open" href="${esc(b.adminHref)}">${esc(b.label)} 채널관리 열기 →</a>` : ''}${b.html}</div>`).join('');
    root.querySelector('.scb-links').innerHTML = boards.map(b => b.linkHtml).join('');
    root.querySelectorAll('.scb-list .csb').forEach(board => bindChannelStatusBoard(board, { api, onChanged:() => loadSiteBoards(root) }));
    applyFilter(root, root.dataset.scbFilter || 'all');
  } catch (error) {
    status.textContent = error.message === 'SUPER_ADMIN_REQUIRED' ? '최고관리자만 볼 수 있습니다.' : `현황을 불러오지 못했습니다: ${error.message}`;
  }
}

// '검색노출·홍보 현황 > 사이트별 채널관리' 탭(#ekodiSocialAccountRegistry) 맨 위에 붙인다. 메뉴 구조는 바꾸지 않는다.
function mount() {
  const panel = document.getElementById('ekodiSocialAccountRegistry');
  if (!panel || document.getElementById('ekodiSiteChannelBoards')) return Boolean(panel);
  const root = document.createElement('div');
  root.id = 'ekodiSiteChannelBoards';
  root.innerHTML = `<style>${CHANNEL_STATUS_BOARD_CSS}${CHANNEL_CENTER_TABS_CSS}#ekodiSiteChannelBoards{margin:0 0 20px}.scb-head{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 10px}.scb-head h2{margin:0;font-size:1.15rem}.scb-status{color:#475467;font-size:.9rem}.scb-site{margin:0 0 4px}.scb-site[hidden],.scb-list[hidden],.scb-links[hidden]{display:none!important}.scb-open{display:inline-block;margin:0 0 6px;font-weight:700;color:#0b5cab}</style>
    <div class="scb-head"><h2>사이트별 채널관리</h2><button type="button" class="scb-reload">새로고침</button><span class="scb-status" role="status"></span></div>
    <div class="cct-tabs" role="tablist" aria-label="사이트별 채널관리 보기">
      <button type="button" role="tab" data-scb-filter="all" aria-selected="true">전체 <span class="cct-count"></span></button>
      <button type="button" role="tab" data-scb-filter="needs">확인 필요 <span class="cct-count"></span></button>
      <button type="button" role="tab" data-scb-filter="ok">정상 <span class="cct-count"></span></button>
      <button type="button" role="tab" data-scb-filter="links">링크 확인 <span class="cct-count"></span></button>
    </div><div class="scb-list"></div><div class="scb-links" hidden></div>`;
  root.querySelectorAll('[data-scb-filter]').forEach(button => { button.onclick = () => applyFilter(root, button.dataset.scbFilter); });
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
