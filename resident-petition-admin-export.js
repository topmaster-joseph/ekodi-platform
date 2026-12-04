export const ROSTER_PRINT_STYLE=".sheet{break-after:page;border:1px solid #888;padding:18px 20px;margin:0 0 16px}.sheet:last-child{break-after:auto}.sheet-no{float:right;font-size:20px;font-weight:700;border:2px solid #19231f;padding:2px 12px}.sheet h1{margin:0 0 6px}.sheet dl{display:grid;grid-template-columns:90px 1fr;gap:6px 10px;margin:14px 0}.sheet dt{font-weight:700}.sheet dd{margin:0;border-bottom:1px solid #bbb}.sheet .sign svg{height:150px;border:1px solid #aaa}@page{size:A4;margin:12mm}*{box-sizing:border-box}body{font:13px system-ui,sans-serif;color:#19231f;max-width:850px;margin:24px auto;padding:0 12px}h1{font-size:21px}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:1px solid #aaa;padding:5px;overflow-wrap:anywhere}th:first-child{width:6%}th:nth-child(2){width:12%}th:nth-child(3){width:31%}th:nth-child(4){width:14%}th:nth-child(5){width:15%}svg{display:block;width:100%;height:27px}tr{break-inside:avoid}section+section{break-before:page}.foot{font-size:11px;color:#444}@media print{body{margin:0;padding:0}}";
// Private, printable roster. The host must bind trusted workspace policy, authorization,
// a scoped private store and a durable audit sink. This module does not publish a route.
import {normalizeResidentPetition} from './resident-petition-intake.js';
const headers={'cache-control':'no-store, private, max-age=0','x-content-type-options':'nosniff',
  'x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer',
  'content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
const error=(status,code)=>new Response(JSON.stringify({ok:false,error:code}),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n&&!/[\x00-\x1f\x7f]/.test(v);
const signature=strokes=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" role="img" aria-label="서명">'+strokes.map(s=>'<polyline fill="none" stroke="#172b26" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" points="'+s.map(p=>p.join(',')).join(' ')+'"/>').join('')+'</svg>';
function renderSheets(rows,policy){
 const body=rows.map((r,i)=>'<section class="sheet"><span class="sheet-no">연번 '+(i+1)+'</span><h1>'+esc(policy.title)+'</h1><p>제출처: '+esc(policy.recipient)+' · 문서 버전: '+esc(policy.version)+'</p><dl><dt>성명</dt><dd>'+esc(r.name)+'</dd><dt>주소</dt><dd>'+esc(r.address)+'</dd><dt>생년월일</dt><dd>'+esc(r.birthDate)+'</dd><dt>연락처</dt><dd>'+esc(r.phone||'')+'</dd></dl><p>위 사람은 탄원 취지를 읽고 자발적으로 연명하며, 안내된 개인정보 수집·이용 및 제출 범위에 동의하였습니다.</p><div class="sign"><p><strong>서명</strong></p>'+signature(r.signature)+'</div><p class="foot">개인정보 포함 · 목적 외 이용 및 공개 금지 · '+(i+1)+' / '+rows.length+'</p></section>').join('');
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>개인별 연명 서명지</title><style>'+ROSTER_PRINT_STYLE+'</style></head><body>'+(body||'<p>출력 가능한 연명이 없습니다.</p>')+'</body></html>';
}
function render(rows,policy){
 const pages=[];
 for(let i=0;i<Math.max(rows.length,1);i+=20){
  const body=rows.slice(i,i+20).map((r,j)=>'<tr><td>'+(i+j+1)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.address)+'</td><td>'+esc(r.birthDate)+'</td><td>'+esc(r.phone||'')+'</td><td>'+signature(r.signature)+'</td></tr>').join('');
  pages.push('<section><h1>'+esc(policy.title)+'</h1><p>제출처: '+esc(policy.recipient)+' · 비공개 제출용 연명부</p><p>문서 버전: '+esc(policy.version)+' · 전체 '+rows.length+'명</p><table><thead><tr><th>연번</th><th>성명</th><th>주소</th><th>생년월일</th><th>연락처</th><th>서명</th></tr></thead><tbody>'+(body||'<tr><td colspan="6">출력 가능한 연명이 없습니다.</td></tr>')+'</tbody></table><p class="foot">개인정보 포함 · 목적 외 이용 및 공개 금지 · '+(pages.length+1)+' / '+Math.max(1,Math.ceil(rows.length/20))+'</p></section>');
 }
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>비공개 연명부</title><style>'+ROSTER_PRINT_STYLE+'</style></head><body>'+pages.join('')+'</body></html>';
}
export async function handleResidentPetitionRoster(request,{policy,store,authorize,audit,now=()=>new Date()}={}){
 if(request.method!=='GET')return error(405,'method_not_allowed');
 if(policy?.enabled!==true||policy?.publicationApproved!==true||policy?.privacyApproved!==true||
  !text(policy.workspaceId,128)||!text(policy.petitionId,128)||!text(policy.title,200)||!text(policy.recipient,200)||
  !text(policy.version,80)||!text(policy.privacyVersion,80)||typeof store?.listPrivate!=='function'||
  typeof authorize!=='function'||typeof audit!=='function')return error(503,'export_unavailable');
 const scope={workspaceId:policy.workspaceId,petitionId:policy.petitionId};
 try{
  if(await authorize(request,{...scope,capability:'petition:export'})!==true)return error(403,'forbidden');
  const records=await store.listPrivate(scope);
  if(!Array.isArray(records)||records.length>10000)return error(503,'export_unavailable');
  const clock=now(),today=clock.toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
  const rows=[],seen=new Set();
  for(const record of records){
   if(record?.workspaceId!==scope.workspaceId||record?.petitionId!==scope.petitionId)return error(503,'export_unavailable');
   if(!Number.isFinite(Date.parse(record.expiresAt)))return error(503,'export_unavailable');
   if(Date.parse(record.expiresAt)<=+clock||record.withdrawnAt||record.status!=='approved')continue;
   const normalized=normalizeResidentPetition(record,policy,today);
   if(!normalized||seen.has(normalized.submissionId))return error(503,'export_unavailable');
   seen.add(normalized.submissionId);rows.push(normalized);
  }
  // No personal values in the event. An unavailable audit sink prevents disclosure.
  if(await audit(request,{...scope,action:'petition:export',count:rows.length,at:clock.toISOString()})!==true)return error(503,'export_unavailable');
  return new Response(new URL(request.url).searchParams.get('layout')==='sheets'?renderSheets(rows,policy):render(rows,policy),{headers:{...headers,'content-type':'text/html; charset=utf-8'}});
 }catch{return error(503,'export_unavailable')}
}
