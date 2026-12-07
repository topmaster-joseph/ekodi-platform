// SOCIAL-CANONICAL-001 (2026-12-07): the legacy social subdomain has no DNS record (NXDOMAIN, seen in the EKODI
// browser on /cgma pages). Every runtime caller uses the canonical ekodi.kr/social path instead.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Built at runtime so this guard test does not itself add a subdomain reference.
const LEGACY_HOST=['social','ekodi','kr'].join('.');
const LEGACY_RE=new RegExp('https://'+LEGACY_HOST.replaceAll('.','\\.'));
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('runtime callers no longer reach the dead legacy social host',()=>{
  for(const p of ['shell/media-meeting-adapter.js','config/user-ui-shell.json','community/social-links.js','books/social-links.js','social-admin.js','social/index.html'])
    assert.doesNotMatch(read(p),LEGACY_RE,p);
  assert.match(read('shell/media-meeting-adapter.js'),/const RESOLVER_DEFAULT='https:\/\/ekodi\.kr\/social\/api\/media\/youtube\/status'/);
  assert.match(read('config/user-ui-shell.json'),/"endpoint": "https:\/\/ekodi\.kr\/social\/api\/media\/youtube\/status"/);
});

test('shell deploy gate now requires the canonical resolver and refuses the dead host',()=>{
  const wf=read('.github/workflows/deploy-ekodi-shell.yml');
  assert.match(wf,/grep -Fq "const RESOLVER_DEFAULT='https:\/\/ekodi\.kr\/social\/api\/media\/youtube\/status'" shell\/media-meeting-adapter\.js/);
  assert.ok(wf.includes("! grep -Fq '"+LEGACY_HOST+"' shell/media-meeting-adapter.js"));
});

test('the legacy host stays mapped to ekodi.kr/social in the constitution',()=>{
  assert.ok(read('governance/constitution/constitution.json').includes('"'+LEGACY_HOST+'": "https://ekodi.kr/social"'));
});
