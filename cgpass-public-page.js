// 청계패스 공개 소개(/cgpass)와 예산 참여 제안서(/cgpass/sponsor). 누구나 로그인 없이 본다.
import { renderEkodiUserFooter } from './config/user-footer.js';
import { cheonggyeHeader, cheonggyeHero, cheonggyeStyle, photo } from './cheonggye-chrome.js';
const APPLY = '/cgma/my/pass/sponsor';
const style = cheonggyeStyle + `<style>:root{color-scheme:only light}*{box-sizing:border-box}body{margin:0;background:#f6f2ea;color:#16312a;font:16px/1.7 system-ui,-apple-system,"Noto Sans KR",sans-serif;word-break:keep-all;overflow-wrap:anywhere}
main{width:min(1040px,calc(100% - 32px));margin:0 auto;padding:18px 0 64px;color:#16312a}section:not(.cg-hero){margin-top:44px}h2{font-size:clamp(22px,3vw,28px);line-height:1.35;letter-spacing:-.035em;margin:0 0 16px}h3{font-size:19px;letter-spacing:-.02em;margin:0 0 6px}p{margin:0 0 10px}ol,ul{margin:0;padding-left:22px}li{margin:8px 0}main a{color:#17503b}
.go{display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 24px;border-radius:10px;background:#143d2e;color:#fff!important;text-decoration:none;font-weight:800;margin-top:14px}
.pics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}.pics article{min-width:0}.pics img{display:block;width:100%;height:auto;aspect-ratio:4/3;object-fit:cover;border-radius:14px;margin-bottom:14px;background:#e7e0d2}.pics a{display:inline-flex;min-height:44px;align-items:center;font-weight:800;text-underline-offset:4px}
.ways{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.panel,.ways>div{background:#fffdf9;border:1px solid #e4dfd3;border-radius:14px;padding:20px;min-width:0}dl{margin:0}dt{font-size:14px;color:#52645e;margin-top:10px}dd{margin:0}
.calc{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}label{display:block;font-weight:700;font-size:15px;min-width:0}input{width:100%;min-height:48px;border:1px solid #bdc9c0;border-radius:10px;padding:8px 12px;font:inherit;margin-top:4px;background:#fff;color:#16312a}output{display:block;margin-top:16px;font-size:26px;font-weight:850;color:#143d2e}small{color:#52645e;font-size:14px}
@media(max-width:760px){main{width:calc(100% - 24px);padding-top:12px}.pics,.ways,.calc{grid-template-columns:minmax(0,1fr)}section:not(.cg-hero){margin-top:36px}.go{width:100%}}</style>`;
const page = (title, description, path, body, script = '') => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${description}"><link rel="canonical" href="https://ekodi.kr${path}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="https://ekodi.kr${path}">${style}</head><body>${cheonggyeHeader('pass', path)}${body}${renderEkodiUserFooter()}${script}</body></html>`;

const intro = () => page('청계패스 | 청계 매장 할인', '무안군 청계면 매장에서 쓰는 할인쿠폰입니다. 손님, 상인, 예산을 보태려는 분을 위한 안내입니다.', '/cgpass', `<main data-cgpass-public="intro">
${cheonggyeHero('shop', '<h1>청계 매장에서 바로 쓰는 할인</h1><p>쿠폰을 고르고 매장에서 할인된 금액으로 결제합니다. 청계면상인회가 운영합니다.</p><div class="cg-hero__go"><a href="/cgma/my/pass">쿠폰 보기</a><a href="/cgpass/sponsor">예산 참여 제안 보기</a></div>')}
<section class="pics"><article>${photo('shelf')}<h3>손님</h3><p>쿠폰을 고르고 직원에게 화면을 보여 준 뒤 매장에서 결제합니다.</p><a href="/cgma/my/pass">쿠폰 보기</a></article><article>${photo('maker')}<h3>상인</h3><p>상인회 회원 매장이면 쿠폰을 내고 계산대 QR로 받을 수 있습니다.</p><a href="/cgma/my/sales">내 매장 연결</a></article><article>${photo('plan')}<h3>기관·기업·단체</h3><p>할인 비용을 보태고, 실제로 쓰인 만큼만 매장에 지급합니다.</p><a href="/cgpass/sponsor">제안서 보기</a></article></section>
<section><h2>알아두실 점</h2><ul><li>충전하거나 미리 사는 상품권이 아닙니다.</li><li>결제와 환불은 매장에서 직접 합니다.</li><li>쿠폰은 참여 매장이 준비되는 대로 늘어납니다.</li></ul></section></main>`);

const proposal = () => page('예산 참여 제안서 | 청계잇다·청계패스', '청계면 상권과 주민을 위한 할인과 행사에 예산을 보태고 싶은 기업, 기관, 단체, 개인을 위한 공개 제안서입니다.', '/cgpass/sponsor', `<main data-cgpass-public="sponsor">
${cheonggyeHero('plan', `<h1>청계 상권에 예산을 보태 주세요</h1><p>청계면상인회는 매장 할인과 지역 행사에 함께할 기업, 기관, 단체, 개인을 찾습니다. 할인쿠폰 예산은 손님이 청계면 매장에서 실제로 할인받은 만큼만 쓰입니다.</p><div class="cg-hero__go"><a href="${APPLY}">참여 신청하기</a><a href="#calc">예산 계산해 보기</a></div>`)}
<p style="margin-top:14px"><small>신청은 상담 요청입니다. 신청 단계에서는 돈을 받지 않습니다.</small></p>
<section><h2>참여 방법</h2><div class="ways"><div><h3>청계패스 할인쿠폰</h3><dl><dt>예산이 쓰이는 곳</dt><dd>손님이 할인받은 금액. 전액 또는 매장과 나눠 부담</dd><dt>확인하는 자료</dt><dd>매장별 정산서와 거래 내역</dd></dl></div><div><h3>청계잇다 행사·프로그램</h3><dl><dt>예산이 쓰이는 곳</dt><dd>지역 행사와 프로그램 비용</dd><dt>확인하는 자료</dt><dd>협약에서 정한 증빙</dd></dl></div></div></section>
<section id="calc"><h2>예산으로 쿠폰 몇 장이 나올까요</h2><div class="panel"><div class="calc"><label>총예산 (원)<input id="budget" type="number" inputmode="numeric" min="1000" value="500000"></label><label>손님 할인액 (원)<input id="discount" type="number" inputmode="numeric" min="100" value="5000"></label><label>그중 내가 보탤 금액 (원)<input id="support" type="number" inputmode="numeric" min="100" value="5000"></label></div><output id="result">최대 100장</output><small id="detail">금액은 계산 예시이며 상의해서 정합니다.</small></div></section>
<section><h2>진행 순서</h2><ol><li><b>신청</b> 희망 예산과 대상을 적습니다.</li><li><b>검토</b> 상인회가 내용을 확인하고 답변을 남깁니다.</li><li><b>협약</b> 지급시기와 증빙방식을 정하고 협약서에 서명합니다.</li><li><b>시작</b> 매장이 참여하고 손님이 쿠폰을 씁니다.</li><li><b>정산</b> 정산서를 확인한 뒤 매장에 직접 지급합니다.</li></ol></section>
<section><h2>약속드리는 점</h2><ul><li>쓰인 만큼만 지급하고, 쓰지 않은 예산은 참여하신 분에게 그대로 남습니다.</li><li>예산 한도와 1인 횟수를 넘으면 쿠폰 사용이 자동으로 막힙니다.</li><li>상인회와 청계패스는 예산을 맡거나 대신 지급하지 않습니다.</li><li>정산 자료에는 손님의 이름과 연락처를 담지 않습니다.</li></ul></section>
<section><h2>미리 알려드립니다</h2><ul><li>상인회가 검토한 뒤 진행 여부를 정하므로, 신청이 모두 사업으로 이어지지는 않습니다.</li><li>매장이 먼저 할인해 드리므로 매월 지급을 권합니다.</li><li>기부금을 모으는 것이 아니며 기부금영수증은 발급되지 않습니다.</li><li>청계잇다와 청계패스는 청계면상인회 회장이 운영하는 에코디 플랫폼에서 제공됩니다.</li></ul><a class="go" href="${APPLY}">참여 신청하기</a></section></main>`, '<script src="/cgpass/sponsor.js" defer></script>');

const script = `(()=>{const $=id=>document.getElementById(id),won=n=>n.toLocaleString('ko-KR')+'원';function calc(){const b=Number($('budget').value),d=Number($('discount').value),s=Number($('support').value);if(!(b>0&&d>0&&s>0)){$('result').textContent='금액을 넣어 주세요.';$('detail').textContent='';return}if(s>d){$('result').textContent='보탤 금액은 할인액보다 클 수 없습니다.';$('detail').textContent='';return}$('result').textContent='최대 '+Math.floor(b/s).toLocaleString('ko-KR')+'장';$('detail').textContent='한 장에 '+won(s)+' 부담'+(d>s?', 매장이 '+won(d-s)+' 부담':'')+'. 금액은 상의해서 정합니다.'}for(const id of ['budget','discount','support'])$(id).addEventListener('input',calc);calc()})();`;

export function cgpassPublicResponse(request) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '').toLowerCase();
  if (!['GET', 'HEAD'].includes(request.method) || !['/cgpass', '/cgpass/sponsor', '/cgpass/sponsor.js'].includes(path)) return null;
  const js = path.endsWith('.js');
  const headers = { 'content-type': (js ? 'text/javascript' : 'text/html') + '; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-ekodi-route': 'cgpass-public' };
  if (!js) headers['x-ekodi-user-chrome'] = 'v1';
  return new Response(js ? script : path === '/cgpass' ? intro() : proposal(), { status: 200, headers });
}
