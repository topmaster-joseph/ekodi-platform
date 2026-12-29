// 전자문서 「각자 검토」(CGMA-EDOC-REVIEW-001, 2026-12-29 회장 지시).
// 모이지 않고 임원이 각자 링크로 문서를 읽고 안건마다 찬성·반대·기권과 의견을 낸 뒤 서명한다.
// - 순서가 없다. 요청을 시작하면 모든 검토자의 링크가 함께 열린다.
// - 마지막 한 사람이 마칠 때까지 다른 사람의 의견과 집계는 관리자를 포함해 누구에게도 보내지 않는다(제출 여부만 보인다).
// - 모두 마치면 결과가 정해지고, 상인회 문서는 같은 묶음에서 정회원 「회의록」 탭에 공개된다(가결 안건과 찬반 수만).
// - 가결 기준: 기권을 뺀 의견의 과반 찬성.
import { ensureMinutesSchema } from './cgma-minutes-api.js';

export const REVIEW_ANSWERS=Object.freeze({yes:'찬성',no:'반대',abstain:'기권'});
const clean=value=>typeof value==='string'?value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim():'';
export const isReview=doc=>doc?.mode==='review';

export function validateReviewItems(list){
  if(!Array.isArray(list)||list.length<1||list.length>20)return null;
  const items=list.map(clean);
  return items.every(x=>x&&[...x].length<=300)?items:null;
}
export function validateReview(body,items){
  const answers=body?.answers;
  if(!Array.isArray(answers)||answers.length!==items.length||!answers.every(a=>typeof a==='string'&&Object.hasOwn(REVIEW_ANSWERS,a)))return null;
  const opinion=clean(body.opinion);
  return [...opinion].length<=500?{answers,opinion}:null;
}
export function tally(items,reviews){
  return items.map((text,i)=>{
    const count=k=>reviews.filter(r=>r.answers[i]===k).length;
    const yes=count('yes'),no=count('no'),abstain=count('abstain');
    return {text,yes,no,abstain,passed:yes>no};
  });
}
export const insertItems=(env,docId,items,stamp)=>env.DB.prepare('INSERT INTO cgma_edoc_review_items (doc_id,items_json,created_at) VALUES (?,?,?)').bind(docId,JSON.stringify(items),stamp);
export async function loadItems(env,docId){
  const row=await env.DB.prepare('SELECT items_json FROM cgma_edoc_review_items WHERE doc_id=?').bind(docId).first();
  try{return JSON.parse(row?.items_json||'[]')}catch{return []}
}
export async function loadReviews(env,docId){
  const rows=(await env.DB.prepare('SELECT seq,answers_json,opinion FROM cgma_edoc_reviews WHERE doc_id=? ORDER BY seq').bind(docId).all())?.results||[];
  return rows.map(r=>({seq:Number(r.seq),answers:JSON.parse(r.answers_json),opinion:r.opinion}));
}
/** 화면에 보낼 검토 정보. 문서가 완료되기 전에는 안건만 보낸다. */
export async function reviewView(env,doc,signers){
  const items=await loadItems(env,doc.id);
  if(doc.status!=='completed')return {items,done:signers.filter(s=>s.status==='signed').length,total:signers.length};
  const reviews=await loadReviews(env,doc.id),by=new Map(signers.map(s=>[Number(s.seq),s]));
  return {items,done:signers.length,total:signers.length,results:tally(items,reviews),
    reviews:reviews.map(r=>({...r,role_title:by.get(r.seq)?.role_title||'',signer_name:by.get(r.seq)?.signer_name||''}))};
}
export const insertReview=(env,{docId,seq,review,stamp,guard})=>env.DB.prepare(`INSERT INTO cgma_edoc_reviews (doc_id,seq,answers_json,opinion,created_at) SELECT ?,?,?,?,? WHERE ${guard.sql}`)
  .bind(docId,seq,JSON.stringify(review.answers),review.opinion,stamp,...guard.binds);

/** 상인회 정회원 회의록으로 공개할 내용. 누가 어떻게 답했는지와 의견은 넣지 않는다. */
export function minutesDocument(doc,signers,results,stamp){
  const day=new Date(Date.parse(stamp)+9*3600*1000).toISOString().slice(0,10);
  const line=r=>`${r.text} : ${r.passed?'가결':'부결'} (찬성 ${r.yes}, 반대 ${r.no}, 기권 ${r.abstain})`;
  return {meetingDate:day,kind:'임원회의',title:`${doc.title} (전자문서 의결)`.slice(0,120),
    summary:`모이지 않고 임원 ${signers.length}명이 전자문서로 각자 검토했습니다. 기권을 뺀 과반 찬성으로 정했습니다.\n${results.map(line).join('\n')}`.slice(0,2000),
    body:`전자문서 ${doc.doc_no}\n\n${doc.content_kind==='text'?doc.body_text:''}`.slice(0,20000),
    attendees:signers.map(s=>`${s.role_title} ${s.signer_name}`).join(', ').slice(0,500),sharePhotos:false,
    decisions:results.map(r=>({text:r.text.slice(0,500),status:r.passed?'agreed':'disputed'}))};
}
export const prepareMinutes=env=>ensureMinutesSchema(env.DB);
export function publishMinutes(env,{doc,signers,results,stamp,guard}){
  const actor=`edoc:${doc.doc_no}`,json=JSON.stringify(minutesDocument(doc,signers,results,stamp)),day=JSON.parse(json).meetingDate;
  return env.DB.prepare(`INSERT INTO cgma_minutes(id,meeting_date,state,version,revision,draft_json,approved_json,approved_revision,approved_by,approved_at,created_by,created_at,updated_by,updated_at)
    SELECT ?,?,'approved',1,1,?,?,1,?,?,?,?,?,? WHERE ${guard.sql}`).bind(doc.id,day,json,json,actor,stamp,actor,stamp,actor,stamp,...guard.binds);
}
