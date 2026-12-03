// MERIT-PLATFORM-20261203: ekodi.kr/merit — 에코디 공적조서 플랫폼 (1단계 MVP)
//
// /merit          → 공적조서 작성기: 동의 확인 → 인적사항 → 활동 자료 붙여넣기·분야별 분석 → 공적조서 생성·내보내기
// /merit/app.js   → 이 화면 전용 스크립트 (엄격 CSP: 인라인 없음)
// /merit/app.css  → 이 화면 전용 스타일
//
// 개인정보 원칙(mission governance: privacy·consent·agency):
// - 서버는 입력 내용을 받지도 저장하지도 않는다. 분석·생성은 모두 이용자 브라우저에서 이뤄진다.
// - 대상자 본인이 아니면 '대상자 동의를 받았음'을 확인해야만 생성할 수 있다.
// - 주민등록번호 형태의 값은 분석·출력에서 자동으로 가린다. 주민번호·계좌번호 입력칸은 두지 않는다.
// - 근거(증빙·출처)가 없는 활동은 '확인필요'로 표시해 사실과 추정을 구분한다.
// 2단계: 한글(HWPX) 직접 내보내기(merit-hwpx-template.js, 브라우저 안에서 생성) 완료.
// 다음 과제: 에코디 내부 활동기록 연동, 동의 링크 발송, 공개 웹 출처 검색, 에코디 AI 문장 다듬기.

import { MERIT_HWPX_HEADER, MERIT_HWPX_SECTION_HEAD, MERIT_HWPX_CONTENT_HPF, MERIT_HWPX_VERSION, MERIT_HWPX_SETTINGS, MERIT_HWPX_CONTAINER, MERIT_HWPX_CONTAINER_RDF, MERIT_HWPX_MANIFEST } from './merit-hwpx-template.js';

export const MERIT_ROUTE='merit-platform';
const PREFIX='/merit';

export const MERIT_FIELDS=Object.freeze([
  Object.freeze({key:'economy',label:'지역경제·상권 활성화',words:['상인회','상권','소상공인','매장','상점','시장','자율상권','창업','판로','매출','상가']}),
  Object.freeze({key:'digital',label:'교육·디지털 포용',words:['교육','강의','강사','연수','AI','인공지능','디지털','교직원','수강','특강','멘토']}),
  Object.freeze({key:'civic',label:'주민자치·도시재생',words:['주민','도시재생','협의체','마을','자치','이장','반상회','주민참여']}),
  Object.freeze({key:'social-economy',label:'사회적경제·상생',words:['협동조합','사회적기업','마을기업','상생','공동구매','조합원','자활']}),
  Object.freeze({key:'care',label:'나눔·봉사·돌봄',words:['봉사','나눔','기부','후원','돌봄','어르신','장애','다문화','외국인','유학생','이주','취약','구호']}),
  Object.freeze({key:'faith',label:'종교·공동체 섬김',words:['교회','선교','노회','목사','예배','신앙','성도','기도']}),
  Object.freeze({key:'research',label:'학술·연구·저술',words:['논문','연구','학위','박사','저서','출판','학회','저술','책']}),
  Object.freeze({key:'culture',label:'문화·예술',words:['문화','예술','공모전','축제','전시','영상','쇼츠','공연','미술']}),
  Object.freeze({key:'public',label:'공공·행정 협력',words:['군청','시청','행정','공공','의과대학','의대','위원회','비상대책','정책','홈페이지 구축']}),
]);
export const MERIT_OTHER_FIELD=Object.freeze({key:'other',label:'기타 사회공헌',words:[]});

// ---- 순수 로직: 서버 테스트와 브라우저가 같은 코드를 쓴다 (toString으로 그대로 직렬화) ----
function meritMaskSensitive(text){
  return String(text??'')
    .replace(/\b\d{6}\s*-\s*[1-8]\d{6}\b/g,'[주민번호 가림]');
}
function meritClassify(text,fields,other){
  const value=String(text||'');
  let best=other,score=0;
  for(const field of fields){
    let s=0;for(const word of field.words)if(value.includes(word))s+=word.length>=3?2:1;
    if(s>score){score=s;best=field}
  }
  return best;
}
function meritPeriod(text){
  const value=String(text||'');
  const range=value.match(/(19|20)\d{2}(?:\s*[.년]\s*\d{1,2}\s*월?)?\s*[~〜-]\s*(?:(?:19|20)\d{2}(?:\s*[.년]\s*\d{1,2}\s*월?)?|현재)/);
  if(range)return range[0].replace(/\s+/g,' ').trim();
  const single=value.match(/(19|20)\d{2}\s*[.년]\s*\d{1,2}(?:\s*[.월]\s*\d{1,2})?\s*[.일]?/)||value.match(/(19|20)\d{2}\s*년?/);
  return single?single[0].replace(/\s+/g,' ').trim():'';
}
function meritHasEvidence(text){
  return /(https?:\/\/|증빙|공문|위촉장|임명장|결과보고|보도|기사|확인서|수료증|증명서)/.test(String(text||''));
}
function meritExtract(raw,fields,other){
  const lines=meritMaskSensitive(raw).split(/\r?\n|(?<=[다음함됨임]\.)\s+/)
    .map(line=>line.replace(/^[\s○●□■▶•·\-]+/,'').replace(/^\d{1,2}[.)]\s+/,'').trim())
    .filter(line=>line.length>=6);
  const seen=new Set();const items=[];
  for(const line of lines){
    const key=line.replace(/\s+/g,'');if(seen.has(key))continue;seen.add(key);
    const field=meritClassify(line,fields,other);
    items.push({field:field.key,fieldLabel:field.label,period:meritPeriod(line),text:line,evidence:meritHasEvidence(line)?'증빙 있음':'확인필요'});
  }
  return items;
}
function meritBuild(input,fields,other){
  const person=input.person||{};
  const items=(input.items||[]).filter(item=>String(item.text||'').trim());
  const all=[...fields,other];
  const groups=all.map(field=>({field,items:items.filter(item=>item.field===field.key)})).filter(group=>group.items.length);
  const name=String(person.name||'').trim()||'(성명)';
  const org=String(person.org||'').trim();
  const top=groups.slice().sort((a,b)=>b.items.length-a.items.length).slice(0,3).map(group=>group.field.label);
  const summary=groups.length
    ?`${name}${org?`(${org})`:''}은(는) ${top.join(', ')} 분야를 중심으로 총 ${items.length}건의 활동을 통해 지역사회 발전과 공동체 회복에 기여하였음.`
    :'';
  const unverified=items.filter(item=>item.evidence!=='증빙 있음').length;
  const effects=groups.map(group=>{
    const withEvidence=group.items.filter(item=>item.evidence==='증빙 있음').length;
    return {
      label:group.field.label,
      main:group.items.slice(0,2).map(item=>item.text.length>40?item.text.slice(0,40)+'…':item.text).join(' / '),
      strength:group.items.length>=3?'여러 해·여러 활동에 걸친 지속성':'구체적 활동 실적',
      improve:withEvidence<group.items.length?`증빙 ${group.items.length-withEvidence}건 보완 필요(확인필요)`:'정량 성과(인원·금액·횟수) 추가 권장',
    };
  });
  const warnings=[];
  if(!String(person.name||'').trim())warnings.push('성명을 입력하세요.');
  if(!items.length)warnings.push('활동 자료가 없습니다. 이력·보도자료·활동 메모를 붙여넣고 분석하세요.');
  if(unverified)warnings.push(`증빙이 확인되지 않은 활동 ${unverified}건은 '확인필요'로 표시됩니다.`);
  return {name,org,summary,groups:groups.map(group=>({label:group.field.label,items:group.items})),effects,unverified,warnings};
}

// 공적조서 한 벌의 문서 모델: 화면(HTML)과 한글(HWPX)이 같은 블록을 그린다.
function meritDocBlocks(result,p,year){
  const need=v=>String(v||'').trim()?{text:String(v).trim()}:{text:'확인필요',need:true};
  const brief=p.award==='brief';
  const blocks=[{t:'title',text:'공 적 조 서'},{t:'center',text:'(사회적 공헌활동 부문)'},{t:'h',text:'1. 인적사항'},
    {t:'table',widths:[15,35,15,35],rows:[
      [{text:'성명',head:true},need(p.name),{text:'생년월일',head:true},need(p.birth)],
      [{text:'소속',head:true},need(p.org),{text:'직위',head:true},need(p.role)],
      [{text:'주소',head:true},need(p.addr),{text:'추천 기관',head:true},{text:String(p.nominator||'').trim()||'-'}]]},
    {t:'h',text:'2. 공적 요지'},{t:'p',runs:[{text:result.summary}]},{t:'h',text:'3. 세부 공적 내용'}];
  const letters='가나다라마바사아자차';
  result.groups.forEach((group,gi)=>{
    blocks.push({t:'sub',text:(letters[gi]||String(gi+1))+'. '+group.label});
    group.items.slice(0,brief?3:50).forEach(item=>{
      const prefix=item.period&&!String(item.text).includes(item.period)?item.period+' · ':'';
      const runs=[{text:'○ '+prefix+item.text}];
      if(item.evidence!=='증빙 있음')runs.push({text:' (확인필요)',need:true});
      blocks.push({t:'p',runs});
    });
  });
  let n=4;
  if(!brief){
    blocks.push({t:'h',text:(n++)+'. 공적의 효과 및 파급성'});
    blocks.push({t:'table',widths:[18,32,25,25],rows:[['구분','주요내용','강점','개선점'].map(text=>({text,head:true})),...result.effects.map(row=>[{text:row.label},{text:row.main},{text:row.strength},{text:row.improve}])]});
  }
  blocks.push({t:'h',text:n+'. 확인 사항'});
  blocks.push({t:'p',runs:[{text:'증빙 미확인 활동 '+result.unverified+"건은 '확인필요'로 표시했습니다. 증빙을 확인한 뒤 확정하세요."}]});
  blocks.push({t:'gap'},{t:'center',text:'위 기재 내용은 사실과 다름이 없음을 확인합니다.'},{t:'center',text:year+'년      월      일'},{t:'right',text:'추천자 : '+String(p.nominator||'').trim()+'          (인)'});
  return blocks;
}
function meritBlocksHtml(blocks){
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const cell=c=>c.need?'<span class="mr-need">'+esc(c.text)+'</span>':esc(c.text);
  return blocks.map(b=>{
    if(b.t==='title')return '<h3>'+esc(b.text)+'</h3>';
    if(b.t==='center')return '<p class="mr-center">'+esc(b.text)+'</p>';
    if(b.t==='right')return '<p class="mr-right">'+esc(b.text)+'</p>';
    if(b.t==='h'||b.t==='sub')return '<h4>'+esc(b.text)+'</h4>';
    if(b.t==='gap')return '<p class="mr-gap"></p>';
    if(b.t==='table')return '<table>'+b.rows.map(row=>'<tr>'+row.map(c=>c.head?'<th>'+esc(c.text)+'</th>':'<td>'+cell(c)+'</td>').join('')+'</tr>').join('')+'</table>';
    return '<p>'+(b.runs||[]).map(cell).join('')+'</p>';
  }).join('');
}
function meritXmlText(value){
  return String(value??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
// 글자 모양: 0 본문, 7 제목, 8 큰 제목, 9 확인필요(주황 굵게), 10 작은 글씨, 11 굵게 / 문단 모양: 0 양쪽, 20 가운데, 21 오른쪽 / 테두리: 3 표, 4 표 머리칸
function meritHwpxSection(blocks,head){
  let id=1000;
  const TEXT_WIDTH=42520;
  const run=(text,cp)=>'<hp:run charPrIDRef="'+cp+'"><hp:t>'+meritXmlText(text)+'</hp:t></hp:run>';
  const para=(pp,runs)=>'<hp:p id="'+(id++)+'" paraPrIDRef="'+pp+'" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0">'+(runs||run('',0))+'</hp:p>';
  const table=b=>{
    const rowCnt=b.rows.length,colCnt=b.rows[0].length;
    const total=b.widths.reduce((a,c)=>a+c,0);
    const widths=b.widths.map(w=>Math.floor(TEXT_WIDTH*w/total));widths[widths.length-1]+=TEXT_WIDTH-widths.reduce((a,c)=>a+c,0);
    const rows=b.rows.map((row,r)=>'<hp:tr>'+row.map((c,ci)=>'<hp:tc name="" header="'+(c.head&&r===0?1:0)+'" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="'+(c.head?4:3)+'"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">'+para(c.head?20:0,run(c.text,c.head?11:(c.need?9:0)))+'</hp:subList><hp:cellAddr colAddr="'+ci+'" rowAddr="'+r+'"/><hp:cellSpan colSpan="1" rowSpan="1"/><hp:cellSz width="'+widths[ci]+'" height="282"/><hp:cellMargin left="510" right="510" top="141" bottom="141"/></hp:tc>').join('')+'</hp:tr>').join('');
    return '<hp:tbl id="'+(id++)+'" zOrder="0" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="1" rowCnt="'+rowCnt+'" colCnt="'+colCnt+'" cellSpacing="0" borderFillIDRef="3" noAdjust="0"><hp:sz width="'+TEXT_WIDTH+'" widthRelTo="ABSOLUTE" height="'+(282*rowCnt)+'" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="1" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="510" right="510" top="141" bottom="141"/>'+rows+'</hp:tbl>';
  };
  const [first,...rest]=blocks;
  let xml=head+run(first&&first.t==='title'?first.text:'',7)+'</hp:p>';
  for(const b of (first&&first.t==='title'?rest:blocks)){
    if(b.t==='title')xml+=para(20,run(b.text,7));
    else if(b.t==='center')xml+=para(20,run(b.text,0));
    else if(b.t==='right')xml+=para(21,run(b.text,0));
    else if(b.t==='h')xml+=para(0,'')+para(0,run(b.text,8));
    else if(b.t==='sub')xml+=para(0,run(b.text,11));
    else if(b.t==='gap')xml+=para(0,'')+para(0,'');
    else if(b.t==='table')xml+=para(0,'<hp:run charPrIDRef="0">'+table(b)+'<hp:t/></hp:run>');
    else xml+=para(0,(b.runs||[]).map(r=>run(r.text,r.need?9:0)).join(''));
  }
  return xml+'</hs:sec>';
}
function meritCrc32(bytes){
  let crc=-1;
  for(let i=0;i<bytes.length;i++){let c=(crc^bytes[i])&255;for(let k=0;k<8;k++)c=c&1?(c>>>1)^0xEDB88320:c>>>1;crc=(crc>>>8)^c}
  return (crc^-1)>>>0;
}
// 압축 없는(STORE) ZIP. HWPX 규칙상 첫 항목은 압축하지 않은 mimetype이어야 한다.
function meritZip(entries){
  const enc=new TextEncoder();const chunks=[];const central=[];let offset=0;
  const u16=n=>[n&255,(n>>>8)&255],u32=n=>[n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255];
  for(const entry of entries){
    const name=enc.encode(entry.name);const data=typeof entry.data==='string'?enc.encode(entry.data):entry.data;const crc=meritCrc32(data);
    const common=[...u16(20),...u16(0x0800),...u16(0),...u16(0),...u16(0x21),...u32(crc),...u32(data.length),...u32(data.length),...u16(name.length),...u16(0)];
    const local=new Uint8Array([...u32(0x04034b50),...common]);
    chunks.push(local,name,data);
    central.push(new Uint8Array([...u32(0x02014b50),...u16(20),...common,...u16(0),...u16(0),...u16(0),...u32(0),...u32(offset)]),name);
    offset+=local.length+name.length+data.length;
  }
  const centralSize=central.reduce((a,c)=>a+c.length,0);
  const end=new Uint8Array([...u32(0x06054b50),...u16(0),...u16(0),...u16(entries.length),...u16(entries.length),...u32(centralSize),...u32(offset),...u16(0)]);
  const all=[...chunks,...central,end];const out=new Uint8Array(all.reduce((a,c)=>a+c.length,0));let at=0;for(const c of all){out.set(c,at);at+=c.length}
  return out;
}
function meritHwpxFiles(blocks,tpl,title,nowIso){
  const preview=blocks.map(b=>b.t==='table'?b.rows.map(r=>r.map(c=>c.text).join(' | ')).join('\r\n'):(b.runs?b.runs.map(r=>r.text).join(''):(b.text||''))).join('\r\n').slice(0,1000);
  return [
    {name:'mimetype',data:'application/hwp+zip'},
    {name:'version.xml',data:tpl.version},
    {name:'Contents/header.xml',data:tpl.header},
    {name:'Contents/section0.xml',data:meritHwpxSection(blocks,tpl.sectionHead)},
    {name:'Preview/PrvText.txt',data:preview},
    {name:'settings.xml',data:tpl.settings},
    {name:'META-INF/container.rdf',data:tpl.containerRdf},
    {name:'Contents/content.hpf',data:tpl.contentHpf.replace('{{TITLE}}',meritXmlText(title)).split('{{NOW}}').join(nowIso)},
    {name:'META-INF/container.xml',data:tpl.container},
    {name:'META-INF/manifest.xml',data:tpl.manifest},
  ];
}

export const meritCore=Object.freeze({maskSensitive:meritMaskSensitive,classify:(text)=>meritClassify(text,MERIT_FIELDS,MERIT_OTHER_FIELD),period:meritPeriod,hasEvidence:meritHasEvidence,extract:(raw)=>meritExtract(raw,MERIT_FIELDS,MERIT_OTHER_FIELD),build:(input)=>meritBuild(input,MERIT_FIELDS,MERIT_OTHER_FIELD),docBlocks:meritDocBlocks,blocksHtml:meritBlocksHtml,hwpxSection:(blocks)=>meritHwpxSection(blocks,MERIT_HWPX_SECTION_HEAD),zip:meritZip,crc32:meritCrc32,hwpxFiles:(blocks,title,nowIso)=>meritHwpxFiles(blocks,MERIT_HWPX_TEMPLATE,title,nowIso)});
export const MERIT_HWPX_TEMPLATE=Object.freeze({header:MERIT_HWPX_HEADER,sectionHead:MERIT_HWPX_SECTION_HEAD,contentHpf:MERIT_HWPX_CONTENT_HPF,version:MERIT_HWPX_VERSION,settings:MERIT_HWPX_SETTINGS,container:MERIT_HWPX_CONTAINER,containerRdf:MERIT_HWPX_CONTAINER_RDF,manifest:MERIT_HWPX_MANIFEST});

const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

export function isMeritPath(pathname){
  return pathname===PREFIX||pathname.startsWith(PREFIX+'/');
}

const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
function headers(type,extra={}){
  return {'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'same-origin','x-ekodi-route':MERIT_ROUTE,...extra};
}

const FIELD_OPTIONS=[...MERIT_FIELDS,MERIT_OTHER_FIELD].map(field=>`<option value="${esc(field.key)}">${esc(field.label)}</option>`).join('');

export function meritPageHtml(){
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>에코디 공적조서 | EKODI</title>
<meta name="description" content="활동 자료를 분야별로 분석해 공적조서 초안을 만드는 에코디 공적조서 플랫폼">
<link rel="stylesheet" href="${PREFIX}/app.css"></head>
<body><main class="mr" data-merit-app>
<header class="mr-head"><p class="mr-kicker">EKODI · 공적조서</p><h1>에코디 공적조서</h1>
<p>활동 이력·보도자료·메모를 붙여넣으면 분야별로 분석해 공적조서 초안을 만듭니다. 입력한 내용은 서버로 보내지 않고 이 브라우저 안에서만 처리합니다.</p></header>

<section class="mr-card" aria-labelledby="mrStep1"><h2 id="mrStep1">1. 작성자와 동의</h2>
<div class="mr-row"><label><input type="radio" name="mrWriter" value="self" checked> 대상자 본인이 작성</label>
<label><input type="radio" name="mrWriter" value="nominator"> 추천자(기관·단체)가 작성</label></div>
<label class="mr-consent" id="mrConsentWrap" hidden><input type="checkbox" id="mrConsent"> 대상자에게 공적조서 작성과 자료 활용에 대한 동의를 받았습니다.</label>
<p class="mr-note">대상자 동의 없이 특정인의 정보를 모으거나 공적조서를 만들 수 없습니다.</p></section>

<section class="mr-card" aria-labelledby="mrStep2"><h2 id="mrStep2">2. 인적사항</h2>
<div class="mr-grid">
<label>성명<input id="mrName" maxlength="40" autocomplete="off"></label>
<label>생년월일<input id="mrBirth" maxlength="20" placeholder="1977. 10. 19." autocomplete="off"></label>
<label>소속<input id="mrOrg" maxlength="80" autocomplete="off"></label>
<label>직위<input id="mrRole" maxlength="40" autocomplete="off"></label>
<label class="wide">주소(선택)<input id="mrAddr" maxlength="120" autocomplete="off"></label>
<label>포상 종류<select id="mrAward"><option value="standard">표준 공적조서</option><option value="brief">간략형(1쪽 요약)</option></select></label>
<label>추천 기관(선택)<input id="mrNominator" maxlength="60" autocomplete="off"></label>
</div><p class="mr-note">주민등록번호·계좌번호는 적지 마세요. 붙여넣은 자료 속 주민번호 형태는 자동으로 가립니다.</p></section>

<section class="mr-card" aria-labelledby="mrStep3"><h2 id="mrStep3">3. 활동 자료 분석</h2>
<label class="wide">이력·보도자료·활동 메모 붙여넣기 (한 줄에 활동 하나가 가장 정확합니다. 증빙 링크나 '공문', '결과보고' 등을 적으면 증빙 있음으로 표시됩니다)
<textarea id="mrRaw" rows="9" placeholder="2023 ~ 현재 청계면상인회 회장으로 상권 활성화 활동&#10;2026. 11. 국립목포대 교직원 AI 활용 교육 6차수 진행 (결과보고)"></textarea></label>
<div class="mr-actions"><button type="button" id="mrAnalyze" class="mr-primary">분야별 분석</button><button type="button" id="mrAddRow">활동 직접 추가</button></div>
<div id="mrItems" class="mr-items" aria-live="polite"></div></section>

<section class="mr-card" aria-labelledby="mrStep4"><h2 id="mrStep4">4. 공적조서 만들기</h2>
<div class="mr-actions"><button type="button" id="mrBuild" class="mr-primary">공적조서 생성</button><button type="button" id="mrHwpx" disabled>한글(HWPX) 받기</button><button type="button" id="mrWord" disabled>Word 파일 받기</button><button type="button" id="mrPrint" disabled>인쇄·PDF</button><button type="button" id="mrClear">입력 지우기</button></div>
<div id="mrStatus" class="mr-status" role="status"></div>
<article id="mrDoc" class="mr-doc" hidden></article></section>
<template id="mrFieldOptions">${FIELD_OPTIONS}</template>
<p class="mr-foot">에코디 공적조서 1단계 · 생성 결과는 초안이며, '확인필요' 항목은 증빙을 확인한 뒤 확정하세요.</p>
</main><script src="${PREFIX}/app.js" defer></script></body></html>`;
}

export const MERIT_CSS=`*{box-sizing:border-box}body{margin:0;font-family:"Pretendard","Noto Sans KR","Malgun Gothic",system-ui,sans-serif;background:#f4f7f7;color:#1c2b2e;line-height:1.6}
.mr{max-width:960px;margin:0 auto;padding:24px 16px 48px}.mr-head h1{margin:.2em 0;font-size:1.8rem}.mr-kicker{margin:0;color:#0f6b6b;font-weight:700;font-size:.9rem}
.mr-card{background:#fff;border:1px solid #d8e3e3;border-radius:12px;padding:18px;margin:16px 0}.mr-card h2{margin:0 0 12px;font-size:1.15rem}
.mr-row{display:flex;flex-wrap:wrap;gap:16px}.mr-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
label{display:flex;flex-direction:column;gap:4px;font-size:.92rem}.mr-row label,.mr-consent{flex-direction:row;align-items:center;gap:6px}.wide{grid-column:1/-1}
input,select,textarea{font:inherit;padding:8px 10px;border:1px solid #c5d3d3;border-radius:8px;background:#fff;width:100%}.mr-row input,.mr-consent input{width:auto}
textarea{resize:vertical}.mr-note,.mr-foot{color:#5b6d70;font-size:.85rem}.mr-consent{margin-top:10px;font-weight:600}
.mr-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}button{font:inherit;padding:8px 14px;border-radius:8px;border:1px solid #0f6b6b;background:#fff;color:#0f6b6b;cursor:pointer}
button:disabled{opacity:.45;cursor:not-allowed}.mr-primary{background:#0f6b6b;color:#fff}
.mr-items{display:flex;flex-direction:column;gap:8px}.mr-item{display:grid;grid-template-columns:170px 130px 1fr 110px 36px;gap:6px;align-items:start}
.mr-item textarea{min-height:38px}.mr-item button{padding:6px}.mr-status{font-size:.9rem;color:#0f6b6b}.mr-status.warn{color:#9a5b00}
.mr-doc{border-top:2px solid #0f6b6b;margin-top:12px;padding-top:12px}.mr-doc h3{text-align:center;font-size:1.6rem;letter-spacing:.4em;margin:.2em 0}.mr-doc h4{margin:18px 0 6px}
.mr-doc table{width:100%;border-collapse:collapse;font-size:.92rem}.mr-doc th,.mr-doc td{border:1px solid #9fb2b2;padding:6px 8px;vertical-align:top;text-align:left}.mr-doc th{background:#e8eef0}
.mr-need{color:#b45309;font-weight:700}.mr-center{text-align:center}.mr-gap{margin-top:28px}.mr-right{text-align:right}.mr-sub{text-align:center;margin:0 0 10px}
@media (max-width:720px){.mr-item{grid-template-columns:1fr 1fr;padding-bottom:10px;border-bottom:1px dashed #c5d3d3}.mr-item textarea{grid-column:1/-1}}
@media print{body{background:#fff}.mr-head,.mr-card>h2,.mr-card:not(:last-of-type),.mr-actions,.mr-status,.mr-foot,#mrStep4{display:none}.mr-card{border:0;padding:0}.mr-doc{border:0}}`;

function clientMain(){
  const $=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const KEY='ekodi-merit-draft-v1';
  let items=[];let lastDoc='';
  const fieldLabel=key=>([...FIELDS,OTHER].find(field=>field.key===key)||OTHER).label;
  const writer=()=>document.querySelector('input[name="mrWriter"]:checked')?.value||'self';
  const person=()=>({name:$('mrName').value,birth:$('mrBirth').value,org:$('mrOrg').value,role:$('mrRole').value,addr:$('mrAddr').value,award:$('mrAward').value,nominator:$('mrNominator').value});
  const status=(text,warn)=>{const el=$('mrStatus');el.textContent=text||'';el.className='mr-status'+(warn?' warn':'')};
  function save(){try{localStorage.setItem(KEY,JSON.stringify({person:person(),items,writer:writer()}))}catch{}}
  function restore(){try{const data=JSON.parse(localStorage.getItem(KEY)||'null');if(!data)return;const p=data.person||{};
    for(const [id,key] of [['mrName','name'],['mrBirth','birth'],['mrOrg','org'],['mrRole','role'],['mrAddr','addr'],['mrNominator','nominator']])$(id).value=p[key]||'';
    if(p.award)$('mrAward').value=p.award;items=Array.isArray(data.items)?data.items:[];
    const radio=document.querySelector('input[name="mrWriter"][value="'+(data.writer==='nominator'?'nominator':'self')+'"]');if(radio)radio.checked=true;}catch{}}
  function renderItems(){
    const options=$('mrFieldOptions').innerHTML;
    $('mrItems').innerHTML=items.length?items.map((item,i)=>'<div class="mr-item" data-i="'+i+'"><select data-k="field" aria-label="분야">'+options+'</select><input data-k="period" aria-label="기간" placeholder="기간" value="'+esc(item.period)+'"><textarea data-k="text" aria-label="활동 내용">'+esc(item.text)+'</textarea><select data-k="evidence" aria-label="증빙"><option>증빙 있음</option><option>확인필요</option></select><button type="button" data-del="'+i+'" aria-label="삭제">✕</button></div>').join(''):'<p class="mr-note">분석된 활동이 여기에 표시됩니다. 분야·기간·증빙을 직접 고칠 수 있습니다.</p>';
    $('mrItems').querySelectorAll('.mr-item').forEach(row=>{const item=items[Number(row.dataset.i)];row.querySelector('[data-k="field"]').value=item.field;row.querySelector('[data-k="evidence"]').value=item.evidence==='증빙 있음'?'증빙 있음':'확인필요';});
  }
  $('mrItems').addEventListener('input',event=>{const row=event.target.closest('.mr-item');if(!row)return;const item=items[Number(row.dataset.i)];const k=event.target.dataset.k;if(!item||!k)return;item[k]=k==='text'?MASK(event.target.value):event.target.value;if(k==='field')item.fieldLabel=fieldLabel(item.field);save()});
  $('mrItems').addEventListener('click',event=>{const del=event.target.closest('[data-del]');if(!del)return;items.splice(Number(del.dataset.del),1);renderItems();save()});
  document.querySelectorAll('input[name="mrWriter"]').forEach(radio=>radio.addEventListener('change',()=>{$('mrConsentWrap').hidden=writer()!=='nominator';save()}));
  $('mrAnalyze').onclick=()=>{const found=EXTRACT($('mrRaw').value);if(!found.length){status('분석할 활동 문장을 찾지 못했습니다. 한 줄에 활동 하나씩 붙여넣어 보세요.',true);return}
    const known=new Set(items.map(item=>item.text.replace(/\s+/g,'')));let added=0;for(const item of found){const key=item.text.replace(/\s+/g,'');if(known.has(key))continue;known.add(key);items.push(item);added++}
    renderItems();save();status('활동 '+added+'건을 분야별로 분류했습니다. 분야·기간·증빙을 확인하고 고쳐 주세요.')};
  $('mrAddRow').onclick=()=>{items.push({field:OTHER.key,fieldLabel:OTHER.label,period:'',text:'',evidence:'확인필요'});renderItems();save()};
  ['mrName','mrBirth','mrOrg','mrRole','mrAddr','mrAward','mrNominator'].forEach(id=>$(id).addEventListener('input',save));
  let lastBlocks=null;
  function docHtml(result,p){lastBlocks=DOC_BLOCKS(result,p,new Date().getFullYear());return BLOCKS_HTML(lastBlocks)}
  $('mrBuild').onclick=()=>{
    if(writer()==='nominator'&&!$('mrConsent').checked){status('추천자가 작성할 때는 대상자 동의를 받았다는 확인이 필요합니다.',true);return}
    const p=person();const result=BUILD({person:p,items});
    if(!result.groups.length||!String(p.name).trim()){status(result.warnings.join(' '),true);return}
    lastDoc=docHtml(result,p);$('mrDoc').innerHTML=lastDoc;$('mrDoc').hidden=false;$('mrWord').disabled=false;$('mrHwpx').disabled=false;$('mrPrint').disabled=false;
    status(result.warnings.length?result.warnings.join(' '):'공적조서를 만들었습니다.',result.unverified>0);save();
  };
  $('mrWord').onclick=()=>{if(!lastDoc)return;const html='<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>body{font-family:"맑은 고딕";font-size:11pt}table{border-collapse:collapse;width:100%}th,td{border:1px solid #777;padding:4px}th{background:#e8eef0}h3,.mr-center,.mr-sub{text-align:center}.mr-right{text-align:right}.mr-need{color:#b45309}</style></head><body>'+lastDoc+'</body></html>';
    const blob=new Blob(['﻿',html],{type:'application/msword'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='공적조서_'+(person().name||'초안').trim()+'.doc';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)};
  function download(bytes,type,name){const blob=new Blob([bytes],{type});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
  $('mrHwpx').onclick=()=>{if(!lastBlocks)return;const who=(person().name||'초안').trim();const files=HWPX_FILES(lastBlocks,'공적조서 '+who,new Date().toISOString().replace(/\.\d{3}Z$/,'Z'));download(ZIP(files),'application/hwp+zip','공적조서_'+who+'.hwpx');status('한글(HWPX) 파일을 만들었습니다. 한글에서 바로 열어 수정할 수 있습니다.')};
  $('mrPrint').onclick=()=>window.print();
  $('mrClear').onclick=()=>{if(!confirm('이 브라우저에 임시저장된 입력을 모두 지울까요?'))return;try{localStorage.removeItem(KEY)}catch{}location.reload()};
  restore();$('mrConsentWrap').hidden=writer()!=='nominator';renderItems();
}

// Wrangler bundles with esbuild keepNames, which injects __name(fn,"name") calls into the
// function sources serialized below. Browsers have no __name, so the client defines it first
// (same remedy as funding-core.js NAME_PRELUDE). Found by the EKODI browser on 2026-12-03.
export const MERIT_NAME_PRELUDE='const __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});';
export const MERIT_JS=`(()=>{'use strict';${MERIT_NAME_PRELUDE}
const FIELDS=${JSON.stringify(MERIT_FIELDS)};const OTHER=${JSON.stringify(MERIT_OTHER_FIELD)};
${meritMaskSensitive.toString()}
${meritClassify.toString()}
${meritPeriod.toString()}
${meritHasEvidence.toString()}
${meritExtract.toString()}
${meritBuild.toString()}
${meritDocBlocks.toString()}
${meritBlocksHtml.toString()}
${meritXmlText.toString()}
${meritHwpxSection.toString()}
${meritCrc32.toString()}
${meritZip.toString()}
${meritHwpxFiles.toString()}
const HWPX_TPL=${JSON.stringify(MERIT_HWPX_TEMPLATE)};
const DOC_BLOCKS=meritDocBlocks;const BLOCKS_HTML=meritBlocksHtml;const ZIP=meritZip;const HWPX_FILES=(blocks,title,now)=>meritHwpxFiles(blocks,HWPX_TPL,title,now);const MASK=meritMaskSensitive;const EXTRACT=raw=>meritExtract(raw,FIELDS,OTHER);const BUILD=input=>meritBuild(input,FIELDS,OTHER);
(${clientMain.toString()})();
})();`;

export async function routeMerit(request){
  const url=new URL(request.url);
  if(!isMeritPath(url.pathname))return null;
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD'})});
  const head=request.method==='HEAD';
  const path=url.pathname.replace(/\/+$/,'')||PREFIX;
  if(path===PREFIX+'/app.js')return new Response(head?null:MERIT_JS,{headers:headers('text/javascript; charset=utf-8')});
  if(path===PREFIX+'/app.css')return new Response(head?null:MERIT_CSS,{headers:headers('text/css; charset=utf-8')});
  if(path===PREFIX)return new Response(head?null:meritPageHtml(),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP})});
  return Response.redirect(new URL(PREFIX+'/',url).toString(),302);
}
