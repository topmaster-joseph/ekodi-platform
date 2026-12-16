// EKODI vault autofill (PERSONAL-CREDENTIAL-VAULT-001 stage 3).
// Accepts a short-lived My EKODI session only from the pinned ekodi.kr connect page and keeps it
// in chrome.storage.session (memory only, cleared when the browser closes). No secret is stored.
const CONNECT_PREFIX='https://ekodi.kr/my/security/vault/connect/';
chrome.runtime.onMessageExternal.addListener((message,sender,sendResponse)=>{
  const fromConnect=typeof sender?.url==='string'&&sender.url.startsWith(CONNECT_PREFIX)&&sender.origin==='https://ekodi.kr';
  if(!fromConnect||message?.type!=='ekodi-vault-session'){sendResponse({ok:false});return}
  const token=String(message.accessToken||'');
  const expiresAt=Number(message.expiresAt)||0;
  if(token.split('.').length!==3||token.length>4096||expiresAt*1000<Date.now()){sendResponse({ok:false});return}
  chrome.storage.session.set({ekodiVaultSession:{token,expiresAt}}).then(()=>sendResponse({ok:true}));
  return true;
});
