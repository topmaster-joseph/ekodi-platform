import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
// EKODI-PHOTO-001 · 에코디사진 관리 화면. 휴대폰·구글 포토 원본은 바꾸지 않고, 고른 사진의 사본만 다룬다.
const config=window.EKODI_MY_CONFIG||{};
const $=id=>document.getElementById(id);
const sb=config.dataEnabled&&config.supabaseUrl&&config.supabasePublishableKey?createClient(config.supabaseUrl,config.supabasePublishableKey,{auth:{detectSessionInUrl:true,persistSession:true}}):null;
const TABS=['phone','shared','albums','google'];
let state={albums:[],accounts:[],stats:{count:0,bytes:0}},photos=[],nextOffset=null,busy=false,sharing=null,loadSeq=0,importRun=0;
const selected=new Set();
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const authUrl=new URL('https://ekodi.kr/auth/?site=my');authUrl.searchParams.set('return_to','https://ekodi.kr/photos');$('loginLink').href=authUrl.toString();
function note(text,kind=''){$('notice').textContent=text;$('notice').className='ph-status'+(kind?' '+kind:'')}
// 올리거나 저장하는 동안 화면 아래에 고정해 보여 준다(스크롤 위치와 상관없이 보임). total 이 없으면 움직이는 막대만.
function working(text,done=0,total=0){
  $('workingText').textContent=text;const bar=$('workingBar');
  if(total){bar.max=total;bar.value=done}else bar.removeAttribute('value');
  $('working').hidden=!text;document.querySelectorAll('[data-import],[data-upload]').forEach(b=>{b.disabled=Boolean(text)});
}
addEventListener('beforeunload',e=>{if(!$('working').hidden)e.preventDefault()});
async function handoff(){
  if(!location.hash.includes('ekodi_token'))return;
  const p=new URLSearchParams(location.hash.slice(1)),token=p.get('ekodi_token');
  try{const {error}=await sb.auth.verifyOtp({token_hash:token,type:p.get('ekodi_type')||'email'});if(error){const {data:{session}}=await sb.auth.getSession();if(!session)throw error}}
  finally{history.replaceState({},'',location.pathname+location.search)}
}
async function call(path,init={}){
  const {data:{session}}=await sb.auth.getSession();
  const headers={authorization:`Bearer ${session?.access_token||''}`,...(typeof init.body==='string'?{'content-type':'application/json'}:{})};
  const res=await fetch(path,{...init,headers,cache:'no-store'});
  if(!res.ok){const d=await res.json().catch(()=>({}));throw Object.assign(new Error(d.error||'요청을 처리하지 못했습니다.'),{code:d.code,status:res.status})}
  return res;
}
const api=async(path,method='GET',body)=>(await call('/api/photos'+path,{method,...(body?{body:JSON.stringify(body)}:{})})).json();
const toDataUrl=blob=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(blob)});
const image=async(id,size)=>toDataUrl(await (await call(`/api/photos/items/${id}/${size}`)).blob());

function tab(name){if(!TABS.includes(name))name='phone';document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===name)));document.querySelectorAll('[data-panel]').forEach(p=>{p.hidden=p.dataset.panel!==name});history.replaceState(null,'','#'+name);if(name==='shared')loadPhotos(true).catch(report)}
function report(error){note(error.message,'err');if(['PHOTOS_SCOPE_REQUIRED','PHOTOS_API_DISABLED','MAIL_REAUTH_REQUIRED','MAIL_ACCOUNT_NOT_CONNECTED'].includes(error.code))tab('google')}
const option=(value,text)=>{const o=document.createElement('option');o.value=value;o.textContent=text;return o};
const button=(text,cls,run)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=text;b.addEventListener('click',()=>Promise.resolve(run()).catch(report));return b};
const size=n=>n<1048576?`${Math.ceil(n/1024)}KB`:n<1073741824?`${(n/1048576).toFixed(1)}MB`:`${(n/1073741824).toFixed(2)}GB`;

async function refresh(){
  state=await api('/');
  $('stats').textContent=`전체 ${state.stats.count}장 · ${size(state.stats.bytes)}`;
  const filter=$('albumFilter').value,target=$('targetAlbum').value,account=$('account').value;
  $('albumFilter').replaceChildren(option('','모든 공유 사진'),...state.albums.map(a=>option(a.id,`${a.title} (${a.count})`)));$('albumFilter').value=state.albums.some(a=>a.id===filter)?filter:'';
  $('targetAlbum').replaceChildren(...state.albums.map(a=>option(a.id,a.title)));if(state.albums.some(a=>a.id===target))$('targetAlbum').value=target;
  $('account').replaceChildren(...state.accounts.map(a=>option(a.id,a.email+(a.photosScope?' · 연결됨':''))));
  const best=state.accounts.find(a=>String(a.id)===account)||state.accounts.find(a=>a.photosScope)||state.accounts.find(a=>a.email==='topmaster.joseph@gmail.com')||state.accounts[0];
  if(best)$('account').value=String(best.id);
  renderAccount();renderAlbums();
}
const currentAccount=()=>state.accounts.find(a=>String(a.id)===$('account').value);
function renderAccount(){const a=currentAccount();$('connect').disabled=!a;$('connect').textContent=a?.photosScope?'다시 연결':'연결하기';$('accountState').textContent=!a?'연결할 구글 계정이 없습니다. 메일 관리에서 구글 계정을 먼저 등록해 주세요.':a.photosScope?`${a.email}에서 사진을 고를 수 있습니다.`:`${a.email}의 사진 고르기 권한이 아직 없습니다.`;$('openPhotos').href=a?`https://photos.google.com/?authuser=${encodeURIComponent(a.email)}`:'https://photos.google.com/'}
function renderAlbums(){
  $('albumList').replaceChildren(...state.albums.map(a=>{
    const li=document.createElement('li'),name=document.createElement('strong'),info=document.createElement('span'),row=document.createElement('div');
    name.textContent=a.title;info.className='ph-muted';info.textContent=`사진 ${a.count}장 · ${a.shareUrl?'링크 공유 중':'나만 보기'}`;row.className='ph-row';
    row.append(button('사진 보기','ghost',()=>{$('albumFilter').value=a.id;tab('shared')}));
    if(a.shareUrl)row.append(button('링크 복사','primary',async()=>{await navigator.clipboard.writeText(a.shareUrl);note('공유 링크를 복사했습니다.','ok')}),button('공유 끄기','ghost',async()=>{await api(`/albums/${a.id}/share`,'DELETE');await refresh();note('공유를 껐습니다. 기존 링크로는 앨범을 새로 열 수 없습니다.','ok')}));
    else row.append(button('공유 켜기','primary',()=>{sharing=a.id;$('consent').checked=false;$('shareGo').disabled=true;$('shareDialog').showModal()}));
    row.append(button('이름 바꾸기','ghost',async()=>{const t=prompt('앨범 이름',a.title);if(!t?.trim())return;await api(`/albums/${a.id}`,'PUT',{title:t});await refresh()}),button('앨범 삭제','ghost danger',async()=>{if(!confirm(`「${a.title}」 앨범을 지울까요? 안에 있던 사진은 공유 사진에 남습니다.`))return;await api(`/albums/${a.id}`,'DELETE');await refresh();note('앨범을 지웠습니다.','ok')}));
    li.append(name,info,row);return li}));
  if(!state.albums.length){const li=document.createElement('li');li.textContent='아직 앨범이 없습니다. 위에서 첫 앨범을 만들어 주세요.';$('albumList').append(li)}
}
const seen=new IntersectionObserver(items=>{for(const i of items)if(i.isIntersecting){seen.unobserve(i.target);image(i.target.dataset.id,'thumb').then(u=>{i.target.src=u}).catch(()=>{i.target.alt='미리보기를 불러오지 못했습니다'})}},{rootMargin:'300px'});
async function loadPhotos(reset){
  const seq=++loadSeq,album=$('albumFilter').value;
  if(reset){photos=[];nextOffset=0;selected.clear()}
  const page=await api(`/items?offset=${nextOffset||0}${album?`&album=${album}`:''}`);
  if(seq!==loadSeq)return;
  if(reset){seen.disconnect();$('grid').replaceChildren()}
  photos.push(...page.photos);nextOffset=page.nextOffset;
  $('grid').append(...page.photos.map(p=>{
    const li=document.createElement('li'),open=document.createElement('button'),img=document.createElement('img'),pick=document.createElement('label'),box=document.createElement('input');
    const date=new Date(p.takenAt||p.createdAt).toLocaleDateString('ko-KR');
    open.type='button';open.className='ph-open';img.alt=`${date} 사진`;img.dataset.id=p.id;open.append(img);open.addEventListener('click',()=>view(p,date).catch(report));
    pick.className='ph-pick';box.type='checkbox';box.setAttribute('aria-label',`${date} 사진 선택`);box.addEventListener('change',()=>{box.checked?selected.add(p.id):selected.delete(p.id);renderSelect()});pick.append(box);
    li.append(open,pick);seen.observe(img);return li}));
  $('empty').hidden=photos.length>0;$('more').hidden=nextOffset===null;renderSelect();
}
function renderSelect(){$('selectBar').hidden=!selected.size;$('selectCount').textContent=`${selected.size}장 선택`;$('removeFromAlbum').hidden=!$('albumFilter').value;$('addToAlbum').disabled=!state.albums.length}
async function view(p,date){$('viewerImage').removeAttribute('src');$('viewerInfo').textContent=date;$('viewer').showModal();$('viewerImage').alt=`${date} 사진`;$('viewerImage').src=await image(p.id,'full')}
async function exclusive(run){if(busy){note('진행 중인 작업이 끝난 뒤 다시 눌러 주세요.');return}busy=true;try{await run()}catch(e){report(e)}finally{busy=false;working('')}}
const chunks=(list,n)=>Array.from({length:Math.ceil(list.length/n)},(_,i)=>list.slice(i*n,(i+1)*n));

async function importGoogle(popup){
  // 고르는 창을 그냥 닫아도 다시 누르면 새로 시작한다(이전 기다림은 그만둔다).
  const run=++importRun;
  const account=currentAccount();
  if(!account?.photosScope){popup?.close();tab('google');note('먼저 구글 계정을 연결해 주세요.','err');return}
  let start;try{start=await api('/import','POST',{accountId:account.id})}catch(e){popup?.close();throw e}
  if(popup&&!popup.closed)popup.location.replace(start.pickerUri);else{note('팝업이 막혀 있습니다. 이 사이트의 팝업을 허용한 뒤 다시 눌러 주세요.','err');return}
  note('구글 포토 창에서 사진을 고르고 「완료」를 눌러 주세요.');
  const until=Date.now()+20*60000;let ready=false;
  while(!ready&&Date.now()<until){await wait(4000);if(run!==importRun)return;try{ready=(await api(`/import/${start.sessionId}`)).ready}catch(e){if(e.status&&e.status<500)throw e}}
  if(!ready)throw new Error('사진 고르기가 끝나지 않았습니다. 다시 시작해 주세요.');
  while(busy)await wait(500);
  await exclusive(()=>saveChosen(start.sessionId));
}
async function saveChosen(sessionId){
  const sum={added:0,duplicate:0,skippedVideo:0,failed:0};let done=false;
  note('');working('업로드 중 · 구글 포토 사진을 저장하고 있습니다');
  while(!done){const r=await api(`/import/${sessionId}`,'POST');for(const k in sum)sum[k]+=r[k];done=r.done;working(`업로드 중 · ${sum.added}장 저장됨`)}
  await finish(sum);
}
async function finish(sum){
  await refresh();$('albumFilter').value='';tab('shared');
  note([`${sum.added}장을 저장했습니다.`,sum.duplicate?`이미 있던 ${sum.duplicate}장은 건너뛰었습니다.`:'',sum.skippedVideo?`동영상 ${sum.skippedVideo}개는 제외했습니다.`:'',sum.failed?`${sum.failed}장은 저장하지 못했습니다. 다시 골라 주세요.`:''].filter(Boolean).join(' '),sum.failed?'err':'ok');
}
async function shrink(bitmap,max,quality){const r=Math.min(1,max/Math.max(bitmap.width,bitmap.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*r));c.height=Math.max(1,Math.round(bitmap.height*r));const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(bitmap,0,0,c.width,c.height);return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('사진을 변환하지 못했습니다.')),'image/jpeg',quality))}
// 서버의 요청 크기 한도(2MB) 아래로 화질을 단계적으로 낮춘다.
async function shareCopy(bitmap){for(const [max,q] of [[3072,.86],[2560,.82],[2048,.78],[1600,.7]]){const b=await shrink(bitmap,max,q);if(b.size<=1700*1024)return b}throw new Error('사진이 너무 큽니다.')}
async function uploadFiles(files){
  const sum={added:0,duplicate:0,skippedVideo:0,failed:0};let n=0;note('');
  for(const file of files){
    working(`업로드 중 · ${files.length}장 중 ${++n}번째`,n-1,files.length);
    if(file.type.startsWith('video/')){sum.skippedVideo++;continue}
    try{
      // 다시 그려서 저장하므로 촬영 위치 정보가 서버로 가지 않는다.
      const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});const form=new FormData();
      form.set('file',await shareCopy(bitmap),'photo.jpg');form.set('thumb',await shrink(bitmap,400,.75),'thumb.jpg');bitmap.close();
      form.set('name',file.name);form.set('takenAt',new Date(file.lastModified).toISOString());
      sum[(await (await call('/api/photos/upload',{method:'POST',body:form})).json()).result]++;
    }catch(e){if(e.status===401)throw e;sum.failed++}
  }
  await finish(sum);
}

document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>tab(b.dataset.tab)));
document.querySelectorAll('[data-import]').forEach(b=>b.addEventListener('click',()=>{if(busy){exclusive();return}const popup=window.open('about:blank','ekodiPhotoPicker','width=960,height=720');if(popup)popup.opener=null;importGoogle(popup).catch(report)}));
document.querySelectorAll('[data-upload]').forEach(b=>b.addEventListener('click',()=>$('files').click()));
$('files').addEventListener('change',()=>{const files=[...$('files').files];$('files').value='';if(files.length)exclusive(()=>uploadFiles(files))});
$('account').addEventListener('change',renderAccount);
$('connect').addEventListener('click',()=>exclusive(async()=>{const a=currentAccount();if(!a)return;const r=await (await call(`/api/mail/control/accounts/${a.id}/connect/google`,{method:'POST',body:JSON.stringify({capability:'photos'})})).json();location.assign(r.authorizeUrl)}));
$('albumForm').addEventListener('submit',e=>{e.preventDefault();exclusive(async()=>{await api('/albums','POST',{title:$('albumTitle').value});$('albumTitle').value='';await refresh();note('앨범을 만들었습니다.','ok')})});
$('albumFilter').addEventListener('change',()=>loadPhotos(true).catch(report));$('more').addEventListener('click',()=>loadPhotos(false).catch(report));
$('selectNone').addEventListener('click',()=>{selected.clear();document.querySelectorAll('.ph-pick input').forEach(b=>{b.checked=false});renderSelect()});
$('addToAlbum').addEventListener('click',()=>exclusive(async()=>{const album=state.albums.find(a=>a.id===$('targetAlbum').value);if(!album)return;if(album.shareUrl&&!confirm(`「${album.title}」은 링크로 공유 중입니다. 담는 사진도 바로 공개됩니다. 사진 속 사람의 동의를 확인했나요?`))return;let n=0;for(const ids of chunks([...selected],60))n+=(await api(`/albums/${album.id}/items`,'POST',{ids})).changed;await refresh();await loadPhotos(true);note(`「${album.title}」에 ${n}장을 담았습니다.`,'ok')}));
$('removeFromAlbum').addEventListener('click',()=>exclusive(async()=>{const id=$('albumFilter').value;for(const ids of chunks([...selected],60))await api(`/albums/${id}/items`,'DELETE',{ids});await refresh();await loadPhotos(true);note('앨범에서 뺐습니다. 공유 사진에는 남아 있습니다.','ok')}));
$('deletePhotos').addEventListener('click',()=>exclusive(async()=>{if(!confirm(`에코디 사본 ${selected.size}장을 지울까요? 모든 앨범에서도 사라지며 에코디에서는 되돌릴 수 없습니다. 휴대폰과 구글 포토의 원본은 그대로입니다.`))return;let ok=0,bad=0;for(const ids of chunks([...selected],20)){const r=await api('/delete','POST',{ids});ok+=r.deleted;bad+=r.failed}await refresh();await loadPhotos(true);note(`에코디 사본 ${ok}장을 지웠습니다.${bad?` ${bad}장은 지우지 못했습니다.`:''}`,bad?'err':'ok')}));
$('consent').addEventListener('change',()=>{$('shareGo').disabled=!$('consent').checked});
$('shareGo').addEventListener('click',()=>exclusive(async()=>{await api(`/albums/${sharing}/share`,'POST',{consent:$('consent').checked});$('shareDialog').close();await refresh();note('공유를 켰습니다. 「링크 복사」로 보내 주세요.','ok')}));
document.addEventListener('click',e=>{if(e.target.dataset?.close!==undefined)e.target.closest('dialog').close()});

async function start(){
  if(!sb){note('지금은 로그인할 수 없습니다. 잠시 뒤 다시 열어 주세요.','err');return}
  await handoff();
  const {data:{session}}=await sb.auth.getSession();
  if(!session){note('에코디사진 관리는 최고관리자 전용입니다. 로그인해 주세요.');$('loginLink').hidden=false;return}
  const params=new URLSearchParams(location.search),error=params.get('photo_error'),connected=params.get('google')==='connected';
  await refresh();$('tabs').hidden=false;
  if(error||connected)history.replaceState({},'',location.pathname);
  tab(error?'google':location.hash.slice(1)||'phone');
  note(error||(connected?'구글 포토를 연결했습니다. 이제 사진을 고를 수 있습니다.':`${state.me} 계정으로 관리 중입니다.`),error?'err':connected?'ok':'');
}
start().catch(e=>{note(e.message,'err');if([401,403].includes(e.status))$('loginLink').hidden=false});
