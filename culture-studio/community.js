// CULTURE-COMMUNITY-001 (대표 지시 2027-01-02): 문화예술 각 분야에서 추천하고, 감상을 나누고 토론하고, 아이디어를 제안받는다.
// 이 파일은 분야별 글감만 그린다. 글을 올리고 읽는 일은 cinema/talk.js 가 모든 분야에서 함께 맡는다(이 파일 다음에 불러온다).
// CULTURE-PLAY-001 (대표 지시 2027-01-02): 추천작은 카드 안에서 바로 보고 듣는다. 파일을 올리지 않고 권리를 가진 기관이 유튜브에 공개한 영상만 재생하며,
// 영상의 채널이 정한 이름과 다르면 멈춘다. 누르기 전에는 유튜브를 부르지 않는다. 그림과 사진은 저작권이 끝난 작품만 위키미디어 공용에서 보여 준다.
// 영상 확인 2027-01-03: 유튜브 oEmbed 로 채널 이름과 외부 재생 허용을 하나씩 대조했다. 국립중앙박물관 영상은 외부 재생을 막아 두어 그림을 보여 주고 영상은 링크로만 잇는다.
// 추천작 사실 확인 2027-01-02: 한국민족문화대백과(세한도·인왕제색도), 국가지표체계(판소리·강강술래·아리랑·난중일기 등재 연도).
'use strict';
(()=>{
  const FIELDS={
    art:{
      title:'함께 보고 싶은 그림',
      picks:[
        ['세한도','김정희 · 1844년','유배지까지 책을 보내 준 제자에게 답으로 그린 겨울 나무들','https://encykorea.aks.ac.kr/Article/E0038956',{image:'Sehando.jpg',watch:'lpfJr0kbUQY'}],
        ['인왕제색도','정선 · 1751년','비 갠 뒤의 인왕산. 늘 보던 산이 새로 보입니다','https://encykorea.aks.ac.kr/Article/E0046984',{image:'Inwangjesaekdo.jpg',watch:'So64DjPS-os'}],
        ['탕자의 귀환','렘브란트 · 1660년대','돌아온 아들의 등을 감싼 아버지의 두 손','',{image:'Rembrandt Harmensz van Rijn - Return of the Prodigal Son - Google Art Project.jpg'}]],
      pick:'작품 제목과 작가, 추천하는 이유',
      feel:'마음에 오래 남은 그림은 무엇인가요?',
      debate:'AI가 그린 그림도 예술일까요?',
      idea:'함께 그리기, 마을 벽화, 작은 전시. 무엇을 해 보면 좋을까요?'},
    photo:{
      title:'함께 보고 싶은 사진',
      picks:[
        ['이주민 어머니','도로시아 랭 · 1936년','대공황 시절, 아이들을 품은 한 어머니의 얼굴','',{image:'Lange-MigrantMother02.jpg'}],
        ['지구돋이','아폴로 8호 · 1968년','달 곁에서 바라본 푸른 지구','',{image:'NASA-Apollo8-Dec24-Earthrise.jpg',video:'dE-vOscpiNc',by:'nasa'}]],
      pick:'사진이나 사진집 제목, 추천하는 이유',
      feel:'다시 꺼내 보고 싶은 사진 한 장에는 무엇이 담겨 있나요?',
      debate:'남이 나온 사진, 어디까지 올려도 괜찮을까요?',
      idea:'마을 기록, 어르신 사진, 옛 사진 복원. 무엇을 해 보면 좋을까요?'},
    cinema:{
      title:'다음에는 무엇을 볼까요?',
      picks:[
        ['마부','강대진 감독 · 1961년','홀아버지와 네 남매가 서로를 일으키는 이야기','',{video:'UqqB0HUFmUU',by:'film'}],
        ['축제','임권택 감독 · 1996년 · 중학생 이상','할머니를 보내며 다시 모인 가족','',{video:'PNXf_ibPc7o',by:'film'}]],
      pick:'영화 제목과 추천하는 이유',
      idea:'다음 영화모임에서 무엇을 해 보면 좋을까요?'},
    reading:{
      title:'다음에는 무엇을 읽을까요?',
      picks:[
        ['안네의 일기','안네 프랑크 · 1947년','숨어 지낸 소녀가 끝까지 놓지 않은 기록','https://www.annefrank.org/en/anne-frank/anne-frank-video-series/','','공식 영상 보기'],
        ['성경','에코디성경읽기','하루 분량을 소리로 듣고 함께 읽습니다','/bible/','','낭독 들으러 가기'],
        ['에코디언을 찾아서','정찬균','교회는 건물일까, 사람일까?','/reading/?sample=ekodian-1',null,'1장 읽기·듣기'],
        ['페스트','알베르 카뮈 · 1947년','재난 앞에서 서로를 지키는 사람들','/reading/?topic=plague','','진행안 보기']],
      pick:'책 제목과 지은이, 추천하는 이유',
      idea:'다음 독서모임에서 무엇을 해 보면 좋을까요?'},
    stage:{
      title:'함께 보고 싶은 공연',
      picks:[
        ['심청가','판소리','딸과 아버지의 이별과 만남. 판소리는 2003년 유네스코 인류무형유산','',{video:'uryeZdHMtgw',by:'gugak'}],
        ['강강술래','함께 추는 춤','보는 사람 없이 모두가 손을 잡는 공연. 2009년 유네스코 인류무형유산','',{video:'6D73WBzzEG4',by:'unesco'}]],
      pick:'공연이나 축제 이름, 추천하는 이유',
      feel:'지금도 생각나는 공연이나 축제는 무엇인가요?',
      debate:'우리 마을 축제에 무엇을 더하고 무엇을 덜면 좋을까요?',
      idea:'작은 음악회, 마을 연극, 낭독회. 무엇을 해 보면 좋을까요?'},
    music:{
      title:'함께 듣고 싶은 노래',
      picks:[
        ['아리랑','우리 민요','지역마다 가락과 사연이 다른 노래. 2012년 유네스코 인류무형유산','',{audio:'Yrz49xxOC24',by:'unesco'}],
        ['어메이징 그레이스','존 뉴턴 · 18세기','노예무역선 선장이던 사람이 쓴 은혜의 고백','',{audio:'aKp8S_ch-MM',by:'marine'}],
        ['마태수난곡','바흐 · 1727년','예수님의 수난을 따라가는 긴 묵상. 베드로의 눈물을 담은 아리아부터','',{audio:'Zry9dpM1_n4',by:'bach'}]],
      pick:'곡 제목과 부른 사람, 추천하는 이유 (가사는 옮기지 말아 주세요)',
      feel:'요즘 마음에 머무는 노래는 무엇인가요?',
      debate:'함께 부를 노래, 익숙한 곡과 새로운 곡 가운데 무엇이 더 좋을까요?',
      idea:'합창, 찬양모임, 노래 만들기. 무엇을 해 보면 좋을까요?'},
    publishing:{
      title:'기록이 책이 된 이야기',
      picks:[
        ['난중일기','이순신','전쟁 가운데 날마다 쓴 기록. 2013년 유네스코 세계기록유산'],
        ['안네의 일기','안네 프랑크 · 1947년','숨어 지낸 소녀의 일기가 세계가 읽는 책으로','https://www.annefrank.org/en/anne-frank/anne-frank-video-series/','','공식 영상 보기'],
        ['열하일기','박지원 · 1780년 여행','낯선 길에서 보고 듣고 물은 것을 적은 여행기']],
      pick:'책 제목과 지은이, 추천하는 이유',
      feel:'마음에 오래 남은 책은 무엇인가요?',
      debate:'AI의 도움을 받아 쓴 책, 지은이는 누구일까요?',
      idea:'마을 문집, 가족 이야기책, 공동 집필. 무엇을 해 보면 좋을까요?'},
    culture:{idea:'문화예술로 우리 마을에서 함께 해 보고 싶은 일은 무엇인가요?'}
  };
  const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
  let serial=0;
  const PLAYER='https://www.youtube-nocookie.com',COMMONS='https://commons.wikimedia.org/wiki/';
  // 채널 이름과 화면에 적을 기관 이름
  const SOURCES={film:[/한국고전영화|Korean Classic Film|한국영상자료원|Korean Film Archive/i,'한국영상자료원'],
    gugak:[/국립국악원|National Gugak Center/i,'국립국악원'],unesco:[/UNESCO/i,'유네스코'],marine:[/Marine Band/i,'미국 해병대 군악대'],bach:[/Netherlands Bach Society|Bachvereniging/i,'네덜란드 바흐 협회'],nasa:[/NASA/,'미국 항공우주국(NASA)']};
  let live=null;
  function stop(text=''){
    if(!live)return;
    clearInterval(live.timer);live.frame.remove();live.button.textContent=live.label;live.button.setAttribute('aria-expanded','false');live.note.textContent=text;live=null;
  }
  function player(title,media,row,li){
    const id=media.video||media.audio,[,name]=SOURCES[media.by],label=media.audio?'바로 듣기':'바로 보기';
    const button=el('button',label,{type:'button',class:'primary','aria-expanded':'false','aria-label':'「'+title+'」 '+label}),note=el('p','',{class:'community-note',role:'status'}),box=el('div',null,{class:'community-screen'});
    button.addEventListener('click',()=>{
      if(live?.button===button)return stop();
      stop();
      const frame=el('iframe',null,{title:'「'+title+'」 '+name+' 공식 영상',allow:'autoplay; fullscreen; encrypted-media; picture-in-picture',allowfullscreen:'',referrerpolicy:'strict-origin-when-cross-origin'});
      frame.src=PLAYER+'/embed/'+id+'?'+new URLSearchParams({rel:'0',playsinline:'1',autoplay:'1',enablejsapi:'1',origin:location.origin});
      let tries=0;
      live={button,label,note,frame,allowed:SOURCES[media.by][0],timer:setInterval(()=>{if(++tries>40)return clearInterval(live?.timer);frame.contentWindow?.postMessage(JSON.stringify({event:'listening',id:'pick',channel:'widget'}),PLAYER)},500)};
      note.textContent='';button.textContent='닫기';button.setAttribute('aria-expanded','true');box.append(frame);
    });
    row.append(button);
    row.append(el('a','유튜브에서 열기',{href:'https://www.youtube.com/watch?v='+id,target:'_blank',rel:'noopener noreferrer','aria-label':'「'+title+'」 유튜브에서 열기'}));
    li.append(box,note,el('small','영상 '+name,{class:'community-credit'}));
  }
  window.addEventListener('message',event=>{
    if(!live||event.origin!==PLAYER||event.source!==live.frame.contentWindow)return;
    let data;try{data=JSON.parse(event.data)}catch{return}
    if(data?.event==='onError')return stop('이 화면에서 재생되지 않습니다. 「유튜브에서 열기」로 봐 주세요.');
    const author=data?.info?.videoData?.author;if(!author)return;
    clearInterval(live.timer);
    if(!live.allowed.test(author))stop('공식 공개 영상인지 확인되지 않아 재생을 멈췄습니다.');
  });
  function picture(title,by,file,li){
    const link=el('a',null,{href:COMMONS+'File:'+encodeURIComponent(file.replaceAll(' ','_')),target:'_blank',rel:'noopener noreferrer',class:'community-image','aria-label':'「'+title+'」 크게 보기'});
    const image=el('img',null,{alt:'「'+title+'」 '+by,loading:'lazy',decoding:'async',referrerpolicy:'no-referrer'});
    image.addEventListener('error',()=>{image.remove();link.textContent='작품 보러 가기'});
    image.src=COMMONS+'Special:FilePath/'+encodeURIComponent(file.replaceAll(' ','_'))+'?width=960';
    link.append(image);li.append(link,el('small','이미지 위키미디어 공용 · 누르면 크게 보입니다',{class:'community-credit'}));
  }
  function nameRow(){const row=el('label','이름·별명 (필수)',{class:'talk-name'});row.append(el('input',null,{required:'','aria-required':'true',maxlength:'20',autocomplete:'nickname'}));return row}
  function card(question,small,title,placeholder,button,sort){
    const id='community-'+question+'-'+(++serial),box=el('article',null,{class:'talk','data-question':question,...(sort?{'data-sort':sort}:{})}),head=el('h2',null,{id}),form=el('form',null,{novalidate:''});
    head.append(el('small',small),document.createTextNode(title));
    form.append(el('textarea',null,{name:'message',rows:'2',maxlength:'500','aria-labelledby':id,placeholder:placeholder+' (모두에게 공개)'}),el('button',button,{type:'submit',class:'primary'}));
    box.append(head,form,el('p',null,{class:'talk-error',role:'alert'}),el('ul',null,{class:'talk-list','aria-live':'polite','aria-labelledby':id}));
    return box;
  }
  // 추천작에서 바로 감상 쓰기로 이어 준다.
  function talkAbout(title){
    document.getElementById('tab-talk')?.click();
    const box=document.querySelector('[data-question="feel"] textarea');if(!box)return;
    if(!box.value.trim())box.value='「'+title+'」 ';
    box.closest('.talk').scrollIntoView({block:'start'});box.focus({preventScroll:true});box.setSelectionRange(box.value.length,box.value.length);
  }
  function picks(field){
    const list=el('ul',null,{class:'community-picks'});
    for(const [title,by,why,link,media,linkName] of field.picks){
      const li=el('li'),row=el('div',null,{class:'community-row'}),talk=el('button','감상 쓰기',{type:'button','aria-label':'「'+title+'」 감상 쓰기'});
      talk.addEventListener('click',()=>talkAbout(title));
      li.append(el('b',title),el('small',by),el('p',why));
      if(media?.image)picture(title,by,media.image,li);
      li.append(row);
      if(media?.by)player(title,media,row,li);
      if(media?.watch)row.append(el('a','박물관 해설 영상',{href:'https://www.youtube.com/watch?v='+media.watch,target:'_blank',rel:'noopener noreferrer','aria-label':'「'+title+'」 국립중앙박물관 해설 영상'}));
      if(link)row.append(el('a',linkName||(link.startsWith('/')?'책 보기':'작품 알아보기'),{href:link,...(link.startsWith('/')?{}:{target:'_blank',rel:'noopener noreferrer'}),'aria-label':'「'+title+'」 '+(linkName||'알아보기')}));
      if(field.feel)row.append(talk);
      list.append(li);
    }
    return list;
  }
  const parts={
    picks:f=>[el('h2',f.title,{class:'community-title'}),picks(f)],
    pick:f=>[nameRow(),card('pick','추천','나도 추천하기',f.pick,'추천하기','hearts')],
    talk:f=>[nameRow(),card('feel','감상',f.feel,'내 감상 적기','나누기'),card('debate','토론',f.debate,'내 생각과 이유 적기','의견 내기')],
    idea:f=>[nameRow(),card('idea','아이디어',f.idea,'아이디어 적기','제안하기','hearts')]
  };
  for(const root of document.querySelectorAll('[data-community]')){
    const field=FIELDS[String(root.dataset.talk||'').replace(/^field-/,'')];if(!field)continue;
    let named=false;
    for(const part of root.dataset.community.split(' '))for(const node of parts[part](field)){
      // 한 화면에 이름 칸은 하나만 둔다.
      if(node.classList.contains('talk-name')){if(named)continue;named=true}
      root.append(node);
    }
  }
})();
