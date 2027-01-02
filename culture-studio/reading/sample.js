// READING-SAMPLE-001: 저자가 공개한 책의 한 장을 읽고 듣는다. 낭독은 성경 낭독과 같은 에코디 AI 음성이다.
const $=id=>document.getElementById('sample-'+id),LINK='/reading/?sample=ekodian-1',BASE='/_sites/culture/reading/sample/ekodian-1';
const panel=document.getElementById('reading-sample'),audio=$('audio'),voices=[...panel.querySelectorAll('[data-voice]')],speeds=[...panel.querySelectorAll('[data-speed]')];
let sample,voice='',current=-1,turn=0;
const files={},say=text=>{$('status').textContent=text};
const press=(buttons,on)=>{for(const button of buttons)button.setAttribute('aria-pressed',String(button===on))};
const lines=()=>[...$('text').children];
// 이어 듣기와 구간 이동이 모든 휴대폰에서 되도록 한 번에 받아 재생한다. 펼쳤을 때만 받는다.
async function file(name){
  if(files[name])return files[name];
  const response=await fetch(BASE+'-'+name+'.mp3');if(!response.ok)throw new Error('audio');
  return files[name]=URL.createObjectURL(await response.blob());
}
async function choose(name){
  const mine=++turn,at=current,playing=!audio.paused;press(voices,voices.find(b=>b.dataset.voice===name));say('낭독을 불러오는 중입니다.');
  try{
    const url=await file(name);if(mine!==turn)return;
    voice=name;audio.src=url;audio.playbackRate=audio.defaultPlaybackRate=Number(speeds.find(b=>b.getAttribute('aria-pressed')==='true').dataset.speed);
    // 목소리를 바꿔도 듣던 문장에서 이어진다.
    if(at>=0){await new Promise(done=>audio.addEventListener('loadedmetadata',done,{once:true}));if(mine!==turn)return;audio.currentTime=sample.audio[name].starts[at]}
    say('');if(playing)audio.play().catch(()=>say('재생 버튼을 눌러 주세요.'));
  }catch{if(mine===turn)say('낭독을 불러오지 못했습니다. 목소리를 다시 눌러 주세요.')}
}
function follow(){
  if(!voice)return;
  const starts=sample.audio[voice].starts;let index=-1;while(index+1<starts.length&&starts[index+1]<=audio.currentTime+.05)index++;
  if(index===current)return;
  lines()[current]?.removeAttribute('aria-current');current=index;const line=lines()[current];if(!line)return;
  line.setAttribute('aria-current','true');
  const box=line.getBoundingClientRect();if(!audio.paused&&(box.top<150||box.bottom>innerHeight-40))line.scrollIntoView({block:'center'});
}
async function open(){
  document.getElementById('tab-books').click();panel.hidden=false;panel.scrollIntoView({block:'start'});$('title').focus({preventScroll:true});
  if(sample)return;
  try{
    const response=await fetch(BASE+'.json');if(!response.ok)throw new Error('text');
    sample=await response.json();
    $('title').textContent=sample.title;
    $('text').replaceChildren(...sample.lines.map(text=>{const p=document.createElement('p');p.textContent=text;return p}));
    await choose('female');
  }catch{sample=undefined;say('글을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.')}
}
for(const button of voices)button.addEventListener('click',()=>{if(sample&&button.dataset.voice!==voice)choose(button.dataset.voice)});
for(const button of speeds)button.addEventListener('click',()=>{press(speeds,button);audio.playbackRate=audio.defaultPlaybackRate=Number(button.dataset.speed)});
audio.addEventListener('timeupdate',follow);audio.addEventListener('seeked',follow);
$('close').addEventListener('click',()=>{audio.pause();panel.hidden=true;document.querySelector('#reading-books .community-picks a[href="'+LINK+'"]')?.focus()});
document.addEventListener('click',event=>{
  if(event.ctrlKey||event.metaKey||event.shiftKey||!event.target.closest('a[href="'+LINK+'"]'))return;
  event.preventDefault();open();
});
for(const tab of document.querySelectorAll('[data-tab]'))tab.addEventListener('click',()=>{if(tab.dataset.tab!=='books')audio.pause()});
if(new URLSearchParams(location.search).get('sample')==='ekodian-1')open();
