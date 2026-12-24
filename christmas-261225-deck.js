// 2026 성탄축하예배 진행 화면의 내용: 순서지(구글 원본 또는 확정본) + 본문말씀 + 성탄메시지 원본 → 순서대로 넘기는 화면.
// 순서지·본문은 이미 공개된 내용이다. 성탄메시지는 최고관리자 전용이라 script(진행자 원고)에만 담고,
// 회중 화면에는 진행자가 그 순서로 넘긴 순간의 제목만 나간다(publicState). 전체 화면 목록은 공개하지 않는다.
// 새찬송가 가사는 저작물이라 넣지 않는다: 장수와 제목만 보이고, 필요하면 진행자가 화면 문구에 직접 넣는다.
import {ORDER_SHEETS} from './christmas-2026-order-sheets.js';
import {ORDER_WORD} from './christmas-2026-order-word.js';
import {IMAGES} from './christmas-261225-images.js';
const WORSHIP='order-worship';
export const worshipSheet=sheets=>(sheets||[]).find(s=>s?.id===WORSHIP)||ORDER_SHEETS.find(s=>s.id===WORSHIP);
const pagesOf=(rows,size)=>rows.reduce((out,row,i)=>{if(i%size)out.at(-1).push(row);else out.push([row]);return out},[]);
const REF=/\s*\(([^()]*\d+:\d+[^()]*)\)\s*$/;
function messageGroups(blocks,step,who){
 const base={step,kicker:'말씀',pages:[[]],foot:''};
 if(!blocks?.length)return [{...base,key:'message',title:'우리에게 오신 예수님',foot:who,script:'성탄메시지 원본을 아직 불러오지 못했습니다. 위의 「원본 다시 읽기」를 눌러 주세요.'}];
 const [first,...rest]=blocks,groups=[{...base,key:'message',title:(first.t.match(/「(.+?)」/)||[])[1]||first.t.replace(/^말씀\s*/,''),foot:who,script:[]}];
 let kicker='말씀',points=0,parts=0,open=null;
 const start=g=>{groups.push(g);return g};
 for(const b of rest){
  if(b.k==='h'){kicker=b.t;open=null;parts++;continue}
  if(b.k==='point'){
   const ref=(b.t.match(REF)||[])[1]||'';
   open=start({...base,key:'point-'+(++points),kicker,title:b.t.replace(REF,''),foot:ref,script:[]});continue;
  }
  if(!open)open=parts?start({...base,key:'part-'+parts,title:kicker,script:[]}):groups[0];
  open.script.push(b.k==='li'?'· '+b.t:b.t);
 }
 return groups.map(g=>({...g,script:g.script.join('\n\n')}));
}
export function buildGroups({sheet=worshipSheet(),blocks=[]}={}){
 const word=ORDER_WORD[WORSHIP],out=[{key:'cover',step:-1,kicker:sheet.org,title:sheet.title,pages:[[]],foot:(sheet.info.find(r=>r[0]==='일시')||[])[1]||'',images:['bethlehem'],script:'예배 시작 전 화면입니다. 시작할 때 「다음」을 누르세요.'}];
 const verses=(s,size)=>pagesOf(s.verses.map(([n,t])=>n+' '+t),size);
 sheet.rows.forEach(([name,content,who],step)=>{
  const g={key:'step-'+name,step,kicker:'',title:name,pages:[content?[content]:[]],foot:who||'',script:[content,who&&'담당: '+who].filter(Boolean).join('\n\n')};
  const hymn=content.match(/^(.*?\d+장)\s*「(.+)」$/);
  if(hymn)Object.assign(g,{kicker:name,title:hymn[2],pages:[[hymn[1]]],images:[/고요한/.test(hymn[2])?'silent':/반가운/.test(hymn[2])?'shepherds':'joy']});
  else if(/촛불/.test(name))g.images=['candle'];
  else if(/파송/.test(name))g.images=['light'];
  else if(/부름/.test(name))Object.assign(g,{pages:verses(word.scripture[0],1),foot:word.scripture[0].ref+' · '+word.version,images:['light'],script:''});
  else if(/성경봉독/.test(name))Object.assign(g,{pages:verses(word.scripture[1],2),foot:[word.scripture[1].ref+' · '+word.version,who].filter(Boolean).join('\n'),images:['shepherds'],script:''});
  else if(/고백/.test(name)&&/교독|함께 드리는/.test(content)&&sheet.confession?.length)Object.assign(g,{pages:pagesOf(sheet.confession.map(([w,l])=>w+'  '+l),2),foot:'인도자와 회중이 번갈아 읽습니다',script:''});
  else if(/^말씀$/.test(name)){out.push(...messageGroups(blocks,step,who));return}
  out.push(g);
 });
 return out;
}
// edits: {key:{kicker,title,body,foot,script,images,full}} — 고친 칸만 담는다. 본문은 빈 줄로 나누면 여러 화면이 된다.
// images: 기본 그림 이름 또는 올린 그림(u-해시). full이면 그림만 크게(악보 등), 한 장이 한 화면이다.
// extra: 「바로 추가하기」로 이 순서 뒤에 붙인 이미지 화면(악보 등). 원래 화면은 그대로 두고 한 장씩 이어진다.
export const bodyText=pages=>pages.map(p=>p.join('\n')).join('\n\n');
export const bodyPages=body=>{const p=String(body||'').replace(/\r\n?/g,'\n').split(/\n[ \t]*\n/).map(t=>t.split('\n').map(l=>l.trim()).filter(Boolean)).filter(t=>t.length);return p.length?p:[[]]};
export const IMAGE_ID=/^u-[0-9a-f]{64}$/;
export const validImage=name=>typeof name==='string'&&(Object.hasOwn(IMAGES,name)||IMAGE_ID.test(name));
export const imageUrl=name=>IMAGE_ID.test(name)?'/storage/api/control/storage/google/christmas-261225/image/'+name.slice(2):'/ekodichurch/christmas/261225/img/'+name+'.svg';
export const groupFields=g=>({kicker:g.kicker,title:g.title,body:bodyText(g.pages),foot:g.foot,script:g.script||'',images:g.images||[],full:false,extra:[]});
export function buildSlides(source,edits={}){
 return buildGroups(source).flatMap(g=>{
  const e=edits[g.key]||{},m={...groupFields(g),...e},text=bodyPages(m.body),full=m.full&&m.images.length>0;
  const pages=[...(full?m.images.map(name=>({lines:[],name,full})):text.map(lines=>({lines,name:m.images[0]}))),...m.extra.map(name=>({lines:[],name,full:true}))];
  return pages.map(({lines,name,full},i)=>({key:g.key,step:g.step,page:i+1,pages:pages.length,kicker:m.kicker,title:m.title||g.title,lines,foot:m.foot,...(name?{image:imageUrl(name)}:{}),...(full?{full:true}:{}),
   script:m.script||(full?text.flat():lines).join('\n\n'),edit:{kicker:m.kicker,title:m.title,body:m.body,foot:m.foot,script:m.script,images:m.images,full:!!m.full,extra:m.extra},edited:Object.keys(e).length>0}));
 });
}
export const publicOrder=sheet=>sheet.rows.map(([name,content,who])=>[name,content,who||'']);
// 회중에게 나가는 전부. script·body·전체 목록은 들어가지 않는다.
export function publicState(slides,index,sheet,{qr=false,rev=0}={}){
 const {step,kicker,title,lines,foot,image,full}=slides[index];
 return {index,count:slides.length,step,rev,qr,slide:{kicker,title,lines,foot,...(image?{image}:{}),...(full?{full}:{})},order:publicOrder(sheet)};
}
export const openingState=()=>publicState(buildSlides(),0,worshipSheet());
