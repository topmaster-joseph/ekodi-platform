// TAX-FILING-001 (2026-12-29 소유자 지시): 사이트관리 「세금신고」의 자료 목록·기간·기한·묶음 파일 규칙(순수 함수).
// 자담치킨·피자마루 목포대점은 같은 자료함을 함께 쓰고, 비비큐 무안청계점과 에코디비즈는 각각 따로 쓴다.
const slot = (key, label, hint, extra = {}) => Object.freeze({ key, label, hint, kind: 'file', ...extra });
const CONSENT = slot('consent', '홈택스 수임동의', '세무사님이 홈택스에서 수임 요청을 보내면, 사업자 계정으로 로그인해 동의합니다. 동의하면 홈택스 자료는 세무사님이 직접 조회합니다.',
  { kind: 'task', link: 'https://www.hometax.go.kr', linkLabel: '홈택스 열기' });
const REGISTRATION = slot('registration', '사업자등록증', '문서함에 올려 둔 사업자등록증 파일이 있으면 자동으로 함께 전달됩니다.');
const ETC = slot('etc', '기타 자료', '세무사님이 따로 요청한 자료를 올립니다. 신분증 사본은 여기에 올리지 말고 세무사님께 직접 보여 주세요.', { optional: true });

// 매장 공통 자료 칸(자담치킨·피자마루 자료함과 비비큐 자료함이 같은 칸을 쓴다).
const STORE_SLOTS = Object.freeze([
  slot('pos', '포스 매출자료', '포스에서 신고 기간 매출을 엑셀이나 PDF로 저장해 올립니다.'),
  slot('baemin', '배달의민족 신고자료', '사장님 사이트 → 부가세 신고자료. 「만나서결제」도 함께 보이게 켜고 받으세요.', { link: 'https://ceo.baemin.com', linkLabel: '배민 사장님 사이트' }),
  slot('coupangeats', '쿠팡이츠 신고자료', '사장님 사이트 → 부가세 신고자료에서 기간을 골라 받습니다.', { link: 'https://store.coupangeats.com', linkLabel: '쿠팡이츠 사장님 사이트' }),
  slot('yogiyo', '요기요 신고자료', '사장님 사이트 → 부가가치세 신고자료에서 받습니다.', { link: 'https://owner.yogiyo.co.kr/owner/', linkLabel: '요기요 사장님 사이트' }),
  slot('ddangyo', '땡겨요 신고자료', '사장님 사이트의 정산 메뉴에서 신고 기간 매출을 받습니다.', { link: 'https://boss.ddangyo.com', linkLabel: '땡겨요 사장님 사이트' }),
  slot('cash', '현금 · 계좌이체 매출', '현금영수증을 끊지 않은 현금과 계좌이체 매출을 정리해 올립니다.'),
  slot('purchase', '매입 자료', '종이 세금계산서·계산서, 홈택스에 등록하지 않은 카드 사용내역처럼 홈택스에 없는 매입만 올립니다.'),
  slot('payroll', '인건비 자료', '직원별·월별 지급액입니다. 주민등록번호는 올리지 말고 세무사님께 직접 전달하세요.')]);

export const TAX_FILING_SETS = Object.freeze({
  jamaru: Object.freeze({ key: 'jamaru', name: '자담치킨 · 피자마루', tenant: 'pizzamaru', boxTenants: Object.freeze(['pizzamaru', 'jadam']), payroll: 'pizzamaru',
    note: '두 매장이 함께 쓰는 자료함입니다. 매장별 파일은 같은 칸에 각각 올려 주세요.',
    slots: Object.freeze([CONSENT, REGISTRATION,
      ...STORE_SLOTS, ETC]) }),
  // 비비큐 무안청계점은 사업자번호가 달라 따로 신고한다(2026-12-29 소유자 지시).
  bbqcg: Object.freeze({ key: 'bbqcg', name: '비비큐 무안청계점', tenant: 'bbqcg', boxTenants: Object.freeze(['bbqcg']), payroll: 'bbqcg',
    note: '비비큐 전용 자료함입니다. 사업자번호가 다른 피자마루 자료와 섞이지 않습니다.',
    slots: Object.freeze([CONSENT, REGISTRATION, ...STORE_SLOTS, ETC]) }),
  ekodibiz: Object.freeze({ key: 'ekodibiz', name: '에코디비즈', tenant: 'ekodi-biz', boxTenants: Object.freeze(['ekodi-biz']), payroll: '',
    note: '에코디비즈 전용 자료함입니다. 매장 자료와 섞이지 않습니다.',
    slots: Object.freeze([CONSENT, REGISTRATION,
      slot('online', '온라인 결제 매출', '토스페이먼츠 상점관리자에서 신고 기간 매출자료를 받아 올립니다.', { link: 'https://app.tosspayments.com', linkLabel: '토스페이먼츠 상점관리자' }),
      slot('platform', '제휴 · 플랫폼 수입', '쿠팡 파트너스 등 제휴 수수료와 외부 플랫폼 정산내역입니다.'),
      slot('invoice', '세금계산서 밖 매출', '종이 세금계산서, 현금·계좌이체로 받은 매출을 정리해 올립니다.'),
      slot('export', '수출 · 해외거래', '수출신고필증, 외화입금증명, 계약서입니다. 영세율 확인에 쓰입니다.'),
      slot('purchase', '매입 자료', '종이 세금계산서·계산서, 해외 결제(광고·서버·AI), 홈택스에 등록하지 않은 카드 사용내역입니다.'),
      slot('payroll', '인건비 · 외주비', '직원 급여와 외주·강사료 지급내역입니다. 주민등록번호는 올리지 말고 세무사님께 직접 전달하세요.'), ETC]) }),
});
const SITE_SET = Object.freeze({ pizzamaru: 'jamaru', jadam: 'jamaru', bbqcg: 'bbqcg', ekodibiz: 'ekodibiz', 'ekodi-biz': 'ekodibiz' });
export const taxFilingSet = (site) => { const key = String(site || '').toLowerCase(); return Object.hasOwn(SITE_SET, key) ? TAX_FILING_SETS[SITE_SET[key]] : null; };

const PERIOD_RE = /^(20\d{2})-([12])$/;
export const isPeriod = (value) => PERIOD_RE.test(String(value || ''));
export const seoulDate = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(now);
// 지금 준비할 신고 기간: 1월은 지난해 2기, 2~7월은 올해 1기, 8~12월은 올해 2기.
export function currentPeriod(today = seoulDate()) {
  const y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
  return m === 1 ? `${y - 1}-2` : m <= 7 ? `${y}-1` : `${y}-2`;
}
export function recentPeriods(today = seoulDate(), count = 4) {
  let [y, h] = currentPeriod(today).split('-').map(Number); const out = [];
  while (out.length < count) { out.push(`${y}-${h}`); if (h === 2) h = 1; else { h = 2; y -= 1; } }
  return out;
}
export function periodInfo(period) {
  const [, year, half] = PERIOD_RE.exec(period); const y = Number(year), second = half === '2';
  return { period, label: `${y}년 ${half}기`, range: second ? `${y}년 7~12월` : `${y}년 1~6월`, year: y, months: second ? [7, 8, 9, 10, 11, 12] : [1, 2, 3, 4, 5, 6] };
}
// 토·일이면 다음 월요일. 공휴일·국세청 직권 연장은 반영하지 않으므로 화면에 확인 안내를 함께 둔다.
export function weekdayDue(date) {
  const d = new Date(date + 'T00:00:00Z'), day = d.getUTCDay();
  if (day === 6) d.setUTCDate(d.getUTCDate() + 2); else if (day === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
export function deadlines(period) {
  const { year, months } = periodInfo(period), second = months[0] === 7, y = second ? year + 1 : year, mm = second ? '01' : '07';
  return [
    { key: 'vat', label: '부가가치세 확정신고', due: weekdayDue(`${y}-${mm}-25`), note: second ? '일반과세자 7~12월분, 간이과세자 1년분' : '일반과세자 1~6월분' },
    { key: 'withholding', label: '인건비 원천세', due: weekdayDue(`${y}-${mm}-10`), note: `${second ? 12 : 6}월 지급분. 반기 납부 승인을 받은 사업장은 ${second ? '7~12' : '1~6'}월분` },
  ];
}

export const TAX_FILE_MAX_BYTES = 20 * 1024 * 1024;
const ZIP = [0x50, 0x4b], OLE = [0xd0, 0xcf, 0x11, 0xe0];
export const TAX_FILE_TYPES = Object.freeze({
  pdf: ['application/pdf', [0x25, 0x50, 0x44, 0x46]], jpg: ['image/jpeg', [0xff, 0xd8, 0xff]], jpeg: ['image/jpeg', [0xff, 0xd8, 0xff]], png: ['image/png', [0x89, 0x50, 0x4e, 0x47]],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ZIP], xls: ['application/vnd.ms-excel', OLE], csv: ['text/csv', null], zip: ['application/zip', ZIP],
});
export function fileKind(name, bytes) {
  const ext = /\.([a-z0-9]{2,5})$/i.exec(String(name || ''))?.[1]?.toLowerCase() || '', type = Object.hasOwn(TAX_FILE_TYPES, ext) ? TAX_FILE_TYPES[ext] : null;
  if (!type) return null;
  const head = new Uint8Array(bytes.slice(0, 1024));
  // 예전 엑셀(.xls)로 내려받은 자료 중에는 실제로는 HTML 표인 것이 있어, xls 는 글자 파일도 받는다(항상 첨부로만 내려간다).
  const text = !head.includes(0);
  const ok = type[1] ? type[1].every((b, i) => head[i] === b) || (ext === 'xls' && text) : text;
  return ok ? { ext, mime: type[0] } : null;
}
// 주민등록번호 모양(하이픈 포함)은 이름·메모·CSV 어디에도 저장하지 않는다.
export const hasResidentNumber = (text) => /(?<!\d)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\s?-\s?[1-8]\d{6}(?!\d)/.test(String(text || ''));

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
export function crc32(bytes) { let c = 0xffffffff; const b = new Uint8Array(bytes); for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

const enc = new TextEncoder();
function record(sig, tail, entry) {
  const name = enc.encode(entry.path), central = sig === 0x02014b50, size = (central ? 46 : 30) + name.length, buf = new Uint8Array(size), v = new DataView(buf.buffer);
  let o = 0; const u16 = (n) => { v.setUint16(o, n, true); o += 2; }, u32 = (n) => { v.setUint32(o, n, true); o += 4; };
  u32(sig); if (central) u16(20); u16(20); u16(0x0800); u16(0); u16(0); u16(0x5c21); // UTF-8 이름, 압축 없음, 고정 날짜(2026-01-01)
  u32(entry.crc); u32(entry.size); u32(entry.size); u16(name.length); u16(0);
  if (central) { u16(0); u16(0); u16(0); u32(0); u32(tail); }
  buf.set(name, size - name.length); return buf;
}
export const zipLength = (entries) => entries.reduce((n, e) => n + 76 + enc.encode(e.path).length * 2 + e.size, 22);
// 압축하지 않는 ZIP. 올릴 때 저장한 크기·CRC를 써서 원본을 메모리에 모으지 않고 이어서 내보낸다. open(entry) → ReadableStream.
export function zipStream(entries, open) {
  async function* parts() {
    const central = []; let offset = 0;
    for (const entry of entries) {
      const head = record(0x04034b50, 0, entry); yield head;
      let seen = 0; const reader = (await open(entry)).getReader();
      for (;;) { const { done, value } = await reader.read(); if (done) break; seen += value.byteLength; yield value; }
      if (seen !== entry.size) throw new Error('ZIP_SIZE_MISMATCH');
      central.push(record(0x02014b50, offset, entry)); offset += head.length + entry.size;
    }
    const start = offset; let size = 0; for (const c of central) { size += c.length; yield c; }
    const end = new Uint8Array(22), v = new DataView(end.buffer);
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, entries.length, true); v.setUint16(10, entries.length, true); v.setUint32(12, size, true); v.setUint32(16, start, true); yield end;
  }
  const it = parts();
  return new ReadableStream({ async pull(c) { try { const { done, value } = await it.next(); if (done) c.close(); else c.enqueue(value); } catch (e) { c.error(e); } }, async cancel() { await it.return?.(); } });
}
// 묶음 안의 파일 자리: 「03_포스 매출자료/파일.xlsx」. 같은 이름은 번호를 붙인다.
export function zipPaths(set, files) {
  const used = new Set();
  return files.map((f) => {
    const i = set.slots.findIndex((s) => s.key === f.slot), dir = `${String(i + 1).padStart(2, '0')}_${set.slots[i].label.replace(/\s*[·/]\s*/g, '_')}`;
    const m = /^(.*?)(\.[^.]+)?$/.exec(f.file_name); let path = `${dir}/${f.file_name}`;
    for (let n = 2; used.has(path); n++) path = `${dir}/${m[1]}_${n}${m[2] || ''}`;
    used.add(path); return path;
  });
}
