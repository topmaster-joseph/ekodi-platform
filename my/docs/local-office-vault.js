// Device-only HWPX original vault. No network, no account identity or cloud storage access.
const DB='ekodi-docs-device-originals-v1',STORE='originals',MAX=60*1024*1024,MAX_FILE=20*1024*1024;
const LOCAL_ID=/^local-[0-9a-f-]{36}$/i;
const hash=async buffer=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),x=>x.toString(16).padStart(2,'0')).join('');
function openDb(){
  return new Promise((resolve,reject)=>{
    if(!globalThis.indexedDB){reject(new Error('이 브라우저에서는 원본의 기기 보관을 사용할 수 없습니다.'));return}
    const req=indexedDB.open(DB,1);
    req.onupgradeneeded=()=>{req.result.createObjectStore(STORE,{keyPath:'id'})};
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('기기 원본 보관함을 열 수 없습니다.'));
  });
}
export async function makeOriginalRecord(id,name,buffer){
  if(!LOCAL_ID.test(id)||!String(name).toLowerCase().endsWith('.hwpx')||String(name).length>255||!(buffer instanceof ArrayBuffer)||buffer.byteLength===0||buffer.byteLength>MAX_FILE)throw new Error('원본 보관 범위를 벗어났습니다.');
  const copy=buffer.slice(0);return {id,name:String(name),buffer:copy,sha256:await hash(copy)};
}
export async function verifyOriginalRecord(record,id){
  if(!record||record.id!==id||!LOCAL_ID.test(id)||!(record.buffer instanceof ArrayBuffer)||record.buffer.byteLength===0||record.buffer.byteLength>MAX_FILE||!String(record.name).toLowerCase().endsWith('.hwpx')||await hash(record.buffer)!==record.sha256)throw new Error('기기에 보관한 HWPX 원본 검증에 실패했습니다.');
  return {sourceBuffer:record.buffer,sourceFile:new File([record.buffer],record.name,{type:'application/hwp+zip'}),sourceName:record.name};
}
export async function storeDeviceOriginal(id,file,buffer){
  const row=await makeOriginalRecord(id,file.name,buffer),db=await openDb();
  try{await new Promise((resolve,reject)=>{
    const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),req=store.getAll();
    let failure;
    req.onsuccess=()=>{
      const total=req.result.filter(x=>x.id!==id).reduce((sum,x)=>sum+(x.buffer?.byteLength||0),0);
      if(total+row.buffer.byteLength>MAX){failure=new Error('기기 원본 보관 한도(60MB)입니다. 원본 파일을 별도로 보관하세요.');tx.abort();return}
      store.put(row);
    };
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(failure||tx.error||new Error('기기 원본 저장이 취소되었습니다.'));tx.onerror=()=>reject(tx.error);
  })}finally{db.close()}
}
export async function loadDeviceOriginal(id){
  if(!LOCAL_ID.test(id))return null;
  const db=await openDb();
  try{const row=await new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});return row?await verifyOriginalRecord(row,id):null}finally{db.close()}
}
