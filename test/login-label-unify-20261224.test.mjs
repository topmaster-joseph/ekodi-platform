// LOGIN-LABEL-20261224 (owner request): every site says plain 「로그인」. The login screen itself
// names the site, so buttons and notices never mention unified login/authentication or an EKODI login.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
// Not login copy: platform-operator consoles, account merge/detach terms, third-party consent,
// the data-use notice in My profile, and the preserved Church source snapshot.
const EXEMPT = /^(test|scripts|tools|docs|governance|config|deploy|artifacts|supabase|monitoring|sites\/ekodi-church|my\/profile)\/|^auth-site\/(auth|federated-login|oauth-consent)\.js$|^auth-site\/index\.html$|^(admin-(central-handoff|governance-policy|lazy-features|shell)|ai-ops-admin|campus-actions|common-services-admin|system-map-admin|social-account-admin|hub)\.(js|html)$/;
const WORDING = /(?<!KG이니시스 )통합 ?(?:로그인|인증)|(?:에코디|EKODI) 로그인|(?:에코디|EKODI) 계정으로 로그인|>(?:Google|구글)(?:로 시작(?:하기)?|로 로그인| 로그인| 계정으로 (?:계속|로그인))</;

test('no user-facing screen labels login as unified or EKODI login', () => {
  const files = execFileSync('git', ['ls-files', '*.js', '*.html'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter(f => f && !EXEMPT.test(f));
  const found = [];
  for (const file of files) {
    let text; try { text = readFileSync(new URL(file, root), 'utf8'); } catch { continue; }
    text.split('\n').forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*|<!--)/.test(line)) return;
      if (WORDING.test(line.replace(/(^|[;{}\s])\/\/ .*$/, '$1').replace(/\/\*.*?\*\//g, ''))) found.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(found, [], `use plain 「로그인」: ${found.join(', ')}`);
});
