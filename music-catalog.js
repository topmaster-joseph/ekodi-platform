// MUSIC-CATALOG-001. Protected-release catalog metadata only. Never commit
// private license documents, personal details, credentials or media bytes here.
// A future governed storage/rights workflow must supply evidence and media delivery.
// No approved real-world recordings have been supplied for this release.
export const MUSIC_CATALOG = Object.freeze([]);
export const MUSIC_CATEGORIES=Object.freeze(['기도와 묵상','예배와 찬양','휴식과 치유','공부와 집중','매장 음악','창작 음악']);
const validId=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const publicText=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
const instant=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().replace('.000Z','Z')===v?Date.parse(v):NaN;
export function publicMusicCatalog(rows=MUSIC_CATALOG,now=Date.now()){
  const tracks=[],seen=new Set();
  for(const row of Array.isArray(rows)?rows:[]){
    if(!row||!validId(row.id)||seen.has(row.id)||!publicText(row.title,120)||!publicText(row.artist,120)||!MUSIC_CATEGORIES.includes(row.category)||!publicText(row.licenseLabel,120))continue;
    const rights=row.rights;
    if(!rights||rights.status!=='approved'||rights.revoked!==false||rights.composition!==true||rights.recording!==true||rights.lyrics!==true||rights.publicStreaming!==true||!validId(rights.reviewRef))continue;
    const approved=instant(rights.approvedAt),expires=instant(rights.expiresAt);
    if(!Number.isFinite(now)||!Number.isFinite(approved)||!Number.isFinite(expires)||approved>now||expires<=now||expires<=approved)continue;
    seen.add(row.id);
    tracks.push({id:row.id,title:row.title,artist:row.artist,category:row.category,licenseLabel:row.licenseLabel});
  }
  // Public audio delivery is deliberately not enabled before storage verification.
  return {ok:true,schemaVersion:1,playbackEnabled:false,tracks};
}
