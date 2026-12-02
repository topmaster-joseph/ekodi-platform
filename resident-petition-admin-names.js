export const NAMES_PRINT_STYLE="*{box-sizing:border-box}body{color-scheme:light;font:15px/1.6 system-ui,sans-serif;color:#173f36;background:#fff;margin:0;padding:16px;word-break:keep-all;overflow-wrap:break-word}main{max-width:900px;margin:auto}nav{display:flex;flex-wrap:wrap;gap:8px}nav a{border:1px solid #9ebbad;border-radius:8px;padding:8px;color:inherit;text-decoration:none}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #aabbb2;padding:7px;text-align:left;overflow-wrap:anywhere}th:first-child{width:12%}th:nth-child(3){width:20%}tr{break-inside:avoid}thead{display:table-header-group}@page{size:A4;margin:12mm}@media print{nav{display:none}body{padding:0}}";
// Private list and name-only print view. No signature/address/birth date in this projection.
const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive','referrer-policy':'no-referrer','x-frame-options':'DENY','content-security-policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
const fail=(status,error)=>new Response(JSON.stringify({ok:false,error}),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={received_pending_review:'접수',approved:'승인',rejected:'반려'};
export async function handleResidentPetitionNames(request,{policy,store,authorize,audit,now=()=>new Date(),print=false,asJson=false}={}){
 if(request.method!=='GET')return fail(405,'method_not_allowed');
 if(policy?.enabled!==true||policy?.publicationApproved!==true||policy?.privacyApproved!==true||!policy.workspaceId||!policy.petitionId||typeof store?.listPrivate!=='function'||typeof authorize!=='function'||typeof audit!=='function')return fail(503,'unavailable');
 const scope={workspaceId:policy.workspaceId,petitionId:policy.petitionId};
 try{
  if(await authorize(request,{...scope,capability:print?'petition:export':'petition:read'})!==true)return fail(403,'forbidden');
  const rows=await store.listPrivate(scope);
  if(!Array.isArray(rows)||rows.length>10000)return fail(503,'unavailable');
  const clock=now(),list=[];
  for(const r of rows){
   if(r?.workspaceId!==scope.workspaceId||r?.petitionId!==scope.petitionId)return fail(503,'unavailable');
   if(!Number.isFinite(Date.parse(r.expiresAt)))return fail(503,'unavailable');
   if(r.withdrawnAt||Date.parse(r.expiresAt)<=+clock||!Object.hasOwn(labels,r.status))continue;
   if(typeof r.name!=='string'||!r.name.trim()||r.name.length>60||!Number.isFinite(Date.parse(r.receivedAt)))return fail(503,'unavailable');
   if(asJson&&(typeof r.receiptId!=='string'||!/^[0-9a-f-]{36}$/i.test(r.receiptId)))return fail(503,'unavailable');
   list.push({name:r.name,status:r.status,receivedAt:r.receivedAt,...(asJson?{receiptId:r.receiptId}:{})});
  }
  list.sort((a,b)=>a.receivedAt.localeCompare(b.receivedAt));
  if(await audit(request,{...scope,action:print?'petition:export_names':'petition:list_names',count:list.length,at:clock.toISOString()})!==true)return fail(503,'unavailable');
  if(asJson)return new Response(JSON.stringify({ok:true,records:list}),{headers:{...headers,'content-type':'application/json; charset=utf-8'}});
  const table=list.map((r,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(r.name)+'</td><td>'+esc(labels[r.status])+'</td><td>'+esc(new Date(r.receivedAt).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}))+'</td></tr>').join('');
  const summary='전체 '+list.length+'명 · 접수 '+list.filter(r=>r.status==='received_pending_review').length+'명 · 승인 '+list.filter(r=>r.status==='approved').length+'명';
  const nav=print?'':'<nav><a href="/guro/manage">새로고침</a><a href="/guro/manage/names">명단 인쇄</a><a href="/guro/manage/roster">연명부 인쇄</a></nav><p>인쇄 화면에서 브라우저 인쇄 또는 PDF 저장을 이용하세요. 제출용 연명부에는 승인된 서명만 포함됩니다.</p>';
  const html='<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>주민 연명 명단</title><style>'+NAMES_PRINT_STYLE+'</style><main><h1>구로마을 주민 연명 명단</h1><p>'+summary+'</p>'+nav+'<table><thead><tr><th>번호</th><th>성명</th><th>상태</th><th>접수일</th></tr></thead><tbody>'+ (table||'<tr><td colspan="4">접수된 명단이 없습니다.</td></tr>')+'</tbody></table><p>관리자 전용 · 외부 공개 금지</p></main></html>';
  return new Response(html,{headers:{...headers,'content-type':'text/html; charset=utf-8'}});
 }catch{return fail(503,'unavailable')}
}
