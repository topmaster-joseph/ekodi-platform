// EKODI-PHOTO-001 · 공유 앨범(비밀 링크, 로그인 없음)
const $=id=>document.getElementById(id);
const token=(location.pathname.match(/\/photos\/a\/([0-9a-f]{48})\/?$/)||[])[1];
const src=(id,size)=>`/api/photos/public/${token}/${id}/${size}`;
let photos=[],at=0;
function show(i){at=(i+photos.length)%photos.length;$('viewerImage').src=src(photos[at].id,'full');$('viewerImage').alt=`앨범 사진 ${at+1}`;if(!$('viewer').open)$('viewer').showModal()}
async function start(){
  if(!token){$('notice').textContent='앨범 주소가 올바르지 않습니다.';return}
  const res=await fetch(`/api/photos/public/${token}`,{cache:'no-store'});
  const data=await res.json().catch(()=>({}));
  if(!res.ok){$('notice').textContent=data.error||'앨범을 열지 못했습니다.';return}
  photos=data.photos;$('title').textContent=data.album.title;document.title=`${data.album.title} | 에코디사진`;
  $('notice').textContent=photos.length?`사진 ${photos.length}장`:'아직 사진이 없습니다.';
  $('grid').replaceChildren(...photos.map((p,i)=>{const li=document.createElement('li'),b=document.createElement('button'),img=document.createElement('img');b.type='button';b.className='ph-open';img.loading='lazy';img.src=src(p.id,'thumb');img.alt=`앨범 사진 ${i+1}`;b.append(img);b.addEventListener('click',()=>show(i));li.append(b);return li}));
}
$('viewer').addEventListener('click',e=>{if(e.target.dataset.step)show(at+Number(e.target.dataset.step));if(e.target.dataset.close!==undefined)$('viewer').close()});
start().catch(()=>{$('notice').textContent='앨범을 열지 못했습니다. 잠시 뒤 다시 열어 주세요.'});
