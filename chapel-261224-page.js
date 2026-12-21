const base='/ekodichurch/chapel/261224/';
const deck=[["너도 사진에 있어야지","목포정명여자고등학교 성탄 채플   2026. 12. 24.","누가복음 2장 8~14절"],["단체사진을 받으면\n누구부터 찾나요?"],["“잠깐, 찍어 준 애는\n어디 있어?”"],["AI로 사진에 넣어 주면\n그날 함께한 걸까요?"],["그날 밤, 목자들은\n들에서 양을 지켰습니다","누가복음 2장 8~10절"],["오늘 다윗의 동네에\n너희를 위하여 구주가 나셨으니\n곧 그리스도 주시니라","누가복음 2장 11절   개역개정"],["너희를 위하여"],["구주를 찾는 표적은\n구유에 누운 아기였습니다","누가복음 2장 12~14절"],["예수님은 우리 죄를 위해\n십자가에서 죽으시고\n다시 살아나셨습니다","고린도전서 15장 3~4절"],["정명의 선배들은 목포 거리에서\n대한독립만세를 외쳤습니다","1919년 4월 8일"],["“나 지금 매점 가는데,\n같이 갈래?”"],["너도 사진에 있어야지","메리 크리스마스, 정명 가족 여러분","오늘 너희를 위하여 구주가 나셨습니다"]];
const client=String.raw`function start(initial){
 const api='/storage/api/control/storage/google/chapel-261224/';
 const $=id=>document.getElementById(id);
 const host=!!$('script');
 let snapshot,index=0,busy=false,dirty=false,deck=initial,rev=-1;
 async function call(name,data){
  const options={cache:'no-store',credentials:'omit'};
  if(data){
   const token=sessionStorage.getItem('ekodi-auth-token');
   if(!token)throw Error('교회 예배준비실에 로그인하고 같은 탭에서 열어 주세요.');
   Object.assign(options,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(data)});
  }
  const res=await fetch(api+name,{...options,signal:AbortSignal.timeout(15000)});
  const body=await res.json();
  if(!res.ok)throw Error(body.error||'설교자 로그인 또는 연결을 확인하세요.');
  return body;
 }
 const status=t=>$('status').textContent=t;
 function render(){
  const [title,sub,foot]=deck[index];
  $('title').textContent=title;$('sub').textContent=sub||'';$('foot').textContent=foot||'';
  const photo=({1:20,2:21,10:12})[index];
  const img=$('photo');img.hidden=!photo;
  if(photo&&!img.src.endsWith('/'+photo+'.jpg'))img.src='/volunteer/assets/coal-2026/'+photo+'.jpg';
  $('count').textContent=(index+1)+' / 12';
  if(host&&snapshot){
   const row=snapshot.rows[index];
   $('jump').value=index;$('heading').textContent=row.heading;
   $('script').value=row.script;$('script').scrollTop=0;
   $('fields').replaceChildren(...row.fields.map((text,j)=>{
    const el=document.createElement('textarea');el.rows=2;el.maxLength=219;el.value=text;
    el.setAttribute('aria-label',['공개 본문','상단 문구','하단 문구'][j]);return el;
   }));
  }
 }
 const channel=new BroadcastChannel('ekodi-chapel-261224');
 function send(){channel.postMessage({index,deck});}
 async function go(n){
  if(busy||dirty||host&&!snapshot)return;
  index=Math.max(0,Math.min(11,n));render();
  if(!host){follow=false;$('follow').textContent='자동 연결';return}
  send();queued=index;void drain();
 }
 let queued=null,moving=false,follow=true;
 async function drain(){
  if(moving)return;moving=true;
  try{while(queued!==null){
   const target=queued;queued=null;
   try{await call('move',{index:target});$('live').textContent='전송 '+(target+1)+'장'}
   catch{$('live').textContent='외부 전송 실패 · 재전송을 누르세요'}
  }}finally{moving=false}
 }
 $('prev').onclick=()=>go(index-1);$('next').onclick=()=>go(index+1);
 document.onkeydown=e=>{
  if(/TEXTAREA|SELECT|INPUT/.test(e.target.tagName)&&!(e.target.readOnly&&e.target.id==='script'))return;
  const n={ArrowRight:index+1,PageDown:index+1,ArrowLeft:index-1,PageUp:index-1,Home:0,End:11}[e.key];
  if(n!==undefined){e.preventDefault();go(n)}
 };
 $('photo').onerror=()=>{$('photo').hidden=true};
 render();
 if(!host){
  let local=0;
  channel.onmessage=({data})=>{if(follow&&Number.isInteger(data.index)&&data.index>=0&&data.index<12){
   local=Date.now();index=data.index;deck=data.deck;render();status('');
  }};
  $('follow').onclick=()=>{follow=true;rev=-1;$('follow').textContent='자동 연결 중';channel.postMessage({ready:true})};
  $('full').onclick=()=>document.documentElement.requestFullscreen?.();
  channel.postMessage({ready:true});
  async function poll(){
   const began=Date.now();
   try{
    if(follow&&!document.hidden){
     const next=await call('public');
     if(follow&&next.rev>=rev&&began>local+2500&&next.index>=0&&next.index<12){
      rev=next.rev;index=next.index;
      if(next.deck)deck=next.deck;render();status('');
     }
    }
   }catch{status('연결 대기 중 · 수동 전환 가능')}
   setTimeout(poll,2000);
  }
  void poll();return;
 }
 channel.onmessage=e=>{if(e.data?.ready&&snapshot)send()};
 $('local').onchange=async e=>{
  const file=e.target.files[0];
  if(!file||file.size>100000||dirty||busy)return;
  const raw=(await file.text()).replace(/\r/g,'').split(/^설교자 참고 자료/m)[0];
  const parts=raw.split(/(?=^\d{2}\s+\d+:\d\d\s)/m).filter(t=>/^\d{2}\s+\d+:\d\d\s/.test(t));
  if(parts.length!==12||parts.some((p,i)=>parseInt(p)!==i+1)){status('구글 문서에서 내려받은 원고 TXT 파일을 선택해 주세요.');return}
  snapshot={rows:parts.map((part,i)=>({heading:part.split('\n')[0],script:part.slice(part.indexOf('\n')+1).trim(),fields:deck[i]}))};
  $('jump').replaceChildren(...snapshot.rows.map((r,i)=>new Option(r.heading,i)));
  $('controls').hidden=false;edit(false);$('edit').disabled=true;render();send();
  status('임시 읽기 모드 · 이 기기에서만 원고를 읽습니다. Google 저장은 연결 후 가능합니다.');
 };
 $('project').onclick=()=>window.open('../','_blank','noopener');
 $('resend').onclick=()=>go(index);
 $('jump').onchange=e=>go(Number(e.target.value));
 $('font').onclick=()=>{$('script').style.fontSize=($('script').style.fontSize==='30px'?'22px':'30px')};
 let end=0;
 $('timer').onclick=()=>{end=end?0:Date.now()+1200000};
 setInterval(()=>{let s=Math.max(0,Math.ceil((end-Date.now())/1000));$('timer').textContent=end?Math.floor(s/60)+':'+String(s%60).padStart(2,'0'):'20분 시작'},500);
 function edit(v){
  $('script').readOnly=!v;$('editbox').hidden=!v;
  $('edit').hidden=v;dirty=v;
  for(const k of ['prev','next','jump'])$(k).disabled=v;
 }
 $('edit').onclick=()=>{edit(true);status('원고는 비공개입니다. 공개 문구는 아래에서 별도로 수정하세요.')};
 $('cancel').onclick=()=>{if(!busy&&confirm('이 장의 변경을 취소할까요?')){render();edit(false);status('취소했습니다.')}};
 window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
 async function sync(save){
  if(busy)return;busy=true;
  const fields=[...$('fields').children].map(el=>el.value.trim());
  $('script').readOnly=true;$('editbox').disabled=true;
  try{
   status(save?'Google 원본 저장 및 확인 중…':'Google 원본 읽는 중…');
   snapshot=await call(save?'save':'open',save?{index,d:snapshot.d,p:snapshot.p,script:$('script').value.trim(),fields}:{index});
   $('edit').disabled=false;deck=snapshot.rows.map(r=>r.fields);
   $('jump').replaceChildren(...snapshot.rows.map((r,i)=>new Option(r.heading,i)));
   $('controls').hidden=false;edit(false);render();send();
   queued=index;void drain();status(save?'문서와 PPT 저장 확인':'원본 연결됨');
  }catch(e){status(e.message);if(save)$('script').readOnly=false}
  finally{busy=false;$('editbox').disabled=false}
 }
 $('save').onclick=()=>sync(true);$('reload').onclick=()=>{if(!dirty)sync(false)};
 void sync(false);
}
`;
export function chapelPage(path){
 if(path!==base&&path!==base+'presenter/')return null;
 const host=path!==base;
 const screen='<article><img hidden id="photo" alt="목포 사랑의 연탄 배달"><div><small id="sub"></small><h1 id="title"></h1><small id="foot"></small></div></article>';
 const nav='<nav><button id="prev">이전</button><span id="count"></span><button id="next">다음</button>';
 const panel=host?'<header>정명여고 성탄 채플　12.24 13:10 <a href="/ekodichurch/my/?tab=prep">예배준비실</a> <button id="reload">다시 읽기</button><details><summary>연결 장애 시 원고 TXT 열기</summary><input id="local" type="file" accept=".txt"></details></header><main hidden id="controls">'+nav+'<select id="jump" aria-label="원고 선택"></select><button id="timer">20분 시작</button><button id="font">가±</button><button id="project">공개창</button><button id="resend">재전송</button><span id="live"></span></nav><h2 id="heading"></h2><textarea id="script" aria-label="비공개 설교 원고" readonly></textarea><button id="edit">원고와 슬라이드 수정</button><fieldset id="editbox" hidden><legend>공개 슬라이드 문구</legend><div id="fields"></div><button id="save">Google 문서와 PPT에 저장</button><button id="cancel">취소</button></fieldset>'+screen+'</main>':screen+nav+'<button id="follow">자동 연결 중</button><button id="full">전체화면</button></nav>';
 const styles='*{box-sizing:border-box}body{margin:auto;background:#083438;color:#fff9eb;font:18px system-ui;text-align:center}header,nav{padding:8px;display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}button,select,a{background:#ffdfa3;padding:9px;border:0;border-radius:7px;color:#112f32;font:inherit;max-width:100%}article{height:83dvh;display:flex;align-items:center;justify-content:center;gap:2vw;padding:2vw}h1{white-space:pre-line;font-size:min(6vw,11vh);line-height:1.3;word-break:keep-all}small{color:#ffdfa3;font-size:min(3vw,5vh)}img{width:55%;max-height:70vh;object-fit:contain}img:not([hidden])+div h1{font-size:3.4vw}textarea{width:100%;padding:14px;font:22px/1.65 system-ui;background:#fffaf0;color:#132e30}#script{height:53dvh}#status{color:#ffdfa3}main{max-width:1050px;margin:auto}main article{height:auto}main h1,main img:not([hidden])+div h1{font-size:26px}main small{font-size:15px}@media(orientation:portrait){article{flex-direction:column}img{width:90%}img:not([hidden])+div h1{font-size:6vw}}';
 return new Response('<!doctype html><html lang="ko"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>정명여고 성탄 채플</title><style>'+styles+'</style><body><div role="status" id="status"></div>'+panel+'<script>('+client+')('+JSON.stringify(deck)+')</script></body></html>',{headers:{'content-type':'text/html;charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex','referrer-policy':'no-referrer'}});
}
