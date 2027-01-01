// First-party 에코디선교회·에코디교회 official notices published from a reviewed source release
// (MISSION-OFFICIAL-NOTICE-001). Same contract as church-monthly-official-news.js:
// one post per source key, no HTTP write route, and a human edit or deletion on the
// board is final. Texts must hold no private contacts, health details or bank data.
import { ensureShareSchema } from './board-post-share.js';
export const MISSION_NOTICE_PUBLISHER='system:mission-official-notice';
export const MISSION_NOTICE_CATEGORY='mission-notice';
const SITES=Object.freeze({
  ekodimission:Object.freeze({publisher:MISSION_NOTICE_PUBLISHER,category:MISSION_NOTICE_CATEGORY,index:'idx_ekodi_board_mission_official_notice'}),
  ekodichurch:Object.freeze({publisher:'system:church-official-letter',category:'notice',index:'idx_ekodi_board_church_official_letter'})
});

export const MISSION_OFFICIAL_NOTICES=Object.freeze([
  // 2026-12-29 소유자 지시: 한국외국인선교회 본부에 보낸 1~2월 기도편지를 선교회 사이트에 등록한다.
  Object.freeze({key:'prayer-letter-2027-01-02',publishedAt:'2026-12-29T14:07:00+09:00',
    title:'2027년 1~2월 기도편지',
    // 소유자 지시(2026-12-29): 성탄사진을 더하고 공유할 수 있게 한다. 두 사진은 /mission/christmas/2026 에 이미 공개된 것이다.
    shareToken:'prayer-letter-2027-01-02',
    // 2026-12-30 선교여행 일정 변경(1월 18~21일 → 17~20일)을 이미 게시된 글에도 반영한다. 이 구절만 바꾼다.
    corrections:Object.freeze([Object.freeze({from:'1월 18일부터 21일까지 3박 4일 일정으로',to:'1월 17일 주일 저녁에 떠나 20일에 돌아오는 3박 4일 일정으로'})]),
    photos:Object.freeze([
      Object.freeze({name:'12월 25일 성탄 축하모임을 마치고 함께',url:'https://ekodi.kr/mission/assets/christmas-2026-prep-26.jpg',size:226538}),
      Object.freeze({name:'12월 25일 성탄 기념식사',url:'https://ekodi.kr/mission/assets/christmas-2026-prep-34.jpg',size:223506})
    ]),
    body:`한국외국인선교회 무안지부 · 에코디선교회 정찬균 목사

주님의 이름으로 문안드립니다. 한 해를 지켜 주신 하나님께 감사드리며, 새해에도 본부와 모든 지부 위에 주님의 은혜가 가득하기를 기도합니다.

[지난 두 달의 소식]

■ 작은 모임을 이어 왔습니다
매주 토요일 오전 11시 토요모임에 8명 안팎이 모여 말씀과 교제를 나누고 있습니다. 일요일부터 목요일까지는 밤 11시 30분에 심야기도회로 모여 지역과 열방을 위해 기도합니다.

■ 이웃에게 연탄을 전했습니다
12월 5일 토요모임은 목포무지개교회와 함께한 연탄봉사로 드렸습니다. 비가 내리는 중에도 무사히 마치게 하셨습니다.

■ 성탄의 기쁨을 함께 나누었습니다
12월 25일 오전에는 에코디교회에서 목포 언약교회와 연합으로 성탄축하예배를 드리고, 오후에는 청계면의 한 식당에서 축하모임과 기념식사를 가졌습니다. 두 공동체가 한 식탁에 둘러앉은 감사한 날이었습니다.

[1~2월 사역 계획]

■ 후쿠오카 선교여행을 준비합니다
1월 17일 주일 저녁에 떠나 20일에 돌아오는 3박 4일 일정으로, ‘경계를 넘어, 복음으로 함께 살아가기’라는 주제 아래 의견을 모으고 있습니다. 현지 교회와 유학생 지원기관을 찾아 배우고 협력할 길을 살피려 합니다.

■ 새 학기 유학생 사역을 준비합니다
겨울방학 동안 토요모임을 정비하여, 3월에 국립목포대학교 외국인 유학생들을 말씀과 식탁으로 맞이하고자 합니다.

[기도제목]

1. 국립목포대학교 유학생과 무안의 외국인 이웃들을 만날 길이 열리고, 그 만남이 복음으로 이어지게 하소서.
2. 토요모임이 외국인 이웃이 편히 찾아와 머무는 말씀과 환대의 공동체로 자라게 하소서.
3. 후쿠오카 선교여행의 참가자와 방문지, 재정과 안전을 주님께서 인도하소서.
4. 통역과 돌봄으로 함께 섬길 동역자를 보내 주소서.
5. 지역 교회들과의 연합이 새해에도 이어져 무안과 목포를 함께 섬기게 하소서.

멀리 떨어져 있어도 서로를 위한 기도 안에서 한 몸임을 믿습니다. 무안지부도 본부와 각 지부의 사역을 위해 기도하겠습니다.

2026년 12월
한국외국인선교회 무안지부 정찬균 목사 드림`}),
  // 2027-01-01 소유자 지시: 기도편지의 에코디교회 후원자용. 주보·교회소식으로 확인된 사실만 쓴다.
  Object.freeze({site:'ekodichurch',key:'supporter-letter-2027-01-02',publishedAt:'2027-01-01T01:25:00+09:00',
    title:'2027년 1~2월 후원자 기도편지',
    shareToken:'supporter-letter-2027-01-02',
    // 2027-01-01 소유자 지시: 수입·지출 공개 줄을 뺀다. 이미 게시된 글에서도 이 줄만 지운다.
    corrections:Object.freeze([Object.freeze({from:'\n수입·지출 공개 https://ekodi.kr/ekodichurch/accounting',to:''})]),
    photos:Object.freeze([
      Object.freeze({name:'12월 25일 목포 언약교회와 함께한 성탄',url:'https://ekodi.kr/mission/assets/christmas-2026-prep-26.jpg',size:226538}),
      Object.freeze({name:'12월 5일 목포무지개교회와 함께한 연탄봉사',url:'https://ekodi.kr/volunteer/assets/coal-2026/20.jpg',size:117944})
    ]),
    body:`사랑하는 후원자님께

새해 첫날, 주님의 이름으로 문안드립니다. 지난 한 해 무안 청계면의 작은 교회를 기억하고 기도와 나눔으로 함께해 주셔서 고맙습니다. 후원자님의 손길이 있어 저희는 예배의 자리를 지키고 이웃의 곁으로 나아갈 수 있었습니다.

[지난 두 달의 소식]

■ 감사로 한 해의 열매를 돌아보았습니다
11월 22일 추수감사주일에는 받은 은혜를 헤아리며 감사 제목을 나누었습니다. 그다음 주일부터는 대림절을 지키며 다시 오실 주님을 기다렸습니다.

■ 날마다 같은 말씀을 폅니다
온 교우가 ‘에코디 매일묵상’으로 같은 본문을 읽고 있습니다. 고린도전서와 예레미야애가, 요한서신을 지나 새해에는 열왕기상을 함께 읽습니다. 일요일부터 목요일까지는 밤 11시 30분에 모여 기도합니다.

■ 언어의 문턱을 낮추었습니다
온라인 예배에 영어, 중국어, 일본어, 베트남어, 몽골어 자막을 더했습니다. 한국어가 낯선 이웃도 자기 언어로 말씀을 만나기를 바라는 마음입니다.

■ 이웃 교회와 손을 잡았습니다
12월 5일에는 목포무지개교회와 함께 빗속에서 이웃집에 연탄을 날랐습니다. 성탄절에는 목포 언약교회와 연합으로 예배드리고, 에코디선교회가 마련한 식탁에서 기쁨을 나누었습니다.

[1~2월 계획]

■ 1월 10일 주일에는 엘림전원교회와 연합으로 예배드립니다.
■ 매주 일요일 오전 11시 주일예배와 매일묵상을 이어 가며, 새해에 만날 이웃을 위해 기도로 준비합니다.

[기도제목]

1. 새해에도 말씀과 기도 위에 든든히 서는 교회가 되게 하소서.
2. 외로운 이웃과 한국어가 낯선 이웃이 교회에서 따뜻한 자리를 만나게 하소서.
3. 이웃 교회들과의 연합이 지역을 섬기는 힘이 되게 하소서.
4. 몸과 마음이 아픈 교우와 이웃들을 주님께서 회복시켜 주소서.
5. 교회의 살림을 채워 주시고, 맡겨 주신 후원을 바르고 투명하게 쓰게 하소서.

기도제목이 있으시면 언제든 들려주십시오. 저희도 후원자님의 가정과 일터를 위해 기도하겠습니다. 기부금영수증이 필요하신 분은 교회로 연락해 주시면 안내해 드리겠습니다.

새해에도 주님의 평강이 늘 함께하시기를 빕니다.

2027년 1월 1일
에코디교회 정찬균 목사 드림

교회 이메일 ekodichurch@gmail.com`}),
  // 2027-01-01 소유자 지시: 에코디교회·에코디선교회 신년 메시지를 각 공지에 등록한다. 이미 공개된 사실만 쓴다.
  Object.freeze({site:'ekodichurch',key:'new-year-2027-church',publishedAt:'2027-01-01T08:50:00+09:00',
    title:'2027년 신년 메시지: 작심삼일이면 사흘마다 다시',
    shareToken:'new-year-2027-church',
    body:`사랑하는 에코디교회 교우 여러분

새해 복 많이 받으십시오. 달력은 새것이 되었는데 거울 속 얼굴은 어제 그대로입니다. 그래도 괜찮습니다. 지난해 예레미야애가에서 읽었듯, 아침마다 새로운 것은 우리 얼굴이 아니라 주님의 긍휼입니다.

[지난해를 돌아보며]

한가위에는 열린식탁을 폈고, 성탄에는 목포 언약교회와 함께 예배드렸습니다. 12월에는 빗속에서 연탄을 나르며 배웠습니다. 사랑은 맑은 날까지 기다려 주지 않는다는 것을요. 밤 11시 30분, 세상이 야식을 고민할 때 우리는 기도로 모였습니다. 기도 마치고 야식까지 드신 분이 계셔도 묻지 않겠습니다.

돌아보면 우리가 잘 버틴 한 해라기보다, 주님이 우리를 놓지 않으신 한 해였습니다.

[새해, 세 가지를 권합니다]

■ 말씀묵상, 작심삼일이면 사흘마다 다시 작심합시다
일 년에 백스물두 번만 결심하면 됩니다. 말씀은 밀린 고지서가 아니라 오늘 차려진 밥상입니다. 어제 끼니를 걸렀다고 오늘 밥상을 물리는 사람은 없습니다. 밀린 날은 은혜에 맡기고, 오늘 본문부터 펴십시오.

■ 교제, ‘읽음’ 표시에서 한 걸음 더 나아갑시다
단톡방의 숫자 1이 사라졌다고 외로움까지 사라지지는 않습니다. 이모티콘 열 개보다 “밥 먹었어요?” 한마디가 더 따뜻할 때가 있습니다. 한 주에 한 사람, 이름을 부르며 안부를 물읍시다.

■ 일상, 월요일에도 교인으로 삽시다
주일의 ‘아멘’은 월요일의 말투에서 확인됩니다. 가정과 일터, 운전대 앞이 우리의 예배당입니다. 특히 운전대 앞이 그렇습니다.

새해에 처음 함께 펴는 책은 열왕기상입니다. 그 안에는 지쳐 쓰러진 엘리야가 나옵니다. 하나님은 그를 꾸짖기 전에 먼저 재우시고 먹이셨습니다(열왕기상 19장). 올 한 해, 달리다 지치면 주님 곁에서 쉬고, 먹고, 다시 일어납시다. 우리에게는 함께 일어날 식구가 있습니다.

교우 여러분의 가정과 일터에 주님의 평강이 가득하기를 축복합니다.

2027년 1월 1일
에코디교회 정찬균 목사 드림`}),
  Object.freeze({key:'new-year-2027-mission',publishedAt:'2027-01-01T08:50:00+09:00',
    title:'2027년 신년 메시지: 여권보다 먼저 현관문을',
    shareToken:'new-year-2027-mission',
    body:`사랑하는 에코디선교회 가족과 동역자 여러분

새해 복 많이 받으십시오. 선교라고 하면 흔히 비행기부터 떠올립니다. 그런데 지난 한 해 우리가 가장 자주 넘은 국경은 공항이 아니라 현관 문턱이었습니다.

[지난해를 돌아보며]

토요일이면 여덟 명 안팎이 모여 말씀과 교제를 나누었습니다. 큰 숫자는 아니지만, 서로의 이름을 다 부를 수 있는 숫자입니다. 12월에는 목포무지개교회와 함께 빗속에서 연탄을 날랐고, 성탄에는 두 공동체가 한 식탁에 둘러앉았습니다. 함께 먹는 밥에는 통역이 필요 없다는 것도 다시 배웠습니다.

우리가 선교를 해냈다기보다, 하나님이 하시는 일에 숟가락 하나 얹은 한 해였습니다. 그 숟가락을 얹게 하신 것이 은혜입니다.

[새해, 세 가지를 권합니다]

■ 말씀묵상, 보내심을 받기 전에 먼저 들읍시다
휴대폰은 밤마다 충전하면서 영혼은 배터리 1퍼센트로 버틸 때가 많습니다. 하루 한 본문을 읽고 세 가지를 물읍시다. 하나님은 누구신가, 나는 누구인가, 오늘 무엇을 할 것인가. 선교는 세 번째 질문에 몸으로 답하는 일입니다.

■ 교제, 손님을 식구로 맞이합시다
외국인 이웃에게 가장 어려운 한국어는 어쩌면 “언제 밥 한번 먹자”일지도 모릅니다. 그 ‘언제’가 좀처럼 오지 않기 때문입니다. 올해는 날짜를 정해서 말합시다. “이번 토요일에 밥 먹읍시다.”

■ 일상, 여권보다 먼저 현관문을 엽시다
1월에는 후쿠오카로 선교여행을 떠납니다. 그러나 떠나는 사람만 선교사는 아닙니다. 계산대 앞의 미소, 유학생에게 길을 알려 주는 5분, 약속을 지키는 정직함도 복음의 언어입니다. 비자도 수하물 제한도 없는 선교지가 바로 오늘입니다.

예수님도 멀리 하늘에서 손만 흔들지 않으시고, 우리 동네로 이사 오셨습니다(요한복음 1:14). 새해에는 우리도 누군가의 반가운 이웃이 됩시다.

여러분의 걸음마다 주님이 동행하시기를 축복합니다.

2027년 1월 1일
에코디선교회 정찬균 목사 드림`})
]);

// Settled keys are remembered per isolate and database, so ordinary board reads cost nothing.
const settled=new WeakMap();

export async function syncMissionOfficialNotices(env,instance,at=new Date(),notices=MISSION_OFFICIAL_NOTICES){
  const site=SITES[instance?.site_id];
  if(!site||instance.status!=='active'||!env?.DB?.prepare)return {published:0};
  const DB=env.DB,boardId=instance.board_id;
  const done=settled.get(DB)||new Set();
  settled.set(DB,done);
  const due=notices.filter(item=>(item.site||'ekodimission')===instance.site_id&&!done.has(item.key)&&new Date(item.publishedAt)<=at);
  if(!due.length)return {published:0};
  await DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS ${site.index}
    ON ekodi_board_posts(board_id,author_person_id)
    WHERE author_person_id GLOB '${site.publisher}:*'`).run();
  let published=0;
  for(const item of due){
    const author=site.publisher+':'+item.key;
    const find=()=>DB.prepare('SELECT id,status FROM ekodi_board_posts WHERE board_id=? AND author_person_id=? LIMIT 1').bind(boardId,author).first();
    let post=await find();
    if(!post){
      const stamp=new Date(item.publishedAt).toISOString();
      const result=await DB.prepare(`INSERT OR IGNORE INTO ekodi_board_posts
        (board_id,author_person_id,author_email,title,body,status,created_at,updated_at)
        VALUES (?,?,'',?,?,'published',?,?)`).bind(boardId,author,item.title,item.body,stamp,stamp).run();
      post=await find();
      if(post&&Number(result?.meta?.changes||0)>0){
        published++;
        await DB.prepare(`INSERT INTO ekodi_board_audit
          (board_id,actor_person_id,action,target_type,target_id,detail_json,created_at)
          VALUES (?,?,'post.auto.create','post',?,?,?)`)
          .bind(boardId,author,String(post.id),JSON.stringify({sourceKey:item.key}),at.toISOString()).run();
      }
    }
    if(!post)continue;
    // Re-tagging only while uncategorized repairs an interrupted first run without undoing a manager's move.
    if(post.status==='published')await DB.prepare(`INSERT INTO ekodi_board_post_categories(board_id,post_id,category_id)
      SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM ekodi_board_post_categories WHERE board_id=? AND post_id=?)`)
      .bind(boardId,post.id,site.category,boardId,post.id).run();
    if(post.status==='published'){
      // Photos and the share link are each added once: a removed photo or a stopped link stays that way.
      const stamp=at.toISOString();
      for(const fix of item.corrections||[])await DB.prepare(`UPDATE ekodi_board_posts SET body=replace(body,?,?),updated_at=?
        WHERE board_id=? AND id=? AND instr(body,?)>0`).bind(fix.from,fix.to,stamp,boardId,post.id,fix.from).run();
      for(const photo of item.photos||[])await DB.prepare(`INSERT INTO ekodi_board_attachments
        (board_id,post_id,uploader_person_id,name,url,mime_type,size_bytes,status,created_at,updated_at)
        SELECT ?,?,?,?,?,'image/jpeg',?,'active',?,?
        WHERE NOT EXISTS(SELECT 1 FROM ekodi_board_attachments WHERE board_id=? AND post_id=? AND url=?)`)
        .bind(boardId,post.id,author,photo.name,photo.url,photo.size,stamp,stamp,boardId,post.id,photo.url).run();
      if(item.shareToken){
        await ensureShareSchema(DB);
        await DB.prepare(`INSERT OR IGNORE INTO ekodi_board_post_shares(board_id,post_id,token,status,created_by,created_at,updated_at)
          VALUES (?,?,?,'active',?,?,?)`).bind(boardId,post.id,item.shareToken,author,stamp,stamp).run();
      }
    }
    done.add(item.key);
  }
  return {published};
}
