// EKODI-PILLARS-001 (2026-12-05): ekodi.kr/pillars — 4기둥 사역지표 대시보드.
// The governing principle: whether EKODI is doing well is judged by four pillars (에클레시아·코이노니아·
// 디아스포라·희년), each broken down into measurable indicators per site. Only aggregate, anonymous data
// is shown. Today the one connected source is the public footer visit summary (already public on every
// site footer); every other indicator is listed honestly as "연결 예정" until its data source exists.
export const PILLARS_ROUTE='pillars';
const PREFIX='/pillars';
export const PILLARS_VERSION='2026-12-05.v1';
const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// Draft mapping (owner may revise). sitePath values are registered footer-traffic prefixes.
export const PILLARS=Object.freeze([
  Object.freeze({id:'ecclesia',name:'에클레시아',meaning:'예배와 말씀 — 부름받은 공동체',
    sites:Object.freeze([['ekodichurch','에코디교회'],['bible','성경'],['qtin','큐티인'],['mokpo-presbytery','목포노회']]),
    planned:Object.freeze(['주일모임 참여(집계)','매일묵상 이용(집계)','예배 영상 시청(집계)'])}),
  Object.freeze({id:'koinonia',name:'코이노니아',meaning:'교제와 나눔 — 지역과 함께하는 공동체',
    sites:Object.freeze([['community','커뮤니티'],['cgma','청계면상인회'],['cheonggye','청계'],['singles','에코디 동행']]),
    planned:Object.freeze(['상인회·주민 행사 참여(집계)','교육 참여(모두의 AI 함께 써보기)','동행 모임 개설 수'])}),
  Object.freeze({id:'diaspora',name:'디아스포라',meaning:'흩어져 섬김 — 경계를 넘는 선교와 연결',
    sites:Object.freeze([['mission','에코디선교회'],['ai','모두의 AI·통역'],['trade','무역'],['live','라이브']]),
    planned:Object.freeze(['통역 이용 세션(집계)','다국어 방송 시청(집계)','해외 협력 건수'])}),
  Object.freeze({id:'jubilee',name:'희년',meaning:'회복과 공의 — 함께 사는 경제',
    sites:Object.freeze([['jubilee','희년세상협동조합'],['open','열린유통협동조합'],['funding','펀딩'],['support','지원사업']]),
    planned:Object.freeze(['지원사업 연결 건수','펀딩 참여(집계)','협동조합 조합원 수(집계)'])}),
]);

export function isPillarsPath(pathname=''){return pathname===PREFIX||pathname.startsWith(PREFIX+'/')}
function headers(type,extra={}){return{'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-ekodi-route':PILLARS_ROUTE,'cache-control':'public, max-age=300',...extra}}

export function pillarsHtml(){
  const cards=PILLARS.map(p=>`<section class="pl-card" data-pillar="${esc(p.id)}" aria-labelledby="pl-${esc(p.id)}">
<h2 id="pl-${esc(p.id)}">${esc(p.name)} <span>${esc(p.meaning)}</span></h2>
<p class="pl-total" data-total="${esc(p.id)}">최근 30일 방문 합계: 불러오는 중…</p>
<div class="pl-table"><table><thead><tr><th scope="col">사이트</th><th scope="col">최근 7일</th><th scope="col">최근 30일</th></tr></thead><tbody>${p.sites.map(([path,label])=>`<tr data-site="${esc(path)}"><th scope="row"><a href="/${esc(path)}">${esc(label)}</a></th><td data-k="last7Days">…</td><td data-k="last30Days">…</td></tr>`).join('')}</tbody></table></div>
<h3>연결 예정 지표</h3><ul class="pl-list">${p.planned.map(x=>`<li>${esc(x)} <span class="pl-pending">연결 예정</span></li>`).join('')}</ul>
</section>`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>에코디 4기둥 지표 — 에클레시아·코이노니아·디아스포라·희년</title>
<meta name="description" content="에코디가 잘 되고 있는지를 네 기둥(에클레시아·코이노니아·디아스포라·희년)의 측정 지표로 보여 줍니다. 익명 집계만 사용합니다.">
<link rel="canonical" href="https://ekodi.kr/pillars"><link rel="stylesheet" href="${PREFIX}/app.css">
</head><body><main class="pl-wrap" id="pillarsDashboard" data-pillars-version="${PILLARS_VERSION}">
<header class="pl-head"><p class="pl-kicker">EKODI · 4기둥 사역지표</p><h1>에코디는 잘 가고 있는가</h1>
<p class="pl-lead">에코디의 대원칙인 네 기둥으로 사이트와 사역을 살핍니다. 지금은 각 사이트의 익명 방문 집계를 연결했고, 나머지 지표는 데이터가 준비되는 대로 연결합니다.</p>
<p class="pl-note">기준: 브라우저 익명 일일 세션(UTC) · 5 미만은 개인 보호를 위해 가려 표시하고 합계에서 제외 · 실제 사람 수나 페이지뷰가 아닙니다.</p></header>
<div class="pl-grid">${cards}</div>
<p class="pl-foot">지표 정의 ${PILLARS_VERSION} · 사이트 배치는 초안이며 운영 원칙에 따라 조정됩니다.</p>
</main><script src="${PREFIX}/app.js" defer></script></body></html>`;
}

export const PILLARS_JS=`(()=>{const rows=[...document.querySelectorAll('[data-site]')];const totals={};
const load=path=>fetch('/api/telemetry/public-summary?site_path='+encodeURIComponent(path),{credentials:'omit',cache:'default'}).then(r=>r.ok?r.json():null).catch(()=>null);
const num=c=>c&&!c.suppressed?Number(String(c.label).replace(/[^0-9]/g,''))||0:0;
Promise.all(rows.map(async row=>{const d=await load(row.dataset.site);const pillar=row.closest('[data-pillar]').dataset.pillar;totals[pillar]=totals[pillar]||{sum:0,hidden:0,missing:0};
for(const k of ['last7Days','last30Days']){const cell=row.querySelector('[data-k="'+k+'"]');cell.textContent=d&&d.status==='ready'&&d[k]?d[k].label:'집계 없음'}
if(!d||d.status!=='ready')totals[pillar].missing++;else if(d.last30Days&&d.last30Days.suppressed)totals[pillar].hidden++;else totals[pillar].sum+=num(d.last30Days)}))
.then(()=>{for(const el of document.querySelectorAll('[data-total]')){const t=totals[el.dataset.total]||{sum:0,hidden:0,missing:0};el.textContent='최근 30일 방문 합계: '+t.sum.toLocaleString('ko-KR')+(t.hidden?' (5 미만 '+t.hidden+'곳 제외)':'')+(t.missing?' · 집계 없음 '+t.missing+'곳':'')}});})();`;

export const PILLARS_CSS=`.pl-wrap{max-width:1080px;margin:0 auto;padding:18px 16px 48px;color:#1f2937;font-family:system-ui,-apple-system,"Malgun Gothic","Apple SD Gothic Neo",sans-serif;line-height:1.6;text-align:left}
.pl-kicker{margin:0;color:#7c3aed;font-weight:700;font-size:.9rem}.pl-head h1{margin:.2em 0;font-size:1.7rem}.pl-lead{margin:.3em 0}.pl-note,.pl-foot{color:#6b7280;font-size:.85rem}
.pl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin-top:12px}
.pl-card{background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:16px}
.pl-card h2{margin:0;font-size:1.25rem}.pl-card h2 span{display:block;font-size:.9rem;color:#6b7280;font-weight:500}.pl-card h3{font-size:.95rem;margin:1em 0 .3em}
.pl-total{font-weight:700;color:#4c1d95;background:#f5f3ff;border-radius:8px;padding:6px 10px}
.pl-table{overflow-x:auto}.pl-table table{width:100%;border-collapse:collapse;font-size:.92rem}.pl-table th,.pl-table td{border-top:1px solid #e5e7eb;padding:6px 4px;text-align:left}.pl-table thead th{border-top:0;color:#6b7280;font-weight:600}
.pl-table a{color:#1d4ed8;text-decoration:none}.pl-list{margin:.2em 0;padding-left:1.2em}.pl-pending{font-size:.75rem;color:#92400e;background:#fef3c7;border-radius:999px;padding:1px 8px;white-space:nowrap}
@media (max-width:640px){.pl-head h1{font-size:1.4rem}}`;

export async function routePillars(request){
  const url=new URL(request.url);if(!isPillarsPath(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
  const head=request.method==='HEAD',path=url.pathname.replace(/\/+$/,'')||PREFIX;
  if(path===PREFIX+'/app.css')return new Response(head?null:PILLARS_CSS,{headers:headers('text/css; charset=utf-8')});
  if(path===PREFIX+'/app.js')return new Response(head?null:PILLARS_JS,{headers:headers('text/javascript; charset=utf-8')});
  if(path!==PREFIX)return Response.redirect(new URL(PREFIX,url).toString(),302);
  return new Response(head?null:pillarsHtml(),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP})});
}
