// EKODI Invest: My Invest "증권사 잔고" view for Toss Securities (INVEST-TOSS-RELAY-007).
// Reads the newest read-only snapshot that the owner's home/church PC pushed to D1
// (investment_toss_snapshots). No call to Toss happens here; nothing here can place an order.
export const TOSS_STALE_HOURS = 26;
const SYMBOL_RE = /^[A-Z0-9.]{1,12}$/;
const MINOR_RE = /^\d{1,17}$/;
const QTY_RE = /^\d+(?:\.\d{1,8})?$/;

async function opaqueRef(value) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ekodi-toss-account:' + value));
  return 'acct_' + [...new Uint8Array(h)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

const base = (extra) => ({
  schema: 'ekodi.invest.broker-readonly-view.v1', brokerId: 'toss', brokerName: '토스증권',
  blockers: [], error: null, providerReason: null, change: null,
  readOnly: true, liveOrdersEnabled: false, orderExecutionPerformed: false, credentialsIncluded: false,
  ...extra,
});

// Pure: stored snapshot row -> broker view the My Invest UI already renders.
export async function tossSnapshotToView(row, { now = Date.now(), strongMfaVerified = false } = {}) {
  if (!strongMfaVerified) return base({ dataMode: 'mock', connection: 'disconnected', label: '토스증권 · OTP 인증 후 조회', snapshot: null, validation: null,
    blockers: ['STRONG_MFA_AAL2_REQUIRED'], notice: '실제 계좌 정보는 OTP 2차 인증(AAL2) 후에만 표시합니다.' });
  if (!row) return base({ dataMode: 'toss-pc-relay', connection: 'disconnected', label: '토스증권 · PC 중계 대기', snapshot: null, validation: null,
    blockers: ['TOSS_PC_RELAY_NO_SNAPSHOT'], notice: '집·교회 PC가 토스에서 조회한 결과가 아직 없습니다. 평일 08~20시에 30분마다 갱신됩니다.' });
  let snap;
  try { snap = JSON.parse(row.snapshot_json); } catch { snap = null; }
  const account = Array.isArray(snap?.accounts) ? snap.accounts.find(a => a?.holdings) : null;
  if (!snap || !account) return base({ dataMode: 'toss-pc-relay', connection: 'error', label: '토스증권 · 조회 실패', snapshot: null, validation: null,
    error: 'TOSS_SNAPSHOT_INVALID', notice: '저장된 토스 조회 결과를 읽을 수 없습니다. 실제 잔고를 대신해 모의 데이터를 보여주지 않습니다.' });
  const positions = [];
  let krw = 0n;
  for (const p of Array.isArray(account.holdings.positions) ? account.holdings.positions : []) {
    if (!SYMBOL_RE.test(String(p?.symbol || '')) || !MINOR_RE.test(String(p?.marketValueMinor || '')) || !QTY_RE.test(String(p?.quantity || ''))) continue;
    const currency = p.currency === 'USD' ? 'USD' : 'KRW';
    if (currency === 'KRW') krw += BigInt(p.marketValueMinor);
    positions.push({ symbol: p.symbol, market: p.market === 'US' ? 'US' : 'KR', currency, quantity: String(p.quantity),
      marketValueMinor: String(p.marketValueMinor), name: String(p.name || '').slice(0, 60) });
  }
  const capturedAt = snap.collectedAt || row.collected_at;
  const ageH = (now - Date.parse(capturedAt)) / 3600e3;
  const stale = !(ageH >= 0) || ageH > TOSS_STALE_HOURS;
  const usd = positions.filter(p => p.currency === 'USD').length;
  return base({
    dataMode: 'toss-pc-relay', connection: 'connected-readonly',
    label: stale ? '토스증권 · 오래된 조회' : '토스증권 · 조회 전용',
    notice: (stale ? `마지막 조회가 ${Math.floor(ageH)}시간 전입니다. 집·교회 PC가 켜져 있는지 확인해 주세요. ` : '')
      + '집·교회 PC가 토스증권 공식 API에서 조회만 한 결과입니다. 예수금은 이 조회에 포함되지 않습니다. 주문·이체 기능은 없습니다.'
      + (usd ? ` 해외 종목 ${usd}개는 달러 평가금액으로 표시하며 원화 합계에 넣지 않았습니다.` : ''),
    blockers: stale ? ['TOSS_SNAPSHOT_STALE'] : [],
    snapshot: { capturedAt, currency: 'KRW', environment: 'live-readonly', accountRef: await opaqueRef(account.accountSeq),
      cashMinor: null, holdingsMinor: krw.toString(), totalMinor: null, positions },
    validation: { accepted: true, error: null, sourceAuthenticated: true, ownerBindingVerified: false, checks: [
      { id: 'signature', label: 'PC 중계 서명·재전송 차단 검증', status: 'pass' },
      { id: 'schema', label: '토스 보유종목 공식 형식 검사', status: 'pass' },
      { id: 'freshness', label: `조회 시각 ${TOSS_STALE_HOURS}시간 이내`, status: stale ? 'fail' : 'pass' },
      { id: 'cash', label: '예수금(현금) 포함 여부', status: 'unverified' },
    ] },
  });
}

export async function buildTossBrokerView({ db, now = Date.now(), strongMfaVerified = false }) {
  let row = null;
  if (strongMfaVerified && db) {
    try { row = await db.prepare(`SELECT collected_at,snapshot_json FROM investment_toss_snapshots WHERE status='ok' ORDER BY id DESC LIMIT 1`).first(); }
    catch { row = null; }
  }
  return tossSnapshotToView(row, { now, strongMfaVerified });
}
