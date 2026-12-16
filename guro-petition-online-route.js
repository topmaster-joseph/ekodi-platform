import {renderGuroPetitionOnline,residentPetitionPolicyReady} from './guro-petition-online-form.js';
import {handleResidentPetition} from './resident-petition-intake.js';
import {handleResidentPetitionNames} from './resident-petition-admin-names.js';
import {handleResidentPetitionRoster} from './resident-petition-admin-export.js';
import {renderGuroAdminPage} from './guro-petition-admin-page.js';
import {renderGuroIdentityPage} from './guro-petition-identity-page.js';
import {principalFromSupabaseRequest} from './ekodi-principal.js';
import {handleResidentPetitionIdentity} from './resident-petition-identity.js';
import {handleResidentPetitionReview} from './resident-petition-review.js';
import {handleResidentPetitionPublicSigners} from './resident-petition-public-signers.js';
// The existing workspace runtime must resolve the policy, bind real storage and verify the
// principal. This module must never be initialized from request-provided policy or roles.
const paths=new Set(['/guro','/guro/','/guro/api/petition','/guro/manage','/guro/manage/login','/guro/api/manage/list','/guro/manage/names','/guro/manage/roster','/guro/manage/review','/guro/api/admin-invite','/guro/api/admin-invite/accept','/guro/api/my/claim','/guro/api/my','/guro/api/my/prefill','/guro/my','/guro/invite','/guro/api/signers']);
const reply=(status,body)=>new Response(body,{status,headers:{'cache-control':'private, no-store','x-robots-tag':'noindex, nofollow, noarchive','content-type':'text/plain; charset=utf-8','x-content-type-options':'nosniff','referrer-policy':'no-referrer'}});
export async function routeGuroPetitionOnline(request,{resolvePolicy,store,rateLimit,authorize,audit,now,principalFor=principalFromSupabaseRequest,authority}={}){
 const path=new URL(request.url).pathname;if(!paths.has(path))return null;
 // Never show an active form unless real durable storage, audit, rate limit and authority are wired.
 if(typeof resolvePolicy!=='function'||typeof store?.submit!=='function'||typeof store?.listPrivate!=='function'||typeof store?.transition!=='function'||typeof store?.health!=='function'||typeof rateLimit!=='function'||typeof authorize!=='function'||typeof audit!=='function')return reply(503,'온라인 접수 준비 중입니다.');
 let policy;try{policy=await resolvePolicy('guro');if(!residentPetitionPolicyReady(policy)||await store.health({workspaceId:policy.workspaceId,petitionId:policy.petitionId})!==true)return reply(503,'온라인 접수 준비 중입니다.')}catch{return reply(503,'온라인 접수 준비 중입니다.')}
 const verified=async(req,scope)=>{const principal=await authorize(req,scope);return principal?.allowed===true&&typeof principal.actorId==='string'&&principal.actorId.trim()?principal:null};
 const permit=async(req,scope)=>Boolean(await verified(req,scope));
 const deps={policy,store,rateLimit,authorize:permit,audit,now,principalFor};
 if(path==='/guro/manage/login'||(path==='/guro/manage'&&!request.headers.has('authorization')&&request.headers.get('accept')?.includes('text/html')))return renderGuroAdminPage(request);
 if(path==='/guro/api/manage/list')return handleResidentPetitionNames(request,{...deps,asJson:true});
 if(path==='/guro/my'||path==='/guro/invite')return renderGuroIdentityPage(request);
 if(path.startsWith('/guro/api/admin-invite')||path.startsWith('/guro/api/my'))return handleResidentPetitionIdentity(request,{...deps,principalFor,authority});
 if(path==='/guro'||path==='/guro/')return renderGuroPetitionOnline(request,policy);
 if(path==='/guro/api/signers')return handleResidentPetitionPublicSigners(request,{policy,store,rateLimit});
 if(path==='/guro/api/petition')return request.method==='POST'?handleResidentPetition(request,deps):reply(405,'Method not allowed');
 if(path==='/guro/manage/review')return handleResidentPetitionReview(request,{...deps,authorize:verified});
 if(path==='/guro/manage/roster')return handleResidentPetitionRoster(request,deps);
 return handleResidentPetitionNames(request,{...deps,print:path==='/guro/manage/names'});
}
