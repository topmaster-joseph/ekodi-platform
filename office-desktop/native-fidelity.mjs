// Local compatibility primitives. Call with an independently acquired, audited engine and independently rendered reference pages. Never insert returned SVG into a privileged DOM. Exact pixel equality is evidence only for the supplied pages, not blanket format compatibility.
export function renderNativePages(HwpDocument,bytes,format){
  if(typeof HwpDocument!=='function')throw Error('native engine unavailable');
  if(!(bytes instanceof Uint8Array)||bytes.length<8||bytes.length>20*1024*1024)throw Error('invalid document size');
  const signature=format==='hwpx'?[80,75,3,4]:format==='hwp'?[208,207,17,224,161,177,26,225]:[];
  if(!signature.length||signature.some((b,i)=>bytes[i]!==b))throw Error('invalid document format');
  const doc=new HwpDocument(bytes.slice());
  try{
    const count=doc.pageCount();
    if(!Number.isInteger(count)||count<1||count>200)throw Error('invalid page count');
    let total=0;const pages=[];
    for(let i=0;i<count;i++){
      const svg=doc.renderPageSvg(i);
      if(typeof svg!=='string'||!svg.trimStart().startsWith('<svg'))throw Error('invalid rendered page');
      total+=svg.length;if(total>32*1024*1024)throw Error('render budget exceeded');
      pages.push(svg);
    }
    return {format,pages};
  }finally{doc.free();}
}
export function compareRenderedPages(reference,candidate){
  if(!Array.isArray(reference)||!Array.isArray(candidate)||!reference.length||reference.length>200||candidate.length!==reference.length)throw Error('page count mismatch');
  let totalPixels=0,changedPixels=0;
  const pages=reference.map((r,i)=>{
    const c=candidate[i];
    if(!c||!Number.isInteger(r.width)||!Number.isInteger(r.height)||r.width<1||r.height<1||r.width!==c.width||r.height!==c.height)throw Error('page dimensions mismatch');
    const pixels=r.width*r.height;
    if(!Number.isSafeInteger(pixels)||pixels>16000000||totalPixels+pixels>80000000)throw Error('pixel budget exceeded');
    if(!(r.rgba instanceof Uint8Array)||!(c.rgba instanceof Uint8Array)||r.rgba.length!==pixels*4||c.rgba.length!==pixels*4)throw Error('invalid pixel buffer');
    let changed=0;
    for(let j=0;j<r.rgba.length;j+=4)if(r.rgba[j]!==c.rgba[j]||r.rgba[j+1]!==c.rgba[j+1]||r.rgba[j+2]!==c.rgba[j+2]||r.rgba[j+3]!==c.rgba[j+3])changed++;
    totalPixels+=pixels;changedPixels+=changed;
    return {page:i+1,pixels,changedPixels:changed};
  });
  return {equal:changedPixels===0,totalPixels,changedPixels,pages};
}
