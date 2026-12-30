import { injectEkodiShell } from './ekodi-shell-injector.js';
import { bibleCorePolicy, bibleProviderCatalog, readBiblePassage, readBibleReference, searchBible } from './bible-core.js';
import { resolveDevotion, devotionShareText, isDevotionDate, seoulToday } from './devotional-activities.js';
import { approvedNarration } from './bible/devotion-ekodi-narration.js';
import DEVOTION_CARDS from './bible/og/manifest.json' with { type: 'json' };
import MCCHEYNE_PLAN from './bible/data/plans/mccheyne.json' with { type: 'json' };
import WHOLE_BIBLE_PLAN from './bible/data/plans/whole-bible.json' with { type: 'json' };
import { PLAN_BUNDLE } from './bible/plan-bundle.generated.js';
import { DEFAULT_TIMEZONE, READING_PLAN_POLICY_ID, isIsoDate, localDate, monthTable, readingsForDate, safeTimezone } from './bible/reading-plan.js';
import { runDevotionAutoAuthor } from './devotion-auto-author.js';
import { devotionAdminSession, devotionOverride, devotionViewer, saveDevotionOverride } from './devotional-admin-api.js';

const MAX_MESSAGE = 4000;
const MAX_HISTORY = 8;
import { chooseGrounds, ekodianInstructions, keepVerifiedReferences } from './bible-ekodian-voice.js';
import { invitationCard, invitationInstruction, invitationKind } from './bible-invitation.js';
import { freeBibleReply, hasProtectedInfo } from './bible-free-ai.js';
import { CRISIS, SUGGESTION_INSTRUCTION, splitSuggestions } from './bible/talk-starters.js';
import { NARRATION } from './bible/plan-audio.js';
const USER_AI_URL = 'https://ekodi.kr/api/user-ai/assist';
const CANONICAL_HOST = 'ekodi.kr';
const CANONICAL_PREFIX = '/bible';
const LEGACY_HOST = 'bible.ekodi.kr';

const TOPICS = {
  관계: ['골로새서 3:12-14', '지금 그 관계에서 가장 지키고 싶은 것은 무엇인가요?'],
  가족: ['에베소서 4:1-3', '가족에게 지금 가장 먼저 건넬 수 있는 작은 평화의 행동은 무엇인가요?'],
  돈: ['마태복음 6:25-34', '돈에 대한 염려 가운데 오늘 내가 통제할 수 있는 한 가지는 무엇인가요?'],
  일: ['골로새서 3:23-24', '오늘의 일을 사람의 평가보다 더 큰 의미와 연결한다면 무엇이 달라질까요?'],
  진로: ['잠언 3:5-6', '앞길 전체가 아니라 지금 분명히 걸을 수 있는 한 걸음은 무엇인가요?'],
  외로움: ['시편 139:1-12', '외로움 속에서 누군가에게 먼저 연결을 요청할 수 있다면 누구인가요?'],
  실패: ['고린도후서 4:7-9', '이번 실패가 끝이라고 말하지 않는다면 무엇을 다시 시작할 수 있을까요?'],
  분노: ['야고보서 1:19-20', '분노 아래에 숨은 상처나 두려움은 무엇인가요?'],
  감사: ['데살로니가전서 5:16-18', '오늘 받은 것 가운데 다른 사람에게 흘려보낼 수 있는 감사는 무엇인가요?'],
  믿음: ['마가복음 9:24', '믿음과 의심이 함께 있다면 지금 하나님께 가장 정직하게 말하고 싶은 것은 무엇인가요?'],
};

const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'content-security-policy': "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self'; img-src 'self' data: https:; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...SECURITY_HEADERS,
    },
  });
}

function runtimeConfig(env) {
  const dataEnabled = env.DATA_ENABLED === 'true' && Boolean(env.SUPABASE_URL && env.SUPABASE_PUBLISHABLE_KEY);
  return {
    dataEnabled,
    dataMode: env.DATA_MODE || 'isolated-staging',
    supabaseUrl: dataEnabled ? env.SUPABASE_URL : '',
    supabasePublishableKey: dataEnabled ? env.SUPABASE_PUBLISHABLE_KEY : '',
    authUrl: env.AUTH_URL || 'https://ekodi.kr/auth/?site=bible',
    tenantSlug: env.TENANT_SLUG || 'ekodi-church',
    canonicalUrl: 'https://ekodi.kr/bible',
    legacyAlias: 'https://bible.ekodi.kr',
  };
}

const READING_PLANS = { mccheyne: MCCHEYNE_PLAN };

function planSummary(plan) {
  return { id: plan.id, nameKo: plan.nameKo, nameEn: plan.nameEn, author: plan.author, columns: plan.columns, leapDay: plan.leapDay, modes: ['one-year', 'two-year'], provenance: plan.provenance };
}

function wholeBibleSummary(plan) {
  return { id: plan.id, nameKo: plan.nameKo, columns: plan.columns, modes: plan.paces.map(({ id, nameKo, days }) => ({ id, nameKo, days })), provenance: plan.provenance };
}

// The plan page and its files are served from the Worker bundle (not static assets), so a
// release never depends on new asset files propagating before the first production request.
const PLAN_FILES = {
  '/plan': ['html', 'text/html; charset=utf-8'],
  '/plan.html': ['html', 'text/html; charset=utf-8'],
  '/plan.css': ['css', 'text/css; charset=utf-8'],
  '/plan.js': ['js', 'text/javascript; charset=utf-8'],
  '/reading-plan.js': ['engine', 'text/javascript; charset=utf-8'],
  '/plan-audio.js': ['audio', 'text/javascript; charset=utf-8'],
  '/reading-talk.js': ['talk', 'text/javascript; charset=utf-8'],
  '/devotion-voice-catalog.js': ['voices', 'text/javascript; charset=utf-8'],
};

function planFileResponse(route, version = '') {
  const entry = PLAN_FILES[route];
  if (!entry) return null;
  return new Response(PLAN_BUNDLE[entry[0]], {
    status: 200,
    headers: { 'content-type': entry[1],
      // 버전이 붙은 주소만 잠시 저장한다. 화면과 버전 없는 주소는 매번 새로 확인한다.
      'cache-control': version && version === PLAN_BUNDLE.version ? 'public, max-age=86400' : 'no-cache',
      'x-ekodi-bible-plan': READING_PLAN_POLICY_ID },
  });
}

function planDataResponse(plan) {
  return new Response(JSON.stringify(plan), {
    status: 200,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600', ...SECURITY_HEADERS },
  });
}

function handleReadingPlan(url, planId, view) {
  // 성경 전체 1독 표는 시작일이 사람마다 달라 날짜별 조회 없이 정본 데이터만 제공한다.
  if (planId === WHOLE_BIBLE_PLAN.id && view === 'data') return planDataResponse(WHOLE_BIBLE_PLAN);
  const plan = READING_PLANS[planId];
  if (!plan) return json({ ok: false, error: 'plan_not_found' }, 404);
  if (view === 'data') return planDataResponse(plan);
  const tz = safeTimezone(url.searchParams.get('tz') || DEFAULT_TIMEZONE);
  const options = { mode: url.searchParams.get('mode') === 'two-year' ? 'two-year' : 'one-year', startYear: Number(url.searchParams.get('startYear')) || undefined };
  try {
    if (view === 'month') {
      const today = localDate(tz);
      const year = Number(url.searchParams.get('year') || today.slice(0, 4));
      const month = Number(url.searchParams.get('month') || today.slice(5, 7));
      return json({ ok: true, timezone: tz, ...monthTable(plan, year, month, options) });
    }
    const date = view === 'today' ? localDate(tz) : String(url.searchParams.get('date') || '');
    if (!isIsoDate(date)) return json({ ok: false, error: 'invalid_date' }, 400);
    return json({ ok: true, timezone: tz, plan: { id: plan.id, nameKo: plan.nameKo }, ...readingsForDate(plan, date, options) });
  } catch (error) {
    return json({ ok: false, error: error instanceof RangeError ? error.message : 'plan_error' }, 400);
  }
}

function clean(value, max = MAX_MESSAGE) {
  return String(value ?? '').replace(/[<>]/g, '').trim().slice(0, max);
}

function normalizeBiblePath(pathname) {
  if (pathname === CANONICAL_PREFIX || pathname === CANONICAL_PREFIX + '/') return '/';
  if (pathname.startsWith(CANONICAL_PREFIX + '/')) return pathname.slice(CANONICAL_PREFIX.length) || '/';
  return pathname;
}

function legacyCanonicalRedirect(url) {
  if (url.hostname.toLowerCase() !== LEGACY_HOST) return null;
  const suffix = url.pathname === '/' ? '' : url.pathname;
  const target = new URL('https://' + CANONICAL_HOST + CANONICAL_PREFIX + suffix);
  target.search = url.search;
  return Response.redirect(target.toString(), 308);
}

function requestAtPath(request, pathname) {
  const url = new URL(request.url);
  url.pathname = pathname;
  return new Request(url, request);
}

function topicGuide(topic) {
  return TOPICS[topic] || ['요한복음 1:14', '지금 삶에서 말씀과 함께 천천히 바라보고 싶은 것은 무엇인가요?'];
}

function fallbackReply(topic, message) {
  const [scriptureRef, question] = topicGuide(topic);
  const lead = message
    ? `“${clean(message, 180)}”라고 말씀하셨군요. 그 말을 서둘러 해석하지 않고 먼저 곁에 두겠습니다.`
    : '정답부터 말하기보다 지금의 이야기를 먼저 듣겠습니다.';
  return {
    reply: `${lead}\n\n${scriptureRef}을 함께 펼쳐볼 수 있습니다. ${question}`,
    scriptureRef,
  };
}

async function verifyUser(request, env) {
  const auth = request.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ') || !env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY) return null;
  try {
    const response = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { authorization: auth, apikey: env.SUPABASE_PUBLISHABLE_KEY },
    });
    if (!response.ok) return null;
    const user = await response.json();
    return user?.id ? user : null;
  } catch {
    return null;
  }
}

// 읽던 본문에서 고른 절이 잘리지 않도록, 그 절을 가운데 두고 앞뒤 절을 넓혀 간다.
export function scriptureWindow(verses, focusVerse, max = 1500) {
  const lines = (verses || []).map(verse => `${verse.verse} ${verse.text}`);
  let from = Math.max(0, (verses || []).findIndex(verse => verse.verse === focusVerse));
  let to = from;
  let size = lines[from]?.length || 0;
  for (let grew = true; grew;) {
    grew = false;
    if (to + 1 < lines.length && size + lines[to + 1].length < max) { to += 1; size += lines[to].length + 1; grew = true; }
    if (from > 0 && size + lines[from - 1].length < max) { from -= 1; size += lines[from].length + 1; grew = true; }
  }
  return lines.slice(from, to + 1).join('\n');
}

export function buildBiblePrompt({ topic, scriptureRef, scriptureText, history, message, reading = false, grounds = [], invite = '', limit = 3900 }) {
  const instructions = [
    '역할: EKODI 말씀대화의 성경 묵상 대화 도우미. 목회자나 교회를 대체하지 않는다.',
    ekodianInstructions(grounds),
    invitationInstruction(invite),
    '한국어로 따뜻하고 간결하게 답한다. 설교문처럼 길게 설명하지 말고 사용자의 말을 먼저 듣는다.',
    '성경 본문과 해석을 엄격히 구분한다. 제공된 본문은 KRV1961 원문이며 수정·교정·의역하거나 AI 문장을 성경본문처럼 제시하지 않는다.',
    '성경본문은 별도 scripture 필드로 표시되므로 답변에서는 본문 전체를 재출력하지 않는다. 필요한 경우 짧은 표현만 인용하고 반드시 해석임을 분명히 한다.',
    '하나님이 사용자에게 직접 특정 내용을 말씀하셨다고 선언하거나 예언하지 않는다.',
    '가능하면 연결된 본문을 근거로 3~7문장 안에서 답하고 마지막에는 사용자가 답할 수 있는 질문 하나를 둔다.',
    ...(reading ? ['사용자는 이 본문을 읽고 대화하러 왔다. 뜻이나 배경을 물으면 본문 안에서 먼저 답하고, 확실하지 않은 역사·배경은 모른다고 말한다. 답을 마치면 본문으로 다시 돌아가게 돕는다.'] : []),
    '개인정보 공개를 권하지 않는다. 공동체 공유는 사용자의 명시적 선택이 있을 때만 권한다.',
    ...(CRISIS.test(message) ? [] : [SUGGESTION_INSTRUCTION]),
    '자해·타해·학대·폭력·즉각적 위험이 드러나면 영적 조언만 하지 말고 지역 응급지원, 신뢰할 수 있는 사람, 전문기관의 도움을 함께 권한다.',
  ].join('\n');
  const tail = `\n\n현재 사용자 이야기: ${clean(message, 1200)}`;
  const lead = `${instructions}\n\n주제: ${clean(topic, 60)}\n연결 본문: ${clean(scriptureRef, 120)}\n검증된 성경본문(KRV1961, 원문 그대로):\n`;
  const scriptureRoom = Math.max(300, Math.min(1500, limit - lead.length - tail.length - 60));
  const head = `${lead}${clean(scriptureText, scriptureRoom) || '(본문 조회 실패, 참조만 사용)'}\n최근 대화:\n`;
  // 전체 한도 안에서 현재 이야기를 먼저 확보하고, 남는 자리에 최근 대화부터 채운다.
  let room = limit - head.length - tail.length;
  const recent = [];
  for (const item of (Array.isArray(history) ? history : []).slice(-MAX_HISTORY).reverse()) {
    const line = `${item?.role === 'assistant' ? '말씀대화' : '사용자'}: ${clean(item?.content || item?.text, 600)}`;
    if (line.length + 1 > room) break;
    recent.unshift(line);
    room -= line.length + 1;
  }
  return `${head}${recent.join('\n') || '(없음)'}${tail}`;
}

async function centralAiReply(request, context) {
  const auth = request.headers.get('authorization') || '';
  const response = await fetch(USER_AI_URL, {
    method: 'POST',
    headers: {
      authorization: auth,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      site: 'bible',
      intent: 'interactive',
      aiRequired: true,
      dataClass: 'private',
      message: buildBiblePrompt(context),
    }),
  });
  let data = null;
  try { data = await response.json(); } catch {}
  if (!response.ok || data?.mode !== 'ai' || !String(data?.text || '').trim()) return null;
  return {
    text: String(data.text).trim(),
    provider: data.provider || null,
    funding: data.funding || null,
    model: data.model || null,
  };
}

// 화면이 보낸 본문 위치는 참조로만 쓰고, 본문은 항상 서버가 개역한글 원문에서 다시 읽는다.
async function readingPassage(request, env, input) {
  if (!input || typeof input !== 'object') return null;
  const result = await readBiblePassage(request, env, {
    provider: 'KRV1961', book: clean(input.book, 20), chapter: input.chapter, verseStart: input.verseStart, verseEnd: input.verseEnd,
  }).catch(() => null);
  if (!result?.ok) return null;
  const focus = result.verses.find(verse => verse.verse === Number(input.verse));
  return {
    ref: focus ? `${result.book.name} ${result.chapter}:${focus.verse}` : result.citation,
    citation: result.citation,
    text: scriptureWindow(result.verses, focus?.verse),
    reading: input.reading === true,
  };
}

// 기본 말씀대화: AI 없이, 고른 질문에 맞춰 미리 준비한 묵상 길잡이를 건넨다.
const BASIC_GUIDES = [
  [/(쉽게|풀어|무슨 뜻|의미|핵심|한 문장|줄이면|정리|어려운 곳)/, ref => `${ref}을 소리 내어 두 번 읽어 보세요. 첫 번째는 누가 누구에게 무엇을 말하는지, 두 번째는 되풀이되는 말이 무엇인지 살펴보세요. 이 말씀을 한 문장으로 옮긴다면 어떻게 쓰시겠어요?`],
  [/(배경|당시|역사|앞뒤|누가 누구|왜 하셨|바로 앞)/, ref => `${ref}의 바로 앞과 뒤를 한 문단씩 더 읽어 보세요. 누가 말하고 있는지, 어떤 일이 막 지나갔는지가 배경을 알려 줍니다. 앞뒤 이야기에서 새로 보이는 것이 있나요?`],
  [/(실천|내 삶|제 삶|이어질|적용|어떻게 살|오늘 해|한 걸음|첫걸음|십 분)/, ref => `${ref}을 오늘 하루에 놓아 보세요. 오늘 만날 사람, 해야 할 일, 미뤄 둔 말 가운데 이 말씀이 닿는 곳은 어디인가요? 십 분 안에 할 수 있는 한 가지로 적어 보세요.`],
  [/기도/, ref => `${ref}의 한 구절을 그대로 기도의 첫 문장으로 삼아 보세요. 이어서 감사한 것 하나, 맡기고 싶은 것 하나를 천천히 말씀드려 보세요. 지금 가장 먼저 떠오르는 것은 무엇인가요?`],
  [/(마음을 먼저|들어 주세요$|이야기를 더|마음부터)/, () => '네, 먼저 듣겠습니다. 오늘 마음에 가장 오래 머문 일은 무엇이었나요? 정리되지 않은 말이어도 괜찮습니다.'],
];
function readingFallbackReply(scriptureRef, message = '') {
  const guide = BASIC_GUIDES.find(([pattern]) => pattern.test(message));
  return {
    reply: guide ? guide[1](scriptureRef) : `${scriptureRef}을 천천히 다시 읽어 보세요. 반복되는 말, 놀라운 장면, 마음이 멈추는 곳은 어디인가요? 떠오르는 그대로 적어 두셔도 좋습니다.`,
    scriptureRef,
  };
}
const BASIC_NOTICES = {
  off: 'AI 답변을 꺼 두셔서 기본 말씀대화로 이어갑니다.',
  protected: '비밀번호나 주민번호 같은 정보가 보여 AI로 보내지 않았습니다.',
  member_limit: '오늘 AI 대화 횟수를 모두 쓰셨습니다. 내일 오전 9시부터 다시 AI가 답합니다.',
  service_limit: '오늘 에코디 무료 AI 한도에 도달했습니다. 내일 오전 9시부터 다시 AI가 답합니다.',
};

async function handleAssist(request, env, ctx) {
  let body = null;
  try { body = await request.json(); } catch { return json({ error: 'INVALID_JSON' }, 400); }
  const message = clean(body?.message);
  const topic = clean(body?.topic, 60) || '믿음';
  if (!message) return json({ error: 'MESSAGE_REQUIRED' }, 400);

  const user = await verifyUser(request, env);
  if (!user) {
    return json({
      ok: false,
      error: 'authentication_required',
      authenticated: false,
      notice: '로그인 후 말씀대화를 이용할 수 있습니다.',
    }, 401);
  }

  const passage = await readingPassage(request, env, body?.passage);
  const [guideRef] = topicGuide(topic);
  const scriptureRef = passage?.ref || guideRef;
  const fallback = passage ? readingFallbackReply(passage.ref, message) : fallbackReply(topic, message);
  const scripture = passage ? null : await readBibleReference(request, env, scriptureRef, 'KRV1961').catch(() => null);
  const scriptureText = passage ? passage.text : (scripture?.ok ? scriptureWindow(scripture.verses) : '');
  const context = {
    message,
    topic,
    scriptureRef,
    scriptureText,
    reading: Boolean(passage?.reading),
    history: Array.isArray(body?.history) ? body.history : [],
  };
  const turn = context.history.filter(item => item?.role === 'user').length;
  const grounds = (await Promise.all(chooseGrounds({ message, topic, scriptureRef, turn }).map(async ground => {
    const verse = await readBibleReference(request, env, ground.ref, 'KRV1961').catch(() => null);
    return verse?.ok ? { ...ground, text: verse.verses.map(item => item.text).join(' ') } : null;
  }))).filter(Boolean);
  context.grounds = grounds;
  context.invite = invitationKind(message, { invited: body?.invited === true });
  const invitation = invitationCard(context.invite);
  let suggestions = [];
  const verifiedText = raw => {
    const split = splitSuggestions(raw);
    if (split.suggestions.length) suggestions = split.suggestions;
    return keepVerifiedReferences(split.reply, [passage?.citation || scriptureRef, ...grounds.map(ground => ground.ref)]);
  };
  const answer = ai => json({
    ok: true,
    mode: 'ai',
    degraded: false,
    authenticated: true,
    reply: ai.text,
    suggestions,
    scriptureRef,
    grounds,
    invitation,
    scripture: scripture?.ok ? scripture : null,
    provider: ai.provider,
    funding: ai.funding,
    model: ai.model,
    remaining: ai.remaining ?? null,
    notice: '',
  });

  // 순서: 에코디 무료 AI → 회원 등급에 포함된 AI → 기본 말씀대화
  let reason = body?.ai === false ? 'off' : hasProtectedInfo(message) ? 'protected' : '';
  if (!reason) {
    const free = await freeBibleReply(env, { userId: user.id, prompt: buildBiblePrompt({ ...context, limit: 5000 }), check: verifiedText, waitUntil: ctx?.waitUntil?.bind(ctx) });
    if (free.state === 'ok') return answer({ ...free, provider: 'cloudflare-workers-ai', funding: 'ekodi-free' });
    reason = free.state;
    try {
      const ai = await centralAiReply(request, context);
      const text = ai ? verifiedText(ai.text) : '';
      if (text) return answer({ ...ai, text });
    } catch (error) {
      console.error('Bible central AI gateway error', error);
    }
  }

  return json({
    ok: true,
    mode: 'free_assist',
    degraded: true,
    authenticated: true,
    ...fallback,
    grounds,
    invitation,
    scripture: scripture?.ok ? scripture : null,
    reason,
    notice: BASIC_NOTICES[reason] || 'AI가 잠시 응답하지 않아 기본 말씀대화로 이어갑니다. 조금 뒤 다시 물어보시면 AI가 답합니다.',
  });
}

async function handleBibleApi(request, env, url, ctx) {
  if (url.pathname === '/api/bible/devotion' && request.method === 'PUT') {
    return saveDevotionOverride(request, env, await devotionAdminSession(request, env), resolveDevotion, ctx);
  }
  if (request.method !== 'GET') return json({ ok:false, error:'method_not_allowed' }, 405);
  if (url.pathname === '/api/bible/devotion/me') {
    // Role discovery for the devotion page admin menu; private and never cached.
    const viewer = await devotionViewer(request, env);
    return json({ ok:true, ...viewer, canEditDevotion:viewer.superAdmin });
  }
  if (url.pathname === '/api/bible/plans') {
    return json({ ok: true, policy: READING_PLAN_POLICY_ID, plans: [planSummary(MCCHEYNE_PLAN), wholeBibleSummary(WHOLE_BIBLE_PLAN)] });
  }
  const planMatch = url.pathname.match(/^\/api\/bible\/plans\/([a-z0-9-]+)\/(today|day|month|data)$/);
  if (planMatch) return handleReadingPlan(url, planMatch[1], planMatch[2]);
  if (url.pathname === '/api/bible/providers') {
    return json({ ok:true, policy:bibleCorePolicy(), providers:bibleProviderCatalog() });
  }
  if (url.pathname === '/api/bible/passage') {
    const reference = clean(url.searchParams.get('reference'), 120);
    const provider = clean(url.searchParams.get('provider') || url.searchParams.get('translation'), 30) || 'KRV1961';
    const result = reference
      ? await readBibleReference(request, env, reference, provider)
      : await readBiblePassage(request, env, {
          provider,
          bookId:clean(url.searchParams.get('book'), 40),
          chapter:Number(url.searchParams.get('chapter')),
          verseStart:Number(url.searchParams.get('verseStart') || url.searchParams.get('verse')) || null,
          verseEnd:Number(url.searchParams.get('verseEnd')) || null,
        });
    return json(result, result.ok ? 200 : 400);
  }
  if (url.pathname === '/api/bible/devotion') {
    const date = clean(url.searchParams.get('date'), 10);
    const selectedDate = date || seoulToday();
    if (!isDevotionDate(selectedDate)) return json({ok:false,error:'invalid_date'},400);
    const administrator = await devotionAdminSession(request, env);
    // Security gate: client date controls never confer future-day access.
    if (selectedDate > seoulToday() && !administrator)
      return json({ok:false,error:'future_unavailable',today:seoulToday()},403);
    const devotion = resolveDevotion(selectedDate);
    if (devotion.error === 'invalid_date') return json({ok:false,...devotion},400);
    if (devotion.found) {
      const override = await devotionOverride(env,selectedDate);
      if (override && (override.status === 'published' || administrator)) {
        devotion.activities = override.activities;
        devotion.activitySource = 'editorial-override';
      }
      if (administrator) devotion.admin = {
        canEdit:true, revision:Number(override?.revision||0),
        status:override?.status||'source', email:administrator.email
      };
      devotion.scripture = await Promise.all(devotion.passageParts.map(part =>
        readBibleReference(request, env, part, 'KRV1961').catch(() => ({ ok:false, error:'scripture_unavailable', reference:part }))));
    }
    const response = json({ ok:true, ...devotion, today:seoulToday() }, devotion.found ? 200 : 404);
    response.headers.set('cache-control',administrator?'private, no-store':'public, max-age=300, s-maxage=300');
    return response;
  }
  if (url.pathname === '/api/bible/search') {
    const result = await searchBible(request, env, url.searchParams.get('q'), url.searchParams.get('limit'));
    return json(result, result.ok ? 200 : 400);
  }
  return json({ ok:false, error:'not_found' }, 404);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[ch]));
}

// Share card (1200x630): a dated card for months rendered by scripts/render-devotion-cards.mjs,
// otherwise the generic card. Cards hold only the public scripture list (date, title, passage).
export function devotionCardUrl(devotion) {
  const month = devotion?.found ? String(devotion.date || '').slice(0, 7) : '';
  const dated = month && Array.isArray(DEVOTION_CARDS.months) && DEVOTION_CARDS.months.includes(month);
  return `https://ekodi.kr/bible/og/${dated ? `${devotion.date}.jpg` : DEVOTION_CARDS.generic || 'devotion.jpg'}`;
}

export function devotionMetaTags(devotion) {
  const title = '에코디 묵상나눔';
  const description = '오늘의 말씀과 묵상을 함께 나눕니다.';
  const url = devotion.shareUrl || 'https://ekodi.kr/bible/devotion';
  return [
    `<link rel="canonical" href="${escapeHtml(url)}">`,
    '<meta property="og:type" content="article">',
    '<meta property="og:site_name" content="에코디">',
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(url)}">`,
    '<meta property="og:locale" content="ko_KR">',
    `<meta property="og:image" content="${escapeHtml(devotionCardUrl(devotion))}">`,
    '<meta property="og:image:type" content="image/jpeg">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    `<meta property="og:image:alt" content="${escapeHtml(devotion.found ? `에코디 묵상나눔 ${devotion.passage}` : '에코디 묵상나눔')}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:image" content="${escapeHtml(devotionCardUrl(devotion))}">`,
    `<meta name="twitter:title" content="${escapeHtml(title)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
  ].join('\n  ');
}

async function devotionPage(request, env, dateValue) {
  // HTML/Open Graph preview must not reveal future-day scripture or application.
  const devotion = isDevotionDate(dateValue) && dateValue > seoulToday()
    ? {found:false,date:dateValue,shareUrl:'https://ekodi.kr/bible/devotion'}
    : resolveDevotion(dateValue);
  // Workers Static Assets may canonicalise "/devotion.html" to "/devotion"; accept either form.
  let asset = await assetFor(request, env, '/devotion');
  if (!asset.ok) asset = await assetFor(request, env, '/devotion.html');
  if (!asset.ok) return asset;
  const title = '에코디 묵상나눔';
  const html = (await asset.text())
    .replace('<title>에코디 묵상나눔</title>', `<title>${escapeHtml(title)}</title>`)
    .replace('<!--EKODI_DEVOTION_META-->', devotionMetaTags(devotion));
  const headers = new Headers(asset.headers);
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(html, { status: devotion.error === 'invalid_date' ? 404 : 200, headers });
}

function withHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) headers.set(key, value);
  if (response.status >= 400) headers.set('cache-control', 'no-store');
  else if (!headers.has('cache-control')) {
    headers.set('cache-control', response.headers.get('content-type')?.includes('text/html') ? 'no-cache' : 'public, max-age=300');
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function assetFor(request, env, path) {
  const url = new URL(request.url);
  url.pathname = path;
  return env.ASSETS.fetch(new Request(url, request));
}


/* Reviewed EKODI narration is public only for published dates. Asset bytes
   remain separate from protected bookstore audio and are never synthesized
   on request. No manifest or unapproved file is exposed by direct asset URL. */
export async function publicDevotionNarration(request,env,internalPath) {
  const matched = internalPath.match(/^\/narration\/(\d{4}-\d{2}-\d{2})\/(manifest\.json|male\.mp3|female\.mp3)$/);
  const deny = (status,msg) => new Response(JSON.stringify({ok:false,error:msg}),{
    status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...SECURITY_HEADERS}
  });
  if (!matched) return deny(404,'not_found');
  if (!['GET','HEAD'].includes(request.method)) return deny(405,'method_not_allowed');
  const [,date,file] = matched;
  if (!isDevotionDate(date) || date>seoulToday()) return deny(404,'not_available');
  const read=new Request(new URL('/narration/'+date+'/manifest.json',request.url),{method:'GET'});
  let meta;
  try {
    const res=await env.ASSETS.fetch(read);
    if (!res.ok) return deny(404,'not_available');
    meta=await res.json();
  } catch{return deny(404,'not_available');}
  if (!approvedNarration(meta,date)) return deny(404,'not_available');
  if (file==='manifest.json') {
    return new Response(request.method==='HEAD'?null:JSON.stringify(meta),{
      status:200,headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=300',...SECURITY_HEADERS}
    });
  }
  const asset=await assetFor(request,env,'/narration/'+date+'/'+file);
  if (!asset.ok) return deny(404,'not_available');
  const headers=new Headers(asset.headers);
  headers.set('content-type','audio/mpeg');
  headers.set('cache-control','public, max-age=3600');
  for(const [key,val] of Object.entries(SECURITY_HEADERS))headers.set(key,val);
  return new Response(request.method==='HEAD'?null:asset.body,{status:asset.status,headers});
}

// BIBLE-NARRATION-KRV-001: 미리 녹음한 개역한글 낭독(기본 제공 AI 음성). 요청 때 음성을 만들지 않는다.
// 휴대폰 재생기가 절 위치로 건너뛸 수 있도록 부분 요청(Range)에 답한다.
export async function bibleNarration(request, env, internalPath, release = NARRATION) {
  if (!['GET', 'HEAD'].includes(request.method)) return json({ ok: false, error: 'method_not_allowed' }, 405);
  const match = internalPath.match(/^\/narration\/krv\/((?:male|female)\/[A-Z0-9]{3}\/[1-9]\d{0,2}\.(mp3|json))$/);
  if (!match || !release.ready || !env.NARRATION?.get) return json({ ok: false, error: 'not_available' }, 404);
  const key = `_bible/narration/krv/v1/${match[1]}`;
  const wanted = match[2] === 'mp3' && request.method === 'GET' ? String(request.headers.get('range') || '').match(/^bytes=(\d*)-(\d*)$/) : null;
  let range;
  if (wanted && (wanted[1] || wanted[2])) {
    const size = (await env.NARRATION.head(key))?.size;
    if (!size) return json({ ok: false, error: 'not_available' }, 404);
    const from = wanted[1] ? Number(wanted[1]) : Math.max(0, size - Number(wanted[2]));
    const to = wanted[1] && wanted[2] ? Math.min(Number(wanted[2]), size - 1) : size - 1;
    if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}`, ...SECURITY_HEADERS } });
    range = { from, to, size };
  }
  const object = request.method === 'HEAD' ? await env.NARRATION.head(key)
    : await env.NARRATION.get(key, range ? { range: { offset: range.from, length: range.to - range.from + 1 } } : undefined);
  if (!object) return json({ ok: false, error: 'not_available' }, 404);
  const length = range ? range.to - range.from + 1 : object.size;
  return new Response(object.body || null, {
    status: range ? 206 : 200,
    headers: {
      'content-type': match[2] === 'mp3' ? 'audio/mpeg' : 'application/json; charset=utf-8',
      'content-length': String(length), 'accept-ranges': 'bytes', etag: object.httpEtag || '',
      ...(range ? { 'content-range': `bytes ${range.from}-${range.to}/${range.size}` } : {}),
      'cache-control': 'public, max-age=86400', ...SECURITY_HEADERS,
    },
  });
}

export default {
  // DEVOTION-AUTO-AUTHOR-001: 공통본문이 등록된 날짜 가운데 묵상 원고가 없는 날을 미리 써 둔다.
  async scheduled(controller, env, ctx) {
    const job = runDevotionAutoAuthor(env, { now: new Date(Number(controller?.scheduledTime || Date.now())), waitUntil: promise => ctx?.waitUntil?.(promise) })
      .then(result => console.log('devotion auto author', JSON.stringify(result)))
      .catch(error => console.error('devotion auto author failed', String(error?.message || error).slice(0, 200)));
    if (ctx?.waitUntil) ctx.waitUntil(job); else await job;
  },
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const legacyRedirect = legacyCanonicalRedirect(url);
    if (legacyRedirect) return legacyRedirect;
    const internalUrl = new URL(url);
    internalUrl.pathname = normalizeBiblePath(url.pathname);
    if (internalUrl.pathname === '/health') {
      return json({
        ok: true,
        service: 'ekodi-bible-conversation',
        surface: 'scripture-conversation',
        areas: ['today', 'devotion', 'reader', 'search', 'conversation', 'journey', 'together'],
        privacyDefault: 'private',
        explicitSharing: true,
        providerIndependent: true,
        centralUserAi: true,
        bibleCore: bibleCorePolicy(),
        bibleProviders: bibleProviderCatalog().map(provider => ({ id:provider.id, mode:provider.mode })),
        dataMode: runtimeConfig(env).dataMode,
        canonicalPath: CANONICAL_PREFIX,
        legacyAlias: LEGACY_HOST,
        ekodiShell: true,
      });
    }
    if (internalUrl.pathname === '/config.js') {
      return new Response(`window.EKODI_BIBLE_CONFIG=${JSON.stringify(runtimeConfig(env))};`, {
        headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store', ...SECURITY_HEADERS },
      });
    }
    if (internalUrl.pathname.startsWith('/narration/krv/')) return bibleNarration(request, env, internalUrl.pathname);
    if (internalUrl.pathname.startsWith('/narration/')) return publicDevotionNarration(request, env, internalUrl.pathname);
    if (internalUrl.pathname.startsWith('/api/bible/')) return handleBibleApi(request, env, internalUrl, ctx);
    if (internalUrl.pathname === '/api/assist' && request.method === 'POST') return handleAssist(request, env, ctx);
    if (internalUrl.pathname === '/admin' || internalUrl.pathname === '/admin/') return Response.redirect('https://ekodi.kr/admin/system/aiops', 307);

    let response;
    const route = internalUrl.pathname.replace(/\/$/, '');
    const devotionMatch = route.match(/^\/devotion(?:\/([^/]+))?$/);
    if (devotionMatch) response = await devotionPage(request, env, devotionMatch[1] && isDevotionDate(devotionMatch[1]) ? devotionMatch[1] : (devotionMatch[1] ? 'invalid' : ''));
    else if (route === '/devotion.html') response = Response.redirect('https://ekodi.kr/bible/devotion', 308);
    else if (PLAN_FILES[route]) response = planFileResponse(route, internalUrl.searchParams.get('v'));
    else if (route === '/data/plans/mccheyne.json') response = planDataResponse(MCCHEYNE_PLAN);
    else if (['/today', '/reader', '/search', '/conversation', '/journey', '/together'].includes(route)) response = await assetFor(request, env, '/');
    else response = await env.ASSETS.fetch(requestAtPath(request, internalUrl.pathname));
    return injectEkodiShell(withHeaders(response), 'bible');
  },
};
