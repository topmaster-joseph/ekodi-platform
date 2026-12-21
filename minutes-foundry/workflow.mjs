// EKODI Minutes — provider-independent meeting record state machine.
// No I/O, actual recording, STT, delivery, persistence or authority issuance.
// A future server adapter MUST load an authenticated tenant-bound principal,
// active roles, participant/room ownership, and atomically CAS state.version.
// Never pass identity/capability or recipient membership from a request body.
export const MINUTES_CONTRACT = 'ekodi.minutes.workflow.v1';
const MAX_PEOPLE = 100;
const MAX_EVENTS = 500;
const ID = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
export class MinutesError extends Error {
  constructor(code) { super(code); this.name = 'MinutesError'; this.code = code; }
}
const requireThat = (ok, code) => { if (!ok) throw new MinutesError(code); };
const isId = v => typeof v === 'string' && ID.test(v);
const validDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const text = (v, max, required = false) => {
  requireThat(typeof v === 'string' && v.length <= max && (!required || !!v.trim()), 'invalid_text');
  return v.trim();
};
const ids = v => {
  requireThat(Array.isArray(v) && v.length <= MAX_PEOPLE && v.every(isId) && new Set(v).size === v.length, 'invalid_people');
  return [...v];
};
const list = (v, max) => { requireThat(Array.isArray(v) && v.length <= max, 'invalid_list'); return v; };
const copy = v => structuredClone(v);
function scope(actor, workspaceId, capability) {
  requireThat(isId(workspaceId) && actor && isId(actor.personId) && actor.workspaceId === workspaceId && actor.active === true && actor.principalType === 'person', 'workspace_access_denied');
  requireThat(Array.isArray(actor.capabilities) && actor.capabilities.includes(capability), 'capability_denied');
}
function document(input) {
  requireThat(input && typeof input === 'object', 'invalid_document');
  return {
    title: text(input.title, 200, true),
    summary: text(input.summary ?? '', 10000),
    // An explicit pending/unresolved distinction prevents AI-generated text becoming an official decision.
    decisions: list(input.decisions ?? [], 100).map(d => {
      requireThat(['proposed','agreed','deferred','disputed'].includes(d?.status), 'invalid_decision_status');
      return { text: text(d.text, 1000, true), status: d.status, evidenceRef: text(d.evidenceRef ?? '', 120) };
    }),
    tasks: list(input.tasks ?? [], 100).map(t => {
      requireThat(t && (t.assigneeId === null || isId(t.assigneeId)) && (t.dueDate === null || (typeof t.dueDate === 'string' && /^\d{4}-\d\d-\d\d$/.test(t.dueDate) && validDate(t.dueDate+'T00:00:00.000Z'))), 'invalid_task');
      return { text: text(t.text, 1000, true), assigneeId: t.assigneeId, dueDate: t.dueDate };
    }),
  };
}
function validateDoc(doc, roster) {
  requireThat(doc.tasks.every(t => t.assigneeId === null || roster.includes(t.assigneeId)), 'task_assignee_not_in_roster');
  // Non-evidenced proposed/disputed items are kept in the record, not auto-promoted to agreed.
  requireThat(doc.decisions.every(d => d.status !== 'agreed' || d.evidenceRef.length > 0), 'agreed_decision_requires_evidence');
}
function stamp(state, actor, event, at) {
  requireThat(validDate(at), 'invalid_time');
  requireThat(state.history.length < MAX_EVENTS, 'event_limit');
  requireThat(state.history.length === 0 || at >= state.history.at(-1).at, 'nonmonotonic_time');
  state.version++;
  // Intentionally no raw speech, emails, URLs or unbounded free text in audit metadata.
  state.history.push({ event, actorId: actor.personId, version: state.version, revision: state.revision, at });
  return state;
}
export function createMinutes(config, actor, at) {
  requireThat(config && isId(config.id), 'invalid_record_id');
  scope(actor, config.workspaceId, 'minutes:create');
  requireThat(['offline','meet','upload','manual'].includes(config.sourceKind), 'invalid_source');
  // Source room linkage requires a trusted server-side adapter proof, not a caller-supplied ID.
  requireThat(config.sourceKind !== 'meet' || (isId(config.verifiedRoomId) && actor.verifiedRoomId === config.verifiedRoomId), 'room_not_verified');
  requireThat(config.sourceKind === 'meet' || config.verifiedRoomId == null, 'unexpected_room');
  const participants = ids(config.participants), reviewers = ids(config.reviewers);
  requireThat(participants.includes(actor.personId) && participants.includes(config.approverId) && reviewers.every(id => participants.includes(id)), 'invalid_roster');
  requireThat(reviewers.length > 0 && !reviewers.includes(config.approverId), 'independent_review_required');
  const draft = document(config.document);
  validateDoc(draft, participants);
  return stamp({ contract: MINUTES_CONTRACT, id: config.id, workspaceId: config.workspaceId, sourceKind: config.sourceKind,
    roomId: config.verifiedRoomId ?? null, ownerId: actor.personId, participants, reviewers, approverId: config.approverId,
    state: 'draft', revision: 1, version: 0, draft, checks: [], views: [], revisions: [], approved: null, history: [] }, actor, 'created', at);
}
export function editMinutes(state, input, actor, expectedVersion, at) {
  return change(state, actor, expectedVersion, at, 'minutes:edit', 'edited', next => {
    requireThat(next.ownerId === actor.personId, 'editor_denied');
    requireThat(['draft','review','changes_requested'].includes(next.state), 'record_frozen');
    const draft = document(input); validateDoc(draft, next.participants);
    requireThat(next.revisions.length < 50, 'revision_limit');
    next.revisions.push({ revision: next.revision, document: next.draft, checks: next.checks });
    next.draft = draft; next.revision++; next.checks = []; next.views = []; next.state = 'draft';
  });
}
function change(state, actor, expectedVersion, at, capability, event, apply) {
  requireThat(state?.contract === MINUTES_CONTRACT, 'invalid_record');
  scope(actor, state.workspaceId, capability);
  requireThat(Number.isSafeInteger(expectedVersion) && expectedVersion === state.version, 'stale_version');
  requireThat(state.participants.includes(actor.personId), 'participant_denied');
  const next = copy(state); apply(next); return stamp(next, actor, event, at);
}
export function submitReview(state, actor, expectedVersion, at) {
  return change(state, actor, expectedVersion, at, 'minutes:edit', 'review_requested', next => {
    requireThat(next.ownerId === actor.personId && next.state === 'draft', 'submit_denied');
    requireThat(next.draft.summary || next.draft.decisions.length, 'empty_record');
    next.state = 'review';
  });
}
export function acknowledgeReading(state, actor, expectedVersion, at) {
  return change(state, actor, expectedVersion, at, 'minutes:read', 'read_acknowledged', next => {
    requireThat(['review','changes_requested','approved'].includes(next.state), 'read_ack_not_available');
    requireThat(!next.views.some(v => v.personId === actor.personId && v.revision === next.revision), 'already_acknowledged');
    next.views.push({ personId: actor.personId, revision: next.revision, at });
  });
}
export function reviewMinutes(state, review, actor, expectedVersion, at) {
  return change(state, actor, expectedVersion, at, 'minutes:review', 'review_submitted', next => {
    requireThat(next.state === 'review' && next.reviewers.includes(actor.personId), 'review_denied');
    requireThat(review?.revision === next.revision, 'stale_revision');
    requireThat(['confirmed','changes_requested'].includes(review.outcome), 'invalid_review_outcome');
    requireThat(!next.checks.some(c => c.personId === actor.personId), 'already_reviewed');
    const comment = text(review.comment ?? '', 2000, review.outcome === 'changes_requested');
    next.checks.push({ personId: actor.personId, revision: next.revision, outcome: review.outcome, comment, at });
    if (review.outcome === 'changes_requested') next.state = 'changes_requested';
  });
}
export function approveMinutes(state, actor, expectedVersion, at) {
  return change(state, actor, expectedVersion, at, 'minutes:approve', 'approved', next => {
    requireThat(next.state === 'review' && next.approverId === actor.personId, 'approval_denied');
    requireThat(next.reviewers.every(id => next.checks.some(c => c.personId === id && c.revision === next.revision && c.outcome === 'confirmed')), 'review_incomplete');
    next.approved = { revision: next.revision, approvedAt: at, approvedBy: actor.personId, document: copy(next.draft) };
    next.state = 'approved';
  });
}
// A private in-workspace share projection only. Does not send or create a token.
// The server adapter must re-check both the recipient's active workspace access and its own delivery policy on every actual send/read.
export function approvedShareEnvelope(state, actor, recipient, expectedVersion, at) {
  requireThat(state?.contract === MINUTES_CONTRACT, 'invalid_record');
  scope(actor, state.workspaceId, 'minutes:share');
  scope(recipient, state.workspaceId, 'minutes:read');
  requireThat(state.participants.includes(actor.personId) && actor.personId === state.approverId, 'share_denied');
  requireThat(state.participants.includes(recipient.personId), 'recipient_denied');
  requireThat(state.state === 'approved' && state.approved && expectedVersion === state.version, 'approved_current_version_required');
  requireThat(validDate(at) && at >= state.approved.approvedAt, 'invalid_time');
  const doc = state.approved.document;
  // No raw audio, transcript, review comments, recipient contact details, private history, or participant IDs.
  return { contract: MINUTES_CONTRACT, workspaceId: state.workspaceId, recordId: state.id,
    revision: state.approved.revision, recipientId: recipient.personId,
    dedupeKey: JSON.stringify([state.workspaceId,state.id,state.approved.revision,recipient.personId]),
    snapshot: { title: doc.title, summary: doc.summary, decisions: doc.decisions.map(({text,status})=>({text,status})), tasks: doc.tasks.map(({text,dueDate})=>({text,dueDate})) },
    approvedAt: state.approved.approvedAt, deliveryStatus: 'not_sent', externalDelivery: false };
}
