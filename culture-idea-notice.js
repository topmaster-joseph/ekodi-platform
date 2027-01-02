// CULTURE-COMMUNITY-001: 분야별 아이디어 제안을 운영자 기기에 알린다. 문자는 쓰지 않는다. 알리지 못해도 글은 그대로 남는다.
import { sendOperatorPush, operatorPushReady } from './operator-push.js';
const NAMES=Object.freeze({culture:'문화예술',art:'아트',photo:'포토',cinema:'영화',reading:'독서',stage:'공연',music:'뮤직',publishing:'출판'});
export async function notifyCultureIdea(env,field,message,send=sendOperatorPush){
  try{
    if(!Object.hasOwn(NAMES,field)||!env?.DB||!operatorPushReady(env))return;
    const text=String(message).replace(/\s+/g,' '),hash={culture:'community-idea',music:'community',publishing:'community'}[field]||'idea';
    await Promise.race([send(env,{title:'에코디'+NAMES[field]+' 새 아이디어',body:[...text].slice(0,80).join(''),targetPath:'/'+field+'/#'+hash,sms:false}),new Promise(resolve=>setTimeout(resolve,2500))]);
  }catch{}
}
