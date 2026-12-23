// 토요모임 특별행사 나눔 순서지 (#13091, 2026-12-23): 말씀·묵상·나눔 질문·활동·기도.
// 아래는 처음 한 번만 심는 초안이다. 이후의 원본은 D1 이며, 운영관리자가 검토해 공개하기 전에는 관리자만 읽는다.
// 성경 본문은 플랫폼 성경 데이터(bible/data/krv, 개역한글)와 같은 글자를 쓴다. 테스트가 대조한다.
export const MISSION_SHARE_SEEDS=Object.freeze({'2026-12-26':Object.freeze([
  {title:'환영과 식사 기도',time:'17:00',body:`서로 이름을 부르며 인사합니다. 처음 온 분 곁에는 먼저 다가가 앉습니다.

식사 기도
한 해 동안 우리를 먹이시고 지켜 주신 하나님, 고맙습니다. 이 식탁에 함께 앉은 한 사람 한 사람을 귀하게 여기게 하시고, 오늘 자리를 함께하지 못한 이들도 기억하게 하소서. 예수님의 이름으로 기도합니다. 아멘.`},
  {title:'은혜의 식탁',time:'17:10',body:`식사하면서 편하게 이야기합니다. 한 가지만 골라도 좋습니다.
- 올해 누군가와 함께 먹은 밥 가운데 가장 기억에 남는 한 끼는?
- 올해 나를 웃게 한 사람은?
- 어릴 때 성탄절이나 연말에 먹던 음식은?`},
  {title:'카페로 이동',time:'18:30',body:'함께 걸으며 이동합니다. 장소는 당일 안내합니다.'},
  {title:'말씀 읽기',time:'18:45',body:`사도행전 2:46~47 (개역한글). 한 사람이 한 절씩 천천히 읽습니다.

46 날마다 마음을 같이 하여 성전에 모이기를 힘쓰고 집에서 떡을 떼며 기쁨과 순전한 마음으로 음식을 먹고
47 하나님을 찬미하며 또 온 백성에게 칭송을 받으니 주께서 구원 받는 사람을 날마다 더하게 하시니라`},
  {title:'말씀 묵상: 함께 먹는 복음',time:'18:55',body:`첫 교회의 모습은 뜻밖에 소박합니다. 함께 모이고, 집에서 떡을 떼고, 기쁘게 먹었습니다. 큰 건물도 특별한 순서도 나오지 않습니다. 성경은 그 평범한 밥상을 하나님을 찬미하는 자리로 기록합니다.

본문은 음식의 종류를 말하지 않고 마음을 말합니다. "기쁨과 순전한 마음"입니다. 잘 차린 상보다 꾸밈없이 내어 준 곁이 사람을 살립니다. 올해 우리가 나눈 밥 한 끼도 그런 자리였을지 모릅니다.

사람을 더하신 분은 주님이십니다. 우리가 할 일은 식탁에 자리를 하나 더 놓는 것입니다. 새해에 그 빈자리에 누가 앉으면 좋을지, 오늘 함께 생각해 봅니다.`},
  {title:'나눔 질문',time:'19:05',body:`한 사람이 2분쯤 이야기하고, 다른 사람은 끝까지 듣습니다. 말하고 싶지 않으면 "다음에 할게요" 하고 넘겨도 됩니다.
- 감사: 올해 하나님께, 또는 어떤 사람에게 고마웠던 일 한 가지는?
- 위로: 올해 힘들었지만 지나온 일이 있다면?
- 소망: 새해에 우리 식탁의 빈자리에 초대하고 싶은 사람은?`},
  {title:'활동: 감사 한 장, 소망 한 장',time:'19:30',body:`준비물: 엽서 크기 종이 한 사람에 두 장, 펜
- 첫 장에는 옆 사람에게 고마운 점을 한 문장으로 적어 선물합니다. 처음 만난 사이라면 환영의 말을 적습니다.
- 둘째 장에는 새해 소망을 한 줄로 적습니다. 이름은 적고 싶은 사람만 적습니다.
- 소망 카드는 가운데 모아 섞은 뒤 한 장씩 뽑습니다. 뽑은 카드의 소망을 위해 한 주 동안 기도합니다.`},
  {title:'함께 드리는 기도',time:'19:50',body:`한 가지씩 맡아 짧게 기도합니다.
- 한 해를 지켜 주신 은혜에 감사
- 아프거나 외로운 이웃, 고향을 떠나 지내는 이웃
- 새해에 곁을 내어 줄 용기

마침 기도
주님, 오늘의 식탁을 새해로 이어 가게 하소서. 받은 은혜를 혼자 간직하지 않고, 자리 하나를 더 놓는 사람으로 살게 하소서. 예수님의 이름으로 기도합니다. 아멘.`}
].map(Object.freeze))});
const CONTROL=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
export function shareSections(value){
  if(!Array.isArray(value)||!value.length||value.length>12)return null;
  const out=[];
  for(const item of value){
    if(!item||typeof item.title!=='string'||typeof item.body!=='string'||typeof item.time!=='string')return null;
    const title=item.title.normalize('NFC').trim(),body=item.body.normalize('NFC').replace(/\r\n?/g,'\n').trim(),time=item.time.trim();
    if(!title||[...title].length>60||[...body].length>2000||CONTROL.test(title+body)||(time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)))return null;
    out.push({title,time,body});
  }
  return out;
}
export const shareSchema=env=>env.DB.prepare(`CREATE TABLE IF NOT EXISTS ekodi_mission_saturday_event_share (
  board_id TEXT NOT NULL, meeting_date TEXT NOT NULL, sections_json TEXT NOT NULL, is_open INTEGER NOT NULL DEFAULT 0 CHECK(is_open IN (0,1)),
  updated_at TEXT NOT NULL, PRIMARY KEY(board_id,meeting_date))`);
export const shareSeeds=(env,boardId,stamp)=>Object.entries(MISSION_SHARE_SEEDS).map(([date,sections])=>env.DB.prepare(
  'INSERT OR IGNORE INTO ekodi_mission_saturday_event_share (board_id,meeting_date,sections_json,is_open,updated_at) VALUES (?,?,?,0,?)').bind(boardId,date,JSON.stringify(sections),stamp));
export async function readShare(env,boardId,date){
  const row=await env.DB.prepare('SELECT sections_json,is_open,updated_at FROM ekodi_mission_saturday_event_share WHERE board_id=? AND meeting_date=?').bind(boardId,date).first();
  if(!row)return null;
  let sections=[];try{sections=shareSections(JSON.parse(row.sections_json))||[];}catch{}
  return {open:Number(row.is_open)===1,sections,updatedAt:row.updated_at};
}
