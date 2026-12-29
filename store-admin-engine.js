import {ADMIN_PAGE_DESCRIPTION_PRELUDE} from './admin-page-description.js';
import { TENANT_ADMIN_CAPABILITIES, tenantAdminPolicySnapshot } from './tenant-admin-policy.js';
import { createTerminalBridge } from './store-terminal-bridge.js';
import { channelTargetOptions } from './channel-publishing-catalog.js';
import { createStoreOrderModel } from './store-order-model.js';
import { tenantAdminMetricsTabsMarkup, tenantAdminMetricsTabsCss, mountTenantAdminMetricsTabs } from './tenant-admin-metrics-tabs.js';
import { createStaffPayroll, mountStaffPanel, STORE_STAFF_CSS } from './store-staff-admin.js';
import { createStaffContract } from './store-staff-contract.js';
import { TENANT_AUTOMATION_CSS, tenantAutomationOverviewModel, tenantAutomationOverviewHtml, bindTenantAutomationOverview } from './tenant-automation-overview-ui.js';

const STORE_SECTION_CAPABILITY=Object.freeze({'tax-filing':TENANT_ADMIN_CAPABILITIES.access,staff:TENANT_ADMIN_CAPABILITIES.access,overview:TENANT_ADMIN_CAPABILITIES.dashboard,site:TENANT_ADMIN_CAPABILITIES.site,chrome:TENANT_ADMIN_CAPABILITIES.site,delivery:TENANT_ADMIN_CAPABILITIES.orders,pos:TENANT_ADMIN_CAPABILITIES.orders,mobile:TENANT_ADMIN_CAPABILITIES.orders,menu:TENANT_ADMIN_CAPABILITIES.catalog,orders:TENANT_ADMIN_CAPABILITIES.orders,customers:TENANT_ADMIN_CAPABILITIES.customers,reviews:TENANT_ADMIN_CAPABILITIES.reviews,sales:TENANT_ADMIN_CAPABILITIES.sales,inventory:TENANT_ADMIN_CAPABILITIES.inventory,marketing:TENANT_ADMIN_CAPABILITIES.marketing,publishing:TENANT_ADMIN_CAPABILITIES.marketing,work:TENANT_ADMIN_CAPABILITIES.operations,finance:TENANT_ADMIN_CAPABILITIES.finance,connections:TENANT_ADMIN_CAPABILITIES.connections,members:TENANT_ADMIN_CAPABILITIES.access});
export function storeAdminCanAccess(role,section){const policy=tenantAdminPolicySnapshot();const allowed=policy.roleCapabilities[String(role||'').trim().toLowerCase()]||[];const capability=STORE_SECTION_CAPABILITY[String(section||'overview').toLowerCase()];return Boolean(capability&&(allowed.includes('*')||allowed.includes(capability)));}
export function storeAdminSectionsForRole(role){return Object.keys(STORE_SECTION_CAPABILITY).filter(section=>storeAdminCanAccess(role,section));}

const CSS=`.access-filter-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 6px;padding:0;border-bottom:1px solid #e1e7ef}.access-filter-tab{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:8px 12px;border:1px solid transparent;border-bottom:2px solid transparent;border-radius:8px 8px 0 0;background:transparent;color:#596579;font:inherit;font-size:12px;font-weight:650;cursor:pointer}.access-filter-tab strong{font-variant-numeric:tabular-nums;font-size:12px}.access-filter-tab[aria-pressed="true"]{background:#eef3fa;border-color:#d7e0ed;border-bottom-color:#1f3c88;color:#173b7a;font-weight:800}.access-filter-tab:focus-visible{outline:2px solid #1f3c88;outline-offset:2px}#summaryCards[hidden],#mainPanel tr[hidden],#memberFilterEmpty[hidden]{display:none!important}#memberFilterEmpty{margin:10px 0;font-size:12px;color:#64748b}@media(max-width:620px){.access-filter-tabs{gap:4px}.access-filter-tab{flex:1 1 calc(50% - 4px);padding:8px 5px;min-height:42px}}`+`.m-promo-list{display:grid;gap:10px}.m-promo-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.m-promo-head small{display:block;color:#6b786f;font-size:12px}.m-promo-head strong{display:block;font-size:19px}.m-link{padding:10px 14px;border-radius:12px;background:#1f5b36;color:#fff;text-decoration:none;font-size:14px;font-weight:800}
.m-chips{display:flex;flex-wrap:wrap;gap:6px}.m-chip{padding:5px 9px;border-radius:999px;background:#f1f4f1;color:#56645b;font-size:12px;font-weight:750}.m-chip[data-on="1"],.m-chip[data-state=scheduled],.m-chip[data-state=published],.m-chip[data-state=approved]{background:#eef7f0;color:#17492b}.m-chip[data-state=pending_review]{background:#fff8ea;color:#7a5410}.m-chip[data-state=rejected]{background:#fbeeee;color:#a0442b}
.m-promo-list>.m-chips{gap:4px}.m-promo-list>.m-chips .m-chip{padding:4px 7px;font-size:11.5px}.m-promo-rows{border:1px solid #e1e8e2;border-radius:12px;background:#fff;overflow:hidden}.m-promo+.m-promo{border-top:1px solid #e8eee9}.m-promo-row{display:flex;align-items:center;gap:6px;padding:0 8px 0 0}.m-promo-toggle{flex:1 1 auto;min-width:0;display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 0 4px 10px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}.m-promo-toggle time{flex:0 0 66px;color:#6b786f;font-size:12.5px;font-weight:700;white-space:nowrap;font-variant-numeric:tabular-nums}.m-promo-toggle b{flex:1 1 auto;min-width:0;font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.m-promo-more{flex:0 0 auto;padding:5px 9px;border:1px solid #d8e3d9;border-radius:8px;color:#43594a;font-size:12.5px;font-weight:750}.m-promo-toggle:focus-visible{outline:2px solid #1f5b36;outline-offset:-2px}.m-promo-ok{flex:0 0 auto;min-height:36px;padding:5px 12px;border:0;border-radius:8px;background:#1f5b36;color:#fff;font:inherit;font-size:13px;font-weight:800;cursor:pointer}.m-promo-ok:disabled{opacity:.5}.m-promo-row>.m-chip{flex:0 0 auto}.m-promo[data-open]{background:#f8fbf8}.m-promo-detail{display:grid;gap:6px;padding:2px 10px 10px}.m-promo-detail[hidden]{display:none}.m-promo-detail>small{color:#6b786f;font-size:12px}.m-promo h4{margin:0;font-size:15px}.m-promo-body{margin:0;white-space:pre-wrap;word-break:keep-all;font:inherit;font-size:14px;line-height:1.45;color:#26352b;max-height:260px;overflow:auto}.m-tags{margin:0;color:#1f5b36;font-size:13px}.m-promo-actions{display:flex;gap:8px;flex-wrap:wrap}.m-promo-actions .m-primary{flex:1;width:auto}.m-promo-actions .m-secondary{flex:1}
.m-order footer{display:flex;align-items:center;justify-content:space-between;gap:8px}.m-pay-btn{min-height:44px;padding:0 18px;border:0;border-radius:12px;background:#1f5b36;color:#fff;font-size:15px;font-weight:850}.m-paid{padding:6px 10px;border-radius:999px;background:#eef7f0;color:#17492b;font-size:13px;font-weight:800}
.m-notice{margin:0 0 10px;padding:12px 14px;border-radius:12px;background:#eef7f0;color:#17492b;font-size:14px;font-weight:750}
.m-pay-total{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-radius:16px;background:#1f5b36;color:#fff}.m-pay-total small{display:block;opacity:.85;font-size:13px}.m-pay-total strong{display:block;font-size:26px;font-weight:850}.m-pay-total span{font-size:14px;font-weight:750}
.m-pay-list{display:grid;gap:6px}.m-pay-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:12px;background:#fff;border:1px solid #e1e8e2}.m-pay-row b{display:block;font-size:17px}.m-pay-row small{display:block;color:#6b786f;font-size:12px}.m-pay-row span{flex:none;color:#1f5b36;font-size:13px;font-weight:800}.m-pay-row[data-status=failed] span,.m-pay-row[data-status=cancelled] span{color:#a0442b}
.m-primary{width:100%;min-height:52px;border:0;border-radius:14px;background:#1f5b36;color:#fff;font-size:16px;font-weight:850}.m-primary:disabled,.m-secondary:disabled{opacity:.45}.m-secondary{flex:1;min-height:48px;border:1px solid #cddcd0;border-radius:12px;background:#fff;color:#1f5b36;font-size:15px;font-weight:800}
.m-badge[data-tone=warn]{background:#fff8ea;color:#7a5410}
.m-sheet{position:fixed;inset:0;z-index:50;display:flex;align-items:flex-end;justify-content:center;background:rgba(15,25,18,.45)}.m-sheet-card{width:100%;max-width:560px;max-height:92vh;overflow:auto;padding:18px 16px calc(18px + env(safe-area-inset-bottom));border-radius:20px 20px 0 0;background:#fff;display:grid;gap:10px}.m-sheet-head{display:flex;align-items:center;justify-content:space-between}.m-sheet-card h3{margin:0;font-size:20px}.m-x{width:44px;height:44px;border:0;border-radius:12px;background:#f1f4f1;font-size:18px}.m-sheet-sub{margin:0;color:#6b786f;font-size:14px}.m-sheet-amount{margin:0;font-size:32px;font-weight:850;color:#1d2a21}.m-sheet-actions{display:flex;gap:8px}
.m-field{display:grid;gap:4px;font-size:13px;color:#56645b;font-weight:750}.m-field input{min-height:48px;padding:0 12px;border:1px solid #cddcd0;border-radius:12px;font-size:18px}.m-hint{margin:0;color:#7b877e;font-size:12px;line-height:1.5}.m-error{margin:0;color:#a0442b;font-size:14px;font-weight:750}
body.store-mobile{background:#f4f6f3}body.store-mobile .topbar,body.store-mobile .sidebar,body.store-mobile #sectionNav,body.store-mobile .heading,body.store-mobile #summaryCards{display:none!important}body.store-mobile .layout{display:block;padding:0;margin:0;max-width:none}body.store-mobile #mainPanel{padding:0;margin:0;border:0;background:transparent;box-shadow:none}
.m-console{max-width:720px;margin:0 auto;min-height:100vh;padding:0 12px calc(78px + env(safe-area-inset-bottom));font-size:16px;color:#1d2a21}
.m-top{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 2px 10px;background:#f4f6f3}.m-top b{display:block;font-size:20px;font-weight:850}.m-top small{display:block;margin-top:2px;color:#6b786f;font-size:13px}.m-top button{min-height:44px;padding:0 16px;border:1px solid #cddcd0;border-radius:12px;background:#fff;color:#1f5b36;font-size:15px;font-weight:800}
.m-stores{display:flex;gap:6px;overflow-x:auto;padding-bottom:8px}.m-stores a{flex:none;padding:9px 14px;border:1px solid #dce5dd;border-radius:999px;background:#fff;color:#405047;text-decoration:none;font-size:14px;font-weight:750}.m-stores a[aria-current]{background:#1f5b36;border-color:#1f5b36;color:#fff}
.m-console .m-body{display:block;margin:0;padding:0;border:0;max-width:none;width:auto;grid-column:auto}.m-today{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px}.m-today div{padding:12px;border-radius:14px;background:#fff;border:1px solid #e1e8e2}.m-today small{display:block;color:#6b786f;font-size:13px}.m-today strong{display:block;margin-top:4px;font-size:22px;font-weight:850}
.m-orders{display:grid;gap:10px}@media(min-width:700px){.m-orders{grid-template-columns:1fr 1fr}}.m-order{padding:14px;border-radius:16px;background:#fff;border:1px solid #e1e8e2;border-left:6px solid #9fb3a5}.m-order[data-status=new],.m-order[data-status=pending_customer]{border-left-color:#e0892b}.m-order[data-status=in_progress],.m-order[data-status=in_delivery]{border-left-color:#2f7d4f}.m-order[data-status=cancelled]{opacity:.65}
.m-order header{display:flex;align-items:center;gap:8px;font-size:14px}.m-provider{font-weight:800}.m-type{padding:2px 8px;border-radius:999px;background:#eef3ef;color:#405047;font-size:12px;font-weight:750}.m-order time{margin-left:auto;color:#6b786f;font-weight:700}.m-order-main{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:8px 0 4px}.m-order-main strong{font-size:24px;font-weight:850}.m-status{font-size:14px;font-weight:800;color:#1f5b36}.m-order ul{margin:6px 0 0;padding-left:18px;color:#33433a;font-size:15px;line-height:1.5}.m-order footer{margin-top:8px;color:#8a958d;font-size:12px}
.m-empty{padding:28px 16px;border-radius:16px;background:#fff;border:1px dashed #cfdcd2;text-align:center;color:#6b786f;font-size:14px;line-height:1.6}.m-empty strong{display:block;color:#1d2a21;font-size:17px;margin-bottom:4px}
.m-pay{display:grid;gap:10px}.m-pay-card{padding:16px;border-radius:16px;background:#fff;border:1px solid #e1e8e2}.m-pay-card h3{margin:0 0 6px;font-size:18px}.m-pay-card p{margin:0 0 10px;color:#4b5a50;font-size:15px;line-height:1.6}.m-pay-card button{min-height:46px;padding:0 16px;border:0;border-radius:12px;background:#d9e1db;color:#6b786f;font-size:15px;font-weight:800}.m-badge{display:inline-block;padding:6px 10px;border-radius:999px;background:#eef7f0;color:#17492b;font-size:13px;font-weight:800}
.m-tabs{position:fixed;left:0;right:0;bottom:0;z-index:10;display:grid;grid-template-columns:repeat(5,1fr);padding:6px 6px calc(6px + env(safe-area-inset-bottom));background:#fff;border-top:1px solid #dfe7e0}.m-tabs button{position:relative;min-height:54px;border:0;border-radius:12px;background:transparent;color:#56645b;font-size:15px;font-weight:800}.m-tabs button[aria-current]{background:#1f5b36;color:#fff}.m-tabs button span{display:inline-block;min-width:20px;margin-left:4px;padding:1px 6px;border-radius:999px;background:#e0892b;color:#fff;font-size:12px}

:root{font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif;color:#172018;background:#f5f7f4;word-break:keep-all;overflow-wrap:normal;--store-accent:#1f5b36;--store-accent-deep:#123f26;--store-accent-soft:#e6f3e9;--store-accent-border:#bfd6c5}html[data-ekodi-store-brand="pizzamaru"]{--store-accent:#a61d32;--store-accent-deep:#741326;--store-accent-soft:#fff0f2;--store-accent-border:#efc3ca}html[data-ekodi-store-brand="yogurt"]{--store-accent:#6e4aa3;--store-accent-deep:#4f3378;--store-accent-soft:#f3eefb;--store-accent-border:#d8c8ef}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#f5f7f4;color:#172018}button,input,select{font:inherit}.tech{overflow-wrap:anywhere;word-break:break-all}
.topbar{height:62px;display:flex;align-items:center;gap:14px;padding:0 22px;background:#fff;border-bottom:1px solid #e1e7df;position:sticky;top:0;z-index:20}.brand{display:flex;align-items:center;gap:10px;text-decoration:none;color:#111}.mark{width:30px;height:30px;border-radius:10px;background:var(--store-accent);color:#fff;display:grid;place-items:center;font-size:11px;font-weight:900}.brand-copy strong{display:block;font-size:13px}.brand-copy small{display:block;color:#7b867e;font-size:11px;letter-spacing:.08em}.top-actions{margin-left:auto;display:flex;gap:8px}.top-actions a,.top-actions button{border:1px solid #dce4da;background:#fff;color:#3c493f;border-radius:9px;padding:8px 11px;text-decoration:none;font-size:12px;cursor:pointer}
.layout{display:grid;grid-template-columns:260px minmax(0,1fr);min-height:calc(100vh - 62px)}.sidebar{background:#fff;border-right:1px solid #dde5dc;padding:14px 12px}.admin-footer{display:grid;gap:8px;padding:11px 8px 4px;border-top:1px solid #e7ece6;color:#6f7a72;font-size:11px;background:#fff}.admin-footer button{border:1px solid #d4ddd3;background:#fff;color:#314036;border-radius:9px;padding:9px 10px;cursor:pointer}.heading-actions{display:flex;align-items:center;gap:8px}.heading-actions button{border:1px solid #d9e2d8;background:#fff;color:#344339;border-radius:8px;padding:7px 9px;font-size:11px;cursor:pointer}.scope{padding:4px 10px 12px;border-bottom:1px solid #e9eee8;margin-bottom:10px}.scope small{display:block;color:#758178;font-size:11px;font-weight:750;letter-spacing:.04em}.scope strong{display:block;margin-top:4px;font-size:15px;line-height:1.35;color:#172018!important;opacity:1!important;visibility:visible!important}.scope span{display:block;margin-top:3px;color:#879189;font-size:11px}.portfolio-entry{display:block;margin:10px 4px 0;padding:9px 10px!important;border:1px solid #e0e6df;border-radius:9px;background:#fafbfa;color:#617067!important;font-size:11px!important;font-weight:750;text-align:left}.portfolio-entry:hover{background:#f1f5f1!important;color:var(--store-accent-deep)!important}.portfolio-switch{display:grid;gap:5px;margin:0 0 10px;padding:0 4px 10px;border-bottom:1px solid #e9eee8}.portfolio-switch a{padding:8px 9px!important;border:1px solid #e0e7df;border-radius:8px;background:#fafcfa;color:#536158!important;font-size:11px!important}.portfolio-switch a.active{background:var(--store-accent-soft);color:var(--store-accent-deep)!important;border-color:var(--store-accent-border)}.admin-nav-head{display:flex;align-items:end;justify-content:space-between;gap:8px;padding:4px 8px 8px}.admin-nav-head strong{font-size:13px;color:#223229}.admin-nav-head small{font-size:11px;color:#8a948c;white-space:nowrap}.sidebar nav{display:grid;gap:2px}.admin-nav-group-label{display:block;margin:8px 4px 2px;padding:9px 8px 5px;color:#68756c;font-size:11px;font-weight:850;letter-spacing:.02em}.admin-nav-group-label:not(:first-child){border-top:1px solid #eef2ed;padding-top:11px}.sidebar a{padding:10px 11px;border-radius:8px;color:#3f5045;text-decoration:none;font-size:13px;line-height:1.4}.sidebar nav a:hover{background:#f3f7f3;color:var(--store-accent-deep)}.sidebar nav a.active{background:var(--store-accent-soft);color:var(--store-accent-deep);font-weight:850;box-shadow:inset 4px 0 var(--store-accent);padding-left:14px}.boundary{margin:8px 8px 0;padding-top:9px;border-top:1px solid #edf1ec;color:#929b94;font-size:11px;line-height:1.5}
main{width:100%;max-width:1320px;padding:22px 24px 42px;background:#f5f7f4!important;color:#172018}.heading{display:flex!important;align-items:flex-start!important;justify-content:space-between!important;gap:18px!important;margin:14px 0 16px!important;padding:20px 22px 20px 26px!important;min-height:118px!important;background:#fff!important;border:1px solid #d9e4d9!important;border-radius:14px!important;box-shadow:0 4px 18px rgba(28,67,42,.06)!important;overflow:visible!important;position:relative!important;z-index:2!important}.heading:before{content:"";position:absolute;left:0;top:16px;bottom:16px;width:5px;border-radius:0 5px 5px 0;background:var(--store-accent)}.heading>div:first-child{min-width:0;overflow:visible!important}.eyebrow{display:block!important;margin:0 0 7px!important;color:#647269!important;font-size:11px!important;line-height:1.4!important;letter-spacing:.11em!important}.heading h1{display:block!important;margin:0 0 8px!important;color:#0b2b19!important;font-size:30px!important;line-height:1.25!important;font-weight:850!important;letter-spacing:-.035em!important;white-space:normal!important;word-break:keep-all!important;overflow:visible!important;min-height:35px!important}.heading p:not(.eyebrow){display:block!important;margin:0!important;color:#59675d!important;font-size:12px!important;line-height:1.6!important;word-break:keep-all!important;overflow:visible!important}.state{border:1px solid #d9e2d8;background:#fff;border-radius:999px;padding:7px 10px;color:#59675d;font-size:11px;white-space:nowrap}.state.live{background:#edf8f0;color:#23703d;border-color:#cfe8d6}.state.warn{background:#fff7ea;color:#9a641b;border-color:#f2dfbf}
.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:12px}.card,.panel{background:#fff;border:1px solid #e1e7df;border-radius:13px}.card{padding:14px}.card small{display:block;color:#7c897f;font-size:11px}.card strong{display:block;font-size:21px;margin-top:5px;letter-spacing:-.03em}.card span{display:block;color:#919a93;font-size:11px;margin-top:4px}[data-ekodi-embedded-admin="true"] body{background:#f5f7f4}
[data-ekodi-embedded-admin="true"] .topbar,[data-ekodi-embedded-admin="true"] .sidebar{display:none!important}
[data-ekodi-embedded-admin="true"] .layout{display:block;min-height:100vh}
[data-ekodi-embedded-admin="true"] main{max-width:none;padding:8px 10px 16px}
[data-ekodi-embedded-admin="true"] .heading{margin:0 0 6px!important;padding:6px 10px 6px 14px!important;min-height:0!important;align-items:center!important;border-radius:9px!important;box-shadow:none!important}
[data-ekodi-embedded-admin="true"] .heading h1,[data-ekodi-embedded-admin="true"] .heading p:not(.eyebrow),[data-ekodi-embedded-admin="true"] .commerce-toolbar .panel-lead{display:none!important}
[data-ekodi-embedded-admin="true"] .heading .eyebrow{margin:0!important}
[data-ekodi-embedded-admin="true"] .commerce-toolbar h2{font-size:15px!important;margin:0!important}
[data-ekodi-embedded-admin="true"] .heading:before{top:10px;bottom:10px;width:4px}
[data-ekodi-embedded-admin="true"] .heading h1{font-size:22px!important;margin-bottom:3px!important;min-height:0!important}
[data-ekodi-embedded-admin="true"] .heading .eyebrow{margin-bottom:2px!important;font-size:11px!important}
[data-ekodi-embedded-admin="true"] .heading p:not(.eyebrow){font-size:11px!important;line-height:1.4!important}
[data-ekodi-embedded-admin="true"] .heading-actions{gap:5px}.heading-actions button{padding:6px 8px;font-size:11px}.state{padding:6px 8px;font-size:11px}
.panel{padding:14px;min-height:220px}.panel h2{font-size:15px;margin:0 0 7px}.panel-lead{margin:0 0 13px;color:#77827a;font-size:11px;line-height:1.6}
[data-ekodi-embedded-admin="true"] .panel{padding:10px;min-height:120px;border-radius:9px}
[data-ekodi-embedded-admin="true"] .empty{padding:12px 13px;border-radius:8px;line-height:1.5}
[data-ekodi-embedded-admin="true"] .cards{gap:6px;margin-bottom:7px}
[data-ekodi-embedded-admin="true"] .card{padding:9px}
[data-ekodi-embedded-admin="true"] .card strong{font-size:17px;margin-top:2px}
.service-list{display:grid;gap:8px}.service-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px;border:1px solid #e9eee8;border-radius:10px}.service-row strong{font-size:12px}.service-row p{margin:3px 0 0;color:#7d8880;font-size:11px;line-height:1.5}.tag{display:inline-flex;border-radius:999px;padding:3px 7px;background:#f0f3ef;color:#68736b;font-size:11px;white-space:nowrap}.tag.live{background:#eaf7ee;color:#25703e}.tag.warn{background:#fff4e5;color:#9b651c}.tag.bad{background:#fff0ef;color:#aa413a}.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.button{border:1px solid #d9e2d8;background:#fff;color:#344339;border-radius:8px;padding:8px 10px;text-decoration:none;font-size:11px;cursor:pointer}.button.primary{background:var(--store-accent);color:#fff;border-color:var(--store-accent)}.button:disabled{opacity:.5;cursor:not-allowed}
.table-wrap{overflow:auto;border:1px solid #e9eee8;border-radius:10px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{text-align:left;padding:9px 10px;border-bottom:1px solid #edf1ec;white-space:nowrap}th{background:#fafbfa;color:#69766d;font-size:11px}td{color:#354139}.empty{padding:22px;border:1px dashed #dce4da;border-radius:10px;color:#78847b;font-size:11px;line-height:1.7}.empty strong{display:block;color:#49564c;margin-bottom:3px}.split{display:grid;grid-template-columns:1.2fr .8fr;gap:10px}.mini-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.mini{padding:12px;border:1px solid #e9eee8;border-radius:10px}.mini small{display:block;color:#7f8b82;font-size:11px}.mini strong{display:block;margin-top:4px;font-size:14px}.note{margin-top:12px;padding:11px;border-radius:10px;background:#f7f9f7;color:#6a766d;font-size:11px;line-height:1.7}.cards.overview-status{grid-template-columns:repeat(3,minmax(0,1fr))}.ops-status-list{display:grid;gap:8px}.ops-status-list .service-row{align-items:flex-start}.ops-status-list .service-row p{font-size:11px}.ops-source{font-weight:700;color:#445449}
.site-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.site-field{display:grid;gap:6px;padding:12px;border:1px solid #e9eee8;border-radius:10px;background:#fafbfa}.site-field strong{font-size:11px;color:#66736a}.site-field input,.site-field select,.site-field textarea{width:100%;border:1px solid #d9e2d8;border-radius:8px;background:#fff;color:#26352b;padding:9px 10px;font:inherit}.site-field input[readonly]{background:#f2f5f2;color:#68756c}.site-field textarea{resize:vertical;line-height:1.55}.site-wide{grid-column:1/-1}.site-lifecycle{margin-top:18px}.site-lifecycle .service-row{align-items:flex-start}.platform-tabs{display:flex;gap:6px;overflow-x:auto;margin:0 0 14px}.platform-tab{border:1px solid #dce4da;background:#fff;color:#4b5b50;border-radius:999px;padding:8px 11px;font-size:11px;font-weight:800;cursor:pointer;white-space:nowrap;text-decoration:none}.platform-tab.active{background:var(--store-accent);border-color:var(--store-accent);color:#fff}.platform-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-bottom:14px}.platform-card{padding:13px;border:1px solid #e1e7df;border-radius:12px;background:#fff}.platform-card small{display:block;color:#7f8a82;font-size:11px}.platform-card strong{display:block;margin-top:5px;font-size:15px}.platform-card span{display:block;margin-top:4px;color:#748078;font-size:11px}.commerce-columns{display:grid;grid-template-columns:1.1fr .9fr;gap:10px;margin-top:12px}.commerce-block{padding:14px;border:1px solid #e6ece5;border-radius:12px;background:#fbfcfb}.commerce-block h3{margin:0 0 8px;font-size:13px}.commerce-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}.commerce-toolbar select{border:1px solid #d9e2d8;border-radius:8px;background:#fff;padding:7px 9px;font-size:11px}.review-list{display:grid;gap:9px}.review-card{padding:12px;border:1px solid #e6ece5;border-radius:11px;background:#fff}.review-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.review-head strong{font-size:12px}.review-card p{margin:8px 0;color:#4c5a50;font-size:11px;line-height:1.55}.review-reply{display:grid;gap:7px;margin-top:9px}.review-reply textarea{width:100%;min-height:74px;resize:vertical;border:1px solid #d9e2d8;border-radius:8px;padding:9px;font:inherit;font-size:11px}.review-actions{display:flex;gap:7px;flex-wrap:wrap}.order-actions{display:flex;gap:5px;flex-wrap:wrap}.order-actions input{width:86px;border:1px solid #d9e2d8;background:#fff;border-radius:7px;padding:5px 7px;font-size:11px}.order-actions button{border:1px solid #d9e2d8;background:#fff;border-radius:7px;padding:5px 7px;font-size:11px;cursor:pointer}.order-actions button.danger{color:#a23c35;border-color:#edcfcc}.insight-list{display:grid;gap:8px}.insight{padding:11px;border-radius:10px;background:#f4f8f4;font-size:11px;line-height:1.55}.insight strong{display:block;margin-bottom:3px;color:#284734}.data-quality{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.data-quality span{padding:6px 8px;border-radius:999px;background:#f1f4f1;color:#607066;font-size:11px}.menu-readiness{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:center;margin:10px 0 14px;padding:13px 14px;border:1px solid #dfe7dd;border-radius:12px;background:#fff}.menu-readiness>div>small{display:block;color:#7f8a82;font-size:11px}.menu-readiness>div>strong{display:block;margin-top:3px;font-size:14px}.menu-readiness>div>p{margin:4px 0 0;color:#66736a;font-size:11px;line-height:1.55}.menu-readiness.live{border-color:#b9dfc8;background:#f7fcf8}.menu-readiness.warn{border-color:#eadbb4;background:#fffdf6}.menu-readiness.bad{border-color:#ecd1cb;background:#fff9f7}.menu-readiness-stats{display:flex!important;gap:10px!important;flex-wrap:wrap}.menu-readiness-stats span{font-size:11px;color:#68756d}.batch-provider.disabled{opacity:.58;cursor:not-allowed}@media(max-width:720px){.menu-readiness{grid-template-columns:1fr}.menu-readiness .button{width:100%;text-align:center}}
.batch-menu-list{display:grid;gap:9px;margin-bottom:12px}.batch-menu-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:14px;align-items:center;padding:13px;border:1px solid #e6ece5;border-radius:12px;background:#fff}.batch-menu-copy small{display:block;color:#7f8a82;font-size:11px}.batch-menu-copy strong{display:block;margin-top:4px;font-size:13px}.batch-provider-list{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.batch-provider{display:inline-flex;align-items:center;gap:5px;padding:5px 7px;border:1px solid #dfe7dd;border-radius:999px;background:#f8faf8;color:#4d5d52;font-size:11px;cursor:pointer}.batch-provider input{margin:0}.batch-menu-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;flex-wrap:wrap}.batch-menu-actions input{width:112px;border:1px solid #d9e2d8;border-radius:8px;padding:8px 9px;background:#fff;font-size:11px}@media(max-width:720px){.batch-menu-row{grid-template-columns:1fr}.batch-menu-actions{justify-content:flex-start}.batch-menu-actions input{width:100%}}
.publishing-toolbar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}.publishing-health{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 13px;margin-bottom:14px;border:1px solid #cfe4d4;border-radius:11px;background:#f4fbf6}.publishing-health.warn{border-color:#ead8b3;background:#fffaf0}.publishing-health strong{display:block;font-size:13px}.publishing-health span{display:block;margin-top:3px;color:#66736a;font-size:11px;line-height:1.5}.publishing-section{margin-bottom:14px}.publishing-detail,.pos-agent-guide{margin-top:9px;border:1px solid #e0e7df;border-radius:11px;background:#fff;overflow:hidden}.publishing-detail>summary,.pos-agent-guide>summary{cursor:pointer;list-style:none;padding:12px 14px;font-size:13px;font-weight:850;color:#2e4034}.publishing-detail>summary::-webkit-details-marker,.pos-agent-guide>summary::-webkit-details-marker{display:none}.publishing-detail>summary:after,.pos-agent-guide>summary:after{content:"＋";float:right;color:#77847b}.publishing-detail[open]>summary:after,.pos-agent-guide[open]>summary:after{content:"−"}.publishing-detail-body,.pos-agent-guide-body{padding:4px 14px 14px;border-top:1px solid #edf1ec}.trade-form{margin-top:10px}.trade-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.trade-grid label{display:grid;gap:6px;color:#5f6d63;font-size:11px;font-weight:750}.trade-grid input,.trade-grid select{min-width:0;width:100%;border:1px solid #d9e2d8;border-radius:8px;background:#fff;padding:9px 10px;color:#26352b}.channel-ops-row,.channel-setting-row{align-items:center}.channel-setting-row input[type="number"]{width:82px;border:1px solid #d9e2d8;border-radius:8px;padding:7px 8px}.channel-setting-row label{font-size:11px;color:#526157}.channel-activity{font-size:11px!important;color:#5f6e64!important}.publishing-error{min-height:120px}@media(max-width:760px){.publishing-health{align-items:flex-start;flex-direction:column}.publishing-health .button{width:100%;text-align:center}.trade-grid{grid-template-columns:1fr}.publishing-toolbar .button{flex:1 1 auto;text-align:center}.channel-ops-row,.channel-setting-row{align-items:flex-start;flex-direction:column}.channel-ops-row .actions,.channel-setting-row .actions{width:100%}}
@media(max-width:900px){.cards.overview-status{grid-template-columns:repeat(2,minmax(0,1fr))}.layout{grid-template-columns:1fr}.sidebar{border-right:0;border-bottom:1px solid #e1e7df;padding:9px 12px}.scope,.boundary{display:none}.sidebar nav{display:flex;overflow:auto}.sidebar a{white-space:nowrap}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.split{grid-template-columns:1fr}main{padding:16px}.topbar{padding:0 14px}}@media(max-width:520px){.cards{grid-template-columns:1fr 1fr}.card strong{font-size:18px}.heading h1{font-size:22px}.topbar{gap:8px}.brand-copy small{display:none}}

/* Shared two-level store admin shell */
.layout{grid-template-columns:260px minmax(0,1fr);align-items:start}.sidebar{position:sticky;top:62px;height:calc(100dvh - 62px);overflow:hidden;display:flex;flex-direction:column}.sidebar nav[data-ekodi-admin-nav-mode="primary"]{flex:1;min-height:0;overflow-y:auto!important;overflow-x:hidden!important;padding:0 3px 8px;scrollbar-width:thin;scrollbar-color:#cdd8cf transparent}.sidebar nav[data-ekodi-admin-nav-mode="primary"]::-webkit-scrollbar{width:7px}.sidebar nav[data-ekodi-admin-nav-mode="primary"]::-webkit-scrollbar-thumb{background:#cdd8cf;border-radius:999px}.admin-footer{margin-top:0;flex:0 0 auto}.boundary{flex:0 0 auto}main{max-width:none;min-width:0;padding:0 26px 44px}.section-nav{display:none!important}.heading{margin:0 0 16px!important;padding-top:18px}.heading-actions{flex:0 0 auto;position:relative;z-index:3}.top-actions{margin-left:auto}
@media(max-width:900px){.layout{grid-template-columns:1fr}.sidebar{position:sticky;top:62px;height:auto;overflow:hidden;z-index:14}.scope,.portfolio-entry,.portfolio-switch,.admin-nav-head,.boundary{display:none}.sidebar nav[data-ekodi-admin-nav-mode="primary"]{display:flex;align-items:center;gap:5px;overflow-x:auto!important;overflow-y:hidden!important;padding:2px 0 5px}.admin-nav-group-label{display:none}.sidebar nav a{flex:0 0 auto;white-space:nowrap}.sidebar nav a.active{box-shadow:none;border:1px solid var(--store-accent-border);padding-left:10px}.admin-footer{display:none}main{padding:0 16px 36px}.heading{margin:0 0 14px!important;padding-top:15px}}
.pos-agent-line{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 12px;padding:11px 13px;border:1px solid #e0e7df;border-radius:11px;background:#fff;font-size:12px}.pos-agent-line b{font-weight:850}.pos-agent-line span{flex:1 1 260px;color:#6f7a72;font-size:11px;line-height:1.5}.pos-agent-line[data-state="online"] b{color:#25703e}.pos-agent-line[data-state="offline"] b{color:#9b651c}
.pos-programs,.pos-orders,.pos-platforms{margin:0 0 14px}.pos-programs h2,.pos-orders h2,.pos-platforms h2{font-size:14px;margin:0 0 8px}.pos-rows{display:grid;gap:6px}
.pos-row{display:grid;grid-template-columns:minmax(120px,1.4fr) auto auto minmax(0,2fr);align-items:center;gap:8px;padding:9px 11px;border:1px solid #e3e9e2;border-radius:10px;background:#fff}.pos-row-name strong{display:block;font-size:14px}.pos-row-name small{color:#7c897f;font-size:11px}.pos-row .actions{justify-content:flex-end;margin:0}.pos-row-window{grid-column:1/-1;color:#8a958d;font-size:11px;overflow-wrap:anywhere}.pos-hint{margin:8px 0 0;color:#77827a;font-size:11px;line-height:1.6}
#summaryCards.pos-today{grid-template-columns:repeat(5,minmax(0,1fr))}@media(max-width:1100px){#summaryCards.pos-today{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:560px){#summaryCards.pos-today{grid-template-columns:repeat(2,minmax(0,1fr))}}
.pos-platform-tags{display:flex;flex-wrap:wrap;gap:6px}.pos-new-order{margin:0 0 10px;padding:10px 12px;border-radius:10px;background:#fff4e5;color:#7a4d10;font-size:12px;font-weight:800}tr.pos-order-new td{background:#fffaf1}
@media(max-width:720px){.pos-row{grid-template-columns:1fr auto}.pos-row .pos-mode{justify-self:end}.pos-row .actions{grid-column:1/-1;justify-content:stretch}}

/* BBQCG standalone admin only: neutralize shared workspace Shell dark bands. */
:root[data-ekodi-store-brand="bbqcg"][data-ekodi-shell-surface="admin"]{color-scheme:light;background:#f5f7f4!important;--ekodi-ui-bg:#f5f7f4;--ekodi-ui-surface:#fff;--ekodi-ui-text:#172018;--ekodi-ui-border:#dce5dc;--ekodi-ui-muted:#617168}
:root[data-ekodi-store-brand="bbqcg"] body{background:#f5f7f4!important;color:#172018!important}
:root[data-ekodi-store-brand="bbqcg"] .layout,:root[data-ekodi-store-brand="bbqcg"] main{background:#f5f7f4!important}
@media(max-width:900px){
  :root[data-ekodi-store-brand="bbqcg"] .topbar{height:56px;padding-inline:12px}
  :root[data-ekodi-store-brand="bbqcg"] .sidebar{top:56px;padding:6px 10px}
  :root[data-ekodi-store-brand="bbqcg"] .sidebar nav[data-ekodi-admin-nav-mode="primary"]{padding:1px 0 3px;gap:4px}
  :root[data-ekodi-store-brand="bbqcg"] main{padding:8px 10px 16px!important}
  :root[data-ekodi-store-brand="bbqcg"] .heading{min-height:0!important;margin:0 0 9px!important;padding:11px 13px 11px 16px!important;border-radius:11px!important;align-items:center!important;gap:8px!important}
  :root[data-ekodi-store-brand="bbqcg"] .heading h1{font-size:clamp(20px,5vw,24px)!important;line-height:1.2!important;margin:0!important}
  :root[data-ekodi-store-brand="bbqcg"] .heading .eyebrow{font-size:11px!important;margin-bottom:3px!important;letter-spacing:.03em!important}
  :root[data-ekodi-store-brand="bbqcg"] .heading p:not(.eyebrow){display:none!important}
  :root[data-ekodi-store-brand="bbqcg"] .heading-actions button{padding:8px 10px;white-space:nowrap;font-size:12px}
  :root[data-ekodi-store-brand="bbqcg"] .panel{min-height:0;padding:13px;border-radius:12px}
  :root[data-ekodi-store-brand="bbqcg"] .empty{padding:14px;font-size:13px;line-height:1.6}
}

`;

function clientMain(POLICY,CHANNEL_CATALOG,ORDER_MODEL,TERMINAL,OVERVIEW_MODEL,OVERVIEW_HTML,OVERVIEW_BIND,STAFF_PAYROLL,STAFF_PANEL,STAFF_CONTRACT){
  let STORE_ID='';
  const PATH_PARTS=location.pathname.split('/').filter(Boolean);
  const IS_PORTFOLIO=PATH_PARTS[0]==='cmpmyi'&&PATH_PARTS[1]==='admin';
  const SLUG=(IS_PORTFOLIO?PATH_PARTS[2]:PATH_PARTS[0]||'').toLowerCase();
  const STORE_BASE='/'+encodeURIComponent(SLUG);
  const ADMIN_BASE=IS_PORTFOLIO?'/cmpmyi/admin/'+encodeURIComponent(SLUG):STORE_BASE+'/admin';
  let STORE_NAME=document.documentElement.dataset.storeName||SLUG||'점포 운영공간';
  const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
  const SUPABASE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const API=location.origin;
  const WORKSPACE_API='https://ekodi.kr';
  const GROWTH_API='/marketing-connect-api';
  const PUBLISH_API='/marketing-publish-api';
  const CHANNEL_TARGETS=new Map((CHANNEL_CATALOG||[]).map(target=>[target.id,target]));
  const CHANNEL_AUTH_PATHS=Object.freeze({youtube:'/v1/connect/youtube/start',meta:'/v1/connect/meta/start',threads:'/v1/connect/threads/start'});
  const SITE_CHROME_API='https://ekodi.kr/workspace-api/v1/site-chrome';
  const POS_AGENT_URL='http://127.0.0.1:17831';
  const POS_AGENT_DOWNLOAD_BASE='/cmpmyi/admin/agent/download/';
  const POS_AGENT_DOWNLOAD_VERSION='20261006-task-scheduler-startup-fallback-v5';
  const posAgentFile=name=>POS_AGENT_DOWNLOAD_BASE+encodeURIComponent(name)+'?v='+encodeURIComponent(POS_AGENT_DOWNLOAD_VERSION);
  const POS_AGENT_FILES=Object.freeze({
    setup:posAgentFile('setup-pos-agent.cmd'),
    compatSetup:posAgentFile('setup-pos-agent-compat.cmd'),
    advancedInstall:posAgentFile('install-pos-agent.ps1'),
    start:posAgentFile('start-pos-agent.cmd'),
    stop:posAgentFile('stop-pos-agent.cmd'),
    diagnose:posAgentFile('diagnose-pos-targets.ps1'),
    guide:posAgentFile('README.md')
  });
  const SESSION_KEY=IS_PORTFOLIO?'ekodi-cmpmyi-admin-session':'ekodi-store-admin-session:'+SLUG;
  const CENTRAL_CMPMYI_SESSION_KEY='ekodi-cmpmyi-admin-session';
  const EMBED=new URLSearchParams(location.search).get('embed'),IS_CMPMYI_EMBED=EMBED==='cmpmyi'||EMBED==='my';
  // Inside the CMPMYI frame every same-store admin navigation must keep ?embed=cmpmyi:
  // the plain admin page forbids framing (frame-ancestors) and would show a blocked frame.
  function embedHref(href){
    if(!IS_CMPMYI_EMBED)return href;
    try{const u=new URL(String(href||''),location.href);if(u.origin!==location.origin||!/^\/[^/]+\/admin(\/|$)/.test(u.pathname)||u.searchParams.get('embed')===EMBED)return href;u.searchParams.set('embed',EMBED);return u.pathname+u.search+u.hash}catch{return href}
  }
  if(IS_CMPMYI_EMBED)document.addEventListener('click',event=>{
    const a=event.target&&event.target.closest?event.target.closest('a[href]'):null;
    if(!a||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey)return;
    const target=(a.getAttribute('target')||'').toLowerCase();if(target&&target!=='_self')return;
    const next=embedHref(a.getAttribute('href'));if(next!==a.getAttribute('href'))a.setAttribute('href',next);
  },true);
  const LEGACY_SESSION_KEYS={jadam:'ekodi-jadam-admin-session',pizzamaru:'ekodi-pizzamaru-admin-session',yogurt:'ekodi-yogurt-admin-session'};
  const POS_TARGETS=Object.freeze([
    {id:'vpos',label:'POS',detail:'VPOS · 테이블주문',webSection:'orders',webLabel:'웹 주문관리'},
    {id:'mukkebi',label:'먹깨비',detail:'배달 주문',webSection:'delivery',webLabel:'웹 배달관리'},
    {id:'ddangyo',label:'땡겨요',detail:'배달 주문',webSection:'delivery',webLabel:'웹 배달관리'},
    {id:'naver_order',label:'네이버 주문',detail:'N 주문',webSection:'delivery',webLabel:'웹 배달관리'},
    {id:'smartcon',label:'스마트콘',detail:'쿠폰 · 상품권',webSection:'connections',webLabel:'웹 연결관리'},
    {id:'delivery',label:'배달주문',detail:'통합 배달앱',webSection:'delivery',webLabel:'웹 배달관리'},
    {id:'takeout',label:'포장주문',detail:'포장 · 전화주문',webSection:'orders',webLabel:'웹 주문관리'},
    {id:'reservation',label:'예약',detail:'예약 현황',webSection:'orders',webLabel:'웹 예약·주문'}
  ]);
  const DEFAULT_GROUPS=[{id:'home',label:'홈',items:[['overview','운영 홈']]},{id:'sales',label:'주문 · 배달',items:[['pos','POS 통합화면'],['mobile','모바일 주문'],['delivery','배달플랫폼'],['orders','주문 · 채널'],['sales','매출']]},{id:'catalog',label:'메뉴 · 재고',items:[['menu','메뉴 · 가격'],['inventory','재고']]},{id:'customers',label:'고객 · 리뷰',items:[['customers','고객'],['reviews','리뷰']]},{id:'growth',label:'홍보 · 채널',items:[['marketing','마케팅 AI'],['publishing','채널관리']]},{id:'operations',label:'매장 관리',items:[['work','매장업무'],['site','사용자 사이트'],['connections','연결관리'],['finance','비용 · 정산'],...(SLUG==='bbqcg'?[['staff','직원 · 급여']]:[]),['members','사용자 · 권한'],['chrome','헤더 · 푸터']]}];
  const FIRST_STORE_SLUGS=new Set(['jadam','pizzamaru','yogurt']);
  const FIRST_STORE_DELEGATED_GROUPS=[
    {id:'home',label:'매장 홈',items:[['overview','오늘 운영']]},
    {id:'sales',label:'판매관리',items:[['pos','POS 통합화면'],['mobile','모바일 주문'],['delivery','배달플랫폼'],['menu','메뉴 · 가격'],['orders','주문 · 채널'],['sales','매출']]},
    {id:'customers',label:'고객 · 마케팅',items:[['customers','고객'],['reviews','리뷰'],['marketing','Marketing AI'],['publishing','채널관리']]},
    {id:'operations',label:'매장운영',items:[['inventory','재고'],['work','매장업무']]},
    {id:'finance',label:'정산관리',items:[['finance','비용 · 정산'],...(['jadam','pizzamaru'].includes(SLUG)?[['tax-filing','세금신고']]:[]),...(SLUG==='pizzamaru'?[['staff','직원 · 급여']]:[])]},
    {id:'access',label:'연결 · 권한',items:[['connections','연결관리'],['site','사용자 사이트'],['members','권한 · 구성원'],['chrome','헤더 · 푸터']]}
  ];
  const DELEGATED_GROUPS=FIRST_STORE_SLUGS.has(SLUG)&&!IS_PORTFOLIO?FIRST_STORE_DELEGATED_GROUPS:DEFAULT_GROUPS;
  const LOCAL_GROUPS=[
    {id:'today',label:'오늘 주문',items:[['overview','오늘 운영'],['pos','POS 통합화면'],['mobile','모바일 주문'],['orders','주문 현황'],['delivery','배달앱'],['sales','매출 현황'],['work','매장 업무']]},
    {id:'catalog',label:'메뉴 · 품절',items:[['menu','메뉴 · 가격'],['inventory','품절 · 재고']]},
    {id:'customers',label:'고객 · 리뷰',items:[['reviews','리뷰 관리'],['customers','고객 흐름']]},
    {id:'growth',label:'홍보 · 채널',items:[['marketing','마케팅'],['publishing','SNS · 자동게시']]},
    {id:'finance',label:'정산 · 회계',items:[['finance','비용 · 정산']]}
  ];
  const VIEWER_GROUPS=[
    {id:'today',label:'조회',items:[['overview','운영 현황'],['sales','매출 현황']]}
  ];
  function navigationProfile(role=state?.role){return POLICY.roleNavigationProfiles?.[String(role||'').trim().toLowerCase()]||'local-operator'}
  function groupsForRole(role=state?.role){
    const profile=navigationProfile(role);
    if(profile==='delegated-manager')return DELEGATED_GROUPS;
    if(profile==='viewer')return VIEWER_GROUPS;
    if(profile==='external-specialist')return VIEWER_GROUPS;
    return LOCAL_GROUPS;
  }

  // BBQCG-ADMIN-TABS-001: 비비큐 무안청계점은 마이페이지 「사이트관리」와 같은 묶음을 쓴다(site-member-menu.js BBQCG_MY_GROUPS).
  const BBQCG=SLUG==='bbqcg'&&!IS_PORTFOLIO;
  if(BBQCG)DELEGATED_GROUPS.splice(0,DELEGATED_GROUPS.length,
    {id:'home',label:'홈',items:[['overview','운영 홈']]},
    {id:'sales',label:'주문',items:[['orders','주문 현황'],['mobile','휴대폰 주문 · 결제'],['pos','매장 PC 프로그램'],['delivery','배달앱']]},
    {id:'catalog',label:'메뉴',items:[['menu','메뉴 · 가격']]},
    {id:'marketing',label:'마케팅 AI',items:[['marketing','이번 주 홍보'],['publishing','채널관리']]},
    {id:'staff',label:'직원 · 급여',items:[['staff','직원 · 급여']]},
    {id:'tax-filing',label:'세금신고',items:[['tax-filing','세금신고']]},
    {id:'work',label:'매장업무',items:[['work','매장업무']]},
    {id:'settings',label:'설정',items:[['site','매장 정보'],['members','사용자 · 권한']]});
  const NAV=DELEGATED_GROUPS.flatMap(group=>group.items);
  const META={
    mobile:['모바일 주문','휴대폰·태블릿으로 매장 어디서나 오늘 주문을 확인합니다. 결제는 휴대용 카드단말기로 받습니다.'],
    pos:['POS 통합화면','웹 운영 화면을 기본으로 사용하고, 필요할 때만 이 PC의 Windows 프로그램을 Agent로 전환합니다.'],
    site:['사용자 사이트','이 점포의 사용자 사이트 생성 상태·주소·표현·별칭을 관리합니다.'],
    chrome:['헤더 · 푸터','이 매장 사이트의 헤더와 푸터를 관리합니다. 저장한 값은 이 사이트에만 반영됩니다.'],
    members:['사용자 · 권한','이 점포 사이트의 관리자와 사용자 권한을 같은 원장에서 관리합니다.'],
    overview:['운영 홈','오늘 매장의 주문·매출·고객 상태와 다음 행동을 한눈에 봅니다.'],
    delivery:['배달플랫폼','플랫폼별 매장·메뉴·주문·매출·정산·리뷰를 하나의 운영 흐름으로 관리합니다.'],
    menu:['메뉴 · 가격','배달앱·POS에서 들어온 실제 메뉴와 가격 차이를 비교합니다.'],
    orders:['주문 · 채널','오늘 주문과 채널별 매출 흐름을 집계값으로 확인합니다.'],
    customers:['고객','개인정보 원문 없이 신규·재방문 흐름만 확인합니다.'],
    reviews:['리뷰','연결된 마케팅 원장에서 미응답 리뷰와 대응 상태를 확인합니다.'],
    sales:['매출','오늘 매출·객단가·비교 신호를 확인합니다.'],
    inventory:['재고','메뉴 품절 신호와 향후 재고 연동 상태를 확인합니다.'],
    marketing:['마케팅 AI','이 점포 전용 Marketing AI 운영공간으로 연결합니다.'],
    publishing:['채널관리','이 점포의 SNS 게시계정을 등록하고 계정별 OAuth 인증·예약게시·자동게시 상태를 관리합니다.'],
    work:['매장업무','점포 운영업무와 승인 필요 행동을 관리합니다.'],
    'tax-filing':['세금신고','세금신고 자료를 모아 내려받거나 세무사에게 전달합니다.'],
    staff:['직원 · 급여','근무시간·시급·월 급여·인건비율을 관리합니다. 매장 관리자만 볼 수 있습니다.'],
    finance:['비용 · 정산','비용·광고비·마진 집계 연결 상태를 확인합니다.'],
    connections:['연결관리','POS·배달플랫폼·EKODI Orders 연결 상태를 관리합니다.']
  };
  if(FIRST_STORE_SLUGS.has(SLUG)&&!IS_PORTFOLIO)Object.assign(META,{
    overview:['오늘 운영',`${STORE_NAME}의 주문·매출·배달플랫폼 상태와 필요한 조치를 한눈에 확인합니다.`],
    mobile:['모바일 주문','휴대폰·태블릿으로 매장 어디서나 오늘 주문을 확인합니다. 결제는 휴대용 카드단말기로 받습니다.'],
    pos:['POS 통합화면',`${STORE_NAME}의 웹 주문·배달 운영 화면을 기본으로 사용하고, 필요할 때만 이 PC의 Windows 프로그램을 Agent로 전환합니다.`],
    delivery:['배달플랫폼','배달플랫폼별 메뉴·주문·매출·정산·리뷰를 한곳에서 관리합니다.'],
    orders:['주문 · 채널','배달앱과 매장 주문을 채널별로 확인하고 처리 상태를 관리합니다.'],
    menu:['메뉴 · 가격',`${STORE_NAME}의 메뉴·옵션·판매가와 배달플랫폼별 차이를 비교합니다.`],
    inventory:['재고','품절 상태와 재고 신호를 확인합니다.'],
    sales:['매출','오늘과 기간별 매출·주문 흐름을 확인합니다.'],
    finance:['비용 · 정산','배달 수수료·광고비·정산·마진 집계 상태를 확인합니다.'],
    reviews:['리뷰','배달플랫폼 리뷰와 미응답 상태를 확인하고 답글 흐름을 관리합니다.'],
    customers:['고객','개인정보 원문 없이 신규·재방문 고객 흐름을 확인합니다.'],
    marketing:['Marketing AI',`${STORE_NAME} 전용 홍보·콘텐츠 작업을 관리합니다.`],
    publishing:['채널관리',`${STORE_NAME}의 SNS 계정·예약게시·자동게시 상태를 관리합니다.`],
    work:['매장업무','영업 준비·마감·확인 업무와 승인 필요 행동을 관리합니다.'],
    connections:['연결관리','배달플랫폼·POS·EKODI Orders 연결 상태를 관리합니다.'],
    site:['사용자 사이트',`${STORE_NAME} 사용자 사이트의 주소·표현·공개 상태를 관리합니다.`],
    members:['권한 · 구성원',`${STORE_NAME} 관리자와 직원의 접근 권한을 관리합니다.`],
    chrome:['헤더 · 푸터',`${STORE_NAME} 사용자 사이트의 헤더와 푸터를 관리합니다.`]
  });
  const $=id=>document.getElementById(id);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const won=v=>v==null?'—':new Intl.NumberFormat('ko-KR',{style:'currency',currency:'KRW',maximumFractionDigits:0}).format(Number(v||0));
  const num=v=>v==null?'—':new Intl.NumberFormat('ko-KR').format(Number(v||0));
  const workspaceSlug=SLUG;
  const section=(IS_PORTFOLIO?PATH_PARTS[3]:PATH_PARTS[2])||'overview';
  const page=META[section]||META.overview;
  const state={mobileTab:(()=>{try{const t=new URLSearchParams(location.search).get('tab');return['new','active','done','promo','pay'].includes(t)?t:''}catch{return''}})(),session:null,snapshot:null,menu:null,connector:null,site:null,delivery:null,commerce:null,smsOrders:null,localAgent:null,localAgentError:'',localAgentProbed:false,posLive:null,posLiveLoading:false,posLiveTimer:null,role:''};
  const SECTION_CAPABILITY={'tax-filing':POLICY.capabilities.access,staff:POLICY.capabilities.access,overview:POLICY.capabilities.dashboard,site:POLICY.capabilities.site,chrome:POLICY.capabilities.site,delivery:POLICY.capabilities.orders,pos:POLICY.capabilities.orders,mobile:POLICY.capabilities.orders,menu:POLICY.capabilities.catalog,orders:POLICY.capabilities.orders,customers:POLICY.capabilities.customers,reviews:POLICY.capabilities.reviews,sales:POLICY.capabilities.sales,inventory:POLICY.capabilities.inventory,marketing:POLICY.capabilities.marketing,publishing:POLICY.capabilities.marketing,work:POLICY.capabilities.operations,finance:POLICY.capabilities.finance,connections:POLICY.capabilities.connections,members:POLICY.capabilities.access};

  function card(label,value,small=''){return `<article class="card"><small>${esc(label)}</small><strong>${esc(value)}</strong><span>${esc(small)}</span></article>`}
  function setState(text,kind=''){const el=$('pageState');el.textContent=text;el.className=`state ${kind}`.trim()}
  function authUrl(){const u=new URL('https://ekodi.kr/auth/');u.searchParams.set('site','space');
    // Inside the CMPMYI frame, Google/EKODI login cannot render (they forbid framing). Sign in at the
    // top level on this store's own admin page, then hand the session back to CMPMYI (see boot()).
    // SITE-ADMIN-SAME-DESIGN-001: 매장 「사이트관리」 프레임에서는 로그인 뒤 그 사이트관리의 같은 메뉴로 돌아온다.
    if(EMBED==='my')u.searchParams.set('return_to',location.origin+STORE_BASE+'/?view=my&tab=site&admin='+encodeURIComponent(section));
    else if(IS_CMPMYI_EMBED){const back=new URL(location.pathname,location.origin);back.searchParams.set('cmpmyi_return','1');u.searchParams.set('return_to',back.href)}
    else u.searchParams.set('return_to',location.origin+location.pathname+location.search);
    return u.href}
  function roleCapabilities(role=state.role){return POLICY.roleCapabilities[String(role||'').trim().toLowerCase()]||[]}
  function canSection(key,role=state.role){const capability=SECTION_CAPABILITY[key];const allowed=roleCapabilities(role);return Boolean(capability&&(allowed.includes('*')||allowed.includes(capability)))}
  function activeGroup(){const groups=groupsForRole();return groups.find(group=>group.items.some(([key])=>key===section))||groups[0]}
  function renderSecondaryNav(){const root=$('sectionNav');if(!root)return;root.replaceChildren();root.hidden=true}
  function renderNav(){const root=$('adminNav');root.replaceChildren();const groups=groupsForRole();document.documentElement.dataset.ekodiAdminNavigationProfile=navigationProfile();for(const group of groups){const items=group.items.filter(([key])=>canSection(key));if(!items.length)continue;const label=document.createElement('span');label.className='admin-nav-group-label';label.textContent=group.label;root.append(label);for(const [key,itemLabel] of items){const a=document.createElement('a');a.href=key==='overview'?ADMIN_BASE+'/overview':ADMIN_BASE+'/'+key;a.textContent=itemLabel;a.title=META[key]?.[1]||itemLabel;a.setAttribute('aria-label',group.label+' · '+itemLabel);a.dataset.adminSection=key;if(key===section){a.classList.add('active');a.setAttribute('aria-current','page')}root.append(a)}}renderSecondaryNav()}
  function publishTenantContext(role=state.role){document.documentElement.dataset.ekodiTenant=SLUG;document.documentElement.dataset.ekodiTenantRole=role||'none';document.documentElement.dataset.ekodiAuthorityScope='tenant';document.documentElement.dataset.ekodiAdminSection=section;const detail={tenantId:SLUG,workspaceKey:STORE_ID?'store:'+STORE_ID:'store:'+SLUG,workspaceName:STORE_NAME,role:role||'',authorityScope:'tenant',surface:'admin'};window.dispatchEvent(new CustomEvent('ekodi:context-change',{detail}));window.EKODIAdminUIShell?.refresh?.()}
  function setAuthChrome(signedIn){const footer=document.querySelector('[data-ekodi-admin-sidebar-footer]');const logout=$('logout');const role=$('roleStatus');if(footer)footer.dataset.authState=signedIn?'signed-in':'signed-out';if(logout)logout.hidden=!signedIn;if(role&&!signedIn)role.textContent='로그인 전'}
  function applyRole(role){state.role=String(role||'').trim().toLowerCase();setAuthChrome(Boolean(state.role));const el=$('roleStatus');if(el)el.textContent='\uAD8C\uD55C \u00B7 '+(state.role||'\uD655\uC778 \uC911');renderNav();publishTenantContext()}
  function setup(){$('pageTitle').textContent=page[0];$('pageCopy').textContent=page[1];document.title=page[0]+' \u00B7 '+STORE_NAME;setAuthChrome(false);publishTenantContext('')}
  function accountSelectionUrl(){const u=new URL(authUrl());u.searchParams.set('select_account','1');return u.href}
  function permissionPanel(){
    $('summaryCards').replaceChildren();
    const role=String(state.role||'').trim().toLowerCase();
    const email=String(state.session?.user?.email||'').trim();
    const entitled=roleCapabilities(role).length>0;
    const heading=entitled?'이 메뉴를 사용할 권한이 없습니다.':'이 계정에 매장 운영 권한이 없습니다.';
    const explanation=entitled?'선택한 관리 메뉴는 현재 부여된 점포 역할의 범위 밖입니다.':'BBQ 무안청계점의 운영 권한이 있는 Google 계정으로 다시 로그인해 주세요. 다른 사이트의 관리자 권한은 이 매장으로 자동 이전되지 않습니다.';
    const account=email?'<p class="m-hint">현재 로그인 계정: '+esc(email)+'</p>':'';
    $('mainPanel').innerHTML='<div class="empty"><strong>'+esc(heading)+'</strong><p>'+esc(explanation)+'</p>'+account+'<div class="actions"><a class="button primary" href="'+esc(accountSelectionUrl())+'">다른 계정으로 로그인</a></div></div>';
    setState('매장 권한 확인 필요','warn');
  }
  // 사이트관리 프레임(?embed=my)은 바깥 마이페이지와 같은 통합 로그인을 그대로 쓴다(갱신·저장은 하지 않는다. 권한은 서버가 확인).
  function siteSession(){
    try{
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i)||'';if(!/^sb-renzehysxirjilvdxacv-auth-token$/.test(key))continue;
        const raw=JSON.parse(localStorage.getItem(key)||'null'),s=raw?.currentSession||raw?.session||raw;
        if(s?.access_token&&Number(s.expires_at||0)>Math.floor(Date.now()/1000)+60)return {accessToken:s.access_token,refreshToken:'',expiresAt:Number(s.expires_at),user:{id:s.user?.id||'',email:s.user?.email||''}};
      }
    }catch{}
    return null;
  }
  // STORE-PEER-LINK-001: 상대 매장도 관리하는 계정에만 머리글에 바로 가는 링크를 보인다(권한 확인 실패 시 숨김).
  async function peerStoreLink(){
    const peer={bbqcg:['pizzamaru','피자마루'],pizzamaru:['bbqcg','비비큐']}[SLUG],host=document.querySelector('.top-actions');
    if(!peer||IS_PORTFOLIO||!host||host.querySelector('[data-peer-store]'))return;
    try{await rpc('store_user_site_admin_snapshot_v3',{p_slug:peer[0]})}catch{return}
    if(host.querySelector('[data-peer-store]'))return;
    const a=document.createElement('a');a.dataset.peerStore=peer[0];a.href='/'+peer[0]+'/?view=my&tab=site&admin='+encodeURIComponent(section);a.textContent=peer[1]+' 관리 →';host.prepend(a);
  }
  function storedSession(){
    if(EMBED==='my'){const shared=siteSession();if(shared)return shared}
    try{
      let raw=localStorage.getItem(SESSION_KEY)||sessionStorage.getItem(SESSION_KEY);
      if(!raw&&IS_CMPMYI_EMBED&&FIRST_STORE_SLUGS.has(SLUG))raw=localStorage.getItem(CENTRAL_CMPMYI_SESSION_KEY)||sessionStorage.getItem(CENTRAL_CMPMYI_SESSION_KEY);
      if(!raw&&LEGACY_SESSION_KEYS[SLUG])raw=localStorage.getItem(LEGACY_SESSION_KEYS[SLUG])||sessionStorage.getItem(LEGACY_SESSION_KEYS[SLUG]);
      const v=JSON.parse(raw||'null');
      if(v?.accessToken){localStorage.setItem(SESSION_KEY,JSON.stringify(v));sessionStorage.removeItem(SESSION_KEY);return v}
      return null;
    }catch{return null}
  }
  function saveSession(v){state.session=v;localStorage.setItem(SESSION_KEY,JSON.stringify(v));sessionStorage.removeItem(SESSION_KEY);if(LEGACY_SESSION_KEYS[SLUG]){localStorage.removeItem(LEGACY_SESSION_KEYS[SLUG]);sessionStorage.removeItem(LEGACY_SESSION_KEYS[SLUG])}}
  function clearSession(){state.session=null;state.role='';localStorage.removeItem(SESSION_KEY);sessionStorage.removeItem(SESSION_KEY);if(LEGACY_SESSION_KEYS[SLUG]){localStorage.removeItem(LEGACY_SESSION_KEYS[SLUG]);sessionStorage.removeItem(LEGACY_SESSION_KEYS[SLUG])}setAuthChrome(false)}
  async function supabaseAuth(path,body){const r=await fetch(SUPABASE_URL+path,{method:'POST',headers:{apikey:SUPABASE_KEY,'content-type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.msg||d.error_description||d.error||`auth_${r.status}`),{status:r.status});return d}
  function normalizeSession(d,current={}){return{accessToken:d.access_token||'',refreshToken:d.refresh_token||current.refreshToken||'',expiresAt:Number(d.expires_at||0)||Math.floor(Date.now()/1000)+Number(d.expires_in||3600),user:{id:d.user?.id||current.user?.id||'',email:d.user?.email||current.user?.email||''}}}
  async function exchangeCentralToken(){const p=new URLSearchParams(location.hash.slice(1));const tokenHash=p.get('ekodi_token');if(!tokenHash)return;const d=await supabaseAuth('/auth/v1/verify',{token_hash:tokenHash,type:p.get('ekodi_type')||'email'});const session=normalizeSession(d);if(!session.accessToken)throw new Error('로그인 연결에 실패했습니다.');saveSession(session);history.replaceState(null,'',location.pathname+location.search)}
  async function accessToken(){let s=state.session||storedSession();state.session=s;if(!s?.accessToken)return'';const now=Math.floor(Date.now()/1000);if(Number(s.expiresAt||0)>now+60)return s.accessToken;if(!s.refreshToken){clearSession();return''}try{const d=await supabaseAuth('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refreshToken});const next=normalizeSession(d,s);saveSession(next);return next.accessToken}catch{clearSession();return''}}
  async function rpc(name,body){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:SUPABASE_KEY,authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.message||d.error||`rpc_${r.status}`),{status:r.status});return d}
  async function control(path,options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const r=await fetch(API+path,{...options,headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`api_${r.status}`),{status:r.status,data:d});return d}
  async function workspace(path,options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const u=new URL('/workspace-api'+path,WORKSPACE_API);u.searchParams.set('subject_type','tenant');u.searchParams.set('subject_key',workspaceSlug);const r=await fetch(u.href,{...options,headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`workspace_${r.status}`),{status:r.status,data:d});return d}
  async function optionalWorkspace(path,options={}){try{return await workspace(path,options)}catch(e){if([404,502,503].includes(Number(e.status)))return null;throw e}}
  function loginPanel(message=STORE_NAME+' 운영 권한으로 로그인해야 합니다.'){
    state.role='';setAuthChrome(false);renderNav();publishTenantContext('');
    $('summaryCards').replaceChildren();
    $('mainPanel').innerHTML=`<div class="empty"><strong>운영공간 로그인</strong>${esc(message)}<div class="actions"><a class="button primary" href="${esc(authUrl())}"${IS_CMPMYI_EMBED?' target="_top"':''}>로그인</a></div></div>`;setState('로그인 필요','warn');
  }
  function connectorStatus(provider){
    const row=(state.connector?.connectors||[]).find(x=>x.provider===provider);return row||{provider,status:'setup_required',displayName:provider};
  }
  function statusTag(status){const live=status==='active'||status==='ready';const warn=['setup_required','partner_required','credentials_required'].includes(status);return `<span class="tag ${live?'live':warn?'warn':'bad'}">${esc(({active:'연결됨',ready:'준비됨',setup_required:'설정 필요',partner_required:'연결 필요',credentials_required:'인증 필요',available:'판매 중',sold_out:'품절',hidden:'숨김'})[status]||status||'확인 필요')}</span>`}
  function connectedCount(){return (state.connector?.connectors||[]).filter(x=>x.status==='active'||x.status==='ready').length}
  function sourceLabel(kind){return ({official_api:'공식 API',partner_import:'파트너 자료',verified_file:'검증 파일',manual_verified:'운영자 확인',not_connected:'미연결'})[String(kind||'')]||String(kind||'미연결')}
  const PLATFORM_LABELS={ddangyo:'땡겨요',baemin:'배달의민족',yogiyo:'요기요',mukkebi:'먹깨비',coupang_eats:'쿠팡이츠',daangn:'당근 주문',naver_order:'네이버 주문',store:'EKODI 기준메뉴'};
  const PLATFORM_ORDER=['ddangyo','baemin','yogiyo','mukkebi','coupang_eats','daangn','naver_order'];
  const providerLabel=provider=>PLATFORM_LABELS[String(provider||'')]||String(provider||'알 수 없음');
  function deliveryWindow(){const v=Number(new URLSearchParams(location.search).get('days')||30);return [7,30,90].includes(v)?v:30}
  function deliveryProvider(){const v=String(new URLSearchParams(location.search).get('provider')||'all');return v==='all'||PLATFORM_ORDER.includes(v)?v:'all'}
  function deliveryHref(provider=deliveryProvider(),days=deliveryWindow()){const q=new URLSearchParams();if(provider&&provider!=='all')q.set('provider',provider);if(days!==30)q.set('days',String(days));return STORE_BASE+'/admin/delivery'+(q.size?'?'+q.toString():'')}
  function itemSummary(value){if(Array.isArray(value))return value.map(x=>typeof x==='string'?x:(x?.name||x?.title||'')).filter(Boolean).join(', ')||'—';if(value&&typeof value==='object')return Object.values(value).map(x=>typeof x==='string'?x:(x?.name||'')).filter(Boolean).join(', ')||'—';return value?String(value):'—'}
  async function optionalRpc(name,body){try{return await rpc(name,body)}catch(e){if(e.status===404||/function .* does not exist|PGRST202|404/i.test(e.message||''))return null;throw e}}
  async function posAgent(path,options={}){
    const timeoutMs=Number(options.timeoutMs||1800);
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),timeoutMs);
    const {timeoutMs:_timeoutMs,...requestOptions}=options;
    try{
      const r=await fetch(POS_AGENT_URL+path,{...requestOptions,mode:'cors',credentials:'omit',cache:'no-store',signal:requestOptions.signal||controller.signal,headers:{'content-type':'application/json','x-ekodi-store':SLUG,...(requestOptions.headers||{})}});
      const d=await r.json().catch(()=>({}));
      if(!r.ok)throw Object.assign(new Error(d.error||('pos_agent_'+r.status)),{status:r.status,data:d});
      return d;
    }catch(e){
      if(e?.name==='AbortError')throw Object.assign(new Error('pos_agent_timeout'),{code:'POS_AGENT_TIMEOUT'});
      throw e;
    }finally{clearTimeout(timer)}
  }
  function posWebHref(target){const to=target?.webSection||'orders';return ADMIN_BASE+'/'+encodeURIComponent(BBQCG&&to==='connections'?'delivery':to)}
  const POS_ERROR_TEXT={window_not_found:'프로그램 창을 찾지 못했습니다. 프로그램이 켜져 있는지 확인하세요.',target_not_running:'프로그램이 실행 중이 아닙니다. 먼저 프로그램을 켜 주세요.',target_not_configured:'이 PC에 아직 연결 설정이 없습니다.',foreground_switch_blocked:'Windows가 창 전환을 막았습니다. 작업표시줄에서 직접 열어 주세요.',origin_not_allowed:'허용되지 않은 화면에서 요청했습니다.',store_not_allowed:'이 PC에서 허용되지 않은 매장입니다.',pos_agent_timeout:'Agent 응답이 늦습니다. 잠시 후 다시 시도하세요.'};
  function posErrorText(code){return POS_ERROR_TEXT[String(code||'')]||(/failed to fetch|networkerror|load failed/i.test(String(code||''))?'이 PC의 POS Agent에 연결할 수 없습니다.':String(code||'알 수 없는 오류'))}
  function connectorRow(provider){return (state.connector?.connectors||[]).find(x=>x.provider===provider)||null}
  async function probePosAgent(){
    try{state.localAgent=await posAgent('/v1/health');state.localAgentError=''}
    catch(e){state.localAgent=null;state.localAgentError=e.message||'agent_unavailable'}
    finally{state.localAgentProbed=true}
  }
  function posOrderView(){
    const platformOrders=Array.isArray(state.delivery?.orders)?state.delivery.orders:[];
    const smsOrders=Array.isArray(state.smsOrders?.orders)?state.smsOrders.orders:[];
    const orders=ORDER_MODEL.normalizeOrders({platformOrders,smsOrders,store:SLUG});
    const today=ORDER_MODEL.summarizeToday(orders,{truncated:platformOrders.length>=100||smsOrders.length>=100});
    return{orders,today,ledgerReady:Boolean(state.posLive?.deliveryOk||state.posLive?.smsOk)};
  }
  function posTodayCards(){
    const live=state.posLive||{};const view=posOrderView();const t=view.today;
    const broken=ORDER_MODEL.brokenConnectorCount(state.connector?.connectors);
    const pending=!live.loaded;const unknown=live.loaded&&!view.ledgerReady;
    const value=v=>pending?'확인 중':unknown?'확인필요':v;
    const ledgerNote=unknown?'주문 원장 미연결':t.truncated?'최근 100건 기준':'주문 원장 기준';
    $('summaryCards').classList.add('pos-today');
    $('summaryCards').innerHTML=[
      card('오늘 주문',value(num(t.orders)),ledgerNote),
      card('오늘 매출',value(won(t.sales)),'완료 주문 합계'),
      card('신규 주문',value(num(t.newOrders)),'접수 대기'),
      card('처리 필요',value(num(t.needsAction)),'신규 · 고객확인 대기'),
      card('연결 이상',pending?'확인 중':num(broken),live.connectorOk===false?'연결상태 조회 실패':'배달 · 주문 채널')
    ].join('');
  }
  function posProgramRow(target,agentOnline,agentTargets){
    const row=agentTargets.get(target.id)||{};
    const configured=Boolean(row.configured),running=Boolean(row.running),launchable=Boolean(row.launchable);
    const provider=['mukkebi','ddangyo','naver_order'].includes(target.id)?target.id:'';
    const mode=ORDER_MODEL.channelMode({connector:provider?connectorRow(provider):null,agentTarget:agentOnline?row:null});
    let status='Agent 미연결',tone='warn',canSwitch=false,reason='이 PC의 POS Agent가 연결되지 않았습니다.';
    if(agentOnline){
      if(!configured){status='설정 필요';reason='관리자 설정에서 이 PC의 프로그램을 연결해야 합니다.'}
      else if(running){status='실행중';tone='live';canSwitch=true;reason=''}
      else if(launchable){status='미실행';canSwitch=true;reason='누르면 등록된 프로그램을 실행한 뒤 전환합니다.'}
      else{status='미실행';reason='프로그램을 먼저 실행해야 전환할 수 있습니다.'}
    }
    if(!agentOnline&&(mode.mode==='official_api'||mode.mode==='partner_import')){status='웹연결';tone='live';reason=''}
    const webLabel=mode.mode==='official_api'||mode.mode==='partner_import'?'주문 보기':(target.webLabel||'웹 관리');
    return `<div class="pos-row" data-pos-row="${esc(target.id)}"><div class="pos-row-name"><strong>${esc(target.label)}</strong><small>${esc(target.detail)}</small></div><span class="tag ${tone}">${esc(status)}</span><span class="tag ${esc(mode.tone)} pos-mode">${esc(mode.label)}</span><div class="actions"><button class="button primary" type="button" data-pos-target="${esc(target.id)}" ${canSwitch?'':'disabled'} title="${esc(reason)}">바로 전환</button><a class="button" data-pos-web="${esc(target.id)}" href="${esc(posWebHref(target))}">${esc(webLabel)}</a></div>${row.windowTitle?`<small class="pos-row-window">${esc(row.windowTitle)}</small>`:''}</div>`;
  }
  // Table-side payments: ledger in EKODI, card read/approved by the vendor terminal.
  async function loadPayments(){
    try{const d=await workspace('/v1/store-terminal/payments');state.payments=d||{payments:[]};state.paymentsError=''}
    catch(e){state.paymentsError=e.status===401?'로그인이 필요합니다.':'결제 기록을 불러오지 못했습니다.';if(!state.payments)state.payments=null}
  }
  function paymentSummary(){return TERMINAL.summarize(state.payments?.payments||[])}
  function terminalAdapter(){
    const live=(state.payments?.adapters||[]).find(a=>a.id==='kicc_easycheck');
    const local=TERMINAL.adapter('kicc_easycheck');
    return{ready:Boolean(live?live.ready:TERMINAL.adapterReady(local)),note:(live&&live.note)||local?.note||''};
  }
  function openPaySheet(order){
    const amount=order&&order.total!=null?order.total:'';
    state.paySheet={orderRef:order?order.id:'walk_in',label:order?(order.provider_label+' · '+(order.provider_order_id||'')):'주문 없이 결제',amount:String(amount),requestKey:TERMINAL.newRequestKey(),busy:false,error:'',done:null};
    renderPaySheet();
  }
  function closePaySheet(){state.paySheet=null;const el=document.getElementById('mPaySheet');if(el)el.remove()}
  function renderPaySheet(){
    const p=state.paySheet;let el=document.getElementById('mPaySheet');
    if(!p){if(el)el.remove();return}
    if(!el){el=document.createElement('div');el.id='mPaySheet';el.className='m-sheet';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.appendChild(el)}
    const term=terminalAdapter();
    const amt=TERMINAL.amountOf(p.amount);
    el.innerHTML=p.done?`<div class="m-sheet-card"><h3>결제 기록 완료</h3><p class="m-sheet-amount">${won(p.done.amount)}</p><p class="m-sheet-sub">${esc(p.label)}${p.done.approval_no?' · 승인 '+esc(p.done.approval_no):''}</p><button type="button" class="m-primary" data-pay-close>닫기</button></div>`
    :`<div class="m-sheet-card"><div class="m-sheet-head"><h3>테이블 결제</h3><button type="button" class="m-x" data-pay-close aria-label="닫기">✕</button></div><p class="m-sheet-sub">${esc(p.label)}</p>
      <label class="m-field"><span>결제 금액</span><input id="mPayAmount" inputmode="numeric" autocomplete="off" value="${esc(p.amount)}" placeholder="0"></label>
      <p class="m-sheet-amount">${amt?won(amt):'금액을 입력하세요'}</p>
      <div class="m-sheet-actions">
        <button type="button" class="m-secondary" data-pay-copy ${amt?'':'disabled'}>금액 복사</button>
        <button type="button" class="m-secondary" data-pay-launch ${term.ready&&amt?'':'disabled'} title="${esc(term.ready?'':term.note)}">이지체크로 결제</button>
      </div>
      ${term.ready?'':`<p class="m-hint">이지체크 자동 연결: ${esc(term.note)}. 지금은 단말기에 금액을 입력해 결제한 뒤 아래를 누르세요.</p>`}
      <label class="m-field"><span>승인번호 (선택)</span><input id="mPayApproval" inputmode="text" autocomplete="off" maxlength="20" placeholder="영수증의 승인번호"></label>
      <button type="button" class="m-primary" data-pay-record ${amt&&!p.busy?'':'disabled'}>${p.busy?'기록 중…':'카드 결제 완료 기록'}</button>
      ${p.error?`<p class="m-error">${esc(p.error)}</p>`:''}
      <p class="m-hint">카드번호는 EKODI에 저장되지 않습니다. 금액·승인번호·결제 상태만 기록합니다.</p></div>`;
    el.onclick=e=>{if(e.target===el)closePaySheet()};
    el.querySelectorAll('[data-pay-close]').forEach(b=>b.onclick=()=>{const done=Boolean(p.done);closePaySheet();if(done)mobilePanel()});
    const input=document.getElementById('mPayAmount');
    if(input)input.oninput=()=>{p.amount=input.value;const a=TERMINAL.amountOf(p.amount);const out=el.querySelector('.m-sheet-amount');if(out)out.textContent=a?won(a):'금액을 입력하세요';el.querySelectorAll('[data-pay-copy],[data-pay-record]').forEach(b=>b.disabled=!a||p.busy);const l=el.querySelector('[data-pay-launch]');if(l)l.disabled=!(a&&term.ready)};
    const copy=el.querySelector('[data-pay-copy]');
    if(copy)copy.onclick=async()=>{const a=TERMINAL.amountOf(p.amount);try{await navigator.clipboard.writeText(String(a));copy.textContent='복사됨'}catch{copy.textContent=String(a)}};
    const launch=el.querySelector('[data-pay-launch]');
    if(launch)launch.onclick=async()=>{
      const a=TERMINAL.amountOf(p.amount);if(!a||!term.ready)return;
      p.busy=true;renderPaySheet();
      try{
        await workspace('/v1/store-terminal/payments',{method:'POST',body:JSON.stringify({orderRef:p.orderRef,amount:a,method:'card_terminal',provider:'kicc_easycheck',status:'requested',requestKey:p.requestKey})});
        const ret=new URL(location.href);ret.search='';ret.hash='';ret.searchParams.set('pay_return','kicc_easycheck');
        const url=TERMINAL.buildLaunch(TERMINAL.adapter('kicc_easycheck'),{amount:a,requestKey:p.requestKey,returnUrl:ret.href});
        if(!url)throw new Error('단말기 앱 연결 주소를 만들 수 없습니다.');
        location.href=url;
      }catch(e){p.busy=false;p.error=e.message||'단말기 앱을 열지 못했습니다.';renderPaySheet()}
    };
    const record=el.querySelector('[data-pay-record]');
    if(record)record.onclick=async()=>{
      const a=TERMINAL.amountOf(p.amount);const approvalNo=String(document.getElementById('mPayApproval')?.value||'').trim();
      if(!a){p.error='금액을 확인해 주세요.';return renderPaySheet()}
      if(!TERMINAL.approvalOk(approvalNo)){p.error='승인번호는 영문·숫자 4~20자입니다. 카드번호는 입력하지 마세요.';return renderPaySheet()}
      p.busy=true;p.error='';renderPaySheet();
      try{
        const d=await workspace('/v1/store-terminal/payments',{method:'POST',body:JSON.stringify({orderRef:p.orderRef,amount:a,method:'card_terminal',provider:'manual',status:'approved',requestKey:p.requestKey,approvalNo})});
        p.done=d.payment||{amount:a,approval_no:approvalNo};p.busy=false;
        await loadPayments();renderPaySheet();
      }catch(e){p.busy=false;p.error=e.status===401?'로그인이 필요합니다.':e.status===503?'지금은 기록할 수 없습니다(서비스 점검 중).':'기록하지 못했습니다. 다시 시도해 주세요.';renderPaySheet()}
    };
  }
  async function handleTerminalReturn(){
    const q=new URLSearchParams(location.search);const provider=q.get('pay_return');if(!provider)return;
    const params={};q.forEach((v,k)=>{if(k!=='pay_return')params[k]=v});
    const clean=new URL(location.href);clean.search='';history.replaceState(null,'',clean.href);
    try{const d=await workspace('/v1/store-terminal/results',{method:'POST',body:JSON.stringify({provider,params})});state.payNotice=d.payment?.status==='approved'?'카드 결제가 승인되어 기록되었습니다.':'카드 결제가 완료되지 않았습니다.'}
    catch{state.payNotice='단말기 결제 결과를 확인하지 못했습니다. 결제 탭에서 확인해 주세요.'}
  }
  // Weekly store promotion: drafts → owner approval on the phone → scheduled on connected channels.
  function promoBody(){
    const p=state.promo;
    if(state.promoLoading&&!p)return '<div class="m-empty"><strong>이번 주 홍보 초안을 준비하고 있습니다.</strong></div>';
    if(state.promoError&&!p)return `<div class="m-empty"><strong>${esc(state.promoError)}</strong>잠시 후 새로고침해 주세요.</div>`;
    if(!p)return '';
    const themeLabel={lunch:'점심',evening:'저녁·야식',location:'위치 안내',order:'주문 방법',menu:'추천 메뉴',group:'모임 주문',blog:'네이버 블로그(검색용)'};
    const channelLabel={instagram:'인스타그램',facebook:'페이스북',threads:'스레드',naver_blog:'네이버 블로그'};
    const stateLabel={pending_review:'승인 대기',approved:'승인됨',scheduled:'게시 예약',published:'게시됨',rejected:'반려',draft:'초안',archived:'보관'};
    const when=v=>v?new Date(v).toLocaleString('ko-KR',{month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Seoul'}):'';
    const connected=(p.channels||[]).map(c=>c.provider);
    const head=`<div class="m-promo-head"><div><small>승인한 글만 게시됩니다</small><strong>이번 주 홍보</strong></div><a class="m-link" href="${esc(p.marketingUrl||'#')}" target="_blank" rel="noopener">채널 연결</a></div>`
      +`<div class="m-chips">${['instagram','facebook','threads'].map(id=>`<span class="m-chip" data-on="${connected.some(c=>c===id||(c==='meta'&&id!=='threads'))?'1':'0'}">${channelLabel[id]} ${connected.some(c=>c===id||(c==='meta'&&id!=='threads'))?'연결됨':'미연결'}</span>`).join('')}</div>`;
    const posts=(p.posts||[]).map(post=>{
      const pending=post.variants.some(v=>v.status==='pending_review');
      const first=post.variants[0]||{};
      const isBlog=post.theme==='blog';
      const statuses=post.variants.map(v=>`<span class="m-chip" data-state="${esc(v.status)}">${esc(channelLabel[v.channel]||v.channel)} · ${esc(stateLabel[v.status]||v.status)}${v.scheduledAt?' '+esc(when(v.scheduledAt)):''}</span>`).join('');
// STORE-PROMO-LIST-001 (2026-12-29 소유자 지시): 날짜 · 제목 · 자세히 · 승인 한 줄 목록. 누르면 펴지고 다시 누르면 숨겨진다.
      const open=String(state.promoOpen||'')===String(post.id),title=isBlog?'블로그 글':themeLabel[post.theme]||post.theme;
      const day=post.scheduledAt?new Date(post.scheduledAt).toLocaleDateString('ko-KR',{month:'numeric',day:'numeric',weekday:'short',timeZone:'Asia/Seoul'}).replace(/\.\s*/g,'/').replace(/\/\(/,'('):'직접 게시';
      const done=['published','scheduled','approved','rejected'].find(x=>post.variants.some(v=>v.status===x))||first.status;
      return `<article class="m-promo" data-promo-post="${post.id}"${open?' data-open':''}><div class="m-promo-row"><button type="button" class="m-promo-toggle" data-promo-toggle="${post.id}" aria-expanded="${open}" aria-controls="promo-detail-${post.id}"><time>${esc(day)}</time><b>${esc(title)}</b><span class="m-promo-more">${open?'숨기기':'자세히'}</span></button>${pending?`<button type="button" class="m-promo-ok" data-promo-approve="${post.id}" aria-label="${esc(title)} 승인">승인</button>`:`<span class="m-chip" data-state="${esc(done)}">${esc(stateLabel[done]||done)}</span>`}</div><div class="m-promo-detail" id="promo-detail-${post.id}"${open?'':' hidden'}>${post.scheduledAt?`<small>${esc(when(post.scheduledAt))} 예정</small>`:''}${isBlog?`<h4>${esc(first.title||'')}</h4>`:''}<pre class="m-promo-body">${esc(first.body||'')}</pre>${(first.hashtags||[]).length&&!isBlog?`<p class="m-tags">${first.hashtags.map(t=>'#'+esc(t)).join(' ')}</p>`:''}<div class="m-chips">${statuses}</div><div class="m-promo-actions">${pending?`<button type="button" class="m-secondary" data-promo-reject="${post.id}">반려</button>`:''}<button type="button" class="m-secondary" data-promo-copy="${post.id}">${isBlog?'블로그 글 복사':'글 복사'}</button></div></div></article>`;
    }).join('');
    return `<section class="m-promo-list">${head}${state.promoNotice?`<div class="m-notice">${esc(state.promoNotice)}</div>`:''}${posts?`<div class="m-promo-rows">${posts}</div>`:'<div class="m-empty"><strong>이번 주 초안이 없습니다.</strong></div>'}</section>`;
  }
  async function loadPromo(ensure){
    state.promoLoading=true;
    try{
      let d=await workspace('/v1/store-promo/week');
      if(ensure&&!(d.posts||[]).length)d={...d,...(await workspace('/v1/store-promo/week/ensure',{method:'POST',body:'{}'}))};
      if((d.posts||[]).some(post=>post.variants.some(v=>v.status==='approved'&&v.channel!=='naver_blog'))&&(d.channels||[]).length){const s=await workspace('/v1/store-promo/schedule',{method:'POST',body:'{}'});d.posts=s.posts||d.posts}
      state.promo=d;state.promoError='';
    }catch(e){state.promoError=e.status===403?'홍보 관리 권한이 필요합니다.':e.status===401?'로그인이 필요합니다.':'홍보 초안을 불러오지 못했습니다.'}
    finally{state.promoLoading=false;if(section==='marketing')marketingPanel();else if(state.mobileTab==='promo')mobilePanel()}
  }
  function bindPromo(){
    const act=async(id,action)=>{try{const d=await workspace(`/v1/store-promo/posts/${id}/${action}`,{method:'POST',body:'{}'});state.promo={...state.promo,posts:d.posts};const s=(d.scheduling||[]);state.promoNotice=action==='reject'?'반려했습니다.':s.some(x=>x.state==='scheduled')?'승인 완료 · 연결된 채널에 예약했습니다.':s.some(x=>x.state==='error')?'승인은 됐지만 채널에 예약하지 못했습니다'+(/PLAN/.test(String(s.find(x=>x.state==='error').error))?' (예약 게시 이용권 필요)':'')+'. 글을 복사해 직접 올릴 수 있습니다.':s.some(x=>x.state==='channel_required')?'승인 완료 · 채널을 연결하면 예정 시간에 자동 게시됩니다.':'승인 완료'}catch(e){state.promoNotice=e.status===403?'홍보 관리 권한이 필요합니다.':'처리하지 못했습니다. 다시 시도해 주세요.'}if(section==='marketing')marketingPanel();else mobilePanel()};
    document.querySelectorAll('[data-promo-toggle]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.promoToggle;state.promoOpen=String(state.promoOpen||'')===id?'':id;
      document.querySelectorAll('[data-promo-post]').forEach(card=>{const on=card.dataset.promoPost===state.promoOpen,t=card.querySelector('[data-promo-toggle]');card.toggleAttribute('data-open',on);t.setAttribute('aria-expanded',String(on));t.querySelector('.m-promo-more').textContent=on?'숨기기':'자세히';card.querySelector('.m-promo-detail').hidden=!on});
    });
    document.querySelectorAll('[data-promo-approve]').forEach(b=>b.onclick=()=>{b.disabled=true;act(b.dataset.promoApprove,'approve')});
    document.querySelectorAll('[data-promo-reject]').forEach(b=>b.onclick=()=>{b.disabled=true;act(b.dataset.promoReject,'reject')});
    document.querySelectorAll('[data-promo-copy]').forEach(b=>b.onclick=async()=>{const post=(state.promo?.posts||[]).find(p=>String(p.id)===b.dataset.promoCopy);const v=post?.variants?.[0];if(!v)return;const text=(post.theme==='blog'?v.title+'\n\n':'')+v.body+((v.hashtags||[]).length&&post.theme!=='blog'?'\n'+v.hashtags.map(t=>'#'+t).join(' '):'');try{await navigator.clipboard.writeText(text);b.textContent='복사됨'}catch{b.textContent='복사 실패'}});
  }
  // Mobile store console: read-only order view for phones and tablets.
  // Orders come from the same canonical ledger as the POS console; platform
  // order state stays with the platform (no official write API), so this view
  // never claims to accept, cook or complete an order on a delivery app.
  function mobilePanel(){
    document.body.classList.add('store-mobile');
    const view=posOrderView();const t=view.today;const live=state.posLive||{};
    const tabs=[['new','새 주문',o=>o.status==='new'||o.status==='pending_customer'],['active','진행 중',o=>o.status==='in_progress'||o.status==='in_delivery'],['done','완료',o=>o.status==='completed'||o.status==='cancelled'||o.status==='unknown'],['promo','홍보',null],['pay','결제',null]].filter(x=>!(BBQCG&&x[0]==='promo'));
    const tab=tabs.some(x=>x[0]===state.mobileTab)?state.mobileTab:'new';
    const today=view.orders.filter(o=>!o.ordered_at||ORDER_MODEL.kstDay(o.ordered_at)===t.day);
    const counts=Object.fromEntries(tabs.filter(x=>x[2]).map(([id,,fn])=>[id,today.filter(fn).length]));
    const label={new:'신규',pending_customer:'고객확인 대기',in_progress:'처리 중',in_delivery:'배달 중',completed:'완료',cancelled:'취소',unknown:'확인필요'};
    const typeLabel={delivery:'배달',takeout:'포장',dine_in:'매장',reservation:'예약',unknown:''};
    const time=v=>v?new Date(v).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Seoul'}):'—';
    const updated=state.mobileUpdatedAt?new Date(state.mobileUpdatedAt).toLocaleTimeString('ko-KR',{hour12:false,timeZone:'Asia/Seoul'}):'';
    let body='';
    const paySum=paymentSummary();const term=terminalAdapter();
    if(tab==='promo'){
      body=promoBody();
    }else if(tab==='pay'){
      const rows=(state.payments?.payments||[]);
      const methodLabel={card_terminal:'카드',qr_link:'QR',cash:'현금',other:'기타'};
      const statusLabel={requested:'요청 중',approved:'승인',failed:'실패',cancelled:'취소'};
      const list=state.paymentsError&&!state.payments?`<div class="m-empty"><strong>${esc(state.paymentsError)}</strong>잠시 후 새로고침해 주세요.</div>`
        :rows.length?`<div class="m-pay-list">${rows.map(r=>`<div class="m-pay-row" data-status="${esc(r.status)}"><div><b>${won(r.amount)}</b><small>${esc(methodLabel[r.method]||r.method)} · ${esc(r.order_ref==='walk_in'?'주문 없이 결제':r.order_ref.split(':').slice(1).join(' '))}${r.approval_no?' · 승인 '+esc(r.approval_no):''}</small></div><span>${esc(statusLabel[r.status]||r.status)} · ${esc(time(r.approved_at||r.created_at))}</span></div>`).join('')}</div>`
        :'<div class="m-empty"><strong>오늘 기록된 결제가 없습니다.</strong>주문 카드의 결제 버튼이나 아래 버튼으로 기록합니다.</div>';
      body=`<section class="m-pay"><div class="m-pay-total"><div><small>오늘 테이블 결제</small><strong>${won(paySum.total)}</strong></div><span>${num(paySum.count)}건 승인</span></div><button type="button" class="m-primary" data-pay-walkin>주문 없이 결제 기록</button>${list}<article class="m-pay-card"><h3>휴대용 카드단말기 (이지체크)</h3><p>${term.ready?'결제 버튼을 누르면 금액이 채워진 채로 이지체크 앱이 열리고, 승인 결과가 자동으로 기록됩니다.':'지금은 단말기에 금액을 입력해 결제한 뒤 「카드 결제 완료 기록」을 누릅니다. '+esc(term.note)+'.'}</p><span class="m-badge" data-tone="${term.ready?'ok':'warn'}">${term.ready?'자동 연결 사용 중':'수동 기록 사용 중'}</span></article><article class="m-pay-card" data-pay-qr="pending-merchant"><h3>손님 휴대폰 QR 결제</h3><p>주문 금액이 자동으로 들어간 결제 QR을 손님이 자기 휴대폰으로 결제합니다. 매출이 매장 명의로 정산되도록 <strong>${['jadam','pizzamaru','yogurt'].includes(SLUG)?'자담앤마루(578-11-00815) 명의':'매장 사업자 명의'} 토스페이먼츠 가맹 계약</strong> 후 활성화합니다.</p><button type="button" disabled>가맹 계약 후 사용</button></article></section>`;
    }else if(!live.loaded){
      body='<div class="m-empty"><strong>주문을 불러오고 있습니다.</strong></div>';
    }else if(!view.ledgerReady){
      body='<div class="m-empty"><strong>주문 원장이 아직 연결되지 않았습니다.</strong>배달앱 공식 연동·문자주문 원장이 연결되면 이곳에 표시됩니다.</div>';
    }else{
      const fn=tabs.find(x=>x[0]===tab)[2];
      const rows=today.filter(fn).slice(0,60);
      body=rows.length?`<div class="m-orders">${rows.map(o=>{const items=(o.items||[]).slice(0,6).map(i=>`<li>${esc(i.name)}${i.quantity?` <b>×${i.quantity}</b>`:''}</li>`).join('');return `<article class="m-order" data-status="${esc(o.status)}"><header><span class="m-provider">${esc(o.provider_label)}</span>${typeLabel[o.order_type]?`<span class="m-type">${typeLabel[o.order_type]}</span>`:''}<time>${esc(time(o.ordered_at))}</time></header><div class="m-order-main"><strong>${o.total==null?'금액 확인필요':won(o.total)}</strong><span class="m-status">${esc(label[o.status]||o.status)}</span></div>${items?`<ul>${items}</ul>`:''}<footer><span>주문번호 ${esc(o.provider_order_id||'—')}</span>${paySum.byOrder[o.id]?`<span class="m-paid">결제 완료 ${won(paySum.byOrder[o.id])}</span>`:o.status==='cancelled'?'':`<button type="button" class="m-pay-btn" data-pay-order="${esc(o.id)}">결제</button>`}</footer></article>`}).join('')}</div>`:`<div class="m-empty"><strong>${tab==='new'?'새 주문이 없습니다.':'해당 주문이 없습니다.'}</strong>오늘 주문 기준입니다.</div>`;
    }
    const stores=[['jadam','자담치킨'],['pizzamaru','피자마루'],['yogurt','요거트퍼플']];
    const tableOrders=['pizzamaru','bbqcg'].includes(SLUG)?`<nav class="m-stores" aria-label="테이블 주문"><a href="/${SLUG}/orders" target="_top">테이블 QR 주문 접수 열기</a></nav>`:'';const switcher=stores.some(([s])=>s===SLUG)?`<nav class="m-stores" aria-label="매장 전환">${stores.map(([s,n])=>`<a href="/${s}/admin/mobile"${s===SLUG?' aria-current="page"':''}>${n}</a>`).join('')}</nav>`:'';
    $('mainPanel').innerHTML=`<div class="m-console" data-store-mobile-console="v1"><header class="m-top"><div><b>${esc(STORE_NAME)}</b><small>${state.mobileRefreshing?'새로 고치는 중':updated?'업데이트 '+esc(updated):'불러오는 중'}</small></div><button type="button" id="mobileRefresh" aria-label="새로고침">새로고침</button></header>${tableOrders}${switcher}<section class="m-today"><div><small>오늘 주문</small><strong>${live.loaded&&view.ledgerReady?num(t.orders):'—'}</strong></div><div><small>오늘 매출</small><strong>${live.loaded&&view.ledgerReady?won(t.sales):'—'}</strong></div><div><small>확인 필요</small><strong>${live.loaded&&view.ledgerReady?num(t.needsAction):'—'}</strong></div></section>${state.payNotice?`<div class="m-notice" role="status">${esc(state.payNotice)}</div>`:''}<main class="m-body">${body}</main><nav class="m-tabs" aria-label="모바일 주문 탭">${tabs.map(([id,name])=>`<button type="button" data-mobile-tab="${id}"${id===tab?' aria-current="page"':''}>${name}${counts[id]?`<span>${counts[id]}</span>`:''}</button>`).join('')}</nav></div>`;
    $('summaryCards').innerHTML='';
    document.querySelectorAll('[data-mobile-tab]').forEach(b=>b.onclick=()=>{state.mobileTab=b.dataset.mobileTab;state.payNotice='';mobilePanel()});
    const orderById=new Map(view.orders.map(o=>[o.id,o]));
    document.querySelectorAll('[data-pay-order]').forEach(b=>b.onclick=()=>openPaySheet(orderById.get(b.dataset.payOrder)||null));
    const walk=document.querySelector('[data-pay-walkin]');if(walk)walk.onclick=()=>openPaySheet(null);
    if(tab==='promo'){bindPromo();if(!state.promo&&!state.promoLoading)loadPromo(true)}
    const r=document.getElementById('mobileRefresh');if(r)r.onclick=()=>{if(!state.posLiveLoading){state.mobileRefreshing=true;mobilePanel();loadPosLiveData().catch(()=>{state.mobileRefreshing=false;mobilePanel()})}};
  }
  function posRecentOrders(){
    const view=posOrderView();const rows=view.orders.slice(0,6);
    if(!state.posLive?.loaded)return '<div class="empty"><strong>주문을 확인하고 있습니다.</strong>주문 원장 연결이 늦어도 프로그램 전환은 바로 사용할 수 있습니다.</div>';
    if(!view.ledgerReady)return '<div class="empty"><strong>주문 원장이 아직 연결되지 않았습니다.</strong>공식 API·파트너 자료·문자주문 원장이 연결되면 이곳에 표시됩니다. 연결되지 않은 주문앱은 위의 바로 전환으로 확인합니다.</div>';
    if(!rows.length)return '<div class="empty"><strong>최근 주문 없음</strong>연결된 주문 원장에 표시할 주문이 없습니다.</div>';
    const label={new:'신규',pending_customer:'고객확인 대기',in_progress:'처리 중',in_delivery:'배달 중',completed:'완료',cancelled:'취소',unknown:'확인필요'};
    return `<div class="table-wrap"><table><thead><tr><th>채널</th><th>주문</th><th>상태</th><th>금액</th><th>시각</th></tr></thead><tbody>${rows.map(o=>`<tr class="${o.status==='new'?'pos-order-new':''}"><td>${esc(o.provider_label)}</td><td>${esc(o.provider_order_id||'—')}</td><td>${esc(label[o.status]||o.status)}</td><td>${o.total==null?'—':won(o.total)}</td><td>${esc(o.ordered_at?new Date(o.ordered_at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Seoul'}):'—')}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function mountBbqPosTabs(){
    const root=$('mainPanel');
    if(!root)return;
    const options=[
      ['programs','프로그램','.pos-programs'],
      ['orders','최근 주문','.pos-orders'],
      ['agent','PC 연결 프로그램 설치','.pos-agent-guide']
    ];
    const duplicate=root.querySelector('.pos-platforms');if(duplicate)duplicate.hidden=true;
    const panes=options.map(([id,label,selector])=>({id,label,node:root.querySelector(selector)}))
      .filter(item=>item.node);
    if(panes.length<2)return;
    const nav=document.createElement('nav');
    nav.className='bbq-pos-subtabs';
    nav.setAttribute('role','tablist');
    nav.setAttribute('aria-label','POS 세부 기능');
    for(const item of panes){
      item.node.dataset.bbqPosPane=item.id;
      item.node.id='bbqPosPane-'+item.id;
      item.node.setAttribute('role','tabpanel');
      item.node.setAttribute('aria-labelledby','bbqPosTab-'+item.id);
      const button=document.createElement('button');
      button.type='button';
      button.id='bbqPosTab-'+item.id;
      button.dataset.bbqPosTab=item.id;
      button.setAttribute('role','tab');
      button.setAttribute('aria-controls',item.node.id);
      button.textContent=item.label;
      nav.append(button);
    }
    root.prepend(nav);
    const agentLine=root.querySelector('.pos-agent-line');
    const fromUrl=new URLSearchParams(location.search).get('posTab');
    const chosen=panes.some(item=>item.id===state.posSubTab)?state.posSubTab
      :panes.some(item=>item.id===fromUrl)?fromUrl:'programs';
    const activate=(id,updateUrl=false)=>{
      if(!panes.some(item=>item.id===id))return;
      state.posSubTab=id;
      for(const item of panes)item.node.hidden=item.id!==id;
      if(agentLine)agentLine.hidden=id!=='programs'&&id!=='agent';
      if(id==='agent'){
        const details=panes.find(item=>item.id==='agent')?.node;
        if(details)details.open=true;
      }
      for(const button of nav.querySelectorAll('[data-bbq-pos-tab]')){
        const active=button.dataset.bbqPosTab===id;
        button.setAttribute('aria-selected',String(active));
        button.tabIndex=active?0:-1;
      }
      if(updateUrl){
        const url=new URL(location.href);
        if(id==='programs')url.searchParams.delete('posTab');
        else url.searchParams.set('posTab',id);
        url.searchParams.delete('adminView');
        history.replaceState(history.state,'',url.pathname+url.search+url.hash);
      }
    };
    nav.addEventListener('click',event=>{
      const button=event.target.closest('[data-bbq-pos-tab]');
      if(button&&nav.contains(button))activate(button.dataset.bbqPosTab,true);
    });
    nav.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      const buttons=[...nav.querySelectorAll('[data-bbq-pos-tab]')];
      const index=buttons.indexOf(document.activeElement);
      if(index<0)return;
      event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?buttons.length-1
        :(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
      buttons[next]?.focus();
      buttons[next]?.click();
    });
    activate(chosen);
  }
  function renderPosConsole(){
    const agent=state.localAgent,agentOnline=Boolean(agent?.ok);
    const agentTargets=new Map((Array.isArray(agent?.targets)?agent.targets:[]).map(row=>[String(row.id||''),row]));
    const configured=[...agentTargets.values()].filter(row=>row.configured).length;
    const running=[...agentTargets.values()].filter(row=>row.running).length;
    const guideOpen=Boolean(document.querySelector('.pos-agent-guide')?.open);
    posTodayCards();
    const rows=POS_TARGETS.map(target=>posProgramRow(target,agentOnline,agentTargets)).join('');
    const platformTags=PLATFORM_ORDER.map(provider=>{const mode=ORDER_MODEL.channelMode({connector:connectorRow(provider)});return `<span class="tag ${esc(mode.tone)}">${esc(providerLabel(provider))} · ${esc(mode.label)}</span>`}).join('');
    const agentLine=agentOnline
      ?`<div class="pos-agent-line" data-state="online"><b>● Agent 연결됨</b><span>${esc(agent.deviceName||'이 PC')} · v${esc(agent.version||'')} · 설정 ${num(configured)}개 · 실행 ${num(running)}개</span><button class="button" id="refreshPosAgent" type="button">Agent 상태 확인</button></div>`
      :`<div class="pos-agent-line" data-state="offline"><b>○ 이 PC의 POS Agent가 연결되지 않았습니다.</b><span>웹 사용 가능 · 주문·배달·메뉴·매출 등 EKODI 웹 기능은 그대로 사용할 수 있습니다. Windows 프로그램 바로 전환만 Agent가 필요합니다. Agent가 켜져 있는데도 연결되지 않으면 브라우저 주소창의 ‘로컬 네트워크 액세스’ 요청을 허용하세요.</span><button class="button" id="refreshPosAgent" type="button">Agent 상태 확인</button></div>`;
    const alert=state.posLive?.newOrderAlert?`<div class="pos-new-order" role="status">신규 주문 ${num(state.posLive.newOrderAlert)}건이 들어왔습니다. 화면은 자동으로 전환되지 않습니다.</div>`:'';
    $('mainPanel').innerHTML=`<div class="commerce-toolbar"><div><h2>EKODI Store Console</h2><p class="panel-lead">이 화면을 매장 운영의 기본 화면으로 사용합니다. 주문·배달·연결 등 EKODI 웹 기능은 Agent 없이 사용할 수 있고, VPOS·먹깨비 등 이 PC에 설치된 Windows 프로그램을 앞으로 가져오는 기능만 <strong>EKODI POS Agent</strong>가 담당합니다. Agent 창을 별도로 열어 둘 필요는 없습니다.</p></div></div>${alert}${agentLine}<section class="pos-programs" aria-label="주문 · POS 프로그램"><h2>주문 · POS 프로그램</h2><div class="pos-rows">${rows}</div><p class="pos-hint">바로 전환은 직원이 직접 누를 때만 동작합니다. 새 주문이 와도 다른 창을 자동으로 앞으로 가져오지 않습니다. 공식 API가 없는 주문앱은 “Windows 앱 전환 방식” 또는 “미연결”로 표시합니다.</p></section><section class="pos-orders"><h2>최근 주문</h2>${posRecentOrders()}<div class="actions"><a class="button" href="${ADMIN_BASE}/orders">웹 주문관리</a><a class="button" href="${ADMIN_BASE}/delivery">웹 배달관리</a><a class="button" href="${ADMIN_BASE}/connections">연결관리</a></div></section><section class="pos-platforms"><h2>배달플랫폼 연결 상태</h2><div class="pos-platform-tags">${platformTags}</div></section><details class="pos-agent-guide"${guideOpen?' open':''}><summary>Agent 실행 · 중지 안내 · 설치 · 진단 (관리자용)</summary><div class="pos-agent-guide-body"><div class="service-list"><div class="service-row"><div><strong>처음 설치</strong><p><strong>명령어를 직접 입력하지 마세요.</strong> 원클릭 설치 파일을 내려받아 저장한 뒤 우클릭 → 관리자 권한으로 실행합니다. 필요한 Agent 구성파일을 공식 저장소에서 함께 받아 설치하며, 설치 후에는 Windows 로그인 시 자동 시작됩니다. 브라우저는 내려받은 파일을 자동 실행하지 않으므로 이 POS PC에서 한 번 직접 실행해야 합니다.</p></div><div class="actions"><a class="button primary" href="${POS_AGENT_FILES.setup}" target="_blank" rel="noopener">원클릭 설치 (.cmd)</a><a class="button" href="${POS_AGENT_FILES.compatSetup}" target="_blank" rel="noopener">호환 설치 · XML 오류용 (.cmd)</a><a class="button" href="${POS_AGENT_FILES.advancedInstall}" target="_blank" rel="noopener">고급 설치 (.ps1)</a></div></div><div class="service-row"><div><strong>즉시 실행</strong><p>이미 설치된 PC에서 Agent가 꺼져 있을 때 실행 파일을 저장한 뒤 실행합니다. 권한 거부 시 관리자 권한으로 실행합니다.</p></div><a class="button primary" href="${POS_AGENT_FILES.start}" target="_blank" rel="noopener">실행 파일 (.cmd)</a></div><div class="service-row"><div><strong>현재 Agent 중지</strong><p>중지 파일은 현재 실행만 멈춥니다. 웹 POS 통합화면은 계속 사용할 수 있고 다음 Windows 로그인 시 자동 시작됩니다.</p></div><a class="button" href="${POS_AGENT_FILES.stop}" target="_blank" rel="noopener">중지 파일 (.cmd)</a></div><div class="service-row"><div><strong>프로그램 진단 (읽기 전용)</strong><p>이 PC에서 실행 중인 프로그램의 프로세스 이름과 창 제목만 확인합니다. 어떤 프로그램도 실행·종료·전환하지 않으며, 결과를 확인한 뒤 설정에 반영합니다.</p></div><a class="button" href="${POS_AGENT_FILES.diagnose}" target="_blank" rel="noopener">진단 파일 (.ps1)</a></div><div class="service-row"><div><strong>설치 · 삭제 · 여러 POS PC 관리</strong><p>업그레이드, 완전 삭제(remove-pos-agent.cmd), 중앙 상태 등록은 CMPMYI POS Agent 관리 화면에서 진행합니다.</p></div><a class="button" href="/cmpmyi/admin/agent" target="_blank" rel="noopener">POS Agent 관리</a></div></div><div class="note">현재 PowerShell 위치가 <span class="tech">C:\\Users\\...</span>처럼 설치 파일이 없는 폴더라면 <span class="tech">-File .\\install-pos-agent.ps1</span> 명령은 실패합니다. 기본 설치는 명령어 대신 <strong>원클릭 설치 (.cmd)</strong>를 사용하세요. <strong>0x80041318 / 작업 XML 범위 오류가 반복되면 호환 설치 · XML 오류용 (.cmd)</strong>을 사용하면 작업 스케줄러를 우회합니다. <strong>0x80041318 / 작업 XML 범위 오류는 최신 설치기가 1분 재시작 간격과 호환 설정으로 자동 보정합니다.</strong> 같은 오류가 보인 기존 설치 창은 닫고 원클릭 설치 파일을 새로 내려받아 다시 실행하세요. 완전 제거는 CMPMYI POS Agent 관리 화면의 원클릭 삭제(remove-pos-agent.cmd)를 사용합니다.${agentOnline?'':' 현재 Agent 상태: '+esc(state.localAgentError||'')+'.'}</div><div class="actions"><a class="button" href="${POS_AGENT_FILES.guide}" target="_blank" rel="noopener">전체 Agent 안내</a></div></div></details>`;
    if(SLUG==='bbqcg'&&!IS_PORTFOLIO)mountBbqPosTabs();
    const refresh=$('refreshPosAgent');if(refresh)refresh.onclick=()=>posPanel();
    document.querySelectorAll('[data-pos-target]').forEach(button=>button.onclick=async()=>{
      button.disabled=true;const original=button.textContent;button.textContent='전환 중';
      try{
        const result=await posAgent('/v1/focus',{method:'POST',timeoutMs:8000,body:JSON.stringify({target:button.dataset.posTarget})});
        setState(result.started?'Windows 프로그램 실행 · 전환 완료':'Windows 프로그램 전환 완료','live');
        setTimeout(()=>posPanel(),350);
      }catch(e){$('pageCopy').textContent='Windows 프로그램 전환 실패 · '+posErrorText(e.message)+' ('+e.message+')';setState('웹 사용 가능 · Agent 확인 필요','warn');button.disabled=false;button.textContent=original}
    });
    setState(agentOnline?'웹 사용 가능 · Agent 연결':'웹 사용 가능 · Agent 선택사항','live');
  }
  // 한 화면의 구역을 위쪽 세부 탭으로 나눈다. 누르면 그 구역만 보인다. 고른 탭은 다시 그려도 유지된다.
  function mountPanelTabs(options,{key,label,attr='data-panel-tab'}){
    const root=$('mainPanel'),panes=options.map(([id,name,selector])=>({id,name,nodes:[...root.querySelectorAll(selector)]})).filter(p=>p.nodes.length);
    if(panes.length<2)return;
    const nav=document.createElement('nav');nav.className='bbq-pos-subtabs cct-tabs';nav.setAttribute('role','tablist');nav.setAttribute('aria-label',label);
    const show=id=>{state[key]=id;for(const p of panes)for(const n of p.nodes)n.hidden=p.id!==id;for(const b of nav.children){const on=b.getAttribute(attr)===id;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1}};
    for(const p of panes){for(const n of p.nodes)if(n.tagName==='DETAILS'&&!n.classList.contains('publishing-formats'))n.open=true;const b=document.createElement('button');b.type='button';b.setAttribute('role','tab');b.setAttribute(attr,p.id);b.textContent=p.name;b.onclick=()=>show(p.id);nav.append(b)}
    nav.onkeydown=e=>{const list=[...nav.children].filter(b=>b.offsetParent),i=list.indexOf(document.activeElement);if(i<0||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const n=list[(i+(e.key==='ArrowRight'?1:-1)+list.length)%list.length];n.focus();n.click()};
    root.prepend(nav);show(panes.some(p=>p.id===state[key])?state[key]:panes[0].id);
  }
  async function posPanel(){
    setState('POS 통합화면 확인 중');
    if(SLUG==='bbqcg'&&!IS_PORTFOLIO){
      // Draw the local store's selected workspace immediately. Optional Windows
      // Agent probing must never hold up the left-navigation content switch.
      renderPosConsole();
      await probePosAgent();
      if(section==='pos')renderPosConsole();
      return;
    }
    await probePosAgent();
    renderPosConsole();
  }
  // Order/channel data for the POS console loads in the background so the
  // console (and Windows switching) never waits on, or breaks because of, it.
  async function loadPosLiveData(){
    if(section==='mobile')state.mobileRefreshing=true;
    if(state.posLiveLoading)return;state.posLiveLoading=true;
    const previousNew=new Set((state.posLive?.newIds)||[]);const firstLoad=!state.posLive?.loaded;
    try{
      const [connector,delivery,sms]=await Promise.allSettled([
        control('/api/marketing/connectors/status?store='+encodeURIComponent(STORE_ID)),
        optionalRpc('store_delivery_platform_admin_snapshot',{p_slug:SLUG,p_days:7}),
        optionalWorkspace('/v1/store-sms/orders')
      ]);
      if(connector.status==='fulfilled')state.connector=connector.value||{connectors:[]};
      if(delivery.status==='fulfilled')state.delivery=delivery.value||{};
      if(sms.status==='fulfilled')state.smsOrders=sms.value;
      if(section==='mobile')await loadPayments();
      const live={loaded:true,connectorOk:connector.status==='fulfilled',deliveryOk:delivery.status==='fulfilled'&&Boolean(delivery.value),smsOk:sms.status==='fulfilled'&&Boolean(sms.value),newOrderAlert:0,newIds:[]};
      state.posLive=live;
      const newIds=posOrderView().orders.filter(o=>o.status==='new').map(o=>o.id);
      live.newIds=newIds;
      live.newOrderAlert=firstLoad?0:newIds.filter(id=>!previousNew.has(id)).length;
    }finally{state.posLiveLoading=false}
    if(section==='pos'&&state.localAgentProbed)renderPosConsole();
    if(section==='mobile'){state.mobileRefreshing=false;state.mobileUpdatedAt=Date.now();mobilePanel()}
  }
  function startPosLiveRefresh(){
    if(state.posLiveTimer)return;
    state.posLiveTimer=setInterval(()=>{if(document.visibilityState==='visible')loadPosLiveData().catch(()=>{})},60000);
  }
  function operationalStatus(){const channels=Array.isArray(state.menu?.channels)?state.menu.channels:[];const external=channels.filter(x=>x.provider!=='store');const connected=external.filter(x=>['active','ready'].includes(x.connection_status)).length;const menus=Array.isArray(state.menu?.menu)?state.menu.menu:[];let priceDifferences=0;for(const item of menus){const prices=[item.base_price,...(Array.isArray(item.listings)?item.listings.map(row=>row.price):[])].filter(v=>v!=null).map(Number);if(new Set(prices).size>1)priceDifferences+=1}const platformListings=Number(state.menu?.summary?.platform_listing_count||0);const sourceKinds=[...new Set(external.map(x=>x.source_kind).filter(x=>x&&x!=='not_connected'))];const official=external.filter(x=>['active','ready'].includes(x.connection_status)&&['official_api','partner_import'].includes(x.source_kind)).length;const writeReady=external.filter(x=>['active','ready'].includes(x.connection_status)&&x.source_kind==='official_api').length;return{external,connected,menuCount:Number(state.menu?.summary?.canonical_menu_count||menus.length||0),priceDifferences,platformListings,sources:sourceKinds.map(sourceLabel).join(' · ')||'미연결',official,writeReady}}
  function providerWriteReady(provider){const row=(Array.isArray(state.menu?.channels)?state.menu.channels:[]).find(x=>x.provider===provider);return Boolean(row&&['active','ready'].includes(row.connection_status)&&row.source_kind==='official_api')}
  function deliveryMenuReadiness(){const ops=operationalStatus();const mappedProviders=[...new Set(menuItems().filter(x=>x.externalItemRef&&x.provider!=='store').map(x=>x.provider))];const writableProviders=mappedProviders.filter(providerWriteReady);let level='ready',title='통합 메뉴 변경 준비 완료',message='연결된 플랫폼에 실제 메뉴 변경을 실행할 수 있습니다.';if(!ops.menuCount){level='blocked';title='기준메뉴 원장 없음';message='검증된 메뉴 원장을 먼저 등록해야 합니다.'}else if(!mappedProviders.length){level='blocked';title='플랫폼 메뉴 매핑 없음';message='기준메뉴와 배달플랫폼 메뉴를 먼저 연결해야 합니다.'}else if(!writableProviders.length){level='blocked';title='실제 쓰기 연결 0개';message='메뉴 원장은 있어도 공식 쓰기 연결 전에는 배달앱 변경을 실행하지 않습니다.'}else if(writableProviders.length<mappedProviders.length){level='partial';title='일부 플랫폼만 실행 가능';message='공식 쓰기 연결이 완료된 플랫폼만 선택해 변경할 수 있습니다.'}return{...ops,mappedProviders,writableProviders,level,title,message}}
  function optionSummary(value){if(Array.isArray(value))return value.length?value.length+'개 옵션':'—';if(value&&typeof value==='object')return Object.keys(value).length?Object.keys(value).length+'개 옵션':'—';return value?String(value):'—'}
  function menuItems(){const canonical=Array.isArray(state.menu?.menu)?state.menu.menu:[];return canonical.flatMap(item=>{const listings=Array.isArray(item.listings)?item.listings:[];if(!listings.length)return[{name:item.name,category:item.category,provider:'store',menuItemId:item.id||'',externalItemRef:'',salePriceKrw:item.base_price,availability:item.availability,optionSummary:optionSummary(item.options)}];return listings.map(row=>({name:row.name||item.name,canonicalName:item.name,category:item.category,provider:row.provider||'store',menuItemId:item.id||'',externalItemRef:row.external_item_ref||'',salePriceKrw:row.price??item.base_price,availability:row.availability||item.availability,optionSummary:optionSummary(row.options||item.options)}))})}
  function menuMismatches(items){const groups=new Map();for(const item of items){const key=item.canonicalName||item.name;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item)}const out=[];for(const [name,rows] of groups){const prices=new Set(rows.map(x=>Number(x.salePriceKrw)).filter(Number.isFinite));const availability=new Set(rows.map(x=>String(x.availability||'')));if(prices.size>1||availability.size>1)out.push({name,priceMismatch:prices.size>1,availabilityMismatch:availability.size>1})}return out}
  function platformImportPanel(selected=''){const options=PLATFORM_ORDER.filter(p=>!['daangn','naver_order'].includes(p)).map(p=>`<option value="${p}" ${p===selected?'selected':''}>${esc(providerLabel(p))}</option>`).join('');return `<section class="site-lifecycle"><h2>배달앱 메뉴 스냅샷 등록</h2><p class="panel-lead">${esc(STORE_NAME)}에서 직접 확인한 배달앱 메뉴만 등록합니다. 이미지·가격·주문 링크는 검증된 값만 고객페이지와 운영 원장에 반영됩니다.</p><form id="platformMenuForm"><div class="site-grid"><label class="site-field"><strong>배달앱</strong><select name="provider">${options}</select></label><label class="site-field"><strong>매장 주문 URL</strong><input name="store_order_url" type="url" placeholder="https://..."></label><label class="site-field"><strong>확인한 원본 URL</strong><input name="source_url" type="url" placeholder="https://..."></label><label class="site-field"><strong>앱의 매장명</strong><input name="platform_store_name" placeholder="${esc(STORE_NAME)}"></label><label class="site-field site-wide"><strong>메뉴 JSON</strong><textarea name="items_json" rows="8" placeholder='[{"name":"메뉴명","price":15900,"image_url":"https://...","order_url":"https://..."}]'></textarea></label></div><div class="actions"><button class="button primary" type="submit">검증 스냅샷 등록</button></div></form></section>`}
  function bindPlatformImport(){const form=$('platformMenuForm');if(!form)return;form.onsubmit=async ev=>{ev.preventDefault();const v=Object.fromEntries(new FormData(ev.currentTarget).entries());let items;try{items=JSON.parse(String(v.items_json||'[]'))}catch{setState('JSON 확인 필요','warn');$('pageCopy').textContent='메뉴 JSON 형식을 확인해 주세요.';return}if(!Array.isArray(items)){setState('JSON 확인 필요','warn');return}setState('배달앱 메뉴 등록 중');try{await rpc('import_store_platform_menu_snapshot',{p_slug:workspaceSlug,p_provider:v.provider,p_items:items,p_store_order_url:v.store_order_url||null,p_source_url:v.source_url||null,p_platform_store_name:v.platform_store_name||null});await loadData();setState('배달앱 메뉴 반영 완료','live')}catch(err){$('pageCopy').textContent=err.message;setState('등록 실패','warn')}}}
  function summary(){
    const s=state.snapshot||{},m=s.metrics||{},o=s.orders||{},menu=state.menu?.summary||{};
    const cards=$('summaryCards');cards.classList.toggle('overview-status',section==='overview');
    if(section==='overview'){
      const ops=operationalStatus();
      cards.innerHTML=[card('배달플랫폼 연결',`${ops.connected} / ${ops.external.length}`,'현재 운영 가능'),card('기준메뉴',num(ops.menuCount),'EKODI 기준정보'),card('가격차이',num(ops.priceDifferences),'채널별 판매가 비교'),card('플랫폼 등록상태',num(ops.platformListings),'등록 메뉴 항목'),card('데이터 출처',ops.sources,'검증된 원천만 사용'),card('공식연결 상태',`${ops.official} / ${ops.external.length}`,'공식 API · 파트너')].join('');return;
    }
    cards.innerHTML=[card('오늘 매출',won(m.sales),'완료 주문 집계'),card('오늘 주문',num(o.count),'개인정보 미노출'),card('재방문율',m.repeatRate==null?'—':`${m.repeatRate}%`,'목표 '+(m.targetRepeatRate??45)+'%'),card('메뉴 원장',num(menu.canonical_menu_count||0),`연결 ${connectedCount()}개`)].join('');
  }
  function bbqOverview(){
    const m=state.snapshot?.metrics||{},o=state.snapshot?.orders||{},menu=Array.isArray(state.menu?.menu)?state.menu.menu:[];
    const shown=menu.filter(x=>x.availability==='available').length,sms=(state.smsOrders?.orders||[]).filter(x=>x.status==='customer_confirmed').length;
    const go=[['orders','주문 현황','오늘 주문과 문자주문 접수'],['staff','직원 · 급여','근무시간, 월급, 계약서, 출퇴근 QR'],['marketing','이번 주 홍보','홍보글 확인하고 승인'],['menu','메뉴 · 가격','홈페이지에 보일 메뉴 고르기']].filter(([k])=>canSection(k));
    $('mainPanel').innerHTML=`<div class="mini-grid"><div class="mini"><small>오늘 주문</small><strong>${num(o.count)}건</strong></div><div class="mini"><small>오늘 매출</small><strong>${won(m.sales)}</strong></div><div class="mini"><small>접수할 문자주문</small><strong>${num(sms)}건</strong></div><div class="mini"><small>홈페이지 메뉴</small><strong>${num(shown)}개</strong></div></div><div class="service-list bbq-home-links"><a class="service-row" href="/bbqcg/orders"><div><strong>테이블 QR 주문 접수</strong><p>손님이 보낸 주문, 자리 이동, 결제확인</p></div><span class="tag live">열기</span></a>${go.map(([k,t,d])=>`<a class="service-row" href="${ADMIN_BASE}/${k}"><div><strong>${esc(t)}</strong><p>${esc(d)}</p></div><span class="tag live">열기</span></a>`).join('')}</div><div class="note">주문과 매출은 에코디에 기록된 것만 셉니다. 배달앱과 매장 POS 매출은 아직 연결되지 않아 포함되지 않습니다.</div>`;
  }
  // 배달앱: 매장 주문 주소를 등록하면 고객 홈페이지 주문 버튼이 된다. 앱 안의 주문·정산은 공식 연결 전이라 표시하지 않는다.
  const BBQ_APPS=[['baemin','배달의민족'],['coupang_eats','쿠팡이츠'],['yogiyo','요기요'],['ddangyo','땡겨요'],['mukkebi','먹깨비'],['daangn','당근 주문'],['naver_order','네이버 주문']];
  async function savePublicInfo(patch){
    const d=state.site||await rpc('store_user_site_admin_snapshot_v3',{p_slug:workspaceSlug});
    const url=k=>String((d.delivery_channels||[]).find(x=>x.provider===k)?.public_order_url||'');
    const v={address:d.public_address||'',phone:d.public_phone||'',...Object.fromEntries(BBQ_APPS.map(([k])=>[k,url(k)])),...patch};
    state.site=await rpc('update_storefront_public_settings_v3',{p_slug:workspaceSlug,p_public_address:v.address,p_public_phone:v.phone,...Object.fromEntries(BBQ_APPS.map(([k])=>['p_'+k+'_url',v[k]]))});
  }
  async function bbqDeliveryPanel(){
    if(!canSection('site')){$('mainPanel').innerHTML='<div class="empty"><strong>배달앱 주소는 매장 관리자가 등록합니다.</strong></div>';return}
    try{state.site=await rpc('store_user_site_admin_snapshot_v3',{p_slug:workspaceSlug})}catch(e){$('mainPanel').innerHTML=`<div class="empty"><strong>배달앱 정보를 불러오지 못했습니다.</strong>${esc(e.message)}</div>`;return}
    const url=k=>String((state.site.delivery_channels||[]).find(x=>x.provider===k)?.public_order_url||'');
    $('mainPanel').innerHTML=`<form id="bbqApps"><p class="panel-lead">각 앱에서 우리 매장 화면의 「공유」 주소를 붙여 넣으면 홈페이지에 주문 버튼이 생깁니다. 비워 두면 버튼이 나오지 않습니다.</p><div class="site-grid">${BBQ_APPS.map(([k,n])=>`<label class="site-field"><strong>${esc(n)} ${url(k)?'<span class="tag live">홈페이지 표시 중</span>':'<span class="tag">미등록</span>'}</strong><input name="${k}" type="url" pattern="https://.*" value="${esc(url(k))}" placeholder="https://"></label>`).join('')}</div><div class="actions"><button class="button primary" type="submit">저장</button><a class="button" href="/bbqcg#order" target="_blank" rel="noopener">홈페이지에서 확인</a></div></form><div class="note">앱 안의 주문·정산·리뷰를 자동으로 가져오려면 각 배달앱의 공식 연동 승인이 필요합니다. 지금은 각 앱의 사장님 화면에서 확인하세요.</div>`;
    $('bbqApps').onsubmit=async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button'),v=Object.fromEntries([...new FormData(e.currentTarget)].map(([k,x])=>[k,String(x).trim()]));b.disabled=true;setState('배달앱 주소 저장 중');try{await savePublicInfo(v);await bbqDeliveryPanel();setState('저장 완료 · 홈페이지에 반영','live')}catch(err){b.disabled=false;setState('저장 실패: '+String(err.message).slice(0,80),'warn');window.alert('저장하지 못했습니다. 주소가 https:// 로 시작하는지 확인해 주세요.')}};
  }
  function bbqSitePanel(){
    const d=state.site||{};
    $('mainPanel').innerHTML=`<form id="bbqInfo"><p class="panel-lead">홈페이지 「매장 안내」에 보이는 주소와 전화번호입니다.</p><div class="site-grid"><label class="site-field site-wide"><strong>매장 주소</strong><input name="address" required maxlength="200" value="${esc(d.public_address||'')}"></label><label class="site-field"><strong>전화번호</strong><input name="phone" required maxlength="30" value="${esc(d.public_phone||'')}"></label></div><div class="actions"><button class="button primary" type="submit">저장</button><a class="button" href="/bbqcg" target="_blank" rel="noopener">홈페이지 열기</a></div></form><div class="note">맨 위 머리글과 맨 아래 바닥글의 전화번호·주소는 디자인에 고정되어 있어 여기서 바뀌지 않습니다. 번호가 바뀌면 에코디에 알려 주세요.</div>`;
    $('bbqInfo').onsubmit=async e=>{e.preventDefault();const b=e.currentTarget.querySelector('button'),v=Object.fromEntries(new FormData(e.currentTarget));b.disabled=true;setState('매장 정보 저장 중');try{await savePublicInfo(v);bbqSitePanel();setState('저장 완료 · 홈페이지에 반영','live')}catch(err){b.disabled=false;setState('저장 실패','warn');window.alert('저장하지 못했습니다. '+String(err.message).slice(0,120))}};
    setState('매장 정보','live');
  }
  function overview(){
    if(BBQCG)return bbqOverview();
    const s=state.snapshot||{},m=s.metrics||{},o=s.orders||{},mk=s.marketing||{},ops=operationalStatus();
    const channels=Object.entries(o.channels||{}).map(([name,v])=>`<div class="service-row"><div><strong>${esc(name)}</strong><p>주문 ${num(v.orders)}건 · 매출 ${won(v.sales)}</p></div><span class="tag live">집계</span></div>`).join('');
    const platformRows=ops.external.map(c=>{const live=['active','ready'].includes(c.connection_status);const official=live&&['official_api','partner_import'].includes(c.source_kind);return `<div class="service-row"><div><strong>${esc(c.display_name||c.provider)}</strong><p>플랫폼 등록 ${esc(c.platform_store_name||'확인 전')} · <span class="ops-source">데이터 출처 ${esc(sourceLabel(c.source_kind))}</span></p></div><span class="tag ${official?'live':live?'warn':'bad'}">${official?'공식 연결':live?'연결됨':'연결 필요'}</span></div>`}).join('');
    $('mainPanel').innerHTML=`<div class="split"><section><h2>오늘 운영 신호</h2><p class="panel-lead">실제 원장에서 집계한 값만 표시합니다. 없는 값은 만들어내지 않습니다.</p><div class="mini-grid"><div class="mini"><small>신규 고객</small><strong>${num(m.newCustomers)}</strong></div><div class="mini"><small>평균 주문금액</small><strong>${won(o.averageTicket)}</strong></div><div class="mini"><small>미응답 리뷰</small><strong>${num(mk.unansweredReviews)}</strong></div><div class="mini"><small>승인 필요</small><strong>${num(m.pendingApprovals)}</strong></div></div><div class="note">고객 이름·전화번호·주문 상세 원문은 이 화면에 노출하지 않습니다.</div></section><section><h2>오늘 주문 채널</h2><div class="service-list">${channels||'<div class="empty"><strong>채널 주문 없음</strong>오늘 완료 주문이 없거나 주문 원장이 아직 연결되지 않았습니다.</div>'}</div></section></div><section style="margin-top:16px"><h2>배달플랫폼 · 메뉴 운영상태</h2><p class="panel-lead">배달플랫폼 연결, 기준메뉴, 가격차이, 플랫폼 등록상태, 데이터 출처, 공식연결 상태를 한 화면에서 확인합니다.</p><div class="ops-status-list">${platformRows||'<div class="empty"><strong>배달플랫폼 연결정보가 없습니다.</strong>연결관리에서 공식 API·파트너·검증파일 경로를 등록하면 여기에 표시됩니다.</div>'}</div></section>`;
  }
  function deliveryPanel(){
    if(BBQCG)return bbqDeliveryPanel();
    const d=state.delivery||{},selected=deliveryProvider(),days=deliveryWindow();
    const allOrders=Array.isArray(d.orders)?d.orders:[],allReviews=Array.isArray(d.reviews)?d.reviews:[],allSettlements=Array.isArray(d.settlements)?d.settlements:[];
    const orders=selected==='all'?allOrders:allOrders.filter(x=>x.provider===selected),reviews=selected==='all'?allReviews:allReviews.filter(x=>x.provider===selected),settlements=selected==='all'?allSettlements:allSettlements.filter(x=>x.provider===selected);
    const channels=PLATFORM_ORDER.map(provider=>{const source=(Array.isArray(state.menu?.channels)?state.menu.channels:[]).find(x=>x.provider===provider)||{};const rollup=(Array.isArray(d.channels)?d.channels:[]).find(x=>x.provider===provider)||{};const menuCount=menuItems().filter(x=>x.provider===provider).length;return{provider,...source,...rollup,menuCount}});
    const filteredMenu=menuItems().filter(x=>selected==='all'||x.provider===selected);
    const menuOps=selected==='all'?'':filteredMenu.filter(x=>x.externalItemRef).map(x=>`<div class="service-row" data-menu-ref="${esc(x.externalItemRef)}" data-menu-provider="${esc(x.provider)}"><div><strong>${esc(x.name)}</strong><p>${won(x.salePriceKrw)} · ${esc(x.availability||'available')}</p></div><div class="order-actions"><input data-menu-price type="number" min="0" step="100" value="${esc(x.salePriceKrw??'')}" aria-label="판매가"><button data-menu-action="price" type="button">가격변경</button><button data-menu-action="available" type="button">판매</button><button data-menu-action="sold_out" type="button">품절</button></div></div>`).join('');
    const menuOpsPanel=selected==='all'?'':`<div class="commerce-block" style="margin-top:10px"><h3>${esc(providerLabel(selected))} 메뉴 변경 요청</h3><p class="panel-lead">가격·판매상태 변경은 사람 승인 기록과 공식 쓰기 어댑터를 거칩니다.</p><div class="service-list">${menuOps||'<div class="empty"><strong>변경 가능한 플랫폼 메뉴가 없습니다.</strong>먼저 검증된 메뉴 스냅샷을 연결해 주세요.</div>'}</div></div>`;
    const totalOrders=selected==='all'?Number(d.summary?.orders||0):orders.length;
    const gross=selected==='all'?Number(d.summary?.gross_sales||0):orders.filter(x=>x.status==='completed').reduce((a,x)=>a+Number(x.total||0),0);
    const net=selected==='all'?Number(d.summary?.net_receivable||0):orders.filter(x=>x.status==='completed').reduce((a,x)=>a+Number(x.net_receivable||0),0);
    const unanswered=selected==='all'?Number(d.summary?.unanswered_reviews||0):reviews.filter(x=>['unanswered','draft','failed'].includes(x.reply_status)).length;
    const ratings=reviews.map(x=>Number(x.rating)).filter(Number.isFinite),avg=selected==='all'?d.summary?.avg_rating:(ratings.length?ratings.reduce((a,b)=>a+b,0)/ratings.length:null);
    $('summaryCards').innerHTML=[card(`${days}일 주문`,num(totalOrders),selected==='all'?'전체 플랫폼':providerLabel(selected)),card(`${days}일 매출`,won(gross),'완료 주문'),card('정산 예상',won(net),'플랫폼 수수료 반영값'),card('미응답 리뷰',num(unanswered),avg==null?'평점 데이터 없음':`평균 ${Number(avg).toFixed(1)}점`)].join('');
    const tabs=[['all','전체'],...PLATFORM_ORDER.map(p=>[p,providerLabel(p)])].map(([p,label])=>`<a class="platform-tab ${p===selected?'active':''}" href="${esc(deliveryHref(p,days))}">${esc(label)}</a>`).join('');
    const platformCards=channels.filter(x=>selected==='all'||x.provider===selected).map(c=>{const live=['ready','active'].includes(c.connection_status);return `<article class="platform-card"><small>${esc(sourceLabel(c.source_kind))}</small><strong>${esc(providerLabel(c.provider))}</strong><span>${esc(c.platform_store_name||STORE_NAME)} · 메뉴 ${num(c.menuCount)}개</span><span>주문 ${num(c.orders||0)}건 · 매출 ${won(c.sales||0)}</span><div class="data-quality">${statusTag(c.connection_status||'partner_required')}${c.last_synced_at?`<span>동기화 ${esc(new Date(c.last_synced_at).toLocaleString('ko-KR'))}</span>`:''}</div></article>`}).join('');
    const orderRows=orders.map(o=>`<tr><td>${esc(providerLabel(o.provider))}</td><td>${esc(o.order_no||'—')}</td><td>${esc(o.status||'—')}</td><td>${esc(itemSummary(o.items))}</td><td>${won(o.total)}</td><td>${won(o.net_receivable)}</td><td>${o.ordered_at?esc(new Date(o.ordered_at).toLocaleString('ko-KR')):'—'}</td><td><div class="order-actions" data-order="${esc(o.id)}"><button data-order-action="accept">접수</button><button data-order-action="ready">준비완료</button><button data-order-action="complete">완료</button><button class="danger" data-order-action="cancel">취소</button>${o.order_url?`<a class="button" href="${esc(o.order_url)}" target="_blank" rel="noopener">앱</a>`:''}</div></td></tr>`).join('');
    const settlementRows=settlements.map(x=>`<tr><td>${esc(providerLabel(x.provider))}</td><td>${esc(String(x.period_start||'—'))} ~ ${esc(String(x.period_end||'—'))}</td><td>${won(x.gross_sales)}</td><td>${won(Number(x.platform_fees||0)+Number(x.delivery_fees||0))}</td><td>${won(x.net_settlement)}</td><td>${x.paid_at?'지급완료':'정산대기'}</td></tr>`).join('');
    const reviewCards=reviews.map(r=>`<article class="review-card" data-review="${esc(r.id)}"><div class="review-head"><strong>${esc(providerLabel(r.provider))} · ${esc(r.author_alias||'고객')} · ★ ${esc(r.rating??'—')}</strong>${statusTag(r.reply_status==='published'?'active':r.reply_status==='queued'?'ready':r.reply_status==='draft'?'partner_required':'setup_required')}</div><p>${esc(r.body||'리뷰 내용 없음')}</p><div class="review-reply"><textarea data-review-draft placeholder="답글 초안">${esc(r.reply_draft||r.reply_body||'')}</textarea><div class="review-actions"><button class="button" data-review-action="draft" type="button">초안 저장</button><button class="button primary" data-review-action="queue" type="button">검토 후 게시 대기</button>${r.url?`<a class="button" href="${esc(r.url)}" target="_blank" rel="noopener">원문</a>`:''}</div></div></article>`).join('');
    const top=(Array.isArray(d.channels)?d.channels:[]).slice().sort((a,b)=>Number(b.sales||0)-Number(a.sales||0))[0];const disconnected=channels.filter(c=>!['ready','active'].includes(c.connection_status)).length;const pendingEvidence=Number(state.commerce?.evidence?.pending||0);
    const insights=[top&&Number(top.sales||0)>0?`<div class="insight"><strong>매출 선두 채널</strong>${esc(providerLabel(top.provider))} ${won(top.sales)} · 실제 집계 기준입니다.</div>`:'',unanswered>0?`<div class="insight"><strong>리뷰 대응 필요</strong>미응답·초안·실패 상태 ${num(unanswered)}건을 우선 확인하세요.</div>`:'',disconnected?`<div class="insight"><strong>연결 점검</strong>공식 연결이 아직 준비되지 않은 플랫폼 ${num(disconnected)}개가 있습니다.</div>`:'',pendingEvidence?`<div class="insight"><strong>검증 대기</strong>커머스 증거 ${num(pendingEvidence)}건이 검증 대기 중입니다.</div>`:''].filter(Boolean).join('')||'<div class="insight"><strong>EKODI 운영 신호</strong>현재 확인된 실제 데이터에서 긴급 조치 신호가 없습니다.</div>';
    $('mainPanel').innerHTML=`<div class="commerce-toolbar"><div><h2>배달플랫폼 통합 운영실</h2><p class="panel-lead">매장·메뉴·주문·매출·정산·리뷰를 플랫폼별로 한 화면에서 관리합니다. 외부 앱 변경은 승인된 공식 어댑터가 있을 때만 실행됩니다.</p></div><label>조회기간 <select id="deliveryDays"><option value="7" ${days===7?'selected':''}>7일</option><option value="30" ${days===30?'selected':''}>30일</option><option value="90" ${days===90?'selected':''}>90일</option></select></label></div><nav class="platform-tabs">${tabs}</nav><div class="platform-grid">${platformCards}</div><div class="actions"><a class="button" href="${STORE_BASE}/admin/site">매장·주문 링크 관리</a><a class="button" href="${STORE_BASE}/admin/connections">연결 상태 관리</a>${selected!=='all'?`<button class="button primary" id="platformSync" type="button">${esc(providerLabel(selected))} 동기화 요청</button>`:''}</div><div class="commerce-columns"><section class="commerce-block"><h3>EKODI 운영 인사이트</h3><div class="insight-list">${insights}</div></section><section class="commerce-block"><h3>데이터 신뢰도</h3><div class="data-quality"><span>검증 완료 ${num(state.commerce?.evidence?.verified||0)}</span><span>검증 대기 ${num(pendingEvidence)}</span><span>최근 증거 ${state.commerce?.evidence?.latest_at?esc(new Date(state.commerce.evidence.latest_at).toLocaleString('ko-KR')):'없음'}</span></div><div class="note">확인되지 않은 메뉴·가격·매출·리뷰는 추정해서 채우지 않습니다.</div></section></div><section class="site-lifecycle"><h2>플랫폼 메뉴 · 가격</h2>${filteredMenu.length?`<div class="table-wrap"><table><thead><tr><th>메뉴</th><th>분류</th><th>플랫폼</th><th>판매가</th><th>상태</th><th>옵션</th></tr></thead><tbody>${filteredMenu.map(x=>`<tr><td>${esc(x.name)}</td><td>${esc(x.category||'—')}</td><td>${esc(providerLabel(x.provider))}</td><td>${won(x.salePriceKrw)}</td><td>${statusTag(x.availability==='available'?'active':x.availability)}</td><td>${esc(x.optionSummary||'—')}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty"><strong>검증된 플랫폼 메뉴가 아직 없습니다.</strong>아래에서 실제 배달앱에서 확인한 스냅샷을 등록할 수 있습니다.</div>'}${menuOpsPanel}${platformImportPanel(selected==='all'?'':selected)}</section><section class="site-lifecycle"><h2>주문 · 배달내역</h2>${orderRows?`<div class="table-wrap"><table><thead><tr><th>플랫폼</th><th>주문번호</th><th>상태</th><th>메뉴</th><th>결제액</th><th>정산예상</th><th>주문시각</th><th>관리</th></tr></thead><tbody>${orderRows}</tbody></table></div>`:'<div class="empty"><strong>조회 기간의 플랫폼 주문이 없습니다.</strong>공식 API 또는 승인된 Bridge가 주문 원장을 채우면 여기에 표시됩니다.</div>'}<div class="note">접수·준비완료·완료·취소 버튼은 승인된 작업을 대기열에 넣습니다. 공식 플랫폼 어댑터가 없으면 실제 앱 상태를 바꾸지 않습니다.</div></section><section class="site-lifecycle"><h2>매출 · 정산</h2>${settlementRows?`<div class="table-wrap"><table><thead><tr><th>플랫폼</th><th>기간</th><th>총매출</th><th>수수료·배달비</th><th>순정산</th><th>상태</th></tr></thead><tbody>${settlementRows}</tbody></table></div>`:'<div class="empty"><strong>정산 원장이 아직 없습니다.</strong>플랫폼 정산 자료가 연결되면 총매출·수수료·순정산을 함께 확인할 수 있습니다.</div>'}</section><section class="site-lifecycle"><h2>리뷰 · 답글</h2><div class="review-list">${reviewCards||'<div class="empty"><strong>수집된 리뷰가 없습니다.</strong>공식 리뷰 원장이 연결되면 플랫폼별 리뷰와 답글 상태가 표시됩니다.</div>'}</div><div class="note">답글은 초안 저장과 게시 대기를 구분합니다. 게시 대기는 사람의 명시적 승인 기록이며, 실제 게시 성공은 플랫폼 실행 결과가 확인된 뒤에만 완료로 표시합니다.</div></section>`;
    bindPlatformImport();
    const daysSelect=$('deliveryDays');if(daysSelect)daysSelect.onchange=()=>location.assign(embedHref(deliveryHref(selected,Number(daysSelect.value))));
    const sync=$('platformSync');if(sync)sync.onclick=async()=>{sync.disabled=true;try{const result=await rpc('store_platform_sync_queue',{p_slug:SLUG,p_provider:selected});setState(result.status==='needs_connection'?'동기화 요청 저장 · 공식 연결 필요':'동기화 요청 대기열 등록',result.status==='needs_connection'?'warn':'live')}catch(e){$('pageCopy').textContent=e.message;setState('동기화 요청 실패','warn')}finally{sync.disabled=false}};
    document.querySelectorAll('[data-order-action]').forEach(button=>button.onclick=async()=>{const parent=button.closest('[data-order]');button.disabled=true;try{const result=await rpc('store_platform_order_queue_action',{p_slug:SLUG,p_order_id:parent.dataset.order,p_action:button.dataset.orderAction});setState(result.status==='needs_connection'?'주문 변경 저장 · 공식 연결 필요':'주문 변경 요청 대기열 등록',result.status==='needs_connection'?'warn':'live')}catch(e){$('pageCopy').textContent=e.message;setState('주문 요청 실패','warn')}finally{button.disabled=false}});
    document.querySelectorAll('[data-menu-action]').forEach(button=>button.onclick=async()=>{const row=button.closest('[data-menu-ref]'),action=button.dataset.menuAction,value=action==='price'?row.querySelector('[data-menu-price]')?.value:null;if(action==='price'&&!/^\d+$/.test(String(value||''))){setState('판매가 확인 필요','warn');return}button.disabled=true;try{const result=await rpc('store_platform_menu_queue_action',{p_slug:SLUG,p_provider:row.dataset.menuProvider,p_external_item_ref:row.dataset.menuRef,p_action:action,p_value:value});setState(result.status==='needs_connection'?'메뉴 변경 저장 · 공식 쓰기 연결 필요':'메뉴 변경 요청 대기열 등록',result.status==='needs_connection'?'warn':'live')}catch(e){$('pageCopy').textContent=e.message;setState('메뉴 변경 요청 실패','warn')}finally{button.disabled=false}});
    document.querySelectorAll('[data-review-action]').forEach(button=>button.onclick=async()=>{const row=button.closest('[data-review]'),draft=row.querySelector('[data-review-draft]').value;button.disabled=true;try{if(button.dataset.reviewAction==='draft')await rpc('store_platform_review_save_draft',{p_slug:SLUG,p_review_id:row.dataset.review,p_draft:draft});else await rpc('store_platform_review_queue_reply',{p_slug:SLUG,p_review_id:row.dataset.review,p_reply:draft});await loadData();setState(button.dataset.reviewAction==='draft'?'답글 초안 저장 완료':'답글 게시 대기 등록','live')}catch(e){$('pageCopy').textContent=e.message;setState('리뷰 처리 실패','warn')}finally{button.disabled=false}});
  }

  // BBQ only: store-owner approval must precede public QR menu visibility.
  // This form never enables checkout, orders, notifications or payment.
  function bbqQrOwnerMenuPanel(){
    if(SLUG!=='bbqcg')return '';
    const own=Array.isArray(state.menu?.menu)?state.menu.menu:[];
    const drafts=own.filter(item=>item.source_basis==='pending').length;
    const declared=own.length-drafts;
    const canApprove=canSection('menu')&&canSection('members')&&roleCapabilities(state.role).includes('*');
    const form=canApprove?
      '<form id="bbqQrOwnerMenuForm" autocomplete="off"><div class="site-grid">'
      +'<label class="site-field"><strong>판매 메뉴명</strong><input name="name" minlength="2" maxlength="100" placeholder="매장 판매 메뉴명" required></label>'
      +'<label class="site-field"><strong>분류</strong><input name="category" maxlength="60" placeholder="예: 치킨"></label>'
      +'<label class="site-field"><strong>판매가격(원)</strong><input name="price" type="number" min="1" max="500000" step="1" placeholder="매장 실제 판매가격"></label>'
      +'<label class="site-field"><strong>메뉴·가격 출처 URL</strong><input name="source_url" type="url" maxlength="1000" pattern="https://.*" placeholder="https://..."></label>'
      +'<label class="site-field site-wide"><strong>설명</strong><textarea name="description" maxlength="300" rows="2" placeholder="실제 매장 메뉴에 한해 입력"></textarea></label>'
      +'<label class="site-field site-wide"><input name="owner_confirmation" type="checkbox" value="yes"> 가맹본부 운영기준과 실제 메뉴·가격·출처를 확인했고 고객 공개에 동의합니다.</label>'
      +'</div><div class="actions"><button class="button" type="submit" name="action" value="draft">비공개 초안 저장</button>'
      +'<button class="button primary" type="submit" name="action" value="approve">점주 확인 후 공개</button>'
      +'<a class="button" href="/bbqcg/order" target="_blank" rel="noopener noreferrer">고객 QR 메뉴 확인</a></div>'
      +'<p class="panel-lead">기존에 승인된 메뉴를 여기서 덮어쓰지 않습니다. 가격 변경·품절 처리에는 별도 검증이 필요합니다.</p></form>'
      :'<p class="note">메뉴 등록과 공개는 매장 점주 또는 인가된 관리자만 할 수 있습니다.</p>';
    return '<section class="site-lifecycle" id="bbqQrOwnerMenu" aria-labelledby="bbqQrOwnerTitle">'
      +'<h2 id="bbqQrOwnerTitle">BBQ QR 직접주문 · 판매메뉴 등록</h2>'
      +'<p class="panel-lead">초안은 고객에게 숨겨집니다. 점주가 직접 확인한 실제 메뉴·판매가격·근거만 QR 화면에 공개할 수 있습니다.</p>'
      +'<div class="menu-readiness bad"><div><small>QR 온라인 결제·매장 자동접수</small><strong>매장 PG 계약과 수신 검증 전 비활성</strong>'
      +'<p>메뉴를 공개해도 결제나 주문 접수는 자동 활성화되지 않습니다.</p></div>'
      +'<div class="menu-readiness-stats"><span>원장 <b>'+own.length+'</b></span><span>비공개 초안 <b>'+drafts+'</b></span><span>승인 표시 <b>'+declared+'</b></span></div></div>'
      +form
      +'<div class="note">독립 가맹점 PG, 수신 담당자, 서버 결제 검증 및 환불 절차가 승인되기 전까지 결제·알림은 차단됩니다.</div>'
      +'</section>';
  }
  function bindBbqQrOwnerMenuForm(){
    if(SLUG!=='bbqcg')return;
    const form=document.getElementById('bbqQrOwnerMenuForm');
    if(!form)return;
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      const action=event.submitter?.value==='approve'?'approve':'draft';
      const data=new FormData(form);
      const name=String(data.get('name')||'').trim();
      const rawPrice=String(data.get('price')||'').trim();
      const price=rawPrice===''?null:Number(rawPrice);
      const sourceUrl=String(data.get('source_url')||'').trim();
      if(name.length<2||name.length>100){setState('메뉴 이름 확인 필요','warn');return}
      if(price!==null&&(!Number.isSafeInteger(price)||price<1||price>500000)){setState('실제 판매가격 확인 필요','warn');return}
      if(sourceUrl&&!/^https:\/\/\S+$/.test(sourceUrl)){setState('HTTPS 출처만 등록할 수 있습니다','warn');return}
      if(action==='approve'&&(!data.get('owner_confirmation')||price===null||!sourceUrl)){
        setState('공개하려면 직접 확인 동의·판매가격·출처 URL이 필요합니다','warn');return;
      }
      for(const button of form.querySelectorAll('button[type="submit"]'))button.disabled=true;
      try{
        const out=await rpc('bbqcg_qr_menu_owner_submit',{
          p_slug:'bbqcg',p_name:name,
          p_category:String(data.get('category')||'').trim(),
          p_description:String(data.get('description')||'').trim(),
          p_price:price,p_source_url:sourceUrl||null,p_approve:action==='approve'
        });
        if(!out?.ok)throw new Error('등록 결과를 확인할 수 없습니다');
        await loadData();
        setState(action==='approve'?'메뉴 승인 등록 완료 · 고객 QR 화면을 확인하세요':'비공개 초안 저장 완료','live');
      }catch(e){setState('메뉴 등록 불가: '+String(e.message||e).slice(0,90),'warn')}
      finally{for(const button of form.querySelectorAll('button[type="submit"]'))button.disabled=false}
    });
  }
  // Homepage menu visibility: hide HQ menu items this store does not carry (store owner / tenant admin).
  function homepageMenuVisibilityPanel(){
    const all=(Array.isArray(state.menu?.menu)?state.menu.menu:[]).filter(item=>item&&item.id&&item.name);
    if(!all.length)return '';
    const shown=all.filter(item=>item.availability==='available').length,hidden=all.filter(item=>item.availability==='hidden').length;
    const groups=new Map();for(const item of all){const key=String(item.category||'기타');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item)}
    const row=item=>{const draft=item.source_basis==='pending',fixed=!['available','hidden'].includes(item.availability);const on=item.availability==='available';
      const control=draft&&!on?'<span class="tag warn">비공개 초안</span>':fixed?`<span class="tag warn">${esc(item.availability==='sold_out'?'품절':'상태 확인')}</span>`:`<button class="button hp-vis-toggle ${on?'':'primary'}" type="button" data-hp-vis-id="${esc(item.id)}" data-hp-vis-next="${on?'hide':'show'}" aria-pressed="${on}">${on?'숨기기':'다시 표시'}</button>`;
      return `<div class="service-row hp-vis-row${on?'':' is-hidden'}" data-hp-vis-name="${esc(String(item.name).toLowerCase())}"><div><strong>${esc(item.name)}</strong><p>${won(item.base_price)} · ${on?'홈페이지 표시 중':'숨김'}</p></div><div class="order-actions">${control}</div></div>`};
    const sections=[...groups.entries()].map(([label,items])=>{const ids=items.filter(i=>['available','hidden'].includes(i.availability)&&i.source_basis!=='pending').map(i=>i.id);
      return `<details class="hp-vis-group"><summary><b>${esc(label)}</b> <small>${items.filter(i=>i.availability==='available').length}/${items.length} 표시</small></summary><div class="actions">${ids.length?`<button class="button" type="button" data-hp-vis-bulk="hide" data-hp-vis-ids="${esc(ids.join(','))}">이 분류 모두 숨기기</button><button class="button" type="button" data-hp-vis-bulk="show" data-hp-vis-ids="${esc(ids.join(','))}">이 분류 모두 표시</button>`:''}</div>${items.map(row).join('')}</details>`}).join('');
    return `<section class="site-lifecycle" id="homepageMenuVisibility" aria-labelledby="hpVisTitle"><h2 id="hpVisTitle">홈페이지 메뉴 표시 관리</h2><p class="panel-lead">본사 메뉴 중 우리 매장에서 취급하지 않는 메뉴는 <b>숨기기</b>를 누르면 홈페이지 사진 메뉴와 QR 메뉴에서 바로 빠집니다. 다시 표시하면 즉시 돌아옵니다. 가격·배달앱 등록은 바뀌지 않습니다.</p><div class="menu-readiness-stats"><span>표시 중 <b>${num(shown)}</b></span><span>숨김 <b>${num(hidden)}</b></span><span>전체 <b>${num(all.length)}</b></span></div><label class="site-field"><strong>메뉴 찾기</strong><input id="hpVisSearch" type="search" placeholder="메뉴 이름으로 찾기"></label><div class="hp-vis-list">${sections}</div><div class="actions"><a class="button" href="/${esc(SLUG)}#store-menu" target="_blank" rel="noopener noreferrer">홈페이지 메뉴 확인</a></div></section>`;
  }
  function bindHomepageMenuVisibility(){
    const root=document.getElementById('homepageMenuVisibility');if(!root)return;
    const search=document.getElementById('hpVisSearch');
    search?.addEventListener('input',()=>{const q=search.value.trim().toLowerCase();root.querySelectorAll('.hp-vis-group').forEach(group=>{let any=false;group.querySelectorAll('.hp-vis-row').forEach(r=>{const hit=!q||r.dataset.hpVisName.includes(q);r.hidden=!hit;if(hit)any=true});group.hidden=!any;if(q)group.open=any})});
    let busy=false;
    const apply=async(ids,visible,label)=>{
      if(busy||!ids.length)return;busy=true;root.querySelectorAll('button[data-hp-vis-id],button[data-hp-vis-bulk]').forEach(b=>b.disabled=true);
      try{setState(visible?'메뉴 표시 반영 중':'메뉴 숨김 반영 중');
        const out=await rpc('store_menu_set_homepage_visibility',{p_slug:SLUG,p_menu_item_ids:ids,p_visible:visible});
        if(!out?.ok)throw new Error('반영 결과를 확인할 수 없습니다');
        const open=[...root.querySelectorAll('.hp-vis-group')].map(g=>g.open);
        await loadData();
        const again=document.querySelectorAll('#homepageMenuVisibility .hp-vis-group');open.forEach((o,i)=>{if(again[i])again[i].open=o});
        setState(`${label} ${Number(out.changed||0)}건 반영 · 홈페이지에 바로 적용`,'live');
      }catch(e){setState('메뉴 표시 변경 불가: '+String(e.message||e).slice(0,90),'warn');root.querySelectorAll('button').forEach(b=>b.disabled=false)}
      finally{busy=false}
    };
    root.addEventListener('click',event=>{
      const one=event.target.closest('button[data-hp-vis-id]');
      if(one){const show=one.dataset.hpVisNext==='show';apply([one.dataset.hpVisId],show,show?'다시 표시':'숨김');return}
      const bulk=event.target.closest('button[data-hp-vis-bulk]');
      if(bulk){const show=bulk.dataset.hpVisBulk==='show';const ids=String(bulk.dataset.hpVisIds||'').split(',').filter(Boolean);
        if(!window.confirm(`${STORE_NAME}\n이 분류 ${ids.length}개 메뉴를 ${show?'모두 표시':'모두 숨김'}합니다.`))return;apply(ids,show,show?'일괄 표시':'일괄 숨김')}
    });
  }
  // STORE-MENU-INLINE-001 (2026-12-29 소유자 지시): 목록에서 바로 등록·수정·삭제. 분류를 누르면 펴지고, 저장하면 홈페이지에 바로 반영된다.
  function bbqMenuPanel(){
    const m=state.menuUi||(state.menuUi={open:{},edit:'',query:'',notice:'',undo:''}),panel=$('mainPanel');
    const all=(Array.isArray(state.menu?.menu)?state.menu.menu:[]).filter(x=>x&&x.id&&x.name),can=canSection('site');
    const groups=new Map();for(const x of all){const k=String(x.category||'기타');if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x)}
    const label={available:'표시 중',hidden:'숨김',sold_out:'품절'};
    const form=(x,category)=>`<form class="mi-form" data-mi-form="${esc(x?.id||'')}"><label class="mi-wide">메뉴 이름<input name="name" required maxlength="100" value="${esc(x?.name||'')}"></label><label>가격(원)<input name="price" type="number" inputmode="numeric" min="1" max="500000" step="1" value="${esc(x?.base_price??'')}"></label><label>분류<input name="category" maxlength="60" list="miCategories" value="${esc(x?x.category||'':category||'')}"></label><label class="mi-wide">설명(선택)<input name="description" maxlength="300" value="${esc(x?.description||'')}"></label><label class="mi-check mi-wide"><input name="visible" type="checkbox"${!x||x.availability!=='hidden'?' checked':''}> 홈페이지와 QR 메뉴에 보이기</label>${x?'<p class="mi-wide mi-hint">이름을 바꾸면 홈페이지 메뉴 사진이 빠질 수 있습니다.</p>':''}<div class="mi-wide mi-actions"><button class="button primary" type="submit">${x?'저장':'등록'}</button><button class="button" type="button" data-mi-cancel>취소</button></div></form>`;
    const row=x=>`<div class="mi-row${x.availability==='available'?'':' is-off'}" data-mi-name="${esc(String(x.name).toLowerCase())}"><div class="mi-text"><b>${esc(x.name)}</b><small>${x.base_price?won(x.base_price):'가격 없음'} · ${esc(label[x.availability]||'확인 필요')}</small></div>${can?`<div class="mi-buttons"><button type="button" data-mi-edit="${esc(x.id)}" aria-expanded="${m.edit===x.id}" aria-label="${esc(x.name)} 수정">수정</button>${['available','hidden'].includes(x.availability)&&x.source_basis!=='pending'?`<button type="button" data-mi-show="${esc(x.id)}" data-next="${x.availability==='available'?'hide':'show'}" aria-label="${esc(x.name)} ${x.availability==='available'?'숨기기':'표시'}">${x.availability==='available'?'숨기기':'표시'}</button>`:''}<button type="button" class="mi-del" data-mi-remove="${esc(x.id)}" aria-label="${esc(x.name)} 삭제">삭제</button></div>`:''}${m.edit===x.id?form(x):''}</div>`;
    const sections=[...groups.entries()].map(([k,items])=>`<details class="mi-group" data-mi-group="${esc(k)}"${m.open[k]||m.edit==='new:'+k?' open':''}><summary><b>${esc(k)}</b><small>${items.filter(x=>x.availability==='available').length}/${items.length} 표시</small></summary>${items.map(row).join('')}${can?(m.edit==='new:'+k?form(null,k):`<button type="button" class="mi-add" data-mi-new="${esc(k)}">+ ${esc(k)}에 메뉴 추가</button>`):''}</details>`).join('');
    panel.innerHTML=`<section id="bbqMenuList"><div class="mi-top"><input id="miSearch" type="search" aria-label="메뉴 이름으로 찾기" placeholder="메뉴 찾기" value="${esc(m.query)}">${can?'<button class="button primary" type="button" data-mi-new="">+ 새 메뉴</button>':''}</div>${m.notice?`<div class="mi-notice" role="status">${esc(m.notice)}${m.undo?'<button type="button" data-mi-undo>되돌리기</button>':''}</div>`:''}${m.edit==='new:'?form(null,''):''}<p class="mi-count">전체 ${num(all.length)} · 표시 ${num(all.filter(x=>x.availability==='available').length)} · <a href="/bbqcg#store-menu" target="_blank" rel="noopener">홈페이지에서 확인</a></p><div class="mi-list">${sections||'<div class="empty"><strong>등록된 메뉴가 없습니다.</strong></div>'}</div><datalist id="miCategories">${[...groups.keys()].map(k=>`<option value="${esc(k)}">`).join('')}</datalist></section>`;
    const root=$('bbqMenuList'),find=x=>all.find(i=>String(i.id)===String(x));
    const why=e=>{const t=String(e?.message||e);return /menu_name_exists/.test(t)?'같은 이름의 메뉴가 이미 있습니다.':/menu_price_required/.test(t)?'홈페이지에 보이려면 가격이 필요합니다.':/invalid_menu_price/.test(t)?'가격은 1원부터 50만 원까지 숫자로 적어 주세요.':/owner_or_admin/.test(t)?'매장 관리자만 바꿀 수 있습니다.':/not_found/.test(t)?'이미 바뀐 메뉴입니다. 새로고침해 주세요.':'처리하지 못했습니다. 잠시 후 다시 시도해 주세요.'};
    const run=async(work,done,undo='')=>{root.querySelectorAll('button').forEach(b=>b.disabled=true);setState('메뉴 반영 중');try{await work();m.notice=done;m.undo=undo;m.edit='';await loadData();setState('홈페이지에 반영','live')}catch(e){root.querySelectorAll('button').forEach(b=>b.disabled=false);setState('메뉴 변경 불가','warn');window.alert(why(e))}};
    const filter=()=>{const q=m.query.trim().toLowerCase();root.querySelectorAll('.mi-group').forEach(g=>{let any=false;g.querySelectorAll('.mi-row').forEach(x=>{const hit=!q||x.dataset.miName.includes(q);x.hidden=!hit;any=any||hit});g.hidden=!any;g.open=q?any:Boolean(m.open[g.dataset.miGroup]||m.edit==='new:'+g.dataset.miGroup)})};
    if(m.query)filter();
    $('miSearch').oninput=e=>{m.query=e.target.value;filter()};
    root.querySelectorAll('.mi-group>summary').forEach(x=>x.onclick=()=>{const g=x.parentElement;if(!m.query)m.open[g.dataset.miGroup]=!g.open});
    const focus=()=>{const i=root.ownerDocument.querySelector('.mi-form input[name=name]');if(i){i.focus({preventScroll:true});i.closest('.mi-form').scrollIntoView({block:'nearest'})}};
    root.onclick=e=>{
      const b=e.target.closest('button');if(!b)return;const d=b.dataset;
      if('miCancel' in d){m.edit='';bbqMenuPanel();return}
      if('miNew' in d){m.edit='new:'+d.miNew;m.notice='';if(d.miNew)m.open[d.miNew]=true;bbqMenuPanel();focus();return}
      if(d.miEdit){m.edit=m.edit===d.miEdit?'':d.miEdit;m.notice='';bbqMenuPanel();if(m.edit)focus();return}
      if('miUndo' in d){const id=m.undo;run(()=>rpc('store_menu_item_restore',{p_slug:SLUG,p_item_id:id}),'삭제를 되돌렸습니다.');return}
      if(d.miShow){const show=d.next==='show',x=find(d.miShow);run(()=>rpc('store_menu_set_homepage_visibility',{p_slug:SLUG,p_menu_item_ids:[d.miShow],p_visible:show}),`${x?.name||'메뉴'} ${show?'표시':'숨김'} 완료`);return}
      if(d.miRemove){const x=find(d.miRemove);if(!window.confirm(`「${x?.name||'메뉴'}」을(를) 삭제할까요?\n홈페이지와 QR 메뉴에서 바로 빠집니다.`))return;run(()=>rpc('store_menu_item_remove',{p_slug:SLUG,p_item_id:d.miRemove}),`${x?.name||'메뉴'} 삭제 완료`,d.miRemove)}
    };
    root.querySelectorAll('[data-mi-form]').forEach(f=>f.onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f)),id=f.dataset.miForm||null,item={name:v.name,price:v.price,category:v.category,description:v.description,visible:v.visible==='on'?'true':'false'};m.open[String(v.category||'').trim()||'기타']=true;run(()=>rpc('store_menu_item_save',{p_slug:SLUG,p_item_id:id,p_item:item}),`${String(v.name).trim()} ${id?'수정':'등록'} 완료`)});
  }
  function menuPanel(){
    // 연결된 배달앱이 없는 동안 일괄변경·스냅샷 비교는 누를 수 있는 것이 없어 BBQ에서는 보이지 않는다.
    if(BBQCG&&!menuItems().some(x=>x.externalItemRef))return bbqMenuPanel();
    const items=menuItems(),mismatch=menuMismatches(items),readiness=deliveryMenuReadiness();
    const canonical=Array.isArray(state.menu?.menu)?state.menu.menu:[];
    const rows=items.map(item=>`<tr><td>${esc(item.name)}</td><td>${esc(item.category||'—')}</td><td>${esc(providerLabel(item.provider))}</td><td>${won(item.salePriceKrw??item.priceKrw)}</td><td>${statusTag(item.availability==='available'?'active':item.availability)}</td><td>${esc(item.optionSummary||'—')}</td></tr>`).join('');
    const warning=mismatch.length?`<div class="note"><strong>채널 불일치 ${mismatch.length}건</strong><br>${mismatch.slice(0,8).map(x=>esc(x.name)+(x.priceMismatch?' · 가격':'')+(x.availabilityMismatch?' · 판매상태':'')).join('<br>')}</div>`:'<div class="note">현재 수집된 메뉴 안에서는 가격·판매상태 불일치가 확인되지 않았습니다.</div>';
    const readinessTone=readiness.level==='ready'?'live':readiness.level==='partial'?'warn':'bad';
    const readinessPanel=`<div class="menu-readiness ${readinessTone}"><div><small>실행 준비상태</small><strong>${esc(readiness.title)}</strong><p>${esc(readiness.message)}</p></div><div class="menu-readiness-stats"><span>기준메뉴 <b>${num(readiness.menuCount)}</b></span><span>플랫폼 등록 <b>${num(readiness.platformListings)}</b></span><span>쓰기 가능 <b>${num(readiness.writableProviders.length)} / ${num(readiness.external.length)}</b></span></div>${readiness.level==='ready'?'':`<a class="button" href="${ADMIN_BASE}/connections">연결관리 확인</a>`}</div>`;
    const batchRows=canonical.map(item=>{
      const listings=(Array.isArray(item.listings)?item.listings:[]).filter(x=>x.external_item_ref&&x.provider!=='store');
      const providers=[...new Set(listings.map(x=>x.provider))];
      const providerChecks=providers.map(provider=>{const writable=providerWriteReady(provider);return `<label class="batch-provider ${writable?'':'disabled'}"><input type="checkbox" data-batch-provider value="${esc(provider)}" ${writable?'':'disabled'}><span>${esc(providerLabel(provider))}${writable?'':' · 연결 필요'}</span></label>`}).join('');
      const disabled='disabled';
      return `<article class="batch-menu-row" data-canonical-menu-id="${esc(item.id)}"><div class="batch-menu-copy"><small>${esc(item.category||'미분류')} · 기준가 ${item.base_price==null?'확인 필요':won(item.base_price)}</small><strong>${esc(item.name)}</strong><div class="batch-provider-list">${providerChecks||'<span class="tag warn">플랫폼 매핑 필요</span>'}</div></div><div class="batch-menu-actions"><input data-batch-price type="number" min="0" step="100" value="${esc(item.base_price??'')}" aria-label="${esc(item.name)} 일괄 판매가" ${disabled}><button class="button" data-batch-menu-action="price" type="button" ${disabled}>가격변경</button><button class="button" data-batch-menu-action="available" type="button" ${disabled}>판매</button><button class="button" data-batch-menu-action="sold_out" type="button" ${disabled}>품절</button><button class="button" data-batch-menu-action="hidden" type="button" ${disabled}>숨김</button></div></article>`;
    }).join('');
    $('mainPanel').innerHTML=`${homepageMenuVisibilityPanel()}${bbqQrOwnerMenuPanel()}<h2>통합 메뉴 일괄관리</h2><p class="panel-lead">기준메뉴 한 번의 변경을 선택한 배달플랫폼에 동시에 요청합니다. 실제 쓰기 권한이 확인된 플랫폼만 실행 대상으로 활성화합니다.</p>${readinessPanel}<div class="batch-menu-list">${batchRows||'<div class="empty"><strong>일괄관리할 기준메뉴가 없습니다.</strong>아래 검증 스냅샷 또는 공식 연결에서 실제 메뉴 원장을 먼저 확보해 주세요.</div>'}</div><div class="note">가격변경·판매·품절·숨김은 사람 승인 기록과 공식 쓰기 어댑터가 모두 확인된 경우에만 실행 대기열에 등록됩니다. 화면 표시만으로 외부 앱 반영을 완료로 간주하지 않습니다.</div><section class="site-lifecycle"><h2>플랫폼 원장 비교</h2><p class="panel-lead">배달앱·POS의 공식 또는 승인된 Bridge 스냅샷만 표시합니다. 직접 입력한 가상 메뉴는 사용하지 않습니다.</p>${rows?`<div class="table-wrap"><table><thead><tr><th>메뉴</th><th>분류</th><th>채널</th><th>가격</th><th>상태</th><th>옵션</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty"><strong>아직 가져온 메뉴가 없습니다.</strong>연결관리에서 POS 또는 배달플랫폼 Bridge가 승인·연결되면 실제 등록 메뉴와 가격이 이곳에 나타납니다.</div>'}${warning}</section>${platformImportPanel()}`;
    // Require an explicit platform choice; a queued request is not an external write receipt.
    document.querySelectorAll('[data-canonical-menu-id]').forEach(row=>{
      const checks=[...row.querySelectorAll('[data-batch-provider]')];
      const buttons=[...row.querySelectorAll('[data-batch-menu-action]')];
      const price=row.querySelector('[data-batch-price]');
      const eligible=checks.filter(input=>!input.disabled);
      let pending=false;
      const selected=()=>[...row.querySelectorAll('[data-batch-provider]:checked:not(:disabled)')].filter(input=>eligible.includes(input)&&providerWriteReady(input.value)).map(input=>input.value);
      const sync=()=>{
        checks.forEach(input=>input.disabled=pending||!eligible.includes(input)||!providerWriteReady(input.value));
        const disabled=pending||!selected().length;
        buttons.forEach(button=>button.disabled=disabled);
        if(price)price.disabled=disabled;
      };
      checks.forEach(input=>input.addEventListener('change',sync));sync();
      buttons.forEach(button=>button.onclick=async()=>{
        if(pending)return;
        const action=button.dataset.batchMenuAction;
        const providers=selected();
        const value=action==='price'?price?.value:null;
        if(!providers.length){setState('공식 쓰기 연결 필요 · 변경할 플랫폼을 선택해 주세요','warn');return}
        if(!['price','available','sold_out','hidden'].includes(action))return;
        if(action==='price'&&!/^\d+$/.test(String(value||''))){setState('판매가 확인 필요','warn');return}
        const name=row.querySelector('.batch-menu-copy strong')?.textContent||'선택한 메뉴';
        const operation=({price:'가격 변경 '+won(Number(value)),available:'판매 재개',sold_out:'품절',hidden:'숨김'})[action];
        if(!window.confirm([STORE_NAME,name,providers.map(providerLabel).join(', '),operation,'선택한 플랫폼에만 변경을 요청합니다. 외부 반영 완료는 별도로 확인해야 합니다.'].join('\n')))return;
        pending=true;sync();
        try{
          setState('통합 메뉴 변경 요청 중');
          const result=await rpc('store_platform_menu_batch_queue',{p_slug:SLUG,p_menu_item_id:row.dataset.canonicalMenuId,p_action:action,p_value:value,p_providers:providers});
          const waiting=Number(result.needs_connection||0),queued=Number(result.queued||0);
          setState(waiting?`일괄요청 ${queued}건 실행대기 · ${waiting}건 연결 재확인`:queued?`일괄요청 ${queued}건 실행대기`:'실행대기 등록 없음 · 메뉴 연결 확인 필요',waiting||!queued?'warn':'live');
        }catch(e){$('pageCopy').textContent=e.message;setState('통합 메뉴 변경 실패 · 반영 여부 확인 필요','warn')}
        finally{pending=false;sync()}
      });
    });
    bindPlatformImport();
    bindBbqQrOwnerMenuForm();
    bindHomepageMenuVisibility();
  }
  const SMS_ORDER_STATUS_LABELS={awaiting_customer_confirmation:'고객 확인 대기',customer_confirmed:'매장 확인 필요',store_accepted:'매장 접수',completed:'완료',cancelled:'취소',rejected:'접수 불가'};
  function smsOrderActions(order){const id=esc(order.id);if(order.status==='customer_confirmed')return `<div class="order-actions" data-sms-order="${id}"><button data-sms-action="accept">접수</button><button class="danger" data-sms-action="reject">거절</button></div>`;if(order.status==='store_accepted')return `<div class="order-actions" data-sms-order="${id}"><button data-sms-action="complete">완료</button><button class="danger" data-sms-action="cancel">취소</button></div>`;return '<span class="tag">대기</span>'}
  function ordersPanel(){
    const channels=Object.entries(state.snapshot?.orders?.channels||{});const rows=channels.map(([name,v])=>`<tr><td>${esc(name)}</td><td>${num(v.orders)}</td><td>${won(v.sales)}</td><td>${v.orders?won(Number(v.sales||0)/Number(v.orders)):won(0)}</td></tr>`).join('');
    const recent=(Array.isArray(state.delivery?.orders)?state.delivery.orders:[]).slice(0,12).map(o=>`<tr><td>${esc(providerLabel(o.provider))}</td><td>${esc(o.order_no||'—')}</td><td>${esc(o.status||'—')}</td><td>${won(o.total)}</td><td>${o.ordered_at?esc(new Date(o.ordered_at).toLocaleString('ko-KR')):'—'}</td></tr>`).join('');
    const smsAvailable=Boolean(state.smsOrders);const sms=Array.isArray(state.smsOrders?.orders)?state.smsOrders.orders:[];const smsRows=sms.map(o=>`<tr><td>${esc(o.customer_display||'고객')}</td><td style="white-space:normal;min-width:260px">${esc(o.raw_order_text||'—')}</td><td>${esc(SMS_ORDER_STATUS_LABELS[o.status]||o.status||'—')}</td><td>${o.created_at?esc(new Date(o.created_at).toLocaleString('ko-KR')):'—'}</td><td>${smsOrderActions(o)}</td></tr>`).join('');
    $('mainPanel').innerHTML=`<h2>주문 · 채널 집계</h2><p class="panel-lead">오늘 집계와 최근 배달플랫폼 주문 원장을 함께 확인합니다.</p>${rows?`<div class="table-wrap"><table><thead><tr><th>채널</th><th>주문</th><th>매출</th><th>객단가</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty"><strong>오늘 주문 집계가 없습니다.</strong>주문이 없거나 원장 연결이 아직 준비되지 않았습니다.</div>'}<section class="site-lifecycle"><h2>문자주문</h2><p class="panel-lead">고객이 문자 내용을 1번으로 확정한 주문만 매장 접수 대상으로 표시합니다. 접수·거절·완료·취소 결과는 같은 문자 채널로 안내됩니다.</p>${smsRows?`<div class="table-wrap"><table><thead><tr><th>고객</th><th>주문 내용</th><th>상태</th><th>접수시각</th><th>관리</th></tr></thead><tbody>${smsRows}</tbody></table></div>`:smsAvailable?'<div class="empty"><strong>문자주문이 없습니다.</strong>새 문자주문이 접수되면 이곳에 표시됩니다.</div>':'<div class="empty"><strong>문자주문 연결 확인 필요</strong>문자주문 API가 배포·연결되면 이곳에서 처리할 수 있습니다.</div>'}<div class="note">문자에 포함된 주소·연락처 등 개인정보는 주문 처리 목적 범위에서만 확인하고 별도 고객 프로필로 자동 저장하지 않습니다.</div></section><section class="site-lifecycle"><h2>최근 플랫폼 주문</h2>${recent?`<div class="table-wrap"><table><thead><tr><th>플랫폼</th><th>주문번호</th><th>상태</th><th>결제액</th><th>주문시각</th></tr></thead><tbody>${recent}</tbody></table></div>`:'<div class="empty"><strong>플랫폼 주문 원장이 비어 있습니다.</strong>공식 연결이 데이터를 가져오면 여기에 표시됩니다.</div>'}<div class="actions"><a class="button primary" href="${STORE_BASE}/admin/delivery">배달플랫폼 통합 운영실</a></div></section>`;
    document.querySelectorAll('[data-sms-action]').forEach(button=>button.onclick=async()=>{const row=button.closest('[data-sms-order]');button.disabled=true;try{await workspace('/v1/store-sms/orders/'+encodeURIComponent(row.dataset.smsOrder)+'/actions',{method:'POST',body:JSON.stringify({action:button.dataset.smsAction})});await loadData();setState('문자주문 상태 반영','live')}catch(e){$('pageCopy').textContent=e.message;setState('문자주문 처리 실패','warn')}finally{button.disabled=false}});
  }
  function customerPanel(){
    const m=state.snapshot?.metrics||{},mk=state.snapshot?.marketing||{};
    $('mainPanel').innerHTML=`<h2>고객 흐름</h2><p class="panel-lead">개인 식별정보 없이 관계 지표만 봅니다.</p><div class="mini-grid"><div class="mini"><small>오늘 고객</small><strong>${num(m.customers)}</strong></div><div class="mini"><small>신규 고객</small><strong>${num(m.newCustomers)}</strong></div><div class="mini"><small>재방문율</small><strong>${m.repeatRate==null?'—':esc(m.repeatRate+'%')}</strong></div><div class="mini"><small>30일 비활성</small><strong>${num(mk.inactiveCustomers)}</strong></div></div><div class="note">고객 연락처 원문은 중앙 집계 응답에 포함하지 않습니다. 고객 접촉·메시지 발송은 별도 동의와 사람 승인이 필요합니다.</div>`;
  }
  function reviewsPanel(){const mk=state.snapshot?.marketing||{},d=state.delivery||{},reviews=Array.isArray(d.reviews)?d.reviews:[];const recent=reviews.slice(0,10).map(r=>`<div class="service-row"><div><strong>${esc(providerLabel(r.provider))} · ★ ${esc(r.rating??'—')} · ${esc(r.author_alias||'고객')}</strong><p>${esc((r.body||'리뷰 내용 없음').slice(0,120))}</p></div><span class="tag ${r.reply_status==='published'?'live':r.reply_status==='queued'?'warn':'bad'}">${esc(r.reply_status||'unanswered')}</span></div>`).join('');$('mainPanel').innerHTML=`<h2>리뷰 운영</h2><div class="mini-grid"><div class="mini"><small>플랫폼 미응답</small><strong>${num(d.summary?.unanswered_reviews??mk.unansweredReviews)}</strong></div><div class="mini"><small>평균 평점</small><strong>${d.summary?.avg_rating==null?'—':esc(String(d.summary.avg_rating))}</strong></div></div><div class="service-list" style="margin-top:12px">${recent||'<div class="empty"><strong>수집된 플랫폼 리뷰가 없습니다.</strong>공식 리뷰 원장이 연결되면 이곳에 표시됩니다.</div>'}</div><div class="actions"><a class="button primary" href="${STORE_BASE}/admin/delivery#reviews">플랫폼 리뷰·답글 관리</a><a class="button" href="${STORE_BASE}/marketing">Marketing AI 열기</a></div><div class="note">답글 초안 저장, 사람 검토, 게시 대기를 분리합니다. 실제 플랫폼 게시 완료는 실행 결과가 확인된 뒤에만 표시합니다.</div>`}
  function salesPanel(){const m=state.snapshot?.metrics||{},o=state.snapshot?.orders||{},d=state.delivery||{},settlements=Array.isArray(d.settlements)?d.settlements:[];const rows=settlements.slice(0,12).map(x=>`<tr><td>${esc(providerLabel(x.provider))}</td><td>${esc(String(x.period_start||'—'))} ~ ${esc(String(x.period_end||'—'))}</td><td>${won(x.gross_sales)}</td><td>${won(x.net_settlement)}</td><td>${x.paid_at?'지급완료':'정산대기'}</td></tr>`).join('');$('mainPanel').innerHTML=`<h2>매출 · 정산</h2><div class="mini-grid"><div class="mini"><small>오늘 매출</small><strong>${won(m.sales)}</strong></div><div class="mini"><small>오늘 주문</small><strong>${num(o.count)}</strong></div><div class="mini"><small>${deliveryWindow()}일 플랫폼 매출</small><strong>${won(d.summary?.gross_sales)}</strong></div><div class="mini"><small>${deliveryWindow()}일 순수취 예상</small><strong>${won(d.summary?.net_receivable)}</strong></div></div><section class="site-lifecycle"><h2>플랫폼 정산 내역</h2>${rows?`<div class="table-wrap"><table><thead><tr><th>플랫폼</th><th>정산기간</th><th>총매출</th><th>순정산</th><th>상태</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<div class="empty"><strong>플랫폼 정산 원장이 없습니다.</strong>실제 정산 자료가 연결되기 전에는 수치를 추정하지 않습니다.</div>'}<div class="actions"><a class="button primary" href="${STORE_BASE}/admin/delivery">배달플랫폼 통합 운영실</a></div></section>`}
  function inventoryPanel(){
    const sold=menuItems().filter(x=>x.availability==='sold_out');const rows=sold.map(x=>`<div class="service-row"><div><strong>${esc(x.name)}</strong><p>${esc(x.provider)} · ${esc(x.category||'분류 없음')}</p></div><span class="tag warn">품절</span></div>`).join('');
    $('mainPanel').innerHTML=`<h2>재고 · 품절 신호</h2><p class="panel-lead">현재는 배달채널의 판매가능/품절 상태를 우선 사용합니다. 원재료 재고는 별도 재고 Connector가 연결될 때 확장합니다.</p><div class="service-list">${rows||'<div class="empty"><strong>확인된 품절 메뉴 없음</strong>메뉴 스냅샷이 없으면 품절 여부도 추정하지 않습니다.</div>'}</div>`;
  }
  // 비비큐는 채널 서버에 매장(store)이 아니라 사이트(tenant:bbqcg)로 등록되어 있다. 매장 기준으로 물으면 누구든 403이 된다(2026-12-29).
  const CHANNEL_SUBJECT=BBQCG?`subject_type=tenant&subject_key=${encodeURIComponent(SLUG)}`:`subject_type=store&subject_key=${encodeURIComponent(STORE_ID)}`;
  async function channelCall(base,path,options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const join=path.includes('?')?'&':'?';const scoped=path.startsWith('/v1/')?`${path}${join}${CHANNEL_SUBJECT}`:path;const r=await fetch(base+scoped,{...options,headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`channel_${r.status}`),{status:r.status,data:d});return d}
  const growthChannel=(path,options={})=>channelCall(GROWTH_API,path,options);const publishChannel=(path,options={})=>channelCall(PUBLISH_API,path,options);
  async function externalAccountCall(path,options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const r=await fetch(API+'/api/control/external-accounts'+path,{...options,headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`external_account_${r.status}`),{status:r.status,data:d});return d}
  function storeRegistryProvider(provider){const target=CHANNEL_TARGETS.get(provider);if(!target)throw new Error('지원하지 않는 채널입니다.');return{provider:target.provider,serviceKey:target.serviceKey,connectionMode:target.connectionMode||'oauth'}}
  function storeChannelProvider(a){const provider=String(a?.provider||'').toLowerCase(),serviceKey=String(a?.serviceKey||'').toLowerCase();const target=(CHANNEL_CATALOG||[]).find(item=>item.provider===provider&&item.serviceKey===serviceKey);if(target)return target.id;if(provider==='meta'&&['meta','general','ads'].includes(serviceKey))return'facebook';return''}
  function storeAccountStatus(v){return({pending_authorization:'인증 필요',active:'연결됨',reconnect_required:'재연결 필요',paused:'일시중지',revoked:'연결 해제',error:'오류'})[v]||v||'확인 필요'}
  function publishingJobStatus(v){return({scheduled:'예약',queued:'대기',pending:'대기',retrying:'재시도',published:'게시완료',success:'게시완료',completed:'게시완료',failed:'실패',credentials_required:'연결 확인 필요'})[v]||v||'확인 필요'}
  function publishingTime(v){if(!v)return'없음';try{const d=new Date(v);if(Number.isNaN(d.getTime()))return String(v);return d.toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})}catch{return String(v)}}

  async function startStoreChannelAuth(provider,account){const target=CHANNEL_TARGETS.get(provider);if(!target)throw new Error('지원하지 않는 채널입니다.');const path=CHANNEL_AUTH_PATHS[target.authAdapter]||'';if(!target.automationAdapter||!path)throw new Error(target.limitation||`${target.label} 연결은 플랫폼 어댑터 활성 후 사용할 수 있습니다.`);const r=await growthChannel(path,{method:'POST',body:JSON.stringify({mode:'publish',returnUrl:location.origin+location.pathname+location.search,accountHint:String(account.loginHint||account.providerAccountId||''),registryConnectionId:String(account.id||'')})});if(!r.authorizationUrl)throw new Error('인증 주소를 받지 못했습니다.');location.assign(r.authorizationUrl)}
  function publishingWithTimeout(promise,label,ms=8000){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Object.assign(new Error(label+' 응답 지연'),{code:'PUBLISHING_TIMEOUT'})),ms);
      Promise.resolve(promise).then(value=>{clearTimeout(timer);resolve(value)},error=>{clearTimeout(timer);reject(error)});
    });
  }
  async function publishingPanel(){try{
    setState('게시채널 확인 중');
    $('summaryCards').innerHTML=[card('연결 채널','…','OAuth Vault 확인 중'),card('자동게시','…','채널 설정 확인 중'),card('예약 · 대기','…','게시 작업 확인 중'),card('오류 · 복구','…','연결 상태 확인 중')].join('');
    $('mainPanel').innerHTML='<div class="empty" data-publishing-loading><strong>채널 운영 상태를 확인하고 있습니다.</strong>8초 안에 확인된 데이터부터 표시하며, 느린 연결은 오류 상태와 다시 확인 버튼으로 전환합니다.</div>';
    const sourceLabels=['계정 원장','플랫폼 상태','OAuth 연결','자동게시 원장'];
    const settled=await Promise.allSettled([
      publishingWithTimeout(externalAccountCall('/summary?workspace='+encodeURIComponent(SLUG)),sourceLabels[0]),
      publishingWithTimeout(growthChannel('/health'),sourceLabels[1]),
      publishingWithTimeout(growthChannel('/v1/connections'),sourceLabels[2]),
      publishingWithTimeout(publishChannel('/v1/automation'),sourceLabels[3])
    ]);
    if(settled.some(result=>result.status==='rejected'&&Number(result.reason?.status)===401))return loginPanel();
    const pick=(index,fallback)=>settled[index].status==='fulfilled'?settled[index].value:fallback;
    const summary=pick(0,{accounts:[]}),health=pick(1,{platform:{}}),connectionData=pick(2,{connections:[]}),automation=pick(3,{channels:[],jobs:[],policy:{}});
    const failures=settled.map((result,index)=>result.status==='rejected'?sourceLabels[index]:null).filter(Boolean);
    const accounts=(summary.accounts||[]).filter(a=>a.source==='external_registry'&&a.authorityRef===`store:${STORE_ID}`&&storeChannelProvider(a)),ids=new Set(accounts.map(a=>String(a.id))),connections=(connectionData.connections||[]).filter(x=>ids.has(String(x.metadata?.registryConnectionId||''))),channels=(automation.channels||[]).filter(c=>connections.some(x=>String(x.provider)===String(c.provider)&&String(x.external_id)===String(c.external_account_id))),channelIds=new Set(channels.map(c=>String(c.id))),jobs=(automation.jobs||[]).filter(j=>channelIds.has(String(j.channel_id))),platform=health.platform||{},policy=automation.policy||{};
  const waitingJobs=jobs.filter(x=>['scheduled','queued','pending','retrying'].includes(x.status)).length,recoveryAccounts=accounts.filter(x=>['reconnect_required','revoked','error'].includes(x.status)).length,issueJobs=jobs.filter(x=>['failed','retrying','credentials_required'].includes(x.status)).length;
  $('summaryCards').innerHTML=[card('연결 채널',connections.filter(x=>x.status==='active').length,accounts.length+'개 등록 계정'),card('자동게시 활성',channels.filter(x=>x.status==='active'&&x.config?.autoPublishEnabled!==false).length,channels.length+'개 실제 채널'),card('예약 · 대기',waitingJobs,'게시 작업'),card('오류 · 복구',issueJobs+recoveryAccounts+failures.length,failures.length?'일부 서비스 응답 확인 필요':'최근 작업 · 계정 상태')].join('');
  const ready=p=>{const target=CHANNEL_TARGETS.get(p);return Boolean(target?.automationAdapter&&CHANNEL_AUTH_PATHS[target.authAdapter]&&platform[target.healthKey])};
  const authAction=(account,provider,target,ok)=>{
    const status=String(account?.status||''),firstAuth=!status||status==='pending_authorization',recovery=['reconnect_required','revoked','error'].includes(status);
    if(!target?.automationAdapter){const label=target?.id==='naver_blog'?'공식 공유 방식':target?.automaticPublishing?'어댑터 준비 필요':'연결관리';return `<span class="tag warn">${esc(label)}</span>`}
    if(!firstAuth&&!recovery)return `<span class="tag ${status==='active'?'live':'warn'}">${status==='active'?'연결 유지 · 재인증 불필요':'OAuth 재요청 없음'}</span>`;
    if(!ok)return '<span class="tag warn">플랫폼 설정 대기</span>';
    return `<button class="button primary" data-store-auth="${esc(account.id)}" data-provider="${esc(provider)}">${firstAuth?'최초 인증':'재연결'}</button>`;
  };
  const rows=accounts.map(a=>{const p=storeChannelProvider(a),target=CHANNEL_TARGETS.get(p),ok=ready(p);return `<div class="service-row channel-ops-row"><div><strong>${esc(a.displayName||a.providerAccountId)}</strong><p>${esc(target?.label||p)} · ${esc(a.loginHint||a.providerAccountId||'')} · ${esc((target?.formats||[]).map(format=>format.label).join(' · '))}</p>${a.lastError?`<p>${esc(a.lastError)}</p>`:''}</div><div class="actions"><span class="tag ${a.status==='active'?'live':['reconnect_required','revoked','error'].includes(a.status)?'bad':'warn'}">${esc(storeAccountStatus(a.status))}</span>${authAction(a,p,target,ok)}</div></div>`}).join('');
  const catalogRows=(CHANNEL_CATALOG||[]).map(target=>{const configured=Boolean(platform[target.healthKey]),formats=(target.formats||[]).map(format=>format.label).join(' · '),stateLabel=target.automationAdapter?(configured?'연결 가능':'플랫폼 설정 필요'):target.id==='naver_blog'?'공식 공유 방식':target.automaticPublishing?'어댑터 준비 필요':'연결관리';return `<div class="service-row"><div><strong>${esc(target.label)}</strong><p>${esc(formats||'연결')}</p>${target.limitation?`<p>${esc(target.limitation)}</p>`:''}</div><span class="tag ${configured&&target.automationAdapter?'live':'warn'}">${esc(stateLabel)}</span></div>`}).join('');
  const targetOptions=(CHANNEL_CATALOG||[]).map(target=>`<option value="${esc(target.id)}">${esc(target.label)} — ${esc((target.formats||[]).map(format=>format.label).join(' · '))}</option>`).join('');
  const channelRows=channels.map(c=>{const related=jobs.filter(j=>String(j.channel_id)===String(c.id)),latest=related.filter(j=>j.published_at).sort((a,b)=>String(b.published_at).localeCompare(String(a.published_at)))[0],next=related.filter(j=>['scheduled','queued','pending','retrying'].includes(j.status)&&j.scheduled_at).sort((a,b)=>String(a.scheduled_at).localeCompare(String(b.scheduled_at)))[0];return `<form class="service-row channel-setting-row" data-store-channel="${esc(c.id)}"><div><strong>${esc(c.display_name||c.provider)}</strong><p>${esc(c.provider)} · ${esc(c.external_account_id||'')}</p><p class="channel-activity">최근 게시 ${esc(latest?publishingTime(latest.published_at):'없음')} · 다음 예약 ${esc(next?publishingTime(next.scheduled_at):'없음')}</p></div><div class="actions"><span class="tag ${c.status==='active'?'live':'warn'}">${esc(c.status==='active'?'연결됨':c.status||'확인 필요')}</span><label><input name="autoPublishEnabled" type="checkbox" ${c.config?.autoPublishEnabled?'checked':''}> 자동게시</label><input name="maxPostsPerDay" type="number" min="0" max="30" value="${Number(c.config?.maxPostsPerDay||0)}" aria-label="일일 게시 한도"><button class="button" type="submit">저장</button></div></form>`}).join('');
  const jobRows=jobs.slice(0,12).map(j=>`<tr><td>${esc(publishingJobStatus(j.status))}</td><td>${esc(publishingTime(j.scheduled_at))}</td><td>${esc(publishingTime(j.published_at))}</td><td>${esc(j.last_error||'-')}</td></tr>`).join('');
  const overviewModel=OVERVIEW_MODEL({
    // This store's OAuth/channel/queue rows are already filtered by its
    // registered store account IDs above; never render parent tenant rows.
    connections,publishChannels:channels,jobs,
    connectionsLoaded:settled[2].status==='fulfilled'&&Array.isArray(connectionData.connections),
    publishingLoaded:settled[3].status==='fulfilled'&&Array.isArray(automation.channels),
    jobsLoaded:settled[3].status==='fulfilled'&&Array.isArray(automation.jobs),
    policy,ownedAutopostStatus:health?.ownedTenantAutopost||null,
    subjectKey:SLUG,service:'store',adminBase:ADMIN_BASE,
  });
  const healthNotice=failures.length
    ? `<div class="publishing-health warn" data-publishing-partial><div><strong>일부 연결을 확인하지 못했습니다.</strong><span>${esc(failures.join(' · '))} — 확인된 데이터는 계속 표시합니다.</span></div><button class="button" id="retryPublishing" type="button">다시 확인</button></div>`
    : '<div class="publishing-health live" data-publishing-healthy><div><strong>채널 운영 원장 확인 완료</strong><span>계정 · OAuth · 자동게시 · 최근 작업을 같은 화면에서 확인합니다.</span></div></div>';
  $('mainPanel').innerHTML=`
    <div class="publishing-toolbar" data-publishing-quick-actions>
      <a class="button primary" href="#storeChannelAccounts">+ 게시계정 등록</a>
      <a class="button" href="#storePublishPolicy">자동게시 정책</a>
      <a class="button" href="${BBQCG?ADMIN_BASE:STORE_BASE}/marketing">Marketing AI</a>
    </div>
    ${healthNotice}
    ${OVERVIEW_HTML(overviewModel)}
    <section class="publishing-section" data-publishing-operations>
      <h2>채널 운영현황</h2>
      <p class="panel-lead">등록 계정과 연결 상태를 먼저 확인합니다. 정상 연결은 다시 인증하지 않고 저장된 Vault 연결을 재사용합니다.</p>
      <div class="service-list">${rows||'<div class="empty"><strong>등록된 게시계정이 없습니다.</strong>아래에서 첫 게시계정을 등록할 수 있습니다.</div>'}</div>
      <h2 style="margin-top:18px">실제 연결 채널</h2>
      <div class="service-list">${channelRows||'<div class="empty"><strong>인증 완료된 채널이 없습니다.</strong>최초 연결이 필요한 계정만 인증을 진행합니다.</div>'}</div>
    </section>
    <details class="publishing-detail" id="storeChannelAccounts">
      <summary>게시계정 등록 · 연결</summary>
      <div class="publishing-detail-body"><p class="panel-lead">채널을 선택해 계정 식별자만 등록합니다. 비밀번호·토큰은 저장하지 않습니다.</p><form id="storeChannelAccountForm" class="trade-form"><div class="trade-grid"><label>채널<select name="provider">${targetOptions}</select></label><label>계정 ID / 이메일<input name="account" required maxlength="240"></label><label>표시 이름<input name="displayName" maxlength="160"></label></div><div class="actions"><button class="button primary" type="submit">계정 등록</button></div></form></div>
    </details>
    <details class="publishing-detail" id="storePublishPolicy">
      <summary>자동게시 정책</summary>
      <div class="publishing-detail-body"><form id="storePublishPolicyForm" class="trade-form"><div class="trade-grid"><label>운영 모드<select name="mode"><option value="review" ${policy.mode==='review'?'selected':''}>검토 후 게시</option><option value="assisted" ${policy.mode==='assisted'?'selected':''}>보조 자동화</option><option value="autonomous" ${policy.mode==='autonomous'?'selected':''}>자율 게시</option></select></label><label>일일 총 한도<input name="maxDailyPosts" type="number" min="1" max="100" value="${Number(policy.maxDailyPosts||3)}"></label></div><div class="actions"><button class="button" type="submit">정책 저장</button></div></form></div>
    </details>
    <details class="publishing-detail publishing-formats"><summary>지원 채널 · 게시형식</summary><div class="publishing-detail-body"><div class="service-list">${catalogRows}</div></div></details>
    <details class="publishing-detail" id="storeRecentJobs"><summary>최근 게시 작업${jobs.length?' · '+jobs.length+'건':''}</summary><div class="publishing-detail-body">${jobRows?`<div class="table-wrap"><table><thead><tr><th>상태</th><th>예약</th><th>게시</th><th>오류</th></tr></thead><tbody>${jobRows}</tbody></table></div>`:'<div class="empty">게시 작업이 없습니다.</div>'}</div></details>
  `;
  if(EMBED==='my'){const quick=$('mainPanel').querySelector('[data-publishing-quick-actions]');if(quick)quick.hidden=true;mountPanelTabs([['overview','채널 계정','[data-publishing-operations],#storeChannelAccounts,.publishing-formats'],['settings','자동게시 정책','#storePublishPolicy'],['jobs','게시 기록','#storeRecentJobs'],['growth','검색·홍보','#tenantAutoOverview']],{key:'publishTab',label:'채널관리 메뉴',attr:'data-cct-tab'})}
  OVERVIEW_BIND($('tenantAutoOverview'));
  const retryPublishing=$('retryPublishing');if(retryPublishing)retryPublishing.onclick=()=>publishingPanel();
  $('storeChannelAccountForm').onsubmit=async e=>{e.preventDefault();try{const fd=new FormData(e.currentTarget),provider=String(fd.get('provider')||''),account=String(fd.get('account')||'').trim(),displayName=String(fd.get('displayName')||'').trim(),target=CHANNEL_TARGETS.get(provider),map=storeRegistryProvider(provider);if(provider==='youtube'&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(account))throw new Error('YouTube는 인증할 Google 이메일을 입력해 주세요.');const capabilities=target?.automationAdapter?['channel.publish']:provider==='naver_blog'?['channel.share']:['channel.manage'];setState('계정 등록 중');await externalAccountCall('/accounts',{method:'POST',body:JSON.stringify({workspaceSlug:SLUG,provider:map.provider,serviceKey:map.serviceKey,providerAccountId:account,loginHint:provider==='youtube'?account:'',displayName:displayName||account,connectionMode:map.connectionMode,capabilities,authorityRef:`store:${STORE_ID}`})});await publishingPanel()}catch(err){$('pageCopy').textContent=err.message;setState('계정 등록 확인 필요','warn')}};
  document.querySelectorAll('[data-store-auth]').forEach(b=>b.onclick=async()=>{try{const a=accounts.find(x=>String(x.id)===String(b.dataset.storeAuth));if(!a)throw new Error('등록 계정을 찾을 수 없습니다.');setState('외부 인증 준비');await startStoreChannelAuth(b.dataset.provider,a)}catch(err){$('pageCopy').textContent=err.message;setState('인증 확인 필요','warn')}});
  document.querySelectorAll('[data-store-channel]').forEach(form=>form.onsubmit=async e=>{e.preventDefault();try{const fd=new FormData(form);setState('채널 설정 저장 중');await publishChannel(`/v1/channels/${encodeURIComponent(form.dataset.storeChannel)}/settings`,{method:'PUT',body:JSON.stringify({autoPublishEnabled:fd.get('autoPublishEnabled')==='on',maxPostsPerDay:Number(fd.get('maxPostsPerDay')||0),timezone:'Asia/Seoul'})});await publishingPanel()}catch(err){$('pageCopy').textContent=err.message;setState('설정 확인 필요','warn')}});
  $('storePublishPolicyForm').onsubmit=async e=>{e.preventDefault();try{const fd=new FormData(e.currentTarget);setState('정책 저장 중');await publishChannel('/v1/policy',{method:'PUT',body:JSON.stringify({mode:fd.get('mode'),maxDailyPosts:Number(fd.get('maxDailyPosts')||3),allowedProviders:(CHANNEL_CATALOG||[]).filter(target=>target.automationAdapter).map(target=>target.id),quietHours:{timezone:'Asia/Seoul',start:'08:00',end:'22:00'}})});await publishingPanel()}catch(err){$('pageCopy').textContent=err.message;setState('정책 확인 필요','warn')}};setState(failures.length?'일부 연결 확인 필요':'채널 · 게시',failures.length?'warn':'live')}catch(e){if(e.status===401)return loginPanel();$('summaryCards').innerHTML=[card('채널 · 게시','확인 필요','연결 상태'),card('다시 확인','가능','재로그인 없이 복구')].join('');$('mainPanel').innerHTML=`<div class="empty publishing-error"><strong>게시채널 확인 필요</strong>${esc(e.message)}<div class="actions"><button class="button primary" id="retryPublishing" type="button">다시 확인</button><a class="button" href="${ADMIN_BASE}/connections">연결관리</a></div></div>`;const retryPublishing=$('retryPublishing');if(retryPublishing)retryPublishing.onclick=()=>publishingPanel();setState('확인 필요','warn')}}
  function marketingPanel(){
    if(['bbqcg','jadam','pizzamaru','yogurt'].includes(SLUG)){
      $('mainPanel').innerHTML='<div class="store-promo">'+(promoBody()||'<div class="m-empty"><strong>이번 주 홍보 초안을 준비하고 있습니다.</strong></div>')+'</div>';
      const link=$('mainPanel').querySelector('.m-promo-head .m-link');
      if(link){if(BBQCG){link.href=embedHref(ADMIN_BASE+'/publishing');link.removeAttribute('target');}else link.textContent='Marketing AI 전체 화면'}
      bindPromo();if(!state.promo&&!state.promoLoading&&!state.promoError)loadPromo(true);
      return;
    }
    $('mainPanel').innerHTML=`<h2>${esc(STORE_NAME)} Marketing AI</h2><p class="panel-lead">다른 점포와 데이터·권한이 분리된 이 점포 전용 마케팅 운영공간입니다.</p><div class="actions"><a class="button primary" href="${STORE_BASE}/marketing">전용 Marketing AI 열기</a><a class="button" href="${ADMIN_BASE}/publishing">채널 · 게시</a></div>`}
  
  function bbqCgHandbookPanel(){
    const sections=[
      {id:'recipe',label:'조리 레시피',title:'조리 절차 요약카드',status:'본사 최신 조리지침 확인 후 승인',source:'BBQ 치킨대학 공식 교육자료 · 관리자 검토 필요',lines:['해당 제품 및 교육자료의 문서번호: __________','사전 준비물·도구: ____________________','공식 교육자료에 따른 조리 순서: __________','기준 시간·온도·주의사항: 본사 원본 확인 후 기입','작성자: ______  승인자: ______  확인일: ______']},
      {id:'hygiene',label:'위생·안전',title:'위생·안전 점검카드',status:'일반 점검 양식 · 매장 기준 확인',source:'식품안전나라 / 본사 위생안전 지침',lines:['손 위생 및 보호구 사용 상태 확인','원재료·완제품 교차오염 예방','식재료 보관·표시 및 냉장·냉동 상태 확인','조리도구·작업대 세척 및 소독','안전사고 위험요소와 이상 발생 시 조치 보고']},
      {id:'law',label:'법령·의무사항',title:'법령·의무사항 확인카드',status:'참고용 · 적용 규정 최신 확인 필요',source:'국가법령정보센터 / 식품안전나라',lines:['영업신고 및 관련 증빙의 현재 상태 확인','위생교육 등 적용되는 법정 의무 확인','식품 표시·원산지·알레르기 정보 적용 범위 확인','노동·사업장 안전 관련 의무 확인','법정 의무와 본사 운영권고를 구분하여 기록']},
      {id:'daily',label:'일일점검',title:'개점·마감 일일점검',status:'직원 확인용 양식',source:'매장 자체 운영 체크리스트',lines:['개점 전 시설·도구 및 청결 확인','원재료 입고·보관·유통기한 확인','주문·배달앱 및 연락수단 작동 확인','마감 시 설비·화기·전기 안전 확인','이상사항·조치자·확인자 기록']},
      {id:'print',label:'인쇄 관리',title:'출력·부착 관리',status:'출력 양식 · 이력 자동저장 아님',source:'BBQ 무안청계점 내부 기록용',lines:['문서 버전과 승인 상태 확인','브라우저 인쇄에서 A4 또는 A5 선택','표지·카드에 수정일과 담당자 기입','법령·본사 지침 변경 시 최신판으로 교체','교체일·부착 위치·기존 인쇄물 회수 기록']}
    ];

    // The menu names are from this authenticated store's existing canonical menu RPC.
    // Never invent products, recipes or legal portion thresholds.
    const canonicalMenus=(Array.isArray(state.menu?.menu)?state.menu.menu:[])
      .filter(item=>String(item?.id||'').trim()&&String(item?.name||'').trim())
      .map(item=>({id:String(item.id),name:String(item.name),category:String(item.category||'')}));
    const selectedMenuNames=new Map(canonicalMenus.map(item=>[item.id,item.name]));
    const menuSelector='<label class="bbqcg-card-field">실제 등록된 메뉴 선택<select data-bbq-card-menu aria-label="실제 등록된 메뉴 선택"><option value="">메뉴 선택 · 미확인</option>'
      +canonicalMenus.map(item=>'<option value="'+esc(item.id)+'">'+esc(item.name)+(item.category?' · '+esc(item.category):'')+'</option>').join('')
      +'</select></label>';
    const noMenu='<p class="bbqcg-card-warning">'+(canonicalMenus.length?'':'현재 매장 기준메뉴 원장이 없습니다. 실제 메뉴 등록 후 작성하세요.')+'</p>';
    const editorField=(label,key,kind='input',type='text')=>'<label class="bbqcg-card-field">'+label+(kind==='textarea'
      ?'<textarea data-bbq-field="'+key+'" rows="3" maxlength="1200" placeholder="본사 승인 자료 확인 후 입력"></textarea>'
      :'<input data-bbq-field="'+key+'" type="'+type+'" '+(type==='number'?'min="0" max="100000" step="0.1" ':'')+'maxlength="240" placeholder="확인 후 입력">')+'<span class="bbqcg-print-value" data-bbq-print-value="'+key+'">미입력</span></label>';
    const tabs=[...sections,{id:'menuRecipe',label:'메뉴별 레시피'},{id:'portion',label:'정량·용량표시'}];
    const recipeFields=editorField('공식 문서번호·출처','source')
      +editorField('승인 버전·확인일','revision')
      +editorField('재료·준비사항 (승인 내용만)','ingredients','textarea')
      +editorField('조리 단계 (승인 내용만)','steps','textarea')
      +editorField('안전·알레르기 주의사항','safety','textarea')
      +editorField('확인자·승인자','approver');
    const portionFields='<label class="bbqcg-card-field">표시 대상 분류<select data-bbq-field="kind"><option value="">대상 확인 필요</option><option value="chicken">치킨·닭고기 메뉴</option><option value="side">사이드·음료·기타</option></select><span class="bbqcg-print-value" data-bbq-print-value="kind">미입력</span></label>'
      +editorField('이전 고객 표시량','previous','input','number')
      +editorField('현재 고객 표시량','declared','input','number')
      +editorField('실제 계량 제공량','measured','input','number')
      +'<label class="bbqcg-card-field">단위<select data-bbq-field="unit"><option value="g">g</option><option value="mL">mL</option><option value="개">개</option><option value="호">호(원료육 중량범위)</option></select><span class="bbqcg-print-value" data-bbq-print-value="unit">미입력</span></label>'
      +'<label class="bbqcg-card-field">계량 기준<select data-bbq-field="stage"><option value="">단계 확인 필요</option><option value="조리 전">조리 전</option><option value="조리 후">조리 후</option><option value="포장 후">포장 후</option></select><span class="bbqcg-print-value" data-bbq-print-value="stage">미입력</span></label>'
      +editorField('메뉴판·배달앱 표시 문구(g/호수 등)','displayCopy')
      +editorField('표시 확인 위치(매장·배달앱·온라인)','displayScope')
      +editorField('조리 전 원료육·입고 확인 근거','weightSource')
      +editorField('계량일·측정자','checker')+editorField('본사·매장 승인 근거','approval');
    const extraCard=(id,title,lead,fields)=>'<article class="bbqcg-paper-card" data-bbq-card="'+id+'" role="tabpanel" id="bbqcg-tab-'+id+'">'
      +'<header><small>BBQ 무안청계점 · 관리자 전용 · 미승인 초안</small><h3>'+title+'</h3><p>'+lead+'</p></header>'
      +(id==='portion'?'<p class="bbqcg-card-policy">치킨 중량표시제: BBQ 등 적용 브랜드는 조리 전 원료육 중량을 g 또는 호수 기준으로 매장 메뉴판·배달앱·온라인 주문에 표시합니다. 시행 2025-12-15, 계도종료 2026-06-30. 부분육·예외 표시 방식은 공식 매뉴얼로 확인하세요. <a href="https://www.korea.kr/news/policyNewsView.do?newsId=148955694" target="_blank" rel="noopener noreferrer">정부 안내</a></p>':'')
      +'<div class="bbqcg-card-editor">'+menuSelector+noMenu+'<p><strong>선택 메뉴:</strong> <span data-bbq-selected-menu>미확인</span></p>'
      +'<div class="bbqcg-card-fields">'+fields+'</div>'
      +(id==='portion'?'<p class="bbqcg-card-result" data-bbq-portion-result role="status" aria-live="polite">기준량·계량량 미확인 · 자동 법령판정 없음</p>':'')
      +'<p class="bbqcg-card-warning">이 입력은 서버·브라우저 저장소에 저장되지 않습니다. 다른 메뉴 선택·화면 이동·새로고침 전에 인쇄하세요. 본사 비공개 원문을 무단 공개하지 마세요.</p></div>'
      +'<footer><span>실측·원본 확인 후 매장 책임자 승인</span></footer>'
      +'<div class="bbqcg-card-actions"><button type="button" data-bbq-print="'+id+'">이 카드 인쇄</button></div></article>';
    const extraCards=extraCard('menuRecipe','메뉴별 레시피 확인카드','본사 승인된 최신 조리지침을 기준으로 작성하며 임의 조리값을 제시하지 않습니다.',recipeFields)
      +extraCard('portion','정량·용량표시 점검카드','슈링크플레이션 예방을 위한 내부 비교표입니다. 공개 표시량·계량 단계·단위가 일치하는지 확인하고 변경 시 별도 승인·고지를 검토하세요.',portionFields);

    const baseDate=new Date().toLocaleDateString('ko-KR');
    const cards=sections.map(x=>`<article class="bbqcg-paper-card" data-bbq-card="${esc(x.id)}" role="tabpanel" id="bbqcg-tab-${esc(x.id)}"><header><small>BBQ 무안청계점 · 관리자 전용</small><h3>${esc(x.title)}</h3><p><strong>상태</strong> ${esc(x.status)}</p><p><strong>출처</strong> ${esc(x.source)}</p><p><strong>버전</strong> 초안 v0.1 · <strong>출력일</strong> ${esc(baseDate)}</p></header><ol>${x.lines.map(line=>`<li>${esc(line)}</li>`).join('')}</ol><footer><span>확인 직원: __________________</span><span>책임자 승인: __________________</span></footer><div class="bbqcg-card-actions"><button type="button" data-bbq-print="${esc(x.id)}">이 카드 인쇄</button></div></article>`).join('');
    $('mainPanel').innerHTML=`<div id="bbqcgHandbook" class="bbqcg-handbook"><h2>매장업무 · 인쇄카드</h2><p class="panel-lead">본사 교육자료의 조리법은 허락 없이 복제하지 않습니다. 승인 전 카드에는 비공개 상세 조리법·시간·온도를 기재하지 않으며 일반 양식만 제공합니다.</p><div class="bbqcg-handbook-tabs" role="tablist" aria-label="업무카드 구분">${tabs.map((x,i)=>`<button type="button" role="tab" data-bbq-tab="${esc(x.id)}" aria-controls="bbqcg-tab-${esc(x.id)}" aria-selected="${i===0?'true':'false'}">${esc(x.label)}</button>`).join('')}</div><div class="bbqcg-card-set">${cards}${extraCards}</div><div class="bbqcg-print-controls"><button id="bbqcgPrintAll" type="button">전체 카드 인쇄</button><small>용지 A4/A5는 브라우저 인쇄 설정에서 선택하세요. 출력기록은 자동 저장되지 않습니다.</small><p>규정 확인: <a href="https://www.foodsafetykorea.go.kr/" target="_blank" rel="noopener noreferrer">식품안전나라</a> · <a href="https://www.law.go.kr/" target="_blank" rel="noopener noreferrer">국가법령정보센터</a></p></div></div>`;

    // 아래 전체가 root 를 쓰므로 여기서 먼저 정한다(뒤에서 선언해 「매장업무」 화면이 열리지 않던 오류, 2026-12-28).
    const root=$('bbqcgHandbook');
    for(const select of root.querySelectorAll('[data-bbq-card-menu]')){
      const card=select.closest('[data-bbq-card]');
      const fields=[...card.querySelectorAll('[data-bbq-field]')];
      const field=name=>card.querySelector('[data-bbq-field="'+name+'"]');
      const update=()=>{
        const chosen=selectedMenuNames.get(select.value)||'미확인';
        card.querySelector('[data-bbq-selected-menu]').textContent=chosen;
        for(const input of fields){
          const preview=input.closest('.bbqcg-card-field')?.querySelector('[data-bbq-print-value]');
          if(preview){
            const value=input.tagName==='SELECT'?input.options[input.selectedIndex]?.textContent:String(input.value||'');
            // Safe DOM text, never execute/parse approved-source recipe notes as HTML.
            preview.textContent=String(value||'').trim()||'미입력';
          }
        }
        if(card.dataset.bbqCard!=='portion')return;
        const positive=name=>{const raw=field(name)?.value||'';const value=Number(raw);return raw!==''&&Number.isFinite(value)&&value>0?value:null};
        const previous=positive('previous'),declared=positive('declared'),measured=positive('measured');
        const unit=field('unit').value,stage=field('stage').value,kind=field('kind').value;
        const notes=[];
        if(!select.value)notes.push('메뉴 미선택');
        if(kind==='chicken'){
          if(stage!=='조리 전')notes.push('치킨 중량표시: 조리 전 원료육 기준 확인 필요');
          if(unit==='mL')notes.push('치킨 중량표시 단위는 g 또는 호수 기준');
          if(unit==='개')notes.push('부분육 개수표시 예외 요건·본사 지침 확인 필요');
          if(unit==='호')notes.push('호수별 원료육 g 중량범위·본사 승인 문구 확인 필요');
          if(!String(field('displayCopy').value||'').trim())notes.push('고객 표시 문구 미확인');
          if(!String(field('displayScope').value||'').trim())notes.push('매장·배달앱·온라인 표시 확인 필요');
        }else if(!kind)notes.push('치킨 중량표시 적용 대상 여부 확인 필요');
        const comparable=Boolean(kind&&(kind!=='chicken'||(stage==='조리 전'&&unit==='g')));
        if(kind==='chicken'&&!comparable)notes.push('치킨 중량의 증감률·실측 차이 계산은 조리 전 g 기준만 지원');
        if(comparable&&previous!==null&&declared!==null){
          const rate=(100*(declared-previous)/previous).toFixed(1);
          notes.push('이전 표시량 대비 '+(declared<previous?'감소 · 승인·고지 확인 필요':declared>previous?'증가':'동일')+' ('+rate+'%)');
        }else notes.push('이전·현재 표시량 비교 미확인');
        if(comparable&&declared!==null&&measured!==null&&stage){
          notes.push('현재 표시 대비 실제 계량 '+(measured-declared).toFixed(1)+unit+' · '+stage+' · '+(measured<declared?'차이 확인 필요':'계량 기록 확인'));
        }else notes.push('동일 기준의 실측·표시 대조 미확인');
        notes.push('법령 위반 자동 판정 아님');
        card.querySelector('[data-bbq-portion-result]').textContent=notes.join(' / ');
      };
      select.addEventListener('change',()=>{
        // Prevent previous menu's private draft from appearing on a different menu.
        for(const input of fields){if(input.tagName==='SELECT')input.selectedIndex=0;else input.value=''}
        update();
      });
      card.addEventListener('input',update);
      card.addEventListener('change',update);
      update();
    }

    const selectTab=id=>{root.querySelectorAll('[data-bbq-tab]').forEach(b=>b.setAttribute('aria-selected',b.dataset.bbqTab===id?'true':'false'));root.querySelectorAll('[data-bbq-card]').forEach(c=>{c.hidden=c.dataset.bbqCard!==id})};
    root.querySelectorAll('[data-bbq-tab]').forEach(b=>b.addEventListener('click',()=>selectTab(b.dataset.bbqTab)));
    const preparePrint=id=>{
      root.dataset.printTarget=id;document.body.classList.add('bbqcg-print-mode');
      const done=()=>{document.body.classList.remove('bbqcg-print-mode');delete root.dataset.printTarget;window.removeEventListener('afterprint',done)};
      window.addEventListener('afterprint',done);try{window.print()}catch{done()}
    };
    root.querySelectorAll('[data-bbq-print]').forEach(b=>b.addEventListener('click',()=>preparePrint(b.dataset.bbqPrint)));
    $('bbqcgPrintAll').addEventListener('click',()=>preparePrint('all'));
    selectTab('recipe');
  }

  function workPanel(){if(SLUG==='bbqcg')return bbqCgHandbookPanel();const op=state.snapshot?.operations||{};$('mainPanel').innerHTML=`<h2>매장업무</h2><div class="mini-grid"><div class="mini"><small>우선 행동</small><strong>${num(op.highPriorityActions)}</strong></div><div class="mini"><small>승인 대기</small><strong>${num(op.pendingApprovals)}</strong></div></div><div class="note">가격변경·환불·외부메시지·주문변경처럼 고객이나 금전에 영향을 주는 행동은 자동 확정하지 않습니다.</div>`}
  function financePanel(){const f=state.snapshot?.finance||{};$('mainPanel').innerHTML=`<h2>비용 · 정산</h2><div class="mini-grid"><div class="mini"><small>비용</small><strong>${won(f.costTotal)}</strong></div><div class="mini"><small>마케팅비</small><strong>${won(f.marketingSpend)}</strong></div><div class="mini"><small>현금 유입</small><strong>${won(f.cashIn)}</strong></div><div class="mini"><small>추정 영업마진</small><strong>${f.estimatedOperatingMargin==null?'—':esc(f.estimatedOperatingMargin+'%')}</strong></div></div><div class="note">${f.connected?'읽기 전용 재무 집계가 연결되어 있습니다.':'재무 원장이 연결되지 않아 값을 추정하지 않습니다.'}</div>`}
  function connectionsPanel(){
    const labels={supabase_orders:'EKODI Orders',pos_bridge:'POS Bridge',ddangyo:'땡겨요',baemin:'배달의민족',yogiyo:'요기요',mukkebi:'먹깨비',coupang_eats:'쿠팡이츠',daangn:'당근 주문',naver_order:'네이버 주문'};
    const ops=operationalStatus();
    const menuChannels=Array.isArray(state.menu?.channels)?state.menu.channels:[];
    const providerRow=provider=>{const menu=menuChannels.find(x=>x.provider===provider)||{};const generic=(state.connector?.connectors||[]).find(x=>x.provider===provider)||{};const status=menu.connection_status||generic.status||'setup_required';const source=menu.source_kind||'';const write=providerWriteReady(provider);const detail=write?'실제 메뉴 쓰기 가능':status==='partner_required'?'플랫폼 파트너/API 권한 필요':status==='setup_required'?'연결 설정 필요':source?`데이터 출처 ${sourceLabel(source)}`:'공식 연결 또는 승인된 Bridge가 필요합니다.';return `<div class="service-row"><div><strong>${esc(labels[provider])}</strong><p>${esc(detail)}${menu.last_synced_at?` · 최근 동기화 ${esc(new Date(menu.last_synced_at).toLocaleString('ko-KR'))}`:''}</p></div><span class="tag ${write?'live':status==='active'||status==='ready'?'warn':'bad'}">${write?'쓰기 가능':status==='partner_required'?'파트너 필요':status==='active'||status==='ready'?'읽기 연결':'연결 필요'}</span></div>`};
    const platformRows=PLATFORM_ORDER.map(providerRow).join('');
    const internalRows=['supabase_orders','pos_bridge'].map(provider=>{const c=(state.connector?.connectors||[]).find(x=>x.provider===provider)||{status:'setup_required'};return `<div class="service-row"><div><strong>${esc(labels[provider])}</strong><p>${c.lastSuccessAt?'마지막 성공 '+esc(new Date(c.lastSuccessAt).toLocaleString('ko-KR')):'공식 연결 또는 승인된 Bridge가 필요합니다.'}</p></div>${statusTag(c.status)}</div>`}).join('');
    $('mainPanel').innerHTML=`<h2>데이터 연결</h2><p class="panel-lead">배달플랫폼 직접 연동은 공식 API·파트너 계약이 확인된 경우에만 활성화합니다. 자격정보는 메뉴 원장에 저장하지 않습니다.</p><div class="menu-readiness ${ops.writeReady?'warn':'bad'}"><div><small>배달앱 쓰기 준비</small><strong>${ops.writeReady} / ${ops.external.length} 플랫폼</strong><p>${ops.writeReady?'연결된 플랫폼만 메뉴 일괄변경 대상으로 활성화됩니다.':'현재 실제 메뉴 변경이 가능한 배달플랫폼 연결은 없습니다.'}</p></div><a class="button" href="${ADMIN_BASE}/menu">통합 메뉴관리</a></div><h3>배달플랫폼</h3><div class="service-list">${platformRows}</div><h3>내부 연결</h3><div class="service-list">${internalRows}</div><div class="actions"><button class="button primary" id="syncOrders" type="button">EKODI Orders 다시 동기화</button></div><div class="note">partner_required는 시스템 오류가 아니라 외부 플랫폼의 파트너/API 권한이 아직 연결되지 않은 상태입니다. 연결 전에는 실제 메뉴 변경을 성공으로 표시하지 않습니다.</div>`;
    $('syncOrders').onclick=async()=>{const b=$('syncOrders');b.disabled=true;b.textContent='동기화 중';try{await control('/api/marketing/connectors/supabase-orders/sync',{method:'POST',body:JSON.stringify({store:STORE_ID})});await loadData();setState('동기화 완료','live')}catch(e){$('pageCopy').textContent=e.message;setState('확인 필요','warn')}finally{b.disabled=false;b.textContent='EKODI Orders 다시 동기화'}};
  }
  async function siteChromeApi(options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const u=new URL(SITE_CHROME_API);u.searchParams.set('subject_key',SLUG);const x=await fetch(u,{...options,headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(options.headers||{})},cache:'no-store'});const d=await x.json().catch(()=>({}));if(!x.ok)throw Object.assign(new Error(d.error||`site_chrome_${x.status}`),{status:x.status});return d}
  function siteChromeForm(d={}){const h=d.header||{},f=d.footer||{},o=f.operator||{},c=f.contact||{},links=Array.isArray(f.legalLinks)?f.legalLinks:[],link=k=>links.find(x=>x.i18n===k)?.href||'';return `<form id="siteChromeForm"><div class="site-grid"><label class="site-field"><strong>사이트명</strong><input name="siteName" value="${esc(h.siteName||STORE_NAME)}"></label><label class="site-field"><strong>헤더 한줄소개</strong><input name="tagline" value="${esc(h.tagline||'')}"></label><label class="site-field"><strong>홈 주소</strong><input name="homeUrl" value="${esc(h.homeUrl||STORE_BASE)}"></label><label class="site-field"><strong>회계공지 메뉴 노출</strong><select name="accountingNotice"><option value="true"${h.accountingNotice===false?'':' selected'}>공개</option><option value="false"${h.accountingNotice===false?' selected':''}>숨김</option></select></label><label class="site-field"><strong>푸터 브랜드</strong><input name="brand" value="${esc(f.brand||STORE_NAME)}"></label><label class="site-field"><strong>운영자명</strong><input name="operatorName" value="${esc(o.name||'에코디비즈')}"></label><label class="site-field"><strong>대표자</strong><input name="representative" value="${esc(o.representative||'')}"></label><label class="site-field site-wide"><strong>주소</strong><input name="address" value="${esc(c.address||'')}"></label><label class="site-field"><strong>이메일</strong><input name="email" type="email" value="${esc(c.email||'')}"></label><label class="site-field site-wide"><strong>저작권 문구</strong><input name="copyright" value="${esc(f.copyright||'')}"></label></div><div class="actions"><button class="button primary" type="submit">헤더 · 푸터 저장</button><a class="button" href="${STORE_BASE}" target="_blank" rel="noopener">사이트 확인</a></div></form>`}
  async function siteChromePanel(){setState('헤더 · 푸터 확인 중');try{let current=await siteChromeApi();$('summaryCards').innerHTML=[card('사이트',current.siteName||STORE_NAME,current.abbreviation||'store'),card('설정',current.source==='site'?'개별설정':'기본값',`v${current.version||1}`),card('공개주소',current.canonicalPath||STORE_BASE,'ekodi.kr')].join('');$('mainPanel').innerHTML='<h2>헤더 · 푸터</h2><p class="panel-lead">이 설정은 이 매장 사이트에만 적용되며 최고관리자와 같은 원장을 사용합니다.</p>'+siteChromeForm(current);$('siteChromeForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries()),email=v.email||current.footer?.contact?.email||'';current=await siteChromeApi({method:'PUT',body:JSON.stringify({header:{...(current.header||{}),siteName:v.siteName,tagline:v.tagline,homeUrl:v.homeUrl,accountingNotice:v.accountingNotice!=='false'},footer:{...(current.footer||{}),brand:v.brand,operator:{...(current.footer?.operator||{}),name:v.operatorName,representative:v.representative},contact:{...(current.footer?.contact||{}),address:v.address,email,emailHref:'mailto:'+email},copyright:v.copyright}})});await siteChromePanel()};setState('관리 가능','live')}catch(err){$('mainPanel').innerHTML=`<div class="empty"><strong>헤더 · 푸터 설정을 불러오지 못했습니다.</strong>${esc(err.message)}</div>`;setState('확인 필요','warn')}}
  function sitePanel(){
    if(BBQCG)return bbqSitePanel();
    const d=state.site||{},aliases=Array.isArray(d.alias_slugs)?d.alias_slugs.join(', '):'';
    const sel=(v,c)=>v===c?'selected':'';
    const deliveryUrl=provider=>{const row=(Array.isArray(d.delivery_channels)?d.delivery_channels:[]).find(x=>x.provider===provider);return String(row?.public_order_url||'')};
    $('summaryCards').innerHTML=[card('사용자 사이트',d.status==='active'?'활성':'일시중지',d.canonical_url||''),card('생성 방식','Workspace 자동','파일 복제 없음'),card('정식 주소',d.canonical_slug||workspaceSlug,'공통 Shell'),card('생성 시점',d.provisioned_at?new Date(d.provisioned_at).toLocaleDateString('ko-KR'):'확인 필요','slug 할당 시')].join('');
    $('mainPanel').innerHTML=`<h2>사용자 사이트 설정</h2><p class="panel-lead">점포별 앱을 복제하지 않습니다. 정식 Workspace slug가 할당되면 공통 사용자 Shell이 이 점포의 store/workspace ID와 설정을 읽어 사용자 사이트를 자동 구성합니다.</p><form id="siteForm"><div class="site-grid"><label class="site-field"><strong>생성 방식</strong><input value="Workspace 자동" readonly><span class="panel-lead">회원가입만으로는 생성되지 않습니다.</span></label><label class="site-field"><strong>사이트 상태</strong><select name="status"><option value="active" ${sel('active',d.status)}>활성</option><option value="paused" ${sel('paused',d.status)}>일시중지</option></select></label><label class="site-field"><strong>정식 주소</strong><input value="${esc(d.canonical_url||`https://ekodi.kr/${workspaceSlug}`)}" readonly></label><label class="site-field"><strong>화면 테마</strong><select name="page_theme"><option value="default" ${sel('default',d.page_theme)}>기본</option><option value="jadam" ${sel('jadam',d.page_theme)}>자담치킨</option><option value="pizzamaru" ${sel('pizzamaru',d.page_theme)}>피자마루</option><option value="yogurt" ${sel('yogurt',d.page_theme)}>요거트퍼플</option></select></label><label class="site-field"><strong>페이지 성격 문구</strong><input name="page_kicker" maxlength="80" value="${esc(d.page_kicker||'')}"></label><label class="site-field"><strong>별칭 주소</strong><input name="alias_slugs" value="${esc(aliases)}" placeholder="예: yogurtpurple"><span class="panel-lead">쉼표로 구분합니다. 정식 Workspace 주소와 충돌할 수 없습니다.</span></label><label class="site-field site-wide"><strong>사용자페이지 설명</strong><textarea name="page_lead" maxlength="320" rows="3">${esc(d.page_lead||'')}</textarea></label><label class="site-field site-wide"><strong>문서 설명</strong><textarea name="page_description" maxlength="240" rows="2">${esc(d.page_description||'')}</textarea></label></div><div class="actions"><button class="button primary" type="submit">설정 저장</button><a class="button" href="${esc(d.canonical_url||`https://ekodi.kr/${workspaceSlug}`)}" target="_blank" rel="noopener">사용자 사이트 열기</a></div></form><form id="storefrontForm" class="site-lifecycle"><h2>고객 공개정보 · 주문 연결</h2><p class="panel-lead">고객 화면에 노출할 주소·전화번호와 검증된 배달앱 주문 URL만 관리합니다. 내부 연결상태는 공개하지 않습니다.</p><div class="site-grid"><label class="site-field site-wide"><strong>매장 주소</strong><input name="public_address" value="${esc(d.public_address||'')}" placeholder="고객에게 공개할 매장 주소"></label><label class="site-field"><strong>전화번호</strong><input name="public_phone" value="${esc(d.public_phone||'')}" placeholder="061-000-0000"></label><label class="site-field"><strong>땡겨요 주문 URL</strong><input name="ddangyo_url" type="url" value="${esc(deliveryUrl('ddangyo'))}" placeholder="https://..."></label><label class="site-field"><strong>배달의민족 주문 URL</strong><input name="baemin_url" type="url" value="${esc(deliveryUrl('baemin'))}" placeholder="https://..."></label><label class="site-field"><strong>쿠팡이츠 주문 URL</strong><input name="coupang_eats_url" type="url" value="${esc(deliveryUrl('coupang_eats'))}" placeholder="https://..."></label><label class="site-field"><strong>요기요 주문 URL</strong><input name="yogiyo_url" type="url" value="${esc(deliveryUrl('yogiyo'))}" placeholder="https://..."></label><label class="site-field"><strong>먹깨비 주문 URL</strong><input name="mukkebi_url" type="url" value="${esc(deliveryUrl('mukkebi'))}" placeholder="https://..."></label><label class="site-field"><strong>당근 주문 URL</strong><input name="daangn_url" type="url" value="${esc(deliveryUrl('daangn'))}" placeholder="https://..."></label><label class="site-field"><strong>네이버 주문 URL</strong><input name="naver_order_url" type="url" value="${esc(deliveryUrl('naver_order'))}" placeholder="https://..."></label></div><div class="actions"><button class="button primary" type="submit">고객 공개정보 저장</button><a class="button" href="${esc(d.canonical_url||`https://ekodi.kr/${workspaceSlug}`)}" target="_blank" rel="noopener">고객페이지 확인</a></div></form><section class="site-lifecycle"><h2>구조적 생성 시점</h2><div class="service-list"><div class="service-row"><div><strong>1. EKODI 가입</strong><p>Person / EKODI ID만 생성합니다. 가입만으로 점포 사이트는 만들지 않습니다.</p></div><span class="tag">IDENTITY</span></div><div class="service-row"><div><strong>2. 점포 Workspace 생성</strong><p>Store/Workspace와 소유자·관리자 권한을 분리해 생성합니다.</p></div><span class="tag">WORKSPACE</span></div><div class="service-row"><div><strong>3. 정식 slug 할당</strong><p>operating_space_slug가 확정되는 순간 사용자 사이트가 공통 Shell에 자동 프로비저닝됩니다.</p></div><span class="tag live">AUTO</span></div><div class="service-row"><div><strong>4. 개별 서비스 활성화</strong><p>Marketing AI 같은 서비스는 실제 사용 시점에 필요한 프로필만 JIT로 연결합니다.</p></div><span class="tag">JIT</span></div></div></section>`;
    $('siteForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries());const aliasSlugs=String(v.alias_slugs||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);setState('사이트 설정 저장 중');try{state.site=await rpc('update_store_user_site_settings',{p_slug:workspaceSlug,p_status:v.status,p_page_kicker:v.page_kicker,p_page_lead:v.page_lead,p_page_theme:v.page_theme,p_page_description:v.page_description,p_alias_slugs:aliasSlugs});sitePanel();setState('사용자 사이트 관리','live')}catch(err){$('pageCopy').textContent=err.message;setState('저장 실패','warn')}};
    $('storefrontForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries());setState('고객 공개정보 저장 중');try{state.site=await rpc('update_storefront_public_settings_v3',{p_slug:workspaceSlug,p_public_address:v.public_address,p_public_phone:v.public_phone,p_baemin_url:v.baemin_url,p_coupang_eats_url:v.coupang_eats_url,p_yogiyo_url:v.yogiyo_url,p_ddangyo_url:v.ddangyo_url,p_mukkebi_url:v.mukkebi_url,p_daangn_url:v.daangn_url,p_naver_order_url:v.naver_order_url});sitePanel();setState('고객페이지 연결 완료','live')}catch(err){$('pageCopy').textContent=err.message;setState('저장 실패','warn')}};
    setState('사용자 사이트 관리','live');
  }
  const ACCESS_ROLE_LABELS=Object.freeze({admin:'사이트 관리자',manager:'운영책임자',marketer:'마케팅담당자',accountant:'회계담당자',staff:'실무담당자',member:'회원',viewer:'조회·검수자',marketing_manager:'마케팅담당자',accounting_manager:'회계담당자',hq_manager:'본사담당자'});
  const accessStatusLabel=value=>({active:'활성',pre_registered:'Google 인증 대기',disabled:'중지',expired:'기간 만료'})[value]||value||'확인 필요';
  function accessRoleOptions(current){const roles=new Set(Object.keys(ACCESS_ROLE_LABELS));if(current)roles.add(current);return [...roles].map(role=>'<option value="'+esc(role)+'" '+(role===current?'selected':'')+'>'+esc(ACCESS_ROLE_LABELS[role]||role)+'</option>').join('')}
  async function siteAccess(path='',options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const response=await fetch(API+'/api/customers'+path,{...options,headers:{authorization:'Bearer '+token,'content-type':'application/json',...(options.headers||{})},cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error(data.error||('site_access_'+response.status)),{status:response.status,code:data.code});return data}
  async function memberAccessPanel(){$('summaryCards').hidden=true;try{setState('사용자 · 권한 확인 중');const data=await siteAccess('/directory?tenant='+encodeURIComponent(SLUG));const members=Array.isArray(data.members)?data.members:[];const active=members.filter(m=>m.status==='active').length,pending=members.filter(m=>m.status==='pre_registered').length;$('summaryCards').hidden=true;const administrators=members.filter(m=>['owner','admin','manager','tenant_admin','workspace_admin'].includes(m.role));const accessTabs='<nav class="access-filter-tabs" role="group" aria-label="사용자 목록 필터">'+[['all','전체 사용자',members.length],['admin','관리자',administrators.length],['active','활성',active],['pre_registered','인증 대기',pending]].map(([key,label,count])=>'<button type="button" class="access-filter-tab" data-member-filter="'+key+'" aria-pressed="'+(key==='all'?'true':'false')+'">'+label+' <strong>'+count+'</strong></button>').join('')+'</nav>'; const rows=members.map(m=>{const manageable=Boolean(m.canManage);const role=manageable?'<select data-access-role="'+esc(m.email)+'">'+accessRoleOptions(m.role)+'</select>':'<span class="tag">'+esc(m.roleLabel||m.role)+'</span>';const actions=manageable?'<button class="button" type="button" data-access-save="'+esc(m.email)+'">저장</button><button class="button" type="button" data-access-revoke="'+esc(m.email)+'">중지</button>':'<span class="tag">보호됨</span>';return '<tr data-member-status="'+esc(m.status||'')+'" data-member-admin="'+(administrators.includes(m)?'1':'0')+'"><td><strong>'+esc(m.displayName||m.email)+'</strong><br><small>'+esc(m.email)+'</small></td><td>'+role+'</td><td><span class="tag '+(m.status==='active'?'live':m.status==='disabled'?'warn':'')+'">'+esc(accessStatusLabel(m.status))+'</span></td><td>'+esc(m.lastLoginAt?new Date(m.lastLoginAt).toLocaleString('ko-KR'):'아직 로그인 전')+'</td><td><div class="actions">'+actions+'</div></td></tr>'}).join('');$('mainPanel').innerHTML='<h2>사용자 · 관리자 · 권한</h2><p class="panel-lead">이 점포 관리자는 이 점포 구성원만 관리하며, 최고관리자는 중앙 사용자·사이트 권한 화면에서 같은 원장을 봅니다.</p><form id="accessForm"><div class="site-grid"><label class="site-field"><strong>이름</strong><input name="displayName" maxlength="120"></label><label class="site-field"><strong>Google 이메일</strong><input name="email" type="email" required></label><label class="site-field"><strong>권한 등급</strong><select name="role">'+accessRoleOptions('admin')+'</select></label></div><div class="actions"><button class="button primary" type="submit">등록 · 재활성</button></div></form>'+accessTabs+'<p id="memberFilterEmpty" hidden>해당 조건의 사용자가 없습니다.</p><div class="table-wrap" style="margin-top:6px"><table><thead><tr><th>사용자</th><th>권한</th><th>상태</th><th>최근 로그인</th><th>관리</th></tr></thead><tbody>'+(rows||'<tr><td colspan="5">등록된 사용자가 없습니다.</td></tr>')+'</tbody></table></div><div class="note">자기 자신과 사이트 책임관리자는 사이트 관리자가 강등·중지할 수 없습니다. 모든 변경은 감사기록에 남습니다.</div>';const accessFilterButtons=[...document.querySelectorAll('#mainPanel [data-member-filter]')];for(const button of accessFilterButtons)button.addEventListener('click',()=>{const choice=button.dataset.memberFilter;for(const tab of accessFilterButtons)tab.setAttribute('aria-pressed',String(tab===button));let visible=0;for(const row of document.querySelectorAll('#mainPanel tbody tr[data-member-status]')){const match=choice==='all'||(choice==='admin'&&row.dataset.memberAdmin==='1')||row.dataset.memberStatus===choice;row.hidden=!match;if(match)visible++}const empty=$('memberFilterEmpty');if(empty)empty.hidden=visible>0||members.length===0});$('accessForm').onsubmit=async e=>{e.preventDefault();const values=Object.fromEntries(new FormData(e.currentTarget).entries());try{setState('등록 중');await siteAccess('/tenants/'+encodeURIComponent(SLUG)+'/pre-register',{method:'POST',body:JSON.stringify(values)});await memberAccessPanel()}catch(err){$('pageCopy').textContent=err.message;setState('등록 실패','warn')}};document.querySelectorAll('[data-access-save]').forEach(button=>button.onclick=async()=>{const email=button.dataset.accessSave,select=document.querySelector('[data-access-role="'+CSS.escape(email)+'"]');try{setState('권한 저장 중');await siteAccess('/tenants/'+encodeURIComponent(SLUG)+'/pre-register',{method:'POST',body:JSON.stringify({email,role:select?.value||'member'})});await memberAccessPanel()}catch(err){$('pageCopy').textContent=err.message;setState('저장 실패','warn')}});document.querySelectorAll('[data-access-revoke]').forEach(button=>button.onclick=async()=>{try{setState('권한 중지 중');await siteAccess('/tenants/'+encodeURIComponent(SLUG)+'/access/revoke',{method:'POST',body:JSON.stringify({email:button.dataset.accessRevoke})});await memberAccessPanel()}catch(err){$('pageCopy').textContent=err.message;setState('중지 실패','warn')}});setState('관리 가능','live')}catch(err){$('summaryCards').hidden=true;$('mainPanel').innerHTML='<div class="empty"><strong>사용자·권한 원장을 불러오지 못했습니다.</strong>'+esc(err.message)+'</div>';setState('확인 필요','warn')}}
  function render(){if(section==='mobile')return mobilePanel();if(section==='pos')return posPanel();if(section==='site')return sitePanel();if(section==='members')return memberAccessPanel();if(section==='chrome')return siteChromePanel();if(section==='publishing')return publishingPanel();summary();({overview,delivery:deliveryPanel,menu:menuPanel,orders:ordersPanel,customers:customerPanel,reviews:reviewsPanel,sales:salesPanel,inventory:inventoryPanel,marketing:marketingPanel,work:workPanel,finance:financePanel,connections:connectionsPanel}[section]||overview)();setState('점포 운영','live')}

  async function loadData(){
    setState('\uAD8C\uD55C \uD655\uC778 \uC911');
    const menu=await rpc('store_operating_space_snapshot',{p_operating_slug:SLUG});
    const role=String(menu?.role||'').trim().toLowerCase();applyRole(role);
    if(!roleCapabilities(role).length)throw Object.assign(new Error('\uC810\uD3EC \uAD00\uB9AC\uC790 \uAD8C\uD55C\uC774 \uD544\uC694\uD569\uB2C8\uB2E4.'),{status:403,code:'TENANT_ADMIN_REQUIRED'});
    STORE_ID=String(menu?.store?.id||menu?.workspace_id||'');STORE_NAME=String(menu?.store?.name||menu?.name||STORE_NAME);if(!STORE_ID)throw new Error('\uC810\uD3EC \uC2DD\uBCC4\uC815\uBCF4\uB97C \uD655\uC778\uD560 \uC218 \uC5C6\uC2B5\uB2C8\uB2E4.');
    document.documentElement.dataset.storeId=STORE_ID;const storeNameEl=$('storeName'),scopeStoreNameEl=$('scopeStoreName');if(storeNameEl)storeNameEl.textContent=STORE_NAME;if(scopeStoreNameEl)scopeStoreNameEl.textContent=STORE_NAME;document.title=page[0]+' \u00B7 '+STORE_NAME;publishTenantContext(role);
    state.menu=menu;if(!canSection(section,role))return permissionPanel();
    if(!IS_CMPMYI_EMBED)peerStoreLink();
    if(section==='members')return memberAccessPanel();
    if(section==='tax-filing'&&['bbqcg','jadam','pizzamaru'].includes(SLUG)&&!IS_PORTFOLIO){$('summaryCards').hidden=true;setState('자료 확인 중');const {mountTaxFiling}=await import(location.origin+'/api/tax-filing/app.js?v=20261229');return mountTaxFiling({root:$('mainPanel'),site:SLUG,accessToken,setState,rpc,pay:STAFF_PAYROLL})}
    if(section==='staff'&&['bbqcg','pizzamaru'].includes(SLUG)&&!IS_PORTFOLIO){$('summaryCards').hidden=true;return STAFF_PANEL({root:$('mainPanel'),rpc,esc,setState,slug:SLUG,storeName:'BBQ 무안청계점 · 피자마루 목포대점',pay:STAFF_PAYROLL,contract:STAFF_CONTRACT(STAFF_PAYROLL.MIN_WAGE),accessToken,shared:true})}
    if(section==='site'){setState('\uC0AC\uC6A9\uC790 \uC0AC\uC774\uD2B8 \uD655\uC778 \uC911');state.site=await rpc('store_user_site_admin_snapshot_v3',{p_slug:workspaceSlug});return render()}
    if(section==='publishing')return publishingPanel();
    if(section==='marketing'&&['bbqcg','jadam','pizzamaru','yogurt'].includes(SLUG)){$('summaryCards').hidden=true;state.promo=null;state.promoError='';marketingPanel();setState('점포 운영','live');return}
    if(section==='mobile'&&!state.terminalReturnHandled){state.terminalReturnHandled=true;handleTerminalReturn().catch(()=>{})}
    if(section==='pos'||section==='mobile'){
      // Keep the last loaded POS order/channel view during a refresh so counts never flash to zero.
      state.snapshot={};state.commerce={};
      if(!state.posLive){state.connector={connectors:[]};state.delivery={};state.smsOrders=null}
      render();
      loadPosLiveData().catch(()=>{});
      startPosLiveRefresh();
      return;
    }
    // BBQCG only: a denied/disconnected *optional* marketing or delivery adapter must
    // not be mistaken for a rejected store administrator. Keep required workspace and
    // business-OS authorization as hard gates; do not expand any database/API rights.
    if(SLUG==='bbqcg'){
      if(section==='work'){
        state.snapshot={operations:{}};
        state.connector={connectors:[]};state.delivery={};state.commerce={};state.smsOrders=null;
        return render();
      }
      setState('실데이터 확인 중');
      const primarySnapshot=await rpc('business_os_store_admin_snapshot',{p_workspace_key:SLUG});
      const supplemental=await Promise.allSettled([
        control('/api/marketing/connectors/status?store='+encodeURIComponent(STORE_ID)),
        optionalRpc('store_delivery_platform_admin_snapshot',{p_slug:SLUG,p_days:deliveryWindow()}),
        optionalRpc('delivery_commerce_admin_snapshot',{p_slug:SLUG}),
        ['orders','overview'].includes(section)?optionalWorkspace('/v1/store-sms/orders'):Promise.resolve(null)
      ]);
      const available=index=>supplemental[index].status==='fulfilled'?supplemental[index].value:null;
      state.snapshot=primarySnapshot;
      state.connector=available(0)||{connectors:[]};
      state.delivery=available(1)||{};
      state.commerce=available(2)||{};
      state.smsOrders=available(3);
      render();
      if(supplemental.some(item=>item.status==='rejected')){
        setState('매장 운영 · 일부 채널 확인 필요','warn');
      }
      return;
    }
    setState('\uC2E4\uB370\uC774\uD130 \uD655\uC778 \uC911');
    const [snapshot,connector,delivery,commerce,smsOrders]=await Promise.all([rpc('business_os_store_admin_snapshot',{p_workspace_key:SLUG}),control('/api/marketing/connectors/status?store='+encodeURIComponent(STORE_ID)),optionalRpc('store_delivery_platform_admin_snapshot',{p_slug:SLUG,p_days:deliveryWindow()}),optionalRpc('delivery_commerce_admin_snapshot',{p_slug:SLUG}),section==='orders'?optionalWorkspace('/v1/store-sms/orders'):Promise.resolve(null)]);
    state.snapshot=snapshot;state.connector=connector;state.delivery=delivery||{};state.commerce=commerce||{};state.smsOrders=smsOrders;render();
  }
  async function boot(){
    setup();state.session=storedSession();try{await exchangeCentralToken()}catch(e){clearSession();return loginPanel('로그인 연결에 실패했습니다. 다시 로그인해 주세요.')}
    if(new URLSearchParams(location.search).get('cmpmyi_return')==='1'){
      // Returned from top-level login started inside CMPMYI: share the session with the three
      // CMPMYI store frames (each frame still checks its own store authority) and go back.
      const s=storedSession();if(s?.accessToken&&FIRST_STORE_SLUGS.has(SLUG)){try{localStorage.setItem(CENTRAL_CMPMYI_SESSION_KEY,JSON.stringify(s))}catch{}}
      location.replace('/cmpmyi/admin');return;
    }
    if(!(await accessToken()))return loginPanel();
    try{await loadData()}catch(e){if(e.status===401)return loginPanel();if(e.status===403){applyRole(state.role);return permissionPanel()}$('summaryCards').innerHTML=[card('\uC6B4\uC601\uACF5\uAC04',STORE_NAME,'\uB370\uC774\uD130 \uD655\uC778 \uD544\uC694')].join('');$('mainPanel').innerHTML=`<div class="empty"><strong>\uC2E4\uB370\uC774\uD130 \uC5F0\uACB0 \uD655\uC778 \uD544\uC694</strong>${esc(e.message)}</div>`;setState('\uD655\uC778 \uD544\uC694','warn')}
  }
  $('refreshData').onclick=()=>loadData().catch(e=>{setState('확인 필요','warn');$('pageCopy').textContent=e.message});
  $('logout').onclick=()=>{clearSession();location.assign(embedHref(ADMIN_BASE))};
  window.addEventListener('storage',event=>{if(event.key!==SESSION_KEY)return;state.session=storedSession();if(event.newValue){loadData().catch(e=>{if(e.status===401)return loginPanel();$('pageCopy').textContent=e.message;setState('확인 필요','warn')})}else{loginPanel()}});
  boot();
}

const STORE_SECTIONS='overview|pos|site|members|chrome|delivery|menu|orders|customers|reviews|sales|inventory|marketing|publishing|work|finance|tax-filing|staff|connections|mobile';

const BOOTSTRAP_STORE_PROFILES=Object.freeze({jadam:{slug:'jadam',name:'자담치킨 목포대점',id:'4b1e5933-b9ae-4cb9-9d31-dcbb0a5b25aa',mark:'JD',brand:'JADAM CHICKEN'},pizzamaru:{slug:'pizzamaru',name:'피자마루 목포대점',id:'6b1b6ae0-8641-4ee1-8e6a-7cb6019fab27',mark:'PM',brand:'PIZZAMARU'},yogurt:{slug:'yogurt',name:'요거트퍼플 목포대점',id:'43ef7c9c-5932-46b9-b31e-4ab4ee6a60ce',mark:'YP',brand:'YOGURT PURPLE'}});
const ROUTE_CACHE=new Map();
export function storeAdminSlug(pathname){const m=new RegExp('^/([^/]+)/admin(?:/(?:'+STORE_SECTIONS+')(?:/[^/]+)*)?/?$','i').exec(String(pathname||''));if(!m)return'';const slug=m[1].toLowerCase();return ['cmpmyi','stores'].includes(slug)?'':slug}
export function isStoreAdminPathShape(pathname){return Boolean(storeAdminSlug(pathname))}
export async function resolveStoreAdminRoute(pathname,fetchImpl=fetch){const slug=storeAdminSlug(pathname);if(!slug)return null;if(BOOTSTRAP_STORE_PROFILES[slug])return BOOTSTRAP_STORE_PROFILES[slug];const cached=ROUTE_CACHE.get(slug);if(cached&&cached.expires>Date.now())return cached.value;try{const r=await fetchImpl('https://renzehysxirjilvdxacv.supabase.co/rest/v1/rpc/store_admin_route_profile',{method:'POST',headers:{apikey:'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_','content-type':'application/json'},body:JSON.stringify({p_operating_slug:slug}),cache:'no-store'});if(!r.ok)return null;const value=await r.json();if(!value?.slug)return null;const profile={slug:String(value.slug),name:String(value.name||value.slug),mark:'ST',brand:'STORE OPERATIONS'};ROUTE_CACHE.set(slug,{value:profile,expires:Date.now()+300000});return profile}catch{return null}}
const BBQCG_COMPACT_ADMIN_CSS=`
/* Only the BBQCG tenant: sidebar selection opens the work surface immediately. */
:root[data-ekodi-store-brand="bbqcg"]:not([data-ekodi-store-portfolio]) .layout main>.heading,
:root[data-ekodi-store-brand="bbqcg"]:not([data-ekodi-store-portfolio]) .layout main>.admin-view-tabs,
:root[data-ekodi-store-brand="bbqcg"]:not([data-ekodi-store-portfolio]) .layout main>#summaryCards{display:none!important}
:root[data-ekodi-store-brand="bbqcg"]:not([data-ekodi-store-portfolio]) .layout main{padding-top:9px!important}
:root[data-ekodi-store-brand="bbqcg"]:not([data-ekodi-store-portfolio]) .layout main>#mainPanel{min-height:0!important;margin-top:0!important;padding:13px!important}
:root[data-ekodi-store-brand="bbqcg"]:not([data-ekodi-store-portfolio]) #mainPanel>.commerce-toolbar,
:root[data-ekodi-store-brand="bbqcg"]:not([data-ekodi-store-portfolio]) #mainPanel>h2:first-child{display:none!important}
:root[data-ekodi-store-brand="bbqcg"] .bbq-pos-subtabs{display:flex;align-items:center;justify-content:flex-start;gap:6px;flex-wrap:wrap;margin:0 0 12px;padding:0 0 10px;border-bottom:1px solid #e2e9e3}
:root[data-ekodi-store-brand="bbqcg"] .bbq-pos-subtabs button{min-height:37px;padding:7px 12px;background:#fff;border:1px solid #d8e3d9;border-radius:9px;color:#43594a;font-size:12px;font-weight:750;white-space:nowrap;cursor:pointer}
:root[data-ekodi-store-brand="bbqcg"] .bbq-pos-subtabs button[aria-selected="true"]{background:#205b38;color:#fff;border-color:#205b38}
:root[data-ekodi-store-brand="bbqcg"] .bbq-pos-subtabs button:focus-visible{outline:3px solid #bd9e56;outline-offset:2px}
:root[data-ekodi-store-brand="bbqcg"] #mainPanel [data-bbq-pos-pane][hidden],
:root[data-ekodi-store-brand="bbqcg"] #mainPanel .pos-agent-line[hidden]{display:none!important}
:root[data-ekodi-store-brand="bbqcg"] #mainPanel .pos-programs h2,
:root[data-ekodi-store-brand="bbqcg"] #mainPanel .pos-orders h2,
:root[data-ekodi-store-brand="bbqcg"] #mainPanel .pos-platforms h2{display:none!important}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook{display:flex;flex-direction:column}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook>h2{display:none!important}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-handbook-tabs{order:-1;justify-content:flex-start;margin:0 0 10px!important;padding-bottom:9px;border-bottom:1px solid #e3eae5}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .panel-lead{margin:0 0 12px!important;line-height:1.55}
@media(max-width:620px){
 :root[data-ekodi-store-brand="bbqcg"] .bbq-pos-subtabs{justify-content:flex-start;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}
 :root[data-ekodi-store-brand="bbqcg"] .bbq-pos-subtabs button{min-height:40px;flex:0 0 auto}
 :root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-handbook-tabs{justify-content:flex-start;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}
}
`;
const BBQCG_PRINT_CSS=`

:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-print-value{display:none}
@media print{
 body.bbqcg-print-mode #bbqcgHandbook .bbqcg-card-field input,
 body.bbqcg-print-mode #bbqcgHandbook .bbqcg-card-field textarea,
 body.bbqcg-print-mode #bbqcgHandbook .bbqcg-card-field select{display:none!important}
 body.bbqcg-print-mode #bbqcgHandbook .bbqcg-card-field .bbqcg-print-value{display:block!important;white-space:pre-wrap;overflow-wrap:anywhere;padding:6px 0}
}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-editor{display:grid;gap:10px}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-field{display:grid;gap:5px;font-size:13px;font-weight:700;color:#37513f}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-field input,:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-field select,:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-field textarea{width:100%;min-width:0;min-height:40px;padding:8px 10px;border:1px solid #c5d3ca;border-radius:8px;background:#fff;color:#17251c;font:inherit}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-result{padding:10px;background:#eef5f0;border-radius:8px;font-size:13px}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-policy{padding:9px 12px;border:1px solid #dce3d5;border-radius:8px;background:#fbfcf9;font-size:12px;line-height:1.65;color:#334d38}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-warning{font-size:12px;color:#704e14}
@media(max-width:620px){:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-card-fields{grid-template-columns:1fr}}

.bbqcg-handbook{max-width:100%;color:#14241b}.bbqcg-handbook-tabs{display:flex;gap:7px;flex-wrap:wrap;margin:14px 0}.bbqcg-handbook-tabs button,.bbqcg-print-controls button,.bbqcg-card-actions button{min-height:40px;background:#fff;border:1px solid #cdd9d2;border-radius:9px;padding:8px 13px;color:#1e4b31;cursor:pointer;font-weight:750}.bbqcg-handbook-tabs button[aria-selected="true"]{background:#1b5a37;color:#fff}.bbqcg-card-set{max-width:850px}.bbqcg-paper-card{padding:26px;border:1px solid #cfdbd4;border-radius:12px;background:#fff;line-height:1.7}.bbqcg-paper-card[hidden]{display:none}.bbqcg-paper-card header small{color:#52635a}.bbqcg-paper-card h3{font-size:23px;margin:5px 0 10px}.bbqcg-paper-card p{margin:4px 0;font-size:13px}.bbqcg-paper-card ol{padding-left:25px;margin:24px 0}.bbqcg-paper-card li{margin:10px 0}.bbqcg-paper-card footer{display:flex;flex-wrap:wrap;gap:16px;margin-top:25px;border-top:1px solid #dbe4df;padding-top:14px;font-size:13px}.bbqcg-card-actions{margin-top:20px}.bbqcg-print-controls{display:grid;justify-items:start;gap:8px;margin-top:18px}.bbqcg-print-controls small{line-height:1.5}
@media print{@page{margin:12mm}body.bbqcg-print-mode *{visibility:hidden!important}body.bbqcg-print-mode #bbqcgHandbook,body.bbqcg-print-mode #bbqcgHandbook .bbqcg-paper-card,body.bbqcg-print-mode #bbqcgHandbook .bbqcg-paper-card *{visibility:visible!important}body.bbqcg-print-mode #bbqcgHandbook{position:absolute!important;left:0!important;top:0!important;width:100%!important;margin:0!important;padding:0!important}body.bbqcg-print-mode #bbqcgHandbook>h2,body.bbqcg-print-mode #bbqcgHandbook>.panel-lead,body.bbqcg-print-mode #bbqcgHandbook .bbqcg-handbook-tabs,body.bbqcg-print-mode #bbqcgHandbook .bbqcg-print-controls,body.bbqcg-print-mode #bbqcgHandbook .bbqcg-card-actions{display:none!important}body.bbqcg-print-mode #bbqcgHandbook .bbqcg-paper-card{display:none!important;border-radius:0;break-after:page;box-shadow:none!important}body.bbqcg-print-mode #bbqcgHandbook[data-print-target="all"] .bbqcg-paper-card{display:block!important}body.bbqcg-print-mode #bbqcgHandbook[data-print-target="recipe"] .bbqcg-paper-card[data-bbq-card="recipe"],body.bbqcg-print-mode #bbqcgHandbook[data-print-target="hygiene"] .bbqcg-paper-card[data-bbq-card="hygiene"],body.bbqcg-print-mode #bbqcgHandbook[data-print-target="law"] .bbqcg-paper-card[data-bbq-card="law"],body.bbqcg-print-mode #bbqcgHandbook[data-print-target="daily"] .bbqcg-paper-card[data-bbq-card="daily"],body.bbqcg-print-mode #bbqcgHandbook[data-print-target="print"] .bbqcg-paper-card[data-bbq-card="print"]{display:block!important}}
@media print{body.bbqcg-print-mode #bbqcgHandbook[data-print-target="menuRecipe"] .bbqcg-paper-card[data-bbq-card="menuRecipe"],body.bbqcg-print-mode #bbqcgHandbook[data-print-target="portion"] .bbqcg-paper-card[data-bbq-card="portion"]{display:block!important}body.bbqcg-print-mode #bbqcgHandbook .bbqcg-card-warning{display:none!important}}
/* BBQCG-ADMIN-TABS-001: 마이페이지 프레임 안 매장 화면 — 세부 탭은 위, 스크롤은 바깥 페이지 하나만. */
.cct-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px;padding:0 0 10px;border-bottom:1px solid #e2e9e3}
.cct-tabs button{min-height:40px;padding:7px 13px;border:1px solid #d8e3d9;border-radius:9px;background:#fff;color:#43594a;font:inherit;font-size:13px;font-weight:750;cursor:pointer}
.cct-tabs button[aria-selected="true"]{background:#205b38;border-color:#205b38;color:#fff}
#mainPanel [hidden]{display:none!important}
.store-promo .m-promo-actions{display:flex;flex-wrap:wrap;gap:8px}.store-promo .m-promo-actions button{flex:1 1 90px;width:auto;min-height:44px;font-size:14px}
:root[data-ekodi-store-brand="bbqcg"] #bbqcgHandbook .bbqcg-handbook-tabs button{flex:0 0 auto;white-space:nowrap;font-size:13px}
.mi-top{display:flex;gap:8px}.mi-top input{flex:1 1 auto;min-width:0;min-height:42px;padding:8px 12px;border:1px solid #d8e3d9;border-radius:10px;font:inherit;font-size:16px}.mi-top .button{flex:0 0 auto}
.mi-count{margin:8px 0;color:#5f6f64;font-size:12.5px}.mi-notice{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:8px 0 0;padding:8px 12px;border-radius:10px;background:#e8f4ea;color:#1f5b36;font-size:13.5px;font-weight:700}.mi-notice button{min-height:36px;padding:5px 12px;border:1px solid #1f5b36;border-radius:8px;background:#fff;color:#1f5b36;font:inherit;font-weight:800}
.mi-list{border:1px solid #e1e8e2;border-radius:12px;background:#fff;overflow:hidden}.mi-group+.mi-group{border-top:1px solid #e1e8e2}.mi-group>summary{display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 12px;cursor:pointer;list-style:none}.mi-group>summary::-webkit-details-marker{display:none}.mi-group>summary::before{content:'▸';color:#6b786f}.mi-group[open]>summary::before{content:'▾'}.mi-group>summary b{flex:1 1 auto;font-size:14.5px}.mi-group>summary small{color:#6b786f;font-size:12.5px}.mi-group[open]>summary{background:#f3f8f3}
.mi-row{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;padding:6px 10px 6px 12px;border-top:1px solid #edf2ee}.mi-row[hidden],.mi-group[hidden]{display:none}.mi-row.is-off .mi-text{opacity:.6}.mi-text{flex:1 1 0;min-width:84px}.mi-text b{display:block;font-size:14px;line-height:1.3;word-break:keep-all;overflow-wrap:anywhere}.mi-text small{color:#6b786f;font-size:12px}
.mi-buttons{display:flex;gap:4px;flex:0 0 auto}.mi-buttons button,.mi-add{min-height:36px;padding:5px 9px;border:1px solid #d8e3d9;border-radius:8px;background:#fff;color:#33483a;font:inherit;font-size:12.5px;font-weight:750;cursor:pointer}.mi-buttons .mi-del{border-color:#efc9c9;color:#a42222}.mi-add{display:block;width:calc(100% - 20px);margin:6px 10px 10px;border-style:dashed}
.mi-form{flex:1 1 100%;display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:6px 0;padding:10px;border:1px solid #cfe0d2;border-radius:10px;background:#f8fbf8}.mi-group>.mi-form{margin:8px 10px}.mi-form label{display:grid;gap:3px;min-width:0;color:#43594a;font-size:12.5px;font-weight:700}.mi-form input:not([type=checkbox]){width:100%;min-width:0;box-sizing:border-box;min-height:40px;padding:7px 10px;border:1px solid #cfdad1;border-radius:8px;background:#fff;font:inherit;font-size:16px;font-weight:500}.mi-form .mi-wide{grid-column:1/-1}.mi-form .mi-check{display:flex;align-items:center;gap:8px;min-height:36px;font-size:13.5px}.mi-check input{width:20px;height:20px}.mi-hint{margin:0;color:#6b786f;font-size:12px}.mi-actions{display:flex;gap:8px}.mi-actions .button{flex:1}
.bbq-home-links{margin-top:14px}.bbq-home-links a{color:inherit;text-decoration:none}
:root[data-ekodi-store-brand="bbqcg"] .m-console{display:flex;flex-direction:column;max-width:none;min-height:0;padding-bottom:16px}
:root[data-ekodi-store-brand="bbqcg"] .m-top{position:static;order:-3}
:root[data-ekodi-store-brand="bbqcg"] .m-tabs{position:static;order:-2;grid-template-columns:repeat(4,1fr);margin:0 0 12px;padding:4px;border:1px solid #dfe7e0;border-radius:14px}
:root[data-ekodi-store-brand="bbqcg"] .m-tabs button{min-height:46px}
`;
export function storeAdminCss(){return new Response(CSS+tenantAdminMetricsTabsCss+TENANT_AUTOMATION_CSS+BBQCG_PRINT_CSS+BBQCG_COMPACT_ADMIN_CSS+STORE_STAFF_CSS,{headers:{'content-type':'text/css; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}})}
// Wrangler bundles with esbuild keepNames, which inserts __name(fn,"name") calls into
// nested functions. They survive Function.prototype.toString(), so the serialised
// browser script carries a private helper in its own IIFE (repo convention).
export const STORE_ADMIN_NAME_PRELUDE='(()=>{const __name=(target,value)=>Object.defineProperty(target,"name",{value,configurable:true});\n';
export function storeAdminScript(){const payload=tenantAdminPolicySnapshot();return new Response(`${STORE_ADMIN_NAME_PRELUDE}${ADMIN_PAGE_DESCRIPTION_PRELUDE}(${mountTenantAdminMetricsTabs.toString()})();\n(${clientMain.toString()})(${JSON.stringify(payload)},${JSON.stringify(channelTargetOptions())},(${createStoreOrderModel.toString()})(),(${createTerminalBridge.toString()})(),(${tenantAutomationOverviewModel.toString()}),(${tenantAutomationOverviewHtml.toString()}),(${bindTenantAutomationOverview.toString()}),(${createStaffPayroll.toString()})(),(${mountStaffPanel.toString()}),(${createStaffContract.toString()}));})();`,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}})}
export function storeAdminPage(profile){const p=profile||{slug:'store',name:'점포 운영공간',mark:'ST',brand:'STORE OPERATIONS'};const e=v=>String(v||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const slug=e(p.slug),name=e(p.name),mark=e(p.mark||'ST'),brand=e(p.brand||'STORE OPERATIONS'),adminBase=e(p.adminBase||`/${p.slug}/admin`),userBase=p.portfolio?'/cmpmyi':`/${slug}`,embedded=p.embed===true;const requestParts=String(p.pathname||'').split('/').filter(Boolean);const requestedSection=(p.portfolio?requestParts[3]:requestParts[2])?.toLowerCase()||'overview';const initialMetaMap={
  overview:['운영 홈','오늘 매장의 주문·매출·고객 상태와 다음 행동을 한눈에 봅니다.'],
  mobile:['모바일 주문','휴대폰·태블릿으로 매장 어디서나 오늘 주문을 확인합니다. 결제는 휴대용 카드단말기로 받습니다.'],
  pos:['POS 통합화면','웹 주문·배달 운영 화면은 Agent 없이 사용하고, 필요할 때만 이 PC의 Windows 프로그램을 Agent로 전환합니다.'],
  delivery:['배달플랫폼','플랫폼별 매장·메뉴·주문·매출·정산·리뷰를 하나의 운영 흐름으로 관리합니다.'],
  menu:['메뉴 · 가격','배달앱·POS에서 들어온 실제 메뉴와 가격 차이를 비교합니다.'],
  orders:['주문 · 채널','오늘 주문과 채널별 매출 흐름을 집계값으로 확인합니다.'],
  sales:['매출','오늘 매출·객단가·비교 신호를 확인합니다.'],
  inventory:['재고','메뉴 품절 신호와 향후 재고 연동 상태를 확인합니다.'],
  customers:['고객','개인정보 원문 없이 신규·재방문 흐름만 확인합니다.'],
  reviews:['리뷰','연결된 마케팅 원장에서 미응답 리뷰와 대응 상태를 확인합니다.'],
  marketing:['마케팅 AI','이 점포 전용 Marketing AI 운영공간으로 연결합니다.'],
  publishing:['채널관리','이 점포의 SNS 게시계정을 등록하고 계정별 OAuth 인증·예약게시·자동게시 상태를 관리합니다.'],
  work:['매장업무','점포 운영업무와 승인 필요 행동을 관리합니다.'],
  'tax-filing':['세금신고','세금신고 자료를 모아 내려받거나 세무사에게 전달합니다.'],
  staff:['직원 · 급여','근무시간·시급·월 급여·인건비율을 관리합니다. 매장 관리자만 볼 수 있습니다.'],
  finance:['비용 · 정산','비용·광고비·마진 집계 연결 상태를 확인합니다.'],
  connections:['연결관리','POS·배달플랫폼·EKODI Orders 연결 상태를 관리합니다.'],
  site:['사용자 사이트','이 점포의 사용자 사이트 생성 상태·주소·표현·별칭을 관리합니다.'],
  members:['사용자 · 권한','이 점포 사이트의 관리자와 사용자 권한을 같은 원장에서 관리합니다.'],
  chrome:['헤더 · 푸터','이 매장 사이트의 헤더와 푸터를 관리합니다. 저장한 값은 이 사이트에만 반영됩니다.']
};
if(['jadam','pizzamaru','yogurt'].includes(p.slug)&&!p.portfolio)Object.assign(initialMetaMap,{
  overview:['오늘 운영',`${p.name}의 주문·매출·배달플랫폼 상태와 필요한 조치를 한눈에 확인합니다.`],
  mobile:['모바일 주문','휴대폰·태블릿으로 매장 어디서나 오늘 주문을 확인합니다. 결제는 휴대용 카드단말기로 받습니다.'],
  pos:['POS 통합화면',`${p.name}의 웹 주문·배달 운영 화면을 기본으로 사용하고, 필요할 때만 이 PC의 Windows 프로그램을 Agent로 전환합니다.`],
  delivery:['배달플랫폼','배달플랫폼별 메뉴·주문·매출·정산·리뷰를 한곳에서 관리합니다.'],
  orders:['주문 · 채널','배달앱과 매장 주문을 채널별로 확인하고 처리 상태를 관리합니다.'],
  menu:['메뉴 · 가격',`${p.name}의 메뉴·옵션·판매가와 배달플랫폼별 차이를 비교합니다.`],
  inventory:['재고','품절 상태와 재고 신호를 확인합니다.'],
  sales:['매출','오늘과 기간별 매출·주문 흐름을 확인합니다.'],
  finance:['비용 · 정산','배달 수수료·광고비·정산·마진 집계 상태를 확인합니다.'],
  reviews:['리뷰','배달플랫폼 리뷰와 미응답 상태를 확인하고 답글 흐름을 관리합니다.'],
  customers:['고객','개인정보 원문 없이 신규·재방문 고객 흐름을 확인합니다.'],
  marketing:['Marketing AI',`${p.name} 전용 홍보·콘텐츠 작업을 관리합니다.`],
  publishing:['채널관리',`${p.name}의 SNS 계정·예약게시·자동게시 상태를 관리합니다.`],
  work:['매장업무','영업 준비·마감·확인 업무와 승인 필요 행동을 관리합니다.'],
  connections:['연결관리','배달플랫폼·POS·EKODI Orders 연결 상태를 관리합니다.'],
  site:['사용자 사이트',`${p.name} 사용자 사이트의 주소·표현·공개 상태를 관리합니다.`],
  members:['권한 · 구성원',`${p.name} 관리자와 직원의 접근 권한을 관리합니다.`],
  chrome:['헤더 · 푸터',`${p.name} 사용자 사이트의 헤더와 푸터를 관리합니다.`]
});
const firstStoreLabel=({jadam:'자담치킨',pizzamaru:'피자마루',yogurt:'요거트퍼플'})[p.slug]||'';const initialMeta=initialMetaMap[requestedSection]||['운영 홈','점포 운영 데이터를 확인합니다.'];const initialTitle=e(initialMeta[0]),initialCopy=e(initialMeta[1]);const initialSummary=requestedSection==='publishing'?['연결 채널','자동게시 활성','예약 · 대기','오류 · 복구'].map(label=>`<article class="card"><small>${label}</small><strong>…</strong><span>상태 확인 중</span></article>`).join(''):'';const initialPosPanel=`<div class="commerce-toolbar"><div><h2>EKODI POS Agent 준비</h2><p class="panel-lead">권한·운영 데이터 확인이 지연되어도 Agent 설치와 실행 안내는 바로 사용할 수 있습니다.</p></div></div><div class="service-list"><div class="service-row"><div><strong>처음 설치</strong><p>명령어를 직접 입력하지 말고 원클릭 설치 파일을 내려받아 저장한 뒤 우클릭 → 관리자 권한으로 실행합니다.</p></div><a class="button primary" href="/cmpmyi/admin/agent/download/setup-pos-agent.cmd" target="_blank" rel="noopener">원클릭 설치 (.cmd)</a></div><div class="service-row"><div><strong>이미 설치됨</strong><p>Agent가 꺼져 있으면 실행 파일을 사용합니다. 현재 실행만 멈추려면 중지 파일을 사용합니다.</p></div><div class="actions"><a class="button primary" href="/cmpmyi/admin/agent/download/start-pos-agent.cmd" target="_blank" rel="noopener">실행 파일 (.cmd)</a><a class="button" href="/cmpmyi/admin/agent/download/stop-pos-agent.cmd" target="_blank" rel="noopener">중지 파일 (.cmd)</a></div></div></div><div class="note"><strong>현재 화면이 '운영 데이터를 불러오고 있습니다'에 머물러도 위 설치 버튼은 사용할 수 있습니다.</strong> 설치 후 이 페이지의 새로고침 또는 Agent 상태 확인을 사용하세요.</div>`;const initialPanel=requestedSection==='publishing'?'<div class="publishing-health"><div><strong>채널 운영 상태를 확인하고 있습니다.</strong><span>계정 · OAuth · 자동게시 · 게시 작업을 최대 8초 안에 확인합니다.</span></div></div><div class="empty"><strong>확인된 데이터부터 표시합니다.</strong>일부 서비스가 느려도 전체 화면을 비우지 않습니다.</div>':requestedSection==='pos'?initialPosPanel:'<div class="empty"><strong>운영 데이터를 불러오고 있습니다.</strong>점포 권한과 실제 연결 상태를 확인합니다.</div>';const portfolioSwitch=p.portfolio?`<div class="portfolio-switch" aria-label="통합 매장 선택"><a href="/cmpmyi/admin/overview">통합 현황</a>${Object.values(BOOTSTRAP_STORE_PROFILES).map(store=>`<a class="${store.slug===p.slug?'active':''}" href="/cmpmyi/admin/${e(store.slug)}">${e(store.name)}</a>`).join('')}</div>`:'';const portfolioEntry=p.portfolio?'':'<a class="portfolio-entry" href="/cmpmyi/admin" aria-label="자담치킨 피자마루 요거트퍼플 통합 매장관리">통합 매장관리</a>';const portfolioAction=p.portfolio?'<a href="/cmpmyi/admin/overview">통합 현황</a>':'';const html=`<!doctype html><html lang="ko" data-store-name="${name}" data-ekodi-store-site-admin="true" data-ekodi-authority-scope="tenant" data-ekodi-admin-layout="two-level" data-ekodi-admin-theme="light" data-ekodi-store-brand="${e(p.slug)}"${p.portfolio?' data-ekodi-store-portfolio="cmpmyi"':''}${embedded?' data-ekodi-embedded-admin="true"':''}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>${initialTitle} · ${name}</title>${embedded?'':'<script src="/shell/site-admin-handoff.js?v=20261226-2"></script>'}<link rel="stylesheet" href="/store-admin.css?v=20261028-today-board-v1"></head><body${requestedSection==='mobile'?' class="store-mobile"':''}><header class="topbar" data-ekodi-admin-topbar><a class="brand" href="${adminBase}"><span class="mark">${mark}</span><span class="brand-copy"><strong id="storeName">${name}</strong><small>${p.portfolio?'CMPMYI 통합 운영':firstStoreLabel?firstStoreLabel+' 전용 관리자':'점포 운영관리'}</small></span></a><div class="top-actions">${portfolioAction}<a href="${userBase}" target="_blank" rel="noopener">사용자페이지</a></div></header><div class="layout"><aside class="sidebar" data-ekodi-admin-sidebar><div class="scope"><small>${p.portfolio?'통합 관리자':firstStoreLabel?firstStoreLabel+' 매장 관리자':'매장 관리자'}</small><strong id="scopeStoreName">${name}</strong><span>${brand}</span></div>${portfolioSwitch}<div class="admin-nav-head"><strong>${firstStoreLabel&&!p.portfolio?firstStoreLabel+' 관리':'관리 메뉴'}</strong><small>${firstStoreLabel&&!p.portfolio?'매장 전용':'권한별 표시'}</small></div><nav id="adminNav" data-ekodi-admin-nav data-ekodi-admin-nav-mode="primary"></nav>${portfolioEntry}<p class="boundary">데이터와 권한은 브랜드별로 분리됩니다.</p><div class="admin-footer" data-ekodi-admin-sidebar-footer><small id="roleStatus">권한 확인 중</small><button id="logout" data-ekodi-logout type="button">로그아웃</button></div></aside><main data-ekodi-admin-main><nav id="sectionNav" class="section-nav" data-ekodi-admin-subnav aria-label="세부 메뉴" hidden></nav><section class="heading" data-ekodi-admin-page-heading><div><p class="eyebrow">${name} · 운영관리</p><h1 id="pageTitle">${initialTitle}</h1><p id="pageCopy">${initialCopy}</p></div><div class="heading-actions"><span class="state" id="pageState">확인 중</span><button id="refreshData" type="button">새로고침</button></div></section>${p.slug==='bbqcg'&&!p.portfolio?'':tenantAdminMetricsTabsMarkup}<section class="cards" id="summaryCards" role="tabpanel" aria-labelledby="adminMetricsTab" hidden>${initialSummary}</section><section class="panel" id="mainPanel" ${p.slug==='bbqcg'&&!p.portfolio?'role="region" aria-label="매장 관리 화면"':'role="tabpanel" aria-labelledby="adminWorkTab"'}>${initialPanel}</section></main></div><script src="/store-admin.js?v=${p.portfolio?'20261028-today-board-v1':'20261028-today-board-v1'}" defer></script></body></html>`;const scopedHtml=p.slug==='bbqcg'
    ? html.replace('store-admin.css?v=20261028-today-board-v1','store-admin.css?v=20261228-bbqcg-tabs-v1')
          .replace('store-admin.js?v=20261028-today-board-v1','store-admin.js?v=20261228-bbqcg-tabs-v1')
    : html;
  return new Response(scopedHtml,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':embedded?'SAMEORIGIN':'DENY','referrer-policy':'strict-origin-when-cross-origin','content-security-policy':embedded?"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co http://127.0.0.1:17831 http://localhost:17831; frame-ancestors 'self'; base-uri 'self'; form-action 'self'":"default-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co http://127.0.0.1:17831 http://localhost:17831; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",'x-ekodi-embedded-admin':embedded?'cmpmyi':'none','x-ekodi-route':p.portfolio?'cmpmyi-'+p.slug+'-store-admin':p.slug+'-store-admin','x-ekodi-store-scope':p.id||p.slug,'x-ekodi-authority-scope':'tenant'}})}

