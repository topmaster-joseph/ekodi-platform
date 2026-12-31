import {withSiteMyFooterStats} from '../site-my-footer-stats.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseManuscript,replaceScript,chapel,CHAPEL_RECORD} from '../chapel-261224-api.js';
import {chapelPage,chapelDeck,readingLines} from '../chapel-261224-page.js';
import {ChapelRoom,connectChapelRoom,withChapelLive,CHAPEL_LIVE_PATH} from '../chapel-261224-room.js';

import {withFooterTraffic} from '../footer-traffic-guarantee.js';
import {withNewsletterLink} from '../newsletter-link-guarantee.js';
import {withSiteMenuClose} from '../site-menu-close-guarantee.js';
import {withLinkPreview} from '../link-preview-guarantee.js';
import {withSiteMemberMenu} from '../site-member-menu-guarantee.js';
import {BOOKS} from '../bible/books.js';
import {scriptureRefs,cleanVerse} from '../chapel-scripture.js';
const sample='채플 원고\n\n'+Array.from({length:12},(_,i)=>`${String(i+1).padStart(2,'0')}   ${i}:00   장 ${i+1}\n비공개 내용 ${i+1}\n둘째 줄`).join('\n\n')+'\n\n설교자 참고 자료\n01   0:00   출처';
const preacher={id:'u',email_confirmed_at:'t',email:'Topmaster.Joseph@gmail.com'};
// Drive double: drive.file semantics — only what EKODI created, found by record type or id. export adds CRLF like Google.
function world({down=false}={}){
 const store=new Map(),w={store,down,doc:null,writes:0,user:preacher};
 const up=()=>{if(w.down)throw Error('CANONICAL_STORAGE_DOC_EXPORT_403')};
 const out=()=>({id:'doc_12345678',text:'\uFEFF'+w.doc.replace(/\n/g,'\r\n')});
 w.docs={
  read:async id=>{up();if(!w.doc||id!=='doc_12345678')throw Error('CANONICAL_STORAGE_DOC_PROVENANCE_MISMATCH');return out()},
  ensure:async text=>{up();if(w.doc===null){if(!text)throw Error('CANONICAL_STORAGE_DOC_NOT_CREATED');w.doc=text}return out()},
  write:async(id,text)=>{up();w.writes++;w.doc=text},
 };
 const env={R2_BUCKET:{get:async k=>store.has(k)?{json:async()=>JSON.parse(store.get(k))}:null,put:async(k,v)=>{store.set(k,v)}}};
 w.call=async(path,body,headers={authorization:'Bearer x'})=>{
  const r=await chapel(new Request('https://ekodi.kr/',body===undefined?{headers}:{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body)}),path,env,async()=>{if(w.user instanceof Error)throw w.user;return w.user},w.docs,async state=>{if(w.liveDown)throw Error('down');w.pushed=state;return 7});
  return {status:r.status,data:await r.json()};
 };
 return w;
}

test('manuscript parses into twelve ordered parts and keeps the reference appendix out of them',()=>{
 const p=parseManuscript(sample.replace(/\n/g,'\r\n').replace(/   /g,'\u00a0  '));
 assert.equal(p.rows.length,12);assert.equal(p.rows[11].script,'비공개 내용 12\n둘째 줄');assert.match(p.text,/출처$/);
 assert.equal(parseManuscript(sample.replace(/^07.*$/m,'')),null);assert.equal(parseManuscript(''),null);
 const next=parseManuscript(replaceScript(p,3,'고친 글'));
 assert.equal(next.rows[3].script,'고친 글');assert.deepEqual(next.rows.filter((_,i)=>i!==3).map(r=>r.script),p.rows.filter((_,i)=>i!==3).map(r=>r.script));assert.match(next.text,/출처$/);
 for(const bad of ['','  ','05   1:00   끼어든 장','설교자 참고 자료'])assert.equal(replaceScript(p,3,bad),null);
});
test('one import creates the EKODI document; Google edits and web edits then follow each other',async()=>{
 const w=world();
 assert.deepEqual((await w.call('open',{index:0})).data,{needsImport:true,code:''});
 assert.equal((await w.call('import',{text:'짧은 글'})).data.code,'CHAPEL_FORMAT');
 const a=await w.call('import',{text:sample});assert.equal(a.data.source,'google');assert.equal(a.data.rows.length,12);assert.match(a.data.docUrl,/doc_12345678/);
 w.doc=w.doc.replace('비공개 내용 2','구글에서 고침');
 const b=await w.call('open',{index:0});assert.equal(b.data.rows[1].script,'구글에서 고침\n둘째 줄');
 assert.equal((await w.call('save',{index:0,rev:a.data.rev,script:'x',fields:a.data.rows[0].fields})).status,409);
 const fields=['새 제목',...b.data.rows[0].fields.slice(1)];
 const c=await w.call('save',{index:0,rev:b.data.rev,script:'웹에서 고침',fields});
 assert.equal(c.status,200);assert.equal(c.data.source,'google');assert.match(w.doc,/웹에서 고침/);assert.match(w.doc,/구글에서 고침/);assert.match(w.doc,/출처$/);
 assert.equal((await w.call('save',{index:0,rev:c.data.rev,script:'웹에서 고침',fields:['']})).data.code,'CHAPEL_FIELDS');
 const d=await w.call('import',{text:sample});assert.equal(d.data.rows[0].script,'비공개 내용 1\n둘째 줄');
});
test('a Google outage never blocks the sermon, and the web copy is written back afterwards',async()=>{
 const w=world({down:true});
 const first=await w.call('open',{index:0});assert.equal(first.data.needsImport,true);assert.equal(first.data.code,'CANONICAL_STORAGE_DOC_EXPORT_403');
 const a=await w.call('import',{text:sample});assert.equal(a.status,200);assert.equal(a.data.source,'copy');
 const s=await w.call('save',{index:4,rev:a.data.rev,script:'밤에 고침',fields:a.data.rows[4].fields});assert.equal(s.data.source,'copy');
 w.down=false;const b=await w.call('open',{index:0});assert.equal(b.data.source,'google');assert.match(w.doc,/밤에 고침/);
 w.down=true;const c=await w.call('open',{index:0});assert.equal(c.data.source,'copy');assert.equal(c.data.rows[4].script,'밤에 고침');
 w.down=false;w.doc='구조가 깨진 문서';const d=await w.call('open',{index:0});assert.equal(d.data.code,'CHAPEL_DOC_FORMAT');assert.equal(d.data.rows.length,12);assert.equal(w.doc,'구조가 깨진 문서');
});
test('only the preacher accounts open it, and login problems are told apart',async()=>{
 const w=world();
 assert.equal((await w.call('open',{index:0},{})).status,401);
 w.user=Object.assign(Error(),{status:401});assert.equal((await w.call('open',{index:0})).data.code,'LOGIN_REQUIRED');
 w.user=Object.assign(Error(),{status:500});assert.equal((await w.call('open',{index:0})).status,503);
 for(const u of [{...preacher,email:'other@ekodi.kr'},{...preacher,email_confirmed_at:null}]){w.user=u;assert.equal((await w.call('import',{text:sample})).status,403)}
 assert.equal(w.store.size,0);
 w.user={...preacher,email:'joseph@ekodi.kr'};assert.equal((await w.call('move',{index:3})).status,200);assert.equal((await w.call('move',{index:12})).status,400);
});
test('public state carries the cursor and slide words only',async()=>{
 const w=world();await w.call('import',{text:sample});await w.call('move',{index:5});
 const r=await w.call('public',undefined,{});
 assert.deepEqual(Object.keys(r.data),['index','rev','qr','verse','deck']);assert.equal(r.data.index,5);assert.deepEqual(r.data.deck,chapelDeck);
 assert.ok(!JSON.stringify(r.data).includes('비공개 내용'));
});
test('pages ship no manuscript; the storage route uses the EKODI-created document',async()=>{
 for(const suffix of ['','presenter/']){
  const html=await chapelPage('/ekodichurch/chapel/261224/'+suffix).text();
  assert.equal(html.includes('id="script"'),!!suffix);assert.equal(html.includes('id="import"'),!!suffix);assert.equal(html.includes('html:fullscreen'),!suffix);
  new Function(html.split('<script>')[1].split('</script>')[0]);
 }
 assert.equal(chapelPage('/ekodichurch/'),null);
 const route=readFileSync(new URL('../google-drive-storage-control.js',import.meta.url),'utf8');
 assert.match(route,/chapelDocs\(env\)/);assert.doesNotMatch(route,/'me' in owners/);
 assert.match(CHAPEL_RECORD,/^[a-z0-9-]{8,80}$/);
});

test('a page turn reaches the live room with public fields only, and a room outage never blocks it',async()=>{
 const w=world();await w.call('import',{text:sample});
 const a=await w.call('move',{index:2,qr:true});assert.deepEqual(a.data,{ok:true,viewers:7});
 assert.deepEqual(Object.keys(w.pushed),['index','rev','qr','verse','deck']);assert.equal(w.pushed.qr,true);assert.ok(!JSON.stringify(w.pushed).includes('비공개 내용'));
 w.liveDown=true;const b=await w.call('move',{index:3});assert.deepEqual(b.data,{ok:true,viewers:null});assert.equal((await w.call('public',undefined,{})).data.index,3);
});
test('live room broadcasts, stays listen-only, and upgrades bypass response-rewriting layers',async()=>{
 const sent=[],saved=new Map(),ws={send:x=>sent.push(x),close:c=>sent.push(c)};
 const room=new ChapelRoom({getWebSockets:()=>[ws,{send(){throw Error('gone')}}],storage:{put:async(k,v)=>saved.set(k,v)}});
 const r=await room.fetch(new Request('https://room/push',{method:'POST',body:JSON.stringify({index:1})}));
 assert.equal((await r.json()).count,1);assert.equal(sent[0],'{"index":1}');room.webSocketMessage(ws);assert.equal(sent[1],1008);
 const up=o=>new Request('https://ekodi.kr'+CHAPEL_LIVE_PATH,{headers:{upgrade:'websocket',...(o?{origin:o}:{})}});
 assert.equal((await connectChapelRoom(new Request('https://ekodi.kr'+CHAPEL_LIVE_PATH),{})).status,426);
 assert.equal((await connectChapelRoom(up('https://other.example'),{})).status,403);assert.equal((await connectChapelRoom(up(),{})).status,503);
 const marker={},site=withChapelLive({fetch:async()=>'page',queue:'kept'});
 assert.equal(await site.fetch(up(),{STORAGE:{fetch:async()=>marker}}),marker);assert.equal(await site.fetch(new Request('https://ekodi.kr/'),{}),'page');assert.equal(site.queue,'kept');
 // The platform's outer HTML guarantees must hand the 101 upgrade back untouched.
 const socket={status:101,ok:false,headers:new Headers(),body:null,webSocket:{}},outer=[withSiteMyFooterStats,withFooterTraffic,withNewsletterLink,withSiteMenuClose,withLinkPreview,withSiteMemberMenu].reduce((w,f)=>f(w),site);
 assert.equal(await outer.fetch(up(),{STORAGE:{fetch:async()=>socket}}),socket);
 assert.match(readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8'),/const ekodiSharedSiteEntry=withSiteMyFooterStats\(withChapelLive\(\{/);
 assert.match(readFileSync(new URL('../wrangler.storage.toml',import.meta.url),'utf8'),/new_sqlite_classes = \["ChapelRoom"\]/);
});

test('reading view breaks by paragraph, sentence and phrase without changing a word',()=>{
 const text='1919년 4월 8일, 정명의 선배들은 거리로 나갔습니다. “너도 갈래?” 그렇게 물었습니다!\n\n1. 첫째 이유입니다. 예수님은 우리를 위하여 오셨고 우리와 함께 계십니다';
 const out=readingLines(text);
 assert.deepEqual(out.map(p=>p.map(l=>l.join(' '))),[['1919년 4월 8일, 정명의 선배들은 거리로 나갔습니다.','“너도 갈래?”','그렇게 물었습니다!'],['1. 첫째 이유입니다.','예수님은 우리를 위하여 오셨고 우리와 함께 계십니다']]);
 assert.equal(out[0][0][0],'1919년 4월 8일,');
 assert.equal(out.flat(2).join(' '),text.replace(/\s+/g,' '));assert.deepEqual(readingLines(''),[]);
 assert.ok(!readingLines('표정은 괜찮은지 다시 확인하고 나서야 비로소 웃습니다.')[0][0].some(c=>c.endsWith('확인하고')));
});

test('print buttons exist only on the preacher page; print view never reaches the public page',async()=>{
 const host=await chapelPage('/ekodichurch/chapel/261224/presenter/').text(),open=await chapelPage('/ekodichurch/chapel/261224/').text();
 for(const id of ['printscript','printdeck','paper'])assert.ok(host.includes('id="'+id+'"'));
 assert.ok(host.includes('html[data-print] body>:not(#paper){display:none!important}'));
 assert.ok(host.includes('size:A4 landscape')&&host.includes('size:A4 portrait'));
 assert.ok(!open.includes('id="paper"')&&!open.includes('@media print')&&!open.includes('원고 인쇄'));
});

const scriptureBooks=BOOKS.map(b=>[b.id,b.ko,b.abbr]);
test('scripture references are found in the ways a manuscript writes them',()=>{
 const labels=(line,previous)=>scriptureRefs(line,scriptureBooks,previous).refs.map(r=>r.label);
 assert.deepEqual(labels('[성경을 펴고 누가복음 2장 8~10절을 봉독한다.]'),['누가복음 2장 8~10절']);
 assert.deepEqual(labels('누가복음 2장 8절부터 14절까지와 고린도전서 15장 3-4절, (눅 2:11), 요한1서 4:9'),['누가복음 2장 8~14절','고린도전서 15장 3~4절','누가복음 2장 11절','요한일서 4장 9절']);
 assert.deepEqual(labels('시편 23편 1절'),['시편 23편 1절']);
 for(const plain of ['1919년 4월 8일, 선배들은 거리로 나갔습니다.','오후 1:10에 만나요','3장의 사진','2장 11절'])assert.deepEqual(labels(plain),[]);
 const {previous}=scriptureRefs('누가복음 2장 8~10절',scriptureBooks,null);
 assert.deepEqual(labels('[11절을 봉독한다.]',previous),['누가복음 2장 11절']);assert.deepEqual(labels('[12~14절을 읽는다.]',previous),['누가복음 2장 12~14절']);
 assert.deepEqual(labels('11절을 보면',previous),[]);assert.deepEqual(labels('[잠시 멈춘다. 3초]',previous),[]);
 // 화면에 실어 보낼 함수는 이름 붙은 안쪽 함수를 갖지 않는다(번들러 __name 오류 방지).
 assert.doesNotMatch(scriptureRefs.toString(),/(?:const|let)\s+\w+\s*=\s*(?:\([^)]*\)|\w+)\s*=>|function \w+\(.*function/s);
 const luke=JSON.parse(readFileSync(new URL('../bible/data/krv/LUK.json',import.meta.url),'utf8'));
 assert.equal(luke.chapters[1].verses.filter(v=>v.verse>=8&&v.verse<=10).length,3);
});
test('a passage goes to every screen with the page turn, leaves with the next, and is checked by the server',async()=>{
 const w=world();await w.call('import',{text:sample});
 const verse={label:'누가복음 2장 8~10절',version:'개역한글',lines:[[8,'본문 하나'],[9,'본문 둘']]};
 await w.call('move',{index:4,verse});assert.deepEqual(w.pushed.verse,verse);assert.deepEqual((await w.call('public',undefined,{})).data.verse,verse);
 await w.call('move',{index:5});assert.equal(w.pushed.verse,null);assert.equal((await w.call('public',undefined,{})).data.verse,null);
 for(const bad of [{...verse,label:'비공개 메모'},{...verse,lines:[]},{...verse,lines:[[8,'가'.repeat(601)]]},{...verse,lines:Array.from({length:31},(_,i)=>[i,'가'])},{...verse,lines:['글']},'글'])assert.equal(cleanVerse(bad),null);
});

test('evidence links after the manuscript reach only the preacher, apart from the script',async()=>{
 const w=world(),link='https://example.org/source?a=1';
 const a=await w.call('import',{text:sample+'\n1919년 근거: '+link});
 assert.match(a.data.notes,/출처\n1919년 근거: https:/);
 assert.ok(!a.data.rows.some(r=>r.script.includes(link)));
 const pub=await w.call('public',undefined,{});assert.ok(!JSON.stringify(pub.data).includes('example.org'));
 const host=await chapelPage('/ekodichurch/chapel/261224/presenter/').text(),guest=await chapelPage('/ekodichurch/chapel/261224/').text();
 assert.match(host,/id="notes"/);assert.doesNotMatch(guest,/id="notes"/);
});
