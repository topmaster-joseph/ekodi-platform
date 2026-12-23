// 주민 의견 보내기·공개된 의견 보기. 이름·연락처를 받지 않는다.
const API='/api/cgmurrc/opinions';
const $=id=>document.getElementById(id);
const STANCE={agree:'찬성·기대',improve:'보완 제안',concern:'우려·반대',question:'질문'};
const RELATION={resident:'주민',merchant:'상인',student:'학생·교직원',other:'기타'};
const HANDLING={pending:'',forwarded:'무안군에 전달',reflected:'반영',not_adopted:'반영 어려움'};
const TOPIC=Object.fromEntries([...$('topic').options].filter(o=>o.value).map(o=>[o.value,o.textContent]));
let submissionKey=crypto.randomUUID(),view=null;
function el(tag,props={},...children){const e=document.createElement(tag);Object.assign(e,props);e.append(...children);return e}
function say(text,kind=''){const m=$('formMsg');m.textContent=text;m.className='msg '+kind;m.hidden=!text}
function render(){
  const pick=$('filter').value,list=view.opinions.filter(o=>!pick||o.topic===pick);
  $('count').textContent=`지금까지 접수 ${view.total}건 · 공개 ${view.opinions.length}건`;
  $('list').replaceChildren(...(list.length?list.map(o=>{
    const item=el('article',{className:'op'},
      el('div',{className:'opmeta'},el('b',{},TOPIC[o.topic]||'의견'),el('span',{},[STANCE[o.stance],RELATION[o.relation],o.date.replaceAll('-','. ')+'.'].filter(Boolean).join(' · '))),
      el('p',{},o.body));
    if(o.reply||HANDLING[o.handling])item.append(el('div',{className:'reply'},el('b',{},['사무국 답변',HANDLING[o.handling]].filter(Boolean).join(' · ')),...(o.reply?[el('p',{},o.reply)]:[])));
    return item;
  }):[el('p',{className:'muted'},'아직 공개된 의견이 없습니다. 보내 주신 의견은 사무국 확인 뒤 여기에 올라옵니다.')]));
}
async function load(){
  try{
    const r=await fetch(API,{cache:'no-store',credentials:'omit'});const d=await r.json();
    if(!r.ok||!d.ok)throw new Error();
    view=d;render();
  }catch{$('list').replaceChildren(el('p',{className:'muted'},'의견 목록을 불러오지 못했습니다. 잠시 후 새로 고쳐 주세요.'))}
}
for(const a of document.querySelectorAll('[data-topic]'))a.addEventListener('click',()=>{$('topic').value=a.dataset.topic});
$('body').addEventListener('input',()=>{$('len').textContent=`${$('body').value.length} / 1,000자`});
$('filter').addEventListener('change',()=>view&&render());
$('form').addEventListener('submit',async event=>{
  event.preventDefault();
  const stance=document.querySelector('input[name=stance]:checked')?.value;
  if(!$('topic').value){say('어떤 사업에 대한 의견인지 골라 주세요.','err');$('topic').focus();return}
  if(!stance){say('의견의 성격을 골라 주세요.','err');return}
  if($('body').value.trim().length<5){say('의견을 5자 이상 적어 주세요.','err');$('body').focus();return}
  $('send').disabled=true;say('보내는 중입니다.');
  try{
    const r=await fetch(API,{method:'POST',credentials:'omit',headers:{'content-type':'application/json','x-ekodi-intake-request':'1'},
      body:JSON.stringify({topic:$('topic').value,stance,relation:$('relation').value,body:$('body').value,website:$('website').value,submission_key:submissionKey})});
    const d=await r.json().catch(()=>null);
    if(!r.ok||!d?.ok){say(d?.error||'보내지 못했습니다. 잠시 후 다시 눌러 주세요.','err');return}
    submissionKey=crypto.randomUUID();$('body').value='';$('len').textContent='0 / 1,000자';
    say('의견이 접수되었습니다. 고맙습니다. 사무국이 확인한 뒤 이 화면에 공개합니다.','ok');load();
  }catch{say('인터넷 연결을 확인한 뒤 다시 눌러 주세요. 적은 내용은 그대로 남아 있습니다.','err')}
  finally{$('send').disabled=false}
});
load();
