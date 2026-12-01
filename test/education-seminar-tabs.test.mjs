import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const base='education/study/mutual-growth-2026/';
const ids=['overview','program','materials','registration','results'];
function fakePage(initial){
 const elements=new Map(),get=id=>{if(!elements.has(id))elements.set(id,{id,hidden:false,disabled:false,value:'',attrs:{},listeners:{},focus(){this.focused=true},setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]},addEventListener(k,v){this.listeners[k]=v}});return elements.get(id)};
 const tabs=ids.map(id=>{const t=get('tab-'+id);t.attrs['aria-controls']='panel-'+id;return t});
 const location={href:'https://ekodi.kr/edu/study/mutual-growth-2026/'+initial};
 return {elements,get,tabs,location,context:{document:{getElementById:get,querySelectorAll:()=>tabs},location,history:{replaceState(_s,_t,u){location.href=u.href}},URL,window:{print(){}},navigator:{}}};
}
test('single original seminar ID, direct menu, faithful title, draft registration closed',async()=>{
 const [home,list,html,raw,css]=await Promise.all([read('education/index.html'),read('education/seminars/index.html'),read(base+'index.html'),read('education/courses/catalog.json'),read(base+'style.css')]);
 assert.ok(home.includes('/edu/seminars/'));assert.ok(list.includes('/edu/study/mutual-growth-2026/'));
 const courses=JSON.parse(raw).courses.filter(c=>c.id==='mutual-growth-seminar-2026');assert.equal(courses.length,1);
 assert.match(courses[0].title,/라온시우터 상생 세미나/);assert.match(html,/에코디\(Eco-De\)와 희년의 삶/);
 assert.match(html,/개최일 미확정/);assert.match(html,/예약 미확인/);assert.match(html,/접수 준비 중/);
 for(const id of ids){assert.ok(html.includes('id="tab-'+id+'"'));assert.ok(html.includes('id="panel-'+id+'"'));}
 assert.doesNotMatch(html,/\sstyle=|<form/);assert.match(css,/\[role="tabpanel"\]\[hidden\]/);
});
test('tab selection, URL restoration, invalid tab fallback, keyboard navigation',async()=>{
 const js=await read(base+'app.js');const page=fakePage('?tab=program');vm.runInNewContext(js,page.context);
 const expect=id=>{for(const key of ids){assert.equal(page.get('panel-'+key).hidden,key!==id);assert.equal(page.get('tab-'+key).attrs['aria-selected'],String(key===id))}};
 expect('program');page.get('tab-materials').listeners.click();expect('materials');assert.match(page.location.href,/tab=materials/);
 page.get('tab-materials').listeners.keydown({key:'ArrowRight',preventDefault(){}});expect('registration');assert.equal(page.get('tab-registration').focused,true);
 const invalid=fakePage('?tab=private');vm.runInNewContext(js,invalid.context);assert.equal(invalid.get('panel-overview').hidden,false);
});
