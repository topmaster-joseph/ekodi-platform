// 에코디학습 콘텐츠 원본 레지스트리 (과제 #12480 2단계)
//
// 원칙
// - 원본을 복제하지 않는다. 에코디학습 트랙과 에코디교육 공개 과정 카탈로그를 참조해 메타데이터만 만든다.
// - 권리는 용도별로 따로 판단한다: 개인 학습, 강의용, 편집, 재배포, 상업 이용.
// - 확인되지 않은 권리는 허용하지 않는다(fail-closed). 서버가 판단하고, 화면은 결과만 보여 준다.
// - AI나 운영자가 만들었다는 사실만으로 '검증됨'으로 표시하지 않는다.
import educationCatalog from './education/courses/catalog.json' with { type: 'json' };

export const CONTENT_REGISTRY_SCHEMA_VERSION = 1;

export const CONTENT_FIELDS = Object.freeze([
  { id: 'ai-digital', ko: 'AI·디지털·프로그래밍' },
  { id: 'business', ko: '경영·경제·창업' },
  { id: 'marketing', ko: '마케팅·소상공인' },
  { id: 'humanities', ko: '인문학·철학' },
  { id: 'theology', ko: '신학·성경' },
  { id: 'language', ko: '언어·외국어' },
  { id: 'science', ko: '과학·기술' },
  { id: 'education-research', ko: '교육·연구' },
  { id: 'health-life', ko: '건강·생활' },
  { id: 'culture-arts', ko: '문화·예술' },
  { id: 'finance', ko: '금융·재무' },
  { id: 'community', ko: '지역사회·공동체' },
  { id: 'career', ko: '직업·진로·전문역량' },
  { id: 'safety', ko: '안전·보건' },
]);

export const CONTENT_LEVELS = Object.freeze([
  { id: 'basic', ko: '기본', access: 'ekodi_id_free' },
  { id: 'professional', ko: '전문', access: 'subscription' },
  { id: 'advanced', ko: '고급', access: 'subscription' },
  { id: 'community', ko: '창작·나눔', access: 'creator_defined' },
]);

export const USE_PURPOSES = Object.freeze([
  { id: 'personal_learning', ko: '개인 학습' },
  { id: 'teaching', ko: '강의용 이용' },
  { id: 'edit', ko: '편집' },
  { id: 'redistribute', ko: '재배포' },
  { id: 'commercial', ko: '상업 이용' },
]);

// 권리 값: 'open' = 누구나 허용, 'grant:<이용권>' = 해당 이용권 보유 시 허용, 'unverified' = 허용하지 않음
export const VERIFICATION_STATES = Object.freeze([
  { id: 'draft', ko: '초안' },
  { id: 'review_pending', ko: '검토 대기' },
  { id: 'issues_found', ko: '수정 필요 사항 발견' },
  { id: 'expert_review_required', ko: '전문가 검토 필요' },
  { id: 'verified', ko: '검증 완료' },
  { id: 'withdrawn', ko: '사용 중단' },
]);

const PURPOSE_IDS = new Set(USE_PURPOSES.map((p) => p.id));
const TRACK_FIELD = { 'ai-foundations': 'ai-digital', 'small-business-ai': 'marketing', 'ekodi-builder': 'ai-digital' };
const COURSE_FIELD = { 'ai-digital': 'ai-digital', safety: 'safety', experience: 'community' };

const EKODI_ORIGINAL_RIGHTS = Object.freeze({
  personal_learning: 'open',
  teaching: 'grant:educator_teaching',
  edit: 'grant:educator_edit',
  redistribute: 'unverified',
  commercial: 'unverified',
});

const UNVERIFIED_RIGHTS = Object.freeze({
  personal_learning: 'unverified',
  teaching: 'unverified',
  edit: 'unverified',
  redistribute: 'unverified',
  commercial: 'unverified',
});

function trackEntries(tracks) {
  const entries = [];
  for (const track of tracks || []) {
    for (const skill of track.skills || []) {
      entries.push({
        id: `learn.${track.id}.${skill.id}`,
        title: skill.title?.ko || skill.id,
        service: 'learn',
        field: TRACK_FIELD[track.id] || 'ai-digital',
        level: 'basic',
        type: 'interactive',
        language: 'ko',
        version: '1',
        source: { kind: 'learning-track', ref: `/api/learning/catalog#${track.id}/${skill.id}`, url: 'https://ekodi.kr/learn/' },
        creator: 'EKODI',
        rightsHolder: 'EKODI',
        license: 'ekodi-original',
        verification: 'review_pending',
        visibility: 'public',
        rights: EKODI_ORIGINAL_RIGHTS,
        competencies: [track.id, skill.id],
        minutes: skill.minutes || null,
        updatedAt: null,
      });
    }
  }
  return entries;
}

function courseEntries(catalog) {
  return (catalog?.courses || []).map((course) => {
    const thirdParty = Boolean(course.publisher);
    const hasIssues = Array.isArray(course.reviewFlags) && course.reviewFlags.length > 0;
    const field = COURSE_FIELD[(course.fields || [])[0]] || (thirdParty ? 'safety' : 'education-research');
    return {
      id: `edu.course.${course.id}`,
      title: course.title,
      service: 'edu',
      field,
      level: 'basic',
      type: thirdParty ? 'ppt' : 'course',
      language: 'ko',
      version: String(course.year || '1'),
      source: { kind: 'education-course-catalog', ref: `/edu/courses/catalog.json#${course.id}`, url: `https://ekodi.kr/edu/courses/${course.id}/` },
      creator: thirdParty ? course.publisher : 'EKODI',
      rightsHolder: thirdParty ? course.publisher : 'EKODI',
      license: thirdParty ? 'third-party-unverified' : 'ekodi-original',
      verification: hasIssues ? 'issues_found' : 'review_pending',
      visibility: thirdParty && !course.publishedToPublic ? 'metadata_only' : 'public',
      rights: thirdParty ? UNVERIFIED_RIGHTS : EKODI_ORIGINAL_RIGHTS,
      competencies: course.fields || [],
      minutes: course.durationMinutes || null,
      updatedAt: course.registeredAt || null,
    };
  });
}

export function buildContentRegistry({ tracks = [], catalog = educationCatalog } = {}) {
  return Object.freeze([...trackEntries(tracks), ...courseEntries(catalog)].map((entry) => Object.freeze(entry)));
}

// 교육자 이용권(무료). 에코디교육 등록 강사 명단(EDU_INSTRUCTOR_EMAILS, 관리자 등록)에 있는
// 에코디 계정에만 부여한다. 학습 완료·자기 점수·구독 기간으로는 부여하지 않으며 결제와 연결되지 않는다.
export const EDUCATOR_GRANTS = Object.freeze(['educator_teaching', 'educator_edit']);
export function educatorGrants(instructor) {
  return instructor && instructor.email ? [...EDUCATOR_GRANTS] : [];
}

// 서버 측 이용 판단. grants는 이후 3단계 이용권 체계에서 채워진다(지금은 비어 있음).
export function evaluateContentUse(entry, purpose, grants = []) {
  if (!entry) return { allowed: false, reason: 'content_not_found' };
  if (!PURPOSE_IDS.has(purpose)) return { allowed: false, reason: 'unknown_purpose' };
  if (entry.verification === 'withdrawn') return { allowed: false, reason: 'content_withdrawn' };
  const rule = entry.rights?.[purpose] || 'unverified';
  if (rule === 'open') return { allowed: true, reason: 'open_use' };
  if (rule.startsWith('grant:')) {
    const grant = rule.slice('grant:'.length);
    return grants.includes(grant)
      ? { allowed: true, reason: 'grant_held', grant }
      : { allowed: false, reason: 'grant_required', grant };
  }
  return { allowed: false, reason: 'rights_not_verified' };
}

function publicView(entry) {
  const { rights, ...rest } = entry;
  return { ...rest, uses: Object.fromEntries(USE_PURPOSES.map((p) => [p.id, rights[p.id] === 'open' ? 'open' : rights[p.id].startsWith('grant:') ? 'grant_required' : 'not_verified'])) };
}

function summary(registry) {
  const count = (key) => registry.reduce((acc, e) => ({ ...acc, [e[key]]: (acc[e[key]] || 0) + 1 }), {});
  return { total: registry.length, byService: count('service'), byVerification: count('verification'), byLevel: count('level') };
}

// GET /api/learning/content            — 공개 메타데이터 목록 (q, field, level, service 필터)
// GET /api/learning/content/<id>       — 한 건의 메타데이터
// GET /api/learning/content/<id>/use?purpose=... — 서버가 용도별 이용 가능 여부를 판단
export async function handleLearningContent(url, { registry, respond, identify, resolveGrants = async () => [] }) {
  const rest = url.pathname.slice('/api/learning/content'.length).replace(/^\/+/, '');
  if (!rest) {
    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const filters = ['field', 'level', 'service'].map((k) => [k, url.searchParams.get(k)]).filter(([, v]) => v);
    const entries = registry.filter((e) => (!q || `${e.title} ${e.competencies.join(' ')}`.toLowerCase().includes(q)) && filters.every(([k, v]) => e[k] === v));
    return respond({
      schemaVersion: CONTENT_REGISTRY_SCHEMA_VERSION,
      service: 'ekodi-learning-content-registry',
      summary: summary(registry),
      fields: CONTENT_FIELDS,
      levels: CONTENT_LEVELS,
      purposes: USE_PURPOSES,
      verificationStates: VERIFICATION_STATES,
      entries: entries.map(publicView),
    }, 200);
  }
  if (rest === 'grants') {
    const who = await identify();
    if (!who) return respond({ error: 'learning_auth_required' }, 401);
    const grants = await resolveGrants(who);
    return respond({ grants, educator: grants.length > 0, source: grants.length ? 'edu_registered_instructor' : null, paid: false }, 200);
  }
  const [rawId, action] = rest.split('/');
  const id = decodeURIComponent(rawId || '');
  const entry = registry.find((e) => e.id === id);
  if (!entry) return respond({ error: 'content_not_found' }, 404);
  if (!action) return respond({ entry: publicView(entry) }, 200);
  if (action !== 'use') return respond({ error: 'learning_endpoint_not_found' }, 404);
  const purpose = url.searchParams.get('purpose') || '';
  const anonymous = evaluateContentUse(entry, purpose, []);
  if (anonymous.allowed || anonymous.reason !== 'grant_required') {
    return respond({ id, purpose, ...anonymous }, anonymous.allowed ? 200 : anonymous.reason === 'unknown_purpose' ? 400 : 403);
  }
  const who = await identify();
  if (!who) return respond({ id, purpose, allowed: false, reason: 'learning_auth_required', grant: anonymous.grant }, 401);
  const decision = evaluateContentUse(entry, purpose, await resolveGrants(who));
  return respond({ id, purpose, ...decision }, decision.allowed ? 200 : 403);
}
