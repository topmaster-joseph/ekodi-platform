import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const js=read('print-studio/design-library.js'),html=read('print-studio/index.html');
const sql=read('supabase/migrations/20261207011000_print_design_library.sql');
test('pre-order catalog requires platform identity, owner-only metadata and private immutable artwork',()=>{
  new vm.Script(js);
  assert.match(html,/id="printDesignLibrary" hidden/);
  for(const id of new Set([...js.matchAll(/\$\('([^']+)'\)/g)].map(m=>m[1])))assert.ok(html.includes('id="'+id+'"'),id);
  assert.match(js,/rpc\/is_platform_admin/);
  assert.match(js,/row.owner_id!==a.id/);
  assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
  assert.match(sql,/REVOKE ALL ON public.print_design_library FROM PUBLIC,anon,authenticated/);
  assert.match(sql,/GRANT SELECT,INSERT ON public.print_design_library TO authenticated/);
  assert.match(sql,/owner_id=\(select auth.uid\(\)\) AND \(select public.is_platform_admin\(\)\)/);
  assert.match(sql,/'ekodi-print-designs','ekodi-print-designs',false,20971520/);
  assert.doesNotMatch(sql,/GRANT (?:ALL|UPDATE|DELETE) ON public.print_design_library TO authenticated/);
  assert.match(sql,/UNIQUE\(owner_id,product_key,title,format_label,sha256\)/);
});
test('original bytes are checked, repeat upload is not overwrite, registration does not submit order',()=>{
  assert.match(js,/crypto.subtle.digest\('SHA-256'/);
  assert.match(js,/b.size!==row.byte_size\|\|await sha\(b\)!==row.sha256/);
  assert.match(js,/'x-upsert':'false'/);
  assert.match(js,/res.status===409/);
  assert.match(js,/await download\(row,a\)/);
  assert.doesNotMatch(js,/\/rest\/v1\/print_requests|\/rest\/v1\/print_quotes|\/payments\/charge/);
  assert.match(js,/EKODIPrintOrders.open/);
  assert.match(js,/new DataTransfer/);
  assert.match(js,/Math.ceil\(n\/4\)/);
  assert.match(js,/window.addEventListener\('storage'/);
  assert.match(js,/generation===g/);
});
test('design schema release preserves receipt, blob and development-first verification',()=>{
  const workflow=read('.github/workflows/deploy-print-intake-schema.yml');
  assert.match(workflow,/PINNED_DESIGN_BLOB: 395db035697590fa20d2c120464585414e0d41b1/);
  assert.match(workflow,/api\/orchestrator\/release-receipt/);
  assert.match(workflow,/for project in "\$DEV_PROJECT" "\$PROD_PROJECT"/);
  assert.match(workflow,/DESIGN_POSTFLIGHT/);
  assert.match(read('scripts/converge-orchestrated-pr-merge.mjs'),/20261207011000_print_design_library\.sql/);
});


test('Christmas artwork presets match the verified source fingerprints; orders remain explicit',()=>{
  assert.match(html,/id="printDesignPreset"/);
  assert.match(js,/e0028026d01337df93b1ee0fa46bc443dc8e6276497a899e654d686bd3eed195/);
  assert.match(js,/e9f38e46a4419b193d5b3e903d6d621a3e4adb1bd3f89f392395f62b67aed96a/);
  assert.match(js,/quantity:1,name:'ekodi_christmas_banner_qr_verified.png'/);
  assert.match(js,/quantity:500,name:'ekodi_christmas_2026_500_verses_A4.pdf'/);
  assert.match(js,/file.size!==preset.bytes\|\|hash!==preset.hash/);
  assert.match(js,/quantity%500!==0/);
  assert.match(js,/원본 저장·다운로드·SHA-256 일치 확인 완료/);
  assert.doesNotMatch(js,/\/rest\/v1\/print_requests|\/payments\/charge/);
});

test('BBQ·PizzaMaru joint flyer preset is the pinned approved original, quantity left to the super admin',async()=>{
  const {createHash}=await import('node:crypto');
  const png=readFileSync(new URL('../print-studio/originals/bbq-pizzamaru-a4-4up-flyer.png',import.meta.url));
  assert.equal(png.length,1986826);
  assert.equal(createHash('sha256').update(png).digest('hex'),'4250b447abcc085a05ed9a8cb56e7fbd19209227c46802cee8c0ce44b097e840');
  assert.equal(png.readUInt32BE(16),2481);assert.equal(png.readUInt32BE(20),3508);
  assert.match(html,/<option value="cmpmyi-joint-flyer">/);
  assert.match(js,/'cmpmyi-joint-flyer':\{kind:'flyers'[^}]*quantity:null[^}]*bytes:1986826,hash:'4250b447abcc085a05ed9a8cb56e7fbd19209227c46802cee8c0ce44b097e840'/);
  assert.match(js,/source:'\/print\/originals\/bbq-pizzamaru-a4-4up-flyer\.png'/);
  assert.match(js,/b.size!==p.bytes\|\|await sha\(b\)!==p.hash/);
  assert.match(js,/credentials:'omit'/);
  assert.match(js,/if\(p\.quantity\)\{/);
  assert.match(js,/if\(registeredPreset\.quantity\)\{/);
});

test('prepared originals (assembly banner, Christmas banner, joint flyer PDF) are pinned and batch-registered only through the private path',async()=>{
  const {createHash}=await import('node:crypto');
  const pinned={'cgma-assembly-2026-banner.png':[1774273,'b9b4121487468856b2a0e0072bb1158590a40e340631c83b7519352af274fbd9'],
    'ekodi-christmas-2026-banner.png':[1906665,'e0028026d01337df93b1ee0fa46bc443dc8e6276497a899e654d686bd3eed195'],
    'bbq-pizzamaru-a4-4up-flyer.pdf':[2829041,'cc53e6f5e2d6336729e514540355d59e32a8d9aa25e84b3bf4579c02d62e9ec6']};
  for(const [name,[bytes,hash]] of Object.entries(pinned)){
    const b=readFileSync(new URL('../print-studio/originals/'+name,import.meta.url));
    assert.equal(b.length,bytes,name);assert.equal(createHash('sha256').update(b).digest('hex'),hash,name);
    assert.match(js,new RegExp("bytes:"+bytes+",hash:'"+hash+"'[^}]*source:'/print/originals/"+name.replace(/\./g,'\\.')+"'"));
  }
  assert.match(html,/id="printDesignBatch"/);
  assert.match(js,/async function storeOriginal\(a,g,\{file,kind,title,format,preset\}\)/);
  assert.match(js,/if\(!adminView\)throw Error\('forbidden'\)/);
  assert.match(js,/rows\.some\(r=>presetFor\(r\)===p\)/);
  assert.doesNotMatch(js,/\/rest\/v1\/print_requests|\/payments\/charge/);
});
