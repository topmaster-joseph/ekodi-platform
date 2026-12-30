// 전자문서 「각자 검토」 본인 확인(CGMA-EDOC-IDENTITY-001, 2026-12-30 회장 지시).
// 개인 링크에 더해, 검토자마다 지정한 에코디(구글) 계정으로 로그인한 사람만 의결할 수 있다.
// 링크를 모두 볼 수 있는 관리자나 링크를 전달받은 사람도 다른 검토자 대신 의결할 수 없다.
import { principalFromSupabaseRequest } from './ekodi-principal.js';

const EMAIL=/^[^\s@,<>"']{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/;
/** 한 사람에게 계정을 두 개까지 쉼표로 적을 수 있다. 빈 값은 아직 정하지 않은 것, null은 잘못된 값. */
export function normalizeAccounts(value){
  if(value==null||value==='')return '';
  if(typeof value!=='string')return null;
  const list=[...new Set(value.toLowerCase().split(',').map(x=>x.trim()).filter(Boolean))];
  return list.length<=2&&list.every(x=>EMAIL.test(x))?list.join(','):null;
}
export const maskAccounts=value=>String(value||'').split(',').filter(Boolean).map(x=>{const [id,host]=x.split('@');return `${id.slice(0,2)}***@${host}`;}).join(', ');
export async function loadAccounts(env,docId){
  const rows=(await env.DB.prepare('SELECT seq,email FROM cgma_edoc_signer_accounts WHERE doc_id=? ORDER BY seq').bind(docId).all())?.results||[];
  return new Map(rows.map(r=>[Number(r.seq),r.email]));
}
export const insertAccount=(env,docId,seq,email,guard=null)=>env.DB.prepare(`INSERT INTO cgma_edoc_signer_accounts (doc_id,seq,email) SELECT ?,?,? ${guard?`WHERE ${guard.sql}`:''}`).bind(docId,seq,email,...(guard?.binds||[]));
/** 시작 전 점검: 모든 검토자에게 계정이 있고, 한 계정이 두 사람 몫을 하지 않는다. */
export function accountProblem(signers,accounts){
  const missing=signers.filter(s=>!accounts.get(Number(s.seq))).map(s=>`${s.role_title} ${s.signer_name}`);
  if(missing.length)return `본인 확인에 쓸 구글 이메일을 먼저 입력해 주세요: ${missing.join(', ')}`;
  const all=[...accounts.values()].flatMap(x=>x.split(','));
  return new Set(all).size===all.length?'':'한 이메일을 두 사람에게 지정할 수 없습니다.';
}
/** 로그인한 계정이 지정한 계정인지 서버에서 확인한다. */
export async function verifySigner(request,expected,resolve=principalFromSupabaseRequest){
  const who=await resolve(request);
  if(!who?.email)return {ok:false,status:401,code:'SIGNER_LOGIN_REQUIRED',error:'본인 확인이 필요합니다. 구글 계정으로 로그인해 주세요.'};
  const email=String(who.email).toLowerCase();
  if(!expected.split(',').includes(email))return {ok:false,status:403,code:'SIGNER_ACCOUNT_MISMATCH',error:`지정된 계정(${maskAccounts(expected)})으로 로그인해 주세요. 지금 로그인한 계정으로는 의결할 수 없습니다.`};
  return {ok:true,email};
}
