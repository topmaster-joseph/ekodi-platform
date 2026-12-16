// 정찬균 전문강사 공개 포트폴리오 데이터 (2026-12-08).
// 공개 원칙: 강사 본인이 공개를 허락한 항목만 싣는다. 주소·주민번호·신분증·통장·자격증 원본·서명은 싣지 않는다.
// verify: 'self'(강사 본인 확인, 날짜) · 'record'(에코디 운영 기록으로 확인) · 'pending'(이력서 기재, 증빙 원본 확인 전)
import {INSTRUCTOR} from '../../study/live/courses/instructor.js';
export {INSTRUCTOR};
export const VERIFY_LABEL=Object.freeze({self:'본인 확인',record:'운영 기록 확인',pending:'증빙 확인 중'});
export const PROFILE=Object.freeze({
  education:[
    {text:'국립목포대학교 대학원 경영정보시스템 전공 박사',verify:'self',note:'박사 학위 본인 확인 2026-10-22 · 이력서 기재: 일반대학원 경영정보시스템 분야 경영학박사(2026.08) · 학위증명서 원본 대조 확인필요'},
    {text:'국립목포대학교 대학원 경영정보시스템 경영학석사 (2013.08)',verify:'pending',note:'2026.11.25 이력서 기재'},
    {text:'목포대학교 경영학과 경영학사 (2003.02)',verify:'pending',note:'2026.11.25 이력서 기재'}],
  career:INSTRUCTOR.roles.map(text=>({text,verify:'self',note:'강사 공개 프로필 (2026-10-22 확인)'})),
  specialties:['생성형 AI 실무 활용(ChatGPT·Claude·Gemini·FactChat)','AI 행정업무 혁신·문서 자동화','에이전틱 AI 업무자동화와 플랫폼 운영','소상공인·지역상권 디지털 경영','교육설계·AI 강사 양성','실천신학·공동체 리더십'],
  credentials:[{text:'자격증',verify:'pending',note:'자격증 사본 확인 후 게시 (현재 게시 항목 없음)'}],
  research:[{text:'Information Technology and Management 공동논문 (2015) — 서비스로봇 기술수용 연구',verify:'pending',note:'논문 서지정보(DOI) 확인필요'},{text:'박사학위 논문 — 경영정보시스템',verify:'pending',note:'논문 제목·등록 정보 확인필요'}],
  books:INSTRUCTOR.books.map(text=>({text,verify:'record',note:'에코디 출판 등록'})),
  lectures:[{text:'국립목포대학교 교직원 대상 생성형 AI(FactChat) 실무교육 — 전 직원 6차수, 3시간',date:'2026-11-16~18',verify:'record',note:'에코디교육 강의안·피드백 운영 기록 /edu/study/ · 기관 확인서 원본 확인필요'}],
  projects:[{text:'EKODI 플랫폼 — 교육·연구·출판·비즈니스 통합 운영',url:'https://ekodi.kr/',verify:'record'},{text:'청계면상인회 홈페이지와 골목축제 운영',url:'https://cgma.or.kr/',verify:'record'},{text:'에코디교육 실습형 강의실·발표 스튜디오',url:'https://ekodi.kr/edu/study/',verify:'record'}],
  growth:[
    {term:'2027 상반기',goal:'무안·목포·전남 평생학습 강사은행 및 강사 풀 등록',measure:'등록 승인 기관 수'},
    {term:'2027 상반기',goal:'공공기관·대학 AI 실무교육 출강',measure:'출강 기관·시간·만족도(증빙 포함)'},
    {term:'2027 연중',goal:'36개 과정 중 핵심 10개 과정 시연·교안 완성',measure:'10분 시연 영상·강의계획서 완성 수'},
    {term:'2027 연중',goal:'AI 강사 양성과정 운영',measure:'수료자 수·후속 출강 연계'}]
});
