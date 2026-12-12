// EKODI TREND areas (2026-12-12, owner: "세계·대한민국을 세계 전체·동남아·북유럽… / 대한민국 전체·경상도·충청도…로
// 세분화하고 우리 지역은 무안으로"). World areas use the Wikipedia language editions spoken there as an
// attention proxy (labelled as such — page views are per language, not per country). Korean areas use
// the official KOSIS 시도 names served by /stats; keyword interest below the national level has no
// public API, so Korean area views show official regional statistics beside national interest.
const w=(id,ko,en,langs,note)=>Object.freeze({id,ko,en,langs:Object.freeze(langs),note});
export const WORLD_AREAS=Object.freeze([
  w('all','세계 전체','Whole world',['ko','en'],'한국어·영어 위키백과'),
  w('eastasia','동아시아','East Asia',['ja','zh'],'일본어·중국어 위키백과'),
  w('sea','동남아','Southeast Asia',['vi','th','id','ms'],'베트남어·태국어·인도네시아어·말레이어 위키백과'),
  w('southasia','남아시아','South Asia',['hi','bn'],'힌디어·벵골어 위키백과'),
  w('mideast','중동','Middle East',['ar','fa','tr'],'아랍어·페르시아어·튀르키예어 위키백과'),
  w('westeu','서유럽','Western Europe',['de','fr','nl'],'독일어·프랑스어·네덜란드어 위키백과'),
  w('northeu','북유럽','Northern Europe',['sv','no','da','fi'],'스웨덴어·노르웨이어·덴마크어·핀란드어 위키백과'),
  w('southeu','남유럽','Southern Europe',['it','el'],'이탈리아어·그리스어 위키백과'),
  w('easteu','동유럽','Eastern Europe',['ru','pl','uk','cs'],'러시아어·폴란드어·우크라이나어·체코어 위키백과'),
  w('anglo','영어권','English-speaking',['en'],'영어 위키백과(북미·영국·호주 등)'),
  w('latam','중남미·이베리아','Latin America & Iberia',['es','pt'],'스페인어·포르투갈어 위키백과(스페인·포르투갈 포함)')
]);
const k=(id,ko,en,provinces)=>Object.freeze({id,ko,en,provinces:Object.freeze(provinces)});
export const KOREA_AREAS=Object.freeze([
  k('all','대한민국 전체','All Korea',['전국']),
  k('capital','수도권','Capital area',['서울특별시','인천광역시','경기도']),
  k('gangwon','강원도','Gangwon',['강원특별자치도']),
  k('chungcheong','충청도','Chungcheong',['대전광역시','세종특별자치시','충청북도','충청남도']),
  k('jeolla','전라도','Jeolla',['전북특별자치도','전남광주통합특별시']),
  k('gyeongsang','경상도','Gyeongsang',['부산광역시','대구광역시','울산광역시','경상북도','경상남도']),
  k('jeju','제주도','Jeju',['제주특별자치도'])
]);
export const WIKI_LANGS=Object.freeze([...new Set(WORLD_AREAS.flatMap(a=>a.langs))]);
export const worldArea=id=>WORLD_AREAS.find(a=>a.id===id)||WORLD_AREAS[0];
export const koreaArea=id=>KOREA_AREAS.find(a=>a.id===id)||KOREA_AREAS[0];
