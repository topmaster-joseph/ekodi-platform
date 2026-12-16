// A single public Christmas greeting collection. Not a general board access override.
// No email, phone, registration identity or IP address is stored or returned.
const PATH='/api/christmas-2026/messages';
const table='ekodi_christmas_2026_messages';
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff'}});
const privateText=/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:\+?82[\s-]?)?0?1[016789][\s.-]?\d{3,4}[\s.-]?\d{4}|https?:\/\/|www\./i;
export function isChristmasMessagePath(sub){return sub===PATH||sub===PATH+'/moderate'}
export function validateChristmasGreeting(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||value.publicConsent!==true||value.website)return null;
 if(typeof value.message!=='string'||typeof(value.nickname??'')!=='string')return null;
 const message=value.message.normalize('NFC').trim(),nickname=(value.nickname||'').normalize('NFC').trim();
 if(!message||[...message].length>300||[...nickname].length>24||privateText.test(message)||privateText.test(nickname)||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(message+nickname)||/[<>]/.test(message+nickname))return null;
 return {message,nickname};
}
async function body(request){
 if(!String(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return null;
 if(Number(request.headers.get('content-length')||0)>4096)return null;
 const reader=request.body?.getReader();if(!reader)return null;
 const decoder=new TextDecoder();let size=0,raw='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return null}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();return JSON.parse(raw)}catch{return null}
}
const project=row=>({id:String(row.id),nickname:row.nickname,message:row.message,createdAt:row.created_at});
export async function handleChristmasMessages(request,env,{siteId,sub,who,instance}){
 if(!['ekodimission','ekodichurch'].includes(siteId)||!isChristmasMessagePath(sub))return null;
 const moderate=sub===PATH+'/moderate',method=request.method.toUpperCase();
 // Existing Mission board managers are the only moderation authority; do not
 // silently grant another site's board members cross-tenant management rights.
 if(moderate&&(siteId!=='ekodimission'||who?.authenticated!==true||who?.manage!==true))return reply({ok:false,error:who?.authenticated?'forbidden':'authentication_required'},who?.authenticated?403:401);
 if(!['GET','POST'].includes(method))return reply({ok:false,error:'method_not_allowed'},405);
 if(method==='POST'&&request.headers.get('origin')!=='https://ekodi.kr')return reply({ok:false,error:'origin_not_allowed'},403);
 if(instance?.status!=='active')return reply({ok:false,error:'board_unavailable'},503);
 try{
  // Same existing D1 board service and one event-scoped collection for both sites.
  await env.DB.batch([env.DB.prepare(`CREATE TABLE IF NOT EXISTS ${table}(
    id TEXT PRIMARY KEY,nickname TEXT NOT NULL,message TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN ('pending','published','hidden')),
    created_at TEXT NOT NULL,updated_at TEXT NOT NULL,moderated_by TEXT NOT NULL DEFAULT '',public_consent INTEGER NOT NULL CHECK(public_consent=1)
  )`),env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_christmas_2026_messages_status ON ${table}(status,created_at DESC,id)`)]);
  if(method==='GET'){
   const rows=moderate?await env.DB.prepare(`SELECT id,nickname,message,status,created_at FROM ${table} WHERE status IN ('pending','published') ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,created_at DESC,id DESC LIMIT 100`).all():await env.DB.prepare(`SELECT id,nickname,message,created_at FROM ${table} WHERE status='published' ORDER BY created_at DESC,id DESC LIMIT 60`).all();
   return reply({ok:true,items:(rows.results||[]).map(row=>moderate?{...project(row),status:row.status}:project(row))});
  }
  const value=await body(request);
  if(moderate){
   if(!value||typeof value.id!=='string'||!/^[-0-9a-f]{36}$/.test(value.id)||!['publish','hide'].includes(value.action))return reply({ok:false,error:'invalid_action'},400);
   const target=value.action==='publish'?'published':'hidden';
   const result=await env.DB.prepare(`UPDATE ${table} SET status=?,updated_at=?,moderated_by=? WHERE id=? AND status IN ('pending','published') AND status<>?`).bind(target,new Date().toISOString(),who.personId,value.id,target).run();
   return result.meta?.changes===1?reply({ok:true,status:target}):reply({ok:false,error:'not_found_or_changed'},409);
  }
  const valid=validateChristmasGreeting(value);if(!valid)return reply({ok:false,error:'invalid_message'},400);
  const now=new Date(),stamp=now.toISOString(),recent=new Date(now.getTime()-600000).toISOString();
  const id=crypto.randomUUID();
  // One atomic INSERT limits public flooding and duplicate messages without a
  // persistent tracking identifier. Pending capacity is bounded; no auto-publication.
  const result=await env.DB.prepare(`INSERT INTO ${table}(id,nickname,message,status,created_at,updated_at,public_consent)
    SELECT ?,?,?,'pending',?,?,1
    WHERE (SELECT COUNT(*) FROM ${table} WHERE created_at>=?)<30
      AND (SELECT COUNT(*) FROM ${table} WHERE status='pending')<300
      AND NOT EXISTS(SELECT 1 FROM ${table} WHERE nickname=? AND message=? AND created_at>=?)`).bind(id,valid.nickname,valid.message,stamp,stamp,recent,valid.nickname,valid.message,recent).run();
  if(result.meta?.changes!==1)return reply({ok:false,error:'submission_limit'},429);
  return reply({ok:true,status:'pending'},201);
 }catch{return reply({ok:false,error:'message_board_unavailable'},503)}
}
