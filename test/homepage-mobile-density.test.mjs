import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const [html,css,shared]=await Promise.all([read('index.html'),read('homepage-ambient.css'),read('shell/user-ui-shell.css')]);
const compact=css.slice(css.indexOf('/* EKODI-HOME-MOBILE-DENSITY-001'));

test('home uses the shared measured header offset exactly once',()=>{
  assert.match(compact,/\[data-ekodi-user-header-spacer\],>\[data-ekodi-mobile-header-spacer\]\)\{padding-top:0!important\}/);
  assert.match(compact,/height:auto!important;min-height:calc\(64px/);
  assert.match(compact,/\.brand strong\{[^}]*white-space:nowrap!important/);
  assert.match(compact,/\.nav:has\(\[data-ekodi-home-login="signed-in"\],\[data-ekodi-personal-ai-chip\]\)/);
  assert.match(compact,/\[data-ekodi-unified-auth\]:not\(\[hidden\]\)\{[\s\S]*?flex-wrap:wrap!important/);
  assert.match(compact,/\.hero h1\{[^}]*font-size:clamp\(42px,12.5vw,56px\)!important/);
  assert.match(compact,/\.dynamic-start-help\{[^}]*font-size:15px!important/);
  assert.match(html,/data-ekodi-service-footer="true"/);
  assert.match(html,/사업자등록번호/);
  for(const text of ['이용약관','개인정보처리방침','환불정책'])assert.ok(html.includes(text));
});

test('isolated Chromium: guest, member, super-admin homepage density, no credentials or network',async t=>{
  let chromium;
  try{({chromium}=await import('playwright'));}catch(e){if(e.code==='ERR_MODULE_NOT_FOUND')return t.skip('Optional Playwright not installed; run native browser acceptance in EKODI browser lane');throw e;}
  const browser=await chromium.launch({headless:true});
  try{
    const page=await browser.newPage();
    await page.route('**/*',route=>route.abort());
    for(const width of [320,360,390,412,480,640,760]){
      await page.setViewportSize({width,height:844});
      for(const role of ['guest','member','super-admin']){
        for(const lang of ['ko','en']){
          await page.setContent(html);
          await page.addStyleTag({content:css});
          // Match shared-shell cascade, with an inert equivalent measured spacer.
          await page.addStyleTag({content:shared});
          await page.evaluate(({role,lang})=>{
            const d=document;d.documentElement.lang=lang;
            d.documentElement.dataset.ekodiUserUi='v1';d.documentElement.dataset.ekodiUserLayout='centered-v1';
            d.body.dataset.livingGateway='v7-calm-personal';
            const h=d.querySelector('.site-header'),nav=h.querySelector('.nav'),login=nav.querySelector('.login');
            h.classList.add('ekodi-user-ui-header');
            if(role!=='guest'){
              login.dataset.ekodiHomeLogin='signed-in';login.textContent='My EKODI';
              const auth=d.createElement('span');auth.dataset.ekodiUnifiedAuth='v1';auth.className='ekodi-unified-auth';
              const labels=role==='super-admin'?(lang==='en'?['Site admin','Platform admin','Log out']:['사이트관리','전체관리','로그아웃']):(lang==='en'?['Log out']:['로그아웃']);
              for(const label of labels){const a=d.createElement('a');a.className='ekodi-unified-auth__link';a.dataset.ekodiAuthAction='fixture';a.href='#';a.textContent=label;auth.append(a);}
              const chip=d.createElement('button');chip.dataset.ekodiPersonalAiChip='v1';chip.className='ekodi-pai-chip';chip.textContent=lang==='en'?'AI · Long provider label':'AI 자동';nav.append(auth,chip);
            }
            const spacer=d.createElement('div');spacer.dataset.ekodiUserHeaderSpacer='v1';h.after(spacer);
            const resize=()=>{const height=Math.ceil(h.getBoundingClientRect().height);spacer.style.height=height+'px';d.documentElement.style.setProperty('--ekodi-user-header-height',height+'px');};
            resize();new ResizeObserver(resize).observe(h);
          },{role,lang});
          await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
          const m=await page.evaluate(()=>{
            const rect=s=>document.querySelector(s).getBoundingClientRect();
            const header=rect('.site-header'),main=rect('#platform'),brand=rect('.brand strong');
            return {overflow:document.documentElement.scrollWidth>innerWidth,offset:main.top-header.bottom,brandHeight:brand.height,brandWidth:brand.width,footer:rect('footer').height,links:[...document.querySelectorAll('[data-ekodi-auth-action],[data-ekodi-personal-ai-chip]')].map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,height:r.height};})};
          });
          const label=width+'/'+role+'/'+lang;
          assert.equal(m.overflow,false,label+' page overflow');
          assert.ok(m.offset>=-1&&m.offset<=12,label+' single header offset: '+m.offset);
          assert.ok(m.brandHeight<35&&m.brandWidth>45,label+' unbroken brand');
          assert.ok(m.footer>0,label+' static disclosure visible');
          for(const r of m.links)assert.ok(r.left>=-1&&r.right<=width+1&&r.height>=43,label+' auth control fit');
        }
      }
    }
  }finally{await browser.close();}
});
