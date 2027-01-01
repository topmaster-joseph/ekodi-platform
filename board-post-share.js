// BOARD-POST-SHARE-001 (소유자 지시 2026-12-29: 「기도편지 같은 게시글 공유기능 추가해」).
// Mission and Church (2027-01-01) board posts need a login. A post becomes readable without one only after its author or a
// board manager shares it: that creates one unlisted link, which can be stopped again at any time.
// The shared page holds title, date, text and photos only: never comments, names or e-mail.
const READY=new WeakSet();
// Church prayer requests and member posts are never shareable: only its official categories are.
const SHARE_SITES=Object.freeze({
  ekodimission:Object.freeze({base:'https://ekodi.kr/mission/board/share/',name:'에코디선교회',home:'/mission',categories:null}),
  ekodichurch:Object.freeze({base:'https://ekodi.kr/ekodichurch/board/share/',name:'에코디교회',home:'/ekodichurch/',categories:Object.freeze(['notice','schedule','assembly'])})
});
export const SHARE_PUBLIC_BASE=SHARE_SITES.ekodimission.base;
export const CHURCH_SHARE_PUBLIC_BASE=SHARE_SITES.ekodichurch.base;
const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
export const isShareableSite=siteId=>Object.hasOwn(SHARE_SITES,String(siteId||''));
const categoryAllowed=(site,categoryId)=>!site.categories||site.categories.includes(categoryId);

export async function ensureShareSchema(DB){
  if(READY.has(DB))return;
  await DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_board_post_shares (
    board_id TEXT NOT NULL,
    post_id INTEGER NOT NULL,
    token TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active',
    created_by TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY(board_id,post_id)
  )`).run();
  READY.add(DB);
}
const newToken=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(b=>b.toString(16).padStart(2,'0')).join('');

export async function photosFor(DB,boardId,postId=0){
  const rows=await DB.prepare(`SELECT post_id,name,url FROM ekodi_board_attachments
    WHERE board_id=? AND status='active' AND mime_type LIKE 'image/%'${postId?' AND post_id=?':''} ORDER BY id LIMIT 500`)
    .bind(boardId,...(postId?[postId]:[])).all();
  const out=new Map();
  for(const row of rows.results||[]){
    if(!/^https:\/\//.test(row.url))continue;
    const id=Number(row.post_id);
    if(!out.has(id))out.set(id,[]);
    out.get(id).push({name:row.name,url:row.url});
  }
  return out;
}
// Adds photos, the active share link and whether this reader may start or stop sharing.
export async function withShareInfo(env,instance,who,items){
  if(!isShareableSite(instance.site_id)||!who.authenticated||!items.length)return items;
  await ensureShareSchema(env.DB);
  const site=SHARE_SITES[instance.site_id];
  const [photos,rows]=await Promise.all([photosFor(env.DB,instance.board_id),
    env.DB.prepare("SELECT post_id,token FROM ekodi_board_post_shares WHERE board_id=? AND status='active'").bind(instance.board_id).all()]);
  const links=new Map((rows.results||[]).map(r=>[Number(r.post_id),site.base+r.token]));
  return items.map(item=>({...item,photos:photos.get(item.id)||[],shareUrl:links.get(item.id)||'',canShare:categoryAllowed(site,item.categoryId)&&Boolean(who.manage||(item.own&&!site.categories))}));
}

export async function setPostShare(env,instance,who,postId,active,{token=''}={}){
  await ensureShareSchema(env.DB);
  const site=SHARE_SITES[instance.site_id];
  const post=await env.DB.prepare(`SELECT p.author_person_id,(SELECT pc.category_id FROM ekodi_board_post_categories pc WHERE pc.board_id=p.board_id AND pc.post_id=p.id ORDER BY pc.category_id LIMIT 1) AS category_id
    FROM ekodi_board_posts p WHERE p.board_id=? AND p.id=? AND p.status='published' LIMIT 1`).bind(instance.board_id,postId).first();
  if(!post)return {status:404,data:{error:'not_found'}};
  if(!categoryAllowed(site,post.category_id)||(!who.manage&&(site.categories||String(post.author_person_id||'')!==who.personId)))return {status:403,data:{error:'forbidden'}};
  const stamp=new Date().toISOString();
  if(!active){
    // The old link must stay dead: sharing again issues a new token.
    await env.DB.prepare("UPDATE ekodi_board_post_shares SET status='stopped',updated_at=? WHERE board_id=? AND post_id=?").bind(stamp,instance.board_id,postId).run();
    return {status:200,data:{ok:true,shareUrl:''}};
  }
  await env.DB.prepare(`INSERT INTO ekodi_board_post_shares(board_id,post_id,token,status,created_by,created_at,updated_at)
    VALUES (?,?,?,'active',?,?,?)
    ON CONFLICT(board_id,post_id) DO UPDATE SET token=excluded.token,status='active',created_by=excluded.created_by,updated_at=excluded.updated_at
    WHERE ekodi_board_post_shares.status<>'active'`)
    .bind(instance.board_id,postId,token||newToken(),who.personId,stamp,stamp).run();
  const row=await env.DB.prepare('SELECT token FROM ekodi_board_post_shares WHERE board_id=? AND post_id=?').bind(instance.board_id,postId).first();
  return {status:200,data:{ok:true,shareUrl:site.base+row.token}};
}

export async function sharedPost(env,instance,token){
  if(!/^[a-z0-9-]{8,64}$/.test(token))return null;
  await ensureShareSchema(env.DB);
  const post=await env.DB.prepare(`SELECT p.id,p.title,p.body,p.created_at,(SELECT pc.category_id FROM ekodi_board_post_categories pc WHERE pc.board_id=p.board_id AND pc.post_id=p.id ORDER BY pc.category_id LIMIT 1) AS category_id FROM ekodi_board_post_shares s
    JOIN ekodi_board_posts p ON p.board_id=s.board_id AND p.id=s.post_id AND p.status='published'
    WHERE s.board_id=? AND s.token=? AND s.status='active' LIMIT 1`).bind(instance.board_id,token).first();
  if(!post||!categoryAllowed(SHARE_SITES[instance.site_id],post.category_id))return null;
  return {title:post.title,body:post.body,createdAt:post.created_at,token,photos:(await photosFor(env.DB,instance.board_id,Number(post.id))).get(Number(post.id))||[]};
}
// Runs on escaped text only, so the matched characters can never open a tag or an attribute.
const linked=html=>html.replace(/https:\/\/[A-Za-z0-9./_~%#?=-]+[A-Za-z0-9/]/g,m=>`<a href="${m}">${m}</a>`)
  .replace(/(^|[\s(])([A-Za-z0-9._+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g,(_,lead,mail)=>`${lead}<a href="mailto:${mail}">${mail}</a>`);
// Real elements instead of pre-wrap: the shared site shell rewrites text nodes and collapses line breaks.
const paragraphs=body=>String(body??'').replace(/\r/g,'').trim().split(/\n{2,}/).map(block=>`<p>${block.split('\n').map(line=>linked(esc(line))).join('<br>')}</p>`).join('');
const HEADERS={'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow'};
export function sharedPostPage(shell,post,siteId='ekodimission'){
  const site=SHARE_SITES[siteId];
  const doc=(title,head,main)=>shell(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title>${head}</head><body>${main}</body></html>`);
  if(!post)return new Response(doc('열 수 없는 글 · '+site.name,'','<main><h1>열 수 없는 글입니다</h1><p>공유가 중지됐거나 주소가 바뀐 글입니다.</p><p><a href="'+site.home+'">'+site.name+' 홈으로</a></p></main>'),{status:404,headers:HEADERS});
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date(post.createdAt)).replaceAll('-','.');
  const summary=String(post.body).replace(/\s+/g,' ').trim().slice(0,110);
  const url=site.base+post.token,image=post.photos[0];
  const meta=[['og:type','article'],['og:site_name',site.name],['og:title',post.title],['og:description',summary],['og:url',url],...(image?[['og:image',image.url],['og:image:alt',image.name]]:[])]
    .map(([k,v])=>`<meta property="${k}" content="${esc(v)}">`).join('')+`<meta name="description" content="${esc(summary)}"><link rel="canonical" href="${esc(url)}">`;
  const style='<style>main.ekodi-board-content{box-sizing:border-box;width:min(760px,calc(100% - 32px))!important;max-width:none;margin:0 auto!important;padding-left:0!important;padding-right:0!important}main.ekodi-board-content .shared-body{margin:18px 0 24px}main.ekodi-board-content .shared-body p{margin:0 0 1.1em;word-break:keep-all;overflow-wrap:anywhere;line-height:1.75}.shared-photos{display:grid;gap:14px;margin:0 0 22px}.shared-photos figure{margin:0}.shared-photos img{display:block;width:100%;height:auto;border-radius:14px}.shared-photos figcaption{margin-top:6px;color:#64776c;font-size:13px}.shared-share{min-height:44px;padding:0 20px;border:0;border-radius:999px;background:#1e5840;color:#fff;font:inherit;font-weight:700;cursor:pointer}.shared-status{min-height:1.4em;font-size:13px;color:#64776c}</style>';
  const photos=post.photos.length?`<section class="shared-photos" aria-label="사진">${post.photos.map(p=>`<figure><img src="${esc(p.url)}" alt="${esc(p.name)}" loading="lazy"><figcaption>${esc(p.name)}</figcaption></figure>`).join('')}</section>`:'';
  const main=`<main><div data-shared-post><h1>${esc(post.title)}</h1><time>${esc(day)}</time><div class="shared-body">${paragraphs(post.body)}</div>${photos}<button type="button" class="shared-share" data-shared-share>공유하기</button><p class="shared-status" role="status" data-shared-status></p></div></main>`;
  const script=`<script src="/mission/assets/post-share.js?v=20270101b" defer></script>`;
  return new Response(doc(post.title+' · '+site.name,meta+style,main+script),{headers:HEADERS});
}
