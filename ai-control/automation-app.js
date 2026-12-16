// EKODI-AUTOMATION-APP-001: show the one-time manifest code GitHub returns so the owner can hand it over.
{
  const params=new URLSearchParams(location.search);
  const code=(params.get('code')||'').replace(/[^A-Za-z0-9_-]/g,'');
  if(code&&params.get('state')==='ekodi-automation-reader'){
    document.getElementById('step-create').hidden=true;
    document.getElementById('step-code').hidden=false;
    document.getElementById('aaCode').textContent=code;
    document.getElementById('aaCopy').addEventListener('click',async e=>{
      try{await navigator.clipboard.writeText(code);e.target.textContent='복사됨'}catch{e.target.textContent='직접 선택해 복사해 주세요'}
    });
    history.replaceState(null,'',location.pathname);
  }
}
