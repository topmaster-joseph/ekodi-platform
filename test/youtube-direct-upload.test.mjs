import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const worker = readFileSync(new URL('../marketing-publishing-worker.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../my/youtube-upload/index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../my/youtube-upload/app.js', import.meta.url), 'utf8');

test('direct upload route is authenticated, owner-scoped and never stores the video', () => {
  assert.match(worker, /\/v1\\\/channels\\\/\(\\d\+\)\\\/videos\$/);
  const fn = worker.slice(worker.indexOf('async function uploadChannelVideo'), worker.indexOf('async function listChannels'));
  assert.match(fn, /subject\.writable/);
  assert.match(fn, /WHERE id=\? AND subject_type=\? AND subject_key=\?/);
  assert.match(fn, /startsWith\('oauth:'\)/);
  assert.match(fn, /YOUTUBE_CHANNEL_BINDING_MISMATCH/);
  assert.match(fn, /DIRECT_VIDEO_MAX_BYTES/);
  assert.match(fn, /uploadYoutubeVideoBytes/);
  assert.doesNotMatch(fn, /\.put\(|R2|STORAGE|asset_url/);
  assert.doesNotMatch(fn, /refreshToken[^,]*\}\)\s*\);?\s*$/m);
  assert.match(worker, /DIRECT_VIDEO_PRIVACY = Object\.freeze\(\['public','unlisted','private'\]\)/);
});

test('upload page uses login session, site subject and progress upload', async () => {
  assert.match(html, /noindex/);
  assert.match(html, /\/my\/youtube-upload\/app\.js/);
  assert.match(js, /authorization',`Bearer \$\{accessToken\}`/);
  assert.match(js, /xhr\.upload\.onprogress/);
  globalThis.window = { EKODI_MY_CONFIG: {} };
  const mod = await import('../my/youtube-upload/app.js').catch(() => null);
  if (!mod) return; // remote supabase import unavailable offline; source assertions above still apply
  assert.deepEqual(mod.subjectFromLocation('https://ekodi.kr/my/youtube-upload/?site=ekodichurch'), { type:'workspace', key:'ekodichurch', label:'에코디교회' });
  assert.equal(mod.subjectFromLocation('https://ekodi.kr/my/youtube-upload/').type, 'person');
  assert.equal(mod.subjectQuery({ type:'workspace', key:'ekodichurch' }), 'subject_type=workspace&subject_key=ekodichurch');
  assert.equal(mod.numberedTitle('성탄찬양', 1, 2), '성탄찬양 (2/2)');
  assert.equal(mod.numberedTitle('성탄찬양', 0, 1), '성탄찬양');
});
