import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

/**
 * The live Church Pages deployment supports one of two reviewed, mutually
 * exclusive top-level navigation contracts. Other release/privacy gates stay
 * unchanged. This does not authorize the C3 source transition or bypass a PR.
 */
const MODERN=[
  ['/ekodichurch/devotion/','매일묵상'],
  ['/ekodichurch/#worship','예배·방송'],
  ['/ekodichurch/notices/','공지사항'],
  ['/ekodichurch/schedule/','주요일정'],
  ['/ekodichurch/#together','함께하기'],
  ['/ekodichurch/my/','마이페이지']
]; 
// Preserve dormant central import V2 proof while requiring QTIN for the current independent Church Pages release.
// Owner decision 2026-12-06: the released QTIN menu leads with 공지사항
// (공지사항, 매일묵상, 예배·방송, 주요일정, 함께하기, 큐티인 신청).
const QTIN=[
  ['/ekodichurch/notices/','공지사항'],
  ['/ekodichurch/devotion/','매일묵상'],
  ['/ekodichurch/#worship','예배·방송'],
  ['/ekodichurch/schedule/','주요일정'],
  ['/ekodichurch/#together','함께하기'],
  ['/qtin/church','큐티인 신청']
];
// Owner-approved 2026-12-07: site AI pilot (에코디교회 사이트 AI → 중앙 AI 검토 승인, ekodi-church #226)
// adds '주보' right after 예배·방송, pointing to the latest-bulletin page.
const QTIN_BULLETIN=[
  ['/ekodichurch/notices/','공지사항'],
  ['/ekodichurch/devotion/','매일묵상'],
  ['/ekodichurch/#worship','예배·방송'],
  ['/ekodichurch/worship/','주보'],
  ['/ekodichurch/schedule/','주요일정'],
  ['/ekodichurch/#together','함께하기'],
  ['/qtin/church','큐티인 신청']
];
// Owner 2026-12-19 (CHURCH-HEADER-SIMPLIFY-001): 큐티인 신청 moves out of the header into 마이페이지 바로가기
// (and stays in 함께하기). The current release header is these five common items.
const FIVE=QTIN.slice(0,5);
// Owner 2026-12-27 (CHURCH-HISTORY-MENU-20261227): 연혁 leads the header and opens the church history directly.
const HISTORY_FIVE=[['/ekodichurch/history','연혁'],...FIVE];
// Owner 2026-12-31 (CHURCH-HEADER-SHORT-LABELS-20261231): same six destinations and order, shorter names.
const HISTORY_SHORT=[
  ['/ekodichurch/history','연혁'],
  ['/ekodichurch/notices/','공지'],
  ['/ekodichurch/devotion/','묵상'],
  ['/ekodichurch/#worship','예배'],
  ['/ekodichurch/schedule/','일정'],
  ['/ekodichurch/#together','동행']
];
const matchesItems=(items,contract)=>items.length===contract.length&&contract.every(([href,label],index)=>items[index][0]===href&&items[index][1]===label);
const requiredNested=[
  "['예배안내','#worship']",
  "['온라인 방송','#online']",
  "['공동체','#community']",
  "['협력소식','#partner-news']",
  "['오시는 길','#location']",
  "['참여·후원','/ekodichurch/together/']",
  "['큐티인 신청','/qtin/church']"
];
const fail=message=>{throw new Error('Church header release gate: '+message)};
const extractNav=html=>{
  if(typeof html!=='string')fail('missing HTML');
  const matches=[...html.matchAll(/<nav\b[^>]*\bid="main-nav"[^>]*>([\s\S]*?)<\/nav>/g)];
  if(matches.length!==1)fail('missing or duplicate primary navigation');
  return matches[0][1];
};
const links=nav=>[...nav.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map(([,attrs,body])=>{
  const href=attrs.match(/\bhref="([^"]+)"/)?.[1]||'';
  return [href,body.replace(/<[^>]*>/g,'').trim()];
});

export function verifyChurchHeaderNavigation(html,nestedScript='',options={}){
  const nav=extractNav(html),items=links(nav);
  const legacy=items.some(([href,label])=>href==='#weekly-worship'&&label==='예배자료');
  const modernMy=matchesItems(items,MODERN),modernBulletin=matchesItems(items,QTIN_BULLETIN),modernFive=matchesItems(items,FIVE),modernHistory=matchesItems(items,HISTORY_FIVE)||matchesItems(items,HISTORY_SHORT),modernQtin=matchesItems(items,QTIN)||modernBulletin||modernFive||modernHistory;
  const modern=options.requireQtinPrimary===true?modernQtin:(modernMy||modernQtin);
  if(legacy && modern)fail('ambiguous navigation version');
  if(legacy){
    if(options.requireQtinPrimary===true)fail('QTIN primary menu required for current Church Pages release');
    if(!html.includes('data-church-weekly'))fail('legacy worship editor missing');
    return Object.freeze({contract:'legacy-reviewed',primaryItems:items.length});
  }
  if(!modern)fail('unapproved primary navigation; expected original 예배자료, the exact six-item menu, the 연혁 menu or the approved seven-item 주보 menu');
  if(!html.includes('src="church-section-nav.js" defer'))fail('selected-content controller not loaded');
  if(!html.includes('church-compact-navigation.css'))fail('responsive navigation stylesheet missing');
  if(!html.includes('data-church-weekly'))fail('date-scoped worship content missing');
  if(!html.includes('data-church-notices')||!html.includes('data-church-shared-schedules'))
    fail('public notices or approved Church/Mission calendar missing');
  if(typeof nestedScript!=='string'||!nestedScript.includes('church-section-filtered'))
    fail('single-selection controller unavailable');
  for(const marker of requiredNested)if(!nestedScript.includes(marker))
    fail('required contextual action not preserved: '+marker);
  // Owner 2026-12-12: 주보·PPT may be split into 주보 and PPT, each shown in place.
  const worshipMaterials=nestedScript.includes("['주보·PPT','#weekly-worship']")||
    (nestedScript.includes("['주보','#bulletin']")&&nestedScript.includes("['PPT','#slides']"));
  if(!worshipMaterials)fail("required contextual action not preserved: ['주보·PPT','#weekly-worship'] or ['주보','#bulletin']+['PPT','#slides']");
  if(!nestedScript.includes("window.addEventListener('hashchange',show)"))
    fail('back-forward navigation restoration missing');
  if(nav.includes('오늘의 삶')||nav.includes('공동체')||nav.includes('협력소식'))
    fail('retired primary menu item returned');
  return Object.freeze({contract:modernHistory?'six-item-history-selected-content':modernFive?'five-item-selected-content':modernBulletin?'seven-item-qtin-bulletin-selected-content':modernQtin?'six-item-qtin-selected-content':'six-item-selected-content',primaryItems:items.length,contextItems:requiredNested.length+1});
}


/**
 * Strictly verify the actual publicly served subpage navigation. The Church
 * home and subpages must share the same reviewed six-link contract; otherwise
 * a successful static Pages deploy may mask an older routed or cached page.
 * This is a read-only release gate, not a source-switch authorization.
 */
export function verifyChurchPublicSubpageNavigation(html,page,options={}) {
  if(!['devotion','notices','schedule'].includes(page))fail('unsupported subpage');
  const nav=extractNav(html),items=links(nav);
  const modernMy=matchesItems(items,MODERN),modernBulletin=matchesItems(items,QTIN_BULLETIN),modernFive=matchesItems(items,FIVE),modernHistory=matchesItems(items,HISTORY_FIVE)||matchesItems(items,HISTORY_SHORT),modernQtin=matchesItems(items,QTIN)||modernBulletin||modernFive||modernHistory;
  if(!(options.requireQtinPrimary===true?modernQtin:(modernMy||modernQtin))){
    fail('public '+page+' subpage has stale or inconsistent six-item navigation');
  }
  const expected='/ekodichurch/'+page+'/';
  const active=[...nav.matchAll(/<a\b([^>]*)>[\s\S]*?<\/a>/g)]
    .filter(([,attrs])=>/\baria-current\s*=\s*"page"/.test(attrs))
    .map(([,attrs])=>attrs.match(/\bhref="([^"]+)"/)?.[1]||'');
  if(active.length!==1||active[0]!==expected)fail('public '+page+' subpage active route mismatch');
  if(!html.includes('church-compact-navigation.css')||
    !html.includes('church-shell.js')||
    !html.includes('class="menu-button"')||
    !html.includes('data-ekodi-service-footer')){
    fail('public '+page+' subpage common shell missing');
  }
  const required={
    devotion:['data-ekodi-devotion','/bible/devotion.js'],
    notices:['data-church-notices','data-church-public-manage hidden'],
    schedule:['data-church-shared-schedules','data-church-public-manage hidden']
  };
  for(const marker of required[page])if(!html.includes(marker))fail('public '+page+' content/role guard missing: '+marker);
  return Object.freeze({contract:modernHistory?'six-item-history-subpage':modernFive?'five-item-subpage':modernBulletin?'seven-item-qtin-bulletin-subpage':modernQtin?'six-item-qtin-subpage':'six-item-subpage',page,primaryItems:items.length});
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  try{
    const args=process.argv.slice(2);
    const options={requireQtinPrimary:args.includes('--expect-qtin')};
    if(args[0]==='--subpage'){
      if(!args[1]||args[2]!=='--kind'||!args[3])fail('expected --subpage PUBLIC_HTML --kind devotion|notices|schedule');
      const result=verifyChurchPublicSubpageNavigation(readFileSync(args[1],'utf8'),args[3],options);
      process.stdout.write(JSON.stringify(result)+'\n');
      process.exit(0);
    }
    if(args[0]!=='--html'||!args[1]||args[2]!=='--subnav'||!args[3])
      fail('expected --html CHURCH_HOME --subnav OPTIONAL_CONTROLLER_FILE');
    const html=readFileSync(args[1],'utf8');
    let nested='';
    try{nested=readFileSync(args[3],'utf8')}catch(error){
      if(error.code!=='ENOENT')throw error;
    }
    const result=verifyChurchHeaderNavigation(html,nested,options);
    process.stdout.write(JSON.stringify(result)+'\n');
  }catch(error){console.error(error.message);process.exitCode=1;}
}
