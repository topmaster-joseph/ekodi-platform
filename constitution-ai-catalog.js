// EKODI-CONSTITUTION-AI-001 (owner instruction 2026-12-31): 에코디헌법AI가 쓰는 쉬운 헌법과 사이트 목록.
// CONSTITUTION.md가 유일한 정본이다. 이 파일은 풀이일 뿐 새 규칙을 만들지 않는다.
// 원문 버전이 GUIDE_VERSION과 달라지면 매일 점검이 '쉬운 풀이 갱신' 작업을 스스로 등록한다.
import lifecycle from './config/site-lifecycle-registry.json' with { type:'json' };
import ecosystem from './config/ecosystem-services.json' with { type:'json' };

export const GUIDE_VERSION='1.28.0';
export const CONSTITUTION_SOURCE_URL='https://github.com/topmaster-joseph/ekodi-platform/blob/main/CONSTITUTION.md';
const f=Object.freeze;
// 원문 전문과 글자까지 같아야 한다(test/constitution-ai.test.mjs가 대조한다).
export const PREAMBLE=f([
  '에코디는 하나님 앞에서 사람을 섬기기 위해 세워졌다.',
  '우리는 부름받아 모이고(에클레시아), 가진 것을 서로 나누며(코이노니아), 흩어져 이웃과 세계를 섬기고(디아스포라), 묶인 것을 풀어 다시 시작하게 한다(희년). 에코디가 바르게 가고 있는지는 이 네 기둥으로 살핀다.',
  '에코디를 맡은 사람은 주인이 아니라 청지기다. 맡은 사람은 바뀌어도 이 약속은 이어진다.',
  '기술과 인공지능은 사람을 돕는 도구다. 사람의 존엄과 자유, 동의를 앞서지 못하며, 마지막 책임은 사람이 진다.',
  '에코디는 사람을 붙잡아 두지 않는다. 저마다 바로 서고 서로 이어지도록 돕는다. 이 헌법의 모든 조항은 이 뜻에 따라 읽는다.'
]);
export const PILLARS=f([
  f({name:'에클레시아',plain:'부름받아 모이는 공동체',means:'예배와 말씀이 끊기지 않게 돕습니다.'}),
  f({name:'코이노니아',plain:'서로 나누는 사귐',means:'이웃과 지역이 함께 참여할 자리를 엽니다.'}),
  f({name:'디아스포라',plain:'흩어져 섬기는 삶',means:'언어와 거리를 넘어 사람에게 닿습니다.'}),
  f({name:'희년',plain:'묶인 것을 푸는 회복',means:'돈과 기술이 사람을 얽매지 않게 합니다.'}),
]);

// guard: auto = 공개 화면에서 매일 직접 잰다 / code = 저장소 자동검사가 지킨다 / human = 사람의 승인이 지킨다
export const ARTICLES=f([
  f({id:'open',title:'누구나 먼저 볼 수 있습니다',text:'공개 페이지는 로그인하지 않아도 열립니다. 로그인은 기능을 더해 줄 뿐, 문을 막지 않습니다.',example:'행사 안내를 보려고 회원가입을 할 필요가 없습니다.',source:'2A',guard:'auto',checks:f(['guest_open']),keywords:'공개 비회원 로그인없이 손님 접근 열람 보기 가입 회원가입 필수'}),
  f({id:'one-id',title:'한 사람에게 에코디 ID는 하나입니다',text:'구글, 카카오, 네이버, 이메일 중 무엇으로 들어와도 같은 한 사람으로 봅니다. 에코디는 구글이나 카카오의 비밀번호를 묻지 않습니다.',example:'어제는 카카오로, 오늘은 구글로 들어와도 연결된 계정이면 같은 나입니다.',source:'3A-1',guard:'auto',checks:f(['login_choice']),keywords:'로그인 아이디 계정 구글 카카오 네이버 이메일 비밀번호 통합'}),
  f({id:'consent',title:'내 정보는 내가 동의한 만큼만 나눕니다',text:'사이트들이 함께 쓰는 것은 에코디 ID와 로그인 확인뿐입니다. 이름, 연락처, 주소 같은 정보는 사이트마다, 항목마다 동의해야 전달됩니다. 거절해도 기본 이용은 막히지 않고, 동의는 언제든 거둘 수 있습니다.',example:'교회에 적은 연락처가 상인회에 저절로 넘어가지 않습니다.',source:'3A-3',guard:'code',checks:f([]),keywords:'개인정보 동의 철회 연락처 이름 주소 전화번호 공유 제공 거절 프라이버시 사생활'}),
  f({id:'return',title:'로그인하면 보던 곳으로 돌아옵니다',text:'로그인은 잠깐 들르는 문입니다. 마치면 로그인하기 직전에 보던 화면으로 되돌아갑니다. 이미 로그인했다면 다시 묻지 않습니다.',example:'신청서를 쓰다가 로그인하면 그 신청서로 돌아옵니다.',source:'3A',guard:'auto',checks:f(['login_return']),keywords:'로그인후 돌아가기 되돌아 다시로그인 직전 화면 이동'}),
  f({id:'free',title:'기본 이용은 무료이고, 유료는 선택입니다',text:'에코디 ID가 있으면 쓸 만한 기본 기능을 무료로 씁니다. 유료 구독은 원하는 사람만, 사이트별로 고릅니다. 숨은 요금이나 몰래 하는 유료 전환은 금지입니다.',example:'구독을 끊어도 무료 기능과 내 자료는 남습니다.',source:'3A-2',guard:'code',checks:f([]),keywords:'무료 유료 요금 구독 결제 돈 가격 해지 취소 환불 비용'}),
  f({id:'address',title:'주소는 ekodi.kr 하나로 찾습니다',text:'에코디 사이트는 ekodi.kr 뒤에 이름을 붙인 주소를 씁니다. 앞에 다른 이름이 붙은 옛 주소는 정리합니다.',example:'에코디교회는 ekodi.kr/church, 에코디통계는 ekodi.kr/stats입니다.',source:'2',guard:'auto',checks:f(['one_address']),keywords:'주소 도메인 링크 가짜 사칭 피싱 서브도메인 url'}),
  f({id:'no-tracking',title:'주소에 광고 추적 꼬리표를 남기지 않습니다',text:'광고가 붙인 추적 표시는 주소에서 지웁니다. 검색어나 페이지 번호처럼 화면에 필요한 값은 그대로 둡니다.',example:'광고를 누르고 들어와도 주소창은 깨끗합니다.',source:'3B',guard:'auto',checks:f(['clean_url']),keywords:'추적 광고 utm 쿠키 꼬리표 마케팅'}),
  f({id:'secure',title:'보안을 기본으로 갖춥니다',text:'비밀 열쇠와 내부 정보는 화면에 내보내지 않습니다. 화면에서 가리는 것만으로는 부족하므로, 볼 수 없는 정보는 서버에서 먼저 걸러 냅니다.',example:'다른 사이트가 에코디 화면을 몰래 덮어씌우지 못하게 막습니다.',source:'6',guard:'auto',checks:f(['browser_guard','no_secret']),keywords:'보안 해킹 안전 비밀 유출 암호 보호'}),
  f({id:'site-scope',title:'사이트마다 권한과 자료가 따로 있습니다',text:'한 사이트의 관리자가 다른 사이트의 관리자가 되지는 않습니다. 회원 자료와 권한은 그 사이트 안에만 있습니다.',example:'상인회 관리자가 교회 교인 명부를 볼 수 없습니다.',source:'3 · 3A-0',guard:'code',checks:f([]),keywords:'권한 관리자 자료 분리 회원명부 교인 등급 운영자'}),
  f({id:'ai-limit',title:'AI는 돕고, 결정은 사람이 합니다',text:'AI는 권한, 결제, 되돌리기 어려운 결정을 스스로 갖지 못합니다. 돈, 권한, 삭제, 비밀 열쇠, 헌법 변경은 최고관리자의 확인을 거칩니다.',example:'AI가 고칠 점을 찾아도 헌법은 스스로 바꾸지 못합니다.',source:'7 · 8D',guard:'human',checks:f([]),keywords:'ai 인공지능 자율 결정 승인 사람 최고관리자 통제'}),
  f({id:'ai-honest',title:'AI의 말만으로 사실이 되지는 않습니다',text:'"됐다", "적용했다"는 말에는 실제 증거가 있어야 합니다. 모르는 것은 모른다고 하고, 확인한 범위보다 넓게 말하지 않습니다.',example:'재지 못한 항목은 이 페이지에도 "확인 필요"로 표시합니다.',source:'8B-1 · 8C',guard:'code',checks:f([]),keywords:'거짓 사실 증거 확인 신뢰 정확 믿을 환각 출처'}),
  f({id:'change',title:'헌법은 정해진 절차로만 바뀝니다',text:'먼저 제안하고, 최고관리자가 승인하고, 기록과 되돌릴 방법을 남긴 뒤에 고칩니다. 누구도 슬쩍 고칠 수 없습니다.',example:'지난 개정은 모두 개정 기록에서 볼 수 있습니다.',source:'9',guard:'human',checks:f([]),keywords:'개정 변경 바꾸 수정 절차 제안 승인 의견 헌법'}),
  f({id:'succession',title:'맡은 사람이 바뀌어도 약속은 이어집니다',text:'최고관리자가 맡을 수 없게 되면, 미리 정한 세 사람 가운데 두 사람 이상이 함께 확인해야 승계가 시작됩니다. 후임자는 교회와 선교회의 확인을 거칩니다. AI는 후임자가 될 수도, 정할 수도 없습니다.',example:'한 사람이 혼자 최고관리자 자리를 가져갈 수 없습니다.',source:'14',guard:'human',checks:f([]),keywords:'승계 후임 청지기 대행 비상 최고관리자'}),
  f({id:'breach',title:'정보가 새면 숨기지 않고 알립니다',text:'개인정보 유출을 알게 되면 72시간 안에 알리는 것이 원칙입니다. 무엇이 샜는지, 지금 무엇을 하면 되는지 쉬운 말로 전합니다.',example:'AI가 "알리지 않아도 된다"고 혼자 정할 수 없습니다.',source:'15',guard:'human',checks:f([]),keywords:'유출 해킹 사고 통지 신고 개인정보 72시간'}),
  f({id:'children',title:'아이들을 먼저 보호합니다',text:'만 14세 미만은 보호자의 동의 없이 가입하거나 개인정보를 맡길 수 없습니다. 아이를 알아볼 수 있는 사진도 보호자의 동의가 있어야 올립니다. 공개 페이지는 누구나 볼 수 있습니다.',example:'보호자 동의 절차가 준비되지 않은 곳에서는 만 14세 미만의 가입을 받지 않습니다.',source:'16',guard:'human',checks:f([]),keywords:'아동 아이 어린이 청소년 미성년 보호자 부모 사진 14세'}),
  f({id:'appeal',title:'결정이 이상하면 다시 살펴 달라고 할 수 있습니다',text:'에코디나 AI의 결정에 이유를 묻고 다시 검토해 달라고 할 수 있습니다. 마지막 판단은 사람이 하고, 30일 안에 이유와 함께 답합니다. 로그인도 비용도 필요 없습니다.',example:'신청이 거절되었다면 이유를 묻고 재검토를 청할 수 있습니다. 문의처는 개인정보처리방침에 있습니다.',source:'17',guard:'human',checks:f([]),keywords:'이의 항의 불만 거절 재검토 설명 차단 삭제 문의'}),
]);

export const CHECKS=f({
  guest_open:f({label:'로그인 없이 열림',article:'open'}),
  one_address:f({label:'옛 주소를 쓰지 않음',article:'address'}),
  login_choice:f({label:'한 회사 로그인만 두지 않음',article:'one-id'}),
  login_return:f({label:'로그인 뒤 제자리로',article:'return'}),
  clean_url:f({label:'추적 꼬리표 제거',article:'no-tracking'}),
  browser_guard:f({label:'기본 보안 표시',article:'secure'}),
  no_secret:f({label:'비밀 열쇠 노출 없음',article:'secure'}),
});

// 등록부 두 곳에 아직 없는 공개 화면. 등록부에 오르면 중복은 주소 기준으로 합쳐진다.
const EXTRA=f([['guro','구로마을 연명부'],['village','에코디 마을공동체'],['jubilee','희년세상협동조합'],['open','열린유통협동조합'],['qtin','큐티인 신청'],['cgmurrc','청계면 도시재생 주민협의체'],['funding','에코디 펀딩'],['stats','에코디통계'],['trend','에코디 트렌드'],['admission','에코디입시'],['constitution','에코디헌법']]);
const NOT_PUBLIC=new Set(['my','mail','space']);
export function constitutionSites(){
  const out=new Map(),add=(id,name,url)=>{let p;try{const u=new URL(url);if(u.hostname!=='ekodi.kr')return;p=u.pathname.replace(/\/+$/,'')}catch{return}
    if(p&&!out.has(p))out.set(p,f({id:p.slice(1).replace(/\//g,'--'),name,path:p}))};
  for(const s of lifecycle.existingWorkspaceSites)if(s.lifecycleState!=='retired')add(s.id,s.name,s.canonicalUrl);
  // 준비 중 서비스는 아직 공개 약속의 대상이 아니다. 에코디선교회는 이미 운영 중이라 따로 넣는다.
  for(const s of ecosystem.services)if(['live','beta'].includes(s.status)&&!NOT_PUBLIC.has(s.id))add(s.id,s.name,s.url);
  add('mission','에코디선교회','https://ekodi.kr/ekodimission');
  for(const [id,name] of EXTRA)add(id,name,'https://ekodi.kr/'+id);
  return f([...out.values()]);
}
