// 청계패스: 매장 부담 할인 전용. 은행 거래, 예치금, 지급 지시 없음.
export const passRoot = '/cgma/pass';
// The independent CGMA gateway delegates /cgma/my/* to the shared worker.
function canonicalPath(path) {
  return path.replace(/^\/cgma\/my\/(?=pass(?:\/|$)|travel\/?$|join\/?$)/, '/cgma/');
}
export function isPass(path) {
  path=canonicalPath(path);
  return /^\/cgma\/(?:pass(?:\/(?:my|help|api|app\.js)?)?|travel\/?|join\/?|my\/sales\/?)$/.test(path);
}
const tables = [
  "CREATE TABLE IF NOT EXISTS cp_stores(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending', reviewer TEXT, changed INTEGER, UNIQUE(owner,name))",
  'CREATE TABLE IF NOT EXISTS cp_offers(id TEXT PRIMARY KEY, store TEXT NOT NULL, title TEXT NOT NULL, minimum INTEGER NOT NULL, discount INTEGER NOT NULL, stock INTEGER NOT NULL, expires INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1)',
  'CREATE TABLE IF NOT EXISTS cp_orders(id TEXT PRIMARY KEY, buyer TEXT NOT NULL, offer TEXT NOT NULL, gross INTEGER NOT NULL, method TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, actor TEXT NOT NULL)',
  "CREATE UNIQUE INDEX IF NOT EXISTS cp_once ON cp_orders(buyer,offer) WHERE state!='cancelled'",
  'CREATE INDEX IF NOT EXISTS cp_stock ON cp_orders(offer,state)',
  'CREATE INDEX IF NOT EXISTS cp_sales ON cp_orders(buyer,updated)',
  'CREATE TABLE IF NOT EXISTS cp_log(id TEXT, state TEXT, actor TEXT, at INTEGER)',
  'CREATE TRIGGER IF NOT EXISTS cp_history AFTER UPDATE OF state ON cp_orders BEGIN INSERT INTO cp_log VALUES(NEW.id,NEW.state,NEW.actor,NEW.updated); END',
];
const initialized = new WeakSet();
export async function setup(db) {
  if (initialized.has(db)) return;
  await db.batch(tables.map((q) => db.prepare(q)));
  initialized.add(db);
}
function check(ok, message = '요청 내용을 확인해 주세요.', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { passStatus: status });
}
function word(v, n = 35) {
  check(typeof v === 'string' && v.trim() && v.length <= n && !/[<>\x00-\x1f]/.test(v));
  return v.trim();
}
const num = (v, max = 10000000) => {
  check(Number.isSafeInteger(v) && v > 0 && v <= max);
  return v;
};
export async function transact(db, user, b, now = Date.now()) {
  const { uid, member, manager } = user;
  const sql = (q, ...a) => db.prepare(q).bind(...a);
  const all = async (q, ...a) => (await sql(q, ...a).all()).results;
  const one = async (q, ...a) => {
    const r = await sql(q, ...a).run();
    check(
      r.meta.changes === 1,
      '이미 처리됐거나 권한·기간·수량을 확인해야 합니다. 새로고침하세요.',
      409,
    );
  };
  const id = crypto.randomUUID();
  const action = b.action;
  const list =
    'SELECT r.id,r.gross,r.method,r.state,r.created,r.updated,o.discount,o.title,s.name,s.id store FROM cp_orders r JOIN cp_offers o ON r.offer=o.id JOIN cp_stores s ON s.id=o.store ';
  if (action === 'read') {
    const offers = await all(
      `SELECT o.*,s.name,
      (SELECT count(*) FROM cp_orders WHERE offer=o.id AND state!='cancelled') taken,
      EXISTS(SELECT 1 FROM cp_orders WHERE offer=o.id AND buyer=? AND state!='cancelled') used
      FROM cp_offers o JOIN cp_stores s ON o.store=s.id
      WHERE s.state='active' AND o.active=1 AND expires>? ORDER BY expires LIMIT 500`,
      uid,
      now,
    );
    return {
      member,
      manager,
      offers,
      shops: await all("SELECT id,name FROM cp_stores WHERE state='active' ORDER BY name"),
      stores: member ? await all('SELECT id,name,state FROM cp_stores WHERE owner=?', uid) : [],
      review: manager
        ? await all('SELECT id,name,state,owner FROM cp_stores ORDER BY changed DESC')
        : [],
      purchases: await all(
        list +
          "WHERE buyer=? ORDER BY (r.state IN ('held','reported','problem')) DESC,updated DESC LIMIT 100",
        uid,
      ),
      sales: member
        ? await all(
            list +
              "WHERE s.owner=? AND s.state='active' ORDER BY (r.state IN ('reported','problem')) DESC,updated DESC LIMIT 200",
            uid,
          )
        : [],
    };
  }
  if (action === 'apply') {
    check(member, '상인회 회원 권한이 필요합니다.', 403);
    await one(
      'INSERT OR IGNORE INTO cp_stores(id,owner,name,changed) VALUES(?,?,?,?)',
      id,
      uid,
      word(b.name),
      now,
    );
  } else if (action === 'approve' || action === 'suspend') {
    check(manager && b.verified === true, '담당자 확인이 필요합니다.', 403);
    await one(
      'UPDATE cp_stores SET state=?,reviewer=?,changed=? WHERE id=? AND owner!=? AND state=?',
      action === 'approve' ? 'active' : 'paused',
      uid,
      now,
      word(b.store, 64),
      uid,
      action === 'approve' ? 'pending' : 'active',
    );
  } else if (action === 'publish') {
    check(member, '회원 전용입니다.', 403);
    check(num(b.discount) < num(b.minimum), '할인액은 최소 주문액보다 작아야 합니다.');
    await one(
      `INSERT INTO cp_offers(id,store,title,minimum,discount,stock,expires)
      SELECT ?,id,?,?,?,?,? FROM cp_stores WHERE id=? AND owner=? AND state='active'`,
      id,
      word(b.title),
      b.minimum,
      b.discount,
      num(b.stock, 10000),
      now + num(b.days, 365) * 86400000,
      word(b.store, 64),
      uid,
    );
  } else if (action === 'stop') {
    check(member, '회원 전용입니다.', 403);
    await one(
      'UPDATE cp_offers SET active=0 WHERE id=? AND active=1 AND store IN (SELECT id FROM cp_stores WHERE owner=?)',
      word(b.offer, 64),
      uid,
    );
  } else if (action === 'reserve') {
    check(['이체', '카드', '현금', '지역상품권'].includes(b.method));
    await one(
      `INSERT OR IGNORE INTO cp_orders
      SELECT ?,?,o.id,?,?,'held',?,?,? FROM cp_offers o JOIN cp_stores s ON s.id=o.store
      WHERE o.id=? AND s.state='active' AND s.owner!=? AND o.active=1 AND o.expires>? AND o.minimum<=?
      AND o.stock>(SELECT count(*) FROM cp_orders WHERE offer=o.id AND state!='cancelled')
      AND NOT EXISTS(SELECT 1 FROM cp_orders WHERE buyer=? AND state='held')`,
      id,
      uid,
      num(b.gross),
      b.method,
      now,
      now,
      uid,
      word(b.offer, 64),
      uid,
      now,
      b.gross,
      uid,
    );
  } else if (action === 'report' || action === 'release') {
    await one(
      `UPDATE cp_orders SET state=?,updated=?,actor=? WHERE id=? AND buyer=? AND state='held'`,
      action === 'report' ? 'reported' : 'cancelled',
      now,
      uid,
      word(b.id, 64),
      uid,
    );
  } else {
    const target = { complete: 'done', problem: 'problem', cancel: 'cancelled', refund: 'cancelled' }[
      action
    ];
    check(member && typeof target === 'string' && b.confirm === true, '실제 거래를 확인하세요.', 403);
    const allowed = {
      complete: ['reported', 'problem'],
      problem: ['reported', 'reported'],
      cancel: ['reported', 'problem'],
      refund: ['done', 'done'],
    }[action];
    await one(
      `UPDATE cp_orders SET state=?,updated=?,actor=? WHERE id=? AND state IN (?,?)
      AND gross-(SELECT discount FROM cp_offers WHERE id=offer)=?
      AND offer IN (SELECT o.id FROM cp_offers o JOIN cp_stores s ON s.id=o.store WHERE s.owner=? AND s.state='active')`,
      target,
      now,
      uid,
      word(b.id, 64),
      ...allowed,
      num(b.net),
      uid,
    );
  }
  return { ok: true, id };
}
async function identity(req, env) {
  const token = req.headers.get('authorization') || '';
  check(/^Bearer [\w.-]+$/.test(token), '통합 로그인이 필요합니다.', 401);
  const headers = {
    authorization: token,
    apikey: env.SUPABASE_PUBLISHABLE_KEY,
    'content-type': 'application/json',
  };
  const r = await fetch(env.SUPABASE_URL + '/auth/v1/user', { headers });
  check(r.ok, '다시 로그인해 주세요.', 401);
  const u = await r.json();
  check(u.id && !u.is_anonymous, '인증된 계정이 필요합니다.', 401);
  const ctx = await fetch(env.SUPABASE_URL + '/rest/v1/rpc/current_site_activity_contexts', {
    method: 'POST',
    headers,
    body: '{}',
  });
  const rows = ctx.ok ? await ctx.json() : [];
  const role = rows.find(
    (x) => ['cgma', 'cheonggye'].includes(x.tenant) && x.tenant_id,
  )?.authorization_role;
  return {
    uid: u.id,
    member: Boolean(role),
    manager: ['tenant_admin', 'workspace_admin', 'owner', 'platform_admin'].includes(role),
  };
}
export async function routePass(req, env) {
  const url = new URL(req.url),
    path = canonicalPath(url.pathname);
  const headers = {
    'cache-control': 'private, no-store',
    'x-ekodi-route': 'cgma-my',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    'content-security-policy':
      "default-src 'self'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  };
  const reply = (body, status = 200) => Response.json(body, { status, headers });
  if (path === passRoot + '/api') {
    try {
      check(
        req.method === 'POST' &&
          (req.headers.get('origin') === url.origin || (url.hostname==='ekodi.kr' && req.headers.get('origin')==='https://cgma.or.kr')) &&
          req.headers.get('content-type') === 'application/json',
        '잘못된 요청입니다.',
        403,
      );
      const raw = await req.text();
      check(raw.length < 2048);
      const user = await identity(req, env);
      await setup(env.DB);
      return reply(await transact(env.DB, user, JSON.parse(raw)));
    } catch (e) {
      return reply(
        { error: e.passStatus ? e.message : '연결 상태를 확인한 후 거래내역을 조회하세요.' },
        e.passStatus || 503,
      );
    }
  }
  if (!['GET', 'HEAD'].includes(req.method)) return reply({}, 405);
  if (/^\/cgma\/join\/?$/.test(path))
    return new Response(null,{status:302,headers:{...headers,location:'https://cgma.or.kr/member/?apply=1'}});
  const js = path === passRoot + '/app.js';
  headers['content-type'] = (js ? 'text/javascript' : 'text/html') + '; charset=utf-8';
  return new Response(req.method === 'HEAD' ? null : js ? clientScript : html, { headers });
}
const html = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>청계패스 · 청계면상인회</title><style>
*{box-sizing:border-box}body{margin:auto;max-width:720px;padding:18px 15px 60px;background:#f2f5f3;color:#183732;font:16px/1.55 system-ui;word-break:keep-all}
header,nav,.row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}header{justify-content:space-between}header b{font-size:21px}a{color:#075c51;font-weight:650}
nav{margin:20px 0}button,input,select{font:inherit;min-height:44px;border-radius:12px;border:1px solid #bdcfca;padding:8px 12px}
button{background:#fff;color:#17463c;cursor:pointer;font-weight:650}button.primary,button[aria-pressed=true]{background:#075749;color:white;border-color:#075749}
button:disabled{opacity:.6}input,select{display:block;width:100%;margin:4px 0 12px;background:white;color:#153832}
article,details{border:1px solid #dbe5e0;padding:18px;background:white;border-radius:18px;margin:12px 0;overflow-wrap:anywhere}
h1,h2,h3,p{margin:0 0 10px}h1{font-size:25px}h2{font-size:20px}small{color:#49655e}strong{font-size:24px;color:#075749;display:block}summary{cursor:pointer;font-weight:bold}
#msg:not(:empty){background:#fff1c8;padding:12px;border-radius:10px;position:sticky;top:5px;z-index:2}
#qr img,#qr canvas{max-width:100%;height:auto;margin:auto}#qr{padding:20px;background:white}
</style><header><b>청계패스</b><a href="/cgma/my/">상인회 마이페이지</a></header>
<nav id="nav"></nav><div id="msg" role="status"></div><main id="main"></main>
<script defer src="/o2o-qr-vendor.js"></script><script defer src="/cgma/my/pass/app.js"></script></html>`;

const clientScript = String.raw`(function client(){
  const $=id=>document.getElementById(id),main=$('main'),msg=$('msg');
  const digits=n=>Number(n).toLocaleString('ko-KR')+'원';
  const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;');
  const button=(label,act,id='',style='')=>'<button class="'+style+'" data-act="'+act+'" data-id="'+esc(id)+'">'+label+'</button>';
  const card=v=>'<article>'+v+'</article>';
  const param=new URLSearchParams(location.search);
  let tab=location.pathname.includes('sales')?'매장':location.pathname.includes('travel')?'여행':location.pathname.includes('help')?'도움말':location.pathname.endsWith('/my')?'내역':'쿠폰';
  let data,shop=param.get('store')||'',own='',busy=false,selected='';
  const state={held:'쿠폰 확보',reported:'매장 확인 대기',problem:'확인 필요',cancelled:'취소 · 쿠폰 복원',done:'판매완료'};
  const help=card('<h2>고객 이용법</h2>① 매장 QR을 휴대폰 카메라로 여세요.<br>② 주문액과 할인액을 확인하세요.<br>③ 매장에서 안내받은 계좌나 단말기로 직접 결제하고 결제 사실을 알려주세요.<p>입금 확인이 늦어도 다시 송금하지 마세요. 내역에서 주문번호를 보여 주세요.</p>')+
    card('<h2>매장 이용법</h2>① 본인 매장을 연결하고 매장 부담 쿠폰을 등록하세요.<br>② QR을 계산대에 비치하세요.<br>③ 통장 또는 단말기에서 실제 금액과 주문을 대조한 뒤 판매완료를 누르세요.<p>고객 화면만 보고 승인하지 마세요. 다르면 확인 필요로 남기세요. 환불은 원래 결제수단으로 먼저 처리하세요.</p>');
  function token(){
    const v=JSON.parse(localStorage.getItem('sb-renzehysxirjilvdxacv-auth-token')||'null');
    return (v?.currentSession||v?.session||v)?.access_token||'';
  }
  async function api(action,fields={}){
    const r=await fetch('/cgma/my/pass/api',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token()},body:JSON.stringify({action,...fields})});
    const v=await r.json();if(!r.ok){if(r.status===401){data=null;render()}throw Error(v.error)}return v;
  }
  function order(o,seller){
    const net=o.gross-o.discount;
    let body='<small>'+esc(o.name)+' · '+o.id.slice(0,8)+' · '+new Date(o.created).toLocaleString('ko-KR')+'</small><h3>'+state[o.state]+' · '+esc(o.method)+'</h3>'+digits(o.gross)+' − '+digits(o.discount)+'<strong>'+digits(net)+'</strong>';
    if(!seller&&o.state==='held')body+='<p>매장에 주문번호를 보여주고 '+(o.method==='이체'?'현장 계좌와 예금주를 확인한 뒤 은행 앱에서 직접 이체하세요.':'매장에서 직접 결제하세요.')+'</p><div class="row">'+button('금액 복사','copy',net)+button(o.method==='이체'?'이체했습니다':'결제했습니다','report',o.id,'primary')+button('결제 전 취소','release',o.id)+'</div>';
    if(!seller&&['reported','problem'].includes(o.state))body+='추가 송금 없이 직원에게 주문번호를 보여 주세요.';
    if(seller&&['reported','problem'].includes(o.state))body+='<div class="row">'+button('수납 확인 · 판매완료','complete',o.id,'primary')+(o.state==='reported'?button('금액 불일치','problem',o.id):'')+button('미수납 취소','cancel',o.id)+'</div>';
    if(seller&&o.state==='done')body+=button('환불 처리 기록','refund',o.id);
    return card(body);
  }
  function opts(rows,current){return rows.map(s=>'<option value="'+esc(s.id)+'" '+(current===s.id?'selected':'')+'>'+esc(s.name)+'</option>').join('')}
  function loginTarget(){
    const u=new URL('/cgma/my/',location.origin);
    u.searchParams.set('passView',tab==='매장'?'sales':tab==='내역'?'history':'offers');
    if(/^[a-f0-9-]{36}$/i.test(shop))u.searchParams.set('store',shop);
    return '/auth/?site=cgma&amp;direct=1&amp;return_to='+encodeURIComponent(u.href);
  }
  function render(){
    $('nav').innerHTML=['쿠폰','내역','매장','여행','도움말'].map(t=>button(t,'tab',t).replace('<button','<button aria-pressed="'+(t===tab)+'"')).join('');
    if(tab==='도움말'){main.innerHTML=help;return}
    if(tab==='여행'){main.innerHTML=card('<h1>청계에서 한 끼</h1><p>2026 무안 반값여행 모집은 마감됐습니다. 청계패스 할인과 군 환급은 별도입니다.</p><a href="https://ekodi.kr/travel/muan">에코디여행 · 무안 반값여행 안내</a><p></p><a href="https://www.muan.go.kr/www/openmuan/new/announcement?idx=34797&amp;mode=view">2026 무안 반값여행 공고</a><p></p>'+button('매장별 쿠폰 보기','tab','쿠폰','primary')+' <a href="/cgma/my/join">정회원 가입</a>');return}
    if(!data){main.innerHTML=card('<h1>우리 동네 매장 할인</h1><p>청계패스에서 할인받고 매장에 직접 결제하세요.</p><a href="'+loginTarget()+'">에코디 로그인</a>　<a href="/cgma/my/join">정회원 가입</a>')+help;return}
    const {offers,stores,shops,purchases,sales}=data;
    if(tab==='내역'){main.innerHTML='<h1>내 이용내역</h1>'+button('새로고침','read')+(purchases.map(o=>order(o,false)).join('')||card('아직 이용내역이 없습니다.'));return}
    if(tab==='쿠폰'){
      const rows=offers.slice().sort((a,b)=>b.discount-a.discount).filter(o=>(!shop||o.store===shop)&&!o.used&&o.taken<o.stock);
      main.innerHTML='<h1>내 쿠폰함</h1><select aria-label="사용 매장" id="shop"><option value="">전체 매장</option>'+opts(shops,shop)+'</select>'+
        purchases.filter(o=>o.state==='held').map(o=>order(o,false)).join('')+
        (rows.map(o=>card('<small>'+esc(o.name)+' · 1인 1회 · '+new Date(o.expires).toLocaleString('ko-KR')+'까지</small><h2>'+esc(o.title)+'</h2><strong>'+digits(o.discount)+' 할인</strong><p>'+digits(o.minimum)+' 이상 주문 시</p>'+
          (selected===o.id?'<form id="reserve"><label>주문금액 (원)<input name="gross" id="gross" type="number" min="'+o.minimum+'" max="10000000" required></label><label>결제수단<select name="method"><option>이체</option><option>카드</option><option>현금</option><option>지역상품권</option></select></label><strong id="net"></strong><button class="primary">쿠폰 적용</button></form>':button('사용하기','choose',o.id,'primary')))).join('')||card('지금 사용할 수 있는 쿠폰이 없습니다.'));return
    }
    const active=stores.filter(s=>s.state==='active');
    if(!active.some(s=>s.id===own))own=active[0]?.id||'';
    const mine=sales.filter(o=>o.store===own);
    let out='<h1>내 매장</h1><small>창을 열어 두면 20초마다 대기 거래가 갱신됩니다.</small> '+button('거래 새로고침','read');
    if(own){
      out+='<select id="own" aria-label="사업장">'+opts(active,own)+'</select><h2>수납 확인</h2>';
      out+=mine.filter(o=>['reported','problem'].includes(o.state)).map(o=>order(o,true)).join('')||card('대기 중인 요청이 없습니다.');
      out+='<details><summary>매장 QR 보기</summary><div id="qr"></div><a id="link">매장 쿠폰 열기</a></details>';
      out+='<details><summary>쿠폰 발행 · 매장 부담</summary><form id="publish"><label>쿠폰 이름<input name="title" maxlength="35" required></label>'+
        [['minimum','최소 주문액',20000],['discount','할인액',2000],['stock','발행 매수',20],['days','유효 일수',30]].map(([n,l,v])=>'<label>'+l+'<input type="number" min="1" name="'+n+'" value="'+v+'" required></label>').join('')+'<button class="primary">발행 확인</button></form>'+
        offers.filter(o=>o.store===own).map(o=>'<p>'+esc(o.title)+' · 확보 및 사용 '+o.taken+'/'+o.stock+' '+button('신규 사용 중지','stop',o.id)+'</p>').join('')+'</details>';
      const done=mine.filter(o=>o.state==='done');
      out+='<details><summary>판매내역 · 조회분 완료 '+done.length+'건</summary><p>직접 수납 '+digits(done.reduce((a,o)=>a+o.gross-o.discount,0))+' · 전체 점포 최근 200건 범위</p>'+mine.filter(o=>['done','cancelled'].includes(o.state)).map(o=>order(o,true)).join('')+'</details>';
    }
    out+=data.member?'<details><summary>사업장 연결</summary>'+stores.map(s=>'<p>'+esc(s.name)+' · '+({pending:'검증 대기',active:'활성',paused:'일시 중지'})[s.state]+'</p>').join('')+'<form id="apply"><label>정회원 사업장명<input required name="name" maxlength="35"></label><label><input style="width:auto;min-height:0;display:inline" type="checkbox" required> 본인 사업장 확인과 매장명 공개에 동의합니다.</label><button>본인 매장 연결 요청</button></form></details>':card('<a href="/cgma/my/join">정회원 가입 신청</a>');
    if(data.manager)out+='<details><summary>사이트관리 · 매장 확인</summary>정회원 명부와 계정, 사업장 소유권 및 동의 여부를 별도로 대조하세요.'+data.review.map(s=>card(esc(s.name)+'<br>'+esc(s.owner)+'<br>'+(s.state==='pending'?button('검증 후 승인','approve',s.id):s.state==='active'?button('이용 중지','suspend',s.id):'중지됨'))).join('')+'</details>';
    main.innerHTML=out;
    if(own){const url=location.origin+(location.hostname==='cgma.or.kr'?'/pass':'/cgma/my/pass')+'?store='+own;$('link').href=url;if(window.QRCode)new window.QRCode($('qr'),{text:url,width:224,height:224})}
  }
  async function run(action,fields={}){
    if(busy)return;
    busy=true;msg.textContent='확인 중…';
    try{
      if(action!=='read')await api(action,fields);
      data=await api('read');selected='';
      if(['reserve','report','release'].includes(action))tab='내역';
      render();msg.textContent=action==='read'?'':'처리했습니다. 아래 내역을 확인하세요.';
    }catch(e){msg.textContent=e.message+' · 재시도 전 내역을 새로고침하세요.'}
    finally{busy=false}
  }
  document.onchange=e=>{if(e.target.id==='shop'){shop=e.target.value;selected='';render()}if(e.target.id==='own'){own=e.target.value;render()}};
  document.oninput=e=>{if(e.target.id==='gross'){const v=offersForInput();$('net').textContent=v?'결제 예정 '+digits(v):'최소 주문액을 확인하세요.'}};
  function offersForInput(){const o=data.offers.find(x=>x.id===selected),n=Number($('gross').value);return n>=o.minimum?n-o.discount:0}
  document.onsubmit=e=>{
    e.preventDefault();const f=Object.fromEntries(new FormData(e.target));
    for(const k of ['gross','minimum','discount','stock','days'])if(k in f)f[k]=Number(f[k]);
    if(e.target.id==='publish'&&!confirm('매장 부담 최대 '+digits(f.discount*f.stock)+' · 발행할까요?'))return;
    run(e.target.id,{...f,offer:selected,store:own});
  };
  document.onclick=e=>{
    const {act,id}=e.target.dataset;if(!act||busy)return;
    if(act==='tab'){tab=id;msg.textContent='';render();return}
    if(act==='choose'){selected=id;render();$('gross').focus();return}
    if(act==='copy'){navigator.clipboard.writeText(id).then(()=>msg.textContent='금액을 복사했습니다.').catch(()=>msg.textContent='금액을 직접 입력하세요.');return}
    if(act==='read'){run(act);return}
    const o=data.sales.find(x=>x.id===id),net=o?o.gross-o.discount:0;
    const prompt={approve:'정회원 자격, 계정과 점포 소유권 및 동의를 검증했습니까?',suspend:'대기 거래를 모두 확인했습니까? 해당 점포의 이용을 중지합니다.',report:'매장에 직접 결제하셨습니까?',release:'아직 결제하지 않은 주문만 취소하세요.',stop:'이미 확보한 쿠폰은 유지됩니다. 신규 적용을 중지할까요?',complete:digits(net)+' 실제 수납을 확인했습니까?',problem:'거래를 확인 필요로 표시할까요?',cancel:'입금되지 않은 것을 확인했습니까?',refund:'실제 환불을 마쳤습니까? 쿠폰 사용을 취소합니다.'};
    if(confirm(prompt[act]))run(act,{id,net,offer:id,store:id,confirm:true,verified:true});
  };
  render();if(token())run('read');
  // Keep the counter up to date without closing a form or an open receipt.
  setInterval(()=>{
    if(!data||busy||document.hidden||main.querySelector('details[open]'))return;
    if((tab==='매장'&&own)||(tab==='내역'&&data.purchases.some(o=>['reported','problem'].includes(o.state))))run('read');
  },20000);
} )();`;
