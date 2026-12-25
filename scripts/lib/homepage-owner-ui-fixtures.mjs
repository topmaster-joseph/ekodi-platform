// Inert browser-only fixtures. These values are never production credentials.
export const OWNER_FIXTURE_SLUG='hp-eeee0001';
export const OWNER_FIXTURE_EMAIL='homepage-owner-ui@local.invalid';
export const OWNER_FIXTURE_TOKEN='ekodi-homepage-owner-ui-fixture-not-a-real-token';
export const OWNER_FIXTURE_DB_ORIGIN='https://renzehysxirjilvdxacv.supabase.co';
const RPCS=new Set(['homepage_my_requests','homepage_site_manage','homepage_design_read','homepage_design_save']);
export function fixtureRouteKind(url,method='GET',isNavigation=false){
 const u=new URL(url);
 if(u.origin===OWNER_FIXTURE_DB_ORIGIN){
  if(method==='POST'&&u.pathname.startsWith('/rest/v1/rpc/')&&RPCS.has(u.pathname.slice('/rest/v1/rpc/'.length)))return 'rpc';
  if(method==='GET'&&u.pathname==='/auth/v1/user')return 'auth-fixture';
  // The shared login header reads the signed-in name; answered inertly, the fixture token never leaves the browser.
  if(method==='GET'&&u.pathname==='/functions/v1/profile-api/me')return 'profile-fixture';
  return 'block-provider';
 }
 if(u.origin==='https://ekodi.kr'&&u.pathname==='/workspace-api/v1/site-chrome/access'&&method==='GET')return 'access-fixture';
 if(u.origin==='https://ekodi.kr'&&u.pathname==='/api/session'&&method==='GET')return 'session-fixture';
 // Cloudflare's own bot-challenge beacons (since 2026-12-04 12:28Z) are edge traffic, not EKODI writes:
 // abort them without forwarding, but never treat them as an application mutation.
 if(u.origin==='https://ekodi.kr'&&u.pathname.startsWith('/cdn-cgi/challenge-platform/'))return 'edge-challenge';
 if(!['GET','HEAD'].includes(method))return 'block-write';
 if(isNavigation&&u.origin!=='https://ekodi.kr')return 'block-navigation';
 return 'public-asset';
}
// A 429 stops the owner proof only when the editor itself could not load: the page document, or an
// EKODI script/stylesheet. A rate-limited image, font, beacon or third-party file is evidence, not a stop,
// so it no longer aborts the inert fixture RPCs that the proof depends on (2026-12 admin-proof flakes).
const ESSENTIAL_RESOURCE_TYPES=new Set(['document','script','stylesheet']);
export function rateLimitSeverity({url,resourceType='',isNavigation=false}){
 let origin='';try{origin=new URL(url).origin;}catch{return 'ignorable';}
 if(isNavigation)return 'essential';
 return origin==='https://ekodi.kr'&&ESSENTIAL_RESOURCE_TYPES.has(String(resourceType))?'essential':'ignorable';
}
export function createOwnerFixture(plan){
 return {plan,revision:0,design:{},previous:null,forceConflict:false,writes:[],rpcCalls:[]};
}
export function ownerFixtureRpc(name,body,state){
 state.rpcCalls.push(name);
 if(name==='homepage_my_requests')return {ok:true,email:OWNER_FIXTURE_EMAIL,is_admin:false,requests:[{id:'owner-ui-fixture',display_name:'검증 전용 홈페이지 · 격리 데이터',mode:'subscribe',audience:'business',plan:state.plan,contract:'monthly',monthly_estimate:({S1:9900,S2:19900,S3:29900,S4:49900})[state.plan],status:'provisioned',site_slug:OWNER_FIXTURE_SLUG,published:false,headline:'검증 전용 제목',intro:'실제 고객 자료가 아닌 브라우저 내부 시험용 내용입니다.',phone:'',address:'',hours:'',links:[]}]};
 if(body.p_slug!==OWNER_FIXTURE_SLUG)return {ok:false,error:'forbidden'};
 if(name==='homepage_site_manage')return {ok:true,slug:OWNER_FIXTURE_SLUG,plan:state.plan,limits:{hero:true,gallery:6,board:state.plan!=='S1',schedule:state.plan!=='S1'},media:[],posts:[],events:[]};
 if(name==='homepage_design_read')return {ok:true,plan:state.plan,audience:'business',design:structuredClone(state.design),revision:state.revision,can_restore:state.previous!==null};
 if(name==='homepage_design_save'){
  state.writes.push(structuredClone(body));
  if(state.forceConflict||body.p_expected_revision!==state.revision)return {ok:false,error:'version_conflict'};
  if(body.p_restore&&state.previous===null)return {ok:false,error:'no_previous_design'};
  const next=body.p_restore?state.previous:body.p_design;
  state.previous=structuredClone(state.design);state.design=structuredClone(next);state.revision++;
  return {ok:true,revision:state.revision,design:structuredClone(state.design)};
 }
 throw Error('Unexpected fixture RPC');
}
