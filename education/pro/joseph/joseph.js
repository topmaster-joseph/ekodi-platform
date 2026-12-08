import {INSTRUCTOR,PROFILE,VERIFY_LABEL} from './profile-data.js';
import {programs} from '../catalog-data.js';
const FEATURED=['genai-intro','admin-innovation','agentic-automation','smb-innovation','instructor-training','ethics-security'];
function item({text,verify,note,date,url}){
  const li=document.createElement('li');
  if(url){const a=document.createElement('a');a.href=url;a.textContent=text;a.rel='noopener';li.append(a);}else li.append(text);
  if(date)li.append(' · '+date);
  if(verify){const s=document.createElement('span');s.className='pill verify'+(verify==='pending'?' warn':'');s.textContent=VERIFY_LABEL[verify];li.append(' ',s);}
  if(note){const n=document.createElement('div');n.className='note';n.textContent=note;li.append(n);}
  return li;
}
function init(){
  const $=id=>document.getElementById(id),fill=(id,list)=>$(id).replaceChildren(...list.map(x=>item(typeof x==='string'?{text:x}:x)));
  $('headline').textContent=INSTRUCTOR.headline;$('promise').textContent=INSTRUCTOR.promise;$('hook').textContent='“'+INSTRUCTOR.hook+'”';
  fill('edu-list',PROFILE.education);fill('career-list',PROFILE.career);fill('spec-list',PROFILE.specialties);fill('cred-list',PROFILE.credentials);
  fill('research-list',[...PROFILE.research,...PROFILE.books]);fill('lecture-list',PROFILE.lectures);fill('project-list',PROFILE.projects);
  $('program-cards').replaceChildren(...FEATURED.map(id=>programs.find(p=>p.id===id)).map(p=>{const a=document.createElement('article');a.className='card';
    a.innerHTML='<span class="pill"></span><h3></h3><p></p><a></a>';a.querySelector('.pill').textContent=p.category;a.querySelector('h3').textContent=p.title;a.querySelector('p').textContent=p.summary;
    const l=a.querySelector('a');l.href='../programs/?program='+p.id+'#designer';l.textContent='맞춤 설계';return a;}));
  $('gallery').replaceChildren(...INSTRUCTOR.gallery.map(g=>{const f=document.createElement('figure');f.className='card';const a=document.createElement('a');a.href=g.href;a.rel='noopener';
    const img=document.createElement('img');img.src=g.src;img.alt=g.alt;img.loading='lazy';img.width=480;img.height=360;a.append(img);const c=document.createElement('figcaption');c.className='note';c.textContent=g.caption+' (공식 영상 썸네일)';f.append(a,c);return f;}));
  $('growth-body').replaceChildren(...PROFILE.growth.map(g=>{const tr=document.createElement('tr');for(const [v,l] of [[g.term,'기간'],[g.goal,'목표'],[g.measure,'측정 지표']]){const td=document.createElement('td');td.textContent=v;td.dataset.label=l;tr.append(td);}return tr;}));
}
if(typeof document!=='undefined')document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
