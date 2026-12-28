// META-PAGE-PICKER-001 (2026-12-28 소유자 승인): Facebook 승인 뒤 「이 사이트에 연결할 페이지」를 고르는 화면.
// Facebook은 승인한 페이지를 한꺼번에 돌려주므로, 고르지 않으면 다른 사이트의 페이지까지 이 사이트에 붙는다(에코디비즈가 교회에 연결된 일).
// 스크립트 없이 서버가 그리는 양식이다. 페이지 토큰은 암호화된 채로만 오가고, 일회용 확인값이 맞을 때만 저장된다.
export const META_PICK_PROVIDER = 'meta-pick';
export const META_PICK_PATH = '/oauth/meta/select';
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// 미리 골라 두는 것은 이 사이트에서 정상으로 쓰는 페이지뿐이다(자동게시를 꺼 둔 페이지·다른 사이트의 페이지는 직접 골라야 한다).
export const preselected = (p) => p.here === true && p.active === true && !p.elsewhere;

export function pagePickerHtml({ action, token, sealed, pages, notice = '' }) {
  const rows = pages.map((p) => `<label class="row"><input type="checkbox" name="page" value="${esc(p.id)}"${preselected(p) ? ' checked' : ''}><span><b>${esc(p.name)}</b>${p.instagram ? `<small>Instagram ${esc(p.instagram)} 함께 연결</small>` : ''}${p.here ? '<small>이 사이트에 이미 연결됨</small>' : ''}${p.elsewhere ? '<small class="warn">다른 사이트에서 사용 중 — 이 사이트의 페이지가 아니면 고르지 마세요</small>' : ''}</span></label>`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>연결할 페이지 고르기 · EKODI</title><style>
*{box-sizing:border-box}body{margin:0;background:#f4f6f3;color:#17231c;font:16px/1.55 system-ui,"Noto Sans KR",sans-serif}main{max-width:520px;margin:0 auto;padding:28px 18px}h1{font-size:21px;margin:0 0 6px}p{margin:0 0 16px;color:#47534b}.row{display:flex;gap:12px;align-items:flex-start;padding:14px;margin:0 0 10px;background:#fff;border:1px solid #d5ddd6;border-radius:12px;cursor:pointer}.row input{width:22px;height:22px;margin:2px 0 0;flex:none;accent-color:#1d4836}.row b,.row small{display:block;overflow-wrap:anywhere}.row small{color:#5a665e;font-size:14px}.row .warn,.notice{color:#9a3412}.notice{font-weight:700}.act{display:flex;gap:10px;margin-top:18px}button{min-height:48px;border-radius:10px;border:1px solid #b9c5bc;background:#fff;color:#17231c;font:inherit;font-weight:700;padding:0 18px;cursor:pointer}button.go{flex:1;background:#1d4836;border-color:#1d4836;color:#fff}:focus-visible{outline:3px solid #7fb498;outline-offset:2px}
</style></head><body><main><h1>이 사이트에 연결할 페이지를 고르세요</h1><p>고른 페이지에만 이 사이트의 글이 올라갑니다. 고르지 않은 페이지의 다른 연결은 그대로 둡니다.</p>${notice ? `<p class="notice" role="alert">${esc(notice)}</p>` : ''}<form method="post" action="${esc(action)}"><input type="hidden" name="token" value="${esc(token)}"><input type="hidden" name="sealed" value="${esc(sealed)}">${rows}<div class="act"><button class="go" type="submit" name="act" value="connect">고른 페이지 연결</button><button type="submit" name="act" value="cancel">취소</button></div></form></main></body></html>`;
}

export function pagePickerResponse(input, status = 200) {
  return new Response(pagePickerHtml(input), { status, headers: {
    'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://ekodi.kr; base-uri 'none'; frame-ancestors 'none'",
  } });
}
