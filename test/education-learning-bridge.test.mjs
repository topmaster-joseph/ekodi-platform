import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {learningPage,learningScript} from '../learning-page.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('education and learning stay independent and link to existing services',async()=>{
 const learn=await learningPage().text(),edu=read('education/index.html'),pro=read('education/pro/index.html');
 assert.match(edu,/전문교육 · 교육자 지원/);
 assert.match(edu,/id="education-learning-bridge"/);
 for(const html of [edu,pro])assert.match(html,/https:\/\/ekodi\.kr\/learn\//);
 assert.match(learn,/https:\/\/ekodi\.kr\/edu\/pro\/programs\//);
 assert.match(learn,/학습 완료는 자기기록이며 강사 인증이 아닙니다/);
 assert.match(pro,/강사 자격이나 재배포 권리가 부여되지 않습니다/);
 assert.match(learn,/구독권 및 가격이 확정되거나 자동 부여된 것은 아닙니다/);
 const app=await learningScript().text();
 assert.doesNotThrow(()=>new vm.Script(app));
 assert.match(app,/\/api\/learning\/progress/);
});
test('public course bridge uses public metadata without credentials, filters unsafe ids, and uses text nodes',async()=>{
 const app=await learningScript().text();
 const fn=app.slice(app.indexOf('async function loadEducationCourses()'),app.indexOf('async function boot()'));
 function node(){return {children:[],textContent:'',append(...x){this.children.push(...x)},replaceChildren(){this.children=[]}}}
 const status=node(),list=node();let calls=[];
 const context=vm.createContext({$:id=>id==='educationCourseStatus'?status:list,document:{createElement:node},fetch:async(url,opts)=>{calls.push({url,opts});return {ok:true,json:async()=>({courses:[{id:'safe-course',title:'<img onerror=x>',summary:'<script>x</script>',teacherTool:'private'},{id:'../private',title:'bad'}]})}}});
 await vm.runInContext(fn+'\nloadEducationCourses()',context);
 assert.equal(calls[0].url,'/edu/courses/catalog.json');
 assert.equal(calls[0].opts.credentials,'omit');
 assert.equal(list.children.length,1);
 assert.equal(list.children[0].children[0].textContent,'<img onerror=x>');
 assert.equal(list.children[0].children[2].href,'/edu/learn/safe-course/');
 assert.match(status.textContent,/1개/);
 context.fetch=async()=>({ok:false});
 await vm.runInContext('loadEducationCourses()',context);
 assert.match(status.textContent,/불러오지 못했습니다/);
});
