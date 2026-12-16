// 교육 패키지 20종 문서 생성기 (2026-12-08). 과정·대상·기간·수준·기관 정보를 받아 실제 운영용 초안을 만든다.
// 확인되지 않은 금액·일정·실적은 만들지 않고 "확인필요" 또는 빈칸으로 둔다.
import {buildPlan,audiences,hhmm} from './catalog-data.js';
import {INSTRUCTOR} from '../study/live/courses/instructor.js';

export const DOC_KINDS=Object.freeze([
['proposal','기관 제출용 교육 제안서'],['institution','기관 소개서'],['cv','전문강사 이력서'],['intro','강사 소개서'],
['syllabus','상세 강의계획서'],['timetable','교육시간표'],['slides','강의용 슬라이드 원고'],['script','강사용 진행 대본'],
['textbook','교육생용 교재'],['workbook','실습 워크북'],['prompts','예제 프롬프트'],['dataset','실습용 데이터'],
['sample','실습 결과물 예시'],['quiz','퀴즈 및 정답 해설'],['assessment','사전·사후 역량 평가'],['survey','교육 만족도 설문'],
['quote','교육 견적서'],['report','교육 결과보고서'],['certificate','수료 확인서 양식'],['followup','후속학습 및 코칭 계획']
].map(([id,label])=>Object.freeze({id,label})));

const NEED='확인필요';
const line=(k,v)=>`${k}: ${v||NEED}`;
function header(ctx,title){
  return [`[에코디교육] ${title}`,'',line('과정명',ctx.plan.program.title),line('교육 대상',ctx.audience.label),line('교육 수준',ctx.plan.level.label),
    line('교육 기간',ctx.plan.duration.label+` · 총 ${hhmm(ctx.plan.totals.total)}`),line('기관명',ctx.org),line('담당 부서',ctx.dept),
    line('예상 인원',ctx.headcount?ctx.headcount+'명':''),line('교육 장소',ctx.place),line('교육 방법',ctx.method||'대면 실습(1인 1기기)'),''];
}
function timetableLines(plan){
  const out=[];
  for(const s of plan.sessions){
    out.push(`■ ${s.session}회차 · ${s.phase} (${hhmm(s.timing.total)}: 강의 ${s.timing.lecture}분 · 실습 ${s.timing.practice}분 · 휴식 ${s.timing.breakMin}분${s.timing.lunch?` · 점심 ${s.timing.lunch}분 별도`:''})`);
    for(const b of s.blocks)out.push(`  ${String(Math.floor(b.start/60)).padStart(2,'0')}:${String(b.start%60).padStart(2,'0')} +${b.minutes}분 [${b.kind}] ${b.label}`);
  }
  const t=plan.totals;
  out.push('',`합계: 총 ${t.total}분 = 강의 ${t.lecture}분 + 실습 ${t.practice}분 + 휴식 ${t.breaks}분${t.lunch?` (점심 ${t.lunch}분 별도)`:''}`);
  return out;
}
const safety=['안전·윤리 안내','- 개인정보·기밀·미공개 자료를 AI에 입력하지 않는다(기관 승인 환경 예외).','- AI 결과의 사실·수치·법령·출처를 원문으로 확인한다.','- 이미지·글·데이터의 저작권과 초상권을 확인하고 AI 생성물은 표기한다.','- 실습 자료는 모두 합성(가상) 자료다.'];

export function makeContext(input){
  const plan=buildPlan(input.programId,input.durationId,input.levelId);
  const audience=audiences.find(a=>a.id===input.audienceId);
  if(!audience)throw new Error('unknown audience');
  const clean=v=>String(v??'').trim().slice(0,200);
  return {plan,audience,org:clean(input.org),dept:clean(input.dept),headcount:/^\d{1,4}$/.test(String(input.headcount||''))?String(input.headcount):'',
    place:clean(input.place),method:clean(input.method),purpose:clean(input.purpose),budget:clean(input.budget),dates:clean(input.dates)};
}

const BUILDERS={
proposal:c=>{const p=c.plan.program;return [...header(c,'기관 제출용 교육 제안서 (초안)'),
 '1. 제안 배경',`${c.org||'귀 기관'}의 ${c.audience.work} 현장에서 ${p.title} 역량을 높여 업무 품질과 효율을 개선하고, 안전하고 책임 있는 활용 기준을 마련한다.`,c.purpose?`기관 요청 목적: ${c.purpose}`:'기관 요청 목적: '+NEED,'',
 '2. 교육 목표',...p.goals.map((g,i)=>`  ${i+1}) ${g}`),'',
 '3. 교육 내용',...p.modules.map((m,i)=>`  모듈 ${i+1}. ${m.name} — ${m.activity}`),'',
 '4. 대상 맞춤 설계',`  - 업무 맥락: ${c.audience.work}`,`  - 실습 사례: ${c.audience.example}`,`  - 운영 배려: ${c.audience.care}`,`  - 수준 운영: ${c.plan.level.mode}`,'',
 '5. 운영 일정',...timetableLines(c.plan),'',
 '6. 핵심 실습과 결과물',`  - 과제: ${p.practice.task}`,`  - 자료: ${p.practice.data} (합성 자료)`,`  - 결과물: ${p.practice.output}`,'',
 '7. 평가와 성과관리','  - 사전·사후 역량 자기진단(5점 척도) 비교','  - 실습 결과물 루브릭 평가: '+p.rubric,'  - 만족도 조사와 결과보고서 제출','',
 '8. 강사','  '+INSTRUCTOR.name+' — '+INSTRUCTOR.headline,'',
 '9. 비용',`  강사료·원고료·교통비는 ${c.org||'귀 기관'}의 공식 강사수당 지급기준에 따라 협의합니다. (확정 금액 아님 · ${NEED})`,c.budget?`  기관 제시 예산: ${c.budget}`:'','',
 '10. 준비 사항','  - 1인 1기기(노트북 또는 태블릿), 인터넷, 기관 승인 AI 도구 계정','  - 빔프로젝터·마이크·화이트보드',`  - 희망 일정: ${c.dates||NEED}`,'',...safety,
 '※ 에코디교육은 교육 서비스 제공 기관이며, 법정 인가·지정·공인 자격기관 여부는 별도 확인 사항입니다.'].filter(x=>x!=='').join('\n').replace(/\n(\d+\. )/g,'\n\n$1');},
institution:c=>[...header(c,'기관 소개서'),'에코디교육(EKODI Education)','- 운영: EKODI 생태계 교육 서비스 (사업 운영 주체는 에코디 헌법의 사업 운영체계에 따름)','- 사업영역: AI·디지털 역량교육, 공공기관·대학·기업 직무교육, 소상공인 경영혁신, 창업·취업·진로, 인문학·리더십·공동체, 평생·시니어교육, 교육 컨설팅, 기관 맞춤 위탁교육, 전문강사 양성, 교육 콘텐츠 개발','- 교육 원칙: 실습 중심 · 대상 맞춤 · 결과물 산출 · 안전한 AI 활용 · 사후 개선','- 운영 절차: 문의 → 상담 → 제안 → 견적 → 일정 확정 → 교육 → 만족도 → 결과보고 → 후속 제안','- 교육 요청: https://ekodi.kr/edu/pro/request/','','※ 법정 인가·등록·공인 자격기관 표시는 확인된 증빙이 있을 때만 기재합니다. 현재 상태: '+NEED].join('\n'),
cv:c=>['전문강사 이력서 (대외 제출용 초안)','',line('성명',INSTRUCTOR.name+' ('+INSTRUCTOR.nameEn+')'),line('전문분야','생성형 AI 실무 활용 · 업무혁신 · 소상공인·지역상권 · 교육설계'),'','주요 이력',...INSTRUCTOR.roles.map(r=>'- '+r),'','저서',...INSTRUCTOR.books.map(b=>'- '+b),'','교육·출강 실적 (증빙 확인 후 기재)','- 국립목포대학교 교직원 대상 생성형 AI(FactChat) 실무교육 (2026.11, 전 직원 차수 운영) — 확인서 첨부: '+NEED,'- 기타 출강: 기관명·일자·시간·대상·인원·증빙을 확인한 항목만 추가','','이번 교육 관련 역량',`- ${c.plan.program.title}: ${c.plan.program.summary}`,'','※ 학위·자격·실적은 제출 전 증명서 원본으로 확인합니다. 주소·주민번호·서명은 기관 요청 시 별도 양식으로만 제출합니다.'].join('\n'),
intro:c=>['강사 소개서','',`${INSTRUCTOR.name} · ${INSTRUCTOR.headline}`,'',INSTRUCTOR.promise,'',`"${INSTRUCTOR.hook}"`,'',`이번 과정(${c.plan.program.title})에서는 ${c.audience.label}의 ${c.audience.work} 장면을 그대로 실습 과제로 가져와, 교육이 끝나는 순간 바로 쓸 수 있는 결과물(${c.plan.program.practice.output})을 손에 쥐도록 진행합니다.`,'','공개 포트폴리오: https://ekodi.kr/edu/pro/joseph/'].join('\n'),
syllabus:c=>{const p=c.plan.program;return [...header(c,'상세 강의계획서'),'과정 개요: '+p.summary,'','학습목표',...p.goals.map((g,i)=>`${i+1}. ${g}`),'','교수 방법: '+c.plan.level.mode,'','회차별 계획',...c.plan.sessions.map(s=>`${s.session}회차 (${s.phase}): `+s.blocks.filter(b=>b.kind!=='휴식').map(b=>b.label).join(' → ')),'','평가','- 사전/사후 자기진단, 형성평가 퀴즈, 실습 결과물 루브릭('+p.rubric+'), 만족도','','준비물: 1인 1기기, 인터넷, 기관 승인 AI 도구','',...safety].join('\n');},
timetable:c=>[...header(c,'교육시간표'),...timetableLines(c.plan),'','※ 시작 시각은 기관 일정 확정 후 기재합니다. 점심시간은 교육시간에 포함하지 않습니다.'].join('\n'),
slides:c=>{const p=c.plan.program;let n=0;const s=(t,b)=>`[슬라이드 ${++n}] ${t}\n  - ${b.join('\n  - ')}`;return ['강의용 슬라이드 원고 · '+p.title,'',
 s(p.title,[c.audience.label+' 맞춤 · '+c.plan.duration.label,INSTRUCTOR.name+' · 에코디교육']),s('오늘의 약속',p.goals),s('왜 지금 필요한가',[c.audience.work+' 장면의 반복·시간 부담','AI는 도구, 판단과 책임은 사람']),
 s('안전하게 시작하기',['개인정보·기밀 입력 금지','결과는 원문으로 확인','AI 생성물 표기']),...p.modules.map((m,i)=>s(`모듈 ${i+1}. ${m.name}`,[m.activity,'시연 → 따라하기 → 직접 해보기'])),
 s('오늘의 실습',[p.practice.task,'자료: '+p.practice.data,'결과물: '+p.practice.output]),s('예제 프롬프트',p.prompts),s('확인 퀴즈',p.quiz.map(q=>q.q)),s('정리와 실천',['오늘 만든 결과물 1개 업무에 적용','다음 교육/코칭 안내'])].join('\n\n');},
script:c=>{const p=c.plan.program;const out=['강사용 진행 대본 · '+p.title,''];for(const s of c.plan.sessions){out.push(`■ ${s.session}회차`);for(const b of s.blocks){
  const say=b.kind==='휴식'?'"10분 쉬겠습니다. 돌아오시면 바로 이어서 실습합니다."':b.kind==='실습'?`"이제 직접 해 보겠습니다. ${b.label}. 막히면 손을 들어 주세요. 개인정보는 넣지 않습니다." (순회 지도: 진행이 늦은 학습자 우선, 완료자는 동료 도우미)`:/사전진단|과정 안내/.test(b.label)?`"안녕하세요, ${INSTRUCTOR.name}입니다. ${INSTRUCTOR.hook} 오늘 끝날 때 여러분 손에는 '${p.practice.output}'이 남습니다." (사전진단 3문항 실시)`:/정리|성과|사후/.test(b.label)?'"오늘 만든 결과물을 한 분씩 30초로 소개해 주세요. 그리고 내일 업무에서 쓸 한 가지를 적어 주세요." (퀴즈·만족도 안내)':`"${b.label}. 먼저 제가 화면으로 보여 드리겠습니다." (시연 후 핵심 1문장 요약, 질문 1개 받기)`;
  out.push(`  [${b.kind} ${b.minutes}분] ${b.label}`,`    대사/진행: ${say}`);}}out.push('','돌발 상황','- 인터넷 장애: 인쇄 워크북과 강사 화면 시연으로 전환','- 계정 문제: 2인 1조로 진행, 쉬는 시간에 개별 지원','- 진도 편차: 심화 과제 카드(완료자) / 단계 카드(지연자) 배포');return out.join('\n');},
textbook:c=>{const p=c.plan.program;return ['교육생용 교재 · '+p.title,'',`이 교재는 ${c.audience.label}을 위한 ${c.plan.level.label} 수준 교재입니다.`,'','1. 이번 과정에서 배우는 것',...p.goals.map(g=>'  • '+g),'',...p.modules.flatMap((m,i)=>[`${i+2}. ${m.name}`,`  핵심: ${m.activity}`,`  우리 업무에 적용하면: ${c.audience.example}을(를) 가지고 같은 방법으로 연습합니다.`,'  메모: ______________________________','']),'꼭 기억할 안전 수칙',...safety.slice(1),'','더 공부하기: 에코디교육 통합 강의 https://ekodi.kr/edu/courses/'].join('\n');},
workbook:c=>{const p=c.plan.program;return ['실습 워크북 · '+p.title,`대상: ${c.audience.label} / 수준: ${c.plan.level.label}`,'','실습 과제: '+p.practice.task,'사용 자료(합성): '+p.practice.data,'',...p.prompts.map((x,i)=>`단계 ${i+1}. 아래 프롬프트를 입력하고 결과를 기록하세요.\n  프롬프트: ${x}\n  AI 결과 요약: ____________\n  내가 고친 점: ____________`),'',`단계 3. 대상 맞춤 적용: ${c.audience.example}으로 바꿔 다시 해 보세요.`,'','자기 점검','  □ 원문·출처와 대조했다  □ 개인정보를 넣지 않았다  □ 결과물이 목표에 맞다','','최종 결과물: '+p.practice.output,'강사 평가: '+p.rubric+' (각 0~2점)'].join('\n');},
prompts:c=>{const p=c.plan.program;return ['예제 프롬프트 모음 · '+p.title,'',...p.prompts.map((x,i)=>`${i+1}. ${x}`),'',`${p.prompts.length+1}. [대상 맞춤] 나는 ${c.audience.label}이고 ${c.audience.work} 업무를 한다. 위 실습을 내 업무 상황(개인정보 제외)에 맞게 바꾼 예제를 만들어 줘.`,`${p.prompts.length+2}. [검증] 방금 답변에서 사실 확인이 필요한 문장을 모두 찾아 "확인필요"로 표시해.`,'','프롬프트 패턴: 역할 → 맥락 → 과제 → 제약 → 출력형식 → 평가기준'].join('\n');},
dataset:c=>['실습용 데이터 안내 · '+c.plan.program.title,'','자료: '+c.plan.program.practice.data,'성격: 교육용 합성(가상) 자료 — 실제 개인·기관 정보 없음','대상 맞춤 변형: '+c.audience.example,'','데이터 사용 규칙','- 실습 외 용도로 사용하지 않는다','- 실제 업무 데이터로 바꿀 때는 기관 승인과 비식별 처리를 먼저 한다','','강사 준비: 과정별 합성 자료 파일은 강사 운영실(/edu/teach/) 자료함에서 배포합니다. 파일 준비 상태: '+NEED].join('\n'),
sample:c=>['실습 결과물 예시 · '+c.plan.program.title,'','결과물: '+c.plan.program.practice.output,'','좋은 결과물의 특징','- '+c.plan.program.rubric.split('·').join('\n- '),'','예시 구성(합성)',`1) 목적 한 줄: ${c.plan.program.goals[0]}`,'2) 본문: 과제 요구에 맞춘 표 또는 문서','3) 검증 기록: 확인한 출처·수정한 점','4) 남은 확인 사항: "확인필요" 목록','','※ 예시는 학습용이며 실제 기관 실적이 아닙니다.'].join('\n'),
quiz:c=>['퀴즈 및 정답 해설 · '+c.plan.program.title,'',...c.plan.program.quiz.flatMap((q,i)=>[`Q${i+1}. ${q.q}`,...q.choices.map((x,j)=>`   ${'①②③④'[j]} ${x}`),`   정답: ${'①②③④'[q.answer]} · 해설: ${q.explain}`,'']),`Q${c.plan.program.quiz.length+1}. (서술) 오늘 실습에서 AI 결과를 그대로 쓰지 않고 고친 부분과 그 이유를 쓰시오.`,'   채점 기준: 구체적 수정 사례(1점) + 검증 근거(1점)'].join('\n'),
assessment:c=>['사전·사후 역량 평가 · '+c.plan.program.title,'','(1 전혀 아니다 ~ 5 매우 그렇다) 사전 □ / 사후 □',...c.plan.program.goals.map((g,i)=>`${i+1}. [${g}] 나는 이것을 혼자 할 수 있다. ①②③④⑤`),`${c.plan.program.goals.length+1}. 나는 AI 결과를 원문·출처로 확인하는 습관이 있다. ①②③④⑤`,`${c.plan.program.goals.length+2}. 나는 업무에 AI를 안전하게 적용할 자신이 있다. ①②③④⑤`,'','수행 평가: '+c.plan.program.practice.output+' — '+c.plan.program.rubric,'','분석: 문항별 사전·사후 평균 차이와 결과물 점수 분포를 결과보고서에 기재'].join('\n'),
survey:c=>['교육 만족도 설문 · '+c.plan.program.title,'','(1~5점)','1. 교육 내용이 내 업무에 도움이 된다','2. 실습이 충분했다','3. 강사의 설명이 명확했다','4. 교육 시간·난이도가 적절했다','5. 배운 내용을 업무에 적용하겠다','6. 이 교육을 동료에게 추천하겠다','','(서술) 좋았던 점 / 개선할 점 / 더 배우고 싶은 주제','','※ 익명 응답, 이름·연락처를 수집하지 않습니다. 기존 QR 피드백(/edu/study/live/feedback/)과 연동 가능.'].join('\n'),
quote:c=>[...header(c,'교육 견적서 (가견적 양식)'),'항목 | 기준 | 수량 | 금액',`강사료 | ${c.org||'기관'} 강사수당 지급기준 (${NEED}) | ${c.plan.totals.total/60}시간 | ${NEED}`,`원고·교안 개발비 | 기관 기준 (${NEED}) | 1식 | ${NEED}`,`교재·워크북 인쇄 | 인원×부수 | ${c.headcount||NEED} | ${NEED}`,`실습 도구·계정 | 기관 보유/무료 도구 우선 | - | ${NEED}`,`교통·숙박 | 기관 여비 기준 | - | ${NEED}`,'','합계: '+NEED,c.budget?'기관 제시 예산: '+c.budget:'','','※ 이 견적서는 확정 비용이 아닙니다. 기관의 공식 지급기준과 예산을 확인한 후 금액을 기재합니다.','※ 계약·청구 주체는 에코디 헌법의 사업 운영체계(EKODIBIZ 등)에 따르며 별도 승인 후 확정합니다.'].filter(Boolean).join('\n'),
report:c=>[...header(c,'교육 결과보고서'),'1. 교육 개요: 일시 ____ / 장소 ____ / 참여 인원 ____명 (수료 ____명)','2. 운영 내용',...timetableLines(c.plan).map(x=>'  '+x),'3. 성과','  - 사전·사후 평가 평균: 사전 ____ → 사후 ____','  - 결과물: '+c.plan.program.practice.output+' ____건','  - 만족도 평균: ____ / 5','4. 주요 의견 (원문 인용)','  - ____','5. 개선 사항과 후속 제안','  - ____','','※ 수치는 실제 집계 후 기재합니다. 추정값을 넣지 않습니다.'].join('\n'),
certificate:c=>['수료 확인서','','성명: ____________','과정명: '+c.plan.program.title,'교육기간: ____년 __월 __일 ~ ____년 __월 __일 (총 '+(c.plan.totals.total/60)+'시간)','교육기관: 에코디교육','','위 사람은 위 과정을 이수하였음을 확인합니다.','','____년 __월 __일','에코디교육  강사 '+INSTRUCTOR.name+' (서명은 발급 시)','','※ 본 확인서는 교육 이수 사실 확인용이며 국가·공인 자격증이 아닙니다.'].join('\n'),
followup:c=>['후속학습 및 코칭 계획 · '+c.plan.program.title,'','1주 후: 실천 과제 점검 (온라인 10분 설문 또는 단체방)','2주 후: 결과물 개선판 제출 → 강사 피드백','1개월 후: 업무 적용 사례 공유 모임(30분, 선택)','3개월 후: 심화 과정 제안 — '+(c.plan.level.id==='trainer'?'사내 강사 활동 지원':'다음 수준 과정'),'','추천 후속 과정','- 같은 대상의 다음 수준','- 연관 주제: AI 윤리·보안·팩트체크, 에이전틱 AI 업무자동화','','개인정보: 코칭 참여자 연락처는 동의한 경우에만 기관 담당자를 통해 받습니다.'].join('\n')
};

export function makeDoc(kind,ctx){
  const k=DOC_KINDS.find(d=>d.id===kind);if(!k)throw new Error('unknown document');
  return {id:k.id,title:k.label,text:BUILDERS[k.id](ctx)};
}
