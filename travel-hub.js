// EKODI Travel hub — ekodi.kr/travel (step 1, #12047 follow-up).
// A planning, communication and collaboration hub for trips run by EKODI workspaces (church, mission, …).
// Not a travel agency: no booking or payment here. Each trip stays owned by its host workspace;
// co-hosts are listed and get their own view (/travel?org=<slug>), never member data.
import {MISSION_TRIP_SEEDS} from './space/mission-trip-2027-fukuoka.data.js';
import {missionTripRpc} from './mission-trip-route.js';

export const TRAVEL_ORGS=Object.freeze({
  ekodimission:Object.freeze({ko:'에코디선교회',en:'EKODI Mission',ja:'エコディ宣教会',tripBase:'/mission/mission-trip/'}),
  ekodichurch:Object.freeze({ko:'에코디교회',en:'EKODI Church',ja:'エコディ教会',tripBase:null})
});
const ORG_RE=/^[a-z0-9][a-z0-9-]{1,40}$/;

// Canonical page of a trip, always on its host's site. Unknown hosts get no link rather than a guess.
export function travelTripUrl(trip){
  const base=TRAVEL_ORGS[trip?.host]?.tripBase;
  return base&&/^[a-z0-9-]{3,48}$/.test(String(trip?.slug||''))?base+trip.slug:null;
}

export function travelSeedTrips(){
  return Object.entries(MISSION_TRIP_SEEDS).map(([slug,p])=>({slug,host:'ekodimission',cohosts:[{org:'ekodichurch',role:'cohost'}],status:'published',
    title:p.basic.title,theme:p.basic.theme,dateLabel:p.basic.dateLabel,startDate:p.basic.startDate,endDate:p.basic.endDate,city:p.basic.city,
    country:p.basic.country,scope:p.basic.scope,kind:'mission',stage:p.basic.stage,stageLabel:p.basic.stageLabel}));
}

function filterByOrg(trips,org){return org?trips.filter(t=>t.host===org||(t.cohosts||[]).some(c=>c.org===org)):trips}

export async function routeTravel(request,env,{json,withHeaders},{fetchImpl=fetch}={}){
  const url=new URL(request.url);const p=url.pathname.replace(/\/+$/,'')||'/';
  const send=(data,status=200)=>{const r=json(env,data,status);r.headers.set('cache-control','no-store');r.headers.set('x-ekodi-route','travel-api');return r};
  if(!['GET','HEAD'].includes(request.method))return send({ok:false,error:'method_not_allowed'},405);
  if(p==='/travel/assets/travel.js'||p==='/travel/assets/travel.css'){
    const target=new URL(request.url);target.pathname=p.endsWith('.css')?'/ekodi-travel.css':'/ekodi-travel.js';target.search='';
    return withHeaders(env,await env.ASSETS.fetch(new Request(target.toString(),request)),'travel-asset');
  }
  if(p==='/travel/api/trips'){
    const org=String(url.searchParams.get('org')||'');
    if(org&&!ORG_RE.test(org))return send({ok:false,error:'ORG_INVALID'},400);
    const result=await missionTripRpc(env,'travel_public_list',{p_org:org||null},{fetchImpl});
    const decorate=list=>list.map(t=>({...t,url:travelTripUrl(t)}));
    if(result.ok&&result.data?.ok)return send({ok:true,source:'database',org:org||null,orgs:TRAVEL_ORGS,trips:decorate(result.data.trips||[])});
    // Store unreachable (or step-1 schema not applied yet): the reviewed seed keeps the hub readable.
    if(!result.ok&&result.unavailable)return send({ok:true,source:'bundled-seed',org:org||null,orgs:TRAVEL_ORGS,trips:decorate(filterByOrg(travelSeedTrips(),org))});
    return send({ok:false,error:'travel_unavailable'},503);
  }
  if(p==='/travel'||p==='/travel/'||p==='/travel/muan'){
    const target=new URL(request.url);target.pathname=p==='/travel/muan'?'/ekodi-travel-muan.page':'/ekodi-travel.page';target.search='';
    const asset=await env.ASSETS.fetch(new Request(target.toString(),request));
    if(!asset.ok)return withHeaders(env,new Response('Not Found',{status:404,headers:{'content-type':'text/plain; charset=utf-8'}}),'travel-missing');
    const headers=new Headers(asset.headers);headers.set('content-type','text/html; charset=utf-8');headers.set('cache-control','no-store');headers.delete('content-length');
    const response=withHeaders(env,new Response(request.method==='HEAD'?null:await asset.text(),{status:200,headers}),'travel-page');
    response.headers.set('x-ekodi-route','travel-page');
    return response;
  }
  return withHeaders(env,new Response('Not Found',{status:404,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}}),'travel-not-found');
}
