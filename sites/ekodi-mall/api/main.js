// Production deploy entry for ekodi-mall-api: the Mall HTTP worker (entry.js) plus the
// EKODI Pay RPC gateway (EKODIPAY-GATEWAY-001). The mall worker holds the live Toss keys for
// MID q_ekodib62hb (profile 'mall'), so other EKODI services (에코디서점) pay through it over a
// service binding instead of copying secrets. RPC-only: never reachable over HTTP.
import { WorkerEntrypoint } from 'cloudflare:workers';
import worker, { MallCatalog } from './entry.js';
import { gatewayReadiness, gatewayClientKey, gatewayConfirm, gatewayGetPayment, settle } from '../../../ekodipay-gateway.js';
import { digitalGatewayInput } from './digital-gateway.js';

export default worker;
export { MallCatalog };

const MALL_PROFILE = 'mall';
const pinned = (input = {}) => ({ ...input, profileId: MALL_PROFILE });

export class EkodiPayGateway extends WorkerEntrypoint {
  async readiness(input) { return settle(Promise.resolve().then(() => gatewayReadiness(this.env, pinned(input)))); }
  async clientKey(input) { return settle(Promise.resolve().then(() => gatewayClientKey(this.env, pinned(input)))); }
  async confirm(input) { return settle(gatewayConfirm(this.env, pinned(input))); }
  async getPayment(input) { return settle(gatewayGetPayment(this.env, pinned(input))); }
}

// MALL-DIGITAL-GOODS-001: 무형(디지털)상품 전용 RPC. 'digital' 상점 프로필로만 결제하며,
// 등록 전이거나 실물 전용 상점아이디(q_ekodib62hb)를 가리키면 결제를 열지 않는다.
export class EkodiPayDigitalGateway extends WorkerEntrypoint {
  async readiness(input) { return settle(Promise.resolve().then(() => gatewayReadiness(this.env, digitalGatewayInput(this.env, input)))); }
  async clientKey(input) { return settle(Promise.resolve().then(() => gatewayClientKey(this.env, digitalGatewayInput(this.env, input)))); }
  async confirm(input) { return settle(Promise.resolve().then(() => gatewayConfirm(this.env, digitalGatewayInput(this.env, input)))); }
  async getPayment(input) { return settle(Promise.resolve().then(() => gatewayGetPayment(this.env, digitalGatewayInput(this.env, input, { operation: 'existing' })))); }
}
