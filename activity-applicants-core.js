// ACTIVITY-APPLICANTS-001 (대표 지시 2026-12-25): 에코디 활동 신청 화면은 「신청현황」을 항상 보여 준다.
// 공개하는 값은 번호·가린 이름·가린 휴대폰 번호뿐이다. 가리는 방식은 주민 탄원 연명부(2026-12-04 대표 결정)와 같다.
// 이 안내가 없던 때의 신청자는 「열람: 운영관리자」에만 동의했으므로, 로그인한 운영자에게만 (똑같이 가려서) 보이고 공개 화면에서는 건수로만 센다.
import { maskName, maskPhone } from './resident-petition-public-signers.js';
export function activityApplicants(rows,{operator=false}={}){
  const list=Array.isArray(rows)?rows:[];
  const named=list.filter(row=>operator===true||row.noticed===true);
  return {total:list.length,unnamed:list.length-named.length,rows:named.map((row,i)=>({no:i+1,name:maskName(row.name),phone:maskPhone(row.phone),...(row.noticed===true?{}:{operatorOnly:true})}))};
}
