// EKODI-CONSTITUTION-AI-001: 공개 화면 하나를 헌법 조항으로 재는 순수 함수. 네트워크·저장 없음.
// 결과는 세 가지뿐이다: pass(지킴) / fix(고칠 점) / unknown(확인 필요). 재지 못한 것을 pass로 바꾸지 않는다.
const SECRET=[/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,/\bsk_live_[A-Za-z0-9]{16,}/,/\blive_sk_[A-Za-z0-9]{16,}/,/\bsk-ant-[A-Za-z0-9_-]{20,}/,/\bghp_[A-Za-z0-9]{30,}/,/\bsb_secret_[A-Za-z0-9_-]{16,}/];
const r=(status,note='')=>({status,note});
const attrs=html=>[...html.matchAll(/\b(?:href|src|action)\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&'));

export function legacyHosts(html){
  return [...new Set(attrs(html).map(v=>{try{return new URL(v,'https://ekodi.kr').hostname}catch{return''}}).filter(h=>h.endsWith('.ekodi.kr')&&h.split('.')[0]!=='www'))].sort();
}
export function evaluateSite({status=0,finalUrl='',headers={},html='',cleanProbe=null}={}){
  const h=k=>String(headers[k]||'');
  const unavailable=!(status>=200&&status<300)||!html;
  let final=null;try{final=new URL(finalUrl)}catch{}
  const toLogin=!!final&&/^\/auth(?:\/|$)/.test(final.pathname);
  // 401·403은 문을 막은 것, 그 밖의 오류·시간초과는 헌법 위반이 아니라 재지 못한 것이다.
  const guest=toLogin?r('fix','공개 주소가 로그인 화면으로 이동합니다.'):[401,403].includes(status)?r('fix',`비회원에게 열리지 않습니다(HTTP ${status}).`):unavailable?r('unknown',status?`화면이 열리지 않았습니다(HTTP ${status}).`:'응답이 없었습니다.'):r('pass');
  if(unavailable||toLogin){const u=()=>r('unknown','화면을 읽지 못해 재지 못했습니다.');return {guest_open:guest,one_address:u(),login_choice:u(),login_return:u(),clean_url:u(),browser_guard:u(),no_secret:u()}}
  const hosts=legacyHosts(html);
  const providerWidget=/<script\b[^>]*accounts\.google\.com\/gsi/i.test(html);
  const links=attrs(html).filter(v=>{try{const u=new URL(v,'https://ekodi.kr');return u.hostname==='ekodi.kr'&&/^\/auth\/?$/.test(u.pathname)}catch{return false}});
  const missing=links.filter(v=>!new URL(v,'https://ekodi.kr').searchParams.has('return_to'));
  const frame=/frame-ancestors/i.test(h('content-security-policy'))||!!h('x-frame-options');
  const nosniff=/nosniff/i.test(h('x-content-type-options'));
  return {
    guest_open:guest,
    one_address:hosts.length?r('fix',`옛 주소가 남아 있습니다: ${hosts.join(', ')}`):r('pass'),
    login_choice:providerWidget?r('fix','구글 전용 로그인 장치가 화면에 직접 들어 있습니다.'):r('pass'),
    // 공통 스크립트가 화면에서 돌아갈 주소를 붙일 수 있어, 원본만 보고 위반이라 단정하지 않는다.
    login_return:!links.length?r('unknown','로그인 버튼이 화면 실행 뒤에 나타나 원본으로는 재지 못했습니다.'):missing.length?r('unknown','돌아갈 주소가 원본에 없습니다. 화면에서 붙는지 확인이 필요합니다.'):r('pass'),
    clean_url:cleanProbe===true?r('pass'):r('unknown','서버에서 지우지 않습니다. 화면에서 지우는지 확인이 필요합니다.'),
    browser_guard:frame&&nosniff?r('pass'):r('fix',`빠진 보안 표시: ${[!frame&&'화면 덮어쓰기 방지',!nosniff&&'파일 형식 위장 방지'].filter(Boolean).join(', ')}`),
    no_secret:SECRET.some(x=>x.test(html))?r('fix','비밀 열쇠로 보이는 값이 있습니다. 값은 기록하지 않았습니다.'):r('pass'),
  };
}
export function summarize(sites){
  const n={pass:0,fix:0,unknown:0};for(const s of sites)for(const c of Object.values(s.checks))n[c.status]++;
  return {...n,sites:sites.length,sitesWithFix:sites.filter(s=>Object.values(s.checks).some(c=>c.status==='fix')).length};
}
