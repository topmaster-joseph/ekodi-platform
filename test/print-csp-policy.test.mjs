import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const headers=readFileSync(new URL('../_headers',import.meta.url),'utf8');
const build=readFileSync(new URL('../scripts/build.mjs',import.meta.url),'utf8');
const html=readFileSync(new URL('../print-studio/index.html',import.meta.url),'utf8');
const head=path=>{
  const chunks=headers.split(/\n(?=\/[^\s]+\n)/);
  return chunks.find(chunk=>chunk.split('\n')[0]===path)||'';
};
const directives=block=>{
  const csp=block.match(/^\s+Content-Security-Policy: (.+)$/m)?.[1]||'';
  return new Map(csp.split(';').filter(Boolean).map(part=>{
    const [key,...values]=part.trim().split(/\s+/);
    return [key,values];
  }));
};

test('print HTML, nested product paths and assets use a scoped, first-party CSP',()=>{
  for(const path of ['/print','/print/','/print/*']){
    const block=head(path);
    assert.ok(block,path+' policy missing');
    assert.match(block,/^\s+! Content-Security-Policy$/m,path);
    assert.match(block,/^\s+Cache-Control: no-store$/m,path);
    assert.match(block,/^\s+X-Robots-Tag: noindex, nofollow, noarchive$/m,path);
    const directivesByName=directives(block);
    assert.deepEqual(directivesByName.get('default-src'),["'none'"]);
    assert.deepEqual(directivesByName.get('script-src'),["'self'"]);
    assert.deepEqual(directivesByName.get('style-src'),["'self'"]);
    assert.deepEqual(directivesByName.get('connect-src'),["'self'","https://renzehysxirjilvdxacv.supabase.co"]);
    assert.deepEqual(directivesByName.get('frame-ancestors'),["'none'"]);
    assert.deepEqual(directivesByName.get('form-action'),["'none'"]);
    assert.deepEqual(directivesByName.get('object-src'),["'none'"]);
    assert.ok(directivesByName.get('img-src').includes('data:'));
    assert.ok(directivesByName.get('img-src').includes('blob:'));
    assert.ok(!block.includes("'unsafe-inline'"),path+' forbids inline script/style');
  }
  assert.ok(build.includes("'_headers'"),'static build must copy scoped policy');
  assert.match(html,/<link rel="stylesheet" href="\/print\/studio.css">/);
  assert.match(html,/<script defer src="\/print\/studio.js"><\/script>/);
});

test('global default and unrelated customer/editor CSP are untouched',()=>{
  assert.match(headers,/^\/\*\n  X-Content-Type-Options: nosniff[\s\S]*?script-src 'none'/);
  for(const path of ['/proposal/','/proposal/*','/office/','/business-coop/*']){
    assert.ok(head(path).includes('Content-Security-Policy:'),path+' independent rule remains');
  }
});
