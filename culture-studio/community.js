// CULTURE-COMMUNITY-001 (대표 지시 2027-01-02): 문화예술 각 분야에서 추천하고, 감상을 나누고 토론하고, 아이디어를 제안받는다.
// 이 파일은 분야별 글감만 그린다. 글을 올리고 읽는 일은 cinema/talk.js 가 모든 분야에서 함께 맡는다(이 파일 다음에 불러온다).
// 추천작 사실 확인 2027-01-02: 한국민족문화대백과(세한도·인왕제색도), 국가지표체계(판소리·강강술래·아리랑·난중일기 등재 연도).
'use strict';
(()=>{
  const FIELDS={
    art:{
      title:'함께 보고 싶은 그림',
      picks:[
        ['세한도','김정희 · 1844년','유배지까지 책을 보내 준 제자에게 답으로 그린 겨울 나무들','https://encykorea.aks.ac.kr/Article/E0038956'],
        ['인왕제색도','정선 · 1751년','비 갠 뒤의 인왕산. 늘 보던 산이 새로 보입니다','https://encykorea.aks.ac.kr/Article/E0046984'],
        ['탕자의 귀환','렘브란트 · 1660년대','돌아온 아들의 등을 감싼 아버지의 두 손']],
      pick:'작품 제목과 작가, 추천하는 이유',
      feel:'마음에 오래 남은 그림은 무엇인가요?',
      debate:'AI가 그린 그림도 예술일까요?',
      idea:'함께 그리기, 마을 벽화, 작은 전시. 무엇을 해 보면 좋을까요?'},
    photo:{
      title:'함께 보고 싶은 사진',
      picks:[
        ['윤미네 집','전몽각','딸이 태어나 결혼하는 날까지 아버지가 찍은 사진집'],
        ['이주민 어머니','도로시아 랭 · 1936년','대공황 시절, 아이들을 품은 한 어머니의 얼굴'],
        ['지구돋이','아폴로 8호 · 1968년','달 곁에서 바라본 푸른 지구']],
      pick:'사진이나 사진집 제목, 추천하는 이유',
      feel:'다시 꺼내 보고 싶은 사진 한 장에는 무엇이 담겨 있나요?',
      debate:'남이 나온 사진, 어디까지 올려도 괜찮을까요?',
      idea:'마을 기록, 어르신 사진, 옛 사진 복원. 무엇을 해 보면 좋을까요?'},
    cinema:{
      pick:'영화 제목과 추천하는 이유',
      idea:'다음 영화모임에서 무엇을 해 보면 좋을까요?'},
    reading:{
      pick:'책 제목과 지은이, 추천하는 이유',
      idea:'다음 독서모임에서 무엇을 해 보면 좋을까요?'},
    stage:{
      title:'함께 보고 싶은 공연',
      picks:[
        ['심청가','판소리','딸과 아버지의 이별과 만남. 판소리는 2003년 유네스코 인류무형유산'],
        ['강강술래','함께 추는 춤','보는 사람 없이 모두가 손을 잡는 공연. 2009년 유네스코 인류무형유산'],
        ['우리 읍내','손턴 와일더 · 1938년','평범한 하루가 얼마나 귀한지 묻는 연극']],
      pick:'공연이나 축제 이름, 추천하는 이유',
      feel:'지금도 생각나는 공연이나 축제는 무엇인가요?',
      debate:'우리 마을 축제에 무엇을 더하고 무엇을 덜면 좋을까요?',
      idea:'작은 음악회, 마을 연극, 낭독회. 무엇을 해 보면 좋을까요?'},
    music:{
      title:'함께 듣고 싶은 노래',
      picks:[
        ['아리랑','우리 민요','지역마다 가락과 사연이 다른 노래. 2012년 유네스코 인류무형유산'],
        ['어메이징 그레이스','존 뉴턴 · 18세기','노예무역선 선장이던 사람이 쓴 은혜의 고백'],
        ['마태수난곡','바흐 · 1727년','예수님의 수난을 따라가는 긴 묵상']],
      pick:'곡 제목과 부른 사람, 추천하는 이유 (가사는 옮기지 말아 주세요)',
      feel:'요즘 마음에 머무는 노래는 무엇인가요?',
      debate:'함께 부를 노래, 익숙한 곡과 새로운 곡 가운데 무엇이 더 좋을까요?',
      idea:'합창, 찬양모임, 노래 만들기. 무엇을 해 보면 좋을까요?'},
    publishing:{
      title:'기록이 책이 된 이야기',
      picks:[
        ['난중일기','이순신','전쟁 가운데 날마다 쓴 기록. 2013년 유네스코 세계기록유산'],
        ['안네의 일기','안네 프랑크 · 1947년','숨어 지낸 소녀의 일기가 세계가 읽는 책으로'],
        ['열하일기','박지원 · 1780년 여행','낯선 길에서 보고 듣고 물은 것을 적은 여행기']],
      pick:'책 제목과 지은이, 추천하는 이유',
      feel:'마음에 오래 남은 책은 무엇인가요?',
      debate:'AI의 도움을 받아 쓴 책, 지은이는 누구일까요?',
      idea:'마을 문집, 가족 이야기책, 공동 집필. 무엇을 해 보면 좋을까요?'},
    culture:{idea:'문화예술로 우리 마을에서 함께 해 보고 싶은 일은 무엇인가요?'}
  };
  const el=(tag,text,attrs={})=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n};
  let serial=0;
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
    for(const [title,by,why,link] of field.picks){
      const li=el('li'),row=el('div',null,{class:'community-row'}),talk=el('button','감상 쓰기',{type:'button','aria-label':'「'+title+'」 감상 쓰기'});
      talk.addEventListener('click',()=>talkAbout(title));row.append(talk);
      if(link)row.append(el('a','작품 알아보기',{href:link,target:'_blank',rel:'noopener noreferrer','aria-label':'「'+title+'」 알아보기'}));
      li.append(el('b',title),el('small',by),el('p',why),row);list.append(li);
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
