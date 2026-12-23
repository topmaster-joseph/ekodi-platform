// 정명여고 채플 실시간 화면방: 설교자가 넘기면 접속한 모든 화면(강당 스크린·학생 휴대폰)에 같은 장을 보낸다.
// Listen-only and anonymous: viewers send nothing but keepalives, and no name, account or address is kept.
// WebSocket hibernation keeps an idle room free; the platform's daily Worker request budget (CF-QUOTA-001)
// is spent once per viewer instead of once every few seconds.
export const CHAPEL_LIVE_PATH='/ekodichurch/chapel/261224/live';
// 2026-12-23: 같은 방식을 성탄축하예배(12/25)에도 쓴다. 주소마다 방이 따로라 서로 섞이지 않는다.
export const CHRISTMAS_LIVE_PATH='/ekodichurch/christmas/261225/live';
export const LIVE_ROOMS=Object.freeze({[CHAPEL_LIVE_PATH]:'261224',[CHRISTMAS_LIVE_PATH]:'261225-christmas'});
export const MAX_VIEWERS=1500;
const wants=request=>request.method==='GET'&&request.headers.get('upgrade')?.toLowerCase()==='websocket';
export class ChapelRoom{
 constructor(ctx){
  this.ctx=ctx;
  if(typeof WebSocketRequestResponsePair!=='undefined')ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping','pong'));
 }
 async fetch(request){
  const path=new URL(request.url).pathname;
  if(path==='/push'&&request.method==='POST'){
   const text=JSON.stringify(await request.json());
   await this.ctx.storage.put('state',text);
   let count=0;
   for(const ws of this.ctx.getWebSockets()){try{ws.send(text);count++}catch{}}
   return Response.json({count});
  }
  if(path==='/connect'&&wants(request)){
   if(this.ctx.getWebSockets().length>=MAX_VIEWERS)return new Response(null,{status:503});
   const pair=new WebSocketPair();
   this.ctx.acceptWebSocket(pair[1]);
   const state=await this.ctx.storage.get('state');
   if(state)pair[1].send(state);
   return new Response(null,{status:101,webSocket:pair[0]});
  }
  return new Response(null,{status:404});
 }
 webSocketMessage(ws){try{ws.close(1008,'listen_only')}catch{}}
 webSocketClose(ws){try{ws.close()}catch{}}
 webSocketError(){}
}
const room=(env,path)=>env.CHAPEL_ROOM.get(env.CHAPEL_ROOM.idFromName(LIVE_ROOMS[path]));
// Storage Worker side: same-origin upgrade only.
export async function connectChapelRoom(request,env){
 if(!wants(request))return new Response(null,{status:426,headers:{'cache-control':'no-store'}});
 const origin=request.headers.get('origin');
 if(origin&&origin!=='https://ekodi.kr')return new Response(null,{status:403});
 if(!env.CHAPEL_ROOM)return new Response(null,{status:503});
 return room(env,new URL(request.url).pathname).fetch(new Request('https://room/connect',request));
}
export async function pushChapelRoom(env,state,path=CHAPEL_LIVE_PATH){
 if(!env.CHAPEL_ROOM)return null;
 const r=await room(env,path).fetch('https://room/push',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(state)});
 return r.ok?(await r.json()).count:null;
}
// Shared Site side: the upgrade must reach the Storage Worker before any layer that rewrites responses.
export const withChapelLive=entry=>({...entry,async fetch(request,env,ctx){
 const url=new URL(request.url);
 if(Object.hasOwn(LIVE_ROOMS,url.pathname)&&url.hostname==='ekodi.kr'){
  try{if(env.STORAGE?.fetch)return await env.STORAGE.fetch(request)}catch(error){console.error('chapel live unavailable',error)}
  return new Response(null,{status:503});
 }
 return entry.fetch(request,env,ctx);
}});
