// CGMA annual membership dues: the designated year tab, not account creation or a budget estimate.
// This parser never writes accounting rows, membership applications, or the source sheet.
import {normalizeText} from './cgma-member-roster-match.mjs';
export const annualDuesYear=(now=Date.now())=>new Date(now+9*3600000).getUTCFullYear();
const key=(store,name)=>JSON.stringify([normalizeText(store),normalizeText(name)]);
const money=x=>{
 const s=String(x??'').trim();
 if(!s)return 0;
 if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s))throw Error('dues_amount_invalid');
 const n=Number(s.replace(/,/g,''));if(!Number.isSafeInteger(n)||n<0)throw Error('dues_amount_invalid');return n;
};
export function parseAnnualDues(values,year){
 if(!Number.isInteger(year)||year<2020||year>2099||!Array.isArray(values)||values.length<4||values.length>10000)throw Error('dues_source_unavailable');
 const headers=['연번','일자','상호','이름','금액','비고(특이사항)'];
 if(normalizeText(values[0]?.[0])!=='상인회 정회원 현황(회비납부순)'||headers.some((h,i)=>normalizeText(values[2]?.[i])!==h)||normalizeText(values[3]?.[2])!=='(소계)'||!String(values[3]?.[4]??'').trim())throw Error('dues_schema_mismatch');
 const total=money(values[3][4]),amounts=new Map(),seen=new Set();let sum=0;
 for(const row of values.slice(4)){
  if(!Array.isArray(row))throw Error('dues_row_invalid');
  if(!row.slice(1,6).some(v=>String(v??'').trim()))continue;
  const no=String(row[0]??'').trim(),date=String(row[1]??'').trim(),store=normalizeText(row[2]),name=normalizeText(row[3]);
  if(!/^\d{1,12}$/.test(no)||seen.has(no)||!date||!store||!name)throw Error('dues_row_invalid');
  // Payment dates may be in the preceding December: the designated tab
  // identifies the dues year. Never count a payment from another year tab.
  seen.add(no);const amount=money(row[4]),k=key(store,name);
  sum+=amount;if(!Number.isSafeInteger(sum))throw Error('dues_amount_invalid');
  amounts.set(k,(amounts.get(k)||0)+amount);
 }
 // An empty or partially read spreadsheet must never mass-demote members.
 if(!seen.size||sum!==total)throw Error('dues_source_incomplete');
 return {year,total,amounts};
}
export function gradeForDues(snapshot,subject){
 if(!snapshot||!(snapshot.amounts instanceof Map)||!normalizeText(subject?.store)||!normalizeText(subject?.name))return 'review_required';
 return (snapshot.amounts.get(key(subject.store,subject.name))||0)>0?'regular':'associate';
}
export function rosterDuesGrade(snapshot,row){
 // An unapproved or manually disabled row is not promoted by a payment.
 if(normalizeText(row?.status)!=='active')return normalizeText(row?.status)==='associate'?'associate':'review_required';
 return gradeForDues(snapshot,row);
}
