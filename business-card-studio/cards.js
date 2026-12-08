/* EKODI Business Card Studio — print production; '내 시안에 저장' writes only the signed-in member's own RLS-scoped library row */
'use strict';
(function(){
const $=id=>document.getElementById(id);
const STORE={
  bbq:{title:'비비큐 무안청계점',kind:'store',name:'박은희',phone:'061 453 8295',bank:'신한 110 248 100718',url:'https://ekodi.kr/bbqcg'},
  pizza:{title:'피자마루 목포대점',kind:'store',name:'박은희',phone:'061 453 8295',bank:'신한 110 248 100718',url:'https://ekodi.kr/pizzamaru'},
  combo:{title:'비비큐 무안청계점 · 피자마루 목포대점',kind:'store',combo:true,name:'박은희',phone:'061 453 8295',bank:'신한 110 248 100718',url:'https://ekodi.kr/bbqcg',url2:'https://ekodi.kr/pizzamaru'},
  church:{title:'에코디교회',kind:'church',name:'정찬균',role:'담임목사',phone:'010 3501 8542',tagline:'말씀으로 삶을 읽고 함께 살아내는 공동체',worship:'주일예배 · 매주 일요일 오전 11시',prayer:'심야기도회 · 일~목 밤 11시 30분',address:'전남 무안군 청계면 백련동1길 17-4, 1층',url:'https://ekodi.kr/ekodichurch/',
    msgTitle:'당신은 하나님께 사랑받는 사람입니다',verse:'하나님이 세상을 이처럼 사랑하사 독생자를 주셨으니 / 이는 저를 믿는 자마다 멸망치 않고 / 영생을 얻게 하려 하심이니라',verseRef:'요한복음 3:16 (개역한글)',invite:'예수님을 만나는 기쁨, 에코디교회에서 함께 나눠요'},
  cgma:{title:'청계면상인회',kind:'association',back:'ekodibiz',name:'정찬균',role:'회장',phone:'010 3501 8542',business:'비비큐치킨&피자마루',email:'cgma4989@gmail.com',bank:'신한 100 037 318876',url:'http://cgma.or.kr',
    backTitle:'에코디비즈',backLine:'프로그램 개발 · 홈페이지 · 쇼핑몰 · 태양광 / 컨설팅 · 무역 · 도서출판 · AI 마케팅',backRole:'대표',backEmail:'ekodibiz@gmail.com',backUrl:'https://ekodibiz.kr',backBank:'케이뱅크 700 151 290001'},
  cgmajk:{title:'청계면상인회',kind:'association',back:'gallery',name:'정경탁',role:'기획팀장',phone:'010 6659 0691',business:'무안하다 미술관',email:'cgma4989@gmail.com',bank:'신한 100 037 318876',url:'http://cgma.or.kr',
    backTitle:'무안하다 미술관',backLine:'전시기획자',backRole:'대표',backEmail:'',backUrl:''}
};
const MISSION={title:'에코디선교회',name:'정찬균',phone:'010 3501 8542',bank:'국민 782301-01-666597',url:'https://ekodi.kr/mission'};
const VENDORS=[
  {id:'adsland',name:'애즈랜드',product:'일반명함 (무광코팅 아트지 250g)',url:'https://www.adsland.com/',minQty:500,qtys:[500,1000],price:'장당 18원~',lead:'당일 출고 상품 운영',method:'옵셋',tags:['최저 단가','대량'],source:'adsland.com 메인 표기'},
  {id:'swadpia',name:'성원애드피아',product:'일반지명함 (스노우 250·300g, 양면 컬러)',url:'https://www.swadpia.co.kr/goods/goods_intro_new/GNC',minQty:500,qtys:[500,1000],price:'2,970원~',lead:'결제·교정 후 1~2일',method:'옵셋',tags:['대량','후가공 다양'],source:'swadpia.co.kr 일반지명함 안내'},
  {id:'swadpiaPremium',name:'성원애드피아',product:'고급지명함 (반누보 등 수입지 12종)',url:'https://www.swadpia.co.kr/goods/goods_intro_new/GNC',minQty:100,qtys:[100,200,500],price:'11,000원~',lead:'결제·교정 후 1~2일 (후가공 시 추가)',method:'옵셋·UV',tags:['고급 용지'],source:'swadpia.co.kr 고급지명함 안내'},
  {id:'redprinting',name:'레드프린팅',product:'고급지 명함 (디지털 인쇄)',url:'https://www.redprinting.co.kr/ko/product/item/BC/BCSPDFT',minQty:100,qtys:[100,200,300,500],price:'100장 7,600원~',lead:'주문 다음 영업일 출고 예정',method:'디지털',tags:['소량','빠른 출고'],source:'redprinting.co.kr 상품 페이지'},
  {id:'ohprintme',name:'오프린트미',product:'베이직 명함',url:'https://www.ohprint.me/',minQty:50,qtys:[50,100,200],price:'10,300원~',lead:'주문 즉시 제작 (확인필요)',method:'디지털',tags:['초소량','앱 주문'],source:'ohprint.me 메인 표기'}
];
let vendorId='adsland', comboQrData='', comboQrSource='';
let active='bbq', qrData='', qrSource='', missionQrData='', missionQrSource='', renderSerial=0;
const isStore=()=>STORE[active].kind==='store';
const backQrUrl=()=>isStore()?MISSION.url:(STORE[active].back==='ekodibiz'?STORE[active].backUrl:'');
const enc=s=>String(s===null||s===undefined?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const input=(key,label,value)=>'<label for="field-'+key+'">'+label+'<input id="field-'+key+'" data-field="'+key+'" value="'+enc(value)+'" maxlength="120" spellcheck="false"></label>';
function setStatus(msg,error){$('status').textContent=msg;$('status').style.color=error?'#a22d2d':'#40634d';}
function validUrl(s){try{const u=new URL(String(s));return ['http:','https:'].includes(u.protocol)&&!!u.hostname&&!u.username&&!u.password&&u.href.length<=500}catch{return false}}
function validated(){const c=STORE[active];if(c.kind==='church'){for(const k of ['title','name','phone','worship','address','msgTitle','verse','verseRef'])if(!String(c[k]||'').trim())return '필수 정보에 빈 값이 있습니다.';if(!validUrl(c.url))return '교회 홈페이지(QR) 주소를 확인하세요.';return '';}if(c.combo&&!validUrl(c.url2))return '피자마루 QR 목적지 주소를 확인하세요.';if(!c.title.trim()||!c.name.trim()||!c.phone.trim()||!c.bank.trim())return '필수 정보에 빈 값이 있습니다'+(!c.phone.trim()?' (전화번호 입력 필요)':'')+'.';if(!validUrl(c.url))return 'QR 목적지 주소를 올바른 http(s) URL로 입력하세요.';if(isStore()&&(!validUrl(MISSION.url)||!MISSION.bank.trim()))return '선교회 홈페이지 주소와 후원계좌를 확인하세요.';if(!isStore()&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email))return '전자우편 주소를 확인하세요.';if(!isStore()&&!String(c.backTitle||'').trim())return '뒷면 상호를 입력하세요.';if(c.back==='ekodibiz'&&!validUrl(c.backUrl))return '에코디비즈 홈페이지(QR) 주소를 확인하세요.';if(c.back==='ekodibiz'&&!String(c.backBank||'').trim())return '에코디비즈 입금계좌를 입력하세요.';return '';}
function fields(){const c=STORE[active], store=c.kind==='store';const f=[];
if(c.kind==='church'){f.push(input('title','교회 이름',c.title));f.push(input('tagline','교회 소개 문구',c.tagline));f.push(input('role','직분',c.role));f.push(input('name','성명',c.name));f.push(input('phone','전화번호',c.phone));f.push(input('worship','예배 안내',c.worship));f.push(input('prayer','기도회 안내 (선택)',c.prayer));f.push(input('address','주소',c.address));f.push(input('url','교회 홈페이지 (QR 목적지)',c.url));
f.push('<hr style="border:0;border-top:1px solid #dfebe1;width:100%;margin:6px 0"><strong style="font-size:12px">뒷면 · 전도 메시지</strong>');f.push(input('msgTitle','제목',c.msgTitle));f.push(input('verse','성경 말씀 (" / "로 줄바꿈)',c.verse));f.push(input('verseRef','말씀 출처',c.verseRef));f.push(input('invite','초대 문구',c.invite));}
else{
f.push(input('title','상호 / 단체명',c.title));
f.push(input('name','성명',c.name));
if(!store)f.push(input('role','직함',c.role));
f.push(input('phone','전화번호',c.phone));
if(!store){f.push(input('business','전화번호 옆 소속 상호',c.business));f.push(input('email','전자우편',c.email));}
f.push(input('bank',store?'매장 계좌번호':'회비계좌',c.bank));
f.push(input('url',c.combo?'비비큐 QR 목적지 URL':'QR 목적지 URL (명함에는 표시하지 않음)',c.url));if(c.combo)f.push(input('url2','피자마루 QR 목적지 URL',c.url2));
if(store){f.push('<hr style="border:0;border-top:1px solid #dfebe1;width:100%;margin:6px 0"><strong style="font-size:12px">공통 뒷면 · 에코디선교회</strong>');f.push(input('mission.name','대표 성명',MISSION.name));f.push(input('mission.phone','대표 전화번호',MISSION.phone));f.push(input('mission.bank','선교회 후원계좌',MISSION.bank));f.push(input('mission.url','선교회 홈페이지 (QR 목적지)',MISSION.url));}
if(!store){f.push('<hr style="border:0;border-top:1px solid #dfebe1;width:100%;margin:6px 0"><strong style="font-size:12px">뒷면 · 소속 사업장</strong>');f.push(input('backTitle','뒷면 상호',c.backTitle));f.push(input('backLine','뒷면 소개 문구 (선택, " / "로 두 줄)',c.backLine));f.push(input('backRole','뒷면 직함',c.backRole));f.push(input('backEmail','뒷면 전자우편 (선택)',c.backEmail));f.push(input('backUrl',c.back==='ekodibiz'?'뒷면 홈페이지 (QR 목적지)':'뒷면 홈페이지 (선택)',c.backUrl));if(c.back==='ekodibiz')f.push(input('backBank','뒷면 입금계좌',c.backBank));}
}
$('details').innerHTML=f.join('');
$('details').querySelectorAll('[data-field]').forEach(field=>field.addEventListener('input',()=>{
  if(field.dataset.field.startsWith('mission.'))MISSION[field.dataset.field.split('.')[1]]=field.value;else c[field.dataset.field]=field.value;
  $('approve').checked=false;updateActions();scheduleRender();
}));}
function head(){const c=STORE[active];$('cardHeading').textContent=isStore()||c.kind==='church'?c.title+(c.kind==='church'?' · 전도용':''):c.title+' · '+c.name+' '+c.role;$('cardNote').textContent=c.kind==='church'?'교회 앞면 · 전도 메시지 뒷면':isStore()?'매장 앞면 · 에코디선교회 뒷면':'상인회 소속 앞면 · '+(c.backTitle||'사업장')+' 뒷면';document.querySelectorAll('[data-card]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.card===active)));}
function openSvg(){return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="940" height="540" viewBox="0 0 940 540" role="img"><defs><linearGradient id="sun" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fffef8"/><stop offset=".75" stop-color="#f4f0da"/><stop offset="1" stop-color="#eedb9f"/></linearGradient><linearGradient id="burgundy" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#730f21"/><stop offset="1" stop-color="#3f0713"/></linearGradient><linearGradient id="pine" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1d613f"/><stop offset="1" stop-color="#103b2c"/></linearGradient></defs>';}
function txt(x,y,s,z=30,color='#26382f',weight=650,extra=''){return '<text x="'+x+'" y="'+y+'" font-family="Noto Sans KR,Malgun Gothic,Apple SD Gothic Neo,sans-serif" font-size="'+z+'" font-weight="'+weight+'" fill="'+color+'" '+extra+'>'+enc(s)+'</text>';}
function rect(x,y,w,h,color,rx=0,attr=''){return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+color+'" '+attr+'/>';}
function circle(cx,cy,r,color,attr=''){return '<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+color+'" '+attr+'/>';}
function path(d,fill,extra=''){return '<path d="'+d+'" fill="'+fill+'" '+extra+'/>';}
function qrArt(x,y,size,data=qrData){let str=rect(x-9,y-9,size+18,size+18,'#ffffff',12,'stroke="#d7e7d8" stroke-width="2"');str+=data?'<image x="'+x+'" y="'+y+'" width="'+size+'" height="'+size+'" href="'+data+'"/>':txt(x+20,y+size/2,'QR 생성 중',21);return str;}
function guides(){return $('guides').checked ? rect(20,20,900,500,'none',0,'stroke="#e9a340" stroke-width="2.5" stroke-dasharray="10 8"')+rect(50,50,840,440,'none',0,'stroke="#21a4cb" stroke-width="2" stroke-dasharray="5 6"'):'';}
function frog(x,y,scale=1,wave=false){let a='<g transform="translate('+x+' '+y+') scale('+scale+')">';
a+=circle(84,69,67,'#84cb79','stroke="#18442c" stroke-width="6"');a+=circle(43,16,25,'#8bd384','stroke="#18442c" stroke-width="5"');a+=circle(125,16,25,'#8bd384','stroke="#18442c" stroke-width="5"');a+=circle(43,18,12,'#fff')+circle(125,18,12,'#fff')+circle(45,18,7,'#172f2e')+circle(126,18,7,'#172f2e');a+=circle(38,82,18,'#ade4a3')+circle(131,82,18,'#ade4a3');a+=path('M69 99 Q84 112 100 99','none','stroke="#24492e" stroke-width="5" stroke-linecap="round"');a+=rect(52,132,66,71,'#fff',14,'stroke="#1a432d" stroke-width="5"');a+=path(wave?'M55 151 L10 111 L-11 125 L46 177':'M55 151 L23 187 L37 201 L65 174','#88cf7d','stroke="#18442c" stroke-width="5"');a+=path('M115 153 L145 180 L127 196 L105 174','#88cf7d','stroke="#18442c" stroke-width="5"');a+=rect(68,200,19,20,'#85cb80',6,'stroke="#1a432d" stroke-width="3"')+rect(91,200,19,20,'#85cb80',6,'stroke="#1a432d" stroke-width="3"');a+=path('M105 5 l18 -9 l24 2 l-4 13 l-38 5z','#ffcf47','stroke="#31502c" stroke-width="4"');return a+'</g>';}
function storeFront(c,pizza){const red=!pizza;let s=openSvg();s+=rect(0,0,940,540,'#fffbf1');s+=rect(0,0,940,187,red?'url(#burgundy)':'url(#pine)');s+=path('M0 165 Q300 215 620 169 T940 165 L940 205 L0 205Z',red?'#f6c16c':'#dc6b4b');s+=path('M0 170 Q290 223 640 175 T940 168 L940 202 L0 202Z','#fffaf0');
s+=red?'<g opacity=".45">'+circle(820,73,93,'#f4a25c')+path('M790 181 Q815 102 835 80 Q865 122 851 173Z','#e35f28')+'</g>':'<g opacity=".2">'+circle(820,90,100,'#f2bd62')+circle(885,75,54,'#e65c40')+'</g>';
s+=txt(64,131,c.title,64,red?'#fff9ee':'#fbf5e8',850);
s+=path('M63 148 Q315 169 570 145','none','stroke="'+(red?'#f1c46d':'#f7ad73')+'" stroke-width="7" stroke-linecap="round"');
s+=txt(70,262,'성명',26,'#8c4d30',750)+txt(223,262,c.name,36,'#242d27',750);
s+=txt(70,336,'전화번호',26,'#8c4d30',750)+txt(223,336,c.phone,36,'#242d27',750);
s+=txt(70,410,'계좌번호',26,'#8c4d30',750)+txt(223,410,c.bank,31,'#242d27',720);
s+=path('M65 286 H646 M65 360 H646','none','stroke="#e8d5c1" stroke-width="2"');
s+=qrArt(708,242,171);s+=txt(794,451,'홈페이지 QR',25,red?'#7c2333':'#176b44',800,'text-anchor="middle"');
s+=path('M0 495 Q300 520 575 480 T940 504 L940 540 L0 540Z',red?'#8c1226':'#146440');s+=path('M0 509 Q330 536 580 494 T940 506','none','stroke="'+(red?'#e5b65b':'#cc725a')+'" stroke-width="12"');
s+='</svg>';return s;}
function comboFront(c){let s=openSvg();s+=rect(0,0,940,540,'#fffbf1');
s+=path('M0 0 H505 L445 187 H0Z','url(#burgundy)');s+=path('M505 0 H940 V187 H445Z','url(#pine)');
s+=path('M0 165 Q300 215 620 169 T940 165 L940 205 L0 205Z','#f2b866');s+=path('M0 170 Q290 223 640 175 T940 168 L940 202 L0 202Z','#fffaf0');
s+='<g opacity=".4">'+circle(392,58,46,'#f4a25c')+'</g><g opacity=".22">'+circle(880,74,62,'#f2bd62')+'</g>';
s+=txt(60,98,'비비큐',62,'#fff9ee',900)+txt(62,145,'무안청계점',32,'#f8e3c4',760);
s+=txt(536,98,'피자마루',62,'#fbf5e8',900)+txt(538,145,'목포대점',32,'#d9ecd9',760);
s+=txt(70,262,'성명',26,'#8c4d30',750)+txt(195,262,c.name,36,'#242d27',750);
s+=txt(70,336,'전화번호',26,'#8c4d30',750)+txt(195,336,c.phone,36,'#242d27',750);
s+=txt(70,410,'계좌번호',26,'#8c4d30',750)+txt(195,410,c.bank,30,'#242d27',720);
s+=path('M65 286 H560 M65 360 H560','none','stroke="#e8d5c1" stroke-width="2"');
s+=qrArt(596,252,116)+txt(654,412,'비비큐 QR',21,'#7c2333',800,'text-anchor="middle"');
s+=qrArt(764,252,116,comboQrData)+txt(822,412,'피자마루 QR',21,'#176b44',800,'text-anchor="middle"');
s+=path('M0 495 Q240 520 470 488 L470 540 L0 540Z','#8c1226')+path('M470 488 Q700 470 940 504 L940 540 L470 540Z','#146440');
s+=path('M0 509 Q330 536 580 494 T940 506','none','stroke="#e5b65b" stroke-width="12"');
s+='</svg>';return s;}
function churchFront(c){let s=openSvg();s+=rect(0,0,940,540,'#fbf8f1');
s+=rect(0,0,940,200,'#1f4f3a');s+=path('M0 182 Q260 228 520 190 T940 186 L940 214 L0 214Z','#e3ae32');s+=path('M0 188 Q260 236 520 198 T940 194 L940 214 L0 214Z','#fbf8f1');
s+='<g opacity=".18">'+circle(840,70,110,'#f6d88d')+'</g>';
s+=rect(70,56,15,74,'#e3ae32',2)+rect(48,78,59,15,'#e3ae32',2);
s+=txt(132,118,c.title,66,'#fbf5e6',900);
s+=c.tagline?txt(134,160,c.tagline,24,'#d7e8dc',650):'';
s+='<text x="66" y="262" font-family="Noto Sans KR,Malgun Gothic,Apple SD Gothic Neo,sans-serif" fill="#1f2f28"><tspan font-size="34" font-weight="820">'+enc((c.role?c.role+' ':'')+c.name)+'</tspan><tspan dx="22" font-size="32" font-weight="740">'+enc(c.phone)+'</tspan></text>';
s+=path('M64 284 H640','none','stroke="#e2d6bd" stroke-width="2"');
s+=txt(66,328,c.worship,26,'#5a3d1e',760);
s+=c.prayer?txt(66,370,c.prayer,26,'#5a3d1e',760):'';
s+=txt(66,(c.prayer?412:370),c.address,22,'#44554a',650);
s+=qrArt(712,250,150);s+=txt(787,440,'교회 홈페이지 QR',20,'#1f4f3a',800,'text-anchor="middle"');
s+=path('M0 490 Q300 515 600 486 T940 498 L940 540 L0 540Z','#1f4f3a');
s+='</svg>';return s;}
function gospelBack(c){let s=openSvg();s+=rect(0,0,940,540,'#fffaf0');
s+='<g opacity=".55">'+circle(470,560,330,'#f8e2a6')+'</g>'+'<g opacity=".7">'+circle(470,560,220,'#f6cf72')+'</g>';
s+=path('M0 470 Q240 430 470 462 T940 452 L940 540 L0 540Z','#bfd7b0','opacity=".85"');s+=path('M0 500 Q260 474 470 498 T940 492 L940 540 L0 540Z','#3e8e57');
s+=rect(462,46,16,58,'#d39a24',2)+rect(442,62,56,14,'#d39a24',2);
s+=txt(470,152,c.msgTitle,42,'#1f4f3a',900,'text-anchor="middle"');
s+=path('M300 176 H640','none','stroke="#e3ae32" stroke-width="4" stroke-linecap="round"');
String(c.verse||'').split(' / ').slice(0,4).forEach((l,i)=>{s+=txt(470,228+i*44,l.trim(),28,'#2d2a24',700,'text-anchor="middle"');});
const n=Math.min(4,String(c.verse||'').split(' / ').length);
s+=txt(470,228+n*44+2,'— '+c.verseRef,21,'#7a5a2a',700,'text-anchor="middle"');
s+=c.invite?rect(250,410,440,46,'#ffffff',23,'opacity=".88" stroke="#e3c77a" stroke-width="2"')+txt(470,441,c.invite,22,'#1f4f3a',800,'text-anchor="middle"'):'';
s+='</svg>';return s;}
function missionBack(){let s=openSvg();s+=rect(0,0,940,540,'url(#sun)');s+=circle(780,170,96,'#f6d88d','opacity=".45"');s+=path('M0 478 Q190 430 380 470 T720 455 T940 462 L940 540 L0 540Z','#bbd7aa');s+=path('M0 500 Q190 468 377 500 T710 486 T940 494 L940 540 L0 540Z','#6b9f76');s+=path('M0 520 Q180 500 379 524 T940 512 L940 540 L0 540Z','#22683b');
s+=circle(178,226,92,'#e2eecb');s+=path('M127 240 Q142 185 177 224 Q212 180 234 243 L209 280 Q180 300 152 277Z','#3e8e57');s+=circle(149,214,14,'#376c47')+circle(208,214,14,'#376c47')+circle(179,197,15,'#477b40');s+=rect(171,135,17,76,'#e3ae32')+rect(145,154,70,16,'#e3ae32');
s+=txt(178,362,'EKODI MISSION',26,'#31734b',750,'text-anchor="middle" letter-spacing="4"');s+=path('M318 96 V440','none','stroke="#779e7f" stroke-width="3"');
s+=txt(346,140,MISSION.title,62,'#184c36',850);
s+=txt(348,186,'복음과 일상을 연결하는 선교공동체',26,'#3c513a',650);
s+=path('M347 203 Q600 214 880 199','none','stroke="#6a9b51" stroke-width="4"');
s+=txt(348,262,'대표 '+MISSION.name,37,'#283b2d',780);
s+=txt(348,316,MISSION.phone,37,'#283b2d',740);
s+=txt(348,364,MISSION.url.replace(/^https?:\/\//,''),27,'#284f39',700);
s+=rect(340,388,400,62,'#ffffff',12,'opacity=".82" stroke="#cfe0c8" stroke-width="2"');
s+=txt(356,428,'후원계좌',22,'#8c4d30',800)+txt(458,429,MISSION.bank,25,'#22382b',780);
s+=qrArt(756,248,124,missionQrData);s+=txt(818,412,'선교회 QR',20,'#31734b',800,'text-anchor="middle"');
s+='</svg>';return s;}
function cgmaFront(c){let s=openSvg();s+=rect(0,0,940,540,'#fffefa');s+=path('M0 0 H940 V85 Q660 28 440 90 T0 80Z','#f0f8e8');s+=path('M0 0 H325 Q161 55 0 113Z','#54a951');s+=txt(65,126,'청계면 상인회',75,'#247a35',850);s+=frog(733,45,.78,true);
s+=txt(70,209,c.name+' '+(c.role||'회장'),39,'#1c2e27',800);
s+=c.phone.trim()?txt(70,261,c.phone,39,'#1c2e27',800):txt(70,261,'전화번호 입력 필요',30,'#b0423a',700);s+=c.business.trim()?txt(c.phone.trim()?364:360,261,'('+c.business+')',25,'#303b30',680):'';
s+=path('M66 288 H876','none','stroke="#e89d4f" stroke-width="5"');
s+=txt(70,351,'홈페이지',30,'#337b3e',780)+txt(258,351,c.url,30,'#222d28',650);
s+=txt(70,406,'전자우편',30,'#337b3e',780)+txt(258,406,c.email,28,'#222d28',650);
s+=txt(70,463,'회비계좌',30,'#337b3e',780)+txt(258,463,c.bank,29,'#222d28',720);
s+=qrArt(715,322,143);s+=path('M0 510 Q430 480 700 516 T940 499 L940 540 L0 540Z','#64a34b');s+='</svg>';return s;}
function backContact(c,x,y,color,sub){let s='';let yy=y;
s+=txt(x,yy,(c.backRole?c.backRole+' ':'')+c.name,38,color,800);yy+=54;
s+=c.phone.trim()?txt(x,yy,c.phone,36,color,760):txt(x,yy,'전화번호 입력 필요',28,'#b0423a',700);yy+=48;
if(String(c.backEmail||'').trim()){s+=txt(x,yy,c.backEmail,26,sub,650);yy+=40;}
if(String(c.backUrl||'').trim()){s+=txt(x,yy,String(c.backUrl).replace(/^https?:\/\//,''),26,sub,650);}
return s;}
function ekodibizBack(c){let s=openSvg();s+=rect(0,0,940,540,'#f7faf8');s+=rect(0,0,300,540,'#17483a');
s+=path('M70 205 H112 C150 205 140 238 180 238 H232 M70 330 H112 C150 330 140 297 180 297 H232','none','stroke="#7fd1a8" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"');
s+=txt(150,425,'EKODIBIZ',34,'#e9f6ee',850,'text-anchor="middle" letter-spacing="3"');
s+=txt(345,124,c.backTitle,58,'#17483a',900);
String(c.backLine||'').split(' / ').slice(0,2).forEach((line,i)=>{if(line.trim())s+=txt(347,164+i*27,line.trim(),19,'#4f6b5d',680);});
s+=path('M346 212 H880','none','stroke="#2f9a6a" stroke-width="4"');
s+=txt(347,258,(c.backRole?c.backRole+' ':'')+c.name,32,'#1f2f28',800);
s+=c.phone.trim()?txt(347,298,c.phone,30,'#1f2f28',760):txt(347,298,'전화번호 입력 필요',26,'#b0423a',700);
if(String(c.backEmail||'').trim())s+=txt(347,336,c.backEmail,23,'#3e5a4c',650);
if(String(c.backUrl||'').trim())s+=txt(347,370,String(c.backUrl).replace(/^https?:\/\//,''),23,'#3e5a4c',650);
s+=rect(339,392,388,58,'#ffffff',10,'stroke="#cfe3d7" stroke-width="2"');
s+=txt(355,429,'입금계좌',21,'#8c4d30',800)+(String(c.backBank||'').trim()?txt(452,430,c.backBank,23,'#1f2f28',780):txt(452,429,'계좌 입력 필요',21,'#b0423a',700));
s+=qrArt(756,256,118,missionQrData);s+=txt(815,412,'홈페이지 QR',19,'#17483a',800,'text-anchor="middle"');
s+=rect(300,500,640,40,'#2f9a6a');s+='</svg>';return s;}
function galleryBack(c){let s=openSvg();s+=rect(0,0,940,540,'#fbf8f2');
s+=path('M0 0 H400 Q300 120 180 160 T0 260Z','#f1d7c2','opacity=".7"');s+=path('M940 540 H520 Q640 430 770 410 T940 300Z','#cfe0ea','opacity=".8"');
s+=path('M70 112 Q190 70 300 118','none','stroke="#d0543b" stroke-width="16" stroke-linecap="round" opacity=".85"');
s+=path('M610 470 Q720 440 860 462','none','stroke="#2c6e9b" stroke-width="13" stroke-linecap="round" opacity=".8"');
s+=rect(668,84,180,196,'#ffffff',4,'stroke="#3a3026" stroke-width="10"');s+=rect(690,106,136,152,'#f6e7cf');s+=circle(730,150,18,'#e2a23a');s+=path('M690 258 L742 186 L776 226 L800 198 L826 258Z','#4f8a6a');
s+=txt(72,214,c.backTitle,70,'#2d241d',900);
s+=c.backLine?txt(75,262,c.backLine,25,'#6b5a4a',650):'';
s+=path('M72 '+(c.backLine?284:244)+' H560','none','stroke="#d0543b" stroke-width="4"');
s+=backContact(c,75,c.backLine?346:318,'#2d241d','#5d5045');s+='</svg>';return s;}
function makeArt(side,showGuides){const c=STORE[active];let svg=(c.kind==='church'?(side==='front'?churchFront(c):gospelBack(c)):!isStore()?(side==='front'?cgmaFront(c):(c.back==='gallery'?galleryBack(c):ekodibizBack(c))):(side==='front'?(c.combo?comboFront(c):storeFront(c,active==='pizza')):missionBack()));if(showGuides)svg=svg.replace('</svg>',guides()+'</svg>');else if(bleedMm()===1)svg=svg.replace('width="940" height="540" viewBox="0 0 940 540"','width="920" height="520" viewBox="10 10 920 520"');return svg;}
function vendor(){return VENDORS.find(v=>v.id===vendorId)||VENDORS[0];}
function fillVendors(){const sel=$('printVendor');sel.innerHTML=VENDORS.map(v=>'<option value="'+v.id+'">'+enc(v.name+' · '+v.product+' · '+v.price)+'</option>').join('');sel.value=vendorId;fillQty();}
function fillQty(){const v=vendor(),q=$('quantity'),prev=Number(q.value)||0;q.innerHTML=v.qtys.map(n=>'<option value="'+n+'">'+n.toLocaleString('ko-KR')+'매</option>').join('');q.value=String(v.qtys.includes(prev)?prev:v.qtys[0]);}
function bleedMm(){return $('bleed').value==='1'?1:2;}
function liveReview(){const v=vendor(),c=STORE[active],qty=Number($('quantity').value)||0,b=bleedMm(),items=[];
const add=(cls,t)=>items.push('<li class="'+cls+'">'+enc(t)+'</li>');
add(qty>=v.minQty?'ok':'bad','수량 '+qty.toLocaleString('ko-KR')+'매 · '+v.name+' 최소 '+v.minQty.toLocaleString('ko-KR')+'매'+(qty>=v.minQty?' 충족':' 미달'));
add('ok','양면 컬러 인쇄 · 완성 90 × 50mm');
add('warn','PDF 작업 규격 '+(90+b*2)+' × '+(50+b*2)+'mm(사방 '+b+'mm) — '+v.name+' 주문 화면의 작업 사이즈와 같은지 확인');
add('info','인쇄 방식 '+v.method+(v.method.includes('디지털')?' · 소량에 유리, 색감은 옵셋과 약간 다를 수 있음':' · 대량 단가 유리, 소량은 비효율'));
const err=validated();add(err?'bad':'ok',err||'필수 정보·계좌·전자우편 입력 완료');
const qrs=[c.url].concat(backQrUrl()?[backQrUrl()]:[]);add(qrData&&(!backQrUrl()||missionQrData)?'ok':'warn','QR '+qrs.length+'개 생성 — 인쇄 전 휴대폰으로 스캔 확인: '+qrs.map(u=>u.replace(/^https?:\/\//,'')).join(', '));
add($('finish').value.includes('무광')?'info':'info','후가공 '+$('finish').value+' — 업체 옵션에서 같은 항목 선택');
add('info','예상 가격 '+v.price+' · '+v.lead+' (최종 금액은 업체에서 확정)');
$('liveReview').innerHTML=items.join('');
$('vendorInfo').innerHTML='<dl><dt>업체</dt><dd>'+enc(v.name)+'</dd><dt>종류</dt><dd>'+enc(v.product)+'</dd><dt>가격</dt><dd>'+enc(v.price)+' (공개 페이지 기준)</dd><dt>최소 수량</dt><dd>'+v.minQty.toLocaleString('ko-KR')+'매</dd><dt>출고</dt><dd>'+enc(v.lead)+'</dd><dt>인쇄 방식</dt><dd>'+enc(v.method)+'</dd><dt>특징</dt><dd>'+enc(v.tags.join(' · '))+'</dd></dl><p style="margin:10px 0 0"><a href="'+enc(v.url)+'" target="_blank" rel="noopener noreferrer">'+enc(v.name)+' 상품 페이지 보기 ↗</a></p>';
$('tabSummary').textContent='선택: '+(STORE[active].kind==='store'?STORE[active].title:STORE[active].title+' · '+STORE[active].name)+' · '+v.name+' · '+(Number($('quantity').value)||0).toLocaleString('ko-KR')+'매 · '+$('finish').value;$('vendorMeta').textContent=v.tags.join(' · ')+' · 출처: '+v.source;
$('vendor').href=v.url;$('vendorLabel').textContent=v.name+' 주문 페이지 열기';}
function updateActions(){const good=$('approve').checked&&!validated()&&Number($('quantity').value)>=vendor().minQty&&!!qrData&&qrSource===STORE[active].url&&(!backQrUrl()||(!!missionQrData&&missionQrSource===backQrUrl()))&&(!STORE[active].combo||(!!comboQrData&&comboQrSource===STORE[active].url2));
$('download').disabled=!good;if($('saveDesign'))$('saveDesign').disabled=!good;$('request').disabled=!good;
$('vendor').setAttribute('aria-disabled',String(!good||Number($('quantity').value)<vendor().minQty));liveReview();
if(!good&&$('approve').checked)setStatus(validated()||'QR코드 생성이 완료되지 않았습니다.',true);
}
async function makeQr(box,url){box.innerHTML='';if(!validUrl(url))return '';
if(typeof window.QRCode!=='function'){setStatus('QR코드 생성 라이브러리를 불러오지 못했습니다. 인쇄 파일은 생성하지 않습니다.',true);return '';}
try{new QRCode(box,{text:url,width:280,height:280,correctLevel:QRCode.CorrectLevel.M});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
const canvas=box.querySelector('canvas');const image=box.querySelector('img');let data='';
if(canvas&&canvas.width>0)data=canvas.toDataURL('image/png');else if(image&&image.src.startsWith('data:image/'))data=image.src;
if(!data)throw Error('QR 이미지가 없습니다');return data;}
catch(e){setStatus('QR코드 생성에 실패했습니다. 다시 확인하세요.',true);return '';}}
let comboBox=null;async function generateComboQr(url){if(comboQrSource===url&&comboQrData)return;comboQrData='';comboQrSource='';if(!comboBox){comboBox=document.createElement('div');comboBox.hidden=true;document.body.append(comboBox);}comboQrData=await makeQr(comboBox,url);if(comboQrData)comboQrSource=url;}
async function generateQr(url){qrData='';qrSource='';qrData=await makeQr($('qrPreview'),url);if(qrData)qrSource=url;}
let missionBox=null;async function generateMissionQr(url){if(missionQrSource===url&&missionQrData)return;missionQrData='';missionQrSource='';if(!missionBox){missionBox=document.createElement('div');missionBox.hidden=true;document.body.append(missionBox);}missionQrData=await makeQr(missionBox,url);if(missionQrData)missionQrSource=url;}
async function render(){const sequence=++renderSerial;const c=STORE[active];$('qrText').textContent=c.url;
await generateQr(c.url);if(c.combo)await generateComboQr(c.url2);if(backQrUrl())await generateMissionQr(backQrUrl());if(sequence!==renderSerial)return;
$('frontPreview').innerHTML=makeArt('front',true);$('backPreview').innerHTML=makeArt('back',true);
if($('pickPreview'))$('pickPreview').innerHTML='<div class="pick-face"><span>앞면</span>'+makeArt('front',false)+'</div><div class="pick-face"><span>뒷면</span>'+makeArt('back',false)+'</div>';
updateActions();if(!validated())setStatus('양면 검토 후 PDF를 생성하세요.',false);else setStatus(validated(),true);}
let scheduled=false;function scheduleRender(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;render();});}
function urlToJpeg(svg){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{try{const canvas=document.createElement('canvas');const W=bleedMm()===1?1086:1110,H=bleedMm()===1?614:638;canvas.width=W;canvas.height=H;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.drawImage(img,0,0,W,H);const data=canvas.toDataURL('image/jpeg',.96);resolve(Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0)));}catch(e){reject(e)}};img.onerror=()=>reject(Error('명함 인쇄 이미지로 변환하지 못했습니다.'));img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);});}
function pdfBytes(images,small){const encoder=new TextEncoder(), chunks=[], offsets=[0];let length=0;const push=s=>{const b=typeof s==='string'?encoder.encode(s):s;chunks.push(b);length+=b.length};
const pageW=(small?92*72/25.4:94*72/25.4).toFixed(5),pageH=(small?52*72/25.4:54*72/25.4).toFixed(5),IW=small?1086:1110,IH=small?614:638;
const objects=[
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pageW+' '+pageH+'] /Resources << /XObject << /Im1 5 0 R >> >> /Contents 7 0 R >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pageW+' '+pageH+'] /Resources << /XObject << /Im2 6 0 R >> >> /Contents 8 0 R >>'
];
push('%PDF-1.4\n%EKODI\n');
for(let i=1;i<=8;i++){offsets[i]=length;push(i+' 0 obj\n');if(i<=4){push(objects[i-1]+'\n');}
if(i===5||i===6){const img=images[i-5];push('<< /Type /XObject /Subtype /Image /Width '+IW+' /Height '+IH+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+img.length+' >>\nstream\n');push(img);push('\nendstream\n');}
if(i===7||i===8){const command='q '+pageW+' 0 0 '+pageH+' 0 0 cm /Im'+(i===7?1:2)+' Do Q\n';push('<< /Length '+encoder.encode(command).length+' >>\nstream\n'+command+'endstream\n');}push('endobj\n');}
const start=length;push('xref\n0 9\n0000000000 65535 f \n');for(let i=1;i<=8;i++)push(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
push('trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF');const merged=new Uint8Array(length);let p=0;for(const ch of chunks){merged.set(ch,p);p+=ch.length;}return merged;}
async function cardPdfBlob(){const [a,b]=await Promise.all([urlToJpeg(makeArt('front',false)),urlToJpeg(makeArt('back',false))]);const bytes=pdfBytes([a,b],bleedMm()===1);
  if(bytes.length<40000)throw Error('생성된 PDF 크기가 비정상적입니다.');return new Blob([bytes],{type:'application/pdf'});}
async function download(){if($('download').disabled)return;const button=$('download');button.disabled=true;setStatus('인쇄용 PDF를 생성합니다.');try{
  const blob=await cardPdfBlob(),link=document.createElement('a'),objectUrl=URL.createObjectURL(blob);
  link.href=objectUrl;link.download='EKODI-'+active+'-'+vendor().id+'-'+(bleedMm()===1?'92x52':'94x54')+'mm-'+$('quantity').value+'ea-double-sided.pdf';document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(objectUrl),15000);setStatus('PDF 다운로드를 요청했습니다. 실제 파일을 열어 양면·글자·QR을 검토한 뒤 인쇄업체에 업로드하세요.');
}catch(e){setStatus('인쇄 파일 생성 실패: '+e.message,true);}finally{updateActions();}}
function request(){if($('request').disabled)return;
if(document.querySelector('[data-integrated-card-studio]')){
  if(typeof window.EKODIPrintOrders?.open!=='function'){setStatus('통합 견적 화면을 불러오지 못했습니다. 새로고침해 주세요.',true);return;}
  window.EKODIPrintOrders.open({kind:'cards',format:'명함 양면 90×50 mm',quantity:Number($('quantity').value),design:{finish:$('finish').value}});
  setStatus('통합 견적 화면을 열었습니다. 검토한 양면 PDF를 첨부한 뒤 명시적으로 접수해 주세요.');return;
}
const c=STORE[active],subject='[에코디 명함 인쇄 요청] '+c.title,body=[
'인쇄 요청 초안 (메일 발송 전에는 접수되지 않습니다.)','명함: '+c.title,'수량: '+$('quantity').value+'매','명의: '+(isStore()?c.name:(c.role+' '+c.name)),'양면: '+(isStore()?'매장 / 에코디선교회':'청계면상인회 / '+c.backTitle),
'인쇄 업체: '+vendor().name+' · '+vendor().product,'사이즈: 90×50mm 완성 / '+(bleedMm()===1?'92×52':'94×54')+'mm 작업','후가공: '+$('finish').value,'QR 목적지: '+c.url+(backQrUrl()?' · 뒷면 '+backQrUrl():''),'',
'※ 다운로드한 인쇄용 PDF 파일을 메일에 직접 첨부하고 검토 후 발송해 주세요.','※ 견적·배송·결제는 별도 확정입니다.'].join('\n');
const href='mailto:ekodibiz@gmail.com?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
setStatus('메일 작성 창을 열었습니다. PDF를 첨부하고 발송해야 인쇄 요청이 전달됩니다.');window.location.href=href;}
document.querySelectorAll('[data-card]').forEach(b=>b.addEventListener('click',()=>{active=b.dataset.card;head();fields();$('approve').checked=false;updateActions();render();}));
$('approve').addEventListener('change',updateActions);
$('printVendor').addEventListener('change',()=>{vendorId=$('printVendor').value;fillQty();$('approve').checked=false;updateActions();});
['quantity','finish','bleed'].forEach(id=>$(id).addEventListener('change',()=>{$('approve').checked=false;updateActions();}));
$('guides').addEventListener('change',()=>{$('frontPreview').innerHTML=makeArt('front',true);$('backPreview').innerHTML=makeArt('back',true);});
/* 내 시안 저장: 로그인 회원 본인 보관함(print_design_library, RLS)에 양면 PDF를 등록. 같은 원본(SHA-256)은 다시 올리지 않는다. */
const SB={api:'https://renzehysxirjilvdxacv.supabase.co',key:'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',session:'sb-renzehysxirjilvdxacv-auth-token'};
const isUuid=v=>/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v||'');
function sbSession(){try{const raw=JSON.parse(localStorage.getItem(SB.session)||'null'),s=raw&&(raw.currentSession||raw.session||raw);if(!s||!isUuid(s.user&&s.user.id)||!s.access_token||Number(s.expires_at||0)*1000<Date.now()+30000)return null;return {id:s.user.id,token:s.access_token};}catch{return null;}}
const sbReq=(a,path,o={})=>fetch(SB.api+path,{...o,cache:'no-store',headers:{apikey:SB.key,authorization:'Bearer '+a.token,...(o.headers||{})}});
const sha256=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
/* 시안 제목: 소속 · 이름 */
function cardTitle(){const c=STORE[active];return (String(c.title).replace(/\s+/g,' ').trim()+(c.name?' · '+String(c.name).trim():'')).slice(0,80);}
async function saveDesign(){
  if($('saveDesign').disabled)return;
  const a=sbSession();
  if(!a){setStatus('내 시안 저장은 에코디 통합 로그인 후 사용할 수 있습니다.',true);location.href='/auth/?site=print&return_to='+encodeURIComponent(location.href);return;}
  const button=$('saveDesign');button.disabled=true;setStatus('내 시안 보관함에 저장하는 중입니다…');
  try{
    const blob=await cardPdfBlob(),hash=await sha256(blob),title=cardTitle();
    const same=await sbReq(a,'/rest/v1/print_design_library?select=id&owner_id=eq.'+a.id+'&product_key=eq.cards&sha256=eq.'+hash);
    if(same.ok&&(await same.json()).length){setStatus('「'+title+'」은(는) 이미 내 시안에 같은 원본으로 저장되어 있습니다.');return;}
    const row={id:crypto.randomUUID(),owner_id:a.id,product_key:'cards',title,format_label:'명함 양면 90×50 mm',file_name:'EKODI-'+active+'-double-sided.pdf',file_extension:'pdf',sha256:hash,byte_size:blob.size};
    const ins=await sbReq(a,'/rest/v1/print_design_library',{method:'POST',headers:{'content-type':'application/json',prefer:'return=minimal'},body:JSON.stringify(row)});
    if(ins.status===403)throw Error('quota');if(!ins.ok)throw Error('insert');
    const up=await sbReq(a,'/storage/v1/object/ekodi-print-designs/'+a.id+'/'+row.id+'/original.pdf',{method:'POST',headers:{'content-type':'application/pdf','x-upsert':'false'},body:blob});
    if(!up.ok&&up.status!==409)throw Error('upload');
    setStatus('「'+title+'」을(를) 내 시안에 저장했습니다. 내 시안 › 명함에서 최신본으로 볼 수 있습니다.');
  }catch(e){setStatus(e&&e.message==='quota'?'보관함 한도(회원 1인 30건·150MB)에 도달해 저장하지 못했습니다.':'내 시안 저장을 완료하지 못했습니다. 로그인과 연결을 확인한 뒤 다시 시도하세요.',true);}
  finally{updateActions();}
}
if($('saveDesign'))$('saveDesign').addEventListener('click',saveDesign);
$('download').addEventListener('click',download);$('request').addEventListener('click',request);
$('vendor').addEventListener('click',e=>{if($('vendor').getAttribute('aria-disabled')==='true'){e.preventDefault();setStatus('먼저 양면과 QR 정보를 검토·승인해 주세요.',true);}});
const TABS=['design','vendor','type','info','proof'];
function showTab(id,focus){if(!TABS.includes(id))id='design';TABS.forEach(t=>{const on=t===id;$('t-'+t).setAttribute('aria-selected',String(on));$('t-'+t).tabIndex=on?0:-1;$('tab-'+t).hidden=!on;});if(focus)$('t-'+id).focus();try{history.replaceState(null,'','#'+id);}catch(e){}if(window.innerWidth<1000)document.querySelector('.tabs').scrollIntoView({block:'start'});}
document.querySelectorAll('.tabs [role=tab]').forEach(b=>{b.addEventListener('click',()=>showTab(b.dataset.tab));b.addEventListener('keydown',e=>{const i=TABS.indexOf(b.dataset.tab);if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();showTab(TABS[(i+(e.key==='ArrowRight'?1:TABS.length-1))%TABS.length],true);}});});
document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.go)));
fillVendors();head();fields();render();showTab((location.hash||'').slice(1)||'design');
})();