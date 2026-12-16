// Loopback-only browser fixture. Real runtime + isolated SQLite; every identity and policy is synthetic.
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {routeGuroPetitionProduction} from '../guro-petition-production-runtime.js';
import {routeGuroApex} from '../guro-petition-apex-gateway.js';
const workspaceId='00000000-0000-4000-8000-000000000011',origin='https://ekodi.kr';
const policy={enabled:true,publicationApproved:true,privacyApproved:true,requireBirthDate:true,workspaceId,tenantSlug:'guro',petitionId:'synthetic',version:'v1',privacyVersion:'p1',title:'합성 탄원',controller:'합성 기관',purpose:'합성 테스트',recipient:'합성 제출처',withdrawalContact:'합성 연락처',retentionDays:30,retentionApproved:true,auditRetentionDays:90};
const grant={site:'guro',tenant:'guro',tenant_id:workspaceId,workspace_key:'tenant:'+workspaceId,workspace_kind:'organization',role:'tenant_admin',status:'active',source:'registry'};
const data={name:'합성 주민',address:'합성 주소',birthDate:'1990-01-01',signature:[[[0,0],[50,50]]],submissionId:'00000000-0000-4000-8000-000000000012',petitionVersion:'v1',privacyVersion:'p1',petitionConsent:true,privacyConsent:true};
const req=(path,body,token)=>new Request(origin+path,{method:body?'POST':'GET',headers:{'cf-connecting-ip':'192.0.2.42',...(body?{origin,'content-type':'application/json'}:{}),...(token?{authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
function setup(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../resident-petition/sql/001_private_intake.sql',import.meta.url),'utf8'));
 const make=(sql,args=[])=>({bind:(...args)=>make(sql,args),first:async()=>sqlite.prepare(sql).get(...args)||null,all:async()=>({success:true,results:sqlite.prepare(sql).all(...args)}),run:async()=>({success:true,meta:{changes:Number(sqlite.prepare(sql).run(...args).changes)}})});
 const db={prepare:s=>make(s),batch:async commands=>{sqlite.exec('BEGIN');try{const rows=[];for(const c of commands)rows.push(await c.run());sqlite.exec('COMMIT');return rows}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 const env={DATA_MODE:'production',DATA_ENABLED:'true',GURO_PETITION_ENABLED:'true',GURO_PETITION_RETENTION_ENABLED:'true',GURO_PETITION_POLICY:JSON.stringify(policy),GURO_PETITION_DB:db,GURO_PETITION_KEY:Buffer.alloc(32,1).toString('base64'),GURO_PETITION_RATE_KEY:Buffer.alloc(32,2).toString('base64'),SUPABASE_URL:'https://renzehysxirjilvdxacv.supabase.co',SUPABASE_PUBLISHABLE_KEY:'synthetic'};
 const opts={now:()=>new Date('2026-12-02T00:00:00Z'),principalFor:async r=>{const t=r.headers.get('authorization');return ['Bearer member','Bearer admin','Bearer other'].includes(t)?{id:'person:'+t.slice(7),kind:'user',provider:'supabase',email:'synthetic@example.invalid'}:null},fetcher:async(u,o)=>{assert.equal(u.pathname,'/functions/v1/access-api/workspaces');assert.equal(u.searchParams.get('site'),'guro');return Response.json({workspaces:o.headers.authorization==='Bearer admin'?[grant]:[]})}};
 return {sqlite,env,opts};
}

const {sqlite,env,opts}=setup();
const gateway={SPACE:{fetch:request=>routeGuroPetitionProduction(request,env,opts)}};
const server=createServer(async(req,res)=>{
 try{
  const base='http://127.0.0.1:'+server.address().port;
  if(req.headers.host!==new URL(base).host){res.writeHead(403);res.end();return}
  const url=new URL(req.url,base);
  if(url.origin!==base||!/^\/guro(?:\/|$)/.test(url.pathname)){res.writeHead(404);res.end();return}
  const headers=new Headers(req.headers);headers.delete('host');headers.set('cf-connecting-ip','192.0.2.42');
  if(headers.get('origin')===base)headers.set('origin',origin);
  const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>32768){res.writeHead(413);res.end();return}chunks.push(chunk)}
  const request=new Request(origin+url.pathname+url.search,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
  const response=await routeGuroApex(request,gateway);
  if(!response){res.writeHead(404);res.end();return}
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch{res.writeHead(500);res.end('Synthetic fixture failed')}
});
server.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port));
process.on('SIGTERM',()=>server.close(()=>{sqlite.close();process.exit(0)}));
