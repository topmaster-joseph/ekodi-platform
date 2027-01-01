// READING-HOME-001: 독서모임 진행 도구. 시간·질문·메모는 이 기기에만 있고 아무 데도 보내지 않는다.
import {TOPICS,topicById,formatFacilitatorGuide,createMeetingState,tickMeeting,toggleMeeting,changeMeetingStage,formatMeetingClock,formatMeetingNotes} from './topics.js';
const $=id=>document.getElementById('tool-'+id),asked=new URLSearchParams(location.search).get('topic');
let topic=topicById(asked),meeting=createMeetingState(topic),question=0,ticker=0;
const say=text=>{$('status').textContent=text};
for(const item of TOPICS){const option=document.createElement('option');option.value=item.id;option.textContent=item.title;$('topic').append(option)}
function clock(){
  $('clock').textContent=formatMeetingClock(meeting.secondsLeft);
  $('run').textContent=meeting.running?'멈춤':meeting.secondsLeft?'시작':'끝';
  $('run').disabled=!meeting.secondsLeft;
  if(!meeting.running){clearInterval(ticker);ticker=0}
}
function tick(){
  const was=meeting.running;meeting=tickMeeting(meeting,Date.now());clock();
  if(was&&!meeting.running)say('시간이 끝났습니다. 다음 순서로 넘어가세요.');
}
function showQuestion(){
  $('question').textContent=topic.questions[question];$('count').textContent=(question+1)+' / '+topic.questions.length;
  $('prev').disabled=!question;$('next').disabled=question===topic.questions.length-1;
}
function goStage(index,focus){
  meeting=changeMeetingStage(meeting,topic,index);say('');stages();
  if(focus)$('stages').querySelector('[aria-current]').focus();
}
function stages(){
  $('stages').replaceChildren(...topic.stages.map((stage,index)=>{
    const li=document.createElement('li'),button=document.createElement('button'),time=document.createElement('span');
    button.type='button';time.textContent=stage.min+'분';button.append((index+1)+'. '+stage.label,time);
    if(index===meeting.stageIndex)button.setAttribute('aria-current','step');
    button.addEventListener('click',()=>goStage(index,true));li.append(button);return li;
  }));
  $('detail').textContent=topic.stages[meeting.stageIndex].detail;clock();
}
function show(){
  $('topic').value=topic.id;$('title').textContent=topic.title;$('books').textContent='읽을 자료 '+topic.books;$('links').hidden=topic.id!=='plague';
  question=0;meeting=createMeetingState(topic);stages();showQuestion();
}
async function copy(text,done){try{await navigator.clipboard.writeText(text);say(done)}catch{say('이 브라우저에서는 복사할 수 없습니다.')}}
$('topic').addEventListener('change',()=>{
  if($('notes').value.trim()&&!confirm('적어 둔 진행 메모가 지워집니다. 주제를 바꿀까요?')){$('topic').value=topic.id;return}
  $('notes').value='';topic=topicById($('topic').value);say('');show();
});
$('run').addEventListener('click',()=>{meeting=toggleMeeting(meeting,Date.now());say('');clock();if(meeting.running)ticker=setInterval(tick,1000)});
$('reset').addEventListener('click',()=>goStage(meeting.stageIndex));
$('prev').addEventListener('click',()=>{question--;showQuestion()});
$('next').addEventListener('click',()=>{question++;showQuestion()});
$('copy').addEventListener('click',()=>copy(formatFacilitatorGuide(topic),'진행안을 복사했습니다.'));
// 링크에는 주제만 담고 메모는 담지 않는다.
$('share').addEventListener('click',()=>copy(location.origin+'/reading/?topic='+topic.id,'링크를 복사했습니다.'));
$('save').addEventListener('click',()=>{
  if(!$('notes').value.trim()){say('먼저 메모를 적어 주세요.');return}
  const url=URL.createObjectURL(new Blob(['\uFEFF',formatMeetingNotes(topic,$('notes').value,meeting.stageIndex,topic.questions[question])],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');
  link.href=url;link.download='ekodi-reading-'+topic.id+'.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);say('메모를 내려받았습니다.');
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&meeting.running)tick()});
show();
// 주제가 담긴 링크(옛 함께읽기 공유 링크 포함)로 오면 진행 도구를 바로 연다.
if(asked)document.getElementById('tab-tools').click();
