// Village operation contract. No membership, workspace, permission or funds are created here.
// The future trusted server adapter must resolve central identity, binding, membership and grants.
// Never pass browser headers, claims, form fields or query parameters as these resolved objects.
const FEATURES=Object.freeze([
 {id:'residents',label:'주민 인증·회원관리',requirement:'주민 확인 기준 및 기존 운영공간 연결'},
 {id:'proposals',label:'주민제안 접수·처리',requirement:'주민 확인·접수 담당 및 보존 기준'},
 {id:'minutes',label:'회의록·결의 관리',requirement:'기록 담당·의결 확인 및 공개 승인'},
 {id:'notices',label:'공지·일정',requirement:'작성 담당과 게시 승인'},
 {id:'finance',label:'마을회계·결산',requirement:'별도 마을 재정 범위와 회계·감사 담당'},
 {id:'alerts',label:'주민 알림',requirement:'수신 동의·해지 및 승인된 발송 담당'},
 {id:'statistics',label:'행정리 직접 통계',requirement:'공식 통계 원천과 행정리 대응 검증'}
].map(Object.freeze));
const VILLAGE=Object.freeze({id:'baengnyeondong',slug:'dorim3',name:'백련동마을',workspaceId:null,officialApproval:false});
const ACTIONS=Object.freeze({
 'resident:read_own':{own:true},'resident:review':{cap:'village:resident-review'},
 'proposal:create':{own:true},'proposal:read_own':{own:true},'proposal:review':{cap:'village:proposal-review'},
 'minutes:read':{cap:'village:minutes-read'},'minutes:write':{cap:'village:minutes-write'},'minutes:publish':{cap:'village:publish',separate:true},
 'notice:write':{cap:'village:notice-write'},'notice:publish':{cap:'village:publish',separate:true},
 'finance:read':{cap:'village:finance-read'},'finance:record':{cap:'village:finance-record'},'finance:audit':{cap:'village:finance-audit',separate:true},
 'finance:publish_summary':{cap:'village:finance-publish',separate:true},
 'alerts:send':{cap:'village:alerts-send',consent:true}
});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const deny=reason=>Object.freeze({allowed:false,reason});
function activeAt(row,now){if(row?.status!=='active')return false;if(row.expiresAt!=null&&(!Number.isFinite(Date.parse(row.expiresAt))||Date.parse(row.expiresAt)<=now))return false;return true}
export function authorizeVillageOperation({village,binding,principal,membership,grants,action,record,now=Date.now()}={}){
 // Binding is a server-resolved approval record, not a request's village slug.
 if(!Number.isFinite(now)||!village||!binding||binding.villageId!==village.id||binding.status!=='approved'||!uuid.test(binding.workspaceId||'')||village.workspaceId!==binding.workspaceId||village.officialApproval!==true||typeof binding.approvalRef!=='string'||!binding.approvalRef.trim()||binding.revoked===true)return deny('activation_required');
 if(!principal||principal.kind!=='user'||principal.provider!=='supabase'||!uuid.test(principal.id||''))return deny('authentication_required');
 if(!activeAt(membership,now)||membership.workspaceId!==binding.workspaceId||membership.userId!==principal.id||membership.residentVerified!==true)return deny('verified_membership_required');
 if(!Object.hasOwn(ACTIONS,action))return deny('unsupported_action');
 const rule=ACTIONS[action];
 if(record&&(record.workspaceId!==binding.workspaceId||record.villageId!==village.id))return deny('scope_mismatch');
 if(rule.own){if(action!=='proposal:create'&&(!record||record.ownerUserId!==principal.id))return deny('owner_required');if(action==='proposal:create'&&record&&record.ownerUserId!==principal.id)return deny('owner_required')}
 else if(!Array.isArray(grants)||!grants.some(g=>activeAt(g,now)&&g.workspaceId===binding.workspaceId&&g.userId===principal.id&&g.source==='registry'&&g.capability===rule.cap))return deny('capability_required');
 if(rule.separate&&(!record||!uuid.test(record.preparedBy||'')||record.preparedBy===principal.id))return deny('independent_review_required');
 if(rule.consent&&record?.recipientConsent!==true)return deny('consent_required');
 return Object.freeze({allowed:true,workspaceId:binding.workspaceId,actorId:principal.id});
}
export function villageOperationStatus(){return {villageId:VILLAGE.id,slug:VILLAGE.slug,name:VILLAGE.name,mode:'preparation',officialApproval:false,workspaceLinked:false,privateWrites:false,pilotSpace:'EKODI-VILLAGE-SPACE-001',publicPreparation:true,features:FEATURES.map(f=>({...f,status:'not_connected'}))}}
export function villageOperationStatusResponse(request){
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store','x-content-type-options':'nosniff'}});
 return new Response(request.method==='HEAD'?null:JSON.stringify(villageOperationStatus()),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'}});
}
export function villageReadinessMarkup(){return '<section class="panel"><h2>공식 운영 기능별 연결 상태</h2><p class="notice">공식 운영 승인·마을별 권한 연결 전에는 아래 기능을 사용할 수 없습니다. 시범 홈페이지의 글·사진·제안 관리는 마이페이지의 「사이트관리」에서 하며 공식 운영과 구분합니다.</p><div class="cards">'+FEATURES.map(f=>'<div><h4>'+f.label+'</h4><p><strong>미연동</strong> · '+f.requirement+'</p></div>').join('')+'</div><p>권한은 기존 에코디 인증과 마을별 권한 원장으로 확인합니다. 플랫폼 최고관리자라는 이유만으로 마을 자료 접근권을 얻지 않습니다. 작성·게시 승인 및 회계 작성·감사는 구분합니다.</p><a class="action" href="/village/dorim3/operation-status">서버 연결 상태 확인</a></section>'}
export {VILLAGE,FEATURES};
