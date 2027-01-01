// EKODI Mission Trips — public page client (issue #12047). Data is rendered only as DOM text nodes.
(()=>{'use strict';
const root=document.querySelector('[data-mission-trip]');if(!root)return;
const SLUG=root.dataset.missionTripSlug||'';
const API='/ekodimission/api/mission-trip';
const $=s=>root.querySelector(s);
const LANGS=['ko','en','ja'];
let lang=(()=>{const q=new URLSearchParams(location.search).get('lang');if(LANGS.includes(q))return q;try{const v=localStorage.getItem('ekodi.missionTrip.lang');if(LANGS.includes(v))return v}catch{}return'ko'})();
const UI={
 ko:{loading:'선교여행 정보를 불러오는 중입니다.',failed:'선교여행 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.',notFound:'해당 선교여행을 찾을 수 없습니다.',
  groups:{about:'안내',plan:'일정',cost:'비용',talk:'소통',join:'신청',manage:'관리'},required:'필수',guestDone:'신청이 정상 접수되었습니다. 같은 연락처로 이미 신청하셨다면 처음 신청이 그대로 유지됩니다. 변경·취소 문의: ',guestHint:'로그인하지 않아도 신청할 수 있습니다. 성명과 연락처는 꼭 적어 주세요.',
  tabs:{proposal:'제안서',schedule:'일정·지도',transport:'교통·숙박',partners:'협력기관',budget:'예산·회계',community:'의견',apply:'참가신청',applicants:'신청현황',prep:'준비현황',education:'교육·안전',prayer:'기도·후원',records:'활동기록',admin:'관리'},
  period:'여행기간',fee:'참가비(제안)',capacity:'모집인원',readiness:'준비현황',people:'명',proposed:'제안',confirmed:'확정',negotiating:'협의 중',tbd:'미정',unavailable:'운항 불가',estimate:'추정',
  login:'로그인',loginNeed:'로그인 후 이용할 수 있습니다.',share:'공유하기',copy:'링크 복사',copied:'링크를 복사했습니다.',print:'인쇄 · PDF 저장',
  background:'추진 배경',purpose:'선교 목적과 필요성',values:'네 가지 핵심 가치',audience:'참가 대상',effects:'기대효과',vision:'중장기 일본 선교 비전',history:'변경이력',
  day:'일차',place:'장소',transit:'이동',prep:'준비',cost:'예상 비용',owner:'담당',official:'공식 홈페이지',map:'지도',route:'이동경로 보기',distance:'직선거리',estimateNote:'추정',
  comment:'의견',comments:'의견·질문',write:'의견 남기기',send:'등록',sources:'출처',checked:'확인일',domestic:'국내 이동',alternatives:'여행기간 대안',lodging:'숙박',criteria:'선정 기준',noLodging:'검증된 숙소 후보가 아직 없습니다.',
  partnerStatus:{not_contacted:'미접촉',preparing:'연락 준비',contacted:'연락 완료',awaiting_reply:'답변 대기',negotiating:'협의 중',visit_confirmed:'방문 확정',visited:'방문 완료'},
  address:'주소',languages:'사용언어',ministry:'주요 사역',visitPurpose:'방문 목적',verified:'공식 출처 확인',unverified:'확인필요',letter:'방문 요청서 초안',letterNote:'초안입니다. 관리자가 검토한 뒤 직접 발송합니다(자동 발송하지 않습니다).',
  item:'항목',perPerson:'1인',total:'합계',subsidy:'선교회 지원(1인)',feeLine:'참가비(1인)',fx:'환율',calc:'인원 변경 계산',kind:{per_person:'인원별',fixed:'고정',room:'객실 연동'},publicTotals:'공개 회계(총액)',income:'총수입',expense:'총지출',balance:'잔액',notYet:'집계 전',
  polls:'선호도 조사',vote:'투표',voted:'투표했습니다',board:'의견 게시판',all:'전체',kinds:{opinion:'의견',question:'질문',prayer:'기도제목',schedule:'일정 의견',notice:'공지'},postStatus:{proposed:'제안',reviewing:'검토 중',planned:'반영 예정',applied:'반영 완료',held:'보류'},adopted:'채택',reply:'답글',officialAnswer:'공식 답변',empty:'아직 등록된 글이 없습니다.',
  interest:'참가 의향',levels:{want:'참가 희망',schedule_dependent:'일정에 따라 참가 가능',cost_dependent:'비용에 따라 참가 가능',considering:'검토 중',prayer_support:'기도 및 후원 참여'},interestSaved:'참가 의향을 저장했습니다.',
  formal:'정식 참가신청',name:'성명',phone:'연락처',email:'이메일',church:'소속 교회·단체',type:'참가 유형',types:{participant:'참가자',staff:'섬김이',family:'가족 동반',partner:'협력 동역자'},companions:'동반 인원',room:'객실 희망',rooms:{twin:'2인실',single:'1인실',family:'가족실',any:'상관없음'},diet:'식이 관련 요청',roleWish:'희망 역할',consent:'개인정보 수집·이용에 동의합니다(목적: 선교여행 운영, 항목: 성명·연락처·이메일·소속·요청사항, 보유: 결과보고 후 1년). 신청현황에는 성명과 연락처 일부를 가려 누구나 볼 수 있게 표시합니다. 신청자는 만 14세 이상이거나 보호자입니다. 만 14세 미만은 보호자가 대신 신청해 주세요.',
  passportNote:'여권 등 민감한 정보는 지금 받지 않습니다. 실제 예약 시점에 별도 보안 절차로만 받습니다.',apply:'신청하기',update:'신청 수정',cancel:'신청 취소',myStatus:'내 신청 상태',appStatus:{applied:'신청 접수',waitlist:'대기자',confirmed:'참가 확정',attended:'참석',no_show:'불참',cancelled:'취소됨'},submitted:'신청이 정상 접수되었습니다. 문의: ',
  progress:'진행률',due:'기한',taskStatus:{todo:'예정',in_progress:'진행 중',done:'완료'},emergency:'긴급연락처',links:'공식 안전정보',topics:'교육 주제',commonPrayer:'공동기도제목',daily:'날짜별 묵상 말씀',prayerShare:'기도제목 나누기',support:'선교후원',journal:'선교일지',reports:'보고서',noRecords:'아직 기록이 없습니다.',
  spots:'꼭 가 볼 곳',spotDay:'일차',spotAlt:'대안',spot_main:'추천 명소',spot_beach:'해변',spot_island:'섬',glance:'한눈에 보는 일정',ask:'이 일정, 어떠세요?',askHint:'하나씩 눌러 주세요. 다시 누르면 바뀝니다.',askLogin:'의견은 로그인한 뒤 남길 수 있습니다.',more:'다른 문항과 의견 보기',stay:'숙박',
  edit:'편집',save:'저장',saved:'저장했습니다.',conflict:'다른 관리자가 먼저 수정했습니다. 새로고침 후 다시 시도해 주세요.',adminOnly:'관리자 전용',applications:'신청자 명단',interests:'참가 의향 응답',audit:'변경 및 감사이력',publication:'공개 설정',json:'고급: 계획 데이터 직접 편집',create:'새 선교여행 만들기',clone:'복제할 여행',slug:'주소(영문)',title:'행사명',start:'시작일',end:'종료일',created:'생성했습니다. 비공개 초안으로 만들어졌습니다.',
  ai:'AI 협업',aiRun:'에코디 AI로 의견 요약·분류 제안 받기',aiNote:'AI 제안은 참고용이며 자동으로 결정되지 않습니다.',aiSave:'제안을 AI 협업 기록에 저장',aiLog:'AI 조사·제안 기록',approved:'관리자 승인',pending:'미승인',exportCsv:'명단 CSV 내려받기',printList:'명단 인쇄',
  seedNotice:'온라인 의견·신청 저장소를 연결하는 중입니다. 지금은 공개 계획안만 열람할 수 있습니다.',list:'선교여행 목록',open:'자세히 보기',noTrips:'공개된 선교여행이 없습니다.'},
 en:{loading:'Loading the mission trip…',failed:'Could not load the trip. Please try again shortly.',notFound:'Trip not found.',
  groups:{about:'About',plan:'Plan',cost:'Cost',talk:'Talk',join:'Join',manage:'Admin'},required:'required',guestDone:'Your registration was received. If this phone number was already registered, the first registration is kept. To change or cancel: ',guestHint:'No sign-in needed. Name and phone are required.',
  tabs:{proposal:'Proposal',schedule:'Schedule & Map',transport:'Transport & Lodging',partners:'Local Partners',budget:'Budget',community:'Feedback',apply:'Register',applicants:'Applicants',prep:'Preparation',education:'Training & Safety',prayer:'Prayer & Giving',records:'Records',admin:'Admin'},
  period:'Dates',fee:'Fee (proposed)',capacity:'Capacity',readiness:'Readiness',people:'',proposed:'Proposed',confirmed:'Confirmed',negotiating:'In talks',tbd:'TBD',unavailable:'Unavailable',estimate:'Estimate',
  login:'Sign in with EKODI',loginNeed:'Please sign in to continue.',share:'Share',copy:'Copy link',copied:'Link copied.',print:'Print / PDF',
  background:'Background',purpose:'Purpose',values:'Four core values',audience:'Who can join',effects:'Expected outcomes',vision:'Long-term vision',history:'Change history',
  day:'Day',place:'Place',transit:'Getting there',prep:'Prepare',cost:'Est. cost',owner:'Owner',official:'Official site',map:'Map',route:'Show route',distance:'Straight-line',estimateNote:'est.',
  comment:'Comment',comments:'Comments & questions',write:'Leave a comment',send:'Post',sources:'Sources',checked:'Checked',domestic:'Domestic leg',alternatives:'Length options',lodging:'Lodging',criteria:'Criteria',noLodging:'No verified lodging candidates yet.',
  partnerStatus:{not_contacted:'Not contacted',preparing:'Preparing',contacted:'Contacted',awaiting_reply:'Awaiting reply',negotiating:'In talks',visit_confirmed:'Visit confirmed',visited:'Visited'},
  address:'Address',languages:'Languages',ministry:'Ministry',visitPurpose:'Purpose of visit',verified:'Official source checked',unverified:'Needs verification',letter:'Visit request draft',letterNote:'Draft only. An admin reviews and sends it manually.',
  item:'Item',perPerson:'Per person',total:'Total',subsidy:'Mission subsidy (pp)',feeLine:'Fee (pp)',fx:'FX',calc:'Recalculate by headcount',kind:{per_person:'per person',fixed:'fixed',room:'by room'},publicTotals:'Public totals',income:'Income',expense:'Expenses',balance:'Balance',notYet:'Not yet',
  polls:'Polls',vote:'Vote',voted:'Voted',board:'Feedback board',all:'All',kinds:{opinion:'Idea',question:'Question',prayer:'Prayer',schedule:'Schedule',notice:'Notice'},postStatus:{proposed:'Proposed',reviewing:'Reviewing',planned:'Planned',applied:'Applied',held:'On hold'},adopted:'Adopted',reply:'Reply',officialAnswer:'Official answer',empty:'Nothing posted yet.',
  interest:'Interest',levels:{want:'I want to go',schedule_dependent:'Depends on dates',cost_dependent:'Depends on cost',considering:'Considering',prayer_support:'Prayer & support'},interestSaved:'Saved.',
  formal:'Formal registration',name:'Name',phone:'Phone',email:'Email',church:'Church / group',type:'Type',types:{participant:'Participant',staff:'Staff',family:'With family',partner:'Partner'},companions:'Companions',room:'Room',rooms:{twin:'Twin',single:'Single',family:'Family',any:'Any'},diet:'Dietary needs',roleWish:'Preferred role',consent:'I agree to the collection and use of my personal data for running this trip (kept one year after the report). The applicant list publicly shows my name and phone number partly hidden. The applicant is 14 or older, or a parent/guardian. For a child under 14, a guardian must apply.',
  passportNote:'Passport data is not collected now; only at booking time through a separate secure process.',apply:'Register',update:'Update',cancel:'Cancel registration',myStatus:'My status',appStatus:{applied:'Received',waitlist:'Waitlist',confirmed:'Confirmed',attended:'Attended',no_show:'No-show',cancelled:'Cancelled'},submitted:'Your registration was received. Contact: ',
  progress:'Progress',due:'Due',taskStatus:{todo:'Planned',in_progress:'In progress',done:'Done'},emergency:'Emergency contacts',links:'Official safety info',topics:'Training topics',commonPrayer:'Shared prayer',daily:'Daily verses',prayerShare:'Share a prayer request',support:'Giving',journal:'Journal',reports:'Reports',noRecords:'No records yet.',
  spots:'Places to visit',spotDay:'Day',spotAlt:'Alternative',spot_main:'Must see',spot_beach:'Beaches',spot_island:'Islands',glance:'The trip at a glance',ask:'What do you think?',askHint:'Tap one for each. Tap again to change.',askLogin:'Please sign in to share your opinion.',more:'More questions and comments',stay:'Night',
  edit:'Edit',save:'Save',saved:'Saved.',conflict:'Someone else saved first. Reload and try again.',adminOnly:'Admins only',applications:'Registrations',interests:'Interest responses',audit:'Audit log',publication:'Publication',json:'Advanced: edit plan data',create:'Create a new trip',clone:'Clone from',slug:'Address (slug)',title:'Title',start:'Start',end:'End',created:'Created as a private draft.',
  ai:'AI collaboration',aiRun:'Ask EKODI AI to summarize feedback',aiNote:'AI output is a proposal only; nothing is decided automatically.',aiSave:'Save proposal to AI log',aiLog:'AI research & proposals',approved:'Approved',pending:'Not approved',exportCsv:'Download CSV',printList:'Print list',
  seedNotice:'The online feedback store is connecting. The public plan is readable now.',list:'Mission trips',open:'Open',noTrips:'No public trips.'},
 ja:{loading:'宣教旅行の情報を読み込んでいます。',failed:'情報を読み込めませんでした。しばらくして再度お試しください。',notFound:'該当する宣教旅行が見つかりません。',
  groups:{about:'案内',plan:'日程',cost:'費用',talk:'交流',join:'申込',manage:'管理'},required:'必須',guestDone:'お申し込みを受け付けました。同じ連絡先で既にお申し込みの場合は、最初のお申し込みが維持されます。変更・取消：',guestHint:'ログインなしで申し込めます。氏名と連絡先は必須です。',
  tabs:{proposal:'提案書',schedule:'日程・地図',transport:'交通・宿泊',partners:'現地協力機関',budget:'予算・会計',community:'意見募集',apply:'参加申込',applicants:'申込状況',prep:'準備状況',education:'研修・安全',prayer:'祈り・献金',records:'活動記録',admin:'管理'},
  period:'期間',fee:'参加費（案）',capacity:'募集人数',readiness:'準備状況',people:'名',proposed:'提案',confirmed:'確定',negotiating:'協議中',tbd:'未定',unavailable:'運航なし',estimate:'推定',
  login:'エコディでログイン',loginNeed:'ログインしてご利用ください。',share:'共有',copy:'リンクをコピー',copied:'コピーしました。',print:'印刷・PDF',
  background:'背景',purpose:'目的と必要性',values:'四つの核心価値',audience:'対象',effects:'期待される効果',vision:'中長期ビジョン',history:'変更履歴',
  day:'日目',place:'場所',transit:'移動',prep:'準備',cost:'予想費用',owner:'担当',official:'公式サイト',map:'地図',route:'経路を見る',distance:'直線距離',estimateNote:'推定',
  comment:'意見',comments:'意見・質問',write:'意見を書く',send:'投稿',sources:'出典',checked:'確認日',domestic:'国内移動',alternatives:'日数の代案',lodging:'宿泊',criteria:'選定基準',noLodging:'確認済みの宿泊候補はまだありません。',
  partnerStatus:{not_contacted:'未接触',preparing:'連絡準備',contacted:'連絡済み',awaiting_reply:'返信待ち',negotiating:'協議中',visit_confirmed:'訪問確定',visited:'訪問完了'},
  address:'住所',languages:'使用言語',ministry:'主な働き',visitPurpose:'訪問目的',verified:'公式情報確認済み',unverified:'要確認',letter:'訪問依頼書（下書き）',letterNote:'下書きです。管理者が確認して手動で送ります。',
  item:'項目',perPerson:'1人',total:'合計',subsidy:'宣教会補助（1人）',feeLine:'参加費（1人）',fx:'為替',calc:'人数で再計算',kind:{per_person:'人数別',fixed:'固定',room:'客室連動'},publicTotals:'公開会計（総額）',income:'総収入',expense:'総支出',balance:'残高',notYet:'集計前',
  polls:'アンケート',vote:'投票',voted:'投票しました',board:'意見掲示板',all:'すべて',kinds:{opinion:'意見',question:'質問',prayer:'祈りの課題',schedule:'日程',notice:'お知らせ'},postStatus:{proposed:'提案',reviewing:'検討中',planned:'反映予定',applied:'反映済み',held:'保留'},adopted:'採用',reply:'返信',officialAnswer:'公式回答',empty:'まだ投稿はありません。',
  interest:'参加意向',levels:{want:'参加したい',schedule_dependent:'日程次第',cost_dependent:'費用次第',considering:'検討中',prayer_support:'祈りと支援で参加'},interestSaved:'保存しました。',
  formal:'正式申込',name:'氏名',phone:'連絡先',email:'メール',church:'所属教会・団体',type:'参加区分',types:{participant:'参加者',staff:'奉仕者',family:'家族同伴',partner:'協力者'},companions:'同伴人数',room:'部屋の希望',rooms:{twin:'ツイン',single:'シングル',family:'ファミリー',any:'指定なし'},diet:'食事の配慮',roleWish:'希望する役割',consent:'宣教旅行の運営のための個人情報の収集・利用に同意します（報告後1年保管）。申込状況には氏名と連絡先の一部を伏せて公開表示します。申込者は14歳以上または保護者です。14歳未満の方は保護者がお申し込みください。',
  passportNote:'パスポート情報は現在受け付けません。予約時に別の安全な手続きでのみ受け付けます。',apply:'申し込む',update:'修正',cancel:'申込取消',myStatus:'申込状況',appStatus:{applied:'受付',waitlist:'キャンセル待ち',confirmed:'参加確定',attended:'参加',no_show:'不参加',cancelled:'取消'},submitted:'お申し込みを受け付けました。お問い合わせ：',
  progress:'進捗',due:'期限',taskStatus:{todo:'予定',in_progress:'進行中',done:'完了'},emergency:'緊急連絡先',links:'公式安全情報',topics:'研修テーマ',commonPrayer:'共同の祈り',daily:'日ごとの御言葉',prayerShare:'祈りの課題を分かち合う',support:'献金',journal:'宣教日誌',reports:'報告書',noRecords:'まだ記録はありません。',
  spots:'ぜひ行きたい場所',spotDay:'日目',spotAlt:'代案',spot_main:'おすすめ',spot_beach:'海辺',spot_island:'島',glance:'ひと目で分かる日程',ask:'この日程、いかがですか？',askHint:'一つずつ押してください。押し直すと変わります。',askLogin:'ご意見はログイン後に残せます。',more:'ほかの質問と意見を見る',stay:'宿泊',
  edit:'編集',save:'保存',saved:'保存しました。',conflict:'他の管理者が先に保存しました。再読み込みしてください。',adminOnly:'管理者専用',applications:'申込者名簿',interests:'参加意向の回答',audit:'変更・監査履歴',publication:'公開設定',json:'上級：計画データを直接編集',create:'新しい宣教旅行を作成',clone:'複製元',slug:'アドレス',title:'行事名',start:'開始日',end:'終了日',created:'非公開の下書きとして作成しました。',
  ai:'AI協働',aiRun:'エコディAIで意見を要約・分類',aiNote:'AIの提案は参考であり、自動決定はされません。',aiSave:'提案をAI記録に保存',aiLog:'AIの調査・提案記録',approved:'承認済み',pending:'未承認',exportCsv:'CSVダウンロード',printList:'名簿を印刷',
  seedNotice:'オンライン保存先に接続中です。現在は公開計画のみ閲覧できます。',list:'宣教旅行一覧',open:'詳しく見る',noTrips:'公開中の宣教旅行はありません。'}
};
const t=k=>{const parts=k.split('.');let v=UI[lang];for(const p of parts)v=v?.[p];if(v==null){v=UI.ko;for(const p of parts)v=v?.[p]}return v??k};
const tx=v=>{if(v==null)return'';if(typeof v==='string'||typeof v==='number')return String(v);return String(v[lang]??v.ko??v.en??'')};
function h(tag,attrs={},...kids){const el=document.createElement(tag);for(const[k,v]of Object.entries(attrs||{})){if(v==null||v===false)continue;if(k==='class')el.className=v;else if(k==='text')el.textContent=v;else if(k.startsWith('on')&&typeof v==='function')el.addEventListener(k.slice(2),v);else el.setAttribute(k,v===true?'':String(v))}for(const kid of kids.flat()){if(kid==null||kid===false)continue;el.append(kid instanceof Node?kid:document.createTextNode(String(kid)))}return el}
const won=n=>n==null?'—':`${Math.round(n).toLocaleString('ko-KR')}원`;
const yen=n=>n==null?'':`¥${Math.round(n).toLocaleString('ja-JP')}`;
const safeUrl=u=>{if(!u||typeof u!=='string')return'';try{const x=new URL(String(u||''),location.origin);return['https:','http:'].includes(x.protocol)?x.href:''}catch{return''}};
const status=$('[data-mt-status]'),content=$('[data-mt-content]'),tabsEl=$('[data-mt-tabs]'),strip=$('[data-mt-strip]'),hero=$('[data-mt-hero]'),actions=$('[data-mt-actions]');
let data=null,me=null,admin=null,active='schedule',boardFilter='all',lastToken='';
const token=()=>window.EKODIMissionAuth?.getToken?.()||'';
const loginUrl=()=>window.EKODIMissionAuth?.loginUrl||('/auth/?site=mission&return_to='+encodeURIComponent(location.href));

async function api(action,payload={}){
  // Only a new application may be sent without a login (server and database enforce the same rule).
  const bearer=token();if(!bearer&&action!=='apply'){const e=new Error(t('loginNeed'));e.code='AUTH';throw e}
  const r=await fetch(`${API}/${encodeURIComponent(SLUG)}`,{method:'POST',headers:{'content-type':'application/json',...(bearer?{authorization:'Bearer '+bearer}:{})},body:JSON.stringify({action,...payload})});
  const d=await r.json().catch(()=>({}));if(!r.ok||d.ok===false){const e=new Error(errText(d.error)||t('failed'));e.code=d.error;throw e}return d;
}
function errText(code){const map={MISSION_TRIP_AUTH_REQUIRED:t('loginNeed'),PLAN_REVISION_CONFLICT:t('conflict'),PRIVACY_CONSENT_REQUIRED:lang==='ko'?'개인정보 수집·이용 동의가 필요합니다.':'Consent is required.',
  NAME_REQUIRED:lang==='ko'?'성명을 2자 이상 입력해 주세요.':'Please enter your name.',PHONE_INVALID:lang==='ko'?'연락처를 확인해 주세요.':'Check the phone number.',EMAIL_INVALID:lang==='ko'?'이메일을 확인해 주세요.':'Check the email.',
  APPLICATION_CLOSED:lang==='ko'?'지금은 신청을 받지 않습니다.':'Registration is closed.',POST_RATE_LIMITED:lang==='ko'?'오늘 작성 가능한 글 수를 넘었습니다.':'Daily post limit reached.',
  GUEST_RATE_LIMIT:lang==='ko'?'지금 신청이 많습니다. 잠시 후 다시 시도해 주세요.':'Too many requests. Please try again later.',
  MISSION_TRIP_FORBIDDEN:t('adminOnly'),mission_trip_unavailable:t('seedNotice'),POST_BODY_INVALID:lang==='ko'?'내용을 2자 이상 입력해 주세요.':'Please write at least 2 characters.'};return map[code]||''}
function flash(target,msg,ok=true){const p=h('p',{class:'mt-flash'+(ok?'':' bad'),role:'status',text:msg});target.prepend(p);setTimeout(()=>p.remove(),5000)}
function chip(kind,label){return h('span',{class:`mt-chip ${kind}`,text:label})}
function statusChip(s){return chip(s,t(s))}
function section(title,...kids){return h('section',{class:'mt-card'},title?h('h2',{text:title}):null,...kids)}
function list(items){return h('ul',{class:'mt-list'},...items.map(i=>h('li',{},i)))}
const isOp=()=>Boolean(me?.operator);
const plan=()=>data?.plan||{};
function sourcesEl(srcs){if(!Array.isArray(srcs)||!srcs.length)return null;return h('p',{class:'mt-src'},t('sources')+': ',...srcs.flatMap((s,i)=>[i?' · ':'',safeUrl(s.url)?h('a',{href:safeUrl(s.url),target:'_blank',rel:'noopener',text:s.title||s.url}):s.title]))}

// ── operator plan editing (server re-checks; optimistic revision lock) ──
async function savePlan(mutate,summary){
  const rev=admin?.revision??data?.revision;const next=JSON.parse(JSON.stringify(admin?.plan||plan()));mutate(next);
  const r=await api('admin_update_plan',{plan:next,expectedRevision:rev,summary});await load();return r;
}
function editButton(sectionKey){
  if(!isOp())return null;
  return h('button',{type:'button',class:'mt-edit',onclick:()=>openJsonEditor(sectionKey)},t('edit'));
}
function openJsonEditor(sectionKey){
  const box=h('div',{class:'mt-editor'});const ta=h('textarea',{rows:'16',spellcheck:'false','aria-label':sectionKey});
  ta.value=JSON.stringify((admin?.plan||plan())[sectionKey]??null,null,2);
  const msg=h('div');
  box.append(h('p',{class:'mt-muted',text:`${t('edit')} · ${sectionKey}`}),ta,msg,h('div',{class:'mt-row'},
    h('button',{type:'button',class:'primary',onclick:async()=>{try{const v=JSON.parse(ta.value);await savePlan(p=>{p[sectionKey]=v},`${sectionKey} 편집`);flash(content,t('saved'))}catch(e){flash(msg,e.message||'JSON',false)}}},t('save')),
    h('button',{type:'button',onclick:()=>box.remove()},'×')));
  content.prepend(box);ta.focus();
}

// ── header ──
function renderHero(){
  const b=plan().basic||{};
  hero.replaceChildren(...[h('div',{class:'mt-stage'},chip('stage',tx(b.stageLabel)||t('proposed')),h('span',{class:'mt-theme',text:tx(b.theme)})),h('h1',{text:tx(b.title)}),
    b.verse?h('blockquote',{class:'mt-verse'},h('p',{text:tx(b.verse.text)}),h('cite',{text:tx(b.verse.ref)})):null,
    h('p',{class:'mt-notice',text:tx(b.proposalNotice)}),
    data.source==='bundled-seed'?h('p',{class:'mt-flash bad',text:t('seedNotice')}):null].filter(Boolean));
  const budget=computeBudget(plan().budget||{});const r=readiness();
  const stats=data.stats||{};
  strip.replaceChildren(
    stat(t('period'),tx(b.dateLabel)),
    stat(t('fee'),`${won(budget.feePerPerson)} · ${t('proposed')}`,budget.feePerPersonJpy?`≈ ${yen(budget.feePerPersonJpy)}`:''),
    stat(t('capacity'),`${data.capacity??b.capacity??'—'}${t('people')}`,`${t('formal')} ${stats.applications||0} · ${t('interest')} ${Object.values(stats.interest||{}).reduce((a,c)=>a+Number(c||0),0)}`),
    stat(t('readiness'),`${r.percent}%`,`${r.done}/${r.total}`,h('progress',{max:'100',value:String(r.percent)})));
  strip.hidden=false;
}
function stat(label,value,sub,extra){return h('div',{class:'mt-stat'},h('span',{class:'mt-stat-label',text:label}),h('strong',{text:value}),sub?h('small',{text:sub}):null,extra||null)}
function readiness(){const tasks=plan().prep?.tasks||[];const done=tasks.filter(x=>x.status==='done').length;return{done,total:tasks.length,percent:tasks.length?Math.round(done/tasks.length*100):0}}
function computeBudget(b,override={}){
  const people=Math.max(1,Math.round(Number(override.people??b.people??10)));const rate=override.subsidy==null?Math.max(0,Math.min(100,Math.round(Number(b.subsidyRate)||0))):0;const fx=Number(b.fx?.krwPer100Jpy)||0;
  const lines=(b.items||[]).map(i=>{let total=0,rooms=0;if(i.kind==='fixed')total=Number(i.amount)||0;else if(i.kind==='room'){const cap=Math.max(1,Number(i.roomCapacity)||2);rooms=Math.ceil(people/cap);total=rooms*(Number(i.nights)||0)*(Number(i.amount)||0)}else total=(Number(i.amount)||0)*people;return{...i,total,rooms,perPerson:Math.round(total/people)}});
  const total=lines.reduce((s,l)=>s+l.total,0),per=Math.round(total/people);
  const subsidy=rate?Math.round(per*rate/100000)*1000:Math.max(0,Math.round(Number(override.subsidy??b.subsidyPerPerson??0)));const fee=rate?Math.ceil((per-subsidy)/1000)*1000:Math.max(0,per-subsidy);
  return{people,lines,total,perPerson:per,rate,subsidy,fee,feePerPerson:fee,feePerPersonJpy:fx?Math.round(fee/fx*100):null,perPersonJpy:fx?Math.round(per/fx*100):null,fx};
}

// ── tabs ──
const TAB_KEYS=['proposal','schedule','transport','partners','budget','community','apply','applicants','prep','education','prayer','records'];
// 열두 메뉴를 다섯 갈래로 묶어 한 줄에 모두 보이게 한다(2026-12-27 소유자 지시). 주소(#키)는 그대로다.
const TAB_GROUPS=[['plan',['schedule','transport']],['about',['proposal','partners','prep','education']],['cost',['budget']],['talk',['community','prayer','records']],['join',['apply','applicants']]];
const lastInGroup={};
function renderTabs(){
  const groups=[...TAB_GROUPS,...(isOp()?[['manage',['admin']]]:[])];
  const current=groups.find(([,keys])=>keys.includes(active))||groups[0];lastInGroup[current[0]]=active;
  tabsEl.replaceChildren(...[h('div',{class:'mt-tabrow'},...groups.map(([g,keys])=>{const on=g===current[0];return h('button',{type:'button','aria-current':on?'true':null,class:on?'on':'',onclick:()=>go(lastInGroup[g]||keys[0])},t('groups.'+g))})),
    current[1].length>1?h('div',{class:'mt-subrow'},...current[1].map(k=>h('button',{type:'button','aria-current':k===active?'page':null,class:k===active?'on':'',onclick:()=>go(k)},t('tabs.'+k)))):null].filter(Boolean));
  tabsEl.hidden=false;
}
function go(k){if(!data)return;active=k;try{history.replaceState(null,'',`${location.pathname}${location.search}#${k}`)}catch{}renderTabs();renderTab();content.focus({preventScroll:true});const top=strip.getBoundingClientRect().bottom+window.scrollY-(parseFloat(getComputedStyle(tabsEl).top)||0);if(window.scrollY>top)window.scrollTo({top})}
function renderTab(){
  const fn={proposal:tabProposal,schedule:tabSchedule,transport:tabTransport,partners:tabPartners,budget:tabBudget,community:tabCommunity,apply:tabApply,applicants:tabApplicants,prep:tabPrep,education:tabEducation,prayer:tabPrayer,records:tabRecords,admin:tabAdmin}[active]||tabProposal;
  content.replaceChildren(...[fn()].flat().filter(Boolean));
}

function tabProposal(){
  const p=plan().proposal||{};
  return[h('div',{class:'mt-row end'},editButton('proposal'),h('button',{type:'button',onclick:()=>window.print()},t('print')),h('button',{type:'button',onclick:openShare},t('share'))),
    section(t('background'),h('p',{text:tx(p.background)})),
    section(t('purpose'),list((p.purpose||[]).map(tx))),
    section(t('values'),h('div',{class:'mt-values'},...(p.values||[]).map(v=>h('article',{class:`mt-value ${v.key||''}`},h('h3',{text:tx(v.title)}),h('p',{text:tx(v.body)}))))),
    section(t('audience'),h('p',{text:tx(p.audience)})),
    section(t('effects'),list((p.effects||[]).map(tx))),
    section(t('vision'),h('p',{text:tx(p.vision)})),
    section(t('history'),list((p.history||[]).map(x=>`${x.date} · ${tx(x.note)}`)))];
}

function haversine(a,b){const R=6371,r=x=>x*Math.PI/180;const dLat=r(b.lat-a.lat),dLng=r(b.lng-a.lng);const s=Math.sin(dLat/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dLng/2)**2;return 2*R*Math.asin(Math.sqrt(s))}
function mapFor(items){
  const all=items.filter(i=>Number.isFinite(i.lat)&&Number.isFinite(i.lng));if(!all.length)return null;
  // Keep the local cluster only (e.g. drop the Korean departure point from a Fukuoka day map).
  const mid=[...all].sort((a,b)=>a.lat-b.lat)[Math.floor(all.length/2)];const pts=all.filter(p=>haversine(p,mid)<=120);
  const lats=pts.map(p=>p.lat),lngs=pts.map(p=>p.lng);const pad=0.01;
  const bbox=[Math.min(...lngs)-pad,Math.min(...lats)-pad,Math.max(...lngs)+pad,Math.max(...lats)+pad].map(n=>n.toFixed(4)).join(',');
  const src=`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${pts[0].lat},${pts[0].lng}`;
  const route=pts.length>1?`https://www.google.com/maps/dir/${pts.map(p=>`${p.lat},${p.lng}`).join('/')}`:'';
  let km=0;for(let i=1;i<pts.length;i++)km+=haversine(pts[i-1],pts[i]);
  return h('div',{class:'mt-map'},h('iframe',{title:t('map'),src,loading:'lazy',referrerpolicy:'no-referrer'}),
    h('p',{class:'mt-muted'},route?h('a',{href:route,target:'_blank',rel:'noopener',text:t('route')}):null,km?` · ${t('distance')} ≈ ${km.toFixed(1)}km (${t('estimateNote')})`:'',' · © OpenStreetMap contributors'));
}
function postsFor(target){return(data.posts||[]).filter(p=>p.target===target&&!p.parentId)}
function quickComment(target){
  const ta=h('textarea',{rows:'2',maxlength:'2000','aria-label':t('write'),placeholder:t('write')});const msg=h('div');
  return h('form',{class:'mt-quick',onsubmit:async e=>{e.preventDefault();try{await api('post',{kind:target.startsWith('item:')?'schedule':'opinion',target,body:ta.value});ta.value='';await load();flash(content,t('saved'))}catch(err){authAware(msg,err)}}},ta,h('button',{type:'submit'},t('send')),msg);
}
function authAware(msg,err){msg.replaceChildren(...[h('p',{class:'mt-flash bad',text:err.message}),err.code==='AUTH'||err.code==='MISSION_TRIP_AUTH_REQUIRED'?h('a',{class:'mt-login',href:loginUrl(),text:t('login')}):null].filter(Boolean))}
// 나흘 한눈표: 날짜를 누르면 그날의 자세한 일정·지도·의견이 펼쳐진다(소유자 지시 2026-12-28).
const openDays=new Set();
function weekday(date){const d=new Date(`${date}T00:00:00Z`);return isNaN(d)?'':new Intl.DateTimeFormat({ko:'ko-KR',en:'en-US',ja:'ja-JP'}[lang],{weekday:'short',timeZone:'UTC'}).format(d)}
function scheduleItem(i){
  const target=`item:${i.id}`;const cs=postsFor(target);
  return h('li',{class:'mt-item'},h('div',{class:'mt-item-head'},h('time',{text:i.time||''}),h('strong',{text:tx(i.title)}),i.status&&i.status!=='tbd'?statusChip(i.status):null,
    isOp()?h('select',{'aria-label':'status',onchange:async e=>{try{await savePlan(p=>{for(const dd of p.schedule.days)for(const it of dd.items)if(it.id===i.id)it.status=e.target.value},`일정 상태: ${i.id}`)}catch(err){flash(content,err.message,false)}}},
      ...['tbd','negotiating','confirmed'].map(v=>{const o=h('option',{value:v,text:t(v)});if(v===(i.status||'tbd'))o.selected=true;return o})):null),
    i.place?h('p',{},tx(i.place),Number.isFinite(i.lat)?h('a',{class:'mt-maplink',href:`https://www.openstreetmap.org/?mlat=${i.lat}&mlon=${i.lng}#map=16/${i.lat}/${i.lng}`,target:'_blank',rel:'noopener',text:` ${t('map')}`}):null,safeUrl(i.url)?h('a',{class:'mt-maplink',href:safeUrl(i.url),target:'_blank',rel:'noopener',text:` ${t('official')}`}):null):null,
    i.transit?h('p',{text:`${t('transit')}: ${tx(i.transit)}`}):null,i.cost?h('p',{text:`${t('cost')}: ${won(i.cost)}`}):null,
    i.prep?h('p',{text:`${t('prep')}: ${tx(i.prep)}`}):null,i.owner?h('p',{text:`${t('owner')}: ${tx(i.owner)}`}):null,
    h('details',{class:'mt-item-comments'},h('summary',{text:`${t('comments')} (${cs.length})`}),...cs.map(postEl),quickComment(target)));
}
function dayRow(d){
  const lines=(d.highlights||[]).length?d.highlights:(d.items||[]).slice(0,2).map(i=>i.title);
  const body=h('div',{class:'mt-day-body'});const fill=()=>{if(!body.childNodes.length)body.append(...[h('ol',{class:'mt-timeline'},...(d.items||[]).map(scheduleItem)),mapFor(d.items||[])].filter(Boolean))};
  const row=h('details',{class:'mt-day',ontoggle:()=>{if(row.open){openDays.add(d.day);fill()}else openDays.delete(d.day)}},
    h('summary',{},h('span',{class:'mt-day-date'},h('strong',{text:String(d.date||'').slice(5).replace(/^0/,'').replace(/-0?/,'/')}),h('small',{text:weekday(d.date)})),
      h('span',{class:'mt-day-main'},h('strong',{text:tx(d.title)}),...lines.map(x=>h('span',{text:tx(x)}))),
      d.stay?h('span',{class:'mt-day-stay'},h('small',{text:t('stay')}),tx(d.stay)):null),body);
  if(openDays.has(d.day)){row.open=true;fill()}
  return row;
}
function quickPoll(poll){
  const tally=data.stats?.votes?.[poll.key]||{};const mine=new Set(me?.votes?.[poll.key]||[]);const msg=h('div');
  return h('div',{class:'mt-ask'},h('strong',{id:`ask-${poll.key}`,text:tx(poll.title)}),h('div',{class:'mt-ask-options',role:'group','aria-labelledby':`ask-${poll.key}`},...poll.options.map(o=>{const n=Number(tally[o.key]||0);
    return h('button',{type:'button',class:mine.has(o.key)?'on':'','aria-pressed':String(mine.has(o.key)),onclick:async e=>{const b=e.currentTarget;b.disabled=true;try{await api('vote',{poll:poll.key,options:[o.key]});await load()}catch(err){b.disabled=false;authAware(msg,err)}}},tx(o.label),h('small',{text:String(n)}))})),msg);
}
function spotGroups(spots){
  return['main','beach','island'].map(kind=>{const list=spots.filter(s=>s.kind===kind);if(!list.length)return null;
    return h('div',{class:'mt-spots'},h('h3',{text:t('spot_'+kind)}),h('ul',{},...list.map(s=>h('li',{},h('div',{},safeUrl(s.url)?h('a',{href:safeUrl(s.url),target:'_blank',rel:'noopener',text:tx(s.title)}):h('strong',{text:tx(s.title)}),h('span',{text:tx(s.note)})),
      h('small',{class:s.day?'':'alt',text:s.day?(lang==='en'?`${t('spotDay')} ${s.day}`:`${s.day}${t('spotDay')}`):t('spotAlt')})))))}).filter(Boolean);
}
function tabSchedule(){
  const s=plan().schedule||{};const quick=(plan().polls||[]).filter(p=>p.quick&&!p.multi);const said=postsFor('tab:schedule').slice(-3).reverse();
  return[isOp()?h('div',{class:'mt-row end'},editButton('schedule')):null,
    (s.spots||[]).length?section(t('spots'),...spotGroups(s.spots)):null,
    section(t('glance'),(s.route||[]).length?h('ol',{class:'mt-route'},...s.route.map(x=>h('li',{text:tx(x)}))):null,
      h('div',{class:'mt-days'},...(s.days||[]).map(dayRow)),h('p',{class:'mt-muted',text:tx(s.note)})),
    section(t('ask'),h('p',{class:'mt-muted',text:token()?t('askHint'):t('askLogin')}),token()?null:h('a',{class:'mt-login',href:loginUrl(),text:t('login')}),...quick.map(quickPoll),quickComment('tab:schedule'),...said.map(postEl),
      h('button',{type:'button',class:'mt-more',onclick:()=>go('community')},t('more')))];
}

function tabTransport(){
  const tr=plan().transport||{},lo=plan().lodging||{};
  return[h('div',{class:'mt-row end'},editButton('transport'),editButton('lodging')),h('p',{class:'mt-muted',text:`${tx(tr.note)} · ${t('checked')} ${tr.checkedAt||'—'}`}),
    h('div',{class:'mt-grid'},...(tr.options||[]).map(o=>h('article',{class:'mt-card mt-option '+(o.status||'')},h('div',{class:'mt-item-head'},h('strong',{text:tx(o.title)}),chip(o.status||'estimate',t(o.status||'estimate'))),
      h('p',{text:tx(o.fact)}),o.domestic?h('p',{class:'mt-muted',text:`${t('domestic')}: ${tx(o.domestic)}`}):null,sourcesEl(o.sources)))),
    section(t('alternatives'),h('div',{class:'mt-grid three'},...(tr.durationAlternatives||[]).map(a=>h('div',{class:'mt-alt'},h('strong',{text:tx(a.label)}),h('small',{text:tx(a.note)}))))),
    section(t('lodging'),h('p',{class:'mt-muted',text:tx(lo.note)}),h('h3',{text:t('criteria')}),list((lo.criteria||[]).map(tx)),
      (lo.candidates||[]).length?h('div',{class:'mt-table-wrap'},h('table',{class:'mt-table'},h('thead',{},h('tr',{},...['숙소','위치','객실','1인/박','조식','접근성','단체','취소','확인일'].map(x=>h('th',{text:x})))),
        h('tbody',{},...lo.candidates.map(c=>h('tr',{},h('td',{},safeUrl(c.url)?h('a',{href:safeUrl(c.url),target:'_blank',rel:'noopener',text:tx(c.name)}):tx(c.name)),h('td',{text:tx(c.location)}),h('td',{text:tx(c.room)}),h('td',{text:won(c.pricePerPerson)}),h('td',{text:c.breakfast?'O':'—'}),h('td',{text:tx(c.access)}),h('td',{text:c.group?'O':'—'}),h('td',{text:tx(c.cancellation)}),h('td',{text:`${c.checkedAt||''} ${c.quote?'(견적)':'(추정)'}`})))))):
        h('p',{class:'mt-empty',text:t('noLodging')}))];
}

function letterDraft(p){
  const b=plan().basic||{};const title=tx(b.title);
  return{ko:`${tx(p.name)} 귀중\n\n평안을 빕니다. 저희는 한국 전남광주통합특별시 무안군의 에코디선교회입니다. ${tx(b.dateLabel)} 일정으로 「${title}」를 준비하고 있으며, 주제는 "${tx(b.theme)}"입니다.\n\n귀 기관의 사역을 배우고 교제하기 위해 방문을 요청드립니다. 방문 목적: ${tx(p.purpose)||'교류와 배움'}. 인원은 약 ${b.capacity||10}명이며 일정은 귀 기관의 사정에 맞추겠습니다.\n\n가능 여부와 편하신 시간을 알려 주시면 감사하겠습니다.\n\n에코디선교회 드림 · https://ekodi.kr/mission`,
    en:`Dear ${tx(p.name,'en')},\n\nGreetings from EKODI Mission in Muan, South Korea. We are preparing "${tx(b.title)}" (${tx(b.dateLabel)}), themed "${tx(b.theme)}".\n\nWe would be grateful for the opportunity to visit and learn from your ministry. Group size: about ${b.capacity||10}. We will adapt to your schedule.\n\nWith thanks,\nEKODI Mission · https://ekodi.kr/mission`,
    ja:`${tx(p.name)} 御中\n\n主の御名を賛美いたします。韓国・全南光州統合特別市務安郡のエコディ宣教会です。${tx(b.dateLabel)}の日程で「${title}」を準備しております。\n\n貴団体の働きから学び、交わりをいただきたく、訪問をお願い申し上げます。人数は約${b.capacity||10}名で、日程はご都合に合わせます。\n\nご検討のほど、よろしくお願いいたします。\nエコディ宣教会 · https://ekodi.kr/mission`};
}
function tabPartners(){
  const pr=plan().partners||{};
  return[h('div',{class:'mt-row end'},editButton('partners')),h('p',{class:'mt-muted',text:tx(pr.note)}),
    h('div',{class:'mt-grid'},...(pr.items||[]).map(p=>h('article',{class:'mt-card mt-partner'},
      h('div',{class:'mt-item-head'},h('strong',{text:tx(p.name)}),chip(p.contactStatus||'not_contacted',t('partnerStatus.'+(p.contactStatus||'not_contacted')))),
      p.denomination?h('p',{class:'mt-muted',text:tx(p.denomination)}):null,
      h('p',{text:`${t('address')}: ${tx(p.address)||t('unverified')}`}),
      p.languages?h('p',{text:`${t('languages')}: ${p.languages}`}):null,p.ministry?h('p',{text:`${t('ministry')}: ${tx(p.ministry)}`}):null,p.purpose?h('p',{text:`${t('visitPurpose')}: ${tx(p.purpose)}`}):null,
      h('p',{},safeUrl(p.url)?h('a',{href:safeUrl(p.url),target:'_blank',rel:'noopener',text:t('official')}):null,p.urlNote?h('small',{class:'mt-muted',text:` (${tx(p.urlNote)})`}):null),
      chip(p.verified?'confirmed':'tbd',p.verified?t('verified'):t('unverified')),sourcesEl(p.sources),
      isOp()?h('div',{class:'mt-op'},h('select',{'aria-label':'contact status',onchange:async e=>{try{await savePlan(x=>{for(const it of x.partners.items)if(it.key===p.key)it.contactStatus=e.target.value},`협력기관 상태: ${p.key}`)}catch(err){flash(content,err.message,false)}}},
        ...Object.keys(UI.ko.partnerStatus).map(v=>{const o=h('option',{value:v,text:t('partnerStatus.'+v)});if(v===(p.contactStatus||'not_contacted'))o.selected=true;return o})),
        h('details',{},h('summary',{text:t('letter')}),h('p',{class:'mt-muted',text:t('letterNote')}),...Object.entries(letterDraft(p)).map(([k,v])=>{const ta=h('textarea',{rows:'8',readonly:true,'aria-label':`${t('letter')} ${k}`});ta.value=v;return h('div',{},h('strong',{text:k.toUpperCase()}),ta,h('button',{type:'button',onclick:()=>navigator.clipboard?.writeText(v)},t('copy')))}))):null)))];
}

function tabBudget(){
  const b=plan().budget||{};const wrap=h('div');
  const people=h('input',{type:'number',min:'1',max:'500',value:String(b.people||10),'aria-label':t('capacity')});
  const subsidy=h('input',{type:'number',min:'0',step:'10000',value:String(b.subsidyPerPerson||0),'aria-label':t('subsidy')});
  const out=h('div');
  let edited=false;
  const draw=()=>{const c=computeBudget(b,{people:people.value,subsidy:edited||!b.subsidyRate?subsidy.value:null});if(!edited)subsidy.value=String(c.subsidy);
    out.replaceChildren(h('div',{class:'mt-table-wrap'},h('table',{class:'mt-table'},h('thead',{},h('tr',{},h('th',{text:t('item')}),h('th',{text:''}),h('th',{text:t('perPerson')}),h('th',{text:t('total')}))),
      h('tbody',{},...c.lines.map(l=>h('tr',{},h('td',{text:tx(l.label)}),h('td',{class:'mt-muted',text:l.rooms?`${l.rooms}실`:''}),h('td',{text:won(l.perPerson)}),h('td',{text:won(l.total)})))),
      h('tfoot',{},h('tr',{},h('th',{text:t('total')}),h('td'),h('td',{text:won(c.perPerson)}),h('td',{text:won(c.total)})),
        h('tr',{},h('th',{text:t('subsidy')}),h('td',{},chip('proposed',t('proposed')),c.rate?` ${c.rate}%`:null),h('td',{text:'-'+won(c.subsidy)}),h('td',{text:'-'+won(c.subsidy*c.people)})),
        h('tr',{class:'mt-fee'},h('th',{text:t('feeLine')}),h('td',{},chip('proposed',t('proposed'))),h('td',{text:won(c.fee)}),h('td',{text:won(c.fee*c.people)}))))),
      ...c.lines.filter(l=>l.note).map(l=>h('p',{class:'mt-muted',text:`${tx(l.label)}: ${tx(l.note)}`})),
      h('p',{class:'mt-muted',text:`${t('fx')}: 100엔 = ${b.fx?.krwPer100Jpy||'—'}원 · ${tx(b.fx?.source)} · ${t('checked')} ${b.fx?.checkedAt||'—'}`}))};
  people.addEventListener('input',draw);subsidy.addEventListener('input',()=>{edited=true;draw()});draw();
  const pub=b.publicSummary||{};
  wrap.append(h('div',{class:'mt-row end'},editButton('budget')),section(t('calc'),h('div',{class:'mt-row'},h('label',{},t('capacity'),' ',people),h('label',{},t('subsidy'),' ',subsidy),
    isOp()?h('button',{type:'button',class:'primary',onclick:async()=>{try{await savePlan(x=>{x.budget.people=Number(people.value);x.budget.subsidyPerPerson=Number(subsidy.value);if(edited)delete x.budget.subsidyRate},'예산 인원·지원금 변경');flash(content,t('saved'))}catch(e){flash(content,e.message,false)}}},t('save')):null),out),
    section(t('publicTotals'),h('div',{class:'mt-grid three'},stat(t('income'),pub.income==null?t('notYet'):won(pub.income)),stat(t('expense'),pub.expense==null?t('notYet'):won(pub.expense)),stat(t('balance'),pub.income==null||pub.expense==null?t('notYet'):won(pub.income-pub.expense))),h('p',{class:'mt-muted',text:tx(pub.note)})));
  return wrap;
}

function postEl(p){
  const replies=(data.posts||[]).filter(x=>x.parentId===p.id);
  const el=h('article',{class:'mt-post'+(p.official?' official':'')},h('div',{class:'mt-item-head'},chip(p.kind,t('kinds.'+p.kind)),h('strong',{text:p.author||''}),h('time',{text:new Date(p.createdAt).toLocaleDateString(lang==='ja'?'ja-JP':lang==='en'?'en-US':'ko-KR')}),
    p.kind!=='notice'?chip(p.status,t('postStatus.'+p.status)):null,p.adopted?chip('confirmed',t('adopted')):null,p.official?chip('confirmed',t('officialAnswer')):null),
    h('p',{class:'mt-body',text:p.body}),...replies.map(postEl));
  if(isOp()&&!p.parentId){
    const sel=h('select',{'aria-label':'status'},...Object.keys(UI.ko.postStatus).map(v=>{const o=h('option',{value:v,text:t('postStatus.'+v)});if(v===p.status)o.selected=true;return o}));
    sel.addEventListener('change',async()=>{try{await api('admin_moderate',{postId:p.id,status:sel.value});await load()}catch(e){flash(content,e.message,false)}});
    el.append(h('div',{class:'mt-op'},sel,h('button',{type:'button',onclick:async()=>{await api('admin_moderate',{postId:p.id,adopted:!p.adopted});await load()}},t('adopted')),
      h('button',{type:'button',onclick:async()=>{await api('admin_moderate',{postId:p.id,hidden:true});await load()}},'숨김')));
  }
  if(!p.parentId){const ta=h('textarea',{rows:'2',placeholder:t('reply'),'aria-label':t('reply')});const msg=h('div');
    el.append(h('details',{},h('summary',{text:t('reply')}),h('form',{class:'mt-quick',onsubmit:async e=>{e.preventDefault();try{await api('post',{kind:p.kind==='notice'?'opinion':p.kind,target:p.target,body:ta.value,parentId:p.id});await load()}catch(err){authAware(msg,err)}}},ta,h('button',{type:'submit'},t('send')),msg)))}
  return el;
}
function tabCommunity(){
  const polls=plan().polls||[],votes=data.stats?.votes||{},mine=me?.votes||{};
  const pollEls=polls.map(poll=>{
    const tally=votes[poll.key]||{};const sum=Object.values(tally).reduce((a,c)=>a+Number(c),0);const picked=new Set(mine[poll.key]||[]);const msg=h('div');
    const inputs=poll.options.map(o=>{const id=`p-${poll.key}-${o.key}`;const input=h('input',{type:poll.multi?'checkbox':'radio',name:`poll-${poll.key}`,value:o.key,id});if(picked.has(o.key))input.checked=true;const n=Number(tally[o.key]||0);
      return h('label',{class:'mt-poll-opt',for:id},input,h('span',{text:tx(o.label)}),h('progress',{max:String(Math.max(sum,1)),value:String(n)}),h('small',{text:`${n}`}))});
    return h('form',{class:'mt-card mt-poll',onsubmit:async e=>{e.preventDefault();const opts=inputs.map(l=>l.querySelector('input')).filter(i=>i.checked).map(i=>i.value);try{await api('vote',{poll:poll.key,options:opts});await load();flash(content,t('voted'))}catch(err){authAware(msg,err)}}},
      h('h3',{text:tx(poll.title)}),...inputs,h('button',{type:'submit'},picked.size?t('update'):t('vote')),msg);
  });
  const kinds=['all','opinion','question','prayer','schedule','notice'];
  const top=(data.posts||[]).filter(p=>!p.parentId&&(boardFilter==='all'||p.kind===boardFilter)).slice().reverse();
  const kindSel=h('select',{'aria-label':'kind'},...['opinion','question','prayer',...(isOp()?['notice']:[])].map(k=>h('option',{value:k,text:t('kinds.'+k)})));
  const ta=h('textarea',{rows:'4',maxlength:'2000',placeholder:t('write'),'aria-label':t('write')});const msg=h('div');
  return[section(t('polls'),h('div',{class:'mt-grid'},...pollEls)),
    section(t('board'),h('form',{class:'mt-write',onsubmit:async e=>{e.preventDefault();try{await api('post',{kind:kindSel.value,target:'',body:ta.value});ta.value='';await load();flash(content,t('saved'))}catch(err){authAware(msg,err)}}},kindSel,ta,h('button',{type:'submit',class:'primary'},t('send')),msg),
      h('div',{class:'mt-subtabs'},...kinds.map(k=>h('button',{type:'button',class:k===boardFilter?'on':'',onclick:()=>{boardFilter=k;renderTab()}},k==='all'?t('all'):t('kinds.'+k)))),
      ...(top.length?top.map(postEl):[h('p',{class:'mt-empty',text:t('empty')})]))];
}

function tabApplicants(){
  const box=h('div');window.EKODIActivityApplicants?.mount(box,`/ekodimission/api/activities/mission-trip-${encodeURIComponent(SLUG)}/applicants`);
  return section(t('tabs.applicants'),box);
}
function tabApply(){
  const wrap=h('div');const msg=h('div');
  const cur=me?.interest?.level;
  const interest=section(t('interest'),h('div',{class:'mt-levels'},...Object.keys(UI.ko.levels).map(l=>h('button',{type:'button',class:l===cur?'on':'',onclick:async()=>{try{await api('interest',{level:l});await load();flash(content,t('interestSaved'))}catch(err){authAware(msg,err)}}},t('levels.'+l)))),msg);
  const a=me?.application||{};const f={};
  const field=(k,input)=>{f[k]=input;return h('label',{class:'mt-field'},h('span',{},t(k),input.required?h('b',{class:'mt-required',text:' · '+t('required')}):null),input)};
  const sel=(k,opts,val)=>{const s=h('select',{name:k},...opts.map(o=>{const op=h('option',{value:o,text:t(`${k==='type'?'types':'rooms'}.${o}`)});if(o===val)op.selected=true;return op}));return s};
  const contact={};const trap=h('input',{name:'website',tabindex:'-1',autocomplete:'off'});let sendBtn;
  const form=h('form',{class:'mt-card mt-form',onsubmit:async e=>{e.preventDefault();const out={name:f.name.value,phone:f.phone.value,email:f.email.value,church:f.church.value,type:f.type.value,companions:Number(f.companions.value||0),room:f.room.value,diet:f.diet.value,roleWish:f.roleWish.value,website:trap.value,consent:f.consent.checked};
    const guest=!token(),contactText=tx(plan().basic?.contact);sendBtn.disabled=true;
    try{await api('apply',{form:out});if(guest){const done=h('section',{class:'mt-card mt-done',role:'status',tabindex:'-1'},h('h2',{text:t('formal')}),h('p',{text:t('guestDone')+contactText}));form.replaceWith(done);done.focus()}else{await load();flash(content,t('submitted')+contactText)}}
    catch(err){sendBtn.disabled=false;authAware(fmsg,err)}}},
    h('h2',{text:t('formal')}),token()?null:h('p',{class:'mt-muted',text:t('guestHint')}),a.status?h('p',{},`${t('myStatus')}: `,chip(a.status,t('appStatus.'+a.status))):null,
    field('name',h('input',{required:true,maxlength:'40',value:a.name||contact.name||''})),field('phone',h('input',{required:true,type:'tel',maxlength:'20',value:a.phone||contact.phone||''})),
    field('email',h('input',{type:'email',maxlength:'254',value:a.email||contact.email||''})),field('church',h('input',{maxlength:'80',value:a.church||''})),
    field('type',sel('type',Object.keys(UI.ko.types),a.type||'participant')),field('companions',h('input',{type:'number',min:'0',max:'5',value:String(Math.max(0,(a.partySize||1)-1))})),
    field('room',sel('room',Object.keys(UI.ko.rooms),a.room||'any')),field('diet',h('input',{maxlength:'300',value:a.diet||''})),field('roleWish',h('input',{maxlength:'80',value:a.roleWish||''})),
    h('label',{class:'mt-consent'},(f.consent=h('input',{type:'checkbox'})),h('span',{text:t('consent')})),h('p',{class:'mt-muted',text:t('passportNote')}),
    h('label',{class:'mt-trap','aria-hidden':'true'},'Website',trap),h('div',{class:'mt-row'},sendBtn=h('button',{type:'submit',class:'primary'},a.status&&a.status!=='cancelled'?t('update'):t('apply')),
      a.status&&a.status!=='cancelled'?h('button',{type:'button',onclick:async()=>{if(!confirm(t('cancel')+'?'))return;try{await api('apply',{cancel:true});await load()}catch(err){authAware(fmsg,err)}}},t('cancel')):null));
  const fmsg=h('div');form.append(fmsg);
  // Prefill only empty fields from the member's own EKODI profile (shared shell, async, login only).
  if(token()&&typeof window.EKODIMissionAuth?.applicationContact==='function'){Promise.resolve().then(()=>window.EKODIMissionAuth.applicationContact()).then(c=>{for(const k of ['name','phone','email'])if(c?.[k]&&f[k]&&!f[k].value)f[k].value=c[k]}).catch(()=>{})}
  if(data.source==='bundled-seed'||data.registrationOpen===false)form.append(h('p',{class:'mt-flash bad',text:data.source==='bundled-seed'?t('seedNotice'):errText('APPLICATION_CLOSED')}));
  wrap.append(form,interest);return wrap;
}

function tabPrep(){
  const tasks=plan().prep?.tasks||[];const r=readiness();
  const months={};for(const x of tasks){const m=(x.start||x.due||'').slice(0,7)||'—';(months[m]||=[]).push(x)}
  return[h('div',{class:'mt-row end'},editButton('prep')),section(`${t('progress')} ${r.percent}%`,h('progress',{class:'mt-wide',max:'100',value:String(r.percent)}),
    ...Object.entries(months).map(([m,xs])=>h('div',{class:'mt-month'},h('h3',{text:m}),h('ul',{class:'mt-tasks'},...xs.map(x=>h('li',{class:x.status||'todo'},chip(x.status||'todo',t('taskStatus.'+(x.status||'todo'))),h('strong',{text:tx(x.title)}),
      h('small',{text:`${x.start||''}${x.due&&x.due!==x.start?` ~ ${x.due}`:''}${x.owner?` · ${tx(x.owner)}`:''}`}),
      isOp()?h('select',{'aria-label':'status',onchange:async e=>{try{await savePlan(p=>{for(const it of p.prep.tasks)if(it.key===x.key)it.status=e.target.value},`준비 상태: ${x.key}`)}catch(err){flash(content,err.message,false)}}},
        ...['todo','in_progress','done'].map(v=>{const o=h('option',{value:v,text:t('taskStatus.'+v)});if(v===(x.status||'todo'))o.selected=true;return o})):null))))))];
}
function tabEducation(){
  const e=plan().education||{};
  return[h('div',{class:'mt-row end'},editButton('education')),section(t('topics'),list((e.topics||[]).map(tx))),
    section(t('emergency'),h('div',{class:'mt-grid three'},...(e.emergency||[]).map(x=>stat(tx(x.label),x.value)))),
    section(t('links'),list((e.links||[]).map(l=>safeUrl(l.url)?h('a',{href:safeUrl(l.url),target:'_blank',rel:'noopener',text:tx(l.title)}):tx(l.title))),e.safetyNote?h('p',{class:'mt-flash',text:tx(e.safetyNote)}):null)];
}
function tabPrayer(){
  const p=plan().prayer||{};const prayers=(data.posts||[]).filter(x=>x.kind==='prayer'&&!x.parentId).slice().reverse();
  const ta=h('textarea',{rows:'3',placeholder:t('prayerShare'),'aria-label':t('prayerShare')});const msg=h('div');
  return[h('div',{class:'mt-row end'},editButton('prayer')),section(t('commonPrayer'),list((p.common||[]).map(tx))),
    section(t('daily'),list((p.daily||[]).map(d=>`${d.date} · ${d.ref}`))),
    section(t('prayerShare'),h('form',{class:'mt-quick',onsubmit:async e=>{e.preventDefault();try{await api('post',{kind:'prayer',target:'',body:ta.value});ta.value='';await load()}catch(err){authAware(msg,err)}}},ta,h('button',{type:'submit'},t('send')),msg),...prayers.map(postEl)),
    section(t('support'),h('p',{text:tx(p.support)}),h('a',{href:'/ekodimission/give',text:'/mission/give'}))];
}
function tabRecords(){
  const r=plan().records||{};
  return[h('div',{class:'mt-row end'},editButton('records')),h('p',{class:'mt-muted',text:tx(r.note)}),
    section(t('journal'),(r.journal||[]).length?h('div',{},...r.journal.map(j=>h('article',{class:'mt-post'},h('div',{class:'mt-item-head'},h('time',{text:j.date||''}),h('strong',{text:tx(j.title)})),h('p',{class:'mt-body',text:tx(j.body)}),
      ...(j.photos||[]).filter(ph=>safeUrl(ph.src)).map(ph=>h('figure',{},h('img',{src:safeUrl(ph.src),alt:tx(ph.alt)||'',loading:'lazy'}),ph.credit?h('figcaption',{text:tx(ph.credit)}):null))))):h('p',{class:'mt-empty',text:t('noRecords')})),
    section(t('reports'),(r.reports||[]).length?list(r.reports.map(x=>safeUrl(x.url)?h('a',{href:safeUrl(x.url),target:'_blank',rel:'noopener',text:tx(x.title)}):tx(x.title))):h('p',{class:'mt-empty',text:t('noRecords')}))];
}

function csv(rows){return rows.map(r=>r.map(v=>`"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\r\n')}
function tabAdmin(){
  if(!admin)return h('p',{class:'mt-muted',text:t('loading')});
  const wrap=h('div');
  // publication
  const vis=h('select',{},...['private','workspace','public'].map(v=>{const o=h('option',{value:v,text:v});if(v===admin.visibility)o.selected=true;return o}));
  const st=h('select',{},...['draft','review','published','closed','archived'].map(v=>{const o=h('option',{value:v,text:v});if(v===admin.status)o.selected=true;return o}));
  const reg=h('input',{type:'checkbox'});reg.checked=Boolean(admin.registrationOpen);
  wrap.append(section(t('publication'),h('div',{class:'mt-row'},h('label',{},'visibility ',vis),h('label',{},'status ',st),h('label',{},reg,' registration'),
    h('button',{type:'button',class:'primary',onclick:async()=>{try{await api('admin_publication',{visibility:vis.value,status:st.value,registrationOpen:reg.checked});await load();flash(content,t('saved'))}catch(e){flash(content,e.message,false)}}},t('save')))));
  // applications
  const apps=admin.applications||[];
  const rows=[['성명','연락처','이메일','소속','유형','인원','객실','식이','희망역할','상태','신청일']].concat(apps.map(a=>[a.name,a.phone,a.email,a.church,a.type,a.partySize,a.room,a.diet,a.roleWish,a.status,a.submittedAt]));
  wrap.append(section(`${t('applications')} (${apps.length})`,h('div',{class:'mt-row'},h('button',{type:'button',onclick:()=>{const blob=new Blob(['﻿'+csv(rows)],{type:'text/csv;charset=utf-8'});const u=URL.createObjectURL(blob);const a=h('a',{href:u,download:`mission-trip-${SLUG}-applications.csv`});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}},t('exportCsv')),h('button',{type:'button',onclick:()=>window.print()},t('printList'))),
    h('div',{class:'mt-table-wrap'},h('table',{class:'mt-table'},h('thead',{},h('tr',{},...rows[0].map(c=>h('th',{text:c})))),h('tbody',{},...apps.map(a=>{
      const s=h('select',{'aria-label':'status'},...['applied','waitlist','confirmed','attended','no_show','cancelled'].map(v=>{const o=h('option',{value:v,text:t('appStatus.'+v)});if(v===a.status)o.selected=true;return o}));
      s.addEventListener('change',async()=>{try{await api('admin_application',{id:a.id,status:s.value});await load()}catch(e){flash(content,e.message,false)}});
      return h('tr',{},h('td',{text:a.name}),h('td',{text:a.phone}),h('td',{text:a.email}),h('td',{text:a.church}),h('td',{text:t('types.'+a.type)}),h('td',{text:a.partySize}),h('td',{text:t('rooms.'+a.room)}),h('td',{text:a.diet}),h('td',{text:a.roleWish}),h('td',{},s),h('td',{text:(a.submittedAt||'').slice(0,10)}))}))))));
  wrap.append(section(`${t('interests')} (${(admin.interests||[]).length})`,list((admin.interests||[]).map(i=>`${i.name||'회원'} · ${t('levels.'+i.level)}${i.note?` · ${i.note}`:''}`))));
  // AI collaboration
  const aiOut=h('div');const ai=plan().ai||{};
  wrap.append(section(t('ai'),h('p',{class:'mt-muted',text:tx(ai.principle)}),list((ai.roles||[]).map(r=>`${tx(r.label)} — ${tx(r.duty)}`)),
    h('button',{type:'button',class:'primary',onclick:async e=>{e.target.disabled=true;aiOut.replaceChildren(h('p',{class:'mt-muted',text:t('loading')}));try{const r=await api('ai_summary');
      aiOut.replaceChildren(h('div',{class:'mt-card mt-ai'},chip('proposed',`AI ${t('proposed')} · ${t('pending')}`),h('p',{class:'mt-muted',text:`${r.proposal.model} · ${r.proposal.generatedAt} · ${t('aiNote')}`}),h('pre',{class:'mt-body',text:r.proposal.text}),
        h('button',{type:'button',onclick:async()=>{try{await savePlan(p=>{p.ai=p.ai||{};p.ai.log=[...(p.ai.log||[]),{at:r.proposal.generatedAt.slice(0,10),kind:'proposal',agent:'community',model:r.proposal.model,note:{ko:r.proposal.text.slice(0,3000)},approved:false}]},'AI 의견 요약 제안 기록');flash(content,t('saved'))}catch(err){flash(content,err.message,false)}}},t('aiSave'))))}catch(err){aiOut.replaceChildren(h('p',{class:'mt-flash bad',text:err.message}))}finally{e.target.disabled=false}}},t('aiRun')),aiOut,
    h('h3',{text:t('aiLog')}),list((ai.log||[]).slice().reverse().map(l=>`${l.at} · ${l.agent} · ${l.kind} · ${l.approved?t('approved'):t('pending')} — ${tx(l.note).slice(0,200)}`))));
  // co-hosting (EKODI Travel step 1): listing only, never member data
  const coOrg=h('select',{'aria-label':'cohost'},h('option',{value:'ekodichurch',text:'에코디교회 (ekodichurch)'}),h('option',{value:'ekodimission',text:'에코디선교회 (ekodimission)'}));const coIn=h('input',{placeholder:'workspace slug',maxlength:'40'});const coMsg=h('div');
  const setCo=async active=>{try{await api('admin_cohost',{org:coIn.value.trim()||coOrg.value,active});coMsg.replaceChildren(h('p',{class:'mt-flash',text:t('saved')}))}catch(e){coMsg.replaceChildren(h('p',{class:'mt-flash bad',text:e.message}))}};
  wrap.append(section(lang==='ko'?'공동주관 (에코디여행)':'Co-hosts (EKODI Travel)',h('p',{class:'mt-muted',text:lang==='ko'?'공동주관 기관은 에코디여행에서 이 여행을 함께 보여 주며, 신청자·연락처·회계에는 접근하지 않습니다.':'Co-hosts list this trip in EKODI Travel; they never access applicants, contacts or accounts.'}),
    h('div',{class:'mt-row'},coOrg,coIn,h('button',{type:'button',class:'primary',onclick:()=>setCo(true)},'+'),h('button',{type:'button',onclick:()=>setCo(false)},'−'),h('a',{href:'/travel',text:'ekodi.kr/travel'})),coMsg));
  // create trip
  const cf={slug:h('input',{pattern:'[a-z0-9-]{3,48}',placeholder:'2027-osaka'}),title:h('input',{maxlength:'120'}),start:h('input',{type:'date'}),end:h('input',{type:'date'}),capacity:h('input',{type:'number',min:'1',value:'10'}),
    city:h('input',{maxlength:'60'}),country:h('input',{maxlength:'8',placeholder:'JP / KR'}),scope:h('select',{},h('option',{value:'international',text:'국외'}),h('option',{value:'domestic',text:'국내'})),clone:h('input',{value:SLUG})};
  const cmsg=h('div');
  wrap.append(section(t('create'),h('form',{class:'mt-form',onsubmit:async e=>{e.preventDefault();try{const r=await api('admin_create',{slug:cf.slug.value,title:cf.title.value,start:cf.start.value,end:cf.end.value,capacity:Number(cf.capacity.value),city:cf.city.value,country:cf.country.value,scope:cf.scope.value,cloneFrom:cf.clone.value||null});
      cmsg.replaceChildren(h('p',{class:'mt-flash'},t('created')+' ',h('a',{href:`/ekodimission/mission-trip/${r.slug}`,text:`/mission/mission-trip/${r.slug}`})))}catch(err){cmsg.replaceChildren(h('p',{class:'mt-flash bad',text:err.message}))}}},
    ...Object.entries({slug:'slug',title:'title',start:'start',end:'end',capacity:'capacity',city:'city',country:'country',scope:'scope',clone:'clone'}).map(([k,lab])=>h('label',{class:'mt-field'},h('span',{text:UI[lang][lab]||lab}),cf[k])),h('button',{type:'submit',class:'primary'},t('create')),cmsg)));
  // json + audit
  wrap.append(section(t('json'),h('p',{class:'mt-muted',text:'proposal · schedule · transport · lodging · partners · budget · polls · prep · education · prayer · records · ai'}),
    h('div',{class:'mt-row'},...['basic','proposal','schedule','transport','lodging','partners','budget','polls','prep','education','prayer','records','ai'].map(k=>h('button',{type:'button',onclick:()=>openJsonEditor(k)},k)))));
  wrap.append(section(t('audit'),list((admin.audit||[]).map(a=>`${(a.at||'').replace('T',' ').slice(0,16)} · ${a.action} · ${a.summary}`))));
  return wrap;
}

// ── share ──
const dialog=$('[data-mt-share-dialog]');
function openShare(){
  const url=`${location.origin}${location.pathname.replace('/ekodimission','/mission')}`;const title=tx(plan().basic?.title)||document.title;
  if(navigator.share&&matchMedia('(pointer:coarse)').matches){navigator.share({title,url}).catch(()=>{});return}
  $('[data-mt-share-url]').textContent=url;$('[data-mt-share-title]').textContent=t('share');const qr=$('[data-mt-qr]');qr.replaceChildren();
  try{if(typeof window.QRCode==='function')new window.QRCode(qr,{text:url,width:180,height:180,colorDark:'#0f2a44',colorLight:'#fffdf7'})}catch{}
  $('[data-mt-copy]').textContent=t('copy');$('[data-mt-copy]').onclick=()=>{navigator.clipboard?.writeText(url).then(()=>flash(dialog.querySelector('form'),t('copied')))};
  if(typeof dialog.showModal==='function')dialog.showModal();
}
root.querySelector('[data-mt-share]').addEventListener('click',openShare);
root.querySelectorAll('[data-mt-go]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.mtGo)));

// ── index (no slug): list of trips ──
async function renderIndex(){
  hero.replaceChildren(h('p',{class:'mt-eyebrow',text:'EKODI MISSION TRIPS'}),h('h1',{text:t('list')}),h('p',{class:'mt-theme',text:lang==='ko'?'에코디선교회·에코디교회가 함께 준비하는 국내외 선교여행':lang==='ja'?'エコディ宣教会・エコディ教会の国内外宣教旅行':'Domestic and overseas mission trips of EKODI Mission and Church'}));
  hero.append(h('p',{class:'mt-theme'},h('a',{class:'mt-login',href:'/travel?org=ekodimission',text:lang==='ko'?'에코디여행에서 함께 보기 →':lang==='ja'?'エコディ旅行で見る →':'See on EKODI Travel →'})));
  try{const r=await fetch(API,{cache:'no-store'});const d=await r.json();const trips=d.trips||[];
    content.replaceChildren(trips.length?h('div',{class:'mt-grid'},...trips.map(x=>h('a',{class:'mt-card mt-trip',href:`/ekodimission/mission-trip/${x.slug}`},chip('stage',tx(x.stageLabel)||x.stage),h('h2',{text:tx(x.title)}),h('p',{text:tx(x.theme)}),h('p',{class:'mt-muted',text:tx(x.dateLabel)}),h('span',{class:'mt-open',text:t('open')+' →'})))):h('p',{class:'mt-empty',text:t('noTrips')}));
  }catch{status&&(content.replaceChildren(h('p',{class:'mt-flash bad',text:t('failed')})))}
}

// ── load ──
async function load(){
  const r=await fetch(`${API}/${encodeURIComponent(SLUG)}`,{cache:'no-store'});const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.ok){hero.replaceChildren(h('h1',{text:r.status===404?t('notFound'):t('failed')}));content.replaceChildren();return}
  data=d;const bearer=token();lastToken=bearer;
  me=null;admin=null;
  if(bearer&&d.source!=='bundled-seed'){try{me=await api('me')}catch{me=null}if(me?.operator){try{admin=await api('admin_state')}catch{admin=null}}}
  document.documentElement.lang=lang;document.title=`${tx(plan().basic?.title)} · ${lang==='ko'?'에코디선교회':'EKODI Mission'}`;
  renderHero();renderTabs();renderTab();actions.hidden=false;
  actions.querySelector('[data-mt-go="apply"]').textContent=t('tabs.apply');actions.querySelector('[data-mt-go="community"]').textContent=t('write');actions.querySelector('[data-mt-share]').textContent=t('share');
}
function setLang(l){lang=l;try{localStorage.setItem('ekodi.missionTrip.lang',l)}catch{}root.querySelectorAll('[data-mt-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mtLang===l)));if(SLUG){if(data){renderHero();renderTabs();renderTab();load()}}else renderIndex()}
root.querySelectorAll('[data-mt-lang]').forEach(b=>b.addEventListener('click',()=>setLang(b.dataset.mtLang)));
root.querySelectorAll('[data-mt-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mtLang===lang)));
const hash=location.hash.slice(1);if([...TAB_KEYS,'admin'].includes(hash))active=hash;
window.addEventListener('hashchange',()=>{const k=location.hash.slice(1);if(data&&k!==active&&(TAB_KEYS.includes(k)||(k==='admin'&&isOp())))go(k)});
status.textContent=t('loading');
if(!SLUG){renderIndex();return}
load().catch(()=>{hero.replaceChildren(h('h1',{text:t('failed')}))});
// The shared mission shell verifies the EKODI session asynchronously; reload member state once it lands.
window.addEventListener('ekodi:auth-success',()=>load());
let checks=0;const timer=setInterval(()=>{checks++;if(token()!==lastToken&&data){load()}if(checks>20)clearInterval(timer)},800);
})();
