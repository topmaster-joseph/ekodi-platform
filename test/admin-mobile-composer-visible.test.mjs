import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// ADMIN-MOBILE-COMPOSER-001 (owner report 2026-12-09): the open conversation on a phone
// had no input because the bootstrap bar hides itself while active and a global rule hides
// the panel composer. The mobile block must re-show the panel composer for every admin screen.
const css = readFileSync(new URL('../admin-conversation-workbench.css', import.meta.url), 'utf8');

test('mobile admin keeps the conversation composer visible while a conversation is open', () => {
  const mobileStart = css.lastIndexOf('@media(max-width:760px){', css.indexOf('ADMIN-MOBILE-COMPOSER-001'));
  assert.ok(mobileStart >= 0, 'fix must live inside the mobile media block');
  const block = css.slice(mobileStart, css.indexOf('@media(min-width:761px){', mobileStart));
  assert.match(block, /\.admin-command-active \.ekodi-assist-composer-wrap:not\(\[hidden\]\)\{\s*display:block!important;\s*visibility:visible!important;/);
  assert.doesNotMatch(block.split('ADMIN-MOBILE-COMPOSER-001')[1], /admin-command-home\.admin-command-active \.ekodi-assist-composer-wrap:not/);
  assert.match(block, /\.admin-command-active \.ekodi-assist-chat-scroll\{\s*flex:1 1 auto!important;\s*min-height:0!important;/);
  assert.match(block, /\.admin-command-active \.ekodi-assist-bootstrap\{display:none!important\}/);
});
