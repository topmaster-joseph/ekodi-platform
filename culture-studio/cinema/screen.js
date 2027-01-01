// CINEMA-SCREEN-001 (대표 지시 2027-01-02): 모임 날 정한 시각부터 자정까지 이 화면에서 영화를 바로 본다.
// 영화 파일을 올리지 않고, 권리를 가진 기관이 유튜브에 공개한 영상만 재생한다. 영상의 채널이 아래 이름과 다르면 재생하지 않는다.
// 누르기 전에는 유튜브에 아무것도 요청하지 않는다. 미리 점검은 /cinema/?screen=check 로 연다.
'use strict';
(()=>{
  const OFFICIAL=/한국고전영화|Korean Classic Film|한국영상자료원|Korean Film Archive/i,PLAYER='https://www.youtube-nocookie.com';
  const root=document.getElementById('film-screen'),play=document.getElementById('screen-play'),note=document.getElementById('screen-note'),link=document.getElementById('screen-link');
  if(!root||!play)return;
  const video=root.dataset.video,opens=Date.parse(root.dataset.opens),closes=Date.parse(root.dataset.closes);
  if(!/^[\w-]{11}$/.test(video)||!(opens<closes))return;
  const check=new URLSearchParams(location.search).get('screen')==='check';
  const box=root.querySelector('.screen-box');
  let frame=null,timer=0;
  function stop(text){clearInterval(timer);frame?.remove();frame=null;play.hidden=false;note.textContent=text}
  function start(){
    if(frame)return;
    const src=new URL('/embed/'+video,PLAYER);
    src.search=new URLSearchParams({rel:'0',playsinline:'1',autoplay:'1',enablejsapi:'1',origin:location.origin});
    frame=document.createElement('iframe');
    frame.title=root.querySelector('h2').textContent+' 영화';
    frame.allow='autoplay; fullscreen; encrypted-media; picture-in-picture';frame.allowFullscreen=true;
    // 유튜브는 어느 사이트에서 재생하는지 모르면 재생을 거절한다(오류 153).
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.src=src.href;play.hidden=true;note.textContent='';box.append(frame);
    // 재생기가 준비될 때까지 상태를 알려 달라고 청한다.
    let tries=0;clearInterval(timer);
    timer=setInterval(()=>{if(!frame||++tries>40)return clearInterval(timer);frame.contentWindow?.postMessage(JSON.stringify({event:'listening',id:'film',channel:'widget'}),PLAYER)},500);
  }
  window.addEventListener('message',event=>{
    if(event.origin!==PLAYER||!frame||event.source!==frame.contentWindow)return;
    let data;try{data=JSON.parse(event.data)}catch{return}
    if(data?.event==='onError'){root.dataset.error=String(data.info);stop('이 화면에서 재생되지 않습니다. 아래 「유튜브에서 열기」로 봐 주세요.');return}
    const about=data?.info?.videoData;
    if(!about?.author)return;
    clearInterval(timer);
    root.dataset.author=about.author;root.dataset.title=about.title||'';
    if(!OFFICIAL.test(about.author)){stop('공식 공개 영상인지 확인되지 않아 재생을 멈췄습니다.');link.hidden=true;return}
    link.textContent=about.author;
  });
  play.addEventListener('click',start);
  function place(){
    const now=Date.now(),open=check||now>=opens&&now<closes;
    root.hidden=!open;
    if(!open&&frame)stop('');
    if(now<closes)setTimeout(place,Math.min(Math.max((now<opens?opens:closes)-now,1000),60000));
  }
  place();
  if(check)start();
})();
