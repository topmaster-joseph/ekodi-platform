// Shared user footer. Mall local-footer deduplication is handled by ekodi-shell-injector.js.
const link=(label,href,i18n='')=>Object.freeze({label,href,i18n});

export const EKODI_USER_FOOTER=Object.freeze({
  version:3,
  brand:'EKODI',
  operator:Object.freeze({
    name:'에코디비즈',
    representative:'정찬균',
    registrationLabel:'사업자등록번호',
    businessRegistrationNumber:'213-13-01959',
    commerceRegistrationLabel:'통신판매업신고번호',
    commerceRegistrationNumber:'2023-전남무안-0153',
  }),
  contact:Object.freeze({
    address:'전남광주통합특별시 무안군 청계면 백련동1길 17-4, 건물 1층',
    email:'ekodibiz@gmail.com',
    emailHref:'mailto:ekodibiz@gmail.com',
    phone:'010-3501-8542',
    phoneHref:'tel:+821035018542',
  }),
  legalLinks:Object.freeze([
    link('개인정보처리방침','https://ekodi.kr/privacy','privacy'),
    link('이용약관','https://ekodi.kr/terms','terms'),
    link('환불정책','https://ekodi.kr/ekodibiz/refund','refund'),
    link('문의','mailto:ekodibiz@gmail.com','contact'),
  ]),
  // Workers는 전역(모듈 로드) 시점 시계가 0(1970)이라 연도는 고정값으로 둔다.
  copyright:'© 2027 EKODIBIZ. All rights reserved.',
  precedenceNotice:'독립 사업자 또는 개별 서비스에 별도 정책이 표시된 경우 해당 정책이 우선 적용됩니다.',
  ariaLabel:'EKODIBIZ 운영 및 법적 고지',
});

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function renderEkodiUserFooter(config=EKODI_USER_FOOTER){
  const operator=config.operator||{};
  const contact=config.contact||{};
  const links=(config.legalLinks||[]).map(item=>`<a href="${escapeHtml(item.href)}"${item.i18n?` data-ekodi-i18n="${escapeHtml(item.i18n)}"`:''}>${escapeHtml(item.label)}</a>`).join('');
  return `<footer class="ekodi-user-ui-footer" data-ekodi-user-footer="v${Number(config.version)||1}" data-ekodi-legal-footer="user-shell-v2" aria-label="${escapeHtml(config.ariaLabel||'EKODI 운영 및 법적 고지')}"><div class="ekodi-user-ui-footer__inner"><div class="ekodi-user-ui-footer__copy"><strong class="ekodi-user-ui-footer__brand">${escapeHtml(config.brand)}</strong><div class="ekodi-user-ui-footer__business">${operator.name&&String(operator.name).trim().toLowerCase()!==String(config.brand||'').trim().toLowerCase()?`<span>${escapeHtml(operator.name)}</span>`:''}${operator.representative?`<span>${escapeHtml(operator.representative)}</span>`:''}${operator.businessRegistrationNumber?`<span>${escapeHtml(operator.registrationLabel)} ${escapeHtml(operator.businessRegistrationNumber)}</span>`:''}${operator.commerceRegistrationNumber?`<span>${escapeHtml(operator.commerceRegistrationLabel||'통신판매업신고번호')} ${escapeHtml(operator.commerceRegistrationNumber)}</span>`:''}</div><div class="ekodi-user-ui-footer__address">${contact.address?`<span>${escapeHtml(contact.address)}</span>`:''}${contact.address&&contact.email?'<span class="ekodi-user-ui-footer__separator" aria-hidden="true">·</span>':''}${contact.email?`<a href="${escapeHtml(contact.emailHref||('mailto:'+contact.email))}">${escapeHtml(contact.email)}</a>`:''}${contact.phone?`<span class="ekodi-user-ui-footer__separator" aria-hidden="true">·</span><a href="${escapeHtml(contact.phoneHref||('tel:'+contact.phone.replace(/[^+\d]/g,'')))}">${escapeHtml(contact.phone)}</a>`:''}</div><div class="ekodi-user-ui-footer__copyright">${escapeHtml(config.copyright)}</div>${config.precedenceNotice?`<div class="ekodi-user-ui-footer__scope">${escapeHtml(config.precedenceNotice)}</div>`:''}</div><nav class="ekodi-user-ui-footer__links" aria-label="법적 고지">${links}</nav></div></footer>`;
}
