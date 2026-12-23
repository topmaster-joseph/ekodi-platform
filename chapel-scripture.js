// 원고 속 성경 구절 찾기. 브라우저에 그대로 실어 보내므로 바깥 이름을 쓰지 않는다.
// books: [[책 ID, 이름, 약자], …]. 책 이름이 없는 「[11절을 읽는다]」는 바로 앞에 나온 책·장을 이어받는다(대괄호 안에서만).
export function scriptureRefs(line,books,previous){
 const refs=[],text=String(line||'').replace(/요한\s*([123])서/g,(_,n)=>'요한'+'일이삼'[n-1]+'서');
 const names=books.map(b=>b[1]).sort((a,b)=>b.length-a.length).join('|'),short=books.map(b=>b[2]).sort((a,b)=>b.length-a.length).join('|');
 const range='(\\d{1,3})\\s*절?(?:\\s*(?:[~∼〜～–—-]|부터|에서)\\s*(\\d{1,3})\\s*절?)?';
 const full=new RegExp('('+names+')\\s*(\\d{1,3})\\s*(?:(?:장|편)\\s*(?:'+range+')?|:\\s*'+range+')|(?:^|[\\s(\\[「“])('+short+')\\s*(\\d{1,3})\\s*:\\s*'+range,'g');
 // 이름 붙은 안쪽 함수를 두지 않는다: 배포 번들러가 붙이는 도우미(__name)는 브라우저로 가지 않는다.
 const found=[...text.matchAll(full)].map(m=>m[1]?[books.find(b=>b[1]===m[1]),m[2],m[3]||m[5],m[4]||m[6]]:[books.find(b=>b[2]===m[7]),m[8],m[9],m[10]]);
 if(!found.length&&previous&&/^\s*\[.*\]\s*$/.test(text)){
  const m=text.match(new RegExp('(?:(\\d{1,3})\\s*[장편]\\s*)?(\\d{1,3})(?:\\s*절)?(?:\\s*(?:[~∼〜～–—-]|부터|에서)\\s*(\\d{1,3}))?\\s*절'));
  if(m)found.push([previous.book,m[1]||previous.chapter,m[2],m[3]]);
 }
 for(const [book,c,f,t] of found){
  const chapter=Number(c),from=Number(f||0),to=Number(t||f||0);
  if(!book||!chapter||to<from)continue;
  previous={book,chapter};
  const label=book[1]+' '+chapter+(book[0]==='PSA'?'편':'장')+(from?' '+from+(to>from?'~'+to:'')+'절':'');
  if(!refs.some(r=>r.label===label))refs.push({id:book[0],chapter,from,to,label});
 }
 return {refs,previous};
}
// 화면으로 보내는 본문의 형식과 크기를 서버에서 한 번 더 확인한다.
export function cleanVerse(v){
 if(!v||typeof v!=='object')return null;
 const line=l=>Array.isArray(l)&&l.length===2&&Number.isInteger(l[0])&&l[0]>=0&&l[0]<=176&&typeof l[1]==='string'&&l[1].trim()&&l[1].length<=600;
 if(typeof v.label!=='string'||!/^[가-힣]{2,12} \d{1,3}[장편](?: \d{1,3}(?:~\d{1,3})?절)?$/.test(v.label)||typeof v.version!=='string'||v.version.length>12)return null;
 if(!Array.isArray(v.lines)||!v.lines.length||v.lines.length>30||!v.lines.every(line)||JSON.stringify(v.lines).length>6000)return null;
 return {label:v.label,version:v.version,lines:v.lines.map(([n,t])=>[n,t.trim()])};
}
