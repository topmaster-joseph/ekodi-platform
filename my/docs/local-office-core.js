// EKODI Office device-only core. All document operations here are deterministic and local.
export function isDeviceMode(search){return new URLSearchParams(search).get('mode')==='local'}
export const DEVICE_DOCS_KEY='ekodi.docs.device.v1';
export const DEVICE_URL='/my/docs/?mode=local';
let zipPromise;
export async function localZipCtor(){
  if(!zipPromise)zipPromise=import('./vendor/jszip-3.10.1.min.js').then(()=>{
    const ctor=globalThis.JSZip;
    if(typeof ctor!=='function'||ctor.version!=='3.10.1')throw new Error('로컬 문서 압축 엔진 초기화 실패');
    return ctor;
  }).catch(error=>{zipPromise=null;throw error});
  return zipPromise;
}
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c]);
const archiveLimit=20*1024*1024, expandedLimit=60*1024*1024;
const u16=(v,p)=>v.getUint16(p,true),u32=(v,p)=>v.getUint32(p,true);
// Bounded central-directory preflight. Reject encrypted, traversal, zip64 and oversized input.
export function assertOfficeZip(buffer){
  const bytes=new Uint8Array(buffer),v=new DataView(buffer);
  if(bytes.length<22||bytes.length>archiveLimit)throw new Error('Office 파일은 20MB 이하만 열 수 있습니다.');
  let eocd=-1;
  for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--)if(u32(v,p)===0x06054b50&&p+22+u16(v,p+20)===bytes.length){eocd=p;break}
  if(eocd<0)throw new Error('ZIP 문서 형식이 올바르지 않습니다.');
  const count=u16(v,eocd+10),length=u32(v,eocd+12),begin=u32(v,eocd+16);
  if(u16(v,eocd+4)||u16(v,eocd+6)||u16(v,eocd+8)!==count||!count||count>600||begin+length!==eocd)throw new Error('지원하지 않는 ZIP 형식입니다.');
  let p=begin,total=0;const names=new Set(),decoder=new TextDecoder('utf-8',{fatal:true});
  for(let i=0;i<count;i++){
    if(p+46>eocd||u32(v,p)!==0x02014b50)throw new Error('ZIP 디렉터리가 손상되었습니다.');
    const flags=u16(v,p+8),method=u16(v,p+10),compressed=u32(v,p+20),expanded=u32(v,p+24),nl=u16(v,p+28),extra=u16(v,p+30),comment=u16(v,p+32),local=u32(v,p+42);
    if(!nl||p+46+nl+extra+comment>eocd||(flags&1)||![0,8].includes(method)||compressed===0xffffffff||expanded===0xffffffff)throw new Error('암호화되었거나 손상된 문서입니다.');
    const name=decoder.decode(bytes.subarray(p+46,p+46+nl));
    if(name.length>300||name.startsWith('/')||name.includes('\\')||name.split('/').some(x=>x==='..'||x==='.')||names.has(name)||/[\x00-\x1f]/.test(name))throw new Error('안전하지 않은 ZIP 경로입니다.');
    names.add(name);total+=expanded;
    if(total>expandedLimit||expanded>20*1024*1024||compressed===0&&expanded>0||compressed>0&&expanded/compressed>300)throw new Error('압축 해제 크기 제한을 초과했습니다.');
    if(local+30>begin||u32(v,local)!==0x04034b50||u16(v,local+8)!==method)throw new Error('ZIP 항목 위치가 손상되었습니다.');
    const dataAt=local+30+u16(v,local+26)+u16(v,local+28);
    if(dataAt+compressed>begin)throw new Error('ZIP 항목 데이터가 손상되었습니다.');
    p+=46+nl+extra+comment;
  }
  if(p!==eocd)throw new Error('ZIP 디렉터리 크기가 불일치합니다.');
  return names;
}
const DOC_NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
// Basic device-only DOCX text conversion, not a full Word layout or original round-trip.
export async function importDeviceDocx(file){
  if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>archiveLimit)throw new Error('DOCX 파일은 20MB 이하만 열 수 있습니다.');
  const buffer=await file.arrayBuffer(),names=assertOfficeZip(buffer);
  if(!names.has('word/document.xml'))throw new Error('Word 본문이 없는 DOCX입니다.');
  const Zip=await localZipCtor(),zip=await Zip.loadAsync(buffer);
  const xml=await zip.file('word/document.xml').async('string');
  if(xml.length>8*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error('지원하지 않는 Word XML입니다.');
  const doc=new DOMParser().parseFromString(xml,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw new Error('Word 본문 XML이 손상되었습니다.');
  const paragraphs=Array.from(doc.getElementsByTagNameNS(DOC_NS,'p'));
  const lines=paragraphs.map(p=>Array.from(p.getElementsByTagNameNS(DOC_NS,'t')).map(t=>t.textContent||'').join(''));
  const text=lines.join('\n\n');if(!text.trim())throw new Error('DOCX 텍스트 본문이 없습니다.');
  return text;
}
export async function createDeviceDocx({blocks}){
  const Zip=await localZipCtor(),zip=new Zip(),ns=DOC_NS;
  const paras=(blocks||[]).slice(0,5000).map(({text})=>'<w:p><w:r><w:t xml:space="preserve">'+esc(text)+'</w:t></w:r></w:p>').join('');
  zip.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml','<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="'+ns+'"><w:body>'+paras+'<w:sectPr/></w:body></w:document>');
  return zip.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
