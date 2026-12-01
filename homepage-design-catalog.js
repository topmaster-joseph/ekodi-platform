// Versioned modular design grammar. Counts represent renderable definitions,
// not a claim of independently commissioned photographs or bespoke artworks.
export const HOMEPAGE_DESIGN_VERSION = '2026-12-01.1';
export const DESIGN_ROLES = Object.freeze(['hero','about','services','gallery','news','events','contact','links','process','faq']);
// Authored spatial profiles: kind, text fraction, media aspect, anchor, frame.
// Each row changes geometry; palette variations are never counted as modules.
const SPATIAL = [
 ['에디토리얼 스플릿','split',42,'4/5','start','plain'],['와이드 스토리','split',58,'16/9','start','plain'],['리버스 아틀리에','reverse',38,'3/4','end','arch'],['센터 포스터','poster',100,'16/7','center','plain'],['전면 파노라마','panorama',100,'21/9','start','plain'],
 ['대형 타이포','type',70,'1/1','start','circle'],['비대칭 화보','offset',36,'4/5','end','plain'],['갤러리 월','mosaic',45,'1/1','start','tile'],['사이드 레일','rail',30,'3/4','start','plain'],['아치 쇼케이스','split',48,'3/4','center','arch'],
 ['컴팩트 스튜디오','split',50,'1/1','center','inset'],['롱폼 리포트','rail',24,'16/9','start','inset'],['인덱스 저널','type',80,'4/3','start','inset'],['와이드 매거진','poster',100,'21/9','start','inset'],['포트레이트 스테이지','reverse',45,'2/3','center','plain'],
 ['듀오 쇼케이스','mosaic',50,'3/2','center','plain'],['여백의 포스터','poster',78,'4/3','center','arch'],['좌측 피처','split',34,'3/2','start','tile'],['우측 피처','reverse',60,'16/10','end','tile'],['라운드 인비테이션','poster',82,'1/1','center','circle'],
 ['프레임드 스토리','offset',50,'16/10','start','inset'],['다큐멘터리','panorama',76,'16/10','end','inset'],['세로 전시','rail',36,'2/3','end','arch'],['워드마크 포스터','type',100,'16/7','center','plain'],['캔버스 스플릿','split',62,'5/4','start','arch'],
 ['포토 인덱스','mosaic',32,'4/5','end','inset'],['시네마 밴드','panorama',100,'24/9','center','tile'],['두 기둥의 서사','reverse',50,'4/5','start','inset'],['라이트 테이블','offset',62,'1/1','center','plain'],['포커스 레일','rail',42,'1/1','center','circle'],
 ['노트와 이미지','split',56,'3/2','end','inset'],['장면의 여백','poster',66,'16/10','end','plain'],['대담한 프런트','type',60,'2/3','end','tile'],['가로 기록','panorama',84,'3/1','start','inset'],['스몰 갤러리','mosaic',60,'4/3','start','arch'],
 ['코너 에디션','offset',44,'3/4','start','arch'],['아카이브 레일','rail',28,'5/4','center','tile'],['라운드 스플릿','reverse',34,'1/1','start','circle'],['이벤트 빌보드','poster',94,'18/7','start','tile'],['피처와 캡션','split',46,'16/10','end','plain'],
 ['수평 전시장','mosaic',40,'21/9','center','inset'],['하프 포스터','type',52,'3/4','center','arch'],['프라이빗 살롱','reverse',54,'5/4','end','arch'],['풀블리드 에세이','panorama',68,'16/9','end','plain'],['정방형 아틀리에','offset',56,'1/1','end','tile'],
 ['분할 아카이브','rail',32,'4/5','start','circle'],['롱 프레임','split',28,'2/3','center','inset'],['스테이지 노트','poster',72,'3/2','start','arch'],['조형적 인덱스','type',88,'1/1','end','circle'],['시그니처 콜라주','mosaic',54,'3/4','end','tile']
];
export const DESIGN_LAYOUTS = Object.freeze(SPATIAL.map((s,i)=>Object.freeze({id:i+1,name:s[0],kind:s[1],textShare:s[2],aspect:s[3],anchor:s[4],frame:s[5]})));
const FIELDS = [
 ['personal','개인·전문가','personal','프로필,활동,작품,경험,관점,연락,발표,프로젝트,기록,소개','활동과 작품을 담는 절제된 인물 중심 이미지'],
 ['franchise','프랜차이즈·지점','business','지점소개,공간,이용안내,방문,서비스,소식,예약안내,지역,메뉴안내,연락','지점 공간과 지역의 실제 사진 중심'],
 ['brand','브랜드·매장','business','브랜드,제품과 공간,이야기,서비스,소식,방문,제작,활동,기록,연락','브랜드의 실제 재료와 공간을 보여 주는 화보'],
 ['food','음식·외식','business','음식과 공간,가게소개,메뉴안내,방문,소식,모임,재료,이용안내,기록,연락','음식의 질감과 자연광, 실제 매장 사진'],
 ['build','건축·인테리어','business','공간과 작업,작업소개,시공안내,과정,소식,현장,재료,활동,기록,문의','건축선과 재료, 실제 작업 사진의 넓은 구도'],
 ['service','서비스·교육','business','서비스소개,프로그램,이용안내,교육활동,소식,일정,과정,공간,기록,문의','서비스와 교육 현장의 실제 모습, 읽기 좋은 구성'],
 ['farm','농수산·직판','business','산지와 생산,소개,상품안내,과정,소식,일정,재료,활동,기록,연락','산지와 제철 재료의 실제 사진, 자연스러운 색감'],
 ['nonprofit','교회·단체·비영리','community','사명과 공동체,모임소개,활동안내,함께하기,소식,일정,나눔,공간,기록,연락','공동체의 실제 활동과 장소, 따뜻한 인물 사진'],
 ['institution','기관·학교','institution','기관소개,사업안내,교육안내,활동,소식,일정,과정,공간,기록,연락','기관의 공간과 활동을 담은 정돈된 기록 사진'],
 ['organization','협회·조직','organization','조직소개,주요활동,참여안내,협력,소식,일정,과정,지역,기록,연락','조직의 실제 활동과 지역을 연결하는 이미지'],
 ['event','행사·프로젝트','event','행사소개,목적,참여안내,프로그램,소식,일정,준비,장소,기록,연락','행사 고유의 포스터 감각과 실제 장소 이미지']
];
export const DESIGN_FIELDS=Object.freeze(FIELDS.map(f=>Object.freeze({id:f[0],name:f[1],audience:f[2],topics:Object.freeze(f[3].split(',')),imageDirection:f[4],layoutOffset:({personal:0,franchise:7,brand:13,food:19,build:24,service:31,farm:37,nonprofit:4,institution:10,organization:28,event:43})[f[0]],lead:({personal:1,franchise:2,brand:0,food:1,build:1,service:3,farm:1,nonprofit:3,institution:4,organization:4,event:3})[f[0]]})));
export const COMMON_DESIGN_MODULES=Object.freeze(DESIGN_ROLES.flatMap(role=>DESIGN_LAYOUTS.map(layout=>Object.freeze({id:`common-${role}-${String(layout.id).padStart(2,'0')}`,role,layout:layout.id,name:layout.name,version:HOMEPAGE_DESIGN_VERSION}))));
export const DESIGN_NARRATIVE_ORDERS=Object.freeze([
 ['about','gallery','contact','events','news'],['gallery','about','events','news','contact'],
 ['contact','about','gallery','news','events'],['about','events','gallery','contact','news'],
 ['news','about','gallery','events','contact'],['events','about','contact','gallery','news'],
 ['gallery','contact','about','news','events'],['about','news','events','gallery','contact'],
 ['news','gallery','about','contact','events'],['contact','gallery','events','about','news']
]);
export function fieldSectionOrder(field,index,orders){
 const base=orders[Math.floor((index-1)/50)]||orders[0];
 return base.slice(field.lead).concat(base.slice(0,field.lead));
}
export function defaultHomepageDesignControls(seed,order){
 return {theme:seed%10,font:seed%3===0?'serif':'sans',density:'balanced',aspect:'auto',alignment:'auto',radius:'auto',order:order.slice()};
}
export function fieldDesignModules(fieldId){
 const field=DESIGN_FIELDS.find(f=>f.id===fieldId)||DESIGN_FIELDS[0];
 return Array.from({length:500},(_,i)=>{
  const narrative=Math.floor(i/50),layout=DESIGN_LAYOUTS[(i+field.layoutOffset)%50];
  return {id:`${field.id}-${String(i+1).padStart(3,'0')}`,field:field.id,index:i+1,narrative,
   layout:layout.id,name:`${field.topics[narrative]} · ${layout.name}`,imageDirection:field.imageDirection,
   sectionOrder:fieldSectionOrder(field,i+1,DESIGN_NARRATIVE_ORDERS),version:HOMEPAGE_DESIGN_VERSION};
 });
}

export const DESIGN_ENTITLEMENTS=Object.freeze({
 S1:Object.freeze({designs:50,common:50,theme:false,compose:false,tune:false,label:'추천 디자인 50 · 콘텐츠 자동 보정'}),
 S2:Object.freeze({designs:500,common:200,theme:true,compose:false,tune:false,label:'분야별 500 · 색감·서체 프리셋 · 공통 모듈 200'}),
 S3:Object.freeze({designs:500,common:500,theme:true,compose:true,tune:false,label:'전체 모듈 · 섹션별 조합·순서 · 여백 프리셋'}),
 S4:Object.freeze({designs:500,common:500,theme:true,compose:true,tune:true,label:'전체 모듈 · 사진 비율·정렬·모서리 세밀 조정'})
});
export function designSeed(value){let n=2166136261;for(const c of String(value)){n^=c.charCodeAt(0);n=Math.imul(n,16777619);}return n>>>0;}
export function resolveHomepageDesign(site={},slug='',preference=site.design){
 const plan=Object.hasOwn(DESIGN_ENTITLEMENTS,site.plan)?site.plan:'S1',rights=DESIGN_ENTITLEMENTS[plan];
 const raw=preference&&typeof preference==='object'?preference:{};
 const field=DESIGN_FIELDS.find(f=>f.id===raw.field)||DESIGN_FIELDS.find(f=>f.id===({business:'brand',personal:'personal',institution:'institution',community:'nonprofit',organization:'organization',event:'event'})[site.audience])||DESIGN_FIELDS[2];
 const seed=designSeed(slug||site.display_name||'homepage');
 const index=Number.isInteger(raw.index)&&raw.index>=1&&raw.index<=rights.designs?raw.index:seed%rights.designs+1;
 const module=fieldDesignModules(field.id)[index-1];
 const defaults=defaultHomepageDesignControls(seed,module.sectionOrder);
 const modules={};if(rights.common>50&&raw.modules&&typeof raw.modules==='object')for(const [role,id] of Object.entries(raw.modules)){const m=COMMON_DESIGN_MODULES.find(m=>m.id===id&&m.role===role);if(m&&COMMON_DESIGN_MODULES.indexOf(m)<rights.common)modules[role]=m.layout;}
 const order=[];if(rights.compose&&Array.isArray(raw.order))for(const role of raw.order)if(DESIGN_ROLES.includes(role)&&role!=='hero'&&!order.includes(role))order.push(role);
 for(const role of defaults.order)if(!order.includes(role))order.push(role);
 return {plan,rights,field,module,seed,artSeed:designSeed((slug||site.display_name||'homepage')+'|'+field.id),modules,order,theme:rights.theme&&Number.isInteger(raw.theme)&&raw.theme>=0&&raw.theme<10?raw.theme:defaults.theme,font:rights.theme&&['sans','serif','rounded'].includes(raw.font)?raw.font:defaults.font,density:rights.compose&&['compact','balanced','airy'].includes(raw.density)?raw.density:defaults.density,aspect:rights.tune&&['auto','1/1','4/5','16/9'].includes(raw.aspect)?raw.aspect:defaults.aspect,alignment:rights.tune&&['auto','start','center','end'].includes(raw.alignment)?raw.alignment:defaults.alignment,radius:rights.tune&&['auto','square','soft','round'].includes(raw.radius)?raw.radius:defaults.radius};
}
