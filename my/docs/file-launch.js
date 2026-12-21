// EKODI Office local file launch: only OS-selected handles, never a directory scan or cloud upload.
export const FILE_LAUNCH_EXTENSIONS=Object.freeze(['hwpx','docx']);
const MAX_FILE_BYTES=20*1024*1024;
const MAX_BATCH=12;
export function createImportQueue(importFiles){
  let tail=Promise.resolve();
  return files=>{
    const pending=tail.then(()=>importFiles(files));
    tail=pending.catch(()=>{});
    return pending;
  };
}
export function registerFileLaunch({queue,canImport,importFiles,report=()=>{}}){
  if(typeof queue?.setConsumer!=='function')return false;
  const run=createImportQueue(async handles=>{
    if(!canImport()){report({opened:0,failed:handles.length,reason:'readonly'});return}
    if(handles.length>MAX_BATCH){report({opened:0,failed:handles.length,reason:'batch'});return}
    let opened=0,failed=0;
    const processed=new Set();
    for(const handle of handles){
      try{
        if(processed.has(handle))continue;
        processed.add(handle);
        if(!canImport()||handle?.kind!=='file'||typeof handle.getFile!=='function')throw new Error('invalid');
        const file=await handle.getFile();
        const ext=String(file?.name||'').split('.').pop().toLowerCase();
        if(!FILE_LAUNCH_EXTENSIONS.includes(ext)||!Number.isFinite(file.size)||file.size<=0||file.size>MAX_FILE_BYTES)throw new Error('unsupported');
        // Account save is intentionally not called; importFile creates a local editable copy.
        await importFiles([file]);opened++;
      }catch{failed++}
    }
    report({opened,failed,reason:failed?'partial':'ok'});
  });
  queue.setConsumer(params=>{
    // launchQueue can also be invoked for a normal start, with no files.
    const handles=Array.from(params?.files||[]);
    if(handles.length)return run(handles);
  });
  return true;
}
