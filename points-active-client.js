// EKODI opt-in, site-owned active-time client.
// This reports presence hints, NOT verified human attention. The database
// calculates all time, canonical identity, idempotency and reward limits.
const SITE_PATTERN=/^[a-z0-9_-]{2,64}$/;
const UUID_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function createEkodiActivityTracker({
  supabase,siteId,enabled=false,documentRef=globalThis.document,
  clock=()=>Date.now(),schedule=(fn,ms)=>setInterval(fn,ms),
  cancel=id=>clearInterval(id),onAward=()=>{},onProgress=()=>{}
}={}){
  let started=false,busy=false,sessionId=null,timer=null,authSubscription=null;
  let lastInteraction=-1,lastMove=0,retryAfter=0,failures=0;
  // Owner policy (2026-12-04): reading, scrolling and moving between pages
  // all count. Owner decision 2026-12-08: staying put with no activity for
  // 2 minutes (was 1) stops the clock, so reading a bulletin on a phone counts.
  const IDLE_MS=120000;
  const valid=enabled===true&&Boolean(supabase?.rpc&&supabase?.auth?.getSession)
    &&SITE_PATTERN.test(siteId||'')&&Boolean(documentRef?.addEventListener);
  function noteInteraction(){lastInteraction=clock();}
  function noteMove(){const now=clock();if(now-lastMove>=1000){lastMove=now;lastInteraction=now;}}
  function isVisible(){return documentRef.visibilityState==='visible'
    &&(typeof documentRef.hasFocus!=='function'||documentRef.hasFocus());}
  async function tick(){
    if(!valid||!started||busy||clock()<retryAfter)return;
    busy=true;
    try{
      const {data:auth,error:authError}=await supabase.auth.getSession();
      if(authError||!auth?.session?.access_token){stop();return;}
      const foreground=isVisible();
      const recent=lastInteraction>=0&&clock()-lastInteraction<=IDLE_MS;
      if(!sessionId&&!foreground)return;
      const {data,error}=await supabase.rpc('ekodi_points_active_heartbeat',{
        p_site:siteId,p_session:sessionId,
        p_foreground:foreground,p_recent_interaction:foreground&&recent
      });
      if(!started)return;
      if(error)throw error;
      if(data?.session_id&&UUID_PATTERN.test(data.session_id))sessionId=data.session_id;
      failures=0;retryAfter=0;
      if(data?.awarded===true)onAward(data);
      try{onProgress({observedSeconds:Number(data?.observed_seconds),reason:String(data?.reason||''),awarded:data?.awarded===true,active:foreground&&recent});}catch{}
    }catch(error){
      // A site without an enabled active rule, or an unlinked identity, will
      // not change during this page view: stop instead of polling forever.
      if(/POINT_SITE_DISABLED|ACTIVE_RULE_DISABLED|POINT_IDENTITY_NOT_LINKED|INVALID_POINT_SITE/.test(String(error?.message||error?.code||''))){stop();return;}
      failures=Math.min(6,failures+1);
      retryAfter=clock()+Math.min(120000,5000*(2**(failures-1)));
    }finally{busy=false;}
  }
  const events=['pointerdown','keydown','touchstart','wheel','scroll'];
  const onVisibility=()=>{void tick();};
  function start(){
    if(!valid||started)return false;
    started=true;
    for(const name of events)documentRef.addEventListener(name,noteInteraction,{passive:true});
    documentRef.addEventListener('pointermove',noteMove,{passive:true});
    // Arriving on a page (navigation) is itself activity.
    noteInteraction();
    documentRef.addEventListener('visibilitychange',onVisibility);
    timer=schedule(()=>{void tick();},15000);
    if(typeof supabase.auth.onAuthStateChange==='function'){
      const {data}=supabase.auth.onAuthStateChange(event=>{
        if(event==='SIGNED_OUT')stop();
      });
      authSubscription=data?.subscription||null;
    }
    // First heartbeat is requested on the scheduled cadence, not page load.
    return true;
  }
  function stop(){
    if(!started)return;
    started=false;sessionId=null;lastInteraction=-1;retryAfter=0;
    if(timer!==null)cancel(timer);
    timer=null;
    for(const name of events)documentRef.removeEventListener(name,noteInteraction);
    documentRef.removeEventListener('pointermove',noteMove);
    documentRef.removeEventListener('visibilitychange',onVisibility);
    authSubscription?.unsubscribe?.();authSubscription=null;
  }
  return Object.freeze({start,stop,tick,get running(){return started;}});
}
