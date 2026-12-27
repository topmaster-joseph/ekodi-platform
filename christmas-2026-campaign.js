// Single shared presentation, no duplicated event or message records.
import {christmasScene} from './mission-christmas-2026-scenes.js';
const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const CHRISTMAS_HERO='/mission/assets/christmas-2026-hero.jpg';
export const CHRISTMAS_CAMPAIGN_CSS='/mission/assets/christmas-2026-campaign.css?v=28';
export const CHRISTMAS_MESSAGE_JS='/mission/assets/christmas-2026-messages.js?v=1';
const siteName=site=>site==='church'?'church':'mission';
export function christmasDetailPath(site,english=false){return '/'+siteName(site)+'/christmas/2026'+(english?'?lang=en':'')}
// The auth page drops URL fragments, so the panel to reopen travels as ?open=apply.
export function christmasLoginPath(site,english=false){const d=christmasDetailPath(site,english);return '/auth/?site='+siteName(site)+'&return_to='+encodeURIComponent('https://ekodi.kr'+d+(d.includes('?')?'&':'?')+'open=apply')}
export function renderChristmasCampaign(english,{site='mission',embedded=false,overview=true}={}){
 const t=(ko,en)=>escapeHtml(english?en:ko),detail=christmasDetailPath(site,english);
 const href=anchor=>(embedded?detail:'')+'#'+anchor;
 const cards=[
 ['outreach','mascot','거리홍보활동','Street outreach','12월 18~24일','Dec 18–24','10:00~12:00 · 14:00~16:00','10 am–12 pm · 2–4 pm','회차별 최대 5명','5 per session'],
 ['event-guide','worship','성탄기념예배','Christmas worship','12월 25일 11:00','Dec 25 · 11 am','에코디교회','EKODI Church','무료','Free'],
 ['event-guide','table','성탄 식탁나눔','Christmas open table','12월 25일 15:00~17:00','Dec 25 · 3–5 pm','함께 나누는 식탁','Everyone welcome','무료 · 50명','Free · 50 people']];
 const languages=embedded?'<div class="christmas-campaign-language" aria-label="Language"><a href="'+escapeHtml('/'+siteName(site))+'"'+(!english?' aria-current="true"':'')+'>한국어</a><a href="'+escapeHtml('/'+siteName(site)+'?lang=en')+'"'+(english?' aria-current="true"':'')+'>English</a></div>':'';
 return '<section class="christmas-campaign" data-christmas-campaign data-campaign-site="'+siteName(site)+'" lang="'+(english?'en':'ko')+'">'+languages+'<div class="christmas-campaign-hero"><img class="christmas-hero-art" src="'+CHRISTMAS_HERO+'" width="878" height="332" alt="" fetchpriority="high" decoding="async"><div class="christmas-hero-copy"><p class="christmas-kicker">CHRISTMAS 2026 · OPEN TABLE</p><'+(embedded?'h2':'h1')+'>'+t('우리에게 오신 예수님, 함께 나누는 성탄의 식탁','Jesus Came to Us: A Christmas Table We Share')+'</'+(embedded?'h2':'h1')+'><p>'+t('누구나 환대받는 성탄의 식탁으로 초대합니다.','Everyone is welcome at the table.')+'</p><div class="christmas-hero-actions"><a class="christmas-cta primary" href="'+escapeHtml(href('apply'))+'">'+t('참여 신청하기','Register to participate')+'</a><a class="christmas-cta secondary" href="'+escapeHtml(embedded?christmasLoginPath(site,english):'#apply')+'">'+t('내 신청현황','My registrations')+'</a></div></div></div>'+(overview?'<div class="christmas-overview christmas-campaign-overview">'+cards.map(([anchor,kind,ko,en,dateKo,dateEn,timeKo,timeEn,capKo,capEn])=>'<a class="christmas-campaign-card" data-campaign-activity="'+kind+'" href="'+escapeHtml(href(anchor))+'">'+christmasScene(kind).replace('data-christmas-scene=','data-campaign-image=')+'<div><strong>'+t(ko,en)+'</strong><span>'+t(dateKo,dateEn)+'</span><span>'+t(timeKo,timeEn)+'</span><small>'+t(capKo,capEn)+'</small></div></a>').join('')+'</div>':'')+'</section>';
}
export function christmasMessageBoard(english,{moderation=true}={}){
 const t=(ko,en)=>escapeHtml(english?en:ko);
 return '<section class="christmas-message-board" id="christmas-messages" data-christmas-messages data-christmas-locale="'+(english?'en':'ko')+'" aria-labelledby="christmas-message-title"><p class="eyebrow">CHRISTMAS · OPEN TABLE</p><h2 id="christmas-message-title">'+t('성탄 격려 · 기념 메시지','Christmas Greetings & Encouragement')+'</h2><p class="christmas-message-intro">'+t('교회와 선교회가 함께 나누는 성탄의 마음','One shared space for EKODI Church & Mission')+'</p><form data-message-form class="christmas-message-form"><label>'+t('닉네임 (선택)','Nickname (optional)')+'<input name="nickname" maxlength="24" autocomplete="off"></label><label>'+t('성탄의 마음을 나눠주세요','Share your Christmas message')+'<textarea name="message" maxlength="300" rows="3" required></textarea></label><label class="christmas-honeypot" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label><label class="check-row"><input name="publicConsent" type="checkbox" required><span>'+t('메시지와 닉네임이 양쪽 홈페이지에 공개되는 데 동의합니다.','I consent to sharing my message and nickname publicly on both sites.')+'</span></label><p class="christmas-privacy-note">'+t('연락처·이메일 등 개인정보는 입력하지 마세요. 메시지는 관리자 확인 후 공개됩니다.','Do not include private contact information. Messages are published after moderation.')+'</p><button class="button primary" type="submit" disabled>'+t('메시지 등록','Send greeting')+'</button><p data-message-status role="status" aria-live="polite"></p></form><div data-message-list class="christmas-message-list" aria-live="polite"></div>'+(moderation?'<details data-message-admin hidden><summary>'+t('메시지 관리','Manage greetings')+'</summary><div data-message-queue></div></details>':'')+'</section>';
}

/** Compact entry link only: the native site hero stays the homepage main image. */
export function renderChristmasLink(english,{site='mission'}={}){
 const t=(ko,en)=>escapeHtml(english?en:ko);
 return '<aside class="christmas-campaign-link" data-christmas-link data-campaign-site="'+siteName(site)+'" lang="'+(english?'en':'ko')+'"><a href="'+escapeHtml(christmasDetailPath(site,english))+'"><span class="christmas-link-kicker">CHRISTMAS 2026</span><strong>'+t('성탄행사 안내 · 참여 신청','Christmas 2026 events & registration')+'</strong><span class="christmas-link-meta">'+t('거리홍보 12.18~24 · 성탄예배·식탁나눔 12.25','Outreach Dec 18–24 · Worship & open table Dec 25')+'</span><span class="christmas-link-go" aria-hidden="true">→</span></a></aside>';
}
/** Sites whose homepage shows only the entry link (full campaign lives on /{site}/christmas/2026). */
export const CHRISTMAS_LINK_ONLY_SITES=new Set(['mission']);
/** 2026-12-27 소유자 지시: 행사 날짜가 지나면 지난 행사이므로 첫 화면에서 저절로 내린다(행사 페이지와 기록은 그대로 남는다). */
export const CHRISTMAS_HOMEPAGE_ENDS_AT=Date.parse('2026-12-26T00:00:00+09:00');
/** Exact root pages only; preserve original site header, content, footer and source ownership. */
export async function projectChristmasHomepage(response,request,site,now=Date.now()){
 if(now>=CHRISTMAS_HOMEPAGE_ENDS_AT)return response;
 if(request.method!=='GET'||response.status!==200||!String(response.headers.get('content-type')||'').includes('text/html'))return response;
 const path=new URL(request.url).pathname.replace(/\/$/,'');
 if(path!=='/'+siteName(site))return response;
 const html=await response.text();
 const headers=new Headers(response.headers);for(const key of ['content-length','content-encoding','etag'])headers.delete(key);
 if(!/<main\b[^>]*>/i.test(html)||!/<\/main\s*>/i.test(html)||!/<\/head\s*>/i.test(html)||html.includes('data-christmas-campaign')||html.includes('data-christmas-link'))return new Response(html,{status:response.status,statusText:response.statusText,headers});
 const english=['en','en-us','en-gb'].includes(String(new URL(request.url).searchParams.get('lang')||'').toLowerCase());
 if(CHRISTMAS_LINK_ONLY_SITES.has(siteName(site))){
  const linked=html.replace(/<\/head\s*>/i,'<link rel="stylesheet" href="'+CHRISTMAS_CAMPAIGN_CSS+'"></head>').replace(/<main\b[^>]*>/i,m=>m+renderChristmasLink(english,{site}));
  headers.set('cache-control','no-store');headers.set('x-ekodi-christmas-campaign','2026-link');
  return new Response(linked,{status:response.status,statusText:response.statusText,headers});
 }
 const head='<link rel="stylesheet" href="'+CHRISTMAS_CAMPAIGN_CSS+'"><script defer src="'+CHRISTMAS_MESSAGE_JS+'"></script>';
 const out=html.replace(/<\/head\s*>/i,head+'</head>').replace(/<main\b[^>]*>/i,m=>m+renderChristmasCampaign(english,{site,embedded:true})).replace(/<\/main\s*>/i,christmasMessageBoard(english,{moderation:false})+'</main>');
 headers.set('cache-control','no-store');headers.set('x-ekodi-christmas-campaign','2026-shared');
 return new Response(out,{status:response.status,statusText:response.statusText,headers});
}
