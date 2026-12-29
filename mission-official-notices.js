// First-party 에코디선교회 official notices published from a reviewed source release
// (MISSION-OFFICIAL-NOTICE-001). Same contract as church-monthly-official-news.js:
// one post per source key, no HTTP write route, and a human edit or deletion on the
// board is final. Texts must hold no private contacts, health details or bank data.
import { ensureShareSchema } from './board-post-share.js';
export const MISSION_NOTICE_PUBLISHER='system:mission-official-notice';
export const MISSION_NOTICE_CATEGORY='mission-notice';

export const MISSION_OFFICIAL_NOTICES=Object.freeze([
  // 2026-12-29 소유자 지시: 한국외국인선교회 본부에 보낸 1~2월 기도편지를 선교회 사이트에 등록한다.
  Object.freeze({key:'prayer-letter-2027-01-02',publishedAt:'2026-12-29T14:07:00+09:00',
    title:'2027년 1~2월 기도편지',
    // 소유자 지시(2026-12-29): 성탄사진을 더하고 공유할 수 있게 한다. 두 사진은 /mission/christmas/2026 에 이미 공개된 것이다.
    shareToken:'prayer-letter-2027-01-02',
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
1월 18일부터 21일까지 3박 4일 일정으로, ‘경계를 넘어, 복음으로 함께 살아가기’라는 주제 아래 의견을 모으고 있습니다. 현지 교회와 유학생 지원기관을 찾아 배우고 협력할 길을 살피려 합니다.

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
한국외국인선교회 무안지부 정찬균 목사 드림`})
]);

// Settled keys are remembered per isolate and database, so ordinary board reads cost nothing.
const settled=new WeakMap();

export async function syncMissionOfficialNotices(env,instance,at=new Date(),notices=MISSION_OFFICIAL_NOTICES){
  if(instance?.site_id!=='ekodimission'||instance.status!=='active'||!env?.DB?.prepare)return {published:0};
  const DB=env.DB,boardId=instance.board_id;
  const done=settled.get(DB)||new Set();
  settled.set(DB,done);
  const due=notices.filter(item=>!done.has(item.key)&&new Date(item.publishedAt)<=at);
  if(!due.length)return {published:0};
  await DB.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_ekodi_board_mission_official_notice
    ON ekodi_board_posts(board_id,author_person_id)
    WHERE author_person_id GLOB 'system:mission-official-notice:*'`).run();
  let published=0;
  for(const item of due){
    const author=MISSION_NOTICE_PUBLISHER+':'+item.key;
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
      .bind(boardId,post.id,MISSION_NOTICE_CATEGORY,boardId,post.id).run();
    if(post.status==='published'){
      // Photos and the share link are each added once: a removed photo or a stopped link stays that way.
      const stamp=at.toISOString();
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
