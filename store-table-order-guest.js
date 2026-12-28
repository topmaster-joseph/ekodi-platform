// STORE-TABLE-ORDERS-001: 손님 QR 주문 화면의 「주문 보내기 · 내 주문」. store-qr-order.js 의 스크립트 안에서 실행되며
// 그 안의 qty·table·render·save·say·won·place 를 쓴다. 매장이 주문을 받는 중이 아니면 아무것도 바꾸지 않는다.
const SUPABASE_URL = 'https://renzehysxirjilvdxacv.supabase.co', PUBLISHABLE = 'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
export const storeTableOrderGuestJs = String.raw`
const SLUG=location.pathname.split('/')[1],SENT='ekodi-qo-sent:'+SLUG,actions=summary.querySelector('.qo-actions'),note=summary.querySelector('.qo-actions')?.previousElementSibling,lead=document.querySelector('.qo-lead,.lead');
const rpc=async(name,body)=>{const r=await fetch('${SUPABASE_URL}/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:'${PUBLISHABLE}','content-type':'application/json'},body:JSON.stringify(body),cache:'no-store'}).catch(()=>null);return r?{ok:r.ok,data:await r.json().catch(()=>null)}:{ok:false,data:null}};
// 매장 관리자 휴대폰 알림(STORE-ORDER-PUSH-001). 서버가 열쇠로 실제 주문을 확인한다. 실패해도 주문은 그대로다.
const ring=k=>{fetch('/api/store-orders/notify',{method:'POST',headers:{'content-type':'application/json','x-ekodi-intake-request':'1'},body:JSON.stringify({slug:SLUG,key:k}),keepalive:true}).catch(()=>{})};
let sent=[],desk=false,pending='',sending=false;try{sent=JSON.parse(localStorage.getItem(SENT)||'[]').filter(x=>x&&Date.now()-x.at<12*60*60*1000).map(x=>({k:String(x.k),at:x.at,t:String(x.t||'')}))}catch{}
const keep=()=>{try{localStorage.setItem(SENT,JSON.stringify(sent))}catch{}};
const sendBtn=document.createElement('button');sendBtn.type='button';sendBtn.id='qo-send';sendBtn.textContent='주문 보내기';sendBtn.hidden=true;actions?.prepend(sendBtn);
const mine=document.createElement('section');mine.className='qo-mine';mine.id='qo-mine';mine.hidden=true;mine.setAttribute('aria-live','polite');summary.before(mine);
const plain={note:note?.textContent||'',lead:lead?.innerHTML||''};
function setDesk(v){desk=v;sendBtn.hidden=!v;summary.classList.toggle('qo-live',v);if(note)note.textContent=v?'「주문 보내기」를 누르면 매장 화면에 바로 표시됩니다. 결제는 매장에서 하고, 옵션·쿠폰은 직원에게 말씀해 주세요.':plain.note;if(lead){if(v)lead.textContent='메뉴를 담고 「주문 보내기」를 누르면 매장으로 바로 전달됩니다. 결제는 매장에서 합니다.';else{lead.innerHTML=plain.lead;showTable()}}}
const add=(p,tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;p.append(n);return n};
function drawMine(rows){mine.hidden=!rows.length;mine.replaceChildren();if(!rows.length)return;add(mine,'h2','보낸 주문');for(const o of rows){const c=document.createElement('article');c.className='qo-sent '+o.status;mine.append(c);
 const wait=(Date.now()-new Date(o.created_at))/60000;add(c,'b',o.seq+'번 주문 · 테이블 '+(o.from?o.from+' → '+o.table+' 자리 이동':o.table));add(c,'strong',{new:'매장 확인을 기다리는 중',accepted:'접수됨 · 준비 중',done:'전달 완료',cancelled:'취소된 주문'}[o.status]||'','qo-sent-state');
 if(o.status==='new'&&wait>=3)add(c,'p','아직 매장에서 확인하지 못했습니다. 직원을 불러 주세요.','qo-sent-late');add(c,'p',o.items.map(i=>i.name+' × '+i.n).join(', ')+' · '+won(o.total));
 if(o.status!=='cancelled'){const p=document.createElement('p');p.className='qo-paycheck'+(o.paid_at?' ok':'');add(p,'strong','결제확인');add(p,'span',o.paid_at?'매장 직원 확인 완료':'매장 직원 확인 전');c.append(p)}
 if(o.status==='new'){const b=add(c,'button','주문 취소');b.type='button';b.onclick=async()=>{if(!confirm('이 주문을 취소할까요?'))return;b.disabled=true;const r=await rpc('store_table_order_mine',{p_keys:[o.key],p_action:'cancel',p_table:null});if(r.ok&&r.data?.[0]?.status==='cancelled')ring(o.key);say(r.ok&&r.data?.[0]?.status==='cancelled'?'주문을 취소했습니다.':'이미 접수되어 취소하지 못했습니다. 직원에게 말씀해 주세요.');refresh()}}}}
// 매장이 자리를 옮겼으면(마지막으로 알던 번호와 다르면) 손님 화면이 매장 번호를 따른다. 이렇게 하지 않으면 새로고침 때 옛 번호로 되돌아간다.
// 요청은 차례로 보내 늦게 온 옛 응답이 새 번호를 덮지 못하게 한다.
let line=Promise.resolve();const refresh=(...a)=>line=line.then(()=>ask(...a)).catch(()=>false);
function syncSeat(rows,follow){let seat='';for(const o of rows){const x=sent.find(y=>y.k===o.key);if(!x)continue;if(follow&&active(o)&&x.t&&x.t!==String(o.table))seat=String(o.table);x.t=String(o.table)}keep();
 if(seat&&seat!==table){table=seat;from='';try{const u=new URL(location.href);u.searchParams.set('table',table);history.replaceState(null,'',u)}catch{}showTable();save();say('매장에서 테이블 '+table+'번으로 옮겼습니다.')}}
async function ask(action='status',seat=null){if(!sent.length){drawMine([]);return}const r=await rpc('store_table_order_mine',{p_keys:sent.map(x=>x.k).slice(-20),p_action:action,p_table:seat});if(!r.ok||!Array.isArray(r.data))return false;syncSeat(r.data,action!=='move');drawMine(r.data);return r.data}
const active=o=>o.status==='new'||o.status==='accepted'||(o.status==='done'&&!o.paid_at);
async function followSeat(){if(!sent.length||!table)return;const now=await refresh();if(!now||!now.some(o=>active(o)&&String(o.table)!==table))return;const r=await refresh('move',Number(table));if(r)for(const o of r)if(active(o)&&now.some(x=>x.key===o.key&&x.table!==o.table))ring(o.key);say(r&&!r.some(o=>active(o)&&String(o.table)!==table)?'보낸 주문도 테이블 '+table+'번으로 옮겼습니다.':'보낸 주문을 옮기지 못했습니다. 직원에게 알려 주세요.')}
const FAIL={desk_closed:'지금은 주문을 받지 않습니다. 전화하거나 카운터에서 주문해 주세요.',table_required:'테이블 번호를 골라 주세요.',menu_changed:'그사이 품절되거나 바뀐 메뉴가 있습니다. 화면을 새로고침해 주세요.',too_many_orders:'확인을 기다리는 주문이 많습니다. 직원을 불러 주세요.'};
sendBtn.onclick=async()=>{if(sending)return;const r=render();if(!r.items){say('메뉴를 먼저 담아 주세요.');return}if(!table||!/^\d+$/.test(table)){say('테이블 번호를 골라 주세요.');select?.focus();return}
 if(!confirm('테이블 '+table+'번으로 '+r.items+'개, '+won(r.sum)+' 주문을 보낼까요?'))return;sending=true;sendBtn.disabled=true;sendBtn.textContent='보내는 중…';
 const items=[...qty].filter(x=>x[1]>0).map(([id,n])=>({id,n})),body=JSON.stringify([table,items]);
 // 응답이 끊겨 다시 눌러도 같은 열쇠를 써서 주문이 두 번 들어가지 않는다.
 if(!pending||pending.body!==body)pending={body,k:crypto.randomUUID()};sent.push({k:pending.k,at:Date.now(),t:table});sent=sent.filter((x,i)=>sent.findIndex(y=>y.k===x.k)===i);keep();
 const s=await rpc('store_table_order_send',{p_slug:SLUG,p_table:Number(table),p_items:items,p_key:pending.k});sending=false;sendBtn.disabled=false;sendBtn.textContent='주문 보내기';
 if(s.ok){ring(pending.k);pending='';qty.clear();from='';showTable();render();save();await refresh();mine.scrollIntoView({behavior:'smooth',block:'center'});say('주문을 보냈습니다.');return}
 if(s.data?.message){sent=sent.filter(x=>x.k!==pending.k);keep();pending=''}alert(s.data?.message?FAIL[s.data.message]||'주문을 보내지 못했습니다. 직원을 불러 주세요.':'연결이 불안정해 주문이 갔는지 확인하지 못했습니다. 「주문 보내기」를 다시 누르거나 직원에게 확인해 주세요.');if(s.data?.message==='desk_closed')setDesk(false)};
select?.addEventListener('change',followSeat);
async function tick(){if(document.visibilityState==='visible'){const r=await rpc('store_table_order_open',{p_slug:SLUG});if(r.ok&&!sending&&(r.data===true)!==desk)setDesk(r.data===true);if(sent.length)await refresh()}}
setInterval(tick,15000);document.addEventListener('visibilitychange',tick);followSeat().finally(tick);
`;
export const storeTableOrderGuestCss = `#qo-send{flex:1 0 100%;min-height:56px;background:#c62a20;border-color:#c62a20;color:#fff;font-size:18px}#qo-send:disabled{opacity:.6}#qo-send[hidden]{display:none}.qo-mine{margin:18px 0 10px}.qo-mine[hidden]{display:none}.qo-mine h2{margin:0 0 8px;font-size:17px}.qo-sent{display:grid;gap:4px;margin:0 0 8px;padding:12px 14px;border:2px solid #c62a20;border-radius:12px;background:#fff;color:#1c2421}.qo-sent.accepted{border-color:#1f8a4f}.qo-sent.done,.qo-sent.cancelled{border-color:#a9b8af}.qo-sent .qo-sent-state{font-size:18px}.qo-sent p{margin:0;font-size:14px}.qo-sent .qo-sent-late{font-weight:800;color:#b3261e}.qo-sent p.qo-paycheck{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:2px solid #1c2421;border-radius:10px;color:#b3261e;font-weight:700}.qo-sent .qo-paycheck strong{font-size:20px;font-weight:900;color:#1c2421}.qo-sent p.qo-paycheck.ok{border-color:#0f6b3a;color:#0f6b3a}.qo-live:has(.qo-line-empty) .qo-paycheck{display:none}.qo-sent button{justify-self:start;min-height:40px;padding:0 14px;border:1px solid #cfc7ba;border-radius:10px;background:#fff;color:#1c2421;font:inherit;font-size:14px;cursor:pointer}`;
