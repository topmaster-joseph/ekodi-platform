// 구독 홈페이지 사이트별 마이페이지 — 「자료등록」과 「운영관리」 두 화면(HOMEPAGE-OWNER-MYPAGE-001, 2026-12-26 소유자 지시)
// 「상담 및 구독신청이 완료되면 맞춤형 홈페이지 개발을 위한 사이트관리 메뉴를 자료등록 화면과 운영관리 화면으로 구분해서
//   사이트별 마이페이지에 별도로 동시에 구축」
//   /homepage/my                       내 사이트 목록(사이트마다 두 화면으로 가는 버튼)
//   /homepage/my/hp-xxxxxxxx/materials 자료등록: 고객이 내는 모든 것(기본 정보·사진·로고·색·분위기·메뉴·참고 사이트·원고·요청)
//   /homepage/my/hp-xxxxxxxx/manage    운영관리: 제작 단계·구독 상태·소식/일정 게시·수정 요청(요금제별 월 횟수)·요금제 전문 기능
// 권한은 DB 함수(homepage_can_manage: 신청 이메일 본인 또는 플랫폼 관리자)가 매번 다시 확인한다. 화면은 개인 정보라 noindex·no-store.
import { HOMEPAGE_PRO_SUITES } from './homepage-pro-suites.js';

export const HOMEPAGE_OWNER_MYPAGE_VERSION = '2026-12-29.v2';
const SLUG = /^hp-[a-z0-9]{8}$/;

export function homepageOwnerMypagePath(pathname) {
  const m = String(pathname || '').match(/^\/homepage\/my(?:\/(hp-[a-z0-9]{8})(?:\/(materials|manage))?)?\/?$/);
  if (!m) return null;
  return { slug: m[1] || '', view: m[1] ? (m[2] || 'materials') : 'list' };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 요금제 전문 기능을 브라우저로 보낼 때는 화면에 필요한 값만(유형별 기능명·상태·요금제별 값).
function proSuitesForClient() {
  return Object.fromEntries(Object.entries(HOMEPAGE_PRO_SUITES).map(([k, s]) => [k, { name: s.name, tagline: s.tagline, rows: s.matrix.map((r) => ({ label: r.label, status: r.status, values: r.values })) }]));
}

const CSS = `:root{color-scheme:light dark;--bg:#f7f5f0;--card:#fff;--text:#1d2420;--muted:#5d665f;--line:#e2ddd3;--accent:#1f6b4f;--soft:#eef5f0;--warn:#b86e00}
@media(prefers-color-scheme:dark){:root{--bg:#101512;--card:#18201b;--text:#edf4ef;--muted:#b0bbb4;--line:#344038;--accent:#8fd2ad;--soft:#202c25;--warn:#f0b75a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif;line-height:1.6}
header,main,footer{width:min(980px,calc(100% - 28px));margin:0 auto}header{display:flex;justify-content:space-between;align-items:center;gap:10px;min-height:58px;border-bottom:1px solid var(--line)}header a{color:var(--text);text-decoration:none;font-weight:800}
main{padding:18px 0 64px}h1{font-size:1.5rem;margin:.2rem 0}h2{font-size:1.15rem;margin:0 0 .6rem}a{color:var(--accent)}.note{color:var(--muted);font-size:.9rem}
.my-tabs{display:flex;gap:8px;margin:14px 0 18px;flex-wrap:wrap}.my-tabs a{flex:1;min-width:150px;text-align:center;padding:12px 14px;border:2px solid var(--line);border-radius:14px;text-decoration:none;font-weight:800;color:var(--text);background:var(--card)}.my-tabs a[aria-current=page]{border-color:var(--accent);background:var(--soft);color:var(--accent)}.my-tabs small{display:block;font-weight:500;color:var(--muted);font-size:.8rem}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;margin-bottom:14px}
label{display:block;font-weight:700;font-size:.92rem;margin:.6rem 0 .2rem}input,textarea{width:100%;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--text)}textarea{min-height:90px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:10px}button,.btn{min-height:44px;padding:8px 18px;border-radius:999px;font:inherit;font-weight:800;cursor:pointer;display:inline-flex;align-items:center;gap:6px;text-decoration:none}
.primary{background:var(--accent);color:#fff;border:0}.ghost{background:transparent;color:var(--accent);border:2px solid var(--accent)}.actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.status{font-size:.9rem;margin-left:8px}.status.ok{color:var(--accent)}.status.error{color:#c0392b}
.thumbs{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;margin:8px 0}.thumbs figure{margin:0}.thumbs img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:10px;display:block}.thumbs button{margin-top:4px;min-height:34px;padding:2px 10px;font-size:.8rem}
.file{display:flex;flex-wrap:wrap;align-items:center;gap:8px;max-width:100%;border:2px dashed var(--line);border-radius:12px;padding:10px 14px;cursor:pointer;font-weight:700}.file input{width:100%;max-width:100%;min-width:0;border:0;padding:0;background:none;font-size:.85rem}
.meter{height:10px;border-radius:99px;background:var(--line);overflow:hidden;margin:8px 0}.meter i{display:block;height:100%;background:var(--accent)}
.check{list-style:none;padding:0;margin:8px 0 0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px}.check li{font-size:.9rem}.check li::before{content:"○ ";color:var(--muted)}.check li.done::before{content:"● ";color:var(--accent)}
.steps{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;counter-reset:s}.steps li{counter-increment:s;text-align:center;font-size:.85rem;padding:10px 4px;border-radius:12px;background:var(--bg);border:1px solid var(--line);color:var(--muted)}.steps li::before{content:counter(s);display:block;font-weight:800;font-size:1.1rem}.steps li.done{color:var(--text)}.steps li.now{border-color:var(--accent);color:var(--accent);font-weight:800;background:var(--soft)}
dl.kv{display:grid;grid-template-columns:7em 1fr;gap:6px 12px;margin:0}dl.kv dt{color:var(--muted)}dl.kv dd{margin:0;font-weight:600}
.item{display:flex;justify-content:space-between;gap:8px;align-items:center;border-bottom:1px solid var(--line);padding:8px 0}.item button{min-height:34px;padding:2px 12px;font-size:.8rem}
.badge{display:inline-block;border-radius:999px;padding:1px 9px;font-size:.78rem;font-weight:700;background:var(--soft);color:var(--accent)}.badge.warn{color:var(--warn)}
.site-list .card{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;align-items:center}
@media(max-width:640px){.row{grid-template-columns:1fr}.steps{grid-template-columns:repeat(2,1fr)}dl.kv{grid-template-columns:6em 1fr}}`;

// 두 화면이 함께 쓰는 브라우저 코드(로그인·RPC·사진). clientHelpers는 안내 페이지와 같은 로그인 도우미(hpRpc 등).
function clientScript({ slug, view, clientHelpers }) {
  return `${clientHelpers}
(function(){
  var SLUG=${JSON.stringify(slug)},VIEW=${JSON.stringify(view)},PRO=${JSON.stringify(proSuitesForClient())};
  var root=document.getElementById('myRoot');
  var MEDIA=SB+'/storage/v1/object/public/homepage-media/';
  function mediaUrl(p){return MEDIA+String(p).split('/').map(encodeURIComponent).join('/');}
  function lines(t){return String(t||'').split('\\n').map(function(x){return x.trim();}).filter(Boolean);}
  function linesToLinks(t){return lines(t).map(function(l){var i=l.indexOf('|');return i<0?null:{label:l.slice(0,i).trim(),url:l.slice(i+1).trim()};}).filter(function(x){return x&&x.label&&x.url;});}
  function linksToLines(a){return (Array.isArray(a)?a:[]).map(function(x){return x.label+' | '+x.url;}).join('\\n');}
  function say(el,txt,ok){if(!el)return;el.className='status '+(ok?'ok':'error');el.textContent=txt;}
  function kdate(v){var m=String(v||'').match(/^(\\d{4})-(\\d{2})-(\\d{2})/);return m?Number(m[1])+'. '+Number(m[2])+'. '+Number(m[3])+'.':'';}
  async function shrink(file,type){var img=await createImageBitmap(file);var k=Math.min(1,1600/Math.max(img.width,img.height));var c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return await new Promise(function(res){c.toBlob(res,type||'image/jpeg',0.85);});}
  async function storageCall(method,name,blob,type){var t=await hpToken();if(!t){var e=new Error('로그인이 필요합니다.');e.code='login_required';throw e;}
    var r=await fetch(SB+'/storage/v1/object/homepage-media/'+name,{method:method,headers:Object.assign({apikey:SBK,authorization:'Bearer '+t},blob?{'content-type':type||'image/jpeg','x-upsert':'false'}:{}),body:blob||undefined});
    if(!r.ok&&method!=='DELETE')throw new Error('파일 저장에 실패했습니다 ('+r.status+')');}
  function rid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
  function loginBox(){root.innerHTML='<div class="card"><h2>로그인이 필요합니다</h2><p>홈페이지를 신청할 때 쓴 이메일 계정으로 로그인해 주세요.</p><a class="btn primary" href="'+hpLogin(location.href)+'">로그인</a></div>';}
  function fail(e){if(e.code==='login_required')return loginBox();root.innerHTML='<div class="card"><p class="status error">'+(e.code==='forbidden'?'이 홈페이지를 관리할 권한이 없습니다. 신청할 때 쓴 이메일 계정으로 로그인했는지 확인해 주세요.':'불러오지 못했습니다: '+hpEsc(e.message))+'</p><p><a href="/homepage/my">내 홈페이지 목록</a></p></div>';}

  // ---------- 홈페이지구독AI(2026-12-29) ----------
  var AI=null;
  function renderAi(st){var c=(st&&st.ai_content)||{},has=!!(c.about||c.services||c.faq||c.tagline);
    return '<section class="card" data-my-section="ai"><h2>홈페이지구독AI 자동 업데이트</h2>'+
      '<p class="note">자료를 저장하면 AI가 원고·분위기·메뉴를 읽고 홈페이지의 소개 글, 메뉴 설명, 자주 묻는 질문을 자동으로 고쳐 씁니다. 직접 쓴 제목·소개·연락처는 바꾸지 않습니다.</p>'+
      (has?'<p><span class="badge">반영됨</span> '+hpEsc(kdate(st.applied_at))+' · <a href="https://ekodi.kr/'+hpEsc(SLUG)+'" target="_blank" rel="noopener">홈페이지에서 보기</a></p>'+
        (c.tagline?'<p><b>한 줄 소개</b> '+hpEsc(c.tagline)+'</p>':'')+(c.about?'<p><b>'+hpEsc(c.about.title||'소개')+'</b><br>'+hpEsc(c.about.body)+'</p>':'')+
        (c.services&&c.services.length?'<p><b>안내</b> '+c.services.map(function(x){return hpEsc(x.title);}).join(' · ')+'</p>':'')+(c.faq&&c.faq.length?'<p><b>자주 묻는 질문</b> '+c.faq.length+'개</p>':'')
        :'<p class="note">아직 만든 글이 없습니다. 맞춤 제작 자료를 저장하면 자동으로 시작합니다.</p>')+
      '<div class="actions"><button type="button" class="primary" data-ai-run>지금 다시 만들기</button>'+(st&&st.can_revert?'<button type="button" class="ghost" data-ai-revert>직전 글로 되돌리기</button>':'')+
      '<span class="status" role="status" data-ai-status></span></div><p class="note">오늘 '+((st&&st.runs_today)||0)+' / '+((st&&st.daily_limit)||10)+'회 사용</p></section>';}
  async function aiStatus(){try{AI=await hpRpc('homepage_ai_status',{p_slug:SLUG});}catch(e){AI=null;}return AI;}
  async function aiRefresh(){var el=root.querySelector('[data-ai-status]');say(el,'홈페이지구독AI가 홈페이지 글을 고치는 중입니다. 20~40초 걸립니다.',true);
    var t=await hpToken();if(!t){say(el,'로그인이 필요합니다.');return false;}
    var r=await fetch('/'+SLUG+'/ai-refresh',{method:'POST',headers:{authorization:'Bearer '+t}});var d=await r.json().catch(function(){return {};});
    if(!r.ok||!d.ok){var why={ai_daily_limit:'오늘 자동 업데이트 횟수(10회)를 모두 썼습니다. 내일 다시 시도해 주세요.',materials_required:'원고·분위기·메뉴 중 하나 이상을 먼저 저장해 주세요.',ai_unavailable:'AI가 잠시 응답하지 않습니다. 잠시 뒤 「지금 다시 만들기」를 눌러 주세요.',login_required:'로그인이 필요합니다.'}[d.error];
      say(root.querySelector('[data-ai-status]'),why||('자동 업데이트에 실패했습니다 ('+(d.error||r.status)+')'));return false;}
    await reload();say(root.querySelector('[data-ai-status]'),'홈페이지에 반영했습니다.',true);return true;}

  // ---------- 목록 ----------
  async function list(){try{var d=await hpRpc('homepage_my_requests',{});var rows=(d.requests||[]).filter(function(r){return r.site_slug;});
    var h='<p class="note">로그인 계정: '+hpEsc(d.email)+'</p>';
    h+=rows.length?'<div class="site-list">'+rows.map(function(r){return '<div class="card"><div><strong>'+hpEsc(r.display_name)+'</strong><p class="note">'+hpEsc(HP_STATUS[r.status]||r.status)+' · '+hpEsc(r.plan)+' · <a href="https://ekodi.kr/'+hpEsc(r.site_slug)+'" target="_blank" rel="noopener">ekodi.kr/'+hpEsc(r.site_slug)+'</a></p></div><div class="actions"><a class="btn primary" href="/homepage/my/'+hpEsc(r.site_slug)+'/materials">자료등록</a><a class="btn ghost" href="/homepage/my/'+hpEsc(r.site_slug)+'/manage">운영관리</a></div></div>';}).join('')+'</div>'
      :'<div class="card"><p>이 계정으로 개설된 홈페이지가 아직 없습니다.</p><p class="note">상담 신청은 담당자가 연락드린 뒤 구독으로 전환되면 이곳에 나타납니다.</p><a class="btn primary" href="/homepage#apply">홈페이지 구독 신청</a></div>';
    root.innerHTML=h;}catch(e){fail(e);}}

  // ---------- 자료등록 ----------
  var M=null;
  function readiness(d,mg){var s=d.site||{},b=d.brief||{},hero=d.hero_count>0,gal=d.gallery_count>0;
    return [['제목·소개',!!(s.headline&&s.intro)],['연락처',!!(s.phone||s.address)],['대표 사진',hero],['갤러리 사진',gal],['로고',!!b.logo_path],['색·분위기',!!(b.brand_colors||b.mood)],['꼭 들어갈 메뉴',!!(b.menus&&b.menus.length)],['원고',!!b.copy_text]];}
  function renderMaterials(d,mg){M=d;var s=d.site||{},b=d.brief||{},L=d.limits||{},items=readiness(d,mg),done=items.filter(function(x){return x[1];}).length,pct=Math.round(done*100/items.length);
    var media=(mg&&mg.media)||[],hero=media.filter(function(m){return m.kind==='hero';})[0],gal=media.filter(function(m){return m.kind==='gallery';});
    var h='<section class="card" data-my-section="readiness"><h2>자료 준비도 '+pct+'%</h2><div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><i style="width:'+pct+'%"></i></div><ul class="check">'+items.map(function(x){return '<li class="'+(x[1]?'done':'')+'">'+hpEsc(x[0])+'</li>';}).join('')+'</ul>'+
      (d.submitted_at?'<p class="note">자료 제출 완료 '+hpEsc(kdate(d.submitted_at))+' — 담당자가 맞춤 제작을 진행합니다. 고칠 내용이 있으면 언제든 다시 저장하세요.</p>':'<p class="note">준비된 자료부터 올려 주세요. 다 모이면 아래 「자료 제출 완료」를 눌러 주세요.</p>')+'</section>';
    h+='<section class="card" data-my-section="basic"><h2>1. 기본 정보</h2><form data-form="basic"><label>제목<input name="headline" maxlength="120" value="'+hpEsc(s.headline||'')+'"></label><label>소개<textarea name="intro" maxlength="1200">'+hpEsc(s.intro||'')+'</textarea></label>'+
      '<div class="row"><label>전화<input name="phone" maxlength="20" inputmode="tel" value="'+hpEsc(s.phone||'')+'"></label><label>주소·장소<input name="address" maxlength="200" value="'+hpEsc(s.address||'')+'"></label></div>'+
      '<label>운영시간·일정<input name="hours" maxlength="200" value="'+hpEsc(s.hours||'')+'"></label><label>링크 <span class="note">(한 줄에 하나: 이름 | https://주소)</span><textarea name="links" placeholder="인스타그램 | https://instagram.com/...">'+hpEsc(linksToLines(s.links))+'</textarea></label>'+
      '<div class="actions"><button type="submit" class="primary">기본 정보 저장</button><span class="status" role="status"></span></div></form></section>';
    h+='<section class="card" data-my-section="photos"><h2>2. 사진</h2><h3>대표 사진</h3>'+(hero?'<div class="thumbs"><figure><img src="'+hpEsc(mediaUrl(hero.path))+'" alt="대표 사진"><button type="button" class="ghost" data-del-media="'+hpEsc(hero.id)+'">삭제</button></figure></div>':'<p class="note">홈페이지 맨 위에 크게 보입니다. 없으면 AI 연출 사진이 임시로 들어갑니다.</p>')+
      (L.hero?'<label class="file">'+(hero?'대표 사진 바꾸기':'대표 사진 올리기')+' <input type="file" accept="image/*" data-up="hero"></label>':'<p class="note">현재 요금제에서는 대표 사진을 올릴 수 없습니다.</p>')+
      '<h3>갤러리 <span class="note">('+gal.length+' / '+(L.gallery||0)+'장)</span></h3><div class="thumbs">'+gal.map(function(m){return '<figure><img src="'+hpEsc(mediaUrl(m.path))+'" alt="" loading="lazy"><button type="button" class="ghost" data-del-media="'+hpEsc(m.id)+'">삭제</button></figure>';}).join('')+'</div>'+
      (gal.length<(L.gallery||0)?'<label class="file">사진 추가 (여러 장 가능) <input type="file" accept="image/*" multiple data-up="gallery"></label>':'<p class="note">현재 요금제의 갤러리 한도를 모두 사용했습니다.</p>')+'<p class="status" role="status" data-photo-status></p></section>';
    h+='<section class="card" data-my-section="brief"><h2>3. 맞춤 제작 자료</h2><p class="note">디자이너가 홈페이지를 맞춤으로 만들 때 쓰는 자료입니다. 공개 화면에는 그대로 나오지 않습니다.</p><form data-form="brief">'+
      '<label>로고</label>'+(b.logo_path?'<div class="thumbs"><figure><img src="'+hpEsc(mediaUrl(b.logo_path))+'" alt="로고"></figure></div>':'')+'<label class="file">'+(b.logo_path?'로고 바꾸기':'로고 올리기')+' <input type="file" accept="image/png,image/jpeg,image/webp" data-up="logo"></label>'+
      '<div class="row"><label>대표 색 <span class="note">(예: 진한 초록, #1f6b4f)</span><input name="brand_colors" maxlength="120" value="'+hpEsc(b.brand_colors||'')+'"></label><label>주요 방문자 <span class="note">(예: 20~30대 가족)</span><input name="target" maxlength="300" value="'+hpEsc(b.target||'')+'"></label></div>'+
      '<label>원하는 분위기 <span class="note">(예: 따뜻하고 차분하게)</span><input name="mood" maxlength="300" value="'+hpEsc(b.mood||'')+'"></label>'+
      '<label>꼭 들어갈 메뉴 <span class="note">(한 줄에 하나, 최대 12개)</span><textarea name="menus" placeholder="소개&#10;예배 안내&#10;오시는 길">'+hpEsc((b.menus||[]).join('\\n'))+'</textarea></label>'+
      '<label>참고하고 싶은 사이트 <span class="note">(https 주소 한 줄에 하나, 최대 5개)</span><textarea name="references" placeholder="https://">'+hpEsc((b.references||[]).join('\\n'))+'</textarea></label>'+
      '<label>원고 <span class="note">(소개글·메뉴 설명·인사말 등 그대로 붙여넣기)</span><textarea name="copy_text" maxlength="8000" style="min-height:160px">'+hpEsc(b.copy_text||'')+'</textarea></label>'+
      '<label>그 밖의 요청<textarea name="notes" maxlength="2000">'+hpEsc(b.notes||'')+'</textarea></label>'+
      '<div class="actions"><button type="submit" class="ghost" data-submit="0">임시 저장</button><button type="submit" class="primary" data-submit="1">자료 제출 완료</button><span class="status" role="status"></span></div></form></section>';
    root.innerHTML=h;}
  function briefPayload(f){return {brand_colors:f.brand_colors.value,target:f.target.value,mood:f.mood.value,menus:lines(f.menus.value),references:lines(f.references.value),copy_text:f.copy_text.value,notes:f.notes.value,logo_path:(M&&M.brief&&M.brief.logo_path)||''};}
  async function loadMaterials(){try{var d=await hpRpc('homepage_materials_get',{p_slug:SLUG});var mg=await hpRpc('homepage_site_manage',{p_slug:SLUG});await aiStatus();setTitle(d.display_name);renderMaterials(d,mg);root.insertAdjacentHTML('beforeend',renderAi(AI));}catch(e){fail(e);}}

  // ---------- 운영관리 ----------
  var STAGES=[['opened','신청·개설'],['materials','자료 등록'],['building','맞춤 제작'],['published','공개·운영']];
  var CR={received:'접수',in_progress:'처리 중',done:'완료',declined:'반려'};
  var ST={auto:'자동',setup:'개설 후 설정',planned:'준비 중'};
  function renderManage(o,mg){var idx=STAGES.map(function(s){return s[0];}).indexOf(o.stage),L=(mg&&mg.limits)||{},q=o.maintenance||{},left=Math.max(0,(q.quota||0)-(q.used||0)),suite=PRO[o.audience]||PRO.business,req=o.request||{};
    var h='<section class="card" data-my-section="stage"><h2>제작 진행</h2><ol class="steps">'+STAGES.map(function(s,i){return '<li class="'+(i<idx?'done':(i===idx?'now':''))+'"'+(i===idx?' aria-current="step"':'')+'>'+s[1]+'</li>';}).join('')+'</ol>'+
      '<p class="note">'+({opened:'자료등록 화면에서 사진과 자료를 올려 주세요.',materials:'자료가 다 모이면 자료등록 화면에서 「자료 제출 완료」를 눌러 주세요.',building:'담당자가 맞춤 제작 중입니다. 2영업일 안에 연락드립니다.',published:'홈페이지가 공개되어 운영 중입니다.'}[o.stage]||'')+'</p></section>';
    h+='<section class="card" data-my-section="subscription"><h2>구독 정보</h2><dl class="kv"><dt>홈페이지</dt><dd><a href="https://ekodi.kr/'+hpEsc(o.slug)+'" target="_blank" rel="noopener">ekodi.kr/'+hpEsc(o.slug)+'</a> <span class="badge'+(o.published?'':' warn')+'">'+(o.published?'공개 중':'공개 대기')+'</span></dd>'+
      '<dt>유형</dt><dd>'+hpEsc(HP_AUD[o.audience]||o.audience)+'</dd><dt>요금제</dt><dd>'+hpEsc(o.plan)+(req.monthly_estimate!=null?' · 월 '+hpWon(req.monthly_estimate):'')+'</dd><dt>신청</dt><dd>'+(req.mode==='subscribe'?'바로 구독':'상담')+' · '+hpEsc(kdate(req.created_at||o.created_at))+'</dd>'+
      (o.published_at?'<dt>공개일</dt><dd>'+hpEsc(kdate(o.published_at))+'</dd>':'')+'</dl><p class="note">요금제 변경·결제 문의는 <a href="mailto:ekodibiz@gmail.com?subject='+encodeURIComponent('[홈페이지 구독] '+o.slug+' 요금제 문의')+'">ekodibiz@gmail.com</a>로 보내 주세요.</p>'+
      (req.status==='cancelled'
        ?'<p class="status ok" data-cancelled>해지 신청이 접수되어 홈페이지 공개를 멈췄습니다. 올리신 자료는 지우지 않고 보관하며, 자동결제가 있으면 담당자가 멈춘 뒤 연락드립니다.</p>'
        :'<details data-my-section="cancel"><summary>구독 해지 신청</summary><form data-form="cancel"><p class="note">해지를 신청하면 홈페이지 공개가 바로 멈춥니다. 올리신 자료와 기록은 지우지 않습니다. 결제가 걸려 있으면 담당자가 확인해 멈춘 뒤 연락드립니다.</p><label>해지 사유 (선택)<textarea name="reason" maxlength="500" rows="2"></textarea></label><label class="check"><input type="checkbox" name="agree" required> 위 내용을 확인했고 해지를 신청합니다.</label><div class="actions"><button type="submit" class="ghost">해지 신청</button></div><p class="status" role="status"></p></form></details>')+'</section>';
    h+='<section class="card" data-my-section="content"><h2>소식 · 일정 올리기</h2>'+
      (L.board?'<h3>소식</h3><form data-form="post"><input name="title" maxlength="120" placeholder="제목" required><textarea name="body" maxlength="5000" placeholder="내용"></textarea><div class="actions"><button type="submit" class="primary">소식 올리기</button><span class="status" role="status"></span></div></form>'+((mg&&mg.posts)||[]).map(function(p){return '<div class="item"><span><b>'+hpEsc(p.title)+'</b> <span class="note">'+hpEsc(kdate(p.created_at))+'</span></span><button type="button" class="ghost" data-del-post="'+hpEsc(p.id)+'">삭제</button></div>';}).join(''):'<p class="note">소식 게시판은 S2 이상 요금제에서 쓸 수 있습니다.</p>')+
      (L.schedule?'<h3>일정</h3><form data-form="event"><div class="row"><input name="event_date" type="date" required aria-label="날짜"><input name="event_time" maxlength="40" placeholder="시간 (예: 오전 10시)"></div><input name="title" maxlength="120" placeholder="일정 이름" required><input name="place" maxlength="120" placeholder="장소"><div class="actions"><button type="submit" class="primary">일정 추가</button><span class="status" role="status"></span></div></form>'+((mg&&mg.events)||[]).map(function(e){return '<div class="item"><span><b>'+hpEsc(e.event_date)+'</b> '+hpEsc(e.event_time||'')+' '+hpEsc(e.title)+(e.place?' · '+hpEsc(e.place):'')+'</span><button type="button" class="ghost" data-del-event="'+hpEsc(e.id)+'">삭제</button></div>';}).join(''):'<p class="note">일정표는 S2 이상 요금제에서 쓸 수 있습니다.</p>')+'</section>';
    h+='<section class="card" data-my-section="changes"><h2>수정 요청 <span class="badge">이번 달 '+(q.used||0)+' / '+(q.quota||0)+'회</span></h2>'+
      (left>0||o.is_admin?'<form data-form="change"><input name="title" maxlength="120" placeholder="무엇을 바꿀까요? (예: 메인 문구 변경)" required><textarea name="body" maxlength="3000" placeholder="자세한 내용"></textarea><div class="actions"><button type="submit" class="primary">수정 요청 보내기</button><span class="status" role="status"></span></div></form>':'<p class="note">이번 달 수정 요청 횟수를 모두 썼습니다. 다음 달 1일에 다시 채워지며, 급한 일은 메일로 문의해 주세요.</p>')+
      ((o.change_requests||[]).length?(o.change_requests||[]).map(function(c){return '<div class="item"><span>'+hpEsc(c.title)+' <span class="note">'+hpEsc(kdate(c.created_at))+'</span></span><span class="badge">'+hpEsc(CR[c.status]||c.status)+'</span></div>';}).join(''):'<p class="note">아직 보낸 수정 요청이 없습니다.</p>')+'</section>';
    var planIdx=['S1','S2','S3','S4'].indexOf(o.plan);
    h+='<section class="card" data-my-section="pro"><h2>'+hpEsc(suite.name)+' 전문 기능 <span class="note">('+hpEsc(o.plan)+' 요금제)</span></h2><div>'+suite.rows.map(function(r){var v=r.values[o.plan];var next=null;for(var i=planIdx+1;i<4;i++){var p=['S1','S2','S3','S4'][i];if(r.values[p]!=null&&r.values[p]!==v){next=p+': '+r.values[p];break;}}
      return '<div class="item"><span>'+hpEsc(r.label)+(v!=null?' <span class="badge'+(r.status==='planned'?' warn':'')+'">'+hpEsc(ST[r.status]||r.status)+'</span>':'')+'</span><span>'+(v!=null?'<b>'+hpEsc(v)+'</b>':'<span class="note">'+(next?hpEsc(next):'—')+'</span>')+'</span></div>';}).join('')+'</div><p class="note">「개설 후 설정」 기능은 담당자가 연결해 드립니다. 「준비 중」 기능은 제공 전까지 요금을 받지 않습니다.</p></section>';
    root.innerHTML=h;}
  async function loadManage(){try{var o=await hpRpc('homepage_site_operations',{p_slug:SLUG});var mg=await hpRpc('homepage_site_manage',{p_slug:SLUG});await aiStatus();setTitle(o.display_name);renderManage(o,mg);var stage=root.querySelector('[data-my-section="stage"]');if(stage)stage.insertAdjacentHTML('afterend',renderAi(AI));}catch(e){fail(e);}}

  function setTitle(n){var t=document.getElementById('siteName');if(t&&n)t.textContent=n;}
  function reload(){return VIEW==='manage'?loadManage():loadMaterials();}

  root.addEventListener('submit',async function(e){var f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();var kind=f.getAttribute('data-form'),st=f.querySelector('.status'),btn=e.submitter||f.querySelector('button[type=submit]');if(btn)btn.disabled=true;say(st,'저장 중입니다.',true);
    try{if(kind==='basic')await hpRpc('homepage_site_owner_update',{p_slug:SLUG,p:{headline:f.headline.value,intro:f.intro.value,phone:f.phone.value,address:f.address.value,hours:f.hours.value,links:linesToLinks(f.links.value)}});
      else if(kind==='brief'){var submit=btn&&btn.getAttribute('data-submit')==='1';await hpRpc('homepage_materials_save',{p_slug:SLUG,p:briefPayload(f),p_submit:submit});}
      else if(kind==='post')await hpRpc('homepage_post_save',{p_slug:SLUG,p_id:null,p_title:f.title.value,p_body:f.body.value});
      else if(kind==='event')await hpRpc('homepage_event_save',{p_slug:SLUG,p_id:null,p:{title:f.title.value,event_date:f.event_date.value,event_time:f.event_time.value,place:f.place.value}});
      else if(kind==='change')await hpRpc('homepage_change_request_add',{p_slug:SLUG,p_title:f.title.value,p_body:f.body.value});
      else if(kind==='cancel'){if(!f.agree.checked||!window.confirm('정말 해지를 신청할까요? 홈페이지 공개가 바로 멈춥니다.')){if(btn)btn.disabled=false;say(st,'해지 신청을 취소했습니다.',true);return;}await hpRpc('homepage_owner_cancel_request',{p_slug:SLUG,p_reason:f.reason.value});}
      await reload();if(kind==='brief'){aiRefresh();}var again=root.querySelector('form[data-form="'+kind+'"] .status');say(again,kind==='brief'&&btn&&btn.getAttribute('data-submit')==='1'?'자료를 제출했습니다. 담당자가 확인 후 연락드립니다.':(kind==='change'?'수정 요청을 보냈습니다.':(kind==='cancel'?'해지 신청을 접수했습니다.':'저장했습니다.')),true);}
    catch(err){if(btn)btn.disabled=false;say(st,err.message);}});
  root.addEventListener('change',async function(e){var inp=e.target.closest('input[data-up]');if(!inp||!inp.files||!inp.files.length)return;var kind=inp.getAttribute('data-up'),st=root.querySelector('[data-photo-status]')||inp.closest('form')&&inp.closest('form').querySelector('.status');inp.disabled=true;say(st,'올리는 중입니다.',true);
    try{if(kind==='logo'){var type=inp.files[0].type==='image/png'?'image/png':'image/jpeg',name=SLUG+'/logo-'+rid()+(type==='image/png'?'.png':'.jpg');await storageCall('POST',name,await shrink(inp.files[0],type),type);
        var old=M&&M.brief&&M.brief.logo_path;var p=Object.assign({},M.brief||{},{logo_path:name});await hpRpc('homepage_materials_save',{p_slug:SLUG,p:p,p_submit:false});if(old&&old!==name)await storageCall('DELETE',old);}
      else{for(var i=0;i<inp.files.length;i++){var nm=SLUG+'/'+rid()+'.jpg';await storageCall('POST',nm,await shrink(inp.files[i]));
        try{var r=await hpRpc('homepage_media_add',{p_slug:SLUG,p_kind:kind,p_path:nm,p_caption:null});if(r.replaced_path)await storageCall('DELETE',r.replaced_path);}catch(err){await storageCall('DELETE',nm);throw err;}}}
      await reload();say(root.querySelector('[data-photo-status]'),'올렸습니다.',true);}catch(err){inp.disabled=false;say(st,err.message);}});
  root.addEventListener('click',async function(e){var a=e.target.closest('[data-ai-run],[data-ai-revert]');if(!a)return;a.disabled=true;
    try{if(a.hasAttribute('data-ai-run'))await aiRefresh();else{if(!window.confirm('직전 AI 글로 되돌릴까요?')){a.disabled=false;return;}await hpRpc('homepage_ai_revert',{p_slug:SLUG});await reload();say(root.querySelector('[data-ai-status]'),'되돌렸습니다.',true);}}
    catch(err){say(root.querySelector('[data-ai-status]'),err.message);}finally{var again=root.querySelector('[data-ai-run]');if(again)again.disabled=false;}});
  root.addEventListener('click',async function(e){var b=e.target.closest('[data-del-media],[data-del-post],[data-del-event]');if(!b)return;if(!window.confirm('삭제할까요?'))return;b.disabled=true;
    try{if(b.hasAttribute('data-del-media')){var r=await hpRpc('homepage_media_delete',{p_id:b.getAttribute('data-del-media')});if(r.path)await storageCall('DELETE',r.path);}
      else if(b.hasAttribute('data-del-post'))await hpRpc('homepage_post_delete',{p_id:b.getAttribute('data-del-post')});
      else await hpRpc('homepage_event_delete',{p_id:b.getAttribute('data-del-event')});await reload();}catch(err){b.disabled=false;alert(err.message);}});

  if(VIEW==='list')list();else reload();
})();`;
}

export function homepageOwnerMypageHtml({ slug = '', view = 'list', clientHelpers = '' } = {}) {
  const safeSlug = SLUG.test(slug) ? slug : '';
  const v = safeSlug ? (view === 'manage' ? 'manage' : 'materials') : 'list';
  const title = v === 'list' ? '내 홈페이지' : (v === 'manage' ? '운영관리' : '자료등록');
  const tabs = safeSlug ? `<nav class="my-tabs" aria-label="사이트 관리 메뉴">
    <a href="/homepage/my/${safeSlug}/materials"${v === 'materials' ? ' aria-current="page"' : ''} data-my-tab="materials">자료등록<small>정보·사진·로고·원고</small></a>
    <a href="/homepage/my/${safeSlug}/manage"${v === 'manage' ? ' aria-current="page"' : ''} data-my-tab="manage">운영관리<small>제작 진행·소식·수정 요청</small></a>
  </nav>` : '';
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)} | 에코디 홈페이지 구독</title><meta name="robots" content="noindex,nofollow">
<style>${CSS}</style>
</head>
<body data-ekodi-stats="off">
<header><a href="/homepage">에코디 홈페이지 구독</a><a href="/homepage/my" class="note">내 홈페이지 목록</a></header>
<main data-homepage-owner-mypage="${HOMEPAGE_OWNER_MYPAGE_VERSION}" data-view="${v}"${safeSlug ? ` data-slug="${safeSlug}"` : ''}>
  <p class="note">${safeSlug ? `<a href="https://ekodi.kr/${safeSlug}" target="_blank" rel="noopener">ekodi.kr/${safeSlug}</a>` : '사이트별 자료등록 · 운영관리'}</p>
  <h1 id="siteName">${esc(title)}</h1>
  ${tabs}
  <div id="myRoot" aria-live="polite"><p class="note">불러오는 중입니다.</p></div>
</main>
<script>${clientScript({ slug: safeSlug, view: v, clientHelpers })}</script>
</body>
</html>`;
}

export function homepageOwnerMypageResponse({ slug = '', view = 'list', head = false, clientHelpers = '' } = {}) {
  return new Response(head ? null : homepageOwnerMypageHtml({ slug, view, clientHelpers }), {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'x-robots-tag': 'noindex, nofollow',
      'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; img-src 'self' data: https://renzehysxirjilvdxacv.supabase.co; form-action 'self'; frame-ancestors 'none'; base-uri 'self'",
      'x-ekodi-route': 'ekodibiz-homepage-owner-mypage',
    },
  });
}
