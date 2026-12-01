/* EKODI Print — browser-only print file inspection, never a printer certification.
 * Reads at most the first 128 KiB of a selected local file. No upload, cookies,
 * remote API, persistence or payment. A human printer must still approve artwork. */
'use strict';
(function(root){
  const MAX_BYTES=20*1024*1024;
  const PREFIX_BYTES=128*1024;
  // These are image PPI at final print size, NOT printer dots-per-inch (DPI).
  // Advisory: 300 PPI close-view print; 150 PPI posters; 100 PPI banners at distance.
  // Providers may require higher/lower specifications. Confirm before paid orders.
  // https://www.hp.com/us-en/tech-takes/printing/how-to/large-format-printing-best-practices.html
  const RECOMMENDED_DPI=Object.freeze({
    cards:300,banners:100,flyers:300,posters:150,stickers:300,booklets:300
  });
  function physical(formatLabel){
    const m=String(formatLabel||'').match(/([1-9]\d{0,4})\s*[×xX]\s*([1-9]\d{0,4})\s*mm\b/i);
    if(!m)return null;
    const width=Number(m[1]),height=Number(m[2]);
    return width>0&&height>0?{width,height}:null;
  }
  function detectedType(b){
    if(b.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n))return 'image/png';
    if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';
    if(b.length>=5&&b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70&&b[4]===45)return 'application/pdf';
    return null;
  }
  function pngSize(b){
    if(b.length<24)return null;
    // First PNG chunk must be IHDR and its dimensions are unsigned big-endian.
    if(b[12]!==73||b[13]!==72||b[14]!==68||b[15]!==82)return null;
    const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
    const width=view.getUint32(16),height=view.getUint32(20);
    return width&&height&&width<=1000000&&height<=1000000?{width,height}:null;
  }
  function jpegSize(b){
    let i=2;
    const sof=new Set([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf]);
    while(i+8<b.length){
      if(b[i]!==255){i++;continue;}
      while(b[i]===255)i++;
      const marker=b[i++];
      if(marker===0xd9||marker===0xda)return null;
      if(marker===0x01||(marker>=0xd0&&marker<=0xd8))continue;
      if(i+1>=b.length)return null;
      const chunk=(b[i]<<8)|b[i+1];
      if(chunk<2||i+chunk>b.length)return null;
      if(sof.has(marker)){
        if(chunk<7)return null;
        const height=(b[i+3]<<8)|b[i+4],width=(b[i+5]<<8)|b[i+6];
        return height&&width?{width,height}:null;
      }
      i+=chunk;
    }
    return null;
  }
  function density(px,mm){
    // Orientation of a supplied image may be rotated in the design.
    const regular=Math.min(px.width/mm.width,px.height/mm.height);
    const rotated=Math.min(px.width/mm.height,px.height/mm.width);
    return Math.floor(Math.max(regular,rotated)*25.4);
  }
  function label(result){
    if(!result.allowed)return '파일을 첨부할 수 없습니다: '+result.notes.join(' ');
    if(result.type==='application/pdf')return 'PDF 형식 확인 · 인쇄소의 페이지 크기·도련·폰트·CMYK 검수 필요';
    if(result.dpi===null)return '이미지 형식 확인 · 실제 픽셀 해상도 또는 제작 규격의 수동 확인 필요';
    return result.dpi+' PPI 상당 (참고 기준 '+result.recommendedDpi+' PPI 이상) · '+
      (result.dpi<result.recommendedDpi?'저해상도 검토 필요':'픽셀 해상도 기준 통과, 별도 인쇄 검수 필요');
  }
  function blocked(message){
    const r={allowed:false,type:null,dpi:null,recommendedDpi:null,notes:[message],size:null,physical:null,pixels:null};
    return {...r,summary:label(r)};
  }
  async function inspect(file,{productKey='flyers',formatLabel=''}={}){
    if(!file||typeof file.slice!=='function'||!Number.isFinite(file.size))
      return blocked('파일을 선택해 주세요.');
    if(file.size<=0||file.size>MAX_BYTES)
      return blocked('파일은 0MB 초과, 20MB 이하여야 합니다.');
    const declared=String(file.type||'').toLowerCase();
    if(!['image/png','image/jpeg','application/pdf'].includes(declared))
      return blocked('PDF, PNG, JPG 파일만 허용됩니다.');
    let bytes;
    try{bytes=new Uint8Array(await file.slice(0,PREFIX_BYTES).arrayBuffer())}
    catch{return blocked('파일 첫 부분을 읽을 수 없습니다.')}
    const type=detectedType(bytes);
    if(type!==declared)
      return blocked('파일 내부 형식과 확장자·MIME 형식이 일치하지 않습니다.');
    const size=physical(formatLabel);
    const pixels=type==='image/png'?pngSize(bytes):type==='image/jpeg'?jpegSize(bytes):null;
    const required=RECOMMENDED_DPI[productKey]||300;
    const dpi=pixels&&size?density(pixels,size):null;
    const notes=[
      '브라우저에서 파일 헤더만 확인했으며 서버에 업로드하지 않았습니다.',
      '원본 인쇄 전 색상(CMYK), 도련·재단, 서체 포함, 이미지 저작권을 인쇄업체와 확인해야 합니다.'
    ];
    if(type==='application/pdf')notes.push('PDF/X 표준 준수, 페이지 크기, 글꼴 임베딩은 자동 판정하지 않습니다.');
    if(type!=='application/pdf'&&!size)notes.push('견적 규격을 mm 단위로 확인할 수 없어 DPI를 산출하지 못했습니다.');
    if(type!=='application/pdf'&&!pixels)notes.push('이미지 크기를 확인할 수 없어 수동 검수가 필요합니다.');
    if(dpi!==null&&dpi<required)notes.push('요청 크기에 비해 해상도가 낮으므로 인쇄업체 검수 후 보완이 필요합니다.');
    if(productKey==='banners')notes.push('현수막 여백, 접합·봉제·아일렛은 제작업체 사양을 우선합니다.');
    const result={allowed:true,type,dpi,recommendedDpi:required,notes,size,physical:size,pixels};
    return {...result,summary:label(result)};
  }
  root.EKODIPrintPreflight=Object.freeze({inspect,physical,detectedType,pngSize,jpegSize,density,MAX_BYTES});
})(typeof window!=='undefined'?window:globalThis);
