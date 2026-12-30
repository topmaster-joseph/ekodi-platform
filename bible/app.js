import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { BOOKS } from './books.js';
import { initBibleReader } from './reader.js';
import { createBiblePlayer, safeSpeed } from './plan-audio.js';
import { talkStarters } from './talk-starters.js';
import { PLAN_STORE_KEY, anchorFrom, clearTalk, isRead, loadTalk, markRead, saveTalk, todaySelection } from './reading-talk.js';

const BASE_PATH = '/bible';

const cfg = window.EKODI_BIBLE_CONFIG || {};
const enabled = Boolean(cfg.dataEnabled && cfg.supabaseUrl && cfg.supabasePublishableKey);
const sb = enabled ? createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, { auth: { detectSessionInUrl: true, persistSession: true } }) : null;
const BOOK_NAMES = Object.fromEntries(BOOKS.map(book => [book.id, book.ko]));
const TOPICS = ['관계', '가족', '돈', '일', '진로', '외로움', '실패', '분노', '감사', '믿음'];
const GUIDES = {
  관계: ['골로새서 3:12-14', '지금 그 관계에서 가장 지키고 싶은 것은 무엇인가요?'],
  가족: ['에베소서 4:1-3', '가족 안에서 지금 가장 필요한 평화의 행동은 무엇인가요?'],
  돈: ['마태복음 6:25-34', '돈에 대한 염려 가운데 오늘 내가 통제할 수 있는 한 가지는 무엇인가요?'],
  일: ['골로새서 3:23-24', '오늘의 일을 더 큰 의미와 연결한다면 무엇이 달라질까요?'],
  진로: ['잠언 3:5-6', '앞길 전체가 아니라 지금 걸을 수 있는 한 걸음은 무엇인가요?'],
  외로움: ['시편 139:1-12', '누군가에게 먼저 연결을 요청할 수 있다면 누구인가요?'],
  실패: ['고린도후서 4:7-9', '이번 실패가 끝이 아니라면 무엇을 다시 시작할 수 있을까요?'],
  분노: ['야고보서 1:19-20', '분노 아래에 숨은 상처나 두려움은 무엇인가요?'],
  감사: ['데살로니가전서 5:16-18', '오늘 받은 것 가운데 누구에게 흘려보낼 수 있는 감사가 있나요?'],
  믿음: ['마가복음 9:24', '믿음과 의심이 함께 있다면 하나님께 가장 정직하게 말하고 싶은 것은 무엇인가요?'],
};
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let session = null;
let topic = '믿음';
let chatHistory = [];
let conversationId = null;
let journeys = [];
let groups = [];

function authUrl() {
  const url = new URL(cfg.authUrl || 'https://ekodi.kr/auth/?site=bible');
  url.searchParams.set('site', 'bible');
  url.searchParams.set('return_to', `${location.origin}${location.pathname}`);
  return url.href;
}

async function handoff() {
  if (!sb || !location.hash) return;
  const params = new URLSearchParams(location.hash.slice(1));
  const token = params.get('ekodi_token');
  if (!token) return;
  const { error } = await sb.auth.verifyOtp({ token_hash: token, type: params.get('ekodi_type') || 'email' });
  window.history.replaceState({}, document.title, location.pathname);
  if (error) throw error;
}

function renderIdentity() {
  const button = $('#authButton');
  if (!enabled) {
    button.textContent = '격리 스테이징';
    button.disabled = true;
    return;
  }
  button.disabled = false;
  // 로그인하면 이름·로그아웃은 공통 머리글이 한 번만 보여 준다. 이 버튼에 '로그아웃'을 쓰면
  // 공통 머리글이 이미 있는 것으로 보고 자기 로그아웃을 빼므로, 로그인 용도로만 쓴다.
  button.hidden = Boolean(session);
}

// 로그아웃한 뒤에는 이 탭에 남은 이전 회원의 대화를 지운다.
async function forgetSignedOutTalk() {
  if (session || !conversationId) return;
  clearTalk(sessionStorage);
  await openTopic();
}

function showView(name, push = true) {
  $$('.view').forEach(view => view.classList.toggle('active', view.id === `view-${name}`));
  $$('[data-view]').forEach(button => button.classList.toggle('active', button.dataset.view === name));
  if (push) window.history.replaceState({}, '', BASE_PATH + '/' + name);
  if (name !== 'conversation') player.stop();
  if (name === 'journey') loadJourneyArea();
  if (name === 'together') loadTogetherArea();
}

function renderTopics() {
  const host = $('#topicGrid');
  host.innerHTML = TOPICS.map(item => `<button type="button" class="topic ${item === topic ? 'active' : ''}" data-topic="${item}">${item}</button>`).join('');
  $$('[data-topic]', host).forEach(button => {
    button.onclick = () => {
      if (topic !== button.dataset.topic) {
        topic = button.dataset.topic;
      }
      renderTopics();
      applyGuide();
    };
  });
}

function applyGuide() {
  const [ref, question] = GUIDES[topic] || GUIDES.믿음;
  $('#todayTitle').textContent = `${topic}, 말씀과 함께 바라보기`;
  $('#todayQuestion').textContent = question;
  $('#todayScripture').textContent = ref;
}

async function getPlan(id) {
  const response = await fetch(`${BASE_PATH}/api/bible/plans/${id}/data`);
  if (!response.ok) throw new Error('reading_plan_unavailable');
  return response.json();
}

// 읽기표에서 고른 방식(맥체인·1독)의 오늘 본문. 본문마다 바로 읽거나 대화를 연다.
async function loadDailyReadingPlan() {
  const status = $('#dailyReadingStatus');
  const list = $('#dailyReadingList');
  try {
    const [plan, paceData] = await Promise.all([getPlan('mccheyne'), getPlan('whole-bible')]);
    const today = todaySelection({ plan, paceData, storage: localStorage, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    list.replaceChildren(...today.readings.map((reading, index) => {
      const item = document.createElement('li');
      item.classList.toggle('is-read', today.done.has(reading.key));
      const column = document.createElement('span');
      column.textContent = reading.columnKo;
      const label = document.createElement('strong');
      label.textContent = reading.label;
      const read = document.createElement('a');
      read.href = `${BASE_PATH}/plan#read=${encodeURIComponent(reading.column)}`;
      read.textContent = '읽기';
      read.setAttribute('aria-label', `${reading.label} 읽기`);
      const talk = document.createElement('button');
      talk.type = 'button';
      talk.textContent = '대화';
      talk.setAttribute('aria-label', `${reading.label} 말씀으로 대화하기`);
      talk.onclick = () => startTalk(anchorFrom([reading], { paceId: today.paceId, next: today.readings.slice(index + 1) }));
      item.append(column, label, read, talk);
      return item;
    }));
    list.hidden = !today.readings.length;
    status.textContent = today.note || `${today.date.replaceAll('-', '. ')} · ${today.title}`;
  } catch {
    list.hidden = true;
    status.textContent = '읽기표를 열어 오늘의 본문을 확인해 주세요.';
  }
}

async function loadToday() {
  applyGuide();
  if (!enabled) return;
  const { data } = await sb.from('bible_content_plans')
    .select('title,question,scripture_ref,practice_prompt')
    .eq('tenant_slug', cfg.tenantSlug || 'ekodi-church')
    .eq('is_active', true)
    .lte('active_date', new Date().toISOString().slice(0, 10))
    .order('active_date', { ascending: false })
    .limit(1);
  if (data?.[0]) {
    $('#todayTitle').textContent = data[0].title;
    $('#todayQuestion').textContent = data[0].question;
    $('#todayScripture').textContent = data[0].scripture_ref;
  }
}

// 답의 성경 근거. 본문은 서버가 개역한글 원문에서 읽어 보낸 것이다.
function groundList(grounds) {
  const box = document.createElement('div');
  box.className = 'grounds';
  const title = document.createElement('small');
  title.textContent = '함께 볼 근거 말씀';
  box.append(title, ...grounds.map(ground => {
    const item = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = `${ground.ref} · ${ground.value}`;
    const text = document.createElement('p');
    text.textContent = ground.text;
    item.append(summary, text);
    return item;
  }));
  return box;
}

// 모임 소개. 참여를 원한다고 하면 서버가 홈페이지 주소와 연락처까지 담아 보낸다.
function invitationBox(card) {
  const box = document.createElement('div');
  box.className = 'invitation';
  const line = (tag, text) => { const node = document.createElement(tag); node.textContent = text; return node; };
  box.append(line('small', card.kind === 'join' ? '함께해 주세요' : '함께 읽고 나누는 자리'));
  for (const item of card.gatherings) {
    const row = document.createElement('p');
    row.append(line('strong', `${item.name} · ${item.when}`), line('span', `${item.host} · ${item.about}`));
    if (item.url) {
      const link = line('a', item.url.replace('https://', ''));
      link.href = item.url;
      row.append(link);
    }
    box.append(row);
  }
  if (card.contact) {
    const row = document.createElement('p');
    const phone = line('a', card.contact.phone);
    phone.href = `tel:${card.contact.phone.replaceAll('-', '')}`;
    row.append(line('strong', `문의 · ${card.contact.name}`), phone, line('span', card.place), line('span', card.note));
    box.append(row);
  } else {
    const button = line('button', '참여하고 싶어요');
    button.type = 'button';
    button.className = 'ghost';
    button.onclick = () => submitMessage('모임에 참여하고 싶어요');
    box.append(button);
  }
  return box;
}

// 소개는 한 대화에 한 번, 일주일에 한 번을 넘기지 않는다. 직접 물으시면 언제든 안내한다.
const INVITED_KEY = 'ekodi.bible.talk.invited';
function recentlyInvited() {
  if (chatHistory.some(item => item.invitation)) return true;
  try { return Date.now() - Number(localStorage.getItem(INVITED_KEY) || 0) < 7 * 86400000; } catch { return false; }
}

function bubble(role, text, follow = true, ai = false, grounds = [], invitation = null) {
  const node = document.createElement('div');
  node.className = `bubble ${role}`;
  node.innerHTML = `<small>${role === 'user' ? '나' : ai ? '에코디언AI' : '말씀대화'}</small>${esc(text).replace(/\n/g, '<br>')}`;
  if (grounds.length) node.append(groundList(grounds));
  if (invitation) node.append(invitationBox(invitation));
  $('#chat').append(node);
  if (follow) node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---- 말씀 닻: 대화 위에 펼쳐 둔 본문 ----
// anchor = { label, segments | reference, keys?, paceId?, next?, verse?, topic? }
let anchor = null;
let sending = false;
let chapterAt = 0;
let shownPassage = null;
let passageToken = 0;
const planStore = (() => { try { return JSON.parse(localStorage.getItem(PLAN_STORE_KEY) || '{}') || {}; } catch { return {}; } })();
const player = createBiblePlayer(window, {
  speed: safeSpeed(planStore.speed), narrator: planStore.narrator,
  onChange: ({ status, index }) => {
    $('#talkListen').textContent = status === 'playing' ? '멈춤' : status === 'paused' ? '이어 듣기' : '듣기';
    const on = status === 'playing' || status === 'paused';
    $$('#talkVerses p').forEach((node, at) => node.classList.toggle('is-reading', on && at === index));
  },
});

function rememberTalk(draft = '') {
  saveTalk(sessionStorage, { anchor, topic, chapterAt, conversationId, history: chatHistory.slice(-20), draft });
}

function focusLabel() {
  if (anchor?.verse) return anchor.verse.label;
  return shownPassage?.citation || anchor?.label || '';
}

function pickVerse(verse) {
  const same = anchor.verse?.verse === verse.verse && anchor.verse?.chapter === verse.chapter && anchor.verse?.book === verse.book;
  anchor.verse = same ? null : verse;
  renderFocus();
  rememberTalk();
}
function renderFocus() {
  $('#conversationScripture').textContent = focusLabel();
  const picked = anchor?.verse;
  $$('#talkVerses p').forEach(node => {
    const on = Boolean(picked && shownPassage && picked.book === shownPassage.book.id && picked.chapter === shownPassage.chapter && Number(node.dataset.verse) === picked.verse);
    node.classList.toggle('is-picked', on);
    node.setAttribute('aria-pressed', String(on));
  });
  if (anchor && !sending) renderStarters();
}

async function showChapter(index) {
  const token = ++passageToken;
  chapterAt = index;
  player.stop();
  shownPassage = null;
  const host = $('#talkVerses');
  host.textContent = '본문을 불러오는 중입니다.';
  $$('#talkChapters button').forEach((button, at) => button.setAttribute('aria-pressed', String(at === index)));
  const segment = anchor.segments?.[index];
  const params = new URLSearchParams({ provider: 'KRV1961' });
  if (segment) for (const key of ['book', 'chapter', 'verseStart', 'verseEnd']) { if (segment[key]) params.set(key, String(segment[key])); }
  if (!segment) params.set('reference', anchor.reference);
  try {
    const response = await fetch(`${BASE_PATH}/api/bible/passage?${params}`);
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.error || 'passage_unavailable');
    if (token !== passageToken) return;
    shownPassage = data;
    host.replaceChildren(...data.verses.map(verse => {
      const node = document.createElement('p');
      node.dataset.verse = String(verse.verse);
      node.tabIndex = 0;
      node.setAttribute('role', 'button');
      const number = document.createElement('sup');
      number.textContent = String(verse.verse);
      node.append(number, ` ${verse.text}`);
      const pick = () => pickVerse({ book: data.book.id, chapter: data.chapter, verse: verse.verse, label: `${data.book.name} ${data.chapter}:${verse.verse}` });
      node.onclick = pick;
      node.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pick(); } };
      return node;
    }));
    host.scrollTop = 0;
    player.load(data.verses.map(verse => ({ text: verse.text, at: { book: data.book.id, chapter: data.chapter, verse: verse.verse } })));
    $('#talkListen').hidden = !player.supported;
    renderFocus();
    const picked = $('#talkVerses .is-picked');
    if (picked) host.scrollTop = picked.offsetTop - host.offsetTop - 12;
  } catch (error) {
    if (token !== passageToken) return;
    console.error('talk passage', error);
    host.textContent = '본문을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
    $('#talkListen').hidden = true;
    renderFocus();
  }
}

function renderAfterTalk() {
  const done = $('#talkDone');
  done.hidden = !anchor.keys?.length;
  const read = isRead(localStorage, anchor);
  done.textContent = read ? '읽음 표시됨' : '읽음으로 표시';
  done.disabled = read;
  const next = anchor.next?.[0];
  $('#talkNext').hidden = !next;
  $('#talkNext').textContent = next ? `다음 본문 · ${next.label}` : '';
}

function renderStarters() {
  const starters = talkStarters({
    topic: anchor.topic, verse: anchor.verse?.verse, label: shownPassage?.citation || anchor.label,
    history: chatHistory, suggested: chatHistory.at(-1)?.suggestions,
  });
  $('#talkStarters').replaceChildren(...starters.map(text => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.onclick = () => submitMessage(text, true);
    return button;
  }));
}

function greeting() {
  if (anchor.topic) return anchor.question;
  return anchor.verse
    ? `${anchor.verse.label}에 마음이 머무셨군요. 어떤 말이나 장면이 붙들던가요?`
    : `${anchor.label}, 함께 펼쳤습니다. 마음에 머문 절이 있다면 눌러 주세요. 아래 질문으로 시작해도 좋습니다.`;
}

// saved가 있으면 다녀온 대화를 이어서, 없으면 새 대화로 연다.
async function openAnchor(next, saved = null) {
  anchor = next;
  if (next.topic) topic = next.topic;
  conversationId = saved?.conversationId || null;
  chatHistory = Array.isArray(saved?.history) ? saved.history.filter(item => typeof item?.content === 'string') : [];
  $('#chat').innerHTML = '';
  $('#aiNotice').textContent = '';
  $('#talkLabel').textContent = anchor.label;
  $('#conversationTitle').textContent = anchor.topic ? `${anchor.topic}에서 말씀으로` : '읽은 말씀으로 대화하기';
  if (!chatHistory.length) chatHistory.push({ role: 'assistant', content: greeting() });
  for (const item of chatHistory) bubble(item.role === 'user' ? 'user' : 'assistant', item.content, false, item.ai, item.grounds || [], item.invitation || null);
  const chapters = $('#talkChapters');
  const segments = anchor.segments || [];
  chapters.hidden = segments.length < 2;
  const books = new Set(segments.map(segment => segment.book));
  chapters.replaceChildren(...segments.map((segment, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = books.size > 1 ? `${BOOK_NAMES[segment.book]} ${segment.chapter}` : `${segment.chapter}${segment.book === 'PSA' ? '편' : '장'}`;
    button.onclick = () => { anchor.verse = null; void showChapter(index); rememberTalk(); };
    return button;
  }));
  renderStarters();
  renderAfterTalk();
  $('#message').value = saved?.draft || '';
  const verseAt = segments.findIndex(segment => segment.book === anchor.verse?.book && segment.chapter === anchor.verse?.chapter);
  const at = verseAt >= 0 ? verseAt : Math.min(Number(saved?.chapterAt) || 0, Math.max(0, segments.length - 1));
  await showChapter(at);
}

async function startTalk(next) {
  showView('conversation');
  window.scrollTo({ top: 0 });
  const opening = openAnchor(next);
  rememberTalk();
  await opening;
}

function topicAnchor() {
  const reference = $('#todayScripture').textContent || (GUIDES[topic] || GUIDES.믿음)[0];
  return { label: reference, reference, topic, question: $('#todayQuestion').textContent };
}
function openTopic() { return openAnchor(topicAnchor()); }

async function ensureConversation() {
  if (!session || conversationId) return conversationId;
  const { data, error } = await sb.from('bible_conversations').insert({
    user_id: session.user.id,
    tenant_slug: cfg.tenantSlug || 'ekodi-church',
    topic: anchor?.topic || '성경읽기',
    mode: 'guided',
  }).select('id').single();
  if (error) throw error;
  conversationId = data.id;
  return conversationId;
}

async function saveMessage(role, content, scriptureRef = '') {
  if (!session) return;
  const id = await ensureConversation();
  const { error } = await sb.from('bible_messages').insert({
    conversation_id: id,
    user_id: session.user.id,
    role,
    content,
    scripture_ref: scriptureRef,
  });
  if (error) throw error;
}

function loginGate(message) {
  // 적은 말을 이 탭에 남겨 두어 로그인하고 돌아오면 이어서 보낼 수 있다.
  rememberTalk(message);
  $('#message').value = message;
  const node = document.createElement('div');
  node.className = 'bubble assistant';
  const text = document.createElement('p');
  text.textContent = '로그인하면 이 말씀으로 대화를 이어갈 수 있습니다. 적어 주신 말은 그대로 남겨 두었습니다.';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'primary';
  button.textContent = '로그인하고 이어가기';
  button.onclick = () => location.assign(authUrl());
  node.append(text, button);
  $('#loginGate')?.remove();
  node.id = 'loginGate';
  $('#chat').append(node);
  node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function talkPassage() {
  if (!shownPassage) return null;
  return {
    book: shownPassage.book.id, chapter: shownPassage.chapter,
    verseStart: shownPassage.verseStart, verseEnd: shownPassage.verseEnd,
    verse: anchor.verse?.verse || null, reading: !anchor.topic,
  };
}

// 회원이 직접 고르는 답변 방식. 이 기기에 기억한다.
const AI_PREF_KEY = 'ekodi.bible.talk.ai';
function aiOn() { try { return localStorage.getItem(AI_PREF_KEY) !== 'off'; } catch { return true; } }
function showTalkMode(ai = aiOn()) { $('#modeBadge').textContent = ai ? '에코디언AI' : '기본 말씀대화'; }

async function sendMessage(message, starter = false) {
  if (enabled && !session) { loginGate(message); return; }
  const history = chatHistory.slice(-8);
  bubble('user', message);
  chatHistory.push({ role: 'user', content: message, starter });
  rememberTalk();
  await saveMessage('user', message, focusLabel());
  const token = session?.access_token || '';
  const response = await fetch(BASE_PATH + '/api/assist', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ message, topic: anchor.topic || '성경읽기', passage: talkPassage(), history: history.map(({ role, content }) => ({ role, content })), ai: aiOn(), invited: recentlyInvited() }),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && enabled) { loginGate(''); return; }
  const reply = data.reply || '지금은 AI 보조 기능 없이도 대화를 이어갈 수 있습니다. 이 이야기를 한 문장으로 더 말해 주시겠어요?';
  const ai = data.mode === 'ai';
  const grounds = Array.isArray(data.grounds) ? data.grounds : [];
  const invitation = data.invitation || null;
  if (invitation) { try { localStorage.setItem(INVITED_KEY, String(Date.now())); } catch { /* 이번 대화 기록으로만 판단 */ } }
  bubble('assistant', reply, true, ai, grounds, invitation);
  chatHistory.push({ role: 'assistant', content: reply, ai, grounds, invitation, suggestions: Array.isArray(data.suggestions) ? data.suggestions : [] });
  rememberTalk();
  await saveMessage('assistant', reply, data.scriptureRef || '');
  showTalkMode(ai);
  $('#aiNotice').textContent = data.notice || (Number.isInteger(data.remaining) ? `오늘 에코디언AI 대화 ${data.remaining}번 남음` : '');
}

async function submitMessage(message, starter = false) {
  if (sending || !message) return;
  sending = true;
  const controls = [$('#message'), ...$$('#talkStarters button, #chatForm button, #talkNext')];
  controls.forEach(control => { control.disabled = true; });
  $('#message').value = '';
  try { await sendMessage(message, starter); }
  catch (error) {
    console.error(error);
    bubble('assistant', '대화를 연결하지 못했습니다. 잠시 후 다시 시도하거나 Journey에 직접 기록해 주세요.');
  } finally {
    sending = false;
    controls.forEach(control => { control.disabled = false; });
    renderStarters();
  }
}

function journeyFromTalk() {
  showView('journey');
  const form = $('#journeyForm');
  form.reset();
  form.classList.remove('hidden');
  const mine = chatHistory.filter(item => item.role === 'user' && !item.starter).map(item => item.content);
  form.elements.title.value = `${focusLabel()} 묵상`.slice(0, 120);
  form.elements.topic.value = anchor.topic || '성경읽기';
  form.elements.scripture_ref.value = focusLabel().slice(0, 120);
  form.elements.reflection.value = mine.join('\n').slice(0, 4000);
  form.scrollIntoView({ behavior: 'smooth' });
}

async function loadJourneys() {
  const gate = $('#journeyGate');
  const host = $('#journeyList');
  if (!session) {
    gate.innerHTML = '<strong>로그인하면 Journey를 안전하게 저장합니다.</strong><p>개인 묵상과 기도, 실천 기록은 기본적으로 본인만 볼 수 있습니다.</p>';
    host.innerHTML = '';
    journeys = [];
    syncShareOptions();
    return;
  }
  gate.innerHTML = '';
  const { data, error } = await sb.from('bible_journeys').select('*').eq('user_id', session.user.id).order('created_at', { ascending: false }).limit(50);
  if (error) {
    gate.textContent = 'Journey를 불러오지 못했습니다.';
    return;
  }
  journeys = data || [];
  host.innerHTML = journeys.length ? journeys.map(journey => `
    <article class="record">
      <span class="meta">${esc(journey.topic)} · ${new Date(journey.created_at).toLocaleDateString('ko-KR')}</span>
      <h3>${esc(journey.title)}</h3>
      <p class="scripture">${esc(journey.scripture_ref)}</p>
      <p>${esc(journey.reflection || '')}</p>
      <button class="ghost" data-edit-journey="${journey.id}" type="button">이어 기록하기</button>
    </article>`).join('') : '<div class="empty">아직 Journey가 없습니다. 오늘의 대화에서 한 걸음을 기록해 보세요.</div>';
  $$('[data-edit-journey]').forEach(button => button.onclick = () => editJourney(button.dataset.editJourney));
  syncShareOptions();
}

function editJourney(id) {
  const journey = journeys.find(item => item.id === id);
  if (!journey) return;
  const form = $('#journeyForm');
  form.classList.remove('hidden');
  for (const key of ['id', 'title', 'topic', 'scripture_ref', 'reflection', 'prayer']) {
    if (form.elements[key]) form.elements[key].value = journey[key] || '';
  }
  form.scrollIntoView({ behavior: 'smooth' });
}

async function saveJourney(form) {
  if (!session) {
    location.assign(authUrl());
    return;
  }
  const data = new FormData(form);
  const id = String(data.get('id') || '');
  const payload = {
    user_id: session.user.id,
    tenant_slug: cfg.tenantSlug || 'ekodi-church',
    title: String(data.get('title') || '').trim(),
    topic: String(data.get('topic') || '').trim(),
    scripture_ref: String(data.get('scripture_ref') || '').trim(),
    reflection: String(data.get('reflection') || '').trim(),
    prayer: String(data.get('prayer') || '').trim(),
    status: 'practicing',
    updated_at: new Date().toISOString(),
  };
  let journeyId = id;
  if (id) {
    const { error } = await sb.from('bible_journeys').update(payload).eq('id', id).eq('user_id', session.user.id);
    if (error) throw error;
  } else {
    const { data: inserted, error } = await sb.from('bible_journeys').insert(payload).select('id').single();
    if (error) throw error;
    journeyId = inserted.id;
  }
  const practice = String(data.get('practice') || '').trim();
  if (practice) {
    const { error } = await sb.from('bible_practices').insert({ user_id: session.user.id, journey_id: journeyId, action_text: practice, due_date: data.get('followup_date') || null });
    if (error) throw error;
  }
  const followupDate = String(data.get('followup_date') || '');
  if (followupDate) {
    const { error } = await sb.from('bible_followups').insert({ user_id: session.user.id, journey_id: journeyId, prompt: '이 말씀을 어떻게 살아보았나요?', due_at: `${followupDate}T09:00:00+09:00` });
    if (error) throw error;
  }
  form.reset();
  form.classList.add('hidden');
  await loadJourneyArea();
}

async function loadFollowups() {
  const host = $('#followupList');
  if (!session) {
    host.innerHTML = '<div class="empty">로그인하면 예정된 돌아보기를 확인할 수 있습니다.</div>';
    return;
  }
  const { data, error } = await sb.from('bible_followups').select('id,journey_id,prompt,due_at,answered_at,answer').eq('user_id', session.user.id).order('due_at', { ascending: true }).limit(30);
  if (error) {
    host.innerHTML = '<div class="empty">돌아보기 일정을 불러오지 못했습니다.</div>';
    return;
  }
  const rows = data || [];
  host.innerHTML = rows.length ? rows.map(row => `
    <article class="record">
      <span class="meta">${new Date(row.due_at).toLocaleDateString('ko-KR')} · ${row.answered_at ? '기록 완료' : '돌아보기'}</span>
      <h3>${esc(row.prompt)}</h3>
      ${row.answered_at ? `<p>${esc(row.answer || '')}</p>` : `<form data-followup-form="${row.id}" class="inline-form"><input name="answer" maxlength="1200" placeholder="그 말씀을 어떻게 살아보았나요?" required><button class="primary" type="submit">기록</button></form>`}
    </article>`).join('') : '<div class="empty">예정된 돌아보기가 없습니다.</div>';
  $$('[data-followup-form]', host).forEach(form => {
    form.onsubmit = async event => {
      event.preventDefault();
      const answer = String(new FormData(form).get('answer') || '').trim();
      if (!answer) return;
      const { error: updateError } = await sb.from('bible_followups').update({ answer, answered_at: new Date().toISOString() }).eq('id', form.dataset.followupForm).eq('user_id', session.user.id);
      if (updateError) alert('돌아보기를 저장하지 못했습니다.');
      else await loadFollowups();
    };
  });
}

async function loadGroups() {
  const gate = $('#groupGate');
  const host = $('#groupList');
  if (!session) {
    gate.innerHTML = '<strong>공동체 기능은 로그인 후 사용할 수 있습니다.</strong><p>초대코드로 가족·소그룹·교회 모임에 연결할 수 있습니다.</p>';
    host.innerHTML = '';
    groups = [];
    syncShareOptions();
    return;
  }
  gate.innerHTML = '';
  const { data: members, error: memberError } = await sb.from('bible_group_members').select('group_id,role').eq('user_id', session.user.id);
  if (memberError) {
    gate.textContent = '공동체 정보를 불러오지 못했습니다.';
    return;
  }
  const ids = (members || []).map(item => item.group_id);
  if (!ids.length) {
    groups = [];
    host.innerHTML = '<div class="empty">아직 연결된 공동체가 없습니다.</div>';
    syncShareOptions();
    return;
  }
  const { data, error } = await sb.from('bible_groups').select('*').in('id', ids);
  if (error) {
    gate.textContent = '공동체 정보를 불러오지 못했습니다.';
    return;
  }
  groups = data || [];
  host.innerHTML = groups.map(group => `<article class="record"><span class="meta">${esc(group.kind)}</span><h3>${esc(group.name)}</h3><p>초대코드 <strong>${esc(group.invite_code)}</strong></p></article>`).join('');
  syncShareOptions();
}

async function loadSharedFeed() {
  const host = $('#sharedFeed');
  if (!session) {
    host.innerHTML = '<div class="empty">로그인하고 공동체에 참여하면 공유된 Journey가 표시됩니다.</div>';
    return;
  }
  const { data, error } = await sb.rpc('bible_shared_feed', { p_limit: 50 });
  if (error) {
    host.innerHTML = '<div class="empty">공동체 피드를 불러오지 못했습니다.</div>';
    return;
  }
  const rows = data || [];
  host.innerHTML = rows.length ? rows.map(row => `
    <article class="record">
      <span class="meta">${new Date(row.shared_at).toLocaleDateString('ko-KR')} · ${esc(row.topic || '말씀')}</span>
      <h3>${esc(row.title)}</h3>
      <p class="scripture">${esc(row.scripture_ref || '')}</p>
      <p>${esc(row.reflection || '')}</p>
      ${row.note ? `<p class="notice">나눔: ${esc(row.note)}</p>` : ''}
    </article>`).join('') : '<div class="empty">공동체에 명시적으로 공유된 Journey가 아직 없습니다.</div>';
}

function syncShareOptions() {
  $('#shareJourney').innerHTML = journeys.map(journey => `<option value="${journey.id}">${esc(journey.title)}</option>`).join('') || '<option value="">Journey 없음</option>';
  $('#shareGroup').innerHTML = groups.map(group => `<option value="${group.id}">${esc(group.name)}</option>`).join('') || '<option value="">공동체 없음</option>';
}

async function loadJourneyArea() {
  await Promise.all([loadJourneys(), loadFollowups()]);
}

async function loadTogetherArea() {
  await loadGroups();
  await loadSharedFeed();
}

async function refreshPrivate() {
  await Promise.all([loadJourneyArea(), loadTogetherArea()]);
}

$$('[data-view]').forEach(button => button.onclick = () => showView(button.dataset.view));
$('#authButton').onclick = () => location.assign(authUrl());
$('#startToday').onclick = () => startTalk(topicAnchor());
$('#chatForm').onsubmit = event => {
  event.preventDefault();
  void submitMessage(event.currentTarget.elements.message.value.trim());
};
$('#modeBadge').onclick = () => {
  const help = $('#modeHelp');
  help.hidden = !help.hidden;
  $('#modeBadge').setAttribute('aria-expanded', String(!help.hidden));
};
$('#aiSwitch').checked = aiOn();
$('#aiSwitch').onchange = event => {
  try { localStorage.setItem(AI_PREF_KEY, event.currentTarget.checked ? 'on' : 'off'); } catch { /* 저장소 차단: 이번 화면에만 적용되지 않음 */ }
  showTalkMode();
  $('#aiNotice').textContent = '';
};
showTalkMode();
$('#talkFold').onclick = () => {
  const body = $('#talkBody');
  body.hidden = !body.hidden;
  $('#talkFold').textContent = body.hidden ? '펼치기' : '접기';
  $('#talkFold').setAttribute('aria-expanded', String(!body.hidden));
};
$('#talkListen').onclick = () => { if (player.status === 'playing') player.pause(); else player.play(); };
$('#talkDone').onclick = () => {
  if (!markRead(localStorage, anchor)) { $('#aiNotice').textContent = '읽음을 표시하지 못했습니다. 읽기표에서 표시해 주세요.'; return; }
  renderAfterTalk();
  void loadDailyReadingPlan();
};
$('#talkJourney').onclick = journeyFromTalk;
$('#talkNext').onclick = () => { const [next, ...rest] = anchor.next || []; if (next) void startTalk({ ...next, next: rest }); };
window.addEventListener('pagehide', () => player.stop());
$('#newJourney').onclick = () => {
  const form = $('#journeyForm');
  form.reset();
  form.classList.remove('hidden');
  form.elements.topic.value = topic;
  form.elements.scripture_ref.value = (GUIDES[topic] || GUIDES.믿음)[0];
};
$('#cancelJourney').onclick = () => $('#journeyForm').classList.add('hidden');
$('#journeyForm').onsubmit = async event => {
  event.preventDefault();
  try { await saveJourney(event.currentTarget); }
  catch (error) { console.error(error); alert('Journey 저장에 실패했습니다.'); }
};
$('#createGroupForm').onsubmit = async event => {
  event.preventDefault();
  if (!session) { location.assign(authUrl()); return; }
  const formData = new FormData(event.currentTarget);
  const { error } = await sb.rpc('bible_create_group', {
    p_name: String(formData.get('name') || ''),
    p_kind: String(formData.get('kind') || 'small_group'),
    p_tenant_slug: cfg.tenantSlug || 'ekodi-church',
  });
  if (error) { alert('공동체를 만들지 못했습니다.'); return; }
  event.currentTarget.reset();
  await loadTogetherArea();
};
$('#joinGroupForm').onsubmit = async event => {
  event.preventDefault();
  if (!session) { location.assign(authUrl()); return; }
  const formData = new FormData(event.currentTarget);
  const { error } = await sb.rpc('bible_join_group', { p_invite_code: String(formData.get('invite_code') || '') });
  if (error) { alert('초대코드를 확인해 주세요.'); return; }
  event.currentTarget.reset();
  await loadTogetherArea();
};
$('#shareForm').onsubmit = async event => {
  event.preventDefault();
  if (!session) return;
  const formData = new FormData(event.currentTarget);
  const journeyId = String(formData.get('journey_id') || '');
  const groupId = String(formData.get('group_id') || '');
  if (!journeyId || !groupId) return;
  const { error } = await sb.from('bible_shared_journeys').insert({
    user_id: session.user.id,
    journey_id: journeyId,
    group_id: groupId,
    note: String(formData.get('note') || '').trim(),
  });
  if (error) alert(error.code === '23505' ? '이미 이 공동체에 공유한 Journey입니다.' : '공유하지 못했습니다.');
  else {
    event.currentTarget.elements.note.value = '';
    await loadSharedFeed();
    alert('선택한 Journey만 공동체에 공유했습니다.');
  }
};

renderTopics();
applyGuide();
renderIdentity();
await initBibleReader({ onTalk: startTalk }).catch(error => console.error('Bible reader init', error));
const pathParts = location.pathname.split('/').filter(Boolean);
const initial = pathParts[0] === 'bible' ? pathParts[1] : pathParts[0];
const initialView = initial === 'search' ? 'reader' : initial;
showView(['reader', 'conversation', 'journey', 'together'].includes(initialView) ? initialView : 'today', false);
void loadDailyReadingPlan();
// 다녀온 대화는 저장소 상태와 무관하게 먼저 연다.
const savedTalk = loadTalk(sessionStorage);
if (savedTalk) void openAnchor(savedTalk.anchor, savedTalk);
await loadToday().catch(error => console.error('bible today', error));
if (!anchor) void openTopic();
if (enabled) {
  try { await handoff(); } catch (error) { console.error('bible auth handoff', error); }
  const { data } = await sb.auth.getSession();
  session = data.session;
  renderIdentity();
  await forgetSignedOutTalk();
  await refreshPrivate();
  sb.auth.onAuthStateChange(async (_event, next) => {
    session = next;
    renderIdentity();
    await forgetSignedOutTalk();
    await refreshPrivate();
  });
}
