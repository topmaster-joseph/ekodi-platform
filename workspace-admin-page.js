import { isWorkspaceAdminPathShape } from './workspace-route-policy.js';
import { COMMON_SITE_ADMINS } from './common-site-admin.js';
import { renderMallSupplierAdmin } from './mall-supplier-admin-view.js';
import { tenantAdminMetricsTabsCss, mountTenantAdminMetricsTabs } from './tenant-admin-metrics-tabs.js';
import { CHURCH_ADMIN_MENU, mountChurchAdminNavigation, CHURCH_ADMIN_NAV_CSS } from './church-admin-navigation.js';
import { siteMyPath } from './site-member-menu.js';
// SITE-MY-DEDICATED-MENU-001: 운영공간 키 → 그 사이트 마이페이지(전용메뉴가 보이는 곳).
export const WORKSPACE_SITE_MY_PATHS=Object.freeze({ekodimission:siteMyPath('ekodimission'),cgma:siteMyPath('cgma'),'ekodi-biz':siteMyPath('ekodi-biz'),ekodibiz:siteMyPath('ekodi-biz')});
import { renderMallSocialSetup } from './mall-social-setup.js';
import { youtubeDataApiDisabledProject, youtubeDataApiCloudUrl } from './youtube-data-api-readiness.js';
import { TENANT_ADMIN_CAPABILITIES, tenantAdminPolicySnapshot } from './tenant-admin-policy.js';
import { ekodiBizAdminScopeSnapshot } from './ekodibiz-admin-registry.js';
import { channelTargetOptions } from './channel-publishing-catalog.js';
import {ADMIN_PAGE_DESCRIPTION_PRELUDE} from './admin-page-description.js';
import {renderTenantServiceAdmin,summarizeTenantServiceMenuProjection,recommendTenantServicePreset,TENANT_SERVICE_CSS} from './tenant-service-admin-ui.js';
import {tenantO2OSiteId,mountTenantO2OManager,O2O_TENANT_PUBLIC_ROOTS,TENANT_O2O_CSS} from './tenant-o2o-manager.js';
import {mountTenantNotificationMetrics} from './tenant-notification-admin-ui.js';
import {TENANT_AUTOMATION_CSS,tenantAutomationOverviewModel,tenantAutomationOverviewHtml,bindTenantAutomationOverview} from './tenant-automation-overview-ui.js';
import {confirmTenantServicePreference} from './tenant-service-setting-verification.js';
import {CHANNEL_STATUS_BOARD_CSS,channelStatusRows,channelStatusBoardHtml,bindChannelStatusBoard} from './channel-status-board-ui.js';
import {siteLiveDeliveryPaths} from './site-live-menu.js';
import {AUTOPOST_MANAGE_CSS,autopostManageHtml,bindAutopostManage} from './channel-autopost-manage-ui.js';
import {EXPECTED_YOUTUBE_CHANNELS} from './channel-expected-accounts.js';
import {CHANNEL_CONNECT_GUIDE_CSS,channelConnectReason,channelIdFromAddress,channelConnectGuideModel,channelConnectGuideHtml,channelConnectRequestText,bindChannelConnectGuide} from './channel-connect-guide-ui.js';
import {CHANNEL_CENTER_TABS_CSS,channelPublicLink,channelLinkCheckRows,channelLinkCheckHtml,mountChannelCenterTabs} from './channel-center-tabs-ui.js';

const WORKSPACE_SECTION_CAPABILITY=Object.freeze({
  root:Object.freeze({services:TENANT_ADMIN_CAPABILITIES.site,chrome:TENANT_ADMIN_CAPABILITIES.site,design:TENANT_ADMIN_CAPABILITIES.site,languages:TENANT_ADMIN_CAPABILITIES.language,overview:TENANT_ADMIN_CAPABILITIES.dashboard,'business-center':TENANT_ADMIN_CAPABILITIES.operations,activities:TENANT_ADMIN_CAPABILITIES.activities,saturday:TENANT_ADMIN_CAPABILITIES.activities,mall:TENANT_ADMIN_CAPABILITIES.dashboard,mail:TENANT_ADMIN_CAPABILITIES.connections,publishing:TENANT_ADMIN_CAPABILITIES.marketing,marketing:TENANT_ADMIN_CAPABILITIES.marketing,work:TENANT_ADMIN_CAPABILITIES.operations,finance:TENANT_ADMIN_CAPABILITIES.finance,tax:TENANT_ADMIN_CAPABILITIES.finance,'tax-filing':TENANT_ADMIN_CAPABILITIES.access,confirmations:TENANT_ADMIN_CAPABILITIES.confirmations,members:TENANT_ADMIN_CAPABILITIES.access,member:TENANT_ADMIN_CAPABILITIES.memberRoster,stores:TENANT_ADMIN_CAPABILITIES.memberRoster,bylaws:TENANT_ADMIN_CAPABILITIES.memberRoster,festival:TENANT_ADMIN_CAPABILITIES.access,edocs:TENANT_ADMIN_CAPABILITIES.access,documents:TENANT_ADMIN_CAPABILITIES.access,applications:TENANT_ADMIN_CAPABILITIES.access,booths:TENANT_ADMIN_CAPABILITIES.access,'market-oversight':TENANT_ADMIN_CAPABILITIES.operations,petitions:TENANT_ADMIN_CAPABILITIES.access,'ip-archive':TENANT_ADMIN_CAPABILITIES.access,'education-survey':TENANT_ADMIN_CAPABILITIES.operations,status:TENANT_ADMIN_CAPABILITIES.logs,records:TENANT_ADMIN_CAPABILITIES.reports}),
  mall:Object.freeze({services:TENANT_ADMIN_CAPABILITIES.site,design:TENANT_ADMIN_CAPABILITIES.site,languages:TENANT_ADMIN_CAPABILITIES.language,overview:TENANT_ADMIN_CAPABILITIES.dashboard,sales:TENANT_ADMIN_CAPABILITIES.sales,products:TENANT_ADMIN_CAPABILITIES.catalog,suppliers:TENANT_ADMIN_CAPABILITIES.supplyNetwork,sourcing:TENANT_ADMIN_CAPABILITIES.supplyNetwork,marketing:TENANT_ADMIN_CAPABILITIES.marketing,channels:TENANT_ADMIN_CAPABILITIES.marketing,automation:TENANT_ADMIN_CAPABILITIES.marketing,growth:TENANT_ADMIN_CAPABILITIES.marketing,analytics:TENANT_ADMIN_CAPABILITIES.sales,confirmations:TENANT_ADMIN_CAPABILITIES.confirmations}),
});
export function workspaceAdminCanAccess(role,section,service='root'){const key=service==='mall'?'mall':'root';const capability=WORKSPACE_SECTION_CAPABILITY[key][String(section||'overview').toLowerCase()];if(!capability)return false;const policy=tenantAdminPolicySnapshot();const allowed=policy.roleCapabilities[String(role||'').trim().toLowerCase()]||[];return allowed.includes('*')||allowed.includes(capability);}
export function workspaceAdminSectionsForRole(role,service='root'){const key=service==='mall'?'mall':'root';return Object.keys(WORKSPACE_SECTION_CAPABILITY[key]).filter(section=>workspaceAdminCanAccess(role,section,key));}

const CSS=`.doc-table td{white-space:normal;vertical-align:middle;padding:6px 8px}.doc-table td:not(:nth-child(2)){white-space:nowrap}.doc-table td.actions{display:table-cell;margin:0}.doc-table td.actions .button{padding:5px 8px;margin:2px}@media(max-width:640px){.doc-table thead{display:none}.doc-table table,.doc-table tbody{display:block}.doc-table tr:not([hidden]){display:flex;flex-wrap:wrap;align-items:center;gap:2px 10px;padding:8px;border-bottom:1px solid #edf0f5}.doc-table td{border:0;padding:0}.doc-table td:nth-child(2),.doc-table td.actions{flex:1 1 100%}}.admin-nav-site-handoffs{display:grid;gap:2px;margin:10px 0 0;padding-top:8px;border-top:1px solid #e1e7ef}.admin-nav-site-handoffs a.admin-nav-site-handoff{color:#1f4f9a;font-weight:700;font-size:13px;word-break:keep-all}@media(max-width:760px){.admin-nav-site-handoffs{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0;padding-top:6px}}.member-access-inline{display:flex;flex-wrap:wrap;align-items:flex-end;gap:8px;margin:8px 0 4px}.member-access-inline .trade-grid{display:flex;flex:1 1 520px;flex-wrap:wrap;gap:8px;margin:0}.member-access-inline label{flex:1 1 150px;display:flex;flex-direction:column;gap:2px;font-size:12px;margin:0}.member-access-inline input,.member-access-inline select{min-height:34px;height:34px;padding:4px 8px;font-size:13px}.member-access-inline .actions{margin:0}.member-access-inline .actions .button{min-height:34px;height:34px;padding:4px 14px;font-size:13px;white-space:nowrap}.access-filter-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 6px;padding:0;border-bottom:1px solid #e1e7ef}.access-filter-tab{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:38px;padding:8px 12px;border:1px solid transparent;border-bottom:2px solid transparent;border-radius:8px 8px 0 0;background:transparent;color:#596579;font:inherit;font-size:12px;font-weight:650;cursor:pointer}.access-filter-tab strong{font-variant-numeric:tabular-nums;font-size:12px}.access-filter-tab[aria-pressed="true"]{background:#eef3fa;border-color:#d7e0ed;border-bottom-color:#1f3c88;color:#173b7a;font-weight:800}.access-filter-tab:focus-visible{outline:2px solid #1f3c88;outline-offset:2px}#summaryCards[hidden],#mainPanel tr[hidden],#mainPanel .member-row[hidden],#memberFilterEmpty[hidden]{display:none!important}.member-rows{margin:6px 0 10px;border:1px solid #e3e8f1;border-radius:10px;overflow:hidden}.member-row+.member-row{border-top:1px solid #edf0f5}.member-row>summary{display:flex;align-items:center;gap:8px;min-height:44px;padding:4px 12px;cursor:pointer;list-style:none;font-size:14px}.member-row>summary::-webkit-details-marker{display:none}.member-row>summary::after{content:'▾';color:#64748b;font-size:12px}.member-row[open]>summary{background:#f3f6fc}.member-row[open]>summary::after{content:'▴'}.member-row>summary:focus-visible{outline:2px solid #1f3c88;outline-offset:-2px}.member-row>summary strong{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.member-row-role{flex:0 0 auto;font-size:12px;color:#52607a}.member-row>summary .tag{flex:0 0 auto;font-size:11px}.member-row-body{padding:10px 12px 12px;border-top:1px solid #edf0f5}.member-row-body p{margin:0 0 8px;font-size:12px;line-height:1.5;color:#52607a;overflow-wrap:anywhere}.member-row-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:8px}.member-row-fields label{display:grid;gap:4px;font-size:12px;color:#52607a}.member-row-fields input,.member-row-fields select{width:100%;min-height:44px;padding:8px 10px;border:1px solid #dce3ee;border-radius:8px;background:#fff;color:#172033;font:inherit;font-size:14px}.member-row-body .button{display:inline-flex;align-items:center;justify-content:center;min-width:64px;min-height:44px}.member-row-body .member-row-message{margin:8px 0 0;font-weight:600;color:#172033}.member-row-body .member-row-message:empty{display:none}#memberFilterEmpty{margin:10px 0;font-size:12px;color:#64748b}@media(max-width:620px){.access-filter-tabs{gap:4px}.access-filter-tab{flex:1 1 calc(50% - 4px);padding:8px 5px;min-height:42px}}`+`.meeting-form textarea{width:100%;min-height:82px;padding:9px 10px;border:1px solid #dce3ee;border-radius:8px;font:inherit;color:#172033;background:#fff}.meeting-form .trade-grid label{align-content:start}@media(max-width:700px){.meeting-form .trade-grid{grid-template-columns:1fr}}.admin-scope-switcher{display:flex;align-items:center;justify-content:flex-end;gap:8px;margin:-4px 0 10px;padding:0;background:transparent}.admin-scope-switcher[hidden]{display:none!important}.admin-scope-label{font-size:11px;font-weight:800;color:#7d8796;white-space:nowrap}.admin-scope-select{min-width:210px;min-height:36px;border:1px solid #dfe5ee;border-radius:9px;background:#fff;color:#334155;padding:7px 34px 7px 10px;font:inherit;font-size:12px;font-weight:700}.admin-scope-select:focus{outline:2px solid #cfe0f5;outline-offset:1px}.sidebar .admin-scope-switcher{position:static;display:grid;justify-content:stretch;gap:5px;flex:0 0 auto;margin:0 0 8px;padding:7px;border:0;border-bottom:1px solid #edf0f5;background:transparent;min-width:0}.sidebar .admin-scope-select{width:100%;min-width:0;max-width:100%;min-height:42px;font-size:13px}.sidebar .admin-scope-label{font-size:11px;word-break:keep-all}.admin-nav-subitems{display:grid;gap:1px;padding:3px 0 5px 12px}.admin-nav-subitems-label{padding:5px 9px 3px;font-size:11px;color:#667085;font-weight:800;word-break:keep-all}.sidebar nav .admin-nav-subitems a{font-size:12px;min-height:32px;word-break:keep-all}@media(max-width:860px){.admin-scope-switcher{position:sticky;top:0;z-index:18;margin:0 -12px 10px;padding:8px 12px;border-bottom:1px solid #e1e7ef;background:#fff}.admin-scope-label{margin-right:auto}.admin-scope-select{min-width:0;max-width:66vw;min-height:42px;font-size:13px}}.design-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.design-field{display:grid;gap:6px;padding:12px;border:1px solid #e6eaf1;border-radius:10px;background:#fafbfc}.design-field label,.design-field strong{font-size:12px}.design-field select{min-height:40px;border:1px solid #dce3ee;border-radius:8px;background:#fff;padding:8px 10px}.design-preview{display:grid;grid-template-columns:80px 1fr;gap:14px;align-items:center;margin-top:14px;padding:14px;border:1px solid #e6eaf1;border-radius:12px;background:linear-gradient(135deg,#fff,#f5f7fb)}.design-swatch{width:72px;height:72px;border-radius:18px;background:var(--preview-accent,#315d48);box-shadow:inset 0 0 0 10px color-mix(in srgb,var(--preview-accent,#315d48) 18%,white)}.design-note{font-size:11px;color:#718096;line-height:1.6}.design-live-preview{margin-top:14px;border:1px solid #e1e7ef;border-radius:12px;background:#f8fafc;overflow:hidden}.design-preview-toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-bottom:1px solid #e1e7ef;background:#fff}.design-preview-devices{display:flex;gap:6px;flex-wrap:wrap}.design-preview-devices button{border:1px solid #dce3ee;background:#fff;border-radius:8px;padding:6px 9px;font-size:11px;cursor:pointer}.design-preview-devices button.active{background:#1f3c88;color:#fff;border-color:#1f3c88}.design-frame-shell{padding:14px;overflow:auto;text-align:center}.design-frame{display:block;margin:0 auto;width:100%;height:520px;border:1px solid #cfd8e5;border-radius:10px;background:#fff;transition:width .18s ease}.design-frame[data-device="tablet"]{width:min(820px,100%)}.design-frame[data-device="mobile"]{width:min(390px,100%);height:640px}.design-frame iframe{width:100%;height:100%;border:0;background:#fff}@media(max-width:700px){.design-grid{grid-template-columns:1fr}.design-preview{grid-template-columns:56px 1fr}.design-swatch{width:52px;height:52px;border-radius:14px}}`+`:root{font-family:Inter,Pretendard,"Noto Sans KR",system-ui,sans-serif;color:#172033;background:#f5f7fb;color-scheme:light}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#f5f7fb;color:#172033}.topbar{display:none;height:58px;align-items:center;gap:16px;padding:0 22px;background:#fff;border-bottom:1px solid #e6eaf1;position:sticky;top:0;z-index:20}.brand{font-weight:800;color:#172033;text-decoration:none;letter-spacing:.06em}.context{display:flex;align-items:center;gap:8px;min-width:0}.context strong{font-size:14px}.context span{font-size:12px;color:#718096;padding-left:8px;border-left:1px solid #dfe5ee}.public-link{margin-left:auto;text-decoration:none;color:#374151;font-size:13px;padding:8px 11px;border:1px solid #dfe5ee;border-radius:9px}.layout{display:grid;grid-template-columns:236px minmax(0,1fr);min-height:100vh}.sidebar{position:sticky;top:0;height:100dvh;padding:8px 10px;background:#fff;border-right:1px solid #e6eaf1;display:flex;flex-direction:column;overflow:hidden}.scope{display:none}.scope span{display:block;color:#8a94a6;font-size:11px}.scope strong{display:block;margin-top:3px;font-size:14px}.sidebar nav{display:grid;gap:1px;overflow-y:auto;overflow-x:hidden;flex:1 1 auto;min-height:0;padding-right:2px;scrollbar-gutter:stable;scrollbar-width:thin}.sidebar nav button{width:100%;display:flex;align-items:center;justify-content:space-between;border:0;padding:6px 9px;border-radius:7px;background:transparent;color:#4b5563;text-align:left;font:inherit;font-size:12.5px;line-height:1.15;cursor:pointer}.sidebar nav button::after{content:'›';color:#98a2b3}.sidebar nav button:hover{background:#f5f7fb;color:#27364a}.sidebar nav button.active{background:#e8edf5;color:#111827;font-weight:850;box-shadow:inset 3px 0 0 #111827}.sidebar nav button.active::after{color:#111827;font-weight:900}.admin-nav-service-settings{display:flex!important;align-items:center;min-height:42px;margin:2px 0 9px;padding:10px 12px!important;background:#f1f6ff;border:1px solid #d7e4fb;border-radius:9px;color:#164784!important;font-weight:850!important;word-break:keep-all}.admin-nav-service-settings.active{background:#e6efff!important;border-color:#83aceb!important;color:#0f438d!important}.admin-nav-accordion{display:grid;gap:1px}.admin-nav-accordion-toggle{font-weight:850!important;color:#1f2937!important;background:#f7f8fa!important}.admin-nav-accordion-toggle::after{content:'+'!important;font-size:12px;font-weight:900}.admin-nav-accordion-toggle[aria-expanded="true"]{background:#eceff3!important;color:#111827!important}.admin-nav-accordion-toggle[aria-expanded="true"]::after{content:'−'!important;color:#111827!important}.admin-nav-accordion-panel{display:grid;gap:1px;padding:1px 0 2px 8px}.admin-nav-accordion-panel[hidden]{display:none!important}.sidebar nav a{width:100%;display:flex;align-items:center;border:0;padding:6px 9px;border-radius:7px;background:transparent;color:#4b5563;text-align:left;font:inherit;font-size:12.5px;line-height:1.15;cursor:pointer;text-decoration:none}.sidebar nav a:hover{background:#f5f7fb;color:#27364a}.sidebar nav a.active{background:#e8edf5;color:#111827;font-weight:850;box-shadow:inset 3px 0 0 #111827}.sidebar nav a.active[aria-current="page"]{color:#000}.admin-nav-group-label{display:block;margin:5px 8px 1px;padding-top:4px;border-top:1px solid #edf0f5;color:#98a2b3;font-size:9.5px;line-height:1.1;font-weight:800;letter-spacing:.04em}.sidebar nav>.admin-nav-group-label:first-child{margin-top:0;padding-top:0;border-top:0}.admin-subnav{display:none!important}.admin-subnav a{display:inline-flex;align-items:center;min-height:34px;padding:7px 10px;border:1px solid transparent;border-radius:8px;color:#596579;text-decoration:none;font-size:12px}.admin-subnav a:hover,.admin-subnav a.active{border-color:#dce3ee;background:#fff;color:#1f3c88;font-weight:700}.admin-subnav-lock{color:#8a94a6;font-size:12px}.boundary{font-size:11px;line-height:1.5;color:#8a94a6;padding:14px 10px;margin:18px 0 0;border-top:1px solid #edf0f5}.boundary a{color:inherit}.sidebar-footer{display:grid;gap:8px;margin-top:auto;padding:12px 10px 2px;border-top:1px solid #edf0f5}.sidebar-footer .public-link{margin:0;text-align:center}.sidebar-footer button{border:1px solid #dfe5ee;background:#fff;color:#374151;border-radius:9px;padding:8px 11px;font-size:12px;cursor:pointer}main{padding:26px 30px 40px;max-width:none;width:100%;min-width:0;background:#f5f7fb;color:#172033}main>*{width:100%;max-width:1480px}.heading{display:none!important}.heading .state{display:none}.eyebrow{font-size:11px;letter-spacing:.12em;color:#7d8796;margin:0 0 5px}.heading h1{font-size:25px;margin:0 0 5px;letter-spacing:-.04em}.heading p:not(.eyebrow){margin:0;color:#6b7280;font-size:13px}.state{font-size:12px;border:1px solid #dce3ee;background:#fff;border-radius:999px;padding:7px 10px;color:#596579;white-space:nowrap}.cards{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:12px}.card,.panel{background:#fff;border:1px solid #e6eaf1;border-radius:12px}.card{padding:14px}.card span{display:block;color:#7d8796;font-size:11px}.card strong{display:block;font-size:21px;margin-top:5px;letter-spacing:-.03em}.card small{display:block;color:#99a2b1;font-size:10px;margin-top:4px}.panel{padding:14px;min-height:0}.panel h2{font-size:15px;margin:0 0 10px}.loading,.empty{font-size:13px;color:#8a94a6}.loading-shell{display:grid;gap:12px}.loading-bar{height:14px;border-radius:999px;background:linear-gradient(90deg,#eef2f6 25%,#f8fafc 50%,#eef2f6 75%);background-size:200% 100%;animation:adminLoading 1.4s linear infinite}.loading-bar.short{width:34%}.loading-bar.mid{width:62%}@keyframes adminLoading{to{background-position:-200% 0}}.table-wrap{overflow:auto;border:1px solid #edf0f5;border-radius:10px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:9px 10px;border-bottom:1px solid #edf0f5;white-space:nowrap}th{background:#fafbfc;color:#667085}td{color:#3f4858}.tag{display:inline-flex;padding:3px 7px;border-radius:999px;background:#f1f4f8;color:#657083;font-size:10px}.tag.live{background:#edf8f1;color:#287347}.tag.warn{background:#fff5e9;color:#9a5a12}.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.button{display:inline-flex;text-decoration:none;border:1px solid #dce3ee;background:#fff;color:#334155;border-radius:8px;padding:8px 10px;font-size:12px}.button.primary{background:#1f3c88;color:#fff;border-color:#1f3c88}.service-list{display:grid;gap:8px}.service-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px;border:1px solid #edf0f5;border-radius:9px}.service-row.primary-row{border-color:#2f7a5f;background:#f1f7f3}.service-row.primary-row strong{font-size:14px;color:#174837}.service-row strong{font-size:13px}.service-row p{margin:3px 0 0;color:#7d8796;font-size:11px}.service-row a{font-size:11px;color:#1f3c88;text-decoration:none;white-space:nowrap;flex:0 0 auto}.service-row>div{min-width:0}.trade-form{margin-top:16px;padding-top:16px;border-top:1px solid #edf0f5}.trade-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.trade-grid label{display:grid;gap:5px;font-size:11px;color:#667085}.trade-grid input,.trade-grid select{width:100%;border:1px solid #dce3ee;border-radius:8px;background:#fff;color:#172033;padding:9px 10px;font:inherit}.trade-scope-box{margin-top:12px;padding:12px;border:1px solid #e6eaf1;border-radius:10px;background:#fafbfc}.trade-scope-box>strong{display:block;font-size:12px;margin-bottom:8px}.trade-company-checks{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.trade-company-checks label{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:7px;padding:8px;border:1px solid #e6eaf1;border-radius:8px;background:#fff;font-size:12px}.trade-company-checks small{color:#8a94a6}.trade-flash{min-height:18px;color:#9a5a12;font-size:12px}.panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;margin-bottom:12px}.panel-head h2{margin:0 0 4px}.panel-head .empty{margin:0}.panel-tools{display:grid;grid-template-columns:minmax(240px,1fr) 170px 160px auto;gap:8px;margin-bottom:12px}.panel-tools input,.panel-tools select{width:100%;min-height:38px;border:1px solid #dce3ee;border-radius:8px;background:#fff;color:#172033;padding:8px 10px;font:inherit;font-size:12px}.role-guide{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.role-card{padding:12px;border:1px solid #e6eaf1;border-radius:10px;background:#fafbfc}.role-card strong{font-size:12px}.role-card p{margin:6px 0 0;color:#6b7280;font-size:11px;line-height:1.55}.editor-shell{margin-top:16px;padding:14px;border:1px solid #dfe5ee;border-radius:12px;background:#fafbfc}.editor-shell .trade-form{margin-top:0;padding-top:0;border-top:0}.hidden{display:none!important}.activity-admin-view main{padding:18px 20px 28px}.activity-admin-view .heading{margin-bottom:8px}.activity-admin-view .heading h1{font-size:22px}.activity-admin-view .heading p:not(.eyebrow){font-size:12px}.activity-admin-view .cards{margin-bottom:8px}.activity-summary{display:flex;align-items:stretch;gap:8px;overflow-x:auto;margin-bottom:8px}.activity-summary .activity-metric{flex:1 1 0;min-width:116px;padding:9px 11px;border:1px solid #e6eaf1;border-radius:10px;background:#fff;display:flex;align-items:baseline;justify-content:space-between;gap:8px}.activity-metric span{font-size:11px;color:#7d8796}.activity-metric strong{font-size:18px;letter-spacing:-.03em}.activity-admin-panel{padding:10px}.activity-toolbar{display:grid;grid-template-columns:minmax(320px,1.45fr) minmax(220px,1fr) 138px 138px auto auto;gap:7px;align-items:center;margin-bottom:8px}.activity-toolbar input,.activity-toolbar select{width:100%;min-height:34px;border:1px solid #dce3ee;border-radius:8px;background:#fff;color:#172033;padding:6px 9px;font:inherit;font-size:11px}.activity-context{display:flex;align-items:center;gap:7px;min-width:0}.activity-context strong{font-size:13px;white-space:nowrap}.activity-context select{min-width:0;flex:1}.activity-context .tag{flex:0 0 auto}.activity-table-wrap th,.activity-table-wrap td{padding:7px 8px;vertical-align:top}.activity-table-wrap table{font-size:11px}.activity-seq,.activity-seq-head{width:52px;min-width:52px;text-align:center;color:#667085;font-variant-numeric:tabular-nums}.activity-seq{font-weight:700}.activity-seq-head{font-size:11px}.activity-person strong{font-size:12px}.activity-person small{display:block;color:#7d8796;margin-top:2px}.activity-table-wrap select,.activity-table-wrap input{min-height:31px;border:1px solid #dce3ee;border-radius:7px;background:#fff;color:#172033;padding:5px 7px;font:inherit;font-size:11px}.activity-table-wrap input[type="number"]{width:62px}.activity-status-note{display:block;margin-top:3px;color:#8a94a6;font-size:10px}.activity-manage details{min-width:230px}.activity-manage summary{cursor:pointer;display:inline-flex;align-items:center;min-height:31px;padding:5px 8px;border:1px solid #dce3ee;border-radius:7px;background:#fafbfc;color:#43506a;font-size:11px;font-weight:700}.activity-detail-grid{display:grid;gap:6px;margin-top:6px}.activity-detail-grid input,.activity-detail-grid select{width:100%}.activity-detail-meta{font-size:10px;color:#8a94a6;line-height:1.45}.activity-table-wrap .actions{margin-top:0;gap:5px;flex-wrap:nowrap}.activity-table-wrap .button{padding:7px 8px;font-size:11px}.activity-select-person{display:flex;align-items:flex-start;gap:7px}.activity-select-person input{margin-top:2px}.activity-select-person span{min-width:0}.activity-payment-summary{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 8px}.activity-payment-summary span{display:inline-flex;gap:5px;align-items:center;padding:6px 8px;border:1px solid #e6eaf1;border-radius:8px;background:#fff;color:#667085;font-size:11px}.activity-payment-summary strong{color:#172033}.activity-message-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}.activity-share-field textarea{width:100%;border:1px solid #dce3ee;border-radius:8px;background:#fff;padding:8px 10px;font:inherit;resize:vertical}.activity-message-history{margin-top:12px;padding-top:10px;border-top:1px solid #edf0f5}.activity-message-history>strong{font-size:12px}.activity-message-history p{margin:5px 0;color:#667085;font-size:10px}.activity-add{margin-top:8px;border:1px solid #e6eaf1;border-radius:10px;background:#fff;overflow:hidden}.activity-add>summary{cursor:pointer;padding:10px 12px;font-size:12px;font-weight:800;color:#334155}.activity-add .editor-shell{margin:0;border:0;border-top:1px solid #edf0f5;border-radius:0;background:#fafbfc}.activity-share-dialog{width:min(560px,calc(100vw - 28px));border:0;border-radius:14px;padding:0;box-shadow:0 24px 70px rgba(15,23,42,.24)}.activity-share-dialog::backdrop{background:rgba(15,23,42,.42)}.activity-share-shell{padding:16px}.activity-share-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}.activity-share-head h2{margin:0;font-size:17px}.activity-share-head p{margin:4px 0 0;color:#6b7280;font-size:11px;line-height:1.5}.activity-share-close{border:1px solid #dce3ee;background:#fff;border-radius:8px;min-width:34px;min-height:34px;cursor:pointer}.activity-share-state{margin:12px 0;padding:10px;border:1px solid #e6eaf1;border-radius:10px;background:#fafbfc;font-size:12px}.activity-share-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}.activity-share-field{display:grid;gap:5px;font-size:11px;color:#667085}.activity-share-field select,.activity-share-field input[type="datetime-local"],.activity-share-link{width:100%;min-height:38px;border:1px solid #dce3ee;border-radius:8px;background:#fff;padding:8px 10px;font:inherit}.activity-share-fields{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:10px}.activity-share-fields label{display:flex;align-items:center;gap:6px;padding:8px;border:1px solid #e6eaf1;border-radius:8px;background:#fff;font-size:11px}.activity-share-lock{margin:10px 0 0;padding:9px 10px;border-radius:8px;background:#f7f9fc;color:#667085;font-size:10px;line-height:1.5}.activity-share-link-row{display:grid;grid-template-columns:1fr auto;gap:7px;margin-top:10px}.activity-share-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}.activity-share-status{min-height:18px;margin:8px 0 0;color:#596579;font-size:11px}.activity-share-status.error{color:#9b2c2c}@media(max-width:620px){.activity-share-grid,.activity-share-fields{grid-template-columns:1fr 1fr}.activity-share-link-row{grid-template-columns:1fr}.activity-share-actions .button{flex:1;justify-content:center}}@media(max-width:860px){.topbar{display:flex;height:auto;min-height:52px;gap:8px;padding:8px 12px}.layout{grid-template-columns:1fr;min-height:0}.sidebar{position:static;height:auto;border-right:0;border-bottom:1px solid #e6eaf1;padding:8px 12px}.scope,.boundary{display:none}.sidebar nav{display:flex;flex-wrap:wrap;overflow:visible;gap:3px}.sidebar nav button{flex:0 0 auto;width:auto;white-space:nowrap;padding:8px 10px}.sidebar nav button::after{display:none}.sidebar nav a{flex:0 0 auto;width:auto;white-space:nowrap;padding:8px 10px}.activity-admin-view main{padding:10px 10px 20px}.activity-toolbar{grid-template-columns:1fr 1fr}.activity-context{grid-column:1/-1}.activity-public-link{justify-content:center}.activity-table-wrap{border:0;overflow:visible}.activity-table-wrap table,.activity-table-wrap tbody{display:block}.activity-table-wrap thead{display:none}.activity-table-wrap tr{display:grid;grid-template-columns:40px minmax(0,1fr) auto;gap:8px;padding:10px;border:1px solid #edf0f5;border-radius:10px;margin-bottom:8px;background:#fff}.activity-table-wrap td{display:block;border:0;padding:0;white-space:normal}.activity-table-wrap td:nth-child(1){grid-column:1}.activity-table-wrap .activity-seq{width:auto;min-width:0}.activity-table-wrap td:nth-child(2){grid-column:2}.activity-table-wrap td:nth-child(3){grid-column:3}.activity-table-wrap td:nth-child(4),.activity-table-wrap td:nth-child(5),.activity-table-wrap td:nth-child(6){grid-column:1/-1}.activity-manage details{min-width:0}.activity-table-wrap .actions{justify-content:flex-start}.admin-subnav{min-height:0;justify-content:flex-start;flex-wrap:wrap;margin-bottom:10px;padding:6px 0}.admin-subnav a{flex:0 0 auto;min-height:32px;white-space:nowrap}.cards{grid-template-columns:repeat(2,minmax(0,1fr))}.trade-grid,.trade-company-checks,.panel-tools,.role-guide{grid-template-columns:1fr}.panel-head{align-items:stretch}main{padding:14px 12px 24px}.topbar .context span{display:none}.topbar .public-link{padding:7px 9px;font-size:12px}.heading{gap:10px;margin-bottom:10px}.panel{min-height:0;padding:12px}.loading,.empty{min-height:0;margin:0;line-height:1.5}}@media(max-width:620px){.heading{display:grid}.heading .state{justify-self:start}.cards{grid-template-columns:1fr 1fr}.mall-decision{min-height:0}.mall-quick-actions{display:grid;grid-template-columns:1fr 1fr}.mall-quick-actions .button{justify-content:center}.context strong{font-size:13px}}/* ACTIVITY-ROSTER-COMPACT-001 (2026-12-20 소유자 모바일 캡처: 명단이 한 사람당 화면 반 이상을 차지) — 한 사람 = 두 줄. */.activity-party{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}.activity-party span{color:#667085;font-size:11px}.activity-status-note{display:inline-block;padding:1px 7px;border-radius:999px;background:#f2f4f7}tr[data-checkin="1"] .activity-status-note{background:#e7f6ec;color:#16794a;font-weight:700}tr[data-free] [data-payment-status]{display:none}@media(max-width:860px){.activity-table-wrap tr{grid-template-columns:26px minmax(0,1fr) auto auto;align-items:center;gap:6px 8px;padding:9px 10px;margin-bottom:6px}.activity-table-wrap td:nth-child(1){grid-column:1;grid-row:1}.activity-table-wrap td:nth-child(2){grid-column:2;grid-row:1}.activity-table-wrap td:nth-child(4){grid-column:3;grid-row:1}.activity-table-wrap td:nth-child(3){grid-column:4;grid-row:1;text-align:right}.activity-table-wrap td:nth-child(5){grid-column:1/3;grid-row:2}.activity-table-wrap td:nth-child(6){grid-column:3/-1;grid-row:2}.activity-table-wrap td.activity-manage:has(details[open]){grid-column:1/-1}.activity-table-wrap tr:has(td.activity-manage details[open]) td:nth-child(6){grid-row:3;grid-column:1/-1}.activity-table-wrap td:nth-child(3) select{display:block;margin-left:auto;max-width:96px}.activity-table-wrap td:nth-child(3) .activity-status-note{margin-top:3px}.activity-person strong{font-size:14px}.activity-person small{font-size:11px;word-break:break-all}.activity-table-wrap .activity-seq{font-size:12px}.activity-table-wrap .actions{justify-content:flex-end;flex-wrap:wrap}.activity-table-wrap .button,.activity-manage summary{min-height:30px;padding:5px 9px;font-size:12px}.activity-table-wrap input[type="number"]{width:46px;min-height:30px;padding:4px 5px;text-align:center}.activity-table-wrap tr[data-free] td [data-payment-status]{display:none}}
/* MISSION-ATTENDEE-ROW-001 (2026-12-27 소유자 지시): 참가자 명단은 한 사람을 가로 한 줄로. 저장·체크인 등은 「상세 관리」를 열거나 값을 바꾸면 바로 아래 나온다(휴대폰). */
@media(max-width:860px){.activity-table-wrap tr{grid-template-columns:18px minmax(0,1fr) auto auto auto;align-items:center;gap:4px 6px;padding:5px 2px;border-width:0 0 1px;border-radius:0;margin:0}
.activity-table-wrap tr[hidden]{display:none}
.activity-table-wrap td:nth-child(1){grid-area:1/1}.activity-table-wrap td:nth-child(2){grid-area:1/2;min-width:0}.activity-table-wrap td:nth-child(4){grid-area:1/3}.activity-table-wrap td:nth-child(5){grid-area:1/5}
.activity-table-wrap td:nth-child(3){grid-area:1/4;display:flex;align-items:center;gap:6px;text-align:left}.activity-table-wrap td:nth-child(3) select{display:inline-block;margin:0}
.activity-table-wrap td.activity-manage:has(details[open]){grid-area:2/1/auto/-1}
.activity-table-wrap .activity-person strong{display:block;overflow-wrap:anywhere}.activity-table-wrap .activity-person small{display:block;font-size:11px;letter-spacing:-.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.activity-table-wrap input[type="number"]{width:36px}.activity-table-wrap .activity-party span{display:none}
.activity-table-wrap td:nth-child(3) select{max-width:74px;padding:4px 2px}.activity-table-wrap td:nth-child(3) .activity-status-note,.activity-table-wrap td:nth-child(3) [data-payment-status]{display:none}
.activity-table-wrap .activity-manage summary{padding:5px 6px;white-space:nowrap}
.activity-table-wrap tr td:nth-child(6){display:none}
.activity-table-wrap tr:has(details[open]) td:nth-child(6),.activity-table-wrap tr[data-dirty] td:nth-child(6){display:block;grid-area:3/1/auto/-1}
.activity-table-wrap tr:has(details[open]) td:nth-child(3) .activity-status-note,.activity-table-wrap tr:not([data-free]):has(details[open]) td:nth-child(3) [data-payment-status]{display:block}
.activity-table-wrap tr:has(details[open]) .activity-person small{white-space:normal}
.activity-table-wrap tr[data-checkin="1"] .activity-person strong::after{content:' ✓';color:#1f7a4d}}
`;

const MALL_DASH_CSS=`.mall-command{display:grid;gap:12px}.mall-command-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:12px}.mall-command-box{border:1px solid #e6eaf1;border-radius:12px;padding:14px;background:#fafbfc}.mall-command-box h3{margin:0 0 8px;font-size:13px}.mall-command-kicker{font-size:10px;letter-spacing:.08em;color:#718096;text-transform:uppercase}.mall-money{font-size:28px;font-weight:800;letter-spacing:-.04em;margin:5px 0}.mall-proof{font-size:10px;color:#7d8796;line-height:1.5}.mall-flow{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;margin-top:10px}.mall-flow div{padding:9px;border:1px solid #e6eaf1;border-radius:9px;background:#fff}.mall-flow span{display:block;font-size:9px;color:#8a94a6}.mall-flow strong{display:block;font-size:14px;margin-top:3px}.mall-decisions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.mall-decision{padding:11px;border:1px solid #e6eaf1;border-radius:10px;background:#fff;min-height:128px}.mall-decision h4{font-size:12px;margin:6px 0}.mall-decision p{font-size:10px;line-height:1.55;color:#6b7280;margin:4px 0}.mall-decision strong{font-size:12px}.mall-action-scale{border-top:3px solid #2d7a50}.mall-action-test{border-top:3px solid #315d9a}.mall-action-observe{border-top:3px solid #9a7112}.mall-action-hold{border-top:3px solid #8c5660}.mall-activity{display:grid;gap:6px}.mall-activity-row{display:grid;grid-template-columns:80px 1fr auto;gap:9px;align-items:center;padding:8px 0;border-bottom:1px solid #edf0f5;font-size:11px}.mall-activity-row:last-child{border-bottom:0}.mall-activity-row small{color:#8a94a6}.mall-next{padding:12px;border-radius:10px;background:#172033;color:#fff}.mall-next small{display:block;color:#aeb9cb;margin-bottom:5px}.mall-next strong{font-size:15px}.mall-next p{font-size:11px;line-height:1.5;color:#cbd5e1;margin:6px 0 0}.mall-login-guide{display:grid;gap:12px}.mall-login-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.mall-login-item{padding:12px;border:1px solid #e6eaf1;border-radius:10px;background:#fafbfc}.mall-login-item strong{display:block;font-size:12px;margin-bottom:5px}.mall-login-item p{margin:0;color:#6b7280;font-size:10px;line-height:1.55}.mall-login-step{padding:12px;border-radius:10px;background:#f7f9fc;border:1px solid #e4e9f1}.mall-login-step strong{display:block;font-size:12px;margin-bottom:4px}.mall-login-step p{margin:0;color:#697386;font-size:11px;line-height:1.55}.mall-quick-actions{display:flex;gap:7px;flex-wrap:wrap}.mall-quick-actions .button{background:#fff}.mall-command-box h2{margin:0 0 6px;font-size:16px}.mall-brief{margin:0 0 8px;font-size:14px;color:#2d6a4f;font-weight:700}.mall-brief.is-alert{color:#a12a37}.mall-flow .mall-tile-alert{background:#fdf1f2;border-color:#e6b5bb}.mall-sub{margin:14px 0 6px!important;font-size:13px!important}.mall-order-tiles{grid-template-columns:repeat(5,minmax(0,1fr))}.mall-order-row{display:grid;gap:2px;padding:7px 0;border-bottom:1px solid #edf0f5;font-size:13px}.mall-order-row span{color:#5b6472;font-size:12px}.mall-ai-detail>summary{cursor:pointer;font-weight:700;font-size:14px;min-height:32px;display:flex;align-items:center}.mall-command .mall-flow span{font-size:11px}.mall-command .mall-proof{font-size:11px}@media(max-width:900px){.mall-command-grid,.mall-decisions,.mall-login-grid{grid-template-columns:1fr 1fr}.mall-flow{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:620px){.mall-command-grid,.mall-decisions,.mall-login-grid{grid-template-columns:1fr}.mall-flow{grid-template-columns:repeat(3,minmax(0,1fr))}.mall-flow.mall-order-tiles{grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}.mall-flow.mall-order-tiles div{padding:7px 2px;text-align:center}.mall-flow.mall-order-tiles span{white-space:nowrap}}`;

function clientMain(POLICY,ADMIN_HUB,CHANNEL_CATALOG){
  const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
  const SUPABASE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
  const GROWTH_API='/marketing-connect-api';
  const MAIL_CONTROL='/api/mail/control';
  const DESIGN_API='/workspace-api/v1/design-profiles';
  const SITE_CHROME_API='/workspace-api/v1/site-chrome';
  const LANGUAGE_API='/api/i18n/v1/admin';
  const AFFILIATE_API='/api/affiliate';
  const EXTERNAL_ACCOUNT_CONTROL='/api/control/external-accounts';
  let platformAdminSessionToken='';
const CHANNEL_AUTOMATION='/marketing-publish-api';

  const SESSION_KEY='ekodi-workspace-admin-session';
  const ADMIN_SSO_RECOVERY_KEY='ekodi-workspace-admin-sso-recovery-v1';
  const ADMIN_SSO_SUPPRESS_KEY='ekodi-workspace-admin-sso-suppress-v1';
  const ADMIN_SSO_RECOVERY_MAX_AGE_MS=2*60*1000;
  const PLATFORM_ADMIN_INTENT_KEY='ekodi-platform-admin-intent';
  const PLATFORM_ADMIN_INTENT_MAX_AGE_MS=10*60*1000;
      const AUTH_URL='https://ekodi.kr/auth/';
  // Owner decision 2026-12-06: cgma.or.kr/admin is the outside address of ekodi.kr/cgma/admin.
  // The cgma.or.kr Pages layer proxies this page; resolve routes as /cgma/admin and build links
  // without the /cgma prefix so the browser keeps showing cgma.or.kr/admin/...
  const HOST_ALIAS_PREFIX=({'cgma.or.kr':'/cgma'})[location.hostname]||'';
  const clean=((HOST_ALIAS_PREFIX&&!location.pathname.startsWith(HOST_ALIAS_PREFIX+'/')?HOST_ALIAS_PREFIX:'')+location.pathname).replace(/\/+$/,'');
  const tradeAdminMatch=clean.match(/^\/[^/]+\/trade\/admin(?:\/([^/]+)(?:\/[^/]+)*)?$/i);
  const tradeAdminRoute=Boolean(tradeAdminMatch);
  if(tradeAdminRoute&&!['publishing','marketing','channels'].includes(String(tradeAdminMatch?.[1]||'').toLowerCase()))return;
  const standaloneMall=clean.match(/^\/ekodimall\/admin(?:\/([^/]+)(?:\/[^/]+)*)?$/i);
  const genericService=clean.match(/^\/([^/]+)\/([^/]+)\/admin(?:\/([^/]+)(?:\/[^/]+)*)?$/i);
  const root=clean.match(/^\/([^/]+)\/admin(?:\/([^/]+)(?:\/[^/]+)*)?$/i);
  const mall=Boolean(standaloneMall);
  const publicWorkspace=(standaloneMall?'ekodibiz':genericService?.[1]||root?.[1]||'ekodibiz').toLowerCase();
  const workspace=({mission:'ekodimission',cgconnect:'cheonggye'})[publicWorkspace]||publicWorkspace;
  const service=mall?'mall':(genericService?.[2]?.toLowerCase()||null);
  const MISSION_DEFAULT_ACTIVITY='260926-chuseok-open-table';
  const MISSION_ACTIVITY_PUBLIC_PATHS=Object.freeze({
    '260926-chuseok-open-table':'/mission/apply/260926-open-table',
    '261003-autumn-community-trip':'/mission/apply/261003-autumn-trip'
  });
  function isMissionChristmasActivity(key){return /^(?:261225-christmas-(?:worship|open-table|cooperation)|2612(?:18|19|20|21|22|23|24)-christmas-outreach-(?:am|pm))$/.test(String(key||''))}
  function missionActivityPublicUrl(activity,activityKey){
    if(isMissionChristmasActivity(activityKey))return '/mission/christmas/2026';
    const candidate=[activity?.public_url,activity?.application_url,activity?.public_path].find(value=>typeof value==='string'&&value.trim());
    if(candidate){
      try{
        const url=new URL(candidate,location.origin);
        if(url.origin===location.origin&&/^\/(?:ekodimission|mission)\//.test(url.pathname))return url.pathname.replace(/^\/ekodimission(?=\/|$)/,'/mission')+url.search+url.hash;
      }catch{}
    }
    return MISSION_ACTIVITY_PUBLIC_PATHS[activityKey]||'/mission/activities';
  }
  const defaultSection='overview';
  const rawSection=standaloneMall?.[1]||(genericService?.[3]||root?.[2]||((workspace==='ekodibiz'||workspace==='ekodi-biz')&&!service?'business-center':defaultSection));
  const section=(rawSection==='channel-settings'?'channels':rawSection).toLowerCase();
  const CHANNEL_TARGETS=new Map((CHANNEL_CATALOG||[]).map(target=>[target.id,target]));
  const CHANNEL_PROVIDERS=Object.freeze(Object.fromEntries((CHANNEL_CATALOG||[]).map(target=>[target.id,target])));
  const CHANNEL_AUTH_PATHS=Object.freeze({youtube:'/v1/connect/youtube/start',meta:'/v1/connect/meta/start',threads:'/v1/connect/threads/start'});
  const base=HOST_ALIAS_PREFIX&&HOST_ALIAS_PREFIX===`/${publicWorkspace}`?'':`/${publicWorkspace}`;
  const adminBase=standaloneMall?'/ekodimall/admin':service==='mall'?'/ekodimall/admin':service?`${base}/${service}/admin`:`${base}/admin`;
  const sectionHref=key=>key==='overview'?`${adminBase}/overview`:`${adminBase}/${key==='channels'?'channel-settings':key}`;
  const $=id=>document.getElementById(id);
  const CHANNEL_OAUTH_RESULT_KEY='ekodi-channel-oauth-result-v1';
  const CHANNEL_OAUTH_POPUP_NAME='ekodi_channel_oauth_popup';
  // sessionStorage survives the round-trip through Google's site in the same popup.
  // Some browsers clear window.name during cross-site navigation.
  const CHANNEL_OAUTH_POPUP_MARKER='ekodi-channel-oauth-popup-pending-v1';
  let channelOAuthNotice=null;
  // 연결 안내에 남겨 둘 마지막 승인 결과. 위 알림은 한 번 쓰면 비워지고, 창 사이 신호가 두 번 오면 화면도 두 번 그려진다.
  let connectGuideNotice=null;
  // An OAuth redirect can only confirm that the callback ran. A completed
  // channel connection must also exist in the current tenant's live vault.
  const channelOAuthConfirmed=(result,connections)=>result?.status==='success'&&
    (connections||[]).some(x=>x.status==='active'&&
      (result.provider==='meta'?['facebook','instagram'].includes(x.provider):x.provider===result.provider));
  const channelOAuthCopy=(result,verified,label)=>verified
    ?label+' 계정 연결이 서버에서 확인됐습니다. 다시 인증할 필요가 없습니다.'
    :result.status==='success'
      ?label+' 인증 화면에서 돌아왔지만 서버의 활성 연결을 확인하지 못했습니다. 인증 결과 확인 버튼으로 상태를 조회하세요. 연결이 확인되기 전에는 재인증을 반복하지 마세요.'
      :label+' 인증을 완료하지 못했습니다.'+(result.reason?' '+result.reason:'');
  const channelOAuthResultFromLocation=()=>{
    const params=new URLSearchParams(location.search),status=params.get('ekodi_connect');
    if(!['success','error'].includes(String(status||'')))return null;
    return {type:'ekodi-channel-oauth-result',status,provider:params.get('provider')||'',connections:Number(params.get('connections')||0),reason:params.get('reason')||'',at:Date.now()};
  };
  const clearChannelOAuthResultUrl=()=>{
    const url=new URL(location.href);
    for(const key of ['ekodi_connect','provider','connections','reason'])url.searchParams.delete(key);
    history.replaceState(history.state,'',url.pathname+url.search+url.hash);
  };
  const publishChannelOAuthResult=result=>{
    if(!result)return;
    try{localStorage.setItem(CHANNEL_OAUTH_RESULT_KEY,JSON.stringify(result))}catch{}
    try{const bus=new BroadcastChannel(CHANNEL_OAUTH_RESULT_KEY);bus.postMessage(result);bus.close()}catch{}
  };
  const initialChannelOAuthResult=channelOAuthResultFromLocation();
  if(initialChannelOAuthResult){
    publishChannelOAuthResult(initialChannelOAuthResult);
    clearChannelOAuthResultUrl();
    let returnedInPopup=window.name===CHANNEL_OAUTH_POPUP_NAME;
    try{
      if(sessionStorage.getItem(CHANNEL_OAUTH_POPUP_MARKER)==='pending')returnedInPopup=true;
      sessionStorage.removeItem(CHANNEL_OAUTH_POPUP_MARKER);
    }catch{}
    if(returnedInPopup){
      // A callback is not proof of an active tenant-scoped OAuth connection.
      // An error callback must never be shown as a completed authorization.
      const callbackOk=initialChannelOAuthResult.status==='success';
      const callbackLabel=({youtube:'YouTube',meta:'Facebook · Instagram',threads:'Threads'})[initialChannelOAuthResult.provider]||'채널';
      const callbackTitle=callbackLabel+(callbackOk?' 인증 응답 접수 · 연결 확인 중':' 인증 실패 · 연결되지 않음');
      const callbackMessage=callbackOk?'실제 채널 연결은 관리자 화면의 활성 OAuth 원장으로 확인하세요.':(channelConnectReason(initialChannelOAuthResult.reason)||'승인이 완료되지 않았습니다. 관리자 화면에서 「연결」을 다시 눌러 주세요.');
      document.body.innerHTML='<main style="font-family:system-ui,sans-serif;max-width:440px;margin:48px auto;padding:24px;text-align:center"><h1 style="font-size:20px">'+callbackTitle+'</h1><p style="color:#667085" data-oauth-callback-message></p><button type="button" style="padding:10px 16px">창 닫기</button></main>';
      document.querySelector('[data-oauth-callback-message]').textContent=callbackMessage;
      document.querySelector('main button').onclick=()=>window.close();
      // 실패하면 사유를 읽을 수 있게 창을 그대로 둔다. 성공했을 때만 자동으로 닫는다.
      if(callbackOk)setTimeout(()=>window.close(),120);
      return;
    }
    channelOAuthNotice=initialChannelOAuthResult;
  }
  async function applyChannelOAuthResult(result){
    if(!result||result.type!=='ekodi-channel-oauth-result'||!['success','error'].includes(String(result.status||'')))return;
    if(!['channels','publishing','marketing'].includes(section))return;
    channelOAuthNotice=result;
    try{await channel()}catch{}
    // The redirect may arrive before local UI state refresh. Read the
    // authenticated tenant-scoped connection ledger, not the URL alone.
    let liveConnections=[];
    try{const ledger=await growth('/v1/connections');liveConnections=ledger.connections||[]}catch{}
    const ok=channelOAuthConfirmed(result,liveConnections);
    const label=CHANNEL_PROVIDERS[result.provider]?.label||result.provider||'채널';
    if($('pageCopy'))$('pageCopy').textContent=channelOAuthCopy(result,ok,label);
    state(ok?'채널 연결 완료':'채널 연결 확인 필요');
  }
  try{
    const channelOAuthBus=new BroadcastChannel(CHANNEL_OAUTH_RESULT_KEY);
    channelOAuthBus.onmessage=event=>applyChannelOAuthResult(event.data);
    window.addEventListener('pagehide',()=>channelOAuthBus.close(),{once:true});
  }catch{}
  window.addEventListener('storage',event=>{
    if(event.key!==CHANNEL_OAUTH_RESULT_KEY||!event.newValue)return;
    try{applyChannelOAuthResult(JSON.parse(event.newValue))}catch{}
  });
  const fmt=n=>new Intl.NumberFormat('ko-KR').format(Number(n||0));
  const meta={services:['서비스설정','이 사이트의 공통 서비스 메뉴 표시 여부를 설정합니다. 실제 기능 사용 권한은 별도입니다.'],chrome:['헤더 · 푸터','이 사이트의 헤더와 푸터 기본정보를 관리합니다. 저장하면 이 사이트에만 반영됩니다.'],overview:['운영 홈','지금 확인할 상태와 다음 행동을 한눈에 봅니다.'],'business-center':['에코디비즈 통합업무센터','사업 · 교육 · 행정 · 문서 · 보고를 한곳에서 관리합니다.'],sales:['영업장부','게시 → 유입 → 상품조회 → 제휴클릭 → 전환을 실제 이벤트로 확인합니다.'],products:['상품관리','공개 쇼핑몰 상품과 판매처 연결을 관리합니다.'],suppliers:['공급처별 상품','등록된 공급처와 전체 판매자·제휴 상품을 조회합니다.'],sourcing:['판매채널 · 공급망','공통 판매·공급망 엔진에 등록된 제휴처 가운데 에코디몰에서 실제 사용할 판매채널과 적용 여부를 관리합니다.'],amazon:['Amazon 연결','Seller Central, 상품·가격·재고·주문·FBA 및 선택형 AWS 연결 상태를 관리합니다.'],marketing:['마케팅 AI','콘텐츠 생성, UTM, 캠페인과 게시 준비를 관리합니다.'],channels:['채널설정','게시 채널 연결, 운영설정과 자동게시 상태를 한곳에서 관리합니다.'],automation:['자동화','콘텐츠 생성과 예약게시 자동화 준비 상태를 확인합니다.'],growth:['AI 자동영업','아고다·쿠팡 상품의 추천·게시·유입·전환 현황과 자동 배분 설정을 관리합니다.'],analytics:['성과·학습','판매·채널·캠페인 성과와 AI 학습 결과를 확인합니다.'],mall:['에코디몰','에코디비즈가 운영하는 쇼핑몰 서비스입니다.'],work:['업무','업무 서비스 상태를 확인합니다.'],finance:['통장 · 재무','연결계좌, 거래내역, 이체요청·승인과 재무 상태를 기관 범위에서 관리합니다.'],'tax-filing':['세금신고','에코디비즈 세금신고 자료를 모아 내려받거나 세무사에게 전달합니다.'],tax:['세금 · 증빙','에코디비즈 전자세금계산서·공급자·거래처·발행대장을 관리합니다.'],confirmations:['지급·수령 확인','지급과 수령을 분리 관리하고 필요할 때 같은 거래번호로 연결합니다.'],languages:['다국어 번역·게시','이 사이트의 번역 진행 상태와 실제 게시 여부를 관리합니다.'],members:['사용자 · 권한','운영공간 로컬 역할과 권한을 관리합니다.'],design:['사이트 설정','디자인과 다국어 등 고객 화면의 표시 설정을 관리합니다.'],publishing:['채널관리','이 운영공간의 SNS 계정 연결, OAuth 인증, 예약·반복 게시와 자동게시 상태를 관리합니다.'],mail:['메일','도메인 메일 주소, Gmail 전달, DNS 인증 상태를 관리합니다.'],saturday:['선교회 토요모임','토요일 공통본문과 말씀나눔·찬양·기도·모임 이후 일정을 선교회 소속으로 관리합니다.'],activities:['활동 · 참가자','활동별 신청·대기·확정·참석·불참·취소와 체크인, 역할, 동반자, 후속관리를 한 화면에서 관리합니다.'],status:['상태 · 배포','이 운영공간의 현재 접근·공개·권한 상태와 플랫폼 배포 확인 경로를 한눈에 봅니다.'],records:['설정 · 기록','운영공간 권한 경계, 변경·감사 기록과 관련 관리 화면을 확인합니다.'],member:['정회원명단','가입신청 승인과 정회원 명단을 한 화면에서 관리합니다. 줄을 누르면 바로 수정됩니다.'],stores:['전체 상가상인명단','정회원·가입신청(설문 응답)·가입대상·가입거절·빈점포·폐업까지 청계 상가 전체를 한 명부로 관리합니다. 줄을 누르면 바로 수정됩니다.'],bylaws:['상인회 정관','현재 시행 중인 청계면상인회 정관입니다.'],documents:['문서함','통장사본·고유번호증·사업자등록증 등 이 사이트의 발급서류와 공식문서를 등록·검색하고, 열람·공유 이력을 기록합니다. 필요하면 만료되는 공유 링크로 전달합니다.'],edocs:['전자문서 · 서명','이 사이트의 회의록·결의서·계약서 등 꼭 필요한 문서를 링크로 순서대로(왼쪽부터) 서명받고, 서명 없이 보관할 문서와 함께 영구 기록으로 관리합니다.']};
  // These existing CGMA operations remain owned by their Supabase/D1 APIs.
  // Same-origin embedded panels reuse the original server permission gate.
  const CGMA_EMBEDDED_PANELS=Object.freeze({booths:'festivalManager','market-oversight':'controlTower',petitions:'petitionManager','ip-archive':'ipArchive','education-survey':'educationSurveyManager'});
  const CGMA_ONLY_SECTIONS=new Set(Object.keys(CGMA_EMBEDDED_PANELS));
  Object.assign(meta,{applications:['정회원 신청 승인','신규·기존 점포의 정회원 자격 신청을 심사합니다.'],booths:['축제 부스 선정','축제 참여부스 신청을 검토하고 선정합니다.'],'market-oversight':['상권 운영 현황','상권 참여와 운영카드를 확인합니다.'],petitions:['민원·동의 접수','운영상 필요한 비공개 접수만 확인합니다.'],'ip-archive':['지식재산권 자료실','상인회 자료 원본 권한과 공유내역을 확인합니다.'],'education-survey':['AI 교육 신청현황','교육 수요조사 집계와 동의된 신청 연락처를 확인합니다.'],accounting:['수입·지출 관리','상인회 예산 대비 집행과 세부내역을 총무가 입력·수정합니다. 정회원은 /cgma/member/accounting에서 열람합니다.']});
  const isBizWorkspace=service==='mall'||workspace==='ekodi-biz'||workspace==='ekodibiz';
  const serviceSections=workspace==='cgma'?[['edocs','전자문서 · 서명'],['documents','문서함'],['confirmations','지급·수령 확인']]:[['mail','메일'],['confirmations','지급·수령 확인'],['work','업무'],['finance','재무'],['edocs','전자문서 · 서명'],['documents','문서함']];
  if(isBizWorkspace)serviceSections.push(['mall','에코디몰']);
  const peopleSections=workspace==='cgma'?[['stores','전체 상가상인명단'],['member','정회원명단'],['bylaws','상인회 정관'],['festival','모터페스티벌 신청'],['members','관리자 · 권한']]:[['members','사용자 · 권한']];
  const contentSections=[...(workspace==='ekodimission'?[['saturday','토요모임'],['activities','행사 · 신청자']]:[]),['publishing','채널관리'],['marketing','마케팅 AI']];
  // 청계면상인회 전용 업무(전자문서·정회원·모터페스티벌)는 모든 관리자 역할의 메뉴에 같은 순서로 나타납니다.
  // 2026-12-20 회장 지시: 마이페이지 사이트관리와 같은 분류(회원·상가 / 행사·참여 / 회계·문서).
  const cgmaSiteGroups=workspace==='cgma'?[{id:'cgma-members',label:'상가 · 회원 명단',sections:[['stores','전체 상가상인명단'],['member','정회원명단']]},{id:'cgma-events',label:'행사 · 참여',sections:[['booths','축제 참여부스 선정'],['festival','모터페스티벌 신청'],['education-survey','AI 교육 신청현황']]},{id:'cgma-docs',label:'회계 · 문서',sections:[['accounting','수입·지출 관리'],['edocs','전자문서 · 서명'],['bylaws','상인회 정관'],['ip-archive','지식재산권 자료실']]}]:[];
  const standardRootGroups=[
    ...cgmaSiteGroups,
    {id:'home',label:'운영',sections:[['overview','운영 홈'],...(isBizWorkspace&&!service?[['business-center','비즈 통합업무센터']]:[])]},
    {id:'work',label:'고객 · 업무',sections:[['work','업무'],['confirmations','지급 · 수령 확인']]},
    {id:'marketing',label:'마케팅',sections:[...(workspace==='ekodimission'?[['saturday','토요모임'],['activities','행사 · 신청자']]:[]),['marketing','마케팅 AI'],['publishing','채널관리']]},
    {id:'management',label:'경영',sections:[['finance','재무'],...(isBizWorkspace&&!service?[['tax-filing','세금신고']]:[]),['edocs','전자문서 · 서명'],['documents','문서함']]},
    {id:'tools',label:'운영도구',sections:[['mail','메일'],['languages','다국어 번역 · 게시']]},
    {id:'site-access',label:'사이트 관리',sections:[['chrome','헤더 · 푸터'],['design','사이트 디자인'],...(workspace==='cgma'?peopleSections.filter(([key])=>key==='members'):peopleSections),['status','운영 상태'],['records','변경 · 감사 기록']]}
  ];
  const localRootGroups=[
    ...cgmaSiteGroups,
    {id:'today',label:'오늘 할 일',sections:[['overview','운영 홈'],...(workspace==='ekodimission'?[['saturday','토요모임'],['activities','행사 · 신청자']]:[])]},
    {id:'communication',label:'소통 · 콘텐츠',sections:[['publishing','채널관리'],['marketing','마케팅 AI'],['mail','메일']]},
    {id:'work',label:'업무 처리',sections:[['work','업무'],['confirmations','지급 · 수령 확인'],['finance','재무'],['edocs','전자문서 · 서명'],['documents','문서함']]}
  ];
  const viewerRootGroups=[{id:'view',label:'조회',sections:[['overview','운영 홈'],['finance','재무'],['status','운영 상태']]}];
  const specialistRootGroups=[{id:'specialist',label:'외부 전문작업',sections:[['overview','운영 홈'],['status','운영 상태']]}];
  const adminHubScopes=Array.isArray(ADMIN_HUB?.scopes)?ADMIN_HUB.scopes:[];
  const taxMenu=Array.isArray(ADMIN_HUB?.taxMenu)?ADMIN_HUB.taxMenu:[];
  const adminHubSource=new URLSearchParams(location.search).get('source')||'';
  const mallDirectSections=[['overview','홈'],['products','상품'],['suppliers','공급처별 상품'],['sourcing','판매채널 · 공급망'],['analytics','주문 · 성과'],['channels','게시채널'],['growth','자동운영'],['confirmations','지급 · 수령'],['design','몰 설정']];
  const mallDelegatedGroups=[
    {id:'home',label:'홈',sections:[['overview','운영 홈']]},
    {id:'catalog',label:'상품 · 공급',sections:[['products','상품'],['suppliers','공급처별 상품'],['sourcing','판매채널 · 공급망']]},
    {id:'sales',label:'판매 · 채널',sections:[['analytics','주문 · 성과'],['channels','게시채널']]},
    {id:'automation',label:'자동운영',sections:[['growth','AI 자동영업']]},
    {id:'settlement',label:'지급 · 수령',sections:[['confirmations','지급 · 수령']]},
    {id:'settings',label:'설정',sections:[['design','몰 설정']]}
  ];
  const mallLocalGroups=[
    {id:'today',label:'오늘 판매',sections:[['overview','운영 홈'],['analytics','주문 · 성과']]},
    {id:'catalog',label:'상품 · 공급',sections:[['products','상품'],['suppliers','공급처별 상품'],['sourcing','판매채널 · 공급망']]},
    {id:'growth',label:'홍보 · 자동운영',sections:[['channels','게시채널'],['growth','AI 자동영업']]},
    {id:'settlement',label:'지급 · 수령',sections:[['confirmations','지급 · 수령']]},
    {id:'settings',label:'설정',sections:[['design','몰 설정']]}
  ];

  let workspaceContext=null;
  let workspaceRole='';
  let siteServiceSnapshot=null,siteServiceError='';
  let aiToolSnapshot=null,aiToolError='';
  let sitePreferenceWritePending=false;
  function serviceMenuVisible(key){
    if(!Array.isArray(siteServiceSnapshot?.items))return true;
    // The Mall owns a local "channels" route while the shared catalog stores
    // social publishing visibility under "publishing". Translate only this
    // established route; do not give the menu extra privileges.
    const catalogSection=service==='mall'&&key==='channels'?'publishing':key;
    const related=siteServiceSnapshot.items.filter(x=>x.readiness==='ready'&&x.navSection===catalogSection);
    return !related.length||related.some(x=>x.menuVisible===true);
  }
  async function siteServiceApi(name,body,resultKey='items'){
    const token=await accessToken();if(!token||!workspaceContext?.tenantId)throw new Error('사이트 관리자 로그인 필요');
    const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/'+name,{method:'POST',cache:'no-store',
      headers:{apikey:SUPABASE_KEY,authorization:'Bearer '+token,'content-type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
    const data=await r.json().catch(()=>null);
    if(!r.ok)throw new Error(data?.message||data?.error||'서비스 설정 연결 오류 ('+r.status+')');
    if(!Array.isArray(data?.[resultKey]))throw new Error('서비스 원장 응답 형식 오류');
    return data;
  }
  async function loadSiteServices(){
    const tenant=workspaceContext?.tenantId;
    if(!tenant){siteServiceSnapshot=null;aiToolSnapshot=null;siteServiceError='사이트 문맥 확인 필요';return;}
    const results=await Promise.allSettled([
      siteServiceApi('tenant_site_service_catalog_snapshot',{p_tenant_id:tenant}),
      siteServiceApi('tenant_ai_tool_catalog_snapshot',{p_tenant_id:tenant},'tools')
    ]);
    if(results[0].status==='fulfilled'){siteServiceSnapshot=results[0].value;siteServiceError='';}
    else{siteServiceSnapshot=null;siteServiceError=results[0].reason?.message||'서비스 설정 연결 실패';}
    if(results[1].status==='fulfilled'){aiToolSnapshot=results[1].value;aiToolError='';}
    else{aiToolSnapshot=null;aiToolError=results[1].reason?.message||'AI 도구 원장 연결 실패';}
  }
  async function siteServiceSettings(){
    $('summaryCards').replaceChildren();
    renderTenantServiceAdmin($('mainPanel'),{siteKey:service==='mall'?'ekodimall':workspace,items:(siteServiceSnapshot?.items||[]).filter(item=>!commonSections||!item.navSection||commonSections.includes(item.navSection)),error:siteServiceError,
      aiTools:aiToolSnapshot?.tools||[],aiError:aiToolError,
      onToggle:async(item,next)=>{
        if(sitePreferenceWritePending)return;
        sitePreferenceWritePending=true;
        try{
          // The write RPC alone is not a save receipt: fetch an independent
          // server snapshot before updating the visible menu or showing success.
          siteServiceSnapshot=await confirmTenantServicePreference({
            call:siteServiceApi,tenantId:workspaceContext.tenantId,
            kind:'service',id:item.key,selected:next
          });
          siteServiceError='';renderNav(workspaceRole);
        }catch(e){
          siteServiceError=e.message||'서비스 설정 저장 확인 실패';
        }finally{
          sitePreferenceWritePending=false;
          await siteServiceSettings();
        }
      },
      onAiToggle:async(item,next)=>{
        if(sitePreferenceWritePending)return;
        sitePreferenceWritePending=true;
        try{
          aiToolSnapshot=await confirmTenantServicePreference({
            call:siteServiceApi,tenantId:workspaceContext.tenantId,
            kind:'ai',id:item.id,selected:next
          });
          aiToolError='';
        }catch(e){
          aiToolError=e.message||'AI 도구 설정 저장 확인 실패';
        }finally{
          sitePreferenceWritePending=false;
          await siteServiceSettings();
        }
      },
    });
    // EKODI O2O is an optional capability inside existing site service settings.
    // All issuance/revocation authorization is checked again by tenant-scoped RPCs.
    const o2oSite=tenantO2OSiteId(workspace,service);
    if(o2oSite && workspaceContext?.tenantId){
      mountTenantO2OManager($('mainPanel'),{
        tenantId:workspaceContext.tenantId,siteId:o2oSite,
        call:async(rpc,body)=>{
          const token=await accessToken();if(!token)throw new Error('O2O_AUTH_REQUIRED');
          const response=await fetch(SUPABASE_URL+'/rest/v1/rpc/'+rpc,{
            method:'POST',cache:'no-store',credentials:'omit',
            headers:{apikey:SUPABASE_KEY,authorization:'Bearer '+token,'content-type':'application/json'},
            body:JSON.stringify(body),signal:AbortSignal.timeout(12000)
          });
          if(!response.ok)throw new Error('O2O_RPC_UNAVAILABLE');
          return response.json();
        }
      });
    }
    // Service settings is the existing site-admin surface; do not invent a
    // second notification administrator menu or trust its client-side site.
    // A verified member token is independently scoped by the central API.
    const notificationTopic=mall?'mall'
      :workspace==='ekodimission'?'mission'
      :['ekodichurch','ekodi-church'].includes(workspace)?'church'
      :['cgma','cheonggye'].includes(workspace)?'community':null;
    if(notificationTopic){
      mountTenantNotificationMetrics($('mainPanel'),{
        topic:notificationTopic,
        load:async (key,window='7d')=>{
          const token=await accessToken();
          if(!token)throw new Error('AUTH_REQUIRED');
          const response=await fetch('/api/notifications/admin/summary?topic='+encodeURIComponent(key)+'&window='+encodeURIComponent(window),{
            headers:{authorization:'Bearer '+token,accept:'application/json'},
            cache:'no-store',credentials:'omit'
          });
          if(!response.ok)throw new Error('TOPIC_NOT_AUTHORIZED');
          return response.json();
        }
      });
    }
    state(siteServiceError||aiToolError?'저장 검증 확인 필요':'사이트 메뉴 설정');
  }
  const SECTION_CAPABILITY=service==='mall'?{services:POLICY.capabilities.site,design:POLICY.capabilities.site,languages:POLICY.capabilities.language,overview:POLICY.capabilities.dashboard,sales:POLICY.capabilities.sales,products:POLICY.capabilities.catalog,suppliers:POLICY.capabilities.supplyNetwork,sourcing:POLICY.capabilities.supplyNetwork,amazon:POLICY.capabilities.supplyNetwork,marketing:POLICY.capabilities.marketing,channels:POLICY.capabilities.marketing,automation:POLICY.capabilities.marketing,growth:POLICY.capabilities.marketing,analytics:POLICY.capabilities.sales,confirmations:POLICY.capabilities.confirmations}:{services:POLICY.capabilities.site,chrome:POLICY.capabilities.site,design:POLICY.capabilities.site,languages:POLICY.capabilities.language,overview:POLICY.capabilities.dashboard,'business-center':POLICY.capabilities.operations,activities:POLICY.capabilities.activities,saturday:POLICY.capabilities.activities,mall:POLICY.capabilities.dashboard,mail:POLICY.capabilities.connections,publishing:POLICY.capabilities.marketing,marketing:POLICY.capabilities.marketing,work:POLICY.capabilities.operations,finance:POLICY.capabilities.finance,tax:POLICY.capabilities.finance,'tax-filing':POLICY.capabilities.access,confirmations:POLICY.capabilities.confirmations,members:POLICY.capabilities.access,accounting:POLICY.capabilities.finance,member:POLICY.capabilities.memberRoster,stores:POLICY.capabilities.memberRoster,bylaws:POLICY.capabilities.memberRoster,festival:POLICY.capabilities.access,edocs:POLICY.capabilities.access,documents:POLICY.capabilities.access,applications:POLICY.capabilities.access,booths:POLICY.capabilities.access,'market-oversight':POLICY.capabilities.operations,petitions:POLICY.capabilities.access,'ip-archive':POLICY.capabilities.access,'education-survey':POLICY.capabilities.operations,status:POLICY.capabilities.logs,records:POLICY.capabilities.reports};
  const roleCapabilities=role=>POLICY.roleCapabilities[String(role||'').trim().toLowerCase()]||[];
  const navigationProfile=role=>POLICY.roleNavigationProfiles?.[String(role||'').trim().toLowerCase()]||'local-operator';
  const hasFullWorkspaceAdminScope=role=>roleCapabilities(role).includes('*');
  function renderAdminScopeSwitcher(role=workspaceRole){
    const host=$('adminScopeSwitcher');if(!host)return;host.replaceChildren();
    const permitted=new Set(workspaceContext?.authorizedAdminScopeIds||[]);
    const visible=adminHubScopes.filter(scope=>permitted.has(scope.id));
    if(!(isBizWorkspace||adminHubSource==='ekodibiz')||!hasFullWorkspaceAdminScope(role)||!visible.length){host.hidden=true;return}
    const current=service==='mall'?'mall':workspace==='ekodi-lab'?'lab':'common';
    if(!permitted.has(current)){host.hidden=true;return}
    host.hidden=false;host.dataset.adminScopeCurrent=current;
    const label=document.createElement('span');label.className='admin-scope-label';label.textContent='관리 사이트';host.append(label);
    const select=document.createElement('select');select.className='admin-scope-select';select.setAttribute('aria-label','관리 사이트 전환');
    for(const scope of visible){const option=document.createElement('option');option.value=scope.adminHref;option.textContent=scope.label;option.dataset.adminScope=scope.id;option.title=scope.description||scope.label;option.selected=scope.id===current;select.append(option)}
    select.onchange=()=>{if(select.value){const target=select.value.replace(/\/$/,'')+'/services';if(target!==location.pathname)location.assign(target)}};
    host.append(select);
  }
  // SITE-COMMON-ADMIN-001: 공통 관리 화면을 쓰는 에코디 서비스 사이트는 실제로 동작하는 메뉴만 연다.
  const commonSite=!service&&Object.hasOwn(COMMON_SITES,workspace)?COMMON_SITES[workspace]:null;
  const commonSections=Array.isArray(commonSite?.sections)?commonSite.sections:null;
  const canSection=(key,role=workspaceRole)=>{if(commonSections&&!commonSections.includes(key))return false;if(CGMA_ONLY_SECTIONS.has(key)&&workspace!=='cgma')return false;if(key==='tax'&&!isBizWorkspace)return false;if(key==='tax-filing'&&!(isBizWorkspace&&!service))return false;if(key==='business-center'&&!(isBizWorkspace&&!service&&hasFullWorkspaceAdminScope(role)))return false;const capability=SECTION_CAPABILITY[key];const allowed=roleCapabilities(role);return Boolean(capability&&(allowed.includes('*')||allowed.includes(capability)));};
  function groupsForRole(role=workspaceRole){
    const profile=navigationProfile(role);
    if(service==='mall'){
      if(profile==='delegated-manager')return mallDelegatedGroups;
      if(profile==='viewer'||profile==='external-specialist')return [{id:'view',label:'조회',sections:[['overview','운영 홈'],['analytics','주문 · 매출']]}];
      return mallLocalGroups;
    }
    if(profile==='delegated-manager')return standardRootGroups;
    if(profile==='viewer')return viewerRootGroups;
    if(profile==='external-specialist')return specialistRootGroups;
    return localRootGroups;
  }
  function renderSecondaryNav(){const h=$('sectionNav');if(!h)return;h.replaceChildren();h.hidden=true}
  function dedicatedSections(){
    const dedicated=new Set();
    if(service==='mall')for(const key of ['products','suppliers','sourcing','amazon','analytics','channels','growth'])dedicated.add(key);
    if(workspace==='ekodimission'){dedicated.add('saturday');dedicated.add('activities');dedicated.add('publishing');dedicated.add('marketing');}
    if(workspace==='cgma'){dedicated.add('member');dedicated.add('stores');dedicated.add('bylaws');dedicated.add('festival');dedicated.add('edocs');dedicated.add('accounting');for(const key of ['applications','booths','market-oversight','petitions','ip-archive','education-survey'])dedicated.add(key);}
    if(isBizWorkspace&&!service)for(const key of ['business-center','finance','tax-filing','mall'])dedicated.add(key);
    if(service&&service!=='mall')for(const key of ['publishing','marketing','channels'])dedicated.add(key);
    return dedicated;
  }
  function navBucketsForRole(role=workspaceRole){
    const groups=groupsForRole(role),dedicated=dedicatedSections(),seen=new Set(),common=[],site=[];
    for(const group of groups){for(const item of group.sections){const [key,label]=item;if(seen.has(key))continue;if(role?!canSection(key,role):!(workspace==='ekodimission'||key==='overview'))continue;if(typeof serviceMenuVisible==='function'&&!serviceMenuVisible(key))continue;seen.add(key);(dedicated.has(key)?site:common).push([key,label]);}}
    // Service configuration is a common site-local operation, never a third sidebar bucket.
    // Site service settings is a standalone navigation entry, never duplicated in work menus.
    const items=[...common,...site].filter(([key])=>key!=='services');
    // Site-local managers see one task-oriented menu; internal service ownership remains metadata.
    const buckets=[{id:'work',label:'업무메뉴',items}].filter(bucket=>bucket.items.length);
    // Every tenant presents common operations first, then site-dedicated operations.
    return buckets;
  }
  // ADMIN-MOBILE-TABS-001 (2026-12-10 소유자 지시): 휴대폰에서는 모든 사이트 관리자 메뉴를 허용된 메뉴만 가로 탭 버튼 한 줄로 보인다.
  function revealActiveAdminTab(){if(!window.matchMedia('(max-width:760px)').matches)return;requestAnimationFrame(()=>{for(const root of [$('adminNav'),$('sectionNav')]){const active=root?.querySelector('.active,[aria-current="page"],[aria-current="location"]');if(active&&root.scrollWidth>root.clientWidth)root.scrollLeft=Math.max(0,active.offsetLeft-(root.clientWidth-active.offsetWidth)/2)}})}
  function renderNav(role=workspaceRole){
    const h=$('adminNav');h.replaceChildren();document.documentElement.dataset.ekodiAdminNavigationProfile=navigationProfile(role);
    document.documentElement.dataset.ekodiAdminMobileTabs='true';
    // SITE-MY-DEDICATED-MENU-001 (2026-12-12): 등록 사이트의 전용메뉴 화면은 '마이페이지 전용메뉴' 맥락으로 보인다.
    const siteMyPath=!service&&workspace!=='ekodichurch'?SITE_MY_PATHS[workspace]||'':'';
    const siteMyContext=Boolean(siteMyPath&&dedicatedSections().has(section));
    if(role&&canSection('services',role)&&!siteMyContext){
      const settings=document.createElement('a');settings.href=sectionHref('services');
      settings.textContent='서비스설정';settings.dataset.adminSection='services';
      settings.className='admin-nav-service-settings'+(section==='services'?' active':'');
      if(section==='services')settings.setAttribute('aria-current','page');
      h.append(settings);
    }
    if(workspace==='ekodichurch'&&!service){
      document.documentElement.dataset.ekodiChurchUnifiedAdmin='true';
      const tabs=$('sectionNav');
      tabs.className='church-admin-detail-tabs';
      const viewTabs=document.querySelector('main .admin-view-tabs');
      if(viewTabs&&tabs.previousElementSibling!==viewTabs)viewTabs.after(tabs);
      const permitted=roleCapabilities(role);
      mountChurchAdminNavigation({
        root:h,tabsRoot:tabs,groups:CHURCH_ADMIN_MENU,
        activeKey:section,activeOwner:'workspace',base:'/ekodichurch/admin',
        showUnavailable:Boolean(role),
        canView:tab=>{
          if(!role)return tab.owner==='church'&&tab.key==='overview';
          if(role==='worship_admin')return tab.owner==='church'&&tab.key==='worship';
          // A site setting controls menu visibility only; it never changes server permissions.
          if(tab.owner==='workspace'&&tab.key!=='services'&&!serviceMenuVisible(tab.key))return false;
          const capability=POLICY.capabilities[tab.capability];
          return Boolean(capability&&(permitted.includes('*')||permitted.includes(capability)));
        }
      });
      revealActiveAdminTab();
      return;
    }
    // 상인회 관리자 화면에는 상인회 업무 메뉴만 보인다(플랫폼 공통 메뉴는 ekodi.kr/admin). 휴대폰에서는 접어서 현재 메뉴만 표시.
    const CGMA_NAV_ORDER=['overview','members','bylaws','accounting','member','stores','edocs','booths','festival','market-oversight','petitions','ip-archive','education-survey','members'];
    const cgmaNav=workspace==='cgma'&&!service;
    let buckets=(cgmaNav?navBucketsForRole(role).map(bucket=>({...bucket,items:bucket.items.filter(([key])=>CGMA_NAV_ORDER.includes(key)).sort((a,b)=>CGMA_NAV_ORDER.indexOf(a[0])-CGMA_NAV_ORDER.indexOf(b[0]))})).filter(bucket=>bucket.items.length):navBucketsForRole(role)),activeKey=service==='mall'&&section==='languages'?'design':service==='mall'&&section==='amazon'?'sourcing':section;
    const siteHandoffs=[];
    if(siteMyPath){
      const dedicated=dedicatedSections(),all=buckets.flatMap(bucket=>bucket.items);
      const mine=all.filter(([key])=>dedicated.has(key)),common=all.filter(([key])=>!dedicated.has(key));
      document.documentElement.dataset.ekodiAdminMenuContext=siteMyContext?'my':'admin';
      if(siteMyContext){
        buckets=mine.length?[{id:'my',label:'마이페이지 · 전용메뉴',items:mine}]:[];
        siteHandoffs.push(['my-home','마이페이지',siteMyPath]);
        const firstCommon=role&&canSection('services',role)?'services':common[0]?.[0];
        if(firstCommon)siteHandoffs.push(['admin-common','사이트관리 · 공통메뉴',sectionHref(firstCommon)]);
      }else{
        buckets=common.length?[{id:'work',label:'업무메뉴',items:common}]:[];
        if(mine.length)siteHandoffs.push(['my-dedicated','전용메뉴 · 마이페이지에서 열기',siteMyPath.includes('#')?siteMyPath:siteMyPath+'#site-member-menu']);
      }
    }
    for(const bucket of buckets){
      const shell=document.createElement('section');
      shell.className='admin-nav-accordion';
      shell.dataset.adminNavBucket=bucket.id;
      const button=document.createElement('button');
      button.type='button';
      button.className='admin-nav-accordion-toggle';
      button.textContent=bucket.label;
      const panel=document.createElement('div');
      panel.className='admin-nav-accordion-panel';
      panel.dataset.adminNavPanel=bucket.id;
      // Both menu families remain visible at first glance, rather than acting as exclusive accordions.
      // On phones (ADMIN-MOBILE-TABS-001) the panels flatten into one horizontal row of tab buttons, so nothing is collapsed.
      button.setAttribute('aria-expanded','true');
      panel.hidden=false;
      for(const [key,label] of bucket.items){
        const a=document.createElement('a');
        a.href=sectionHref(key);
        a.textContent=label;
        a.dataset.adminSection=key;
        if(key===activeKey){
          a.classList.add('active');
          a.setAttribute('aria-current','page');
        }
        panel.append(a);
        if(key==='finance'&&isBizWorkspace&&!service&&canSection('tax',role)&&taxMenu.length){
          const sub=document.createElement('div');
          sub.className='admin-nav-subitems';
          sub.dataset.adminNavGroup='tax';
          const title=document.createElement('span');
          title.className='admin-nav-subitems-label';
          title.textContent='세금 · 증빙';
          sub.append(title);
          for(const item of taxMenu){
            const link=document.createElement('a');
            link.href=item.href;
            link.textContent=item.label;
            link.dataset.adminTaxTab=item.id;
            sub.append(link);
          }
          panel.append(sub);
        }
      }
      button.addEventListener('click',()=>{
        const opening=button.getAttribute('aria-expanded')!=='true';
        button.setAttribute('aria-expanded',String(opening));
        panel.hidden=!opening;
      });
      shell.append(button,panel);
      h.append(shell);
    }
    if(siteHandoffs.length){
      const handoff=document.createElement('div');handoff.className='admin-nav-site-handoffs';handoff.dataset.adminNavBucket='site-handoffs';
      for(const [kind,label,target] of siteHandoffs){const a=document.createElement('a');a.href=target;a.textContent=label;a.dataset.adminNavHandoff=kind;a.className='admin-nav-site-handoff';try{if(window.top!==window.self)a.target='_top'}catch{a.target='_top'}handoff.append(a);}
      h.append(handoff);
    }
    renderSecondaryNav();
    revealActiveAdminTab();
  }
  function publishTenantContext(){if(!workspaceContext)return;document.documentElement.dataset.ekodiTenant=workspaceContext.slug;document.documentElement.dataset.ekodiTenantRole=workspaceRole;document.documentElement.dataset.ekodiAuthorityScope='tenant';document.documentElement.dataset.ekodiAdminSection=section;document.documentElement.dataset.ekodiAdminNavigationProfile=navigationProfile(workspaceRole);const detail={tenantId:workspaceContext.tenantId,workspaceKey:workspaceContext.workspaceKey||`tenant:${workspaceContext.tenantId}`,workspaceName:workspaceContext.name||workspaceLabel(),role:workspaceRole,authorityScope:'tenant',surface:'admin',service:service||'space',capabilities:roleCapabilities(workspaceRole)};window.dispatchEvent(new CustomEvent('ekodi:tenant-context',{detail}));window.dispatchEvent(new CustomEvent('ekodi:context-change',{detail}));window.EKODIAdminUIShell?.refresh?.()}
  function applyWorkspaceContext(context){workspaceContext=context;workspaceRole=String(context?.role||'').trim().toLowerCase();renderNav(workspaceRole);renderAdminScopeSwitcher(workspaceRole);publishTenantContext()}
  function canonicalSubjectKey(){
    if(service==='mall')return 'ekodimall';
    if(service==='trade')return 'ekoditrade';
    // 청계면상인회의 채널 subject는 'cgma'입니다. 인증 문맥 slug 'cheonggye'는 청계잇다('cheonggye-local')와 다릅니다.
    if(workspace==='cgma')return 'cgma';
    const root=workspace==='ekodibiz'?'ekodi-biz':workspace;
    const aliases={'ekodi-biz':'ekodi-biz','ekodichurch':'ekodi-church','ekodi-church':'ekodi-church','ekodilab':'ekodi-lab','ekodi-lab':'ekodi-lab','cheonggye':'cheonggye-local'};
    const raw=String(workspaceContext?.slug||root).trim().toLowerCase();
    return aliases[raw]||raw;
  }
  function channelSiteId(){
    if(service==='mall')return 'mall';
    if(service==='trade')return 'trade';
    return ({
      ekodibiz:'biz','ekodi-biz':'biz',
      ekodichurch:'church','ekodi-church':'church',
      ekodimission:'mission',
      cheonggye:'cheonggye-local','cheonggye-local':'cheonggye-local',
      cgma:'cgma',jadam:'jadam',pizzamaru:'pizzamaru',yogurt:'yogurt'
    })[workspace]||'';
  }

  function languageServiceId(){if(service==='mall')return'mall';if(service)return service;return({'cgma':'cgma','cheonggye':'cgma','ekodibiz':'biz','ekodi-biz':'biz','ekodi-church':'church','ekodichurch':'church','ekodi-lab':'lab','ekodi-trade':'trade','ekodimission':'mission'})[workspace]||workspace.replace(/^ekodi-/,'')}
  async function languageApi(path='',options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const id=languageServiceId();const join=path.includes('?')?'&':'?';const url=LANGUAGE_API+path+join+'service='+encodeURIComponent(id);const r=await fetch(url,{...options,headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`language_${r.status}`),{status:r.status});return d}
  function languageStatusLabel(item){return item.status==='source'?'원문':item.status==='published'?'번역완료':item.status==='release-ready'?'게시준비':item.status==='validating'?'검증중':item.status==='translating'?'번역중':item.status==='stale'?'원문변경':'대기'}
  async function languageAdmin(){try{state('다국어 상태 확인 중');const data=await languageApi('/status');const site=data.site||{},rows=Array.isArray(site.languages)?site.languages:[];const published=rows.filter(x=>x.public).length,ready=rows.filter(x=>['source','published'].includes(x.status)).length;$('summaryCards').innerHTML=[card('사이트',site.name||workspaceLabel(),'site scoped'),card('게시 언어',String(published),rows.filter(x=>x.public).map(x=>x.label).join(' · ')||'한국어'),card('번역완료',String(ready),rows.length+'개 등록'),card('권한',data.authority?.role||workspaceRole,'같은 중앙 원장')].join('');const body=rows.map(item=>{const source=item.locale==='ko-KR'||item.status==='source',ready=['source','published'].includes(item.status),next=item.public?'hidden':'published',disabled=source||!ready;return `<div class="service-row"><div><strong>${ae(item.label||item.locale)} · ${ae(item.locale)}</strong><p>번역 ${ae(languageStatusLabel(item))} · 게시 ${item.public?'ON':'OFF'}</p></div><button class="button ${item.public?'':'primary'}" type="button" data-language-toggle="${ae(item.locale)}" data-next="${next}" ${disabled?'disabled':''}>${source?'기본 공개':item.public?'게시 중지':ready?'게시':'번역 준비 중'}</button></div>`}).join('');$('mainPanel').innerHTML=`<h2>다국어 번역·게시</h2><p class="empty">이 사이트의 번역 상태와 게시 여부만 관리합니다. 최고관리자 화면과 같은 중앙 원장을 사용하므로 어느 쪽에서 변경해도 즉시 연동됩니다.</p><div class="service-list">${body}</div><p class="empty">원문이 바뀌면 기존 번역은 자동으로 비게시되어 검증 전 혼합 언어 노출을 막습니다.</p>`;document.querySelectorAll('[data-language-toggle]').forEach(btn=>btn.onclick=async()=>{btn.disabled=true;state('게시 상태 변경 중');try{await languageApi('/publication',{method:'PUT',body:JSON.stringify({locale:btn.dataset.languageToggle,publicationStatus:btn.dataset.next})});await languageAdmin()}catch(e){state('변경 실패');$('pageCopy').textContent=e.message;btn.disabled=false}});state('다국어 관리')}catch(e){if(e.status===401)return loginPanel();$('summaryCards').innerHTML=[card('다국어','확인 필요','권한 또는 연결 확인')].join('');$('mainPanel').innerHTML=`<h2>다국어 번역·게시</h2><p class="empty">${ae(e.message)}</p>`;state('확인 필요')}}

  function taxAdmin(){if(!isBizWorkspace)return permissionPanel();$('summaryCards').innerHTML=[card('관리주체','에코디비즈','전용 관리자 메뉴'),card('전문서비스','EKODI Tax','Finance Core 연동'),card('기본 채널','홈택스','FREE-FIRST'),card('자동발행','기본 OFF','명시 승인 전 잠금')].join('');$('mainPanel').innerHTML=`<h2>에코디비즈 세금 · 증빙</h2><p class="empty">전자세금계산서·공급자·거래처·발행대장은 에코디비즈 전용 관리자 메뉴에서 진입하고, 상세 처리는 EKODI Tax 전문서비스에서 같은 Finance Core를 사용합니다.</p><div class="service-list"><div class="service-row"><div><strong>전자세금계산서 · 증빙</strong><p>작성, 승인, 홈택스 발행완료 기록과 발행대장</p></div><a href="/tax">열기</a></div><div class="service-row"><div><strong>결제 · 회계</strong><p>에코디비즈 재무 원장과 함께 관리합니다.</p></div><a href="${ae(sectionHref('finance'))}">관리</a></div></div>`;state('세금 · 증빙');}
  function card(label,value,small=''){return `<article class="card"><span>${label}</span><strong>${value}</strong><small>${small}</small></article>`}
  function state(t){$('pageState').textContent=t}
  function workspaceLabel(){if(service==='mall')return '에코디몰';return({'ekodi-church':'에코디교회','ekodichurch':'에코디교회','ekodilab':'에코디연구소','mnubiz':'목포대 경영동문회','jubilee-distribution':'희년세상협동조합','open-distribution':'열린유통협동조합','guro':'구로마을','cgmurrc':'청계면 도시재생','ekodi-biz':'에코디비즈','ekodibiz':'에코디비즈','ekodi-lab':'에코디연구소','ekodi-trade':'EKODI Global Trading','ekoditrade':'EKODI Global Trading','ekodi-cafe':'에코디 카페','ekodimission':'에코디선교회','cgma':'청계면상인회','cheonggye':'청계면상인회'})[workspace]||(commonSite?commonSite.name:workspace)}
  // On a customer domain (cgma.or.kr) base is '' — the public site is that domain's root, not ekodi.kr's (2026-12-09).
  function workspacePublicUrl(){if(service==='mall')return 'https://ekodi.kr/ekodimall';const origin=HOST_ALIAS_PREFIX?location.origin:'https://ekodi.kr';return origin+(base||'')+(service?'/'+service:'')+((base||service)?'':'/')}
  function setup(){const name=workspaceLabel();const owner=service==='mall'?'에코디몰':name;$('workspaceName').textContent=owner;$('scopeLabel').textContent=service==='mall'?'에코디몰':name;$('serviceName').textContent=service==='mall'?'에코디몰 관리':service?service+' 관리':'운영관리';$('publicLink').href=workspacePublicUrl();$('breadcrumb').textContent=service==='mall'?'에코디몰 관리':service?`${name} / ${service} / ADMIN`:`${name} / ADMIN`;const [t,c]=meta[section]||meta.overview;const displayTitle=workspace==='ekodimission'&&section==='activities'?'행사 · 신청자':t;$('pageTitle').textContent=displayTitle;$('pageCopy').textContent=service==='mall'&&section==='overview'?'에코디몰의 상품·판매·채널·AI 영업 상태와 다음 행동을 한 화면에서 확인합니다.':c;document.title=`${displayTitle} · ${service==='mall'?'에코디몰 관리자':name}`;renderNav()}
  // 중앙 EKODI 로그인(같은 ekodi.kr 출처의 Supabase 세션)을 운영공간이 그대로 이어받는다.
  // 관리자는 운영공간에 다시 로그인하지 않는다. 이 탭에서 「로그아웃」을 누른 경우에만 이어받지 않는다.
  const CENTRAL_SESSION_KEY='sb-'+new URL(SUPABASE_URL).hostname.split('.')[0]+'-auth-token';
  function centralSession(){try{if(sessionStorage.getItem(ADMIN_SSO_SUPPRESS_KEY)==='1')return null}catch{}try{const raw=JSON.parse(localStorage.getItem(CENTRAL_SESSION_KEY)||'null');const d=raw?.currentSession||raw;if(!d?.access_token)return null;const s=normalizeAuthSession(d);s.source='central';return s}catch{return null}}
  function writeCentralSession(v){if(v?.source!=='central')return;try{const prev=JSON.parse(localStorage.getItem(CENTRAL_SESSION_KEY)||'null')||{};localStorage.setItem(CENTRAL_SESSION_KEY,JSON.stringify({...prev,access_token:v.accessToken,refresh_token:v.refreshToken,expires_at:v.expiresAt,expires_in:v.expiresIn,token_type:'bearer',user:prev.user||v.user}))}catch{}}
  function storedSession(){let own=null;try{const v=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null');own=v?.accessToken?v:null}catch{}const central=centralSession();if(central&&(!own||own.source==='central'||(central.user?.id&&central.user.id===own.user?.id&&Number(central.expiresAt)>Number(own.expiresAt)))){try{sessionStorage.setItem(SESSION_KEY,JSON.stringify(central))}catch{}return central}return own}
  function saveSession(v){sessionStorage.setItem(SESSION_KEY,JSON.stringify(v));writeCentralSession(v)}
  function clearSession(){sessionStorage.removeItem(SESSION_KEY)}
  function designAuthUrl(){const u=new URL(AUTH_URL);u.searchParams.set('site','space');u.searchParams.set('return_to',location.origin+location.pathname+location.search);return u.href}
  function authUrl(){const u=new URL(AUTH_URL);u.searchParams.set('site','mail');u.searchParams.set('return_to',location.origin+location.pathname+location.search);return u.href}
  async function supabaseAuth(path,body){const r=await fetch(SUPABASE_URL+path,{method:'POST',headers:{apikey:SUPABASE_KEY,'content-type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.msg||d.error_description||d.error||`auth_${r.status}`),{status:r.status});return d}
  function normalizeAuthSession(d,current={}){return{accessToken:d.access_token||'',refreshToken:d.refresh_token||current.refreshToken||'',expiresIn:Number(d.expires_in||3600),expiresAt:Number(d.expires_at||0)||Math.floor(Date.now()/1000)+Number(d.expires_in||3600),user:{id:d.user?.id||current.user?.id||'',email:d.user?.email||current.user?.email||''}}}
  async function exchangeCentralToken(){const p=new URLSearchParams(location.hash.slice(1));const tokenHash=p.get('ekodi_token');if(!tokenHash)return storedSession();const d=await supabaseAuth('/auth/v1/verify',{token_hash:tokenHash,type:p.get('ekodi_type')||'email'});const session=normalizeAuthSession(d);if(!session.accessToken)throw new Error('로그인 연결에 실패했습니다.');saveSession(session);clearWorkspaceSsoRecovery();clearWorkspaceSsoSuppression();history.replaceState(null,'',location.pathname+location.search);return session}
  async function accessToken(){let s=storedSession();if(!s?.accessToken)return'';const now=Math.floor(Date.now()/1000);if(!s.expiresAt||Number(s.expiresAt)>now+60)return s.accessToken;if(!s.refreshToken){clearSession();return''}try{const d=await supabaseAuth('/auth/v1/token?grant_type=refresh_token',{refresh_token:s.refreshToken});const session=normalizeAuthSession(d,s);if(s.source)session.source=s.source;if(!session.accessToken){clearSession();return''}saveSession(session);return session.accessToken}catch{clearSession();return''}}
  function preferredWorkspaceSlug(){
    if(service==='mall')return 'ekodimall';
    if(service==='trade')return 'ekoditrade';
    if(workspace==='cheonggye')return 'cheonggye-local';
    const preferred={'ekodibiz':'ekodi-biz','ekodichurch':'ekodi-church','ekodilab':'ekodi-lab','ekodicafe':'ekodi-cafe'};
    return preferred[workspace]||workspace;
  }
  function workspaceSlugs(){
    if(service==='mall')return new Set(['ekodimall']);
    if(service==='trade')return new Set(['ekoditrade','ekodi-trade','ekodibiz-trade']);
    const values=new Set([workspace,preferredWorkspaceSlug()]);
    if(workspace==='ekodibiz')values.add('ekodi-biz');
    if(workspace==='ekodi-biz')values.add('ekodibiz');
    if(workspace==='ekodichurch')values.add('ekodi-church');
    if(workspace==='ekodi-church')values.add('ekodichurch');
    if(workspace==='ekodilab')values.add('ekodi-lab');
    if(workspace==='ekodi-lab')values.add('ekodilab');
    // 사이트AI 자체점검이 찾음(2026-12-31): 테넌트 이름이 달라 카페 관리자가 자기 관리 화면을 열지 못했다.
    if(workspace==='ekodicafe')values.add('ekodi-cafe');
    if(workspace==='ekodi-cafe')values.add('ekodicafe');
    if(workspace==='cgma')values.add('cheonggye');
    if(workspace==='cheonggye')values.add('cheonggye-local');
    return values;
  }
  async function loadWorkspaceContext(){
    const token=await accessToken();if(!token)return null;
    const r=await fetch(`${SUPABASE_URL}/rest/v1/rpc/current_site_activity_contexts`,{method:'POST',headers:{apikey:SUPABASE_KEY,authorization:`Bearer ${token}`,'content-type':'application/json'},body:'{}',cache:'no-store',signal:AbortSignal.timeout(10000)});
    const rows=await r.json().catch(()=>[]);if(!r.ok)throw Object.assign(new Error(rows?.message||rows?.error||`context_${r.status}`),{status:r.status});
    const list=Array.isArray(rows)?rows:[],preferred=preferredWorkspaceSlug(),slugs=workspaceSlugs();
    const item=list.find(row=>String(row?.tenant||'').trim().toLowerCase()===preferred)||list.find(row=>slugs.has(String(row?.tenant||'').trim().toLowerCase()));
    if(!item?.tenant_id){
      // 최고관리자는 모든 사이트의 관리 권한을 자동으로 가진다. 등록부에 아직 없는 사이트도 같은 권한으로 연다(서버가 다시 확인).
      if(list.some(row=>row?.platform_admin_active===true))return{tenantId:'',workspaceKey:'',slug:String(preferred||workspace).trim().toLowerCase(),name:workspaceLabel(),kind:'organization',role:'platform_admin',authorizedAdminScopeIds:[]};
      return null;
    }
    const authorizedAdminScopeIds=adminHubScopes.filter(scope=>(scope.tenantSlugs||[]).some(alias=>list.some(row=>
      String(row?.tenant||'').trim().toLowerCase()===alias&&
      String(row?.authorization_role||'').trim().toLowerCase()!=='platform_admin'&&
      hasFullWorkspaceAdminScope(row?.authorization_role)
    ))).map(scope=>scope.id);
    return{tenantId:String(item.tenant_id),workspaceKey:String(item.workspace_key||''),slug:String(item.tenant||preferred||workspace).trim().toLowerCase(),name:String(item.workspace_name||workspaceLabel()),kind:String(item.workspace_kind||'organization'),role:String(item.authorization_role||'').trim().toLowerCase(),authorizedAdminScopeIds};
  }
  function workspaceAuthSite(){if(workspace==='cgma')return'cgma';if(workspace==='ekodimission')return'mission';return'space'}
  const MISSION_RETURN_KEY='ekodi-mission-admin-return';
  function rememberMissionReturn(){if(workspace!=='ekodimission')return;try{sessionStorage.setItem(MISSION_RETURN_KEY,JSON.stringify({adminBase,path:location.pathname+location.search,createdAt:Date.now()}))}catch{}}
  function consumeMissionReturn(){if(workspace!=='ekodimission')return'';try{const raw=JSON.parse(sessionStorage.getItem(MISSION_RETURN_KEY)||'null');if(!raw||raw.adminBase!==adminBase||Date.now()-Number(raw.createdAt||0)>600000){sessionStorage.removeItem(MISSION_RETURN_KEY);return''}const target=new URL(String(raw.path||''),location.origin);if(target.origin!==location.origin||!(target.pathname===adminBase||target.pathname.startsWith(adminBase+'/'))){sessionStorage.removeItem(MISSION_RETURN_KEY);return''}const next=target.pathname+target.search,current=location.pathname+location.search;sessionStorage.removeItem(MISSION_RETURN_KEY);return next===current?'':next}catch{try{sessionStorage.removeItem(MISSION_RETURN_KEY)}catch{}return''}}
  function workspaceAuthUrl(){const u=new URL(AUTH_URL);u.searchParams.set('site',workspaceAuthSite());u.searchParams.set('return_to',location.origin+location.pathname+location.search);u.searchParams.set('direct','1');return u.href}
  function workspaceSsoRecovery(){try{const value=JSON.parse(sessionStorage.getItem(ADMIN_SSO_RECOVERY_KEY)||'null');return value&&typeof value==='object'?value:null}catch{return null}}
  function clearWorkspaceSsoRecovery(){try{sessionStorage.removeItem(ADMIN_SSO_RECOVERY_KEY)}catch{}}
  function workspaceSsoSuppressed(){try{return sessionStorage.getItem(ADMIN_SSO_SUPPRESS_KEY)==='1'}catch{return false}}
  function clearWorkspaceSsoSuppression(){try{sessionStorage.removeItem(ADMIN_SSO_SUPPRESS_KEY)}catch{}}
  function suppressWorkspaceSsoRecovery(){try{sessionStorage.setItem(ADMIN_SSO_SUPPRESS_KEY,'1')}catch{};clearWorkspaceSsoRecovery()}
  function beginWorkspaceSsoRecovery(){
    if(workspaceSsoSuppressed())return false;
    const path=location.pathname+location.search,prior=workspaceSsoRecovery(),now=Date.now();
    if(prior?.path===path&&now-Number(prior.at||0)<ADMIN_SSO_RECOVERY_MAX_AGE_MS)return false;
    try{sessionStorage.setItem(ADMIN_SSO_RECOVERY_KEY,JSON.stringify({path,at:now}))}catch{}
    state('관리자 로그인 상태 복원 중');
    location.replace(workspaceAuthUrl());
    return true;
  }
  async function channelPreAuth(){return loginPanel('운영공간 로그인 후 등록된 게시계정별 인증 버튼을 사용할 수 있습니다.')}
  function loginPanel(message='운영공간 관리에는 권한 있는 계정 로그인이 필요합니다.'){const logoutButton=$('workspaceLogout');if(logoutButton)logoutButton.hidden=true;
    if(service==='mall'){
      $('summaryCards').innerHTML='';
      $('mainPanel').innerHTML=`<div class="mall-login-guide"><div class="mall-login-step"><strong>에코디몰 관리자 로그인</strong><p>${ae(message)} 로그인 전에는 상품·주문·채널·수익·AI 영업의 실제 수치를 표시하지 않습니다.</p></div><div class="actions"><a class="button primary" id="workspaceLoginButton" href="${workspaceAuthUrl()}">관리자 로그인</a><a class="button" href="${workspacePublicUrl()}" target="_blank" rel="noopener">고객 화면 보기</a></div><p class="mall-proof">관리자 로그인 상태가 있으면 자동으로 복원합니다. YouTube 등 외부 채널은 최초 연결 또는 실제 연결 복구가 필요할 때만 별도 승인을 요청합니다.</p></div>`;
    }else{
      $('summaryCards').innerHTML=[card('운영공간',workspaceLabel(),'tenant scoped'),card('현재 상태','로그인 전','운영 데이터 비공개'),card('게시계정','로그인 후 등록','계정별 인증'),card('사용자 화면','공개','관리자와 분리')].join('');
      $('mainPanel').innerHTML=`<h2>운영공간 로그인</h2><p class="empty">${ae(message)}</p><div class="actions"><a class="button primary" id="workspaceLoginButton" href="${workspaceAuthUrl()}">로그인</a><a class="button" href="${workspacePublicUrl()}">사용자 화면</a></div><p class="empty">로그인 후 채널관리에서 여러 계정을 등록하고 각 계정별 인증을 진행합니다.</p>`;
    }
    $('workspaceLoginButton')?.addEventListener('click',()=>{clearWorkspaceSsoRecovery();clearWorkspaceSsoSuppression();rememberMissionReturn()},{once:true});
    state('로그인 필요');
  }
  function deniedPanel(){$('summaryCards').innerHTML=[card('운영공간',workspaceLabel(),'데이터 분리'),card('내 상태','운영권 필요','권한 확인 후 관리')].join('');const accessUrl='/admin/people/users-access?workspace='+encodeURIComponent(workspace);$('mainPanel').innerHTML=`<h2>운영권이 필요합니다</h2><p class="empty">현재 계정에는 이 운영공간의 관리자 권한이 없습니다. 고객 데이터 보호를 위해 플랫폼 관리자 권한과 운영공간 권한을 분리합니다.</p><div class="actions"><a class="button primary" href="${accessUrl}">운영권 확인 · 관리</a><a class="button" href="${workspacePublicUrl()}" target="_blank" rel="noopener">사용자 화면</a></div><p class="empty">플랫폼 최고관리자는 중앙 사용자·권한 화면에서 이 운영공간의 역할을 확인하거나 명시적으로 부여한 뒤 다시 진입할 수 있습니다.</p>`;state('운영권 필요')}
  function permissionPanel(){$('summaryCards').innerHTML=[card('운영공간',workspaceLabel(),'tenant scoped'),card('내 권한',workspaceRole||'확인 필요','허용 영역만 표시')].join('');$('mainPanel').innerHTML=`<h2>권한 범위</h2><p class="empty">${meta[section]?.[0]||section} 영역은 현재 역할의 Capability 범위 밖입니다. 같은 관리자 화면에서 허용된 메뉴만 사용할 수 있습니다.</p><div class="actions"><a class="button primary" href="${adminBase}/overview">허용된 운영 홈으로</a></div>`;state('권한 제한')}
  async function mailApi(path,options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{code:'AUTH_REQUIRED'});const r=await fetch(MAIL_CONTROL+path,{...options,headers:{'content-type':'application/json',authorization:`Bearer ${token}`,...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(r.status===401||r.status===403){if(r.status===401)clearSession()}if(!r.ok)throw Object.assign(new Error(d.error||`메일 요청 실패 (${r.status})`),{code:d.code||'MAIL_ERROR',status:r.status});return d}
  async function siteChromeApi(options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const u=new URL(SITE_CHROME_API,location.origin);u.searchParams.set('subject_key',canonicalSubjectKey());const r=await fetch(u,{...options,headers:{'content-type':'application/json',authorization:`Bearer ${token}`,...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`site_chrome_${r.status}`),{status:r.status});return d}
  function siteChromeForm(d={}){const h=d.header||{},f=d.footer||{},o=f.operator||{},c=f.contact||{},links=Array.isArray(f.legalLinks)?f.legalLinks:[],link=k=>links.find(x=>x.i18n===k)?.href||'';return `<form id="siteChromeForm"><div class="design-grid"><label class="design-field"><strong>사이트명</strong><input name="siteName" value="${ae(h.siteName||workspaceLabel())}"></label><label class="design-field"><strong>헤더 한줄소개</strong><input name="tagline" value="${ae(h.tagline||'')}"></label><label class="design-field"><strong>홈 메뉴명</strong><input name="homeLabel" value="${ae(h.homeLabel||'홈')}"></label><label class="design-field"><strong>홈 주소</strong><input name="homeUrl" value="${ae(h.homeUrl||workspacePublicUrl())}"></label><label class="design-field"><strong>푸터 브랜드</strong><input name="brand" value="${ae(f.brand||workspaceLabel())}"></label><label class="design-field"><strong>운영자명</strong><input name="operatorName" value="${ae(o.name||'에코디비즈')}"></label><label class="design-field"><strong>대표자</strong><input name="representative" value="${ae(o.representative||'')}"></label><label class="design-field"><strong>사업자등록번호</strong><input name="registration" value="${ae(o.businessRegistrationNumber||'')}"></label><label class="design-field site-wide"><strong>주소</strong><input name="address" value="${ae(c.address||'')}"></label><label class="design-field"><strong>이메일</strong><input name="email" type="email" value="${ae(c.email||'')}"></label><label class="design-field"><strong>문의 링크</strong><input name="contactUrl" value="${ae(link('contact'))}"></label><label class="design-field"><strong>개인정보처리방침</strong><input name="privacyUrl" value="${ae(link('privacy'))}"></label><label class="design-field"><strong>이용약관</strong><input name="termsUrl" value="${ae(link('terms'))}"></label><label class="design-field site-wide"><strong>저작권 문구</strong><input name="copyright" value="${ae(f.copyright||'')}"></label><label class="design-field site-wide"><strong>하단 안내문</strong><textarea name="precedenceNotice" rows="2">${ae(f.precedenceNotice||'')}</textarea></label></div><div class="actions"><button class="button primary" type="submit">헤더 · 푸터 저장</button><a class="button" href="${workspacePublicUrl()}" target="_blank" rel="noopener">사이트 확인</a></div></form>`}
  async function siteChromeAdmin(){try{await exchangeCentralToken();if(!(await accessToken()))return loginPanel();state('헤더 · 푸터 확인 중');let current=await siteChromeApi();$('summaryCards').innerHTML=[card('사이트',current.siteName||workspaceLabel(),current.abbreviation||'site'),card('설정',current.source==='site'?'개별설정':'기본값',`v${current.version||1}`),card('공개주소',current.canonicalPath||base,'ekodi.kr 하위경로'),card('수정일',current.updatedAt?new Date(current.updatedAt).toLocaleString('ko-KR'):'기본값','동일 원장')].join('');$('mainPanel').innerHTML='<h2>헤더 · 푸터</h2><p class="empty">기본값은 EKODI/EKODIBIZ 정보이며 이 사이트에서 저장한 값은 이 사이트에만 적용됩니다. 최고관리자도 같은 설정 원장을 사용합니다.</p>'+siteChromeForm(current);$('siteChromeForm').onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget).entries()),email=v.email||current.footer?.contact?.email||'',links=[{label:'개인정보처리방침',href:v.privacyUrl,i18n:'privacy'},{label:'이용약관',href:v.termsUrl,i18n:'terms'},{label:'문의',href:v.contactUrl||('mailto:'+email),i18n:'contact'}];const payload={header:{...(current.header||{}),siteName:v.siteName,tagline:v.tagline,homeLabel:v.homeLabel,homeUrl:v.homeUrl},footer:{...(current.footer||{}),brand:v.brand,operator:{...(current.footer?.operator||{}),name:v.operatorName,representative:v.representative,businessRegistrationNumber:v.registration},contact:{...(current.footer?.contact||{}),address:v.address,email,emailHref:'mailto:'+email},legalLinks:links,copyright:v.copyright,precedenceNotice:v.precedenceNotice}};state('저장 중');current=await siteChromeApi({method:'PUT',body:JSON.stringify(payload)});state('저장됨');await siteChromeAdmin()};state('관리 가능')}catch(e){if(e.status===401)return loginPanel();$('mainPanel').innerHTML=`<h2>헤더 · 푸터</h2><p class="empty">${ae(e.message)}</p>`;state('확인 필요')}}

  async function designApi(path='',options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{code:'AUTH_REQUIRED',status:401});const u=new URL(DESIGN_API+path,location.origin);u.searchParams.set('subject_key',canonicalSubjectKey());u.searchParams.set('service_id',service||'space');const r=await fetch(u,{...options,headers:{'content-type':'application/json',authorization:`Bearer ${token}`,...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`design_${r.status}`),{status:r.status,code:d.error});return d}
  function designForm(profile={}){const opt=(v,label,current)=>`<option value="${v}" ${current===v?'selected':''}>${label}</option>`;return `<form id="designForm"><div class="design-grid"><div class="design-field"><strong>설정 방식</strong><select name="mode">${opt('baseline','공통 기본값',profile.mode)}${opt('manual','직접 선택',profile.mode)}${opt('recommended','AI 추천',profile.mode)}</select></div><div class="design-field"><strong>색상 톤</strong><select name="tone">${opt('inherit','사이트 기본',profile.tone)}${opt('warm','따뜻함',profile.tone)}${opt('calm','차분함',profile.tone)}${opt('vivid','생동감',profile.tone)}${opt('mono','모노톤',profile.tone)}${opt('night','나이트',profile.tone)}</select></div><input type="hidden" name="character" value="off"><div class="design-field"><strong>계절 분위기</strong><select name="season">${opt('auto','계절 자동',profile.season)}${opt('off','사용 안 함',profile.season)}${opt('spring','봄',profile.season)}${opt('summer','여름',profile.season)}${opt('autumn','가을',profile.season)}${opt('winter','겨울',profile.season)}</select></div><div class="design-field"><strong>움직임</strong><select name="motion">${opt('inherit','사이트 기본',profile.motion)}${opt('still','정적',profile.motion)}${opt('gentle','부드럽게',profile.motion)}</select></div><div class="design-field"><strong>푸터</strong><select name="footer">${opt('contextual','공통엔진 + 사이트 맥락',profile.footer)}${opt('inherit','공통 기본',profile.footer)}</select></div></div><div class="design-preview"><div class="design-swatch"></div><div><strong>디자인 적용 범위</strong><p class="design-note">이 설정은 공개 사용자 화면에만 적용합니다. 관리자 화면의 구조·가독성·권한 UI는 공통 Admin Shell이 유지합니다.</p></div></div><div class="actions"><button class="button primary" type="submit">설정 저장</button><button class="button" type="button" id="applyAiDesign">AI 추천 불러오기</button><a class="button" href="${sectionHref('languages')}">다국어 설정</a><a class="button" href="${workspacePublicUrl()}" target="_blank" rel="noopener">새 창에서 보기</a></div></form>`;}
  function wireDesignPreview(){const shell=$('designPreviewShell'),frame=$('designPreviewFrame');document.querySelectorAll('[data-preview-device]').forEach(btn=>btn.onclick=()=>{document.querySelectorAll('[data-preview-device]').forEach(x=>x.classList.toggle('active',x===btn));if(shell)shell.dataset.device=btn.dataset.previewDevice||'desktop'});const refresh=$('refreshDesignPreview');if(refresh)refresh.onclick=()=>{if(frame){const u=new URL(workspacePublicUrl(),location.origin);u.searchParams.set('_preview',Date.now().toString());frame.src=u.href}}}
  async function designAdmin(){try{await exchangeCentralToken();if(!(await accessToken())){outerWindow().location.assign(designAuthUrl());return}state('설정 확인 중');const data=await designApi();$('summaryCards').innerHTML=[card('공통엔진','Adaptive Design v1','큰 틀 고정'),card('선택모드',data.profile?.mode||'baseline','관리자 선택'),card('캐릭터',data.profile?.character||'auto','승인된 유형'),card('계절',data.profile?.season||'auto','얇은 시각 레이어')].join('');$('mainPanel').innerHTML='<h2>사이트 스타일</h2><p class="empty">공통엔진의 안정성을 유지하면서 이 사이트의 표정만 선택합니다.</p>'+designForm(data.profile||{});wireDesignPreview();const form=$('designForm');form.onsubmit=async e=>{e.preventDefault();state('저장 중');const payload=Object.fromEntries(new FormData(form).entries());try{await designApi('',{method:'PUT',body:JSON.stringify({profile:payload})});state('저장됨');await designAdmin()}catch(err){state('저장 실패');$('pageCopy').textContent=err.message}};$('applyAiDesign').onclick=async()=>{state('AI 추천 계산 중');try{const rec=await designApi('/recommend',{method:'POST',body:'{}'});$('mainPanel').innerHTML='<h2>AI 추천 설정</h2><p class="empty">사이트 성격과 공통 디자인 정책을 기준으로 추천했습니다. 저장 전 수정할 수 있습니다.</p>'+designForm(rec.profile||{});wireDesignPreview();const f=$('designForm');f.onsubmit=async e=>{e.preventDefault();const payload=Object.fromEntries(new FormData(f).entries());payload.mode='recommended';await designApi('',{method:'PUT',body:JSON.stringify({profile:payload})});await designAdmin()};$('applyAiDesign').onclick=()=>designAdmin();state('추천 준비됨')}catch(err){state('추천 실패');$('pageCopy').textContent=err.message}};state('관리 가능')}catch(e){if(e.status===401){outerWindow().location.assign(designAuthUrl());return}$('mainPanel').innerHTML=`<h2>사이트 스타일</h2><p class="empty">${ae(e.message)}</p>`;state('확인 필요')}}
  // ── 사이트 공통 문서함: 발급서류·공식문서 목록, 검색, 이력, 만료형 공유 링크 ──
  const documentsPersonal=()=>new URLSearchParams(location.search).get('view')==='personal';
  async function documentsApi(path='',options={}){
    const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});
    const u=new URL('/api/workspace-documents/'+encodeURIComponent(documentsPersonal()?'personal':workspace)+path,location.origin);
    const headers={authorization:`Bearer ${token}`,'x-ekodi-doc-request':'1',...(options.headers||{})};
    const r=await fetch(u,{...options,headers,cache:'no-store'});
    if(options.raw)return r;
    const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`documents_${r.status}`),{status:r.status,code:d.code});return d;
  }
  function documentSize(n){n=Number(n||0);if(!n)return'';return n>=1048576?(n/1048576).toFixed(1)+'MB':Math.max(1,Math.round(n/1024))+'KB'}
  const DOC_ACTION_LABEL={upload:'등록',download:'내려받기',share:'공유링크 발급',unshare:'공유 회수','shared-open':'공유링크 열람',archive:'보관해제'};
  async function documentsAdmin(){
    state('문서함 불러오는 중');
    const params=new URLSearchParams(location.search),q=params.get('q')||'',type=params.get('type')||'';
    if(params.get('view')==='overview')return documentsOverview();const personal=documentsPersonal();
    let data;try{data=await documentsApi('?'+new URLSearchParams({q,type}).toString())}catch(error){$('mainPanel').innerHTML=`<p class="empty">${ae(error.status===403?(personal?'최고관리자만 열 수 있는 개인 서류 보관함입니다.':'이 사이트 문서함 권한이 없습니다.'):error.message||'문서함을 불러오지 못했습니다.')}</p>`;return state('문서함')}
    const docs=Array.isArray(data.documents)?data.documents:[],types=Array.isArray(data.types)?data.types:[];
    $('summaryCards').innerHTML='';
    const rows=docs.map(d=>`<tr><td>${ae(d.type)}${d.latest?' <span class="tag live">최근</span>':''}</td><td><strong>${ae(d.title)}</strong>${d.note?`<br><small>${ae(d.note)}</small>`:''}</td><td>${ae(d.holder||'-')}</td><td>${ae(d.issuedOn||'')}</td><td>${d.hasFile?ae(d.fileName)+' '+ae(documentSize(d.size)):(d.sourceUrl?'원본 링크':'-')}</td><td class="actions"><button class="button" type="button" data-doc-open="${ae(d.id)}" data-doc-file="${d.hasFile?1:0}" data-doc-url="${ae(d.sourceUrl||'')}" data-doc-name="${ae(d.fileName||'')}">열기</button><button class="button" type="button" data-doc-share="${ae(d.id)}">공유</button><button class="button" type="button" data-doc-events="${ae(d.id)}">이력</button><button class="button" type="button" data-doc-archive="${ae(d.id)}">보관해제</button></td></tr><tr hidden data-doc-detail="${ae(d.id)}"><td colspan="6"></td></tr>`).join('');
    const typeOptions=types.map(t=>`<option value="${ae(t)}"${t===type?' selected':''}>${ae(t)}</option>`).join('');
    $('mainPanel').innerHTML=`<h2>${personal?'내 개인 서류':'문서함'} <small>${personal?'최고관리자 전용':ae(workspaceLabel())} · ${docs.length}건</small></h2><form id="docSearch" class="actions" style="margin:6px 0 12px"><input name="q" value="${ae(q)}" placeholder="검색: 통장사본, 은행, 명의, 메모" maxlength="60" style="min-width:220px;min-height:38px;padding:6px 10px;border:1px solid #dce3ee;border-radius:8px"><select name="type" style="min-height:38px;border:1px solid #dce3ee;border-radius:8px"><option value="">전체 종류</option>${typeOptions}</select><button class="button primary" type="submit">검색</button></form>${rows?`<div class="table-wrap doc-table"><table><thead><tr><th>종류</th><th>문서</th><th>명의</th><th>발급일</th><th>파일</th><th>조치</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p class="empty">등록된 문서가 없습니다.</p>'}<details class="confirmation-new"${rows?'':' open'}><summary>+ 새 문서 등록</summary><form id="docForm" class="trade-form"><div class="trade-grid"><label>종류<select name="type">${types.map(t=>`<option>${ae(t)}</option>`).join('')}</select></label><label>제목<input name="title" maxlength="200" placeholder="예: 통장사본(신한은행)"></label><label>명의·대상<input name="holder" maxlength="80" placeholder="예: ${personal?'본인 이름':ae(workspaceLabel())}"></label><label>발급일<input name="issuedOn" type="date"></label><label>파일(PDF·JPG·PNG·WEBP, 10MB 이하)<input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp"></label><label>또는 원본 링크(https)<input name="sourceUrl" type="url" placeholder="https://drive.google.com/..."></label><label class="oa-full">메모<input name="note" maxlength="500"></label></div><div class="actions"><button class="button primary" type="submit">문서 등록</button></div><p id="docFlash" class="trade-flash"></p></form></details><p id="docOverviewLink" hidden style="margin:10px 0"><a class="button" href="?view=overview">전체 사이트 문서함 현황 (최고관리자)</a></p><p class="empty" style="margin-top:12px">원본 파일은 비공개로 보관되며 ${personal?'최고관리자만':'이 사이트 관리자만'} 열 수 있습니다. 공유 링크는 기간이 지나거나 회수하면 열리지 않고, 모든 열람·공유가 이력에 남습니다.</p>`;
    $('docSearch').onsubmit=e=>{e.preventDefault();const f=new FormData(e.currentTarget);const next=new URLSearchParams(location.search);for(const k of ['q','type']){const v=String(f.get(k)||'').trim();if(v)next.set(k,v);else next.delete(k)}history.replaceState(null,'',location.pathname+(next.toString()?'?'+next:''));documentsAdmin()};
    $('docForm').onsubmit=async e=>{e.preventDefault();const flash=$('docFlash');const form=new FormData(e.currentTarget);const file=form.get('file');if(!(file&&file.size))form.delete('file');try{flash.textContent='등록 중…';await documentsApi('',{method:'POST',body:form});flash.textContent='등록되었습니다.';await documentsAdmin()}catch(error){flash.textContent=error.message||'등록하지 못했습니다.'}};
    const panel=$('mainPanel');
    panel.querySelectorAll('[data-doc-open]').forEach(b=>b.onclick=async()=>{if(b.dataset.docFile!=='1'){if(b.dataset.docUrl)window.open(b.dataset.docUrl,'_blank','noopener');return}try{const r=await documentsApi(`/${b.dataset.docOpen}/file`,{raw:true});if(!r.ok)throw new Error('파일을 열지 못했습니다.');const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download=b.dataset.docName||'document';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}catch(error){alert(error.message)}});
    panel.querySelectorAll('[data-doc-share]').forEach(b=>b.onclick=async()=>{const days=prompt('공유 링크 유효기간(일, 1~30) — 신분증은 보안상 1일로 고정됩니다','7');if(days===null)return;try{const d=await documentsApi(`/${b.dataset.docShare}/share`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({days:Number(days)||7})});try{await navigator.clipboard.writeText(d.url)}catch{}prompt(`공유 링크(복사됨) · ${String(d.expiresAt).slice(0,10)}까지`,d.url)}catch(error){alert(error.message)}});
    panel.querySelectorAll('[data-doc-events]').forEach(b=>b.onclick=async()=>{const row=panel.querySelector(`[data-doc-detail="${b.dataset.docEvents}"]`);if(!row)return;if(!row.hidden){row.hidden=true;return}try{const d=await documentsApi(`/${b.dataset.docEvents}/events`);const ev=(d.events||[]).map(x=>`<li>${ae(String(x.at).replace('T',' ').slice(0,16))} · ${ae(DOC_ACTION_LABEL[x.action]||x.action)} · ${ae(x.actor)}${x.detail?' · '+ae(x.detail):''}</li>`).join('');const active=(d.shares||[]).filter(x=>!x.revokedAt&&x.expiresAt>new Date().toISOString());row.firstElementChild.innerHTML=`<ul class="empty" style="margin:4px 0 8px 16px">${ev||'<li>이력 없음</li>'}</ul><p class="empty">유효한 공유 링크 ${active.length}개${active.length?` <button class="button" type="button" data-doc-unshare="${ae(b.dataset.docEvents)}">공유 모두 회수</button>`:''}</p>`;row.hidden=false;const u=row.querySelector('[data-doc-unshare]');if(u)u.onclick=async()=>{await documentsApi(`/${u.dataset.docUnshare}/unshare`,{method:'POST'});row.hidden=true;alert('공유 링크를 회수했습니다.')}}catch(error){alert(error.message)}});
    panel.querySelectorAll('[data-doc-archive]').forEach(b=>b.onclick=async()=>{if(!confirm('이 문서를 목록에서 보관해제할까요? (파일은 삭제되지 않고 공유 링크는 회수됩니다)'))return;try{await documentsApi(`/${b.dataset.docArchive}/archive`,{method:'POST'});await documentsAdmin()}catch(error){alert(error.message)}});
    if(!personal)documentsOverviewProbe();
    state(personal?'내 개인 서류':'문서함');
  }
  async function overviewFetch(){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});const r=await fetch('/api/workspace-documents/overview',{headers:{authorization:`Bearer ${token}`},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`overview_${r.status}`),{status:r.status});return d}
  // TAX-FILING-001: 에코디비즈 전용 세금신고 자료함(자담치킨·피자마루 공통 자료함과 분리).
  async function taxFilingAdmin(){$('summaryCards').replaceChildren();try{const {mountTaxFiling}=await import(location.origin+'/api/tax-filing/app.js?v=20261229');await mountTaxFiling({root:$('mainPanel'),site:'ekodibiz',accessToken,setState:state})}catch{$('mainPanel').innerHTML='<p class="empty">세금신고 화면을 불러오지 못했습니다. 새로고침해 주세요.</p>';state('확인 필요')}}
  async function documentsOverviewProbe(){try{await overviewFetch();const link=$('docOverviewLink');if(link)link.hidden=false}catch{}}
  async function documentsOverview(){
    state('전체 문서함 현황 불러오는 중');
    let d;try{d=await overviewFetch()}catch(error){$('mainPanel').innerHTML=`<p class="empty">${ae(error.status===403?'최고관리자만 전체 현황을 볼 수 있습니다.':error.message||'현황을 불러오지 못했습니다.')}</p><p><a class="button" href="?">이 사이트 문서함으로</a></p>`;return state('문서함')}
    const req=Array.isArray(d.required)?d.required:[],sites=Array.isArray(d.sites)?d.sites:[],t=d.totals||{};
    const mark=v=>v?'<span class="tag live">있음</span>':'<span class="tag">없음</span>';
    const rows=sites.map(x=>`<tr><td><strong>${ae(x.name)}</strong><br><small>${ae(x.slug)}</small></td><td>${x.separateArchive?`교회 문서보관 ${ae(x.separateArchive.documents)}건`:ae(x.total)}</td>${req.map(r=>`<td>${x.separateArchive?'-':mark(x.required?.[r.key])}</td>`).join('')}<td>${ae(x.activeShares||0)}</td><td>${ae(String(x.lastAt||'').slice(0,10)||'-')}</td><td><a class="button" href="${ae(x.separateArchive?x.separateArchive.path:x.adminPath)}">열기</a></td></tr>`).join('');
    const recent=(d.recent||[]).map(e=>`<li>${ae(String(e.at).replace('T',' ').slice(0,16))} · ${ae(e.tenant)} · ${ae(DOC_ACTION_LABEL[e.action]||e.action)} · ${ae(e.actor)}${e.detail?' · '+ae(e.detail):''}</li>`).join('');
    $('summaryCards').innerHTML='';
    $('mainPanel').innerHTML=`<h2>전체 사이트 문서함 현황 <small>최고관리자</small></h2><p class="actions"><a class="button" href="?">이 사이트 문서함으로</a><a class="button" href="/ekodimission/admin/documents?view=personal">내 개인 서류</a></p><div class="table-wrap"><table><thead><tr><th>사이트 ${ae(t.sites||0)}곳</th><th>문서 ${ae(t.documents||0)}건</th>${req.map(r=>`<th>${ae(r.label)}</th>`).join('')}<th>유효 공유</th><th>최근 등록</th><th>관리</th></tr></thead><tbody>${rows}</tbody></table></div><p class="empty">기본 서류(통장사본·고유번호/사업자등록)를 모두 갖춘 사이트: ${ae(t.complete||0)}곳 · 유효 공유 링크 ${ae(t.activeShares||0)}개. 각 사이트 문서는 해당 사이트 관리자가 등록·관리합니다.</p><h3>최근 이력</h3><ul class="empty" style="margin-left:16px">${recent||'<li>이력 없음</li>'}</ul>`;
    state('전체 문서함 현황');
  }
  async function confirmationApi(path='',options={}){
    const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401});
    const u=new URL('/api/confirmations'+path,location.origin);u.searchParams.set('subject_type','tenant');u.searchParams.set('subject_key',canonicalSubjectKey());
    const r=await fetch(u,{...options,headers:{'content-type':'application/json',authorization:`Bearer ${token}`,...(options.headers||{})},cache:'no-store'});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`confirmation_${r.status}`),{status:r.status,code:d.code});return d;
  }
  function confirmationStatusLabel(value){return({draft:'작성중',confirmation_pending:'확인대기',confirmed:'확인완료',issued:'발급완료',cancelled:'취소'})[value]||value||'-'}
  function confirmationKindLabel(value){return value==='payment'?'지급':'수령'}
  function confirmationForm(kind){
    return `<form id="confirmationForm" class="trade-form"><input type="hidden" name="kind" value="${kind}"><div class="trade-grid"><label>지급자<input name="payerName" required maxlength="160"></label><label>수령자<input name="recipientName" required maxlength="160"></label><label>유형<select name="valueType"><option value="money">금전</option><option value="goods">물품</option><option value="service">서비스</option><option value="support">지원</option><option value="other">기타</option></select></label><label>지급 방법<select name="method"><option value="bank_transfer">계좌이체</option><option value="cash">현금</option><option value="card">카드</option><option value="goods">물품</option><option value="service">서비스</option><option value="other">기타</option></select></label><label>금액<input name="amount" inputmode="decimal" placeholder="예: 100000"></label><label>통화<input name="currency" value="KRW" maxlength="3"></label><label>지급·수령일<input name="occurredAt" type="date" value="${new Date().toISOString().slice(0,10)}"></label><label>연결 거래번호<input name="transactionId" maxlength="80" placeholder="비우면 자동 생성"></label></div><label class="design-field" style="margin-top:10px"><strong>물품·서비스 설명</strong><input name="valueDescription" maxlength="500"></label><label class="design-field" style="margin-top:10px"><strong>목적</strong><input name="purpose" required maxlength="500"></label><label class="design-field" style="margin-top:10px"><strong>메모</strong><textarea name="note" rows="2" maxlength="1000"></textarea></label><div class="actions"><button class="button primary" type="submit">${kind==='payment'?'지급확인서 작성':'수령확인서 작성'}</button></div><p id="confirmationFlash" class="empty"></p></form>`;
  }
  function confirmationActions(item){
    const actions=[];
    if(item.kind==='receipt'&&['draft','confirmation_pending'].includes(item.status))actions.push(`<button class="button" type="button" data-confirmation-action="request" data-id="${ae(item.id)}">확인요청</button>`);
    if((item.kind==='payment'&&item.status==='draft')||(item.kind==='receipt'&&item.status==='confirmed'))actions.push(`<button class="button primary" type="button" data-confirmation-action="issue" data-id="${ae(item.id)}">발급</button>`);
    if(item.status==='issued'&&item.documentUrl)actions.push(`<a class="button" target="_blank" rel="noopener" href="${ae(item.documentUrl)}">문서</a>`);
    if(item.status!=='cancelled')actions.push(`<button class="button" type="button" data-confirmation-action="counterpart" data-id="${ae(item.id)}">${item.kind==='payment'?'수령 연결':'지급 연결'}</button>`);
    if(item.status!=='cancelled')actions.push(`<button class="button" type="button" data-confirmation-action="cancel" data-id="${ae(item.id)}">취소</button>`);
    return actions.join('');
  }
  async function confirmationAdmin(){
    try{
      state('지급·수령 확인 불러오는 중');
      const params=new URLSearchParams(location.search),kind=params.get('kind')==='receipt'?'receipt':'payment';
      const data=await confirmationApi('?kind='+kind),records=Array.isArray(data.records)?data.records:[],sum=data.summary||{};
      // 상단 현황 상자 대신 목록 제목 옆에 개수만 표시합니다(구분은 지급·수령 탭이 이미 보여 줍니다).
      $('summaryCards').innerHTML='';
      const rows=records.map(item=>`<tr><td><strong>${ae(item.documentNumber)}</strong><br><small>${ae(item.transactionId)}</small></td><td>${ae(item.payerName)} → ${ae(item.recipientName)}</td><td>${item.amount?ae(item.amount)+' '+ae(item.currency):ae(item.valueDescription||'-')}</td><td>${ae(item.purpose)}</td><td><span class="tag ${item.status==='issued'?'live':item.status==='confirmation_pending'?'warn':''}">${ae(confirmationStatusLabel(item.status))}</span></td><td>${item.occurredAt?ae(item.occurredAt.slice(0,10)):'-'}</td><td><div class="actions">${confirmationActions(item)}</div></td></tr>`).join('');
      $('mainPanel').innerHTML=`<div class="actions" style="margin:0 0 12px"><button class="button ${kind==='payment'?'primary':''}" type="button" data-confirmation-kind="payment">지급</button><button class="button ${kind==='receipt'?'primary':''}" type="button" data-confirmation-kind="receipt">수령</button></div><h2>${kind==='payment'?'지급확인서':'수령확인서'} 목록 <small class="confirmation-counts">조회 ${fmt(sum.total)} · 확인대기 ${fmt(sum.pending)} · 발급완료 ${fmt(sum.issued)}</small></h2>${rows?`<div class="table-wrap"><table><thead><tr><th>문서·거래번호</th><th>지급자 → 수령자</th><th>금액·내용</th><th>목적</th><th>상태</th><th>일자</th><th>조치</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p class="empty">등록된 확인서가 없습니다.</p>'}<details class="confirmation-new"${rows?'':' open'}><summary>+ 새 ${kind==='payment'?'지급확인서':'수령확인서'} 작성</summary><p class="empty">업무와 문서는 분리하고 필요할 때 같은 거래번호로 서로 연결합니다.</p>${confirmationForm(kind)}</details><p class="empty" style="margin-top:12px">본 기능은 지급·수령 사실확인용입니다. 세금계산서·현금영수증·급여명세서 등 법정 세무증빙을 대체하지 않습니다.</p>`;
      document.querySelectorAll('[data-confirmation-kind]').forEach(btn=>btn.onclick=()=>{const u=new URL(location.href);u.searchParams.set('kind',btn.dataset.confirmationKind);history.replaceState(null,'',u);confirmationAdmin()});
      $('confirmationForm').onsubmit=async e=>{e.preventDefault();const body=Object.fromEntries(new FormData(e.currentTarget).entries());const flash=$('confirmationFlash');try{flash.textContent='저장 중';const d=await confirmationApi('',{method:'POST',body:JSON.stringify(body)});flash.textContent=d.record.documentNumber+' 작성 완료';await confirmationAdmin()}catch(err){flash.textContent=err.message}};
      document.querySelectorAll('[data-confirmation-action]').forEach(btn=>btn.onclick=async()=>{const action=btn.dataset.confirmationAction,id=btn.dataset.id;if(action==='cancel'&&!confirm('이 확인서를 취소하시겠습니까?'))return;try{state('처리 중');const d=await confirmationApi('/'+encodeURIComponent(id)+'/'+action,{method:'POST',body:'{}'});if(action==='request'){const link=d.acceptanceUrl||'';if(link&&navigator.clipboard?.writeText)await navigator.clipboard.writeText(link).catch(()=>{});$('pageCopy').innerHTML='수령 확인 링크 생성됨: <a href="'+ae(link)+'" target="_blank" rel="noopener">'+ae(link)+'</a>';return state('확인 링크 준비됨')}if(action==='issue'&&d.record?.documentUrl)window.open(d.record.documentUrl,'_blank','noopener');if(action==='counterpart'){const u=new URL(location.href);u.searchParams.set('kind',d.record?.kind||kind);history.replaceState(null,'',u)}await confirmationAdmin()}catch(err){$('pageCopy').textContent=err.message;state('확인 필요')}});
      state('관리 가능');
    }catch(e){if(e.status===401)return loginPanel();$('mainPanel').innerHTML=`<h2>지급·수령 확인</h2><p class="empty">${ae(e.message)}</p>`;state('확인 필요')}
  }

  async function events(){const q=new URLSearchParams({select:'id,event_type,campaign,source,medium,content,target_host,test,created_at',order:'created_at.desc',limit:'200'});const r=await fetch(`${SUPABASE_URL}/rest/v1/mall_sales_events?${q}`,{headers:{apikey:SUPABASE_KEY,authorization:`Bearer ${SUPABASE_KEY}`},cache:'no-store'});if(!r.ok)throw new Error(`ledger_${r.status}`);return r.json()}
  function stats(list){const real=list.filter(x=>!x.test);const n=t=>real.filter(x=>x.event_type===t).length;return{real,visits:n('mall_visit'),views:n('product_view'),clicks:n('affiliate_click'),conversions:n('conversion')}}
  function ledger(list){const s=stats(list);$('summaryCards').innerHTML=[card('실제 유입',fmt(s.visits),'test 제외'),card('상품조회',fmt(s.views),'실제 이벤트'),card('제휴클릭',fmt(s.clicks),'실제 이벤트'),card('전환',fmt(s.conversions),'기록된 전환')].join('');const rows=s.real.slice(0,100).map(e=>`<tr><td>${new Date(e.created_at).toLocaleString('ko-KR')}</td><td><span class="tag">${e.event_type||'-'}</span></td><td>${e.source||'-'}</td><td>${e.campaign||'-'}</td><td>${e.content||'-'}</td><td>${e.target_host||'-'}</td></tr>`).join('');$('mainPanel').innerHTML=`<h2>최근 실제 영업 이벤트</h2>${rows?`<div class="table-wrap"><table><thead><tr><th>시각</th><th>이벤트</th><th>채널</th><th>캠페인</th><th>콘텐츠</th><th>대상</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p class="empty">실제 이벤트가 아직 없습니다.</p>'}`;state('실데이터')}
  async function growth(path='/health',options={}){const token=await accessToken();const join=path.includes('?')?'&':'?';const scoped=path.startsWith('/v1/')?`${path}${join}subject_type=tenant&subject_key=${encodeURIComponent(canonicalSubjectKey())}`:path;const headers={'content-type':'application/json',...(options.headers||{})};if(token)headers.authorization=`Bearer ${token}`;const r=await fetch(GROWTH_API+scoped,{...options,headers,cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`채널 요청 실패 (${r.status})`),{status:r.status,code:d.error});return d}
  async function externalAccountApi(path='',options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401,code:'AUTH_REQUIRED'});const r=await fetch(EXTERNAL_ACCOUNT_CONTROL+path,{...options,headers:{authorization:`Bearer ${token}`,'content-type':'application/json',...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`external_account_${r.status}`),{status:r.status,code:d.error});return d}
  function registryProvider(provider){const target=CHANNEL_TARGETS.get(provider);if(!target)throw new Error('지원하지 않는 채널입니다.');return{provider:target.provider,serviceKey:target.serviceKey,connectionMode:target.connectionMode||'oauth'}}
  function channelProviderFromRegistry(a){const provider=String(a?.provider||'').toLowerCase(),serviceKey=String(a?.serviceKey||'').toLowerCase();const target=(CHANNEL_CATALOG||[]).find(item=>item.provider===provider&&item.serviceKey===serviceKey);if(target)return target.id;if(provider==='meta'&&['meta','general','ads'].includes(serviceKey))return'facebook';return''}
  function channelRegistryAuthority(){return service?`service:${service}`:'site:root'}
  function channelTargetAccount(){return''}
  function registeredChannelAccounts(summary){const authority=channelRegistryAuthority();return (summary?.accounts||[]).filter(a=>a.source==='external_registry'&&channelProviderFromRegistry(a)&&(service?a.authorityRef===authority:(!a.authorityRef||a.authorityRef===authority)))}
  function accountStatusLabel(status){return({pending_authorization:'인증 필요',active:'연결됨',paused:'일시중지',reconnect_required:'재인증 필요',revoked:'연결 해제',error:'오류'})[status]||status||'확인 필요'}
  async function yt(){try{const h=await growth('/health');return{ok:h.ok,canUpload:Boolean(h.platform?.youtubeConfigured),oauthClientConfigured:Boolean(h.platform?.youtubeConfigured),refreshTokenStored:false,reason:h.platform?.youtubeConfigured?'OAuth broker ready':'Google OAuth 중앙 설정 필요',platform:h.platform||{}}}catch{return{ok:false,canUpload:false,reason:'NETWORK_ERROR',platform:{}}}}

  const ACTIVITY_LIVE_CHANNEL='ekodi-mission-applications-v1';
  let activityLiveTimer=0,activityLiveChannel=null,activityLiveSignature='',activityLiveBusy=false;
  function activitySnapshotSignature(snap){
    const summary=snap?.summary||{},participants=Array.isArray(snap?.participants)?snap.participants:[];
    return JSON.stringify([summary.total||0,summary.applied||0,summary.waitlist||0,summary.confirmed||0,summary.attended||0,summary.no_show||0,summary.cancelled||0,participants.map(p=>[p.participation_id||'',p.status||'',p.party_size||1,p.checked_in_at||'',p.updated_at||'',p.name||'',p.phone||''])]);
  }
  function stopActivityLiveSync(){
    if(activityLiveTimer){clearInterval(activityLiveTimer);activityLiveTimer=0}
    if(activityLiveChannel){try{activityLiveChannel.close()}catch{}activityLiveChannel=null}
  }
  async function refreshActivityIfChanged(activityKey,force=false){
    if(activityLiveBusy||document.hidden||section!=='activities')return;
    const active=document.activeElement;
    if(!force&&((active&&['INPUT','SELECT','TEXTAREA'].includes(active.tagName))||document.querySelector('dialog[open]')))return;
    activityLiveBusy=true;
    try{
      const fresh=await christmasActivitySnapshot(activityKey);
      const signature=activitySnapshotSignature(fresh);
      if(force||signature!==activityLiveSignature){activityLiveSignature=signature;await activityAdmin(activityKey,true)}
    }catch{}finally{activityLiveBusy=false}
  }
  function startActivityLiveSync(activityKey,snap){
    stopActivityLiveSync();activityLiveSignature=activitySnapshotSignature(snap);
    if(!activityKey||section!=='activities')return;
    try{
      activityLiveChannel=new BroadcastChannel(ACTIVITY_LIVE_CHANNEL);
      activityLiveChannel.onmessage=event=>{if(String(event?.data?.activityKey||'')===activityKey)refreshActivityIfChanged(activityKey,true)};
    }catch{}
    activityLiveTimer=setInterval(()=>refreshActivityIfChanged(activityKey,false),3000);
  }

  async function activityRpc(name,body={}){
    const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{code:'AUTH_REQUIRED',status:401});
    const missionGateway=workspace==='ekodimission';
    const r=await fetch(missionGateway?'/mission/api/admin/activity-rpc':SUPABASE_URL+'/rest/v1/rpc/'+encodeURIComponent(name),{method:'POST',headers:{...(missionGateway?{}:{apikey:SUPABASE_KEY}),authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(missionGateway?{rpc:name,args:body}:body),cache:'no-store'});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.message||d.error||('activity_'+r.status)),{status:r.status,code:d.code||d.error});return d;
  }
  async function christmasActivitySnapshot(activityKey){
    const args={p_workspace_slug:workspace,p_activity_key:activityKey};
    if(workspace!=='ekodimission'||!isMissionChristmasActivity(activityKey))return activityRpc('activity_admin_snapshot',args);
    try{return await activityRpc('mission_christmas_2026_admin_snapshot',args)}
    catch(e){if(e.code!=='activity_schema_not_ready'&&e.code!=='PGRST202')throw e;return activityRpc('activity_admin_snapshot',args)}
  }
  const ACTIVITY_STATUS_LABEL=Object.freeze({applied:'신청',waitlist:'대기',confirmed:'확정',attended:'참석',no_show:'불참',cancelled:'취소'});
  const FOLLOW_UP_LABEL=Object.freeze({none:'없음',pending:'후속 필요',contacted:'연락함',closed:'완료'});
  const PAYMENT_STATUS_LABEL=Object.freeze({unpaid:'미납',paid:'납부완료',exempt:'면제',refunded:'환불'});
  function activityStatusOptions(current){return Object.entries(ACTIVITY_STATUS_LABEL).map(([value,label])=>'<option value="'+ae(value)+'" '+(value===current?'selected':'')+'>'+ae(label)+'</option>').join('')}
  function followUpOptions(current){return Object.entries(FOLLOW_UP_LABEL).map(([value,label])=>'<option value="'+ae(value)+'" '+(value===current?'selected':'')+'>'+ae(label)+'</option>').join('')}
  function paymentStatusOptions(current){return Object.entries(PAYMENT_STATUS_LABEL).map(([value,label])=>'<option value="'+ae(value)+'" '+(value===current?'selected':'')+'>'+ae(label)+'</option>').join('')}
  function companionsFromInput(value){return String(value||'').split(',').map(v=>v.trim()).filter(Boolean).slice(0,20)}
  async function activityAdmin(activityKeyOverride='',preserveUi=false){
    const previousUi=preserveUi?{search:String($('activitySearch')?.value||''),status:String($('activityStatusFilter')?.value||''),checkin:String($('activityCheckinFilter')?.value||'')}:null;
    stopActivityLiveSync();
    try{
      document.body.classList.add('activity-admin-view');
      $('mainPanel')?.classList.add('activity-admin-panel');
      state('참가자 불러오는 중');
      const all=await activityRpc('activity_admin_snapshot',{p_workspace_slug:workspace,p_activity_key:null});
      const activities=Array.isArray(all?.activities)?all.activities:[];
      const missionDefault=workspace==='ekodimission'&&activities.some(a=>a.activity_key===MISSION_DEFAULT_ACTIVITY)?MISSION_DEFAULT_ACTIVITY:'';
      const requested=activityKeyOverride||new URLSearchParams(location.search).get('activity')||missionDefault||activities[0]?.activity_key||'';
      const christmas=workspace==='ekodimission'&&isMissionChristmasActivity(requested);
      const [snap,shareInfo,paymentSnap,messageHistory]=requested?await Promise.all([
        christmasActivitySnapshot(requested),
        activityRpc('activity_admin_share_status',{p_workspace_slug:workspace,p_activity_key:requested}).catch(()=>({active:false,unavailable:true})),
        christmas?Promise.resolve({summary:{},payments:[]}):activityRpc('activity_admin_payment_snapshot',{p_workspace_slug:workspace,p_activity_key:requested}).catch(()=>({summary:{},payments:[]})),
        activityRpc('activity_admin_message_history',{p_workspace_slug:workspace,p_activity_key:requested,p_limit:10}).catch(()=>({messages:[]}))
      ]):[all,{active:false},{summary:{},payments:[]},{messages:[]}];
      const summary=snap?.summary||{}, participants=Array.isArray(snap?.participants)?snap.participants:[], selected=activities.find(a=>a.activity_key===requested)||activities[0]||null;
      const paymentSummary=paymentSnap?.summary||{}, paymentById=new Map((Array.isArray(paymentSnap?.payments)?paymentSnap.payments:[]).map(x=>[String(x.participation_id),x]));
      const messageRows=Array.isArray(messageHistory?.messages)?messageHistory.messages:[];
      const activitySummary=$('summaryCards');activitySummary.classList.add('activity-summary');activitySummary.innerHTML=[
        '<div class="activity-metric"><span>전체</span><strong>'+fmt(summary.total||0)+'</strong></div>',
        '<div class="activity-metric"><span>신청 · 대기</span><strong>'+fmt(Number(summary.applied||0)+Number(summary.waitlist||0))+'</strong></div>',
        '<div class="activity-metric"><span>확정 · 참석</span><strong>'+fmt(Number(summary.confirmed||0)+Number(summary.attended||0))+'</strong></div>',
        '<div class="activity-metric"><span>불참 · 취소</span><strong>'+fmt(Number(summary.no_show||0)+Number(summary.cancelled||0))+'</strong></div>'
      ].join('');
      const activityOptions=activities.map(a=>'<option value="'+ae(a.activity_key)+'" '+(a.activity_key===requested?'selected':'')+'>'+ae(a.title||a.activity_key)+'</option>').join('');
      const rows=participants.map((p,index)=>{
        const companions=Array.isArray(p.companions)?p.companions.join(', '):'';
        const relationships=Array.isArray(p.relationships)&&p.relationships.length?p.relationships.join(', '):'단순 참가자';
        const pay=paymentById.get(String(p.participation_id))||{payment_status:'unpaid',fee_amount:0,paid_amount:0,payment_method:'',payment_note:''};
        const search=[p.name,p.phone,p.email,p.ekodi_id,p.participant_role].filter(Boolean).join(' ').toLowerCase();
        const free=Number(pay.fee_amount||0)===0&&String(pay.payment_status||'unpaid')==='unpaid';
        return '<tr data-activity-row'+(free?' data-free':'')+' data-status="'+ae(p.status)+'" data-checkin="'+(p.checked_in_at?'1':'0')+'" data-source="'+ae(p.source_channel||'')+'" data-search="'+ae(search)+'" data-participation-id="'+ae(p.participation_id)+'">'
          +'<td class="activity-seq" aria-label="연번">'+(index+1)+'</td>'
          +'<td class="activity-person"><label class="activity-select-person"><input data-activity-select type="checkbox" aria-label="'+ae(p.name||'참가자')+' 선택"><span><strong>'+ae(p.name||'-')+'</strong><small>'+ae(p.phone||'-')+(p.email?' · '+ae(p.email):'')+'</small></span></label></td>'
          +'<td><select data-field="status">'+activityStatusOptions(p.status)+'</select><small class="activity-status-note">'+ae(p.checked_in_at?'체크인 완료':'미체크인')+'</small><select data-payment-status aria-label="참가비 납부상태">'+paymentStatusOptions(pay.payment_status||'unpaid')+'</select></td>'
          +'<td><label class="activity-party"><input data-field="partySize" type="number" min="1" max="20" value="'+ae(p.party_size||1)+'" aria-label="인원"><span>명</span></label></td>'
          +'<td class="activity-manage"><details><summary>상세 관리</summary><div class="activity-detail-grid"><input data-field="role" value="'+ae(p.participant_role||'participant')+'" maxlength="80" placeholder="역할"><input data-field="companions" value="'+ae(companions)+'" placeholder="동반자"><select data-field="followUp">'+followUpOptions(p.follow_up_status||'none')+'</select><input data-field="followUpNote" value="'+ae(p.follow_up_note||'')+'" placeholder="후속 메모" maxlength="2000"><input data-field="supportNotes" value="'+ae(p.support_notes||'')+'" placeholder="지원 · 비고" maxlength="2000"><input data-payment-fee type="number" min="0" step="1000" value="'+ae(pay.fee_amount||0)+'" placeholder="참가비"><input data-payment-paid type="number" min="0" step="1000" value="'+ae(pay.paid_amount||0)+'" placeholder="납부액"><input data-payment-method value="'+ae(pay.payment_method||'')+'" maxlength="80" placeholder="납부수단"><input data-payment-note value="'+ae(pay.payment_note||'')+'" maxlength="1000" placeholder="납부 메모"><div class="activity-detail-meta">'+ae(relationships)+(p.source_channel?' · '+ae(p.source_channel):'')+(p.ekodi_id?' · '+ae(p.ekodi_id):'')+'</div></div></details></td>'
          +'<td><div class="actions"><button class="button primary" type="button" data-activity-save>저장</button><button class="button" type="button" data-activity-checkin>체크인</button><button class="button" type="button" data-activity-points>포인트</button><button class="button" type="button" data-activity-delete hidden>삭제</button></div></td>'
          +'</tr>';
      }).join('');
      // 날짜가 지난 행사는 접수 스위치가 켜져 있어도 「신청 가능」으로 보이지 않게 한다(행사 키 앞 여섯 자리 = 행사일).
      const activityDay=(String(requested||'').match(/^(\d{2})(\d{2})(\d{2})-/)||[]).slice(1),activityEnded=activityDay.length===3&&'20'+activityDay.join('-')<new Date(Date.now()+9*3600000).toISOString().slice(0,10);
      const activityHeading=workspace==='ekodimission'?'행사 · 신청자':'활동 · 참가자';const publicActivityUrl=workspace==='ekodimission'?missionActivityPublicUrl(selected,requested):workspacePublicUrl();const sharePolicy=shareInfo?.field_policy||{};const shareExpiry=shareInfo?.expires_at?new Date(shareInfo.expires_at).toLocaleString('ko-KR'):'-';
      $('mainPanel').innerHTML='<div class="activity-toolbar"><div class="activity-context"><strong>'+activityHeading+'</strong><span class="tag '+(activityEnded?'':selected?.registration_open?'live':'warn')+'">'+(activityEnded?'종료':selected?.registration_open?'신청 가능':'신청 마감')+'</span><select id="activityPicker">'+activityOptions+'</select></div><input id="activitySearch" type="search" placeholder="이름 · 연락처 · 역할 검색"><select id="activityStatusFilter"><option value="">전체 상태</option>'+Object.entries(ACTIVITY_STATUS_LABEL).map(([v,l])=>'<option value="'+v+'">'+l+'</option>').join('')+'</select><select id="activityCheckinFilter"><option value="">체크인 전체</option><option value="1">체크인 완료</option><option value="0">미체크인</option></select><a class="button activity-public-link" href="'+ae(publicActivityUrl)+'" target="_blank" rel="noopener">공개 행사 보기</a><button class="button primary" id="activityMessageButton" type="button">단체 메시지</button><button class="button activity-share-button" id="activityShareButton" type="button">외부 공유</button></div>'
        +'<div class="activity-payment-summary"><span>납부완료 <strong>'+fmt(paymentSummary.paid||0)+'</strong></span><span>미납 <strong>'+fmt(paymentSummary.unpaid||0)+'</strong></span><span>납부액 <strong>'+fmt(paymentSummary.paid_amount||0)+'원</strong></span></div>'
        +(rows?'<div class="table-wrap activity-table-wrap"><table class="activity-table"><thead><tr><th class="activity-seq-head" scope="col">연번</th><th scope="col"><label><input id="activitySelectAll" type="checkbox"> 신청자</label></th><th scope="col">상태 · 참가비</th><th scope="col">인원</th><th scope="col">관리</th><th scope="col">조치</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="empty">이 활동의 참가자가 없습니다.</p>')
        +'<dialog id="activityShareDialog" class="activity-share-dialog"><div class="activity-share-shell"><div class="activity-share-head"><div><h2>신청자 명단 외부 공유</h2><p>읽기전용 링크만 발급하며 연락처·이메일·내부 메모는 공유하지 않습니다.</p></div><button class="activity-share-close" id="activityShareClose" type="button" aria-label="닫기">×</button></div><div class="activity-share-state" id="activityShareState">'+(shareInfo?.active?'공유 중 · '+ae(shareExpiry)+' 만료 · 조회 '+fmt(shareInfo?.access_count||0)+'회':'현재 외부 공유 안 함')+'</div><div class="activity-share-grid"><label class="activity-share-field">만료기간<select id="activityShareExpiry"><option value="1">1일</option><option value="3">3일</option><option value="7" selected>7일</option><option value="custom">직접 지정</option></select></label><label class="activity-share-field" id="activityShareCustomWrap" hidden>직접 지정<input id="activityShareCustomExpiry" type="datetime-local"></label></div><div class="activity-share-fields"><label><input id="activityShareFieldSeq" type="checkbox" checked disabled>연번</label><label><input id="activityShareFieldName" type="checkbox" '+(sharePolicy.name===false?'':'checked')+'>이름</label><label><input id="activityShareFieldStatus" type="checkbox" '+(sharePolicy.status===false?'':'checked')+'>상태</label><label><input id="activityShareFieldParty" type="checkbox" '+(sharePolicy.party_size===false?'':'checked')+'>인원</label></div><p class="activity-share-lock">항상 제외: 전화번호 · 이메일 · 역할 · 후속관리 · 내부 메모 · EKODI ID. 검색엔진에는 노출되지 않습니다.</p>'+(shareInfo?.active?'<p class="activity-share-lock">보안을 위해 기존 링크 원문은 저장하지 않습니다. 링크를 잃어버렸다면 새 링크를 발급하면 기존 링크는 즉시 무효화됩니다.</p>':'')+'<div class="activity-share-link-row" id="activityShareLinkRow" hidden><input class="activity-share-link" id="activityShareLink" readonly aria-label="읽기전용 공유 링크"><button class="button" id="activityShareCopy" type="button">링크 복사</button></div><div class="activity-share-actions"><button class="button primary" id="activityShareCreate" type="button">'+(shareInfo?.active?'새 링크 발급':'읽기전용 링크 만들기')+'</button>'+(shareInfo?.active?'<button class="button" id="activityShareRevoke" data-share-id="'+ae(shareInfo.share_id||'')+'" type="button">공유 중지</button>':'')+'</div><p class="activity-share-status" id="activityShareStatus" aria-live="polite"></p></div></dialog>'
        +'<dialog id="activityMessageDialog" class="activity-share-dialog"><div class="activity-share-shell"><div class="activity-share-head"><div><h2>참가자 단체 메시지</h2><p>수신자 주소를 서로 공개하지 않고 참가자별로 개별 이메일을 발송합니다.</p></div><button class="activity-share-close" id="activityMessageClose" type="button" aria-label="닫기">×</button></div><div class="activity-message-grid"><label class="activity-share-field">발송 대상<select id="activityMessageScope"><option value="selected">선택 참가자</option><option value="all">전체 참가자</option></select></label><label class="activity-share-field">발신 계정<select id="activityMessageAccount"><option value="">발신 계정 확인 중</option></select></label></div><label class="activity-share-field">제목<input id="activityMessageSubject" value="'+ae((selected?.title||'행사')+' 안내')+'" maxlength="500"></label><label class="activity-share-field">내용<textarea id="activityMessageBody" rows="7" maxlength="20000" placeholder="일정, 장소, 준비물 등 안내 내용을 입력하세요."></textarea></label><div class="activity-share-actions"><button class="button primary" id="activityMessageSend" type="button">메시지 보내기</button><a class="button" href="'+ae(sectionHref('mail'))+'">메일 연결 관리</a></div><p class="activity-share-status" id="activityMessageStatus" aria-live="polite"></p><div class="activity-message-history"><strong>최근 발송</strong>'+(messageRows.length?messageRows.map(m=>'<p>'+ae(new Date(m.created_at).toLocaleString('ko-KR'))+' · '+ae(m.subject||'(제목 없음)')+' · 성공 '+fmt(m.sent_count||0)+' / 실패 '+fmt(m.failed_count||0)+'</p>').join(''):'<p class="empty">발송 이력이 없습니다.</p>')+'</div></div></dialog>'
        +'<details class="activity-add"><summary>+ 참가자 직접 추가</summary><section class="editor-shell"><h2>참가자 추가</h2><p class="empty">현장·전화·Google Form 이관 등 관리자 확인 자료를 공통 Person 원장에 연결합니다. 참가 이력만으로 회원·교인·후원자가 되지 않습니다.</p><form id="activityAddForm" class="trade-form"><div class="trade-grid">'
        +'<label>이름 *<input name="name" required maxlength="80"></label><label>연락처 *<input name="phone" required maxlength="40"></label><label>이메일<input name="email" type="email" maxlength="254"></label><label>참여 인원<input name="partySize" type="number" min="1" max="20" value="1"></label>'
        +'<label>상태<select name="status">'+activityStatusOptions('applied')+'</select></label><label>역할<input name="role" value="participant" maxlength="80"></label><label>사용 언어<input name="language" value="ko" maxlength="24"></label><label>출처<select name="sourceChannel"><option value="admin">관리자 직접등록</option><option value="google_form">Google Form 이관</option><option value="qr">QR</option><option value="import">기존자료 이관</option><option value="api">API</option></select></label>'
        +'<label>동반자<input name="companions" placeholder="이름을 쉼표로 구분"></label><label>후속상태<select name="followUpStatus">'+followUpOptions('none')+'</select></label><label>지원·비고<input name="supportNotes" maxlength="2000"></label><label>후속 메모<input name="followUpNote" maxlength="2000"></label>'
        +'</div><label class="check-row"><input name="privacyConsent" type="checkbox" required><span>활동 운영을 위한 개인정보 수집·이용 동의를 확인했습니다(만 14세 미만은 보호자 동의). *</span></label><div class="actions"><button class="button primary" type="submit">참가자 추가</button></div><p class="empty" id="activityAddStatus"></p></form></section></details>';

      if(christmas){
        const panel=$('mainPanel');
        panel.querySelectorAll('.activity-payment-summary,[data-payment-status],[data-payment-fee],[data-payment-paid],[data-payment-method],[data-payment-note]').forEach(element=>element.remove());
        const statusHeading=panel.querySelector('.activity-table th:nth-child(3)');if(statusHeading)statusHeading.textContent='참여 상태';
        // Do not offer participant list sharing for this event by default.
        $('activityShareButton')?.remove();$('activityShareDialog')?.remove();
        const inquiry=requested==='261225-christmas-cooperation';
        const used=participants.filter(p=>['applied','confirmed','attended'].includes(p.status)).reduce((n,p)=>n+Number(p.party_size||0),0);
        const settings=document.createElement('section');
        settings.className='trade-form';settings.setAttribute('aria-label','성탄행사 운영 설정');
        settings.innerHTML='<h3>2026 성탄행사 운영 설정</h3><p>무료 행사 · '+(inquiry?'협력 문의 (참석 정원 별도)':selected?.capacity?'정원 '+ae(selected.capacity)+'명 · 신청/확정/참석 '+fmt(used)+'명':'예배 신청')+'</p>'
          +'<form id="christmasSettingsForm">'+(inquiry?'':'<label>장소 (예정·변동 가능 문구 포함)<input name="venue" maxlength="200" required value="'+ae(selected?.venue||'')+'"></label>')
          +'<label class="check-row"><input type="checkbox" name="open" '+(selected?.registration_open?'checked':'')+' '+(selected?.status==='published'&&selected?.visibility==='public'?'':'disabled')+'> 신청 접수 열기</label><button class="button" type="submit">행사 설정 저장</button></form>'
          +'<p id="christmasSettingsStatus" role="status"></p>';
        // Initial publication is intentionally separate from ordinary settings.
        if(selected?.status==='draft'&&selected?.visibility==='private'){
          const publish=document.createElement('button');publish.className='button';publish.type='button';publish.textContent='성탄행사 전체 공개 및 접수 시작';
          publish.onclick=async()=>{if(!window.confirm('운영 검증을 마친 성탄행사 16개 일정과 협력 문의를 모두 공개하고 접수를 시작하시겠습니까?'))return;publish.disabled=true;try{const d=await activityRpc('mission_christmas_2026_publish',{p_confirm:true});if(d?.ok!==true||d.published!==17)throw Error('공개 결과 미확인');await activityAdmin(requested)}catch(e){$('christmasSettingsStatus').textContent=e.message;publish.disabled=false}};
          settings.append(publish);
        }
        panel.querySelector('.activity-toolbar')?.after(settings);
        // 우리 동네, 함께 만드는 성탄 — partner management (9-step status, public consent). Server-checked operator RPCs.
        if(inquiry){
          const COOP_STATUS=[['candidate','협력 후보'],['invite_ready','초청 준비'],['invited','초청 완료'],['negotiating','협의 중'],['confirmed','참여 확정'],['active','활동 진행 중'],['completed','활동 완료'],['on_hold','참여 보류'],['cancelled','참여 취소']];
          const COOP_TYPE=[['church','교회'],['group','단체'],['shop','상가'],['person','개인'],['family','가족'],['company','기업'],['public','공공기관'],['other','기타']];
          const opts=(list,v)=>list.map(([k,l])=>'<option value="'+k+'"'+(k===v?' selected':'')+'>'+l+'</option>').join('');
          const coop=document.createElement('section');coop.className='trade-form';coop.id='coopPartnerAdmin';coop.setAttribute('aria-label','협력기관 관리');
          settings.after(coop);
          const loadCoop=async()=>{
            coop.innerHTML='<h3>협력기관 관리 · 우리 동네, 함께 만드는 성탄</h3><p class="empty">불러오는 중…</p>';
            let d;try{d=await activityRpc('community_coop_admin_partners',{p_program_key:'christmas-2026'})}catch(e){coop.innerHTML='<h3>협력기관 관리</h3><p class="empty">'+ae(e.status===503?'협력기관 데이터 준비 중입니다(스키마 배포 대기).':e.message)+'</p>';return}
            const list=Array.isArray(d?.partners)?d.partners:[],counts=d?.counts||{};
            const pub=list.filter(p=>p.public_consent&&['confirmed','active','completed'].includes(p.status)).length;
            coop.innerHTML='<h3>협력기관 관리 · 우리 동네, 함께 만드는 성탄</h3>'
              +'<p>'+COOP_STATUS.map(([k,l])=>l+' '+fmt(counts[k]||0)).join(' · ')+'</p><p><strong>공개 표시 '+fmt(pub)+'곳</strong> — 「참여 확정·활동 진행 중·활동 완료」이면서 공개 동의를 기록한 기관만 <a href="/mission/christmas/2026/cooperation" target="_blank" rel="noopener">지역협력 페이지</a>에 표시됩니다.</p>'
              +'<div class="table-wrap"><table class="activity-table"><thead><tr><th>기관</th><th>유형</th><th>지역</th><th>상태</th><th>공개 동의</th><th>공개 소개(120자)</th><th>내부 메모</th><th></th></tr></thead><tbody>'
              +list.map(p=>'<tr data-coop-id="'+ae(p.id)+'"><td><input name="org_name" maxlength="80" value="'+ae(p.org_name)+'"></td><td><select name="org_type">'+opts(COOP_TYPE,p.org_type)+'</select></td><td><input name="area" maxlength="60" value="'+ae(p.area||'')+'"></td><td><select name="status">'+opts(COOP_STATUS,p.status)+'</select></td><td><label class="check-row"><input type="checkbox" name="public_consent"'+(p.public_consent?' checked':'')+'> 동의</label></td><td><input name="public_note" maxlength="120" value="'+ae(p.public_note||'')+'"></td><td><input name="internal_note" maxlength="1000" value="'+ae(p.internal_note||'')+'"></td><td><button class="button" type="button" data-coop-save>저장</button></td></tr>').join('')
              +'</tbody></table></div>'
              +'<form id="coopPartnerAdd" class="trade-form"><h4>기관 추가</h4><label>기관명<input name="org_name" maxlength="80" required></label><label>유형<select name="org_type">'+opts(COOP_TYPE,'church')+'</select></label><label>지역<input name="area" maxlength="60"></label><label>상태<select name="status">'+opts(COOP_STATUS,'candidate')+'</select></label><button class="button primary" type="submit">추가</button></form>'
              +'<p id="coopPartnerStatus" role="status"></p>';
            const say=t=>{const el=$('coopPartnerStatus');if(el)el.textContent=t};
            // Asks once, only when consent is newly recorded; the database stamps consent_recorded_at.
            const save=async(id,v,newConsent)=>{
              if(newConsent&&!window.confirm(v.org_name+' — 이 기관이 이름 공개에 동의한 사실을 확인하셨습니까? (동의 시각이 기록됩니다)'))return false;
              const r=await activityRpc('community_coop_admin_save_partner',{p_id:id,p_program_key:'christmas-2026',p_org_name:v.org_name,p_org_type:v.org_type,p_area:v.area||null,p_status:v.status,p_public_consent:Boolean(v.public_consent),p_public_note:v.public_note||null,p_internal_note:v.internal_note||null});
              if(r?.ok!==true)throw Error('저장 결과 미확인');return true};
            coop.querySelectorAll('[data-coop-save]').forEach(b=>b.onclick=async()=>{const tr=b.closest('tr'),f=n=>tr.querySelector('[name='+n+']');const v={org_name:f('org_name').value.trim(),org_type:f('org_type').value,area:f('area').value.trim(),status:f('status').value,public_consent:f('public_consent').checked,public_note:f('public_note').value.trim(),internal_note:f('internal_note').value.trim()};
              const prev=list.find(p=>p.id===tr.dataset.coopId);b.disabled=true;
              try{if(await save(tr.dataset.coopId,v,v.public_consent&&!prev?.public_consent))say(v.org_name+' 저장됨');await loadCoop()}catch(e){say(e.message);b.disabled=false}});
            $('coopPartnerAdd').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;try{await save(null,{org_name:f.elements.org_name.value.trim(),org_type:f.elements.org_type.value,area:f.elements.area.value.trim(),status:f.elements.status.value,public_consent:false},false);say('추가됨');await loadCoop()}catch(err){say(err.message)}};
          };
          loadCoop();
        }
        $('christmasSettingsForm').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,button=f.querySelector('button');button.disabled=true;try{const d=await activityRpc('mission_christmas_2026_admin_settings',{p_activity_key:requested,p_venue:inquiry?'':f.elements.venue.value.trim(),p_registration_open:f.elements.open.checked});if(d?.ok!==true)throw Error('저장 결과 미확인');await activityAdmin(requested)}catch(err){$('christmasSettingsStatus').textContent=err.message;button.disabled=false}};
      }
      const picker=$('activityPicker');if(picker)picker.onchange=()=>{const u=new URL(location.href);u.searchParams.set('activity',picker.value);history.replaceState(null,'',u.pathname+u.search);activityAdmin(picker.value)};
      const selectAll=$('activitySelectAll');if(selectAll)selectAll.onchange=()=>document.querySelectorAll('[data-activity-row]:not([hidden]) [data-activity-select]').forEach(x=>x.checked=selectAll.checked);
      document.querySelectorAll('[data-payment-status]').forEach(select=>select.onchange=async()=>{const row=select.closest('[data-activity-row]');if(!row)return;try{state('참가비 상태 저장 중');await activityRpc('activity_admin_update_payment',{p_participation_id:row.dataset.participationId,p_payment_status:select.value,p_fee_amount:Number(row.querySelector('[data-payment-fee]')?.value||0),p_paid_amount:Number(row.querySelector('[data-payment-paid]')?.value||0),p_payment_method:String(row.querySelector('[data-payment-method]')?.value||''),p_payment_note:String(row.querySelector('[data-payment-note]')?.value||'')});await activityAdmin(requested,true)}catch(err){state('참가비 저장 확인 필요');$('pageCopy').textContent=err.message}});
      const messageDialog=$('activityMessageDialog'),messageButton=$('activityMessageButton'),messageClose=$('activityMessageClose'),messageAccount=$('activityMessageAccount'),messageSend=$('activityMessageSend'),messageStatus=$('activityMessageStatus');
      async function loadMessageAccounts(){if(!messageAccount)return;try{const data=await mailApi('/accounts');const accounts=(data.accounts||[]).filter(a=>a.permissions?.send&&a.connectionStatus==='connected'&&a.provider==='gmail');messageAccount.innerHTML=accounts.length?accounts.map(a=>'<option value="'+ae(a.id)+'">'+ae(a.displayName||a.emailAddress)+' · '+ae(a.emailAddress)+'</option>').join(''):'<option value="">발송 가능한 Gmail 계정 없음</option>'}catch{messageAccount.innerHTML='<option value="">메일 연결 확인 필요</option>'}}
      if(messageButton&&messageDialog)messageButton.onclick=async()=>{await loadMessageAccounts();messageDialog.showModal()};
      if(messageClose&&messageDialog)messageClose.onclick=()=>messageDialog.close();
      if(messageSend)messageSend.onclick=async()=>{const accountId=String(messageAccount?.value||''),subject=String($('activityMessageSubject')?.value||'').trim(),body=String($('activityMessageBody')?.value||'').trim(),scope=String($('activityMessageScope')?.value||'selected');if(!accountId){if(messageStatus)messageStatus.textContent='먼저 발송 가능한 Gmail 계정을 연결해 주세요.';return}if(!subject||!body){if(messageStatus)messageStatus.textContent='제목과 내용을 입력해 주세요.';return}const selectedIds=[...document.querySelectorAll('[data-activity-row]')].filter(row=>scope==='all'||row.querySelector('[data-activity-select]')?.checked).map(row=>row.dataset.participationId).filter(Boolean);if(scope==='selected'&&!selectedIds.length){if(messageStatus)messageStatus.textContent='메시지를 보낼 참가자를 선택해 주세요.';return}try{messageSend.disabled=true;if(messageStatus)messageStatus.textContent='수신자 확인 중…';const recipientData=await activityRpc('activity_admin_message_recipients',{p_workspace_slug:workspace,p_activity_key:requested,p_participation_ids:scope==='all'?null:selectedIds});const recipients=(recipientData.recipients||[]).filter(r=>r.email),allRecipientIds=(recipientData.recipients||[]).map(r=>r.participation_id);let sent=0,failed=0;if(!recipients.length)throw new Error('이메일이 등록된 참가자가 없습니다.');for(const recipient of recipients){try{await mailApi('/accounts/'+encodeURIComponent(accountId)+'/send',{method:'POST',body:JSON.stringify({to:recipient.email,subject,body})});sent++}catch{failed++}}if(messageStatus)messageStatus.textContent='발송 '+sent+'명 · 실패 '+failed+'명'+((recipientData.recipients||[]).length-recipients.length?' · 이메일 없는 참가자 '+((recipientData.recipients||[]).length-recipients.length)+'명 제외':'');await activityRpc('activity_admin_record_message',{p_workspace_slug:workspace,p_activity_key:requested,p_channel:'email',p_subject:subject,p_body:body,p_recipient_participation_ids:allRecipientIds,p_requested_count:(recipientData.recipients||[]).length,p_sent_count:sent,p_failed_count:failed,p_sender_ref:'mail-account:'+accountId});state('단체 메시지 발송 완료');setTimeout(()=>activityAdmin(requested,true),350)}catch(err){if(messageStatus)messageStatus.textContent=err.message;state('메시지 발송 확인 필요')}finally{messageSend.disabled=false}};
      const applyFilter=()=>{const q=String($('activitySearch')?.value||'').trim().toLowerCase(),st=String($('activityStatusFilter')?.value||''),ci=String($('activityCheckinFilter')?.value||'');let visibleSeq=0;document.querySelectorAll('[data-activity-row]').forEach(row=>{row.hidden=Boolean((q&&!String(row.dataset.search||'').includes(q))||(st&&row.dataset.status!==st)||(ci&&row.dataset.checkin!==ci));const seq=row.querySelector('.activity-seq');if(!row.hidden&&seq)seq.textContent=String(++visibleSeq)})};
      $('activitySearch')?.addEventListener('input',applyFilter);$('activityStatusFilter')?.addEventListener('change',applyFilter);$('activityCheckinFilter')?.addEventListener('change',applyFilter);
      if(previousUi){if($('activitySearch'))$('activitySearch').value=previousUi.search;if($('activityStatusFilter'))$('activityStatusFilter').value=previousUi.status;if($('activityCheckinFilter'))$('activityCheckinFilter').value=previousUi.checkin;applyFilter()}
      const shareDialog=$('activityShareDialog'),shareButton=$('activityShareButton'),shareClose=$('activityShareClose'),shareExpirySelect=$('activityShareExpiry'),shareCustomWrap=$('activityShareCustomWrap'),shareCustomExpiry=$('activityShareCustomExpiry'),shareCreate=$('activityShareCreate'),shareRevoke=$('activityShareRevoke'),shareLinkRow=$('activityShareLinkRow'),shareLink=$('activityShareLink'),shareCopy=$('activityShareCopy'),shareStatus=$('activityShareStatus'),shareState=$('activityShareState');
      if(shareButton&&shareDialog)shareButton.onclick=()=>shareDialog.showModal();
      if(shareClose&&shareDialog)shareClose.onclick=()=>shareDialog.close();
      if(shareExpirySelect)shareExpirySelect.onchange=()=>{if(shareCustomWrap)shareCustomWrap.hidden=shareExpirySelect.value!=='custom'};
      if(shareCreate)shareCreate.onclick=async()=>{try{
        if(shareStatus){shareStatus.classList.remove('error');shareStatus.textContent='공유 링크 발급 중…'}
        const preset=String(shareExpirySelect?.value||'7');let expiresAt;
        if(preset==='custom'){const raw=String(shareCustomExpiry?.value||'');expiresAt=new Date(raw);if(!raw||Number.isNaN(expiresAt.getTime()))throw new Error('만료 일시를 선택해 주세요.')}
        else expiresAt=new Date(Date.now()+Number(preset)*86400000);
        const result=await activityRpc('activity_admin_create_share',{p_workspace_slug:workspace,p_activity_key:requested,p_expires_at:expiresAt.toISOString(),p_field_policy:{name:Boolean($('activityShareFieldName')?.checked),status:Boolean($('activityShareFieldStatus')?.checked),party_size:Boolean($('activityShareFieldParty')?.checked)}});
        if(!result?.share_id||!result?.share_path)throw new Error('공유 링크를 만들지 못했습니다.');
        const href=new URL(String(result.share_path),location.origin).href;
        if(shareLink){shareLink.value=href;shareLink.focus();shareLink.select()}
        if(shareLinkRow)shareLinkRow.hidden=false;
        if(shareState)shareState.textContent='공유 중 · '+new Date(result.expires_at).toLocaleString('ko-KR')+' 만료';
        if(shareCreate)shareCreate.textContent='새 링크 발급';
        let revoke=$('activityShareRevoke');if(!revoke){revoke=document.createElement('button');revoke.className='button';revoke.id='activityShareRevoke';revoke.type='button';revoke.textContent='공유 중지';shareCreate.after(revoke)}
        revoke.dataset.shareId=String(result.share_id);revoke.onclick=async()=>{try{await activityRpc('activity_admin_revoke_share',{p_share_id:revoke.dataset.shareId});shareDialog?.close();await activityAdmin(requested)}catch(err){if(shareStatus){shareStatus.classList.add('error');shareStatus.textContent=err.message}}};
        if(shareStatus)shareStatus.textContent='새 읽기전용 링크를 만들었습니다. 이전 링크가 있었다면 즉시 무효화되었습니다.';
        state('외부 공유 링크 발급');
      }catch(err){if(shareStatus){shareStatus.classList.add('error');shareStatus.textContent=err.message}state('외부 공유 확인 필요')}};
      if(shareRevoke)shareRevoke.onclick=async()=>{try{await activityRpc('activity_admin_revoke_share',{p_share_id:shareRevoke.dataset.shareId});shareDialog?.close();await activityAdmin(requested);state('외부 공유 중지')}catch(err){if(shareStatus){shareStatus.classList.add('error');shareStatus.textContent=err.message}state('외부 공유 확인 필요')}};
      if(shareCopy)shareCopy.onclick=async()=>{const value=String(shareLink?.value||'');if(!value)return;try{await navigator.clipboard.writeText(value)}catch{shareLink?.focus();shareLink?.select();document.execCommand?.('copy')}if(shareStatus){shareStatus.classList.remove('error');shareStatus.textContent='공유 링크를 복사했습니다.'}};

      document.querySelectorAll('[data-activity-row]').forEach(row=>row.addEventListener('input',e=>{if(e.target.matches('[data-field]'))row.dataset.dirty='1'}));
      document.querySelectorAll('[data-activity-save]').forEach(btn=>btn.onclick=async()=>{const row=btn.closest('[data-activity-row]');if(!row)return;try{state('참가자 저장 중');const get=n=>row.querySelector('[data-field="'+n+'"]')?.value??'';await activityRpc('activity_admin_update_participation',{p_participation_id:row.dataset.participationId,p_status:get('status'),p_participant_role:get('role'),p_party_size:Number(get('partySize')||1),p_companions:companionsFromInput(get('companions')),p_support_notes:get('supportNotes'),p_follow_up_status:get('followUp'),p_follow_up_note:get('followUpNote'),p_media_consent:null});if(!christmas)await activityRpc('activity_admin_update_payment',{p_participation_id:row.dataset.participationId,p_payment_status:String(row.querySelector('[data-payment-status]')?.value||'unpaid'),p_fee_amount:Number(row.querySelector('[data-payment-fee]')?.value||0),p_paid_amount:Number(row.querySelector('[data-payment-paid]')?.value||0),p_payment_method:String(row.querySelector('[data-payment-method]')?.value||''),p_payment_note:String(row.querySelector('[data-payment-note]')?.value||'')});await activityAdmin(requested)}catch(e){state('저장 확인 필요');$('pageCopy').textContent=e.message}});
      document.querySelectorAll('[data-activity-checkin]').forEach(btn=>btn.onclick=async()=>{const row=btn.closest('[data-activity-row]');if(!row)return;try{state('체크인 중');await activityRpc('activity_admin_update_participation',{p_participation_id:row.dataset.participationId,p_status:'attended'});await activityAdmin(requested)}catch(e){state('체크인 확인 필요');$('pageCopy').textContent=e.message}});
      // 최고관리자에게만 보이는 삭제. 입금 기록이 있는 신청은 서버가 거절하므로 '취소'로 처리한다.
      const deletes=[...document.querySelectorAll('[data-activity-delete]')];
      if(deletes.length)activityRpc('superadmin_participation_me').then(ok=>{if(ok===true)for(const btn of deletes)btn.hidden=false}).catch(()=>{});
      deletes.forEach(btn=>btn.onclick=async()=>{const row=btn.closest('[data-activity-row]');if(!row)return;const name=row.querySelector('.activity-person strong')?.textContent||'이 참가자';if(!confirm(name+' 님의 신청을 삭제할까요? 되돌릴 수 없습니다.'))return;btn.disabled=true;
        try{state('참가자 삭제 중');await activityRpc('activity_superadmin_delete_participation',{p_participation_id:row.dataset.participationId});await activityAdmin(requested);state('참가자 삭제 완료')}
        catch(err){btn.disabled=false;state('삭제 확인 필요');$('pageCopy').textContent=/PAYMENT_RECORDED/.test(err.message)?'입금 기록이 있는 신청은 삭제할 수 없습니다. 상태를 「취소」로 바꿔 주세요.':err.message}});
      document.querySelectorAll('[data-activity-points]').forEach(btn=>btn.onclick=async()=>{
        const row=btn.closest('[data-activity-row]');if(!row)return;
        const participationId=row.dataset.participationId;
        const status=row.querySelector('[data-field="status"]')?.value;
        if(status!=='attended'){state('출석 확정 후 포인트를 적립할 수 있습니다.');return;}
        btn.disabled=true;
        try{
          state('출석 증빙 및 권한 확인 중');
          const award=await activityRpc('ekodi_points_operator_award_attendance',
            {p_site:workspace,p_participation_id:participationId});
          if(award?.awarded===true)state('출석 포인트 적립 완료');
          else if(award?.reason==='DUPLICATE')state('이미 포인트가 적립된 출석입니다.');
          else state('포인트 적립 한도 또는 운영 정책을 확인해 주세요.');
        }catch(error){
          state('포인트 적립 확인 필요');
          $('pageCopy').textContent=String(error?.message||'포인트 정책 및 출석 증빙을 확인해 주세요.');
        }finally{btn.disabled=false;}
      });
      const add=$('activityAddForm');if(add)add.onsubmit=async e=>{e.preventDefault();const status=$('activityAddStatus');try{const fd=new FormData(add);if(fd.get('privacyConsent')!=='on')throw new Error('개인정보 수집·이용 동의 확인이 필요합니다.');state('참가자 추가 중');await activityRpc('activity_admin_add_participant',{p_workspace_slug:workspace,p_activity_key:requested,p_name:String(fd.get('name')||'').trim(),p_phone:String(fd.get('phone')||'').trim(),p_email:String(fd.get('email')||'').trim(),p_party_size:Number(fd.get('partySize')||1),p_status:String(fd.get('status')||'applied'),p_participant_role:String(fd.get('role')||'participant'),p_language:String(fd.get('language')||'ko'),p_companions:companionsFromInput(fd.get('companions')),p_support_notes:String(fd.get('supportNotes')||''),p_follow_up_status:String(fd.get('followUpStatus')||'none'),p_follow_up_note:String(fd.get('followUpNote')||''),p_source_channel:String(fd.get('sourceChannel')||'admin'),p_privacy_consent:true});if(status)status.textContent='참가자를 추가했습니다.';await activityAdmin(requested)}catch(err){if(status)status.textContent=err.message;state('추가 확인 필요')}};
      startActivityLiveSync(requested,snap);
      state(workspace==='ekodimission'?'신청자 관리 · 자동 반영':'참가자 관리 · 자동 반영');
    }catch(e){if(e.status===401)return loginPanel('활동 참가자 관리에는 운영공간 로그인이 필요합니다.');$('summaryCards').innerHTML=[card('활동 · 참가자','확인 필요','실패를 성공으로 표시하지 않음')].join('');$('mainPanel').innerHTML='<h2>활동 · 참가자</h2><p class="empty">'+ae(e.message)+'</p>';state('확인 필요')}
  }


  async function saturdayMeeting(){
    if(workspace!=='ekodimission')return permissionPanel();
    const bearer=await accessToken();
    if(!bearer)return loginPanel('토요모임 관리를 위해 로그인해 주세요.');
    state('토요모임 확인 중');
    const endpoint=SUPABASE_URL+'/rest/v1/church_worship_materials';
    const headers={apikey:SUPABASE_KEY,authorization:'Bearer '+bearer,accept:'application/json'};
    try{
      const response=await fetch(endpoint+'?service_type=eq.saturday&order=service_date.desc&limit=52',{headers,cache:'no-store'});
      const list=await response.json().catch(()=>[]);
      if(!response.ok)throw new Error(list?.message||('토요모임 조회 실패 '+response.status));
      const rows=Array.isArray(list)?list.filter(item=>item.service_type==='saturday'):[];
      const writable=workspaceRole==='tenant_admin';
      $('summaryCards').innerHTML=[card('소속','에코디선교회','토요일만 관리'),card('등록 모임',fmt(rows.length),'기존 기록 유지'),card('미게시',fmt(rows.filter(x=>!x.is_published).length),'공통본문 확인 필요')].join('');
      const form=writable?`<form id="missionSaturdayForm" class="trade-form meeting-form">
        <div class="trade-grid">
          <label>토요 날짜<input type="date" name="service_date" required></label>
          <label>모임 시각<input name="service_time" maxlength="40" value="11:00"></label>
          <label>공통 매일묵상 본문<input name="scripture" maxlength="150" placeholder="해당 날짜의 원본 확인 후 입력"></label>
          <label>말씀 제목<input name="title" maxlength="180"></label>
          <label>말씀나눔<input name="preacher" maxlength="120" value="정찬균 목사"></label>
          <label>찬양<input name="songs" maxlength="1000"></label>
          <label>마침기도<textarea name="prayer" rows="3" maxlength="2000"></textarea></label>
          <label>행사·교제 안내<textarea name="notice" rows="3" maxlength="2000"></textarea></label>
        </div><div class="actions"><button type="submit" class="button" name="meeting_action" value="draft">초안 저장</button><button type="submit" class="button primary" name="meeting_action" value="publish">본문 확인 후 공개</button></div>
        <p class="trade-flash" id="missionMeetingFlash" role="status"></p>
      </form>`:'';
      $('mainPanel').innerHTML=`<div class="service-row"><div><strong>에코디선교회 · 토요모임 전용</strong><p>본문은 에코디 공통 매일묵상 원본을 기준으로 합니다. 10월 10일 오전 11시 모임 후 나주 영산강축제 일정이 이어집니다.</p></div><a href="/ekodichurch/my/?tab=prep">교회 예배준비실 →</a></div>
        <div class="table-wrap"><table><thead><tr><th>날짜</th><th>공통본문</th><th>말씀 제목</th><th>상태</th><th>관리</th></tr></thead><tbody>${rows.map((row,index)=>`<tr><td>${ae(row.service_date)}</td><td>${ae(row.scripture||'원본 미확인')}</td><td>${ae(row.title||'제목 미정')}</td><td>${row.is_published?'게시':'초안'}</td><td>${writable?`<button type="button" class="button" data-saturday-edit="${index}">편집</button>`:''}</td></tr>`).join('')}</tbody></table></div>${form}`;
      const editor=$('missionSaturdayForm');
      if(editor){
        const dateField=editor.elements.namedItem('service_date');
        const scriptureField=editor.elements.namedItem('scripture');
        async function refreshApprovedReading(){
          const date=String(dateField?.value||'');
          scriptureField.readOnly=/^\d{4}-\d{2}-\d{2}$/.test(date);
          if(!scriptureField.readOnly)return;
          try{
            const response=await fetch('/api/public/scripture/common?date='+encodeURIComponent(date),{cache:'no-store'});
          if(response.status===404){scriptureField.readOnly=false;return;}
            if(!response.ok)throw new Error('공통본문 원본 조회 실패');
            const common=await response.json();
            if(!common.found||common.status!=='approved'||!common.passage)throw new Error('이 날짜에 승인된 공통본문이 없습니다.');
            scriptureField.value=common.passage;
            $('missionMeetingFlash').textContent='EKODI 공통본문 레지스트리: '+common.passage;
          }catch(error){scriptureField.value='';$('missionMeetingFlash').textContent=error.message;}
        }
        dateField?.addEventListener('change',refreshApprovedReading);
        $('mainPanel').querySelectorAll('[data-saturday-edit]').forEach(button=>button.onclick=()=>{
          const item=rows[Number(button.dataset.saturdayEdit)];if(!item)return;
          for(const name of ['service_date','service_time','scripture','title','preacher','songs','prayer','notice']){
            const control=editor.elements.namedItem(name);if(control)control.value=String(item[name]||'');
          }
          editor.scrollIntoView({block:'nearest',behavior:'smooth'});
          refreshApprovedReading();
        });
        editor.onsubmit=async event=>{
          event.preventDefault();
          const values=Object.fromEntries(new FormData(editor));
          const publishing=event.submitter?.value==='publish';
          const date=String(values.service_date||'');
          if(!date||new Date(date+'T12:00:00+09:00').getUTCDay()!==6){$('missionMeetingFlash').textContent='토요일 날짜를 선택해 주세요.';return;}
          if(publishing&&(!String(values.scripture||'').trim()||!String(values.title||'').trim())){$('missionMeetingFlash').textContent='공통본문과 말씀 제목 확인 후 공개할 수 있습니다.';return;}
          const payload={service_type:'saturday',service_date:date,service_name:'에코디 토요모임',service_time:values.service_time||'11:00',scripture:values.scripture||'',title:values.title||'',preacher:values.preacher||'',songs:values.songs||'',prayer:values.prayer||'',notice:values.notice||'',is_published:publishing,updated_at:new Date().toISOString()};
          try{
            state('저장 중');
          if(/^\d{4}-\d{2}-\d{2}$/.test(date)){
            const verify=await fetch('/api/public/scripture/common?date='+encodeURIComponent(date),{cache:'no-store'});
            if(verify.status!==404&&!verify.ok)throw new Error('공통본문 레지스트리를 확인할 수 없어 저장하지 않았습니다.');
            const canonical=await verify.json();
            if(verify.status!==404&&(canonical.status!=='approved'||canonical.passage!==String(values.scripture||'')))throw new Error('날짜별 승인 공통본문과 일치해야 저장할 수 있습니다.');
          }
            const saved=await fetch(endpoint+'?on_conflict=service_type,service_date',{method:'POST',headers:{...headers,'content-type':'application/json',Prefer:'resolution=merge-duplicates,return=representation'},body:JSON.stringify(payload)});
            if(!saved.ok){const issue=await saved.json().catch(()=>({}));throw new Error(issue.message||('저장 실패 '+saved.status));}
            await saturdayMeeting();
          }catch(error){$('missionMeetingFlash').textContent=error.message;state('저장 확인 필요');}
        };
      }
      state('토요모임 관리');
    }catch(error){
      $('summaryCards').innerHTML=[card('토요모임','조회 확인 필요','저장 오류는 성공으로 표시하지 않음')].join('');
      $('mainPanel').innerHTML='<h2>토요모임 데이터를 불러오지 못했습니다</h2><p class="empty">'+ae(error.message)+'</p>';
      state('연결 확인 필요');
    }
  }
  async function bizCenter(){
    if(!isBizWorkspace||service||!hasFullWorkspaceAdminScope(workspaceRole))return permissionPanel();
    state('업무 원장 확인 중');
    try{
      const {mountBusinessCenter}=await import('/ekodibiz-business-center.js?v=20261014-v1');
      mountBusinessCenter({target:$('mainPanel'),summaryTarget:$('summaryCards'),accessToken,supabaseUrl:SUPABASE_URL,supabaseKey:SUPABASE_KEY,adminBase,role:workspaceRole});
      state('업무센터');
    }catch(error){$('summaryCards').replaceChildren();$('mainPanel').innerHTML='<h2>업무센터를 열지 못했습니다</h2><p class="empty">파일을 불러오지 못했습니다. 새로고침으로 다시 시도하세요.</p>';state('연결 확인 필요');console.error('business center',error)}
  }
  function commonSiteHome(){
    $('summaryCards').hidden=true;$('summaryCards').replaceChildren();
    const rows=[];
    if(commonSite.own)rows.push(['사이트 업무 관리',commonSite.own]);
    for(const [key,label] of [['edocs','전자문서 · 서명'],['documents','문서함'],['services','서비스설정']])if(canSection(key))rows.push([label,sectionHref(key)]);
    rows.push(['AI 작업이력','/site-ai-history?site='+encodeURIComponent(commonSite.tenant||workspace)]);
    rows.push(['사용자 화면',workspacePublicUrl()]);
    $('mainPanel').innerHTML='<h2>'+ae(commonSite.name)+'</h2><div class="service-list">'+rows.map(([label,href])=>'<div class="service-row"><div><strong>'+ae(label)+'</strong></div><a href="'+ae(href)+'">열기</a></div>').join('')+'</div>';
    state('운영 홈');
  }
  function rootHome(){if(commonSections)return commonSiteHome();const name=workspaceLabel();$('summaryCards').innerHTML=[card('현재 공간',name,'운영 대상'),card('내 권한',workspaceRole||'-','Capability 기준'),card('업무 메뉴',String(groupsForRole(workspaceRole).reduce((n,g)=>n+g.sections.filter(([key])=>canSection(key)).length,0))+'개','왼쪽 메뉴 기준'),card('관리 경로',adminBase,'현재 사이트')].join('');const rows=[];if(workspace==='cgma'){rows.push('<div class="service-row primary-row"><div><strong>행사 출석체크(QR)</strong><p>행사별 출석 QR 만들기·정회원 명단 대조 출석·실시간 출석 현황 · 마이페이지에서 열림</p></div><a href="/cgma/my/?tab=checkin">열기</a></div>');const cg=[['accounting','수입·지출 입력','거래 입력·수정, 예산 대비 집행, 총회 공개 설정'],['member','정회원명단','정회원 신청·승인과 명단 관리'],['stores','전체 상가상인명단','가입신청자·가입대상·거절·빈점포까지 청계 상가 전체 명부'],['edocs','전자문서 · 서명','회의록 등 주요 문서 서명·보관'],['education-survey','AI 교육 신청현황','교육 신청자 확인과 일정 관리']];for(const [key,title,desc] of cg)if(canSection(key))rows.push(`<div class="service-row${key==='accounting'?' primary-row':''}"><div><strong>${title}</strong><p>${desc}</p></div><a href="/cgma/my/?tab=${key}">열기</a></div>`);rows.push('<div class="service-row"><div><strong>정기총회 참석관리</strong><p>참석자 명단(신청순)·참석 확인·기념품 전달</p></div><a href="/cgma/programs/assembly/2026/?tab=%EC%B0%B8%EC%84%9D%EA%B4%80%EB%A6%AC">열기</a></div>')}if(workspace==='ekodimission'&&canSection('activities'))rows.push(`<div class="service-row"><div><strong>행사 · 신청자</strong><p>신청·대기·확정·참석·체크인과 후속관리를 처리합니다.</p></div><a href="${adminBase}/activities">관리</a></div>`);if(workspace==='mnubiz')rows.push('<div class="service-row primary-row"><div><strong>동문 회원 관리</strong><p>회비 확인 후 정회원·준회원 변경 (회장·총무, ADMIN-SITE-SCOPED-001)</p></div><a href="/mnubiz/members/#mb-admin">열기</a></div>');if(workspace!=='cgma'&&canSection('edocs'))rows.push(`<div class="service-row"><div><strong>전자문서 · 서명</strong><p>회의록·결의서·계약서 등 꼭 필요한 문서를 순서대로 서명받고 영구 보관합니다.</p></div><a href="${adminBase}/edocs">열기</a></div>`);if(workspace!=='cgma'&&canSection('work'))rows.push(`<div class="service-row"><div><strong>업무</strong><p>고객·영업·운영 업무를 처리합니다.</p></div><a href="${adminBase}/work">열기</a></div>`);if(workspace!=='cgma'&&canSection('marketing'))rows.push(`<div class="service-row"><div><strong>마케팅 AI</strong><p>마케팅 운영과 콘텐츠 실행을 관리합니다.</p></div><a href="${adminBase}/marketing">열기</a></div>`);if(workspace!=='cgma'&&canSection('finance'))rows.push(`<div class="service-row"><div><strong>재무</strong><p>매출·비용·재무 운영 상태를 확인합니다.</p></div><a href="${adminBase}/finance">열기</a></div>`);if(workspace!=='cgma'&&canSection('tax'))rows.push(`<div class="service-row"><div><strong>세금 · 증빙</strong><p>세금계산서와 증빙 업무를 관리합니다.</p></div><a href="${adminBase}/tax">열기</a></div>`);if(workspace!=='cgma'&&canSection('mail'))rows.push(`<div class="service-row"><div><strong>메일</strong><p>도메인 메일과 전달 설정을 관리합니다.</p></div><a href="${adminBase}/mail">열기</a></div>`);$('mainPanel').innerHTML='<h2>빠른 실행</h2><div class="service-list">'+(rows.join('')||'<p class="empty">현재 권한에서 바로 실행할 업무가 없습니다.</p>')+'</div>';state('운영 홈')}
  function loginMailPanel(message='메일 관리에는 운영공간 로그인이 필요합니다.'){$('summaryCards').innerHTML=[card('메일 허브','mail.ekodi.kr','공통 서비스'),card('운영공간',workspaceLabel(),'tenant-local authority')].join('');$('mainPanel').innerHTML=`<h2>메일 관리 로그인</h2><p class="empty">${message}</p><div class="actions"><a class="button primary" href="${authUrl()}">로그인</a><a class="button" href="https://mail.ekodi.kr/">Mail Hub 열기</a></div>`;state('로그인 필요')}
  function mailDnsLabel(domain,dns){if(dns?.routingDnsReady)return['수신 DNS 준비','live'];if(dns?.hasMx)return['다른 MX 사용 중','warn'];return['MX 연결 대기','warn']}
  async function mailAdmin(){try{await exchangeCentralToken();if(!(await accessToken()))return loginMailPanel();state('확인 중');const data=await mailApi('/workspace?slug='+encodeURIComponent(workspace));const domain=data.domains?.[0]||null;const dns=domain?data.dns?.[domain.hostname]:null;const [dnsLabel,dnsClass]=domain?mailDnsLabel(domain,dns):['도메인 미등록','warn'];const plan=domain?data.dnsPlans?.[domain.hostname]:null;$('summaryCards').innerHTML=[card('메일 도메인',domain?.hostname||'미등록',domain?.routingProvider||'routing provider'),card('수신 전달',domain?.defaultDestination||'미설정',domain?.deliveryMode||''),card('DNS',dnsLabel,dns?.nameservers?.join(', ')||'확인 전'),card('발신',domain?.outboundStatus==='ready'?'준비됨':'미설정',domain?.outboundProvider||'독립 SMTP/API 필요')].join('');const routes=(data.routes||[]).map(r=>`<tr><td><strong>${r.address}</strong></td><td>${r.destinationEmail}</td><td><span class="tag ${r.enabled?'live':'warn'}">${r.enabled?'수신':'중지'}</span></td><td>${r.sendEnabled?'발신 가능':'발신 미설정'}</td></tr>`).join('');const domainBlock=domain?`<div class="service-row"><div><strong>${domain.hostname}</strong><p>수신: ${domain.routingProvider} · 전달: ${domain.defaultDestination}</p><p>NS: ${(dns?.nameservers||[]).join(', ')||'확인되지 않음'}<br>MX: ${(dns?.mx||[]).join(', ')||'없음'}</p></div><span class="tag ${dnsClass}">${dnsLabel}</span></div>`:'';const canManage=Boolean(data.workspace?.canManage);$('mainPanel').innerHTML=`<h2>도메인 메일</h2><div class="service-list">${domainBlock}</div><h2 style="margin-top:18px">메일 주소</h2>${routes?`<div class="table-wrap"><table><thead><tr><th>주소</th><th>전달 받을 메일</th><th>수신</th><th>발신</th></tr></thead><tbody>${routes}</tbody></table></div>`:'<p class="empty">등록된 주소가 없습니다.</p>'}<div class="actions"><a class="button" href="https://mail.ekodi.kr/">Mail Hub 열기</a>${domain&&canManage?'<button class="button" id="verifyMailDns" type="button">DNS 다시 확인</button>':''}</div>${canManage&&domain?`<form id="mailRouteForm" class="actions" style="margin-top:18px"><input id="mailLocalPart" required placeholder="주소 예: info" style="min-width:180px;padding:8px 10px;border:1px solid #dce3ee;border-radius:8px"><input id="mailDestination" required type="email" value="${domain.defaultDestination||''}" placeholder="전달 받을 Gmail" style="min-width:260px;padding:8px 10px;border:1px solid #dce3ee;border-radius:8px"><button class="button primary" type="submit">주소 추가</button></form>`:''}<h2 style="margin-top:18px">필요 DNS 레코드</h2>${plan?.records?.length?`<div class="table-wrap"><table><thead><tr><th>유형</th><th>이름</th><th>우선순위</th><th>값</th></tr></thead><tbody>${plan.records.map(r=>`<tr><td>${r.type}</td><td>${r.name}</td><td>${r.priority??'-'}</td><td>${r.value}</td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">선택한 수신 제공자의 DNS 계획이 없습니다.</p>'}${plan?.destinationVisibleInPublicDns?'<p class="empty">무료 Forward Email 방식은 전달 대상 주소가 DNS TXT에 공개됩니다. 민감한 개인 주소 대신 기관용 Gmail을 사용하는 이유입니다.</p>':''}<p class="empty" style="margin-top:16px">수신 전달과 발신 인증은 분리 관리합니다. DNS와 발신 인증이 실제로 확인되기 전에는 준비 완료로 표시하지 않습니다.</p>`;if(domain&&canManage&&$('verifyMailDns'))$('verifyMailDns').onclick=async()=>{state('DNS 확인 중');try{await mailApi('/verify',{method:'POST',body:JSON.stringify({workspace,domainId:domain.id})});await mailAdmin()}catch(e){state('확인 필요');$('pageCopy').textContent=e.message}};if(domain&&canManage&&$('mailRouteForm'))$('mailRouteForm').onsubmit=async e=>{e.preventDefault();state('저장 중');try{await mailApi('/routes',{method:'POST',body:JSON.stringify({workspace,domainId:domain.id,localPart:$('mailLocalPart').value,destinationEmail:$('mailDestination').value})});await mailAdmin()}catch(err){state('확인 필요');$('pageCopy').textContent=err.message}};state(data.workspace?.canManage?'관리 가능':'조회 전용')}catch(e){if(e.code==='AUTH_REQUIRED'||e.status===401)return loginMailPanel();$('summaryCards').innerHTML=[card('메일','확인 필요','실패를 성공으로 표시하지 않음')].join('');$('mainPanel').innerHTML=`<h2>메일 관리</h2><p class="empty">${e.message}</p><div class="actions"><a class="button" href="https://mail.ekodi.kr/">Mail Hub 열기</a></div>`;state('확인 필요')}}

  function automationQuery(){return '?subject_type=tenant&subject_key='+encodeURIComponent(canonicalSubjectKey())}
  function automationAuthUrl(){const u=new URL(AUTH_URL);u.searchParams.set('site','marketing');u.searchParams.set('return_to',location.href);return u.href}
  async function automationApi(path,options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{code:'AUTH_REQUIRED'});const join=path.includes('?')?'&':'?';const r=await fetch(CHANNEL_AUTOMATION+path+join+automationQuery().slice(1),{...options,headers:{'content-type':'application/json',authorization:`Bearer ${token}`,...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`HTTP_${r.status}`),{code:d.error||'CHANNEL_ERROR',status:r.status,data:d});return d}
  function automationLogin(){ $('summaryCards').innerHTML=[card('쇼츠 자동화','로그인 필요','workspace 권한 확인'),card('채널','분리','다른 workspace와 공유하지 않음')].join('');$('mainPanel').innerHTML=`<h2>쇼츠 게시 자동화</h2><p class="empty">이 운영공간을 관리할 권한으로 로그인해야 합니다.</p><div class="actions"><a class="button primary" href="${automationAuthUrl()}">로그인</a></div>`;state('로그인 필요') }
  const ae=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function automationPanel(){
    try{await exchangeCentralToken();if(!(await accessToken()))return automationLogin();state('확인 중');
      const [snap,connections]=await Promise.all([automationApi('/v1/automation'),automationApi('/v1/oauth/connections')]);
      const e=snap.entitlement||connections.entitlement||{}, rows=connections.connections||[], profiles=snap.profiles||[];
      const active=rows.filter(r=>r.status==='active'), pending=rows.filter(r=>r.status==='selection_required'||r.status==='pending_oauth');
      $('summaryCards').innerHTML=[card('등급',String(e.plan||'FREE').toUpperCase(),e.label||''),card('연결 채널',String(active.length),e.maxChannels===0?'업그레이드 필요':'최대 '+e.maxChannels+'개'),card('예약게시',e.scheduled?'가능':'제한',e.repeating?'반복 가능':'단발/초안'),card('AI 자동운영',e.autonomous?'가능':'검토 필요',e.autonomous?'AUTO':'수동 승인')].join('');
      const channelRows=rows.map(r=>{const choices=(r.discoveredChannels||[]).map(ch=>'<button class="button" type="button" data-channel-select="'+ae(r.id)+'" data-channel-id="'+ae(ch.id)+'">'+ae(ch.title)+' 선택</button>').join(' ');const actions=r.status==='selection_required'?choices:(r.status==='active'?'<button class="button" type="button" data-channel-disconnect="'+ae(r.id)+'">연결 해제</button>':'');return '<div class="service-row"><div><strong>'+ae(r.displayName||'YouTube 연결')+'</strong><p>'+ae(r.provider)+' · '+ae(r.externalAccountId||r.status)+'</p><div class="actions">'+actions+'</div></div><span class="tag '+(r.status==='active'?'live':'warn')+'">'+ae(r.status)+'</span></div>'}).join('');
      const templates=(e.templates||[]).map(t=>'<span class="tag">'+ae(t.label)+'</span>').join(' ');
      $('mainPanel').innerHTML='<h2>쇼츠 게시 자동화</h2><p class="empty">이 공간의 채널과 자동화는 다른 개인·기관·단체 공간과 분리됩니다.</p><p class="empty">YouTube 연결 대상 계정: <strong>'+ae(channelTargetAccount('youtube')||'인증 시 Google 계정 선택')+'</strong></p><div class="service-list">'+(channelRows||'<p class="empty">연결된 채널이 없습니다.</p>')+'</div><div class="actions"><button class="button primary" id="connectYoutube" type="button" '+(Number(e.maxChannels||0)<1?'disabled':'')+'>'+(active.some(r=>r.provider==='youtube')?'YouTube 재인증':'YouTube 인증')+'</button><a class="button" href="https://marketing.ekodi.kr/">Marketing AI 열기</a></div><h2 style="margin-top:18px">사용 가능한 자동화</h2><p>'+templates+'</p><p class="empty">'+(profiles.length?'활성 프로필 '+profiles.filter(x=>x.enabled).length+'개':'아직 자동화 프로필이 없습니다.')+'</p>'+(pending.length?'<p class="empty">OAuth 완료 후 채널 선택이 필요한 연결이 '+pending.length+'개 있습니다.</p>':'');
      const btn=$('connectYoutube');if(btn)btn.onclick=async()=>{try{state('연결 준비');const r=await automationApi('/v1/oauth/youtube/start',{method:'POST',body:JSON.stringify({returnTo:location.href,accountHint:channelTargetAccount('youtube')})});location.assign(r.authorizeUrl)}catch(err){state('연결 필요');$('pageCopy').textContent=err.message}};
      document.querySelectorAll('[data-channel-select]').forEach(b=>b.onclick=async()=>{try{state('채널 연결 중');await automationApi('/v1/oauth/connections/'+encodeURIComponent(b.dataset.channelSelect)+'/select',{method:'POST',body:JSON.stringify({externalAccountId:b.dataset.channelId})});await automationPanel()}catch(err){state('연결 필요');$('pageCopy').textContent=err.message}});
      document.querySelectorAll('[data-channel-disconnect]').forEach(b=>b.onclick=async()=>{try{state('연결 해제 중');await automationApi('/v1/oauth/connections/'+encodeURIComponent(b.dataset.channelDisconnect)+'/disconnect',{method:'POST',body:'{}'});await automationPanel()}catch(err){state('확인 필요');$('pageCopy').textContent=err.message}});
      state('운영');
    }catch(e){if(e.code==='AUTH_REQUIRED'||e.status===401)return automationLogin();$('summaryCards').innerHTML=[card('쇼츠 자동화','확인 필요','실패를 성공으로 표시하지 않음')].join('');$('mainPanel').innerHTML='<h2>쇼츠 게시 자동화</h2><p class="empty">'+ae(e.message)+'</p>';state('확인 필요')}
  }

  async function mallGrowthControl(options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{code:'AUTH_REQUIRED',status:401});const r=await fetch(`${base}/mall/api/growth/control`,{...options,headers:{'content-type':'application/json',authorization:`Bearer ${token}`,...(options.headers||{})},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`growth_control_${r.status}`),{status:r.status,code:d.error});return d}
  async function mallGrowthInsights(){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{code:'AUTH_REQUIRED',status:401});const r=await fetch(`${base}/mall/api/growth/insights`,{headers:{authorization:`Bearer ${token}`},cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`growth_insights_${r.status}`),{status:r.status,code:d.error});return d}
  function platformAdminToken(){return platformAdminSessionToken}
  // 마이페이지 프레임 안에서는 로그인 화면이 열리지 않으므로 바깥 창에서 다녀온다(SITE-CHROME-UNIFY-002).
  function outerWindow(){try{return window.top&&window.top.location.origin===location.origin?window.top:window}catch{return window}}
  function markPlatformAdminIntent(){try{sessionStorage.setItem(PLATFORM_ADMIN_INTENT_KEY,String(Date.now()))}catch{}}
  function clearPlatformAdminIntent(){try{sessionStorage.removeItem(PLATFORM_ADMIN_INTENT_KEY)}catch{}}
  function hasPlatformAdminIntent(){try{const at=Number(sessionStorage.getItem(PLATFORM_ADMIN_INTENT_KEY)||0);if(!at||Date.now()-at>PLATFORM_ADMIN_INTENT_MAX_AGE_MS){clearPlatformAdminIntent();return false}return true}catch{return false}}
  function acceptPlatformAdminHandoff(){const p=new URLSearchParams(location.hash.slice(1)),value=p.get('ekodi_admin_token')||(hasPlatformAdminIntent()?(()=>{try{return sessionStorage.getItem('ekodi-auth-token')||''}catch{return ''}})():'');if(!value)return false;platformAdminSessionToken=value;clearPlatformAdminIntent();history.replaceState(null,'',location.pathname+location.search);return true}
  function platformAdminAuthUrl(){const u=new URL(AUTH_URL);u.searchParams.set('site','admin');u.searchParams.set('direct','1');u.searchParams.set('return_to',location.origin+location.pathname+location.search);return u.href}
  async function affiliateApi(path,options={}){const token=platformAdminToken();if(!token)throw Object.assign(new Error('PLATFORM_ADMIN_AUTH_REQUIRED'),{code:'PLATFORM_ADMIN_AUTH_REQUIRED',status:401});const headers={'content-type':'application/json',authorization:`Bearer ${token}`,...(options.headers||{})};const r=await fetch(AFFILIATE_API+path,{...options,headers,cache:'no-store'});const d=await r.json().catch(()=>({}));if(r.status===401)platformAdminSessionToken='';if(!r.ok)throw Object.assign(new Error(d.error||`affiliate_${r.status}`),{status:r.status,code:d.code||d.error});return d}
  async function workspaceAffiliateApi(path,options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{code:'AUTH_REQUIRED',status:401});const headers={'content-type':'application/json',authorization:`Bearer ${token}`,...(options.headers||{})};const join=path.includes('?')?'&':'?';const r=await fetch(AFFILIATE_API+path+join+'workspace=ekodimall',{...options,headers,cache:'no-store'});const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(new Error(d.error||`affiliate_workspace_${r.status}`),{status:r.status,code:d.error});return d}
  const AFFILIATE_APPLICATION={candidate:'후보',prepared:'가입 준비',account_exists:'계정보유',applied:'신청완료',review:'심사중',approved:'승인됨',active:'활성',blocked:'보류'};
  const AFFILIATE_INTEGRATION={not_ready:'미연동',manual:'수동',deeplink:'딥링크',api:'API',feed:'Feed',live:'실연동'};
  const AFFILIATE_OUTREACH={none:'미연락',planned:'연락 예정',sent:'문의 발송',replied:'회신 수신',action_required:'추가조치',closed:'연락 종료'};
  function affiliateOptions(values,current){return Object.entries(values).map(([value,label])=>`<option value="${ae(value)}" ${value===current?'selected':''}>${ae(label)}</option>`).join('')}
  async function affiliateAdminSnapshot(){const [programData,providerData,automation,reportingData]=await Promise.all([affiliateApi('/programs'),affiliateApi('/providers'),affiliateApi('/automation'),affiliateApi('/reporting')]);return{programs:programData.programs||[],pipeline:programData.pipeline||{},providers:providerData.providers||[],automation:automation||{},reporting:reportingData.reporting||{}}}
  function affiliateProgramRow(item){const key=ae(item.programKey||'');const contacted=item.lastOutreachAt?`${item.outreachChannel||'연락'} · ${new Date(item.lastOutreachAt).toLocaleDateString('ko-KR')}`:'연락 기록 없음';return `<div class="trade-scope-box" data-affiliate-program="${key}"><strong>${ae(item.programName||item.programKey)}</strong><p class="empty">${ae(item.coverageSummary||item.region||'')} · 준비도 ${Number(item.readinessScore||0)}% · ${ae(contacted)}</p><div class="actions"><select data-affiliate-application>${affiliateOptions(AFFILIATE_APPLICATION,item.applicationStatus)}</select><select data-affiliate-integration>${affiliateOptions(AFFILIATE_INTEGRATION,item.integrationStatus)}</select><select data-affiliate-outreach>${affiliateOptions(AFFILIATE_OUTREACH,item.outreachStatus||'none')} </select>${item.programUrl?`<a class="button" href="${ae(item.programUrl)}" target="_blank" rel="noopener">공식 관리 ↗</a>`:''}<button class="button primary" type="button" data-affiliate-program-save="${key}">상태 저장</button></div></div>`}
  function affiliateProviderRow(item){const state=!item.enabled?'중지':item.secretRequired&&item.secretConfigured===false?'Secret 필요':item.status||'등록됨';return `<div class="service-row"><div><strong>${ae(item.displayName||item.providerKey)}</strong><p>${ae(item.connectionMode||item.providerKind||'')} · ${ae(state)}${item.lastSyncedAt?` · ${new Date(item.lastSyncedAt).toLocaleString('ko-KR')}`:''}</p></div>${item.feedConfigured?`<button class="button" type="button" data-affiliate-provider-sync="${ae(item.providerKey)}">Feed 동기화</button>`:`<span class="tag ${item.enabled?'live':'warn'}">${ae(state)}</span>`} </div>`}
  function affiliateAdminConsole(snapshot){const p=snapshot.pipeline||{},a=snapshot.automation||{},r=snapshot.reporting||{},programs=snapshot.programs||[],providers=snapshot.providers||[];return `<section class="trade-form" data-affiliate-admin-console><h2>쿠팡 파트너스 실제 운영</h2><div class="service-list"><div class="service-row"><div><strong>상품 자동수집</strong><p>상태 ${ae(a.status||'확인 필요')} · 활성상품 ${Number(a.activeProducts||0)} · 최근실행 ${a.lastRunAt?new Date(a.lastRunAt).toLocaleString('ko-KR'):'없음'}</p></div><button class="button primary" type="button" data-affiliate-action="automation">자동수집 실행</button></div><div class="service-row"><div><strong>쿠팡 실적 리포트</strong><p>상태 ${ae(r.status||'확인 필요')} · 매칭 ${Number(r.matchedProductRows||0)} · 미매칭 ${Number(r.unmatchedProductRows||0)} · 최근동기화 ${r.lastRunAt?new Date(r.lastRunAt).toLocaleString('ko-KR'):'없음'}</p></div><button class="button primary" type="button" data-affiliate-action="reporting">실적 동기화</button></div></div><h2 style="margin-top:18px">Provider · Feed</h2><div class="service-list">${providers.map(affiliateProviderRow).join('')||'<p class="empty">등록된 Provider가 없습니다.</p>'}</div><h2 style="margin-top:18px">외부 제휴 프로그램 ${programs.length}개</h2><p class="empty">프로그램 ${Number(p.total||programs.length)} · 연락 ${Number(p.contacted||0)} · 승인 ${Number(p.approved||0)} · 실연동 ${Number(p.live||0)}</p><div class="service-list">${programs.map(affiliateProgramRow).join('')}</div><div class="actions"><a class="button" href="/admin#supply-network" target="_blank" rel="noopener">중앙 판매·공급망 보기</a></div><p class="empty" data-affiliate-console-message role="status"></p></section>`}
  function affiliateAdminLocked(){return `<section class="trade-form" data-affiliate-admin-locked><h2>쿠팡·외부 제휴사 관리</h2><p class="empty">이 몰의 판매처 ON/OFF는 아래에서 바로 관리할 수 있습니다. 쿠팡 자동수집·실적동기화와 제휴 프로그램의 신청/승인/연동 상태 변경은 플랫폼 관리자 권한이 필요합니다.</p><div class="actions"><a class="button primary" href="${platformAdminAuthUrl()}">플랫폼 관리자 인증 후 여기로 돌아오기</a><a class="button" href="/admin#supply-network">중앙 관리 열기</a></div></section>`}
  function controlToggle(name,label,enabled,detail=''){return `<label class="service-row"><div><strong>${ae(label)}</strong><p>${ae(detail)}</p></div><input type="checkbox" name="${ae(name)}" ${enabled?'checked':''}></label>`}
  function bindAffiliateAdmin(kind){const root=document.querySelector('[data-affiliate-admin-console]');if(!root)return;root.addEventListener('click',async event=>{const save=event.target.closest('[data-affiliate-program-save]'),provider=event.target.closest('[data-affiliate-provider-sync]'),action=event.target.closest('[data-affiliate-action]');if(!save&&!provider&&!action)return;const button=save||provider||action,message=root.querySelector('[data-affiliate-console-message]');button.disabled=true;try{if(save){const row=save.closest('[data-affiliate-program]'),key=row?.dataset.affiliateProgram||'';await affiliateApi('/programs/'+encodeURIComponent(key),{method:'PUT',body:JSON.stringify({applicationStatus:row.querySelector('[data-affiliate-application]')?.value,integrationStatus:row.querySelector('[data-affiliate-integration]')?.value,outreachStatus:row.querySelector('[data-affiliate-outreach]')?.value})});if(message)message.textContent=key+' 상태 저장 완료'}else if(provider){const key=provider.dataset.affiliateProviderSync||'';await affiliateApi('/providers/'+encodeURIComponent(key)+'/sync',{method:'POST',body:'{}'});if(message)message.textContent=key+' Feed 동기화 완료'}else if(action?.dataset.affiliateAction==='automation'){await affiliateApi('/automation/run',{method:'POST',body:'{}'});if(message)message.textContent='쿠팡 상품 자동수집 실행 완료'}else if(action?.dataset.affiliateAction==='reporting'){await affiliateApi('/reporting/sync',{method:'POST',body:'{}'});if(message)message.textContent='쿠팡 실적 동기화 완료'}await growthPolicyPanel(kind)}catch(err){if(message)message.textContent=err.message;state('제휴관리 확인 필요')}finally{button.disabled=false}})}
  function workspaceSourceState(item){if(item.effectiveEnabled)return '운영';if(item.selected)return '선택됨 · 연결대기';if(item.recommendationReady)return '사용 가능';return '준비 중'}
  function workspaceSourceRow(item){const route=ae(item.routeKey||'');const network=item.networkName||item.affiliateMode||'direct';const detail=`${item.marketCountry||'-'} · ${network} · 제휴 ${item.affiliateStatus||'-'} · 추적 ${item.trackingStatus||'-'} · 상품 ${item.catalogStatus||'-'}`;return `<label class="service-row"><div><strong>${ae(item.merchantName||item.merchantKey)}</strong><p>${ae(detail)}</p>${item.notes?`<p>${ae(item.notes)}</p>`:''}${item.programUrl?`<a href="${ae(item.programUrl)}" target="_blank" rel="noopener">공식 연결/관리 ↗</a>`:''}</div><span><span class="tag ${item.effectiveEnabled?'live':item.selected?'warn':''}">${ae(workspaceSourceState(item))}</span> <input type="checkbox" name="route:${route}" ${item.selected?'checked':''}></span></label>`}

  // The backend PUT accepts a partial route list and audits only submitted keys.
  // Never rewrite other merchants from a stale workspace GET snapshot.
  const mallSourcingSelectionPatch=(visibleRoutes,formData,allRoutes=[],initialDefaults=false)=>{
    const selected=visibleRoutes.filter(item=>Boolean(item.routeKey))
      .map(item=>({routeKey:item.routeKey,enabled:formData.has('route:'+item.routeKey)}));
    if(!initialDefaults)return selected;
    // The backend treats the first explicit workspace selection as disabling
    // inheritance for *all* other routes. Materialize fresh defaults once.
    const overrides=new Map(selected.map(item=>[item.routeKey,item]));
    return allRoutes.filter(item=>Boolean(item.routeKey))
      .map(item=>overrides.get(item.routeKey)||{routeKey:item.routeKey,enabled:Boolean(item.selected)});
  };

  // Every sales/affiliate route uses a tenant-scoped selector; Amazon keeps its
  // existing credential and paid-feature gates inside the same selection view.
  const mallSourcingIsAmazon=item=>/amazon|아마존/i.test([item.merchantName,item.merchantKey,item.routeKey].join(' '));
  const mallSourcingTabKey=item=>mallSourcingIsAmazon(item)?'amazon':'route:'+String(item.routeKey||'');
  let mallSourcingCurrent=new URLSearchParams(location.search).get('channel')||(section==='amazon'?'amazon':'overview');
  let mallSourcingRequestId=0;

  const mallSourcingViews=[
    ['overview','개요'],['usage','에코디 사용설정'],['channels','판매채널'],
    ['connection','연동·인증'],['inventory','주문·재고'],['cost','비용정책'],['supply','공급망']
  ];
  const mallSourcingDetails=[
    ['status','연결 개요'],['account','Seller Central · SP-API'],
    ['readonly','상품 · 재고 · 주문'],['cost','비용정책'],['extras','기타 연동'],['usage','사용 설정']
  ];
  let mallSourcingView=new URLSearchParams(location.search).get('view')||'channels';
  let mallSourcingDetail=new URLSearchParams(location.search).get('detail')||'status';
  const mallSourcingDefaultDetail=view=>({connection:'account',inventory:'readonly',cost:'cost',usage:'usage',supply:'official'})[view]||'status';
  function mallSourcingRestoreFromLocation(){
    const params=new URLSearchParams(location.search);
    const requestedView=params.get('view')||'channels';
    mallSourcingView=mallSourcingViews.some(([key])=>key===requestedView)?requestedView:'channels';
    mallSourcingCurrent=params.get('channel')||(location.pathname===adminBase+'/amazon'?'amazon':'overview');
    const requestedDetail=params.get('detail');
    const allowed=mallSourcingCurrent==='amazon'
      ?mallSourcingDetails.map(([key])=>key)
      :['status','usage','official'];
    const fallback=mallSourcingDefaultDetail(mallSourcingView);
    mallSourcingDetail=allowed.includes(requestedDetail)?requestedDetail:allowed.includes(fallback)?fallback:'status';
    return mallSourcingCurrent;
  }
  // Only Mall sourcing state is owned by this handler; other admin routes
  // retain their native history behavior and navigation permissions.
  if(typeof window!=='undefined'&&service==='mall'&&['sourcing','amazon'].includes(section)){
    window.addEventListener('popstate',()=>{
      if(![adminBase+'/sourcing',adminBase+'/amazon'].includes(location.pathname))return;
      affiliateSourcingPanel(mallSourcingRestoreFromLocation());
    });
  }
  function mallSourcingHeader(sources,active){
    const entries=[{key:'overview',label:'전체'}],known=new Set(['overview']);
    for(const item of sources){
      const key=mallSourcingTabKey(item);
      if(!key||known.has(key))continue;
      known.add(key);
      entries.push({key,label:mallSourcingIsAmazon(item)?'Amazon':String(item.merchantName||item.merchantKey||item.routeKey),item});
    }
    if(!known.has('amazon'))entries.push({key:'amazon',label:'Amazon'});
    const first=mallSourcingViews.map(([key,label])=>
      '<button type="button" class="mall-source-tab mall-source-level-one'+(mallSourcingView===key?' is-active':'')+'" data-mall-source-view="'+key+'" aria-pressed="'+(mallSourcingView===key)+'">'+ae(label)+'</button>'
    ).join('');
    const second=entries.map(entry=>{
      const pressed=entry.key===active;
      const stateClass=entry.item?.effectiveEnabled?' mall-source-tab-live':entry.item?.selected?' mall-source-tab-pending':'';
      return '<button type="button" class="mall-source-tab'+stateClass+(pressed?' is-active':'')+'" data-mall-source-channel="'+ae(entry.key)+'" aria-pressed="'+pressed+'">'+ae(entry.label)+'</button>';
    }).join('');
    const amazon=active==='amazon';
    const details=amazon?mallSourcingDetails:[['status','연결 현황'],['usage','사용 설정'],['official','공식 연결']];
    const showDetail=active!=='overview'&&!['overview','usage','supply'].includes(mallSourcingView);
    const third=details.map(([key,label])=>
      '<button type="button" class="mall-source-tab mall-source-level-three'+(mallSourcingDetail===key?' is-active':'')+'" data-mall-source-detail="'+key+'" aria-pressed="'+(mallSourcingDetail===key)+'">'+ae(label)+'</button>'
    ).join('');
    return '<div class="mall-sourcing-head"><div class="mall-sourcing-heading"><h2>에코디몰 판매채널 · 공급망 설정</h2><p class="empty">플랫폼 공통 판매·공급망 엔진에 등록된 Provider 중 기능과 판매처를 선택하세요.</p></div></div>'+
      '<nav class="mall-sourcing-level mall-sourcing-primary" aria-label="1단계 기능 메뉴">'+first+'</nav>'+
      (mallSourcingView==='overview'?'':'<nav class="mall-sourcing-level mall-sourcing-tabs" aria-label="판매채널 선택" data-menu-level="2">'+second+'</nav>')+
      (showDetail?'<nav class="mall-sourcing-level mall-sourcing-detail-tabs" aria-label="3단계 작업 메뉴">'+third+'</nav>':'');
  }
  function bindMallSourcingTabs(){
    const select=(kind,value)=>{
      if(kind==='view'){
        mallSourcingView=mallSourcingViews.some(([key])=>key===value)?value:'channels';
        mallSourcingDetail=mallSourcingDefaultDetail(mallSourcingView);
      }
      if(kind==='channel'){
        mallSourcingCurrent=value;
        mallSourcingDetail=mallSourcingDefaultDetail(mallSourcingView);
        if(mallSourcingCurrent!=='amazon'&&['account','readonly','cost','extras'].includes(mallSourcingDetail))mallSourcingDetail='status';
      }
      if(kind==='detail')mallSourcingDetail=value;
      const nextUrl=new URL(location.href);
      nextUrl.searchParams.set('view',mallSourcingView);
      if(mallSourcingCurrent==='overview')nextUrl.searchParams.delete('channel');
      else nextUrl.searchParams.set('channel',mallSourcingCurrent);
      if(mallSourcingDetail==='status')nextUrl.searchParams.delete('detail');
      else nextUrl.searchParams.set('detail',mallSourcingDetail);
      const canonicalPath=section==='amazon'?adminBase+'/sourcing':nextUrl.pathname;
      const nextPath=canonicalPath+nextUrl.search+nextUrl.hash;
      // A selected tab is already rendered; avoid redundant tenant API reads
      // (important when the shared Cloudflare quota circuit is near its limit).
      if(nextPath===location.pathname+location.search+location.hash)return;
      history.pushState(history.state,'',nextPath);
      affiliateSourcingPanel(mallSourcingCurrent);
    };
    const pairs=[['data-mall-source-view','view'],['data-mall-source-channel','channel'],['data-mall-source-detail','detail']];
    for(const [attr,kind] of pairs){
      document.querySelectorAll('['+attr+']').forEach(button=>button.addEventListener('click',()=>select(kind,button.getAttribute(attr)||'overview')));
    }
  }

  async function affiliateSourcingPanel(requestedChannel=mallSourcingCurrent){
    const requestId=++mallSourcingRequestId;
    try{
      await exchangeCentralToken();
      if(requestId!==mallSourcingRequestId)return;
      const token=await accessToken();
      if(requestId!==mallSourcingRequestId)return;
      if(!token)return loginPanel('제휴·소싱 설정에는 운영공간 로그인이 필요합니다.');
      state('판매채널 상태 확인 중');
      const workspaceData=await workspaceAffiliateApi('/workspace/sources');
      if(requestId!==mallSourcingRequestId)return;
      const sources=Array.isArray(workspaceData.sources)?workspaceData.sources:[],summary=workspaceData.summary||{};
      const valid=new Set(['overview','amazon',...sources.map(mallSourcingTabKey)]);
      const selected=valid.has(requestedChannel)?requestedChannel:'overview';
      mallSourcingCurrent=selected;
      if(!mallSourcingViews.some(([key])=>key===mallSourcingView))mallSourcingView='channels';
      const amazonDetailKeys=mallSourcingDetails.map(([key])=>key);
      if(selected==='amazon'&&!amazonDetailKeys.includes(mallSourcingDetail))mallSourcingDetail=mallSourcingDefaultDetail(mallSourcingView);
      if(selected!=='amazon'&&!['status','usage','official'].includes(mallSourcingDetail))mallSourcingDetail='status';
      const header=mallSourcingHeader(sources,selected);
      const chosen=sources.filter(item=>mallSourcingTabKey(item)===selected);
      const sourceForm=chosen.length?'<form id="affiliateWorkspaceSourcesForm"><div class="service-list">'+chosen.map(workspaceSourceRow).join('')+'</div><div class="actions"><button class="button primary" type="submit">에코디몰 사용 설정 저장</button><a class="button" href="/admin/services/supply-network" target="_blank" rel="noopener">플랫폼 공급망 엔진 ↗</a></div></form>':'';
      const explanation='<p class="empty mall-source-policy">여기의 ON/OFF는 플랫폼 연동 자체가 아니라 에코디몰 사용 여부입니다. 승인·추적링크·상품/가격 공급이 검증된 경로만 고객 노출과 자동영업에 사용됩니다. 플랫폼 관리자는 Provider·Adapter·Secret을 공통 엔진에서 관리하고, 에코디몰 관리자는 사용 여부만 관리합니다. Secret/API Key는 이 화면에 표시하지 않습니다. 자동게시 채널·일일 한도는 자동운영에서 관리합니다.</p>';
      const showOverview=selected==='overview'||mallSourcingView==='overview';
      const showUsage=mallSourcingView==='usage'||mallSourcingDetail==='usage';
      const showSupply=mallSourcingView==='supply';
      const showAmazon=selected==='amazon'&&!showOverview&&!showUsage&&!showSupply;
      let amazonReady=true;
      if(showAmazon){
        amazonReady=await amazonAdmin();
        if(requestId!==mallSourcingRequestId)return;
        const workbench=$('mainPanel').querySelector('.amazon-workbench');
        if(workbench){
          const visible={
            status:['.amazon-head','.amazon-step-grid','.actions'],
            account:['#amazonAccountSettings'],
            readonly:['#amazonReadonlySection'],
            cost:['#amazonCostSettings'],
            extras:['#amazonOptionalServices']
          }[mallSourcingDetail]||['.amazon-head','.amazon-step-grid','.actions'];
          for(const child of [...workbench.children])child.hidden=!visible.some(rule=>child.matches(rule));
          const panel=workbench.querySelector(visible.find(rule=>rule.startsWith('#'))||'.amazon-head');
          if(panel?.tagName==='DETAILS')panel.open=true;
        }
        $('mainPanel').insertAdjacentHTML('afterbegin',header);
      }else{
        $('summaryCards').innerHTML=[
          card('연결 후보',String(summary.total??sources.length),'공통 엔진 등록 판매처'),
          card('몰 사용',String(summary.selected||0),'에코디몰 선택'),
          card('실사용 가능',String(summary.effective||0),'승인·연동·상품공급 확인'),
          card('조치 필요',String(summary.pending||0),'연결 검토 대상')
        ].join('');
        if(showOverview){
          let affiliate=null;
          if(platformAdminToken()){try{affiliate=await affiliateAdminSnapshot()}catch(e){if(e.status!==401)throw e}}
          if(requestId!==mallSourcingRequestId)return;
          $('mainPanel').innerHTML=header+'<section class="mall-source-detail"><h3>판매채널 현황</h3><p class="empty">상단 메뉴에서 기능을 선택하면 아래에 판매처 메뉴가 나타납니다. 판매처를 선택하면 해당 작업만 표시됩니다.</p><details class="mall-source-advanced"><summary>공통 제휴 프로그램 · Provider 상세관리</summary>'+(affiliate?affiliateAdminConsole(affiliate):affiliateAdminLocked())+'</details><div class="actions"><a class="button" href="/admin/services/supply-network" target="_blank" rel="noopener">플랫폼 공급망 엔진 ↗</a></div></section>';
          if(affiliate)bindAffiliateAdmin('sourcing');
        }else if(showUsage){
          $('mainPanel').innerHTML=header+'<section class="mall-source-detail"><h3>'+ae(chosen[0]?.merchantName||chosen[0]?.merchantKey||'판매처')+' · 에코디 사용 설정</h3>'+(sourceForm||'<p class="empty">해당 판매처가 공급망 엔진에 등록되면 사용 여부를 설정할 수 있습니다.</p>')+explanation+'</section>';
        }else{
          const rows=chosen.map(item=>{
            const detail=[item.marketCountry||'-',item.networkName||item.affiliateMode||'direct','제휴 '+(item.affiliateStatus||'-'),'추적 '+(item.trackingStatus||'-'),'상품 '+(item.catalogStatus||'-')].join(' · ');
            return '<div class="service-row"><div><strong>'+ae(item.merchantName||item.merchantKey)+'</strong><p>'+ae(detail)+'</p></div><span class="tag '+(item.effectiveEnabled?'live':item.selected?'warn':'')+'">'+ae(workspaceSourceState(item))+'</span></div>';
          }).join('');
          const official=chosen.filter(item=>item.programUrl).map(item=>'<a class="button" href="'+ae(item.programUrl)+'" target="_blank" rel="noopener">공식 연결·관리 · '+ae(item.merchantName||item.merchantKey)+'</a>').join('');
          const message=mallSourcingView==='cost'?'개별 판매처의 유료정책·정산정보는 검증된 공통 공급망 또는 공식 관리 화면에서 확인합니다.':mallSourcingView==='inventory'?'상품·재고·주문 데이터는 검증된 제휴 연동 경로로만 조회합니다.':'해당 판매처의 연결 정보를 확인하고 공급망 엔진에서 설정을 관리합니다.';
          $('mainPanel').innerHTML=header+'<section class="mall-source-detail"><h3>'+ae(chosen[0]?.merchantName||chosen[0]?.merchantKey||'판매처')+' · '+(showSupply?'공급망 관리':mallSourcingView==='cost'?'비용정책':mallSourcingView==='inventory'?'상품·주문 조회':'연결 현황')+'</h3><p class="empty">'+ae(message)+'</p><div class="service-list">'+(rows||'<p class="empty">선택한 판매처의 연동 정보가 없습니다.</p>')+'</div><div class="actions">'+official+'<a class="button" href="/admin/services/supply-network" target="_blank" rel="noopener">플랫폼 공급망 엔진 ↗</a></div></section>';
        }
      }
      // A single route form must not clear other routes in the snapshot PUT API.
      const form=$('affiliateWorkspaceSourcesForm');
      if(form)form.onsubmit=async event=>{
        event.preventDefault();
        const formData=new FormData(form);
        const saveButton=form.querySelector('button[type="submit"]');
        if(saveButton)saveButton.disabled=true;
        state('판매처 설정 확인 중');
        try{
          // Recheck the authoritative inherited-default policy immediately
          // before saving; a prior GET cannot safely decide bootstrap mode.
          const latest=await workspaceAffiliateApi('/workspace/sources');
          // A navigation after Save but before the fresh GET completes must
          // not submit a now-hidden form or overwrite the new screen.
          if(requestId!==mallSourcingRequestId)return;
          const freshRoutes=Array.isArray(latest.sources)?latest.sources:[];
          const bootstrap=latest.policy?.inheritedDefaults===true;
          if(bootstrap&&freshRoutes.length>100)throw new Error('초기 설정 대상이 100개를 초과하여 저장을 중단했습니다.');
          const selections=mallSourcingSelectionPatch(chosen,formData,freshRoutes,bootstrap);
          if(!selections.length)throw new Error('저장할 판매처가 없습니다.');
          state('판매처 설정 저장 중');
          await workspaceAffiliateApi('/workspace/sources',{method:'PUT',body:JSON.stringify({selections})});
          if(requestId!==mallSourcingRequestId)return;
          state('판매처 설정 저장됨');
          await affiliateSourcingPanel(selected);
        }catch(error){
          if(requestId!==mallSourcingRequestId)return;
          state('저장 실패 · 재시도 가능');
          $('pageCopy').textContent=error.message||'판매처 사용 설정을 저장하지 못했습니다.';
          if(saveButton)saveButton.disabled=false;
        }
      };
      bindMallSourcingTabs();
      state(showAmazon?(amazonReady?'Amazon 설정':'확인 필요'):showOverview?'판매채널 현황':showUsage?'판매처 사용설정':'판매처 상태');
    }catch(e){
      // A prior failed navigation must never replace a newer successful one.
      if(requestId!==mallSourcingRequestId)return;
      if(e.code==='AUTH_REQUIRED'||e.status===401)return loginPanel();
      $('summaryCards').innerHTML=[card('판매채널','확인 필요','상태 조회 실패')].join('');
      $('mainPanel').innerHTML='<h2>판매채널 · 공급망</h2><p class="empty">'+ae(e.message)+'</p><button class="button" type="button" id="mallSourcingRetry">다시 조회</button>';
      $('mallSourcingRetry')?.addEventListener('click',()=>affiliateSourcingPanel(requestedChannel));
      state('확인 필요');
    }
  }
  async function growthPolicyPanel(kind){
    if(kind==='sourcing')return affiliateSourcingPanel();
    try{
      await exchangeCentralToken();
      if(!(await accessToken()))return loginPanel('영업 자동화 설정에는 운영공간 로그인이 필요합니다.');
      state('정책 확인 중');
      const data=await mallGrowthControl();
      const p=data.policy||{},channels=p.channels||[],learning=p.learning||{},autonomy=p.autonomy||{};
      $('summaryCards').innerHTML=[card('자율운영',autonomy.enabled?'ON':'OFF',autonomy.approvalMode||'guarded'),card('자동게시 대상',String(channels.filter(x=>x.enabled).length),channels.length+'개 채널'),card('정책',p.version||'v8.1','성과학습'),card('가드레일','ON','추천·게시 제한')].join('');
      $('mainPanel').innerHTML=`<h2>아고다 · 쿠팡 자동영업 설정</h2><p class="empty">공급·제휴에서 활성화한 검증 상품만 대상으로 게시 → 유입 → 판매처 이동 → 전환 → 수익을 학습하고 다음 배포 비중을 조정합니다. 판매처별 적용 상태는 공급·제휴에서, 게시 결과와 오류는 대시보드·성과에서 확인합니다.</p><form id="growthControlForm">${controlToggle('autonomy','자율 영업루프',Boolean(autonomy.enabled),'가드레일 안에서 자동 순환')}<div class="service-list">${channels.map(x=>`<div class="service-row"><div><strong>${ae(x.label)}</strong><p>하루 최대 ${Number(x.maxPostsPerDay||0)}회 · 최소 ${Number(x.minHoursBetweenPosts||0)}시간 간격</p></div><input type="checkbox" name="channel:${ae(x.id)}" ${x.enabled?'checked':''}></div>`).join('')}</div><div class="actions"><label>탐색 비중 <input name="exploration" type="number" min="5" max="50" value="${Math.round(Number(learning.explorationShare||0.2)*100)}">%</label><label>손실 정지선 <input name="stopLoss" type="number" min="0" step="1000" value="${Number(learning.stopLossKrw||5000)}">원</label><label>피드백 최소 표본 <input name="feedbackSample" type="number" min="3" max="100" value="${Number(learning.minFeedbackSample||10)}">건</label><label>부정 피드백 정지선 <input name="negativeFeedbackRate" type="number" min="5" max="90" value="${Math.round(Number(learning.maxNegativeFeedbackRate||0.35)*100)}">%</label><button class="button primary" type="submit">영업루프 저장</button></div></form>`;
      const form=$('growthControlForm');
      form.onsubmit=async e=>{e.preventDefault();state('저장 중');const fd=new FormData(form),next=JSON.parse(JSON.stringify(p));next.autonomy={...(next.autonomy||{}),enabled:fd.has('autonomy')};next.channels=(next.channels||[]).map(x=>({...x,enabled:fd.has('channel:'+x.id)}));next.learning={...(next.learning||{}),explorationShare:Number(fd.get('exploration')||20)/100,stopLossKrw:Number(fd.get('stopLoss')||5000),minFeedbackSample:Number(fd.get('feedbackSample')||10),maxNegativeFeedbackRate:Number(fd.get('negativeFeedbackRate')||35)/100};await mallGrowthControl({method:'PUT',body:JSON.stringify({policy:next})});state('저장됨');await growthPolicyPanel(kind)};
      state(data.authority==='tenant'?'운영공간 권한':'관리자 권한');
    }catch(e){if(e.code==='AUTH_REQUIRED'||e.status===401)return loginPanel();$('summaryCards').innerHTML=[card('영업루프','확인 필요','실패를 성공으로 표시하지 않음')].join('');$('mainPanel').innerHTML=`<h2>영업 자동화 설정</h2><p class="empty">${ae(e.message)}</p>`;state('확인 필요')}
  }
  const mallActionLabel=Object.freeze({scale:'확대',test:'실험',observe:'관찰',hold:'보류'});
  const mallReasonLabel=Object.freeze({cold_start_exploration:'신규상품 탐색',high_cancel_rate:'취소율 높음',channel_fatigue:'반복 게시 피로',funnel_value_observed:'판매처 이동·수익 증거 확인',opportunity_only:'기회점수 중심'});
  const won=v=>'₩'+fmt(Math.round(Number(v||0)));
  const pct=v=>Math.round(Number(v||0)*1000)/10+'%';
  async function mallDashboardSnapshot(){return growth('/v1/mall/dashboard')}
  function mallDecisionCard(item,action){
    if(!item)return '<article class="mall-decision mall-action-'+action+'"><span class="mall-command-kicker">'+mallActionLabel[action]+'</span><h4>대상 없음</h4><p>현재 근거로 자동 실행할 대상이 없습니다.</p></article>';
    const reason=mallReasonLabel[item.reason]||item.reason||'성과 근거 확인 중';
    return '<article class="mall-decision mall-action-'+action+'"><span class="mall-command-kicker">'+mallActionLabel[action]+'</span><h4>'+ae(item.productName||'상품')+'</h4><p>'+ae(item.provider||'-')+' · 정책점수 '+Number(item.policyScore||0).toFixed(1)+' · 신뢰도 '+Number(item.confidence||0).toFixed(0)+'</p><p>'+ae(reason)+'</p><strong>방문당 예상 '+won(item.expectedCommissionPerVisitKrw||0)+'</strong></article>';
  }
  function mallActivityRows(rows=[]){
    return rows.slice(0,8).map(x=>'<div class="mall-activity-row"><small>'+ae(x.provider||'-')+'</small><div><strong>'+ae(x.productName||'상품')+'</strong><br><small>'+ae(x.status||'-')+(x.action?' · '+ae(mallActionLabel[x.action]||x.action):'')+'</small></div><span class="tag '+(x.status==='published'?'live':x.status==='failed'?'warn':'')+'">'+ae(x.status||'-')+'</span></div>').join('')||'<p class="empty">아직 자동영업 활동이 없습니다.</p>';
  }
  // EKODI-MALL-SITE-ADMIN-INLINE-001 (2026-12-30 소유자 지시: 사이트관리 첫 화면 개선): 오늘 처리할 주문이 먼저, AI 분석은 접어 둔다.
  async function mallOrderBrief(){
    const token=await accessToken();if(!token)return null;
    const r=await fetch('/ekodimall/api/api/internal/operations/orders',{headers:{authorization:'Bearer '+token},cache:'no-store'});
    if(r.status===401||r.status===403)return null;
    const d=await r.json().catch(()=>null);
    if(!r.ok||!d?.summary)throw new Error('주문 현황을 불러오지 못했습니다.');
    return d;
  }
  function mallOrderBriefHtml(d,failed){
    const framed=document.documentElement.dataset.ekodiAdminEmbed==='my',href='/ekodimall/order-ops'+(framed?'?embed=my':'');
    if(failed)return '<section class="mall-command-box"><h2>오늘 처리할 주문</h2><p class="empty">'+ae(failed)+'</p><a class="button primary" href="'+href+'">주문 · 발주 열기</a></section>';
    if(!d)return '';
    const s=d.summary,issues=Number(s.issues||0),waiting=Number(s.awaitingSupply||0);
    const tiles=[['결제완료',s.paid],['발주 대기',waiting],['발주완료',s.placed],['배송중',s.shipping],['발주 문제',issues]].map(x=>'<div'+(x[0]==='발주 문제'&&issues?' class="mall-tile-alert"':'')+'><span>'+x[0]+'</span><strong>'+fmt(x[1]||0)+'</strong></div>').join('');
    const names={paid:'결제완료',payment_pending:'결제대기',cancelled:'결제취소',refunded:'환불완료',partially_refunded:'부분환불'},supply={placing:'발주중',placed:'발주완료',shipping:'배송중',delivered:'배송완료',cancel_requested:'구매취소 요청',cancelled:'공급처 취소',failed:'발주실패',unknown:'확인필요'};
    const rows=(d.orders||[]).slice(0,3).map(o=>'<div class="mall-order-row"><strong>'+ae(o.product?.name||'상품')+'</strong><span>'+won(o.amount)+' · '+ae(names[o.status]||o.status||'-')+(o.supply?.status?' · '+ae(supply[o.supply.status]||o.supply.status):'')+'</span></div>').join('');
    const message=issues?'확인이 필요한 발주가 '+fmt(issues)+'건 있습니다.':waiting?'자동발주를 기다리는 주문이 '+fmt(waiting)+'건 있습니다.':'지금 처리할 주문이 없습니다.';
    return '<section class="mall-command-box"><h2>오늘 처리할 주문</h2><p class="mall-brief'+(issues?' is-alert':'')+'">'+message+'</p><div class="mall-flow mall-order-tiles">'+tiles+'</div>'+(rows?'<h3 class="mall-sub">최근 주문</h3>'+rows:'')+'<div class="actions"><a class="button primary" href="'+href+'">주문 · 발주 열기</a><a class="button" href="'+workspacePublicUrl()+'" target="_blank" rel="noopener">고객 화면 ↗</a></div></section>';
  }
  function mallSalesBriefHtml(data,insights){
    const p=data.performance30d||{},intel=data.intelligence||{},today=data.today||{},top=data.topDecision||null;
    const ip=insights?.performance||{},fb=insights?.feedback||{},ih=insights?.health||{},queue=insights?.autopilot?.queue||{};
    const tile=x=>'<div><span>'+x[0]+'</span><strong>'+x[1]+'</strong></div>';
    const sales=[['활성상품',fmt(data.inventory?.activeProducts)],['오늘 게시',fmt(today.published)],['유입',fmt(p.campaignVisits)],['판매처 이동',fmt(p.outboundAffiliateClicks)],['제휴 주문',fmt(p.orders)],['제휴 수수료',p.reportReady?won(p.observedCommissionKrw):'연결 대기']].map(tile).join('');
    const next=top?(mallActionLabel[top.action]||top.action)+' · '+(top.productName||'상품')+' / '+(top.provider||'-'):'학습 데이터 축적 중';
    const nextWhy=top?(mallReasonLabel[top.reason]||top.reason||'성과 근거 확인 중')+' · 신뢰도 '+Number(top.confidence||0).toFixed(0)+' · 방문당 예상 '+won(top.expectedCommissionPerVisitKrw||0):'판매·채널 데이터가 쌓이면 다음 행동을 제안합니다.';
    const decisions=['scale','test','observe','hold'].map(action=>mallDecisionCard((data.decisions||[]).find(x=>x.action===action),action)).join('');
    const health=insights?'<h3 class="mall-sub">운영 상태</h3><div class="mall-flow">'+[['확정 순익',won(ip.settledProfit)],['정산 수수료',won(ip.settledCommission)],['부정 피드백',fmt(fb.negative)+' / '+fmt(fb.total)],['게시 실패율',pct(ih.publishFailureRate||0)],['실패 대기',fmt(queue.failed||0)],['상태',ae(ih.state||'확인 중')]].map(tile).join('')+'</div><p class="mall-proof">'+ae((ih.recommendations||[])[0]||'즉시 중단할 이상 신호가 없습니다.')+'</p>':'';
    return '<section class="mall-command-box"><h2>최근 30일 판매 · 홍보</h2>'+(today.failed?'<p class="mall-brief is-alert">오늘 자동게시 실패 '+fmt(today.failed)+'건</p>':'')+'<div class="mall-flow">'+sales+'</div></section>'
      +'<details class="mall-command-box mall-ai-detail"><summary>AI 자동영업 분석 보기</summary><h3 class="mall-sub">다음 추천 행동</h3><p><strong>'+ae(next)+'</strong><br>'+ae(nextWhy)+'</p><h3 class="mall-sub">AI 판매 판단</h3><div class="mall-decisions">'+decisions+'</div><h3 class="mall-sub">최근 자동영업 활동</h3><div class="mall-activity">'+mallActivityRows(data.activity||[])+'</div>'+health+'<p class="mall-proof">AI 후보 '+fmt(intel.candidates)+'개. 주문·취소·수수료는 제휴사 상품 리포트의 관측값이며, 채널별 예상수익은 인과 수익으로 표시하지 않습니다.</p></details>';
  }
  async function mallHome(){
    state('운영 현황 확인 중');
    const [orders,dashboard,insights]=await Promise.allSettled([mallOrderBrief(),mallDashboardSnapshot(),mallGrowthInsights()]);
    const data=dashboard.status==='fulfilled'&&dashboard.value?.schemaReady?dashboard.value:null;
    const p=data?.performance30d||{};
    $('summaryCards').innerHTML=data?[card('관측 수수료 · 30일',p.reportReady?won(p.observedCommissionKrw):'리포트 대기',p.reportReady?'제휴사 리포트 기준':'제휴사 실적 동기화 필요'),card('캠페인 유입 · 30일',fmt(p.campaignVisits),'홍보 링크 유입'),card('판매처 이동 · 30일',fmt(p.outboundAffiliateClicks),'실제 제휴 링크 클릭'),card('오늘 자동게시',fmt(data.today?.published),data.today?.failed?'실패 '+fmt(data.today.failed)+'건':'실패 없음')].join(''):card('판매 · 홍보','확인 필요','실패를 성공으로 표시하지 않음');
    const orderHtml=mallOrderBriefHtml(orders.status==='fulfilled'?orders.value:null,orders.status==='rejected'?'주문 현황을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.':'');
    const salesHtml=data?mallSalesBriefHtml(data,insights.status==='fulfilled'?insights.value:null):'<section class="mall-command-box"><h2>최근 30일 판매 · 홍보</h2><p class="empty">현황을 불러오지 못했습니다. '+ae(dashboard.status==='rejected'?dashboard.reason?.message||'':'집계 준비가 필요합니다.')+'</p></section>';
    $('mainPanel').innerHTML='<div class="mall-command">'+orderHtml+salesHtml+'</div>';
    state(data?'운영 중':'확인 필요');
  }
  async function mallAnalytics(){
    try{
      state('성과·학습 확인 중');
      const [data,list,insights]=await Promise.all([mallDashboardSnapshot(),events().catch(()=>[]),mallGrowthInsights().catch(()=>null)]);
      const p=data.performance30d||{};
      const cancelRate=p.orders?Number(p.cancels||0)/Number(p.orders):0;
      const ip=insights?.performance||{},fb=insights?.feedback||{},ih=insights?.health||{},memory=Array.isArray(insights?.strategyMemory)?insights.strategyMemory:[];
      $('summaryCards').innerHTML=insights?[card('확정 순익 · 30일',won(ip.settledProfit),'정산 완료 기준'),card('주문 · 30일',fmt(ip.orders||p.orders),'실제 주문'),card('게시 실패율',pct(ih.publishFailureRate||0),fmt(ip.publishFailures||0)+'건 실패'),card('부정 피드백',fb.total?pct(ih.negativeFeedbackRate||0):'-',fmt(fb.negative||0)+' / '+fmt(fb.total||0)+'건')].join(''):[card('관측 수수료 · 30일',p.reportReady?won(p.observedCommissionKrw):'리포트 대기','제휴사 실적'),card('주문 · 30일',fmt(p.orders),'상품 리포트'),card('취소율',p.orders?pct(cancelRate):'-',fmt(p.cancels)+'건 취소'),card('판매처 이동',fmt(p.outboundAffiliateClicks),'캠페인 귀속 클릭')].join('');
      const decisionRows=(data.decisions||[]).map(x=>'<tr><td><span class="tag">'+ae(mallActionLabel[x.action]||x.action)+'</span></td><td><strong>'+ae(x.productName||'-')+'</strong></td><td>'+ae(x.provider||'-')+'</td><td>'+Number(x.policyScore||0).toFixed(1)+'</td><td>'+Number(x.confidence||0).toFixed(0)+'</td><td>'+fmt(x.visits30d)+'</td><td>'+fmt(x.outboundClicks30d)+'</td><td>'+fmt(x.orders30d)+'</td><td>'+fmt(x.cancels30d)+'</td><td>'+won(x.expectedCommissionPerVisitKrw||0)+'</td></tr>').join('');
      const raw=stats(list).real.slice(0,30).map(e=>'<tr><td>'+new Date(e.created_at).toLocaleString('ko-KR')+'</td><td>'+ae(e.event_type||'-')+'</td><td>'+ae(e.source||'-')+'</td><td>'+ae(e.campaign||'-')+'</td><td>'+ae(e.target_host||'-')+'</td></tr>').join('');
      const decisionTable=decisionRows?'<div class="table-wrap"><table><thead><tr><th>판단</th><th>상품</th><th>채널</th><th>점수</th><th>신뢰도</th><th>유입</th><th>판매처 이동</th><th>주문</th><th>취소</th><th>방문당 예상</th></tr></thead><tbody>'+decisionRows+'</tbody></table></div>':'<p class="empty">학습 판단 데이터가 아직 없습니다.</p>';
      const rawTable=raw?'<div class="table-wrap"><table><thead><tr><th>시각</th><th>이벤트</th><th>채널</th><th>캠페인</th><th>대상</th></tr></thead><tbody>'+raw+'</tbody></table></div>':'<p class="empty">실제 이벤트가 아직 없습니다.</p>';
      const memoryRows=memory.slice(0,8).map(x=>'<tr><td>'+ae(x.scopeId||x.scopeType||'-')+'</td><td>'+ae(x.strategy?.action||'-')+'</td><td>'+ae(x.strategy?.reason||'-')+'</td><td>'+pct(x.confidence||0)+'</td><td>'+fmt(x.evidenceCount||0)+'</td></tr>').join('');
      const feedbackBlock=insights?'<h2 style="margin-top:18px">v8.3 피드백 · Autopilot</h2><div class="mall-flow"><div><span>긍정</span><strong>'+fmt(fb.positive||0)+'</strong></div><div><span>중립</span><strong>'+fmt(fb.neutral||0)+'</strong></div><div><span>부정</span><strong>'+fmt(fb.negative||0)+'</strong></div><div><span>확정 순익</span><strong>'+won(ip.settledProfit)+'</strong></div><div><span>환불률</span><strong>'+pct(ih.refundRate||0)+'</strong></div><div><span>운영상태</span><strong>'+ae(ih.state||'확인 중')+'</strong></div></div><p class="mall-proof">'+ae((ih.recommendations||[]).join(' · ')||'즉시 중단할 이상 신호가 없습니다.')+'</p><h2 style="margin-top:18px">전략기억</h2>'+(memoryRows?'<div class="table-wrap"><table><thead><tr><th>대상</th><th>행동</th><th>근거</th><th>신뢰</th><th>증거</th></tr></thead><tbody>'+memoryRows+'</tbody></table></div>':'<p class="empty">충분한 근거가 쌓이면 전략기억이 표시됩니다.</p>'):'';
      $('mainPanel').innerHTML='<h2>AI 학습 판단</h2>'+decisionTable+feedbackBlock+'<h2 style="margin-top:18px">최근 실제 영업 이벤트</h2>'+rawTable+'<p class="mall-proof" style="margin-top:14px">수익은 관측값과 추정값을 분리합니다. AI는 높은 조회수보다 주문·수수료·취소율·신뢰도를 우선해 다음 행동을 조정합니다.</p>';
      state('성과·학습');
    }catch(e){
      $('mainPanel').innerHTML='<h2>성과·학습</h2><p class="empty">'+ae(e.message)+'</p>';
      state('확인 필요');
    }
  }
  async function mallProducts(){
    try{
      state('공개 카탈로그 확인 중');
      const [catalog,growthData]=await Promise.all([
        fetch('/api/affiliate/public/products?storefront=ekodi-mall&limit=100',{cache:'no-store'}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||('catalog_'+r.status));return d}),
        mallDashboardSnapshot().catch(()=>({decisions:[]})),
      ]);
      const products=Array.isArray(catalog.products)?catalog.products:[];
      const decisions=new Map((growthData.decisions||[]).map(x=>[String(x.productId||''),x]));
      const providers=Array.isArray(catalog.providers)?catalog.providers:[];
      $('summaryCards').innerHTML=[card('공개 상품',fmt(products.length),'현재 고객에게 보이는 상품'),card('제휴처',fmt(providers.length),providers.map(x=>x.providerName).join(' · ')||'연결 대기'),card('카탈로그',ae(catalog.automationStatus||'확인 필요'),'자동 소싱 상태'),card('AI 판단 대상',fmt((growthData.decisions||[]).length),'최근 학습 스냅샷')].join('');
      const rows=products.map((item,index)=>{const d=decisions.get(String(item.productId||''));const action=d?(mallActionLabel[d.action]||d.action):'관찰 대기';const score=d?Number(d.policyScore||0).toFixed(1):'-';const rawDate=item.registeredAt||item.createdAt||item.created_at||null;const time=rawDate?Date.parse(rawDate):NaN;const registeredDate=Number.isFinite(time)?new Date(time).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}):'미기록';return '<tr><td>'+String(index+1)+'</td><td><strong>'+ae(item.productName||'-')+'</strong><br><small>'+ae(item.category||'')+'</small></td><td>'+ae(item.providerName||item.providerKey||'-')+'</td><td>'+won(item.priceKrw||0)+'</td><td><span class=\"tag '+(d?.action==='scale'?'live':'')+'\">'+ae(action)+'</span></td><td>'+score+'</td><td>'+ae(item.isFreeShipping?'무료배송':'-')+'</td><td>'+ae(registeredDate)+'</td></tr>'}).join('');
      $('mainPanel').innerHTML='<h2>실제 공개 상품 카탈로그</h2><p class=\"empty\">상품은 제휴·소싱 엔진에서 자동 유입됩니다. 여기서는 고객에게 실제 노출되는 카탈로그와 AI 판매 판단을 함께 확인합니다.</p>'+(rows?'<div class=\"table-wrap\"><table><thead><tr><th>연번</th><th>상품</th><th>제휴처</th><th>가격</th><th>AI 판단</th><th>점수</th><th>배송</th><th>등록일자</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class=\"empty\">현재 공개 가능한 제휴상품이 없습니다.</p>')+'<div class=\"actions\"><a class=\"button primary\" href=\"'+adminBase+'/sourcing\">제휴·소싱 관리</a><a class=\"button\" href=\"https://ekodi.kr/ekodimall\" target=\"_blank\" rel=\"noopener\">고객 화면 확인</a></div><p class=\"mall-proof\">상품 가격·판매처 링크는 제휴 제공자의 검증된 최신 카탈로그만 사용하며, 추천 적합성과 수수료율은 분리합니다. 최초 등록일 데이터가 제공되지 않는 제휴상품은 미기록으로 표시하며, 최근 동기화 시각은 등록일자로 사용하지 않습니다.</p>';
      state('실제 카탈로그');
    }catch(e){$('summaryCards').innerHTML=[card('상품 카탈로그','확인 필요','실패를 성공으로 표시하지 않음')].join('');$('mainPanel').innerHTML='<h2>상품관리</h2><p class=\"empty\">'+ae(e.message)+'</p>';state('확인 필요')}
  }
  async function mallSuppliers(){const token=await accessToken();return renderMallSupplierAdmin({host:$('mainPanel'),summary:$('summaryCards'),token,card,state,escape:ae,format:fmt,adminBase});}
  function channelSettingsForm(x){
    const s=x.settings||{};const val=(v,d='')=>ae(v??d);const checked=v=>Number(v)===1?'checked':'';const selected=(a,b)=>String(a||'')===String(b)?'selected':'';
    return `<form class="channel-settings" data-channel-settings-form="${x.id}"><div class="design-grid"><div class="design-field"><strong>연결 채널</strong><input value="${val(x.display_name,'YouTube')}" disabled><small>${val(x.external_id)}</small></div><div class="design-field"><strong>역할</strong><select name="role"><option value="mall" ${selected(s.role||'mall','mall')}>에코디몰</option><option value="representative" ${selected(s.role,'representative')}>대표채널</option><option value="service" ${selected(s.role,'service')}>기타 서비스</option></select></div><div class="design-field"><strong>기본 게시채널</strong><label><input name="isDefault" type="checkbox" ${checked(s.is_default??1)}> 이 서비스의 기본 채널</label></div><div class="design-field"><strong>기본 공개범위</strong><select name="publishPrivacy"><option value="private" ${selected(s.publish_privacy||'private','private')}>비공개</option><option value="unlisted" ${selected(s.publish_privacy,'unlisted')}>일부공개</option><option value="public" ${selected(s.publish_privacy,'public')}>공개</option></select></div><div class="design-field"><strong>동영상 카테고리 ID</strong><input name="categoryId" value="${val(s.category_id,'22')}" maxlength="8"></div><div class="design-field"><strong>국가 / 기본언어</strong><input name="country" value="${val(s.country,'KR')}" maxlength="2"><input name="defaultLanguage" value="${val(s.default_language,'ko')}" maxlength="16"></div></div><div class="design-field"><strong>채널 설명</strong><textarea name="description" rows="5" maxlength="1000">${val(s.description)}</textarea></div><div class="design-field"><strong>검색 키워드</strong><textarea name="keywords" rows="2" maxlength="500">${val(s.keywords)}</textarea></div><div class="design-field"><strong>비구독자 대표영상 ID</strong><input name="unsubscribedTrailer" value="${val(s.unsubscribed_trailer)}" maxlength="32"></div><div class="actions"><button class="button primary" type="button" data-channel-save="local">설정 저장</button><button class="button" type="button" data-channel-save="youtube">저장 + YouTube 반영</button><a class="button" target="_blank" rel="noopener" href="https://studio.youtube.com/channel/${encodeURIComponent(x.external_id)}/editing/profile">이름·핸들·이미지 설정</a></div><p class="empty">이름·@핸들·프로필·배너 이미지는 YouTube 정책상 API에서 직접 변경하지 않습니다. 설명·키워드·국가·언어·대표영상은 재승인된 YouTube 관리 권한으로 동기화할 수 있습니다.</p><p class="empty">동기화 상태: ${val(s.sync_status,'local')}${s.last_sync_error?' · '+val(s.last_sync_error):''}</p></form>`;
  }
  // 그래도 Threads 앱이 열리면 돌아와서 쓸 수 있는 방법. 주소창에 붙여 넣은 주소는 앱으로 넘어가지 않는다.
  function showChannelConnectFallback(authorizationUrl){
    document.getElementById('channel-connect-fallback')?.remove();
    const box=document.createElement('div');box.id='channel-connect-fallback';box.className='trade-scope-box';box.setAttribute('role','status');
    const text=document.createElement('p');text.textContent='승인 화면 대신 Threads 앱이 열렸다면, 이 화면으로 돌아와 「승인 주소 복사」를 누르고 인터넷 앱(Chrome 등)의 주소창에 붙여 넣어 주세요. 주소는 10분 동안만 쓸 수 있습니다.';
    const copy=document.createElement('button');copy.type='button';copy.className='button primary';copy.textContent='승인 주소 복사';
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(authorizationUrl);copy.textContent='복사했습니다 · 주소창에 붙여 넣으세요'}catch{window.prompt('아래 주소를 복사해 주세요.',authorizationUrl)}};
    box.append(text,copy);
    const row=document.querySelector('[data-ccg="threads"]');if(row)row.after(box);else $('mainPanel')?.prepend(box);
  }
  async function startChannelConnect(provider,account={},existingPopup=null){
    const target=CHANNEL_TARGETS.get(provider);
    if(!target)throw new Error('지원하지 않는 채널입니다.');
    const path=CHANNEL_AUTH_PATHS[target.authAdapter]||'';
    if(!target.automationAdapter||!path)throw new Error(target.limitation||`${target.label} 연결은 플랫폼 어댑터 활성 후 사용할 수 있습니다.`);
    const accountHint=String(account.loginHint||account.providerAccountId||'').trim(),registryConnectionId=String(account.id||'').trim();
    const youtubeBrandAccountMode=provider==='youtube'&&account.youtubeBrandAccountMode===true;
    let popup=existingPopup||null;
    // THREADS-MOBILE-CONNECT-001: 휴대폰에서는 새 창을 열면 Threads 앱이 주소를 가로채 창이 사라진다. 지금 화면에서 그대로 승인한다.
    const sameTab=provider==='threads'&&/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    try{
      if(!popup&&!sameTab)popup=window.open('about:blank',CHANNEL_OAUTH_POPUP_NAME,'popup,width=560,height=760,resizable=yes,scrollbars=yes');
      if(popup){try{popup.document.title='EKODI 채널 인증';popup.document.body.innerHTML='<p style="font-family:system-ui,sans-serif;padding:24px">인증을 준비하고 있습니다.</p>';popup.opener=null}catch{}}
      // Mark the pre-opened same-origin popup before leaving for Google OAuth.
      // A same-tab fallback deliberately has no marker and must stay open on return.
      if(popup&&!popup.closed){try{popup.sessionStorage.setItem(CHANNEL_OAUTH_POPUP_MARKER,'pending')}catch{}}
      const d=await growth(path,{method:'POST',body:JSON.stringify({mode:'publish',returnUrl:location.origin+location.pathname,accountHint,registryConnectionId,youtubeBrandAccountMode})});
      if(!d.authorizationUrl)throw new Error('인증 주소를 받지 못했습니다.');
      state(`${target.label} 인증 진행 중`);
      if($('pageCopy'))$('pageCopy').textContent='이 승인은 최초 연결 또는 연결 복구 시에만 필요합니다. 완료 후에는 관리자 로그인만으로 계속 사용할 수 있습니다.';
      if(popup&&!popup.closed){popup.location.replace(d.authorizationUrl);try{popup.focus()}catch{};return}
      // 사이트관리 프레임 안에서는 Google·Meta 화면을 열 수 없으므로 바깥 창에서 연다.
      if(sameTab)showChannelConnectFallback(d.authorizationUrl);
      let outer=window;try{if(window.top!==window.self&&window.top.location.origin===location.origin)outer=window.top}catch{}
      outer.location.assign(d.authorizationUrl);
    }catch(error){
      try{if(popup&&!popup.closed)popup.close()}catch{}
      throw error;
    }
  }
  async function channel(){
    // Preserve the explicit Brand Account selection across read-only ledger refreshes.
    // Do not persist Google account hints or consent state in local storage.
    const previousBrandSelection=service==='mall'&&Boolean(document.querySelector('#mallSocialYoutubeConnectForm [name="youtubeBrandAccountMode"]')?.checked||document.querySelector('#channelAccountForm [name="youtubeBrandAccountMode"]')?.checked);
    try{
      await exchangeCentralToken();const token=await accessToken();if(!token)return loginPanel('채널 연결에는 운영공간 로그인이 필요합니다.');state('채널 운영상태 확인 중');
      const growthControlPromise=service==='mall'?mallGrowthControl().catch(()=>({policy:{}})):Promise.resolve({policy:{}});
      // A child service must not read its parent tenant's campaign summary.
      const growthOverviewPromise=service&&service!=='mall'?Promise.resolve(null):growth('/v1/growth-os/overview').catch(()=>null);
      const [h,connectionData,automation,jobsData,growthControl,accountSummary,channelRegistry,growthOverview,autopostData]=await Promise.all([growth('/health'),growth('/v1/connections'),automationApi('/v1/automation'),automationApi('/v1/jobs'),growthControlPromise,externalAccountApi('/summary?workspace='+encodeURIComponent(canonicalSubjectKey())).catch(()=>({accounts:[],stats:{}})),automationApi('/v1/channels').catch(()=>({channels:[],sites:[],unavailable:true})),growthOverviewPromise,service?Promise.resolve(null):automationApi('/v1/contents').catch(()=>({contents:[],unavailable:true}))]);
      const registryChannels=new Map((channelRegistry.channels||[]).map(c=>[String(c.id),c]));
      const registeredAccounts=registeredChannelAccounts(accountSummary),registryIds=new Set(registeredAccounts.map(a=>String(a.id))),allConnections=connectionData.connections||[],connections=(service&&service!=='mall')?allConnections.filter(x=>registryIds.has(String(x.metadata?.registryConnectionId||''))):allConnections,allPublishChannels=(automation.channels||[]).map(c=>({...c,external_id:c.external_id||c.external_account_id||'',siteBindings:registryChannels.get(String(c.id))?.siteBindings||[]})),publishChannels=(service&&service!=='mall')?allPublishChannels.filter(c=>connections.some(x=>String(x.provider)===String(c.provider)&&String(x.external_id)===String(c.external_account_id))):allPublishChannels,visibleChannelIds=new Set(publishChannels.map(c=>String(c.id))),allJobs=jobsData.jobs||[],jobs=(service&&service!=='mall')?allJobs.filter(j=>visibleChannelIds.has(String(j.channel_id))):allJobs,policy=automation.policy||{},growthPolicy=growthControl.policy||{};
      const platform=h.platform||{},activeConnections=connections.filter(x=>x.status==='active');
      const channelFor=x=>publishChannels.find(c=>String(c.provider)===String(x.provider)&&String(c.external_account_id)===String(x.external_id));
      const activePublish=publishChannels.filter(c=>c.status==='active'&&(c.config?.autoPublishEnabled!==false));
      const since=Date.now()-86400000,published24=jobs.filter(j=>j.status==='published'&&Date.parse(j.published_at||0)>=since).length,attention=jobs.filter(j=>['failed','retrying','credentials_required'].includes(j.status)).length;
      $('summaryCards').innerHTML=[card('연결 채널',String(activeConnections.length),'OAuth 연결 기준'),card('자동게시 ON',String(activePublish.length),'게시 엔진 기준'),card('24시간 게시',String(published24),'성공 원장'),card('확인 필요',String(attention),'실패·재시도·인증')].join('');
      if(service==='mall')$('summaryCards').innerHTML='';
      const allowed=new Set(Array.isArray(policy.allowedProviders)?policy.allowedProviders:[]),quiet=policy.quietHours||{};
      const policyTargets=(CHANNEL_CATALOG||[]).filter(target=>target.automationAdapter);
      const providerCheck=(id,label)=>`<label><input type="checkbox" name="provider:${id}" ${allowed.has(id)?'checked':''}> ${label}</label>`;
      const policyForm=`<form id="channelPolicyForm" class="trade-form"><h2>자동게시 공통 정책</h2><div class="design-grid"><div class="design-field"><strong>운영 모드</strong><select name="mode"><option value="review" ${policy.mode==='review'?'selected':''}>검토 후 게시</option><option value="assisted" ${policy.mode==='assisted'?'selected':''}>보조 자동화</option><option value="autonomous" ${policy.mode==='autonomous'?'selected':''}>자율 게시</option></select></div><div class="design-field"><strong>운영공간 일일 총 한도</strong><input name="maxDailyPosts" type="number" min="1" max="100" value="${Number(policy.maxDailyPosts||3)}"></div><div class="design-field"><strong>자동게시 허용 시간</strong><input name="start" type="time" value="${ae(quiet.start||'08:00')}"><input name="end" type="time" value="${ae(quiet.end||'22:00')}"><small>${ae(quiet.timezone||'Asia/Seoul')}</small></div><div class="design-field"><strong>허용 채널</strong>${policyTargets.map(target=>providerCheck(target.id,target.label)).join('')}</div></div><div class="actions"><button class="button primary" type="submit">공통 정책 저장</button>${policy.source==='saved'&&service!=='mall'?'<button class="button" type="button" id="channelPolicyReset">기본값으로 되돌리기</button>':''}</div></form>`;
      const aiChannels=Array.isArray(growthPolicy.channels)?growthPolicy.channels:[];
      const aiForm=aiChannels.length?`<form id="channelAiForm" class="trade-form"><h2>AI 성과기반 배분</h2><p class="empty">정산수익·전환품질·실패율을 학습하되, 아래에서 허용한 채널만 자동배분 대상으로 사용합니다.</p><div class="service-list">${aiChannels.map(x=>`<label class="service-row"><div><strong>${ae(x.label||x.id)}</strong><p>일일 ${Number(x.maxPostsPerDay||0)}회 · 최소 ${Number(x.minHoursBetweenPosts||0)}시간 간격</p></div><input type="checkbox" name="ai:${ae(x.id)}" ${x.enabled?'checked':''}></label>`).join('')}</div><div class="actions"><button class="button primary" type="submit">AI 배분 설정 저장</button></div></form>`:'';
      const readyForProvider=provider=>Boolean(platform[CHANNEL_PROVIDERS[provider]?.healthKey]);

      const platformMark=id=>({youtube:'YT',instagram:'IG',facebook:'f',threads:'@',naver_blog:'N',tiktok:'TT',kakao_channel:'K'}[id]||String(id||'?').slice(0,2).toUpperCase());
      const accountFor=provider=>registeredAccounts.find(a=>channelProviderFromRegistry(a)===provider);
      const connectionFor=provider=>connections.find(x=>String(x.provider)===String(provider)&&x.status==='active')||connections.find(x=>String(x.provider)===String(provider));
      const channelByProvider=provider=>publishChannels.find(c=>String(c.provider)===String(provider));
      const catalogRows=(CHANNEL_CATALOG||[]).map(target=>{
        const configured=Boolean(platform[target.healthKey]),formats=(target.formats||[]).map(format=>format.label).join(' · '),account=accountFor(target.id),connection=connectionFor(target.id),pc=connection?channelFor(connection):channelByProvider(target.id),autoOn=Boolean(pc&&pc.status==='active'&&pc.config?.autoPublishEnabled!==false),last=jobs.find(j=>String(j.provider)===String(target.id));
        const stateLabel=connection?.status==='active'?'연결됨':account?.status==='active'?'계정 등록됨 · OAuth 확인 필요':target.automationAdapter?(configured?'연결 가능':'플랫폼 설정 필요'):target.id==='naver_blog'?'공식 공유 방식':target.automaticPublishing?'어댑터 준비 필요':'연결관리';
        const live=connection?.status==='active';
        const action=target.automationAdapter&&account?(connection?.status==='active'?`<span class='tag live'>연결 유지</span>`:`<button class='button ${configured?'primary':''}' type='button' data-account-auth='${ae(account.id)}' data-provider='${ae(target.id)}' ${configured?'':'disabled'}>${['reconnect_required','revoked','error'].includes(account.status)?'재연결':'연결'}${configured?'':' · 설정 대기'}</button>`):`<button class='button ${target.id==='youtube'&&configured?'primary':''}' type='button' data-channel-quick='${ae(target.id)}' ${target.automationAdapter&&!configured?'disabled':''}>${target.automationAdapter?(configured?'계정 추가':'설정 필요'):'관리'}</button>`;
        return `<tr><td><div class='channel-platform'><span class='channel-platform-mark'>${ae(platformMark(target.id))}</span><div><strong>${ae(target.label)}</strong><small>${ae(formats||'연결')}</small></div></div></td><td><span class='tag ${live?'live':'warn'}'>${ae(stateLabel)}</span></td><td><span class='channel-auto-state ${autoOn?'on':''}'><span class='channel-auto-dot'></span>${autoOn?'켜짐':'꺼짐'}</span></td><td>${last?ae(last.status):'-'}${last?.published_at?`<br><small>${ae(new Date(last.published_at).toLocaleString('ko-KR'))}</small>`:''}</td><td><div class='channel-action'>${action}</div></td></tr>`;
      }).join('');
      const catalogPanel=`<section id='channel-overview' class='channel-primary-card'><h2>추가로 연결할 수 있는 채널</h2><p>지원 채널 · 게시형식, 연결 상태, 자동게시 여부, 최근 게시와 필요한 조치를 한 표에서 확인합니다.</p><div class='channel-table-wrap'><table class='channel-table'><thead><tr><th>채널</th><th>연결 상태</th><th>자동게시</th><th>최근 게시</th><th>작업</th></tr></thead><tbody>${catalogRows}</tbody></table></div></section>`;
      const targetOptions=(CHANNEL_CATALOG||[]).map(target=>`<option value='${ae(target.id)}'>${ae(target.label)} — ${ae((target.formats||[]).map(format=>format.label).join(' · '))}</option>`).join('');
      const accountForm=`<form id='channelAccountForm' class='trade-form'><h2>게시채널 계정 추가</h2><p class='empty'>채널을 선택하고 계정 식별자만 등록합니다. 비밀번호나 OAuth 토큰은 저장하지 않습니다.</p><div class='design-grid'><div class='design-field'><strong>채널</strong><select name='provider'>${targetOptions}</select></div><div class='design-field'><strong>계정 아이디 / 이메일</strong><input name='account' required maxlength='240' placeholder='채널의 계정 ID 또는 이메일'></div><div class='design-field'><strong>표시 이름</strong><input name='displayName' maxlength='160' placeholder='선택 입력'></div><div class='design-field'><label><input name='youtubeBrandAccountMode' type='checkbox'> YouTube 브랜드 채널로 인증 (이메일 대신 승인된 채널 ID 확인)</label></div></div><div class='actions'><button class='button primary' type='submit'>계정 등록</button></div></form>`;
      const oauthLinkedForAccount=account=>connections.some(x=>{if(x.status!=='active'||x.provider!==channelProviderFromRegistry(account))return false;const registryId=String(account.id||'');const linked=account.metadata?.oauth?.connectionIds||[];return Boolean(registryId&&String(x.metadata?.registryConnectionId||'')===registryId)||linked.some(id=>String(id)===String(x.id));});
      const accountRows=registeredAccounts.map(a=>{const provider=channelProviderFromRegistry(a),target=CHANNEL_TARGETS.get(provider),ready=Boolean(target?.automationAdapter&&CHANNEL_AUTH_PATHS[target.authAdapter]&&platform[target.healthKey]),label=target?.label||provider,oauthVerified=oauthLinkedForAccount(a),apiBlocked=provider==='youtube'&&!oauthVerified?youtubeDataApiDisabledProject(a.lastError):null,status=apiBlocked?'이전 YouTube API 오류 · 상태 확인 필요':target?.automationAdapter?(oauthVerified?'OAuth 연결 확인됨':a.status==='active'?'계정 등록됨 · OAuth 확인 필요':accountStatusLabel(a.status)):accountStatusLabel(a.status),inactiveLabel=target?.id==='naver_blog'?'공식 공유 방식':target?.automaticPublishing?'어댑터 준비 필요':'연결관리',needsReconnect=['reconnect_required','revoked','error'].includes(a.status);return `<div class='service-row'><div><strong>${ae(a.displayName||a.providerAccountId||label)}</strong><p>${ae(label)} · ${ae(a.loginHint||a.providerAccountId||'식별자 미입력')} · ${ae((target?.formats||[]).map(format=>format.label).join(' · '))}</p>${a.lastError?`<p>최근 오류: ${ae(apiBlocked?'과거 YouTube API 접근 오류가 남아 있습니다. 이 기록만으로 현재 사용 설정 상태를 단정할 수 없습니다. Google Cloud 상태와 OAuth 연결을 확인하세요.':a.lastError)}</p>`:''}</div><div class='actions'><span class='tag ${target?.automationAdapter?(oauthVerified?'live':'warn'):(a.status==='active'?'live':'warn')}'>${ae(status)}</span>${apiBlocked?`<a class='button' href='${ae(youtubeDataApiCloudUrl(a.lastError))}' target='_blank' rel='noopener noreferrer' >Google API 현재 상태 보기</a>`:''}${target?.automationAdapter?(oauthVerified?`<span class='tag live'>관리자 로그인으로 사용</span>`:`<button class='button ${ready?'primary':''}' type='button' data-account-auth='${ae(a.id)}' data-provider='${ae(provider)}' ${ready?'':'disabled'}>${apiBlocked?'연결 상태 확인 후 재시도':needsReconnect?'재연결':'최초 연결'}${ready?'':' · 플랫폼 설정 대기'}</button>`):`<span class='tag warn'>${ae(inactiveLabel)}</span>`}<button class='button' type='button' data-account-edit='${ae(a.id)}'>수정</button><button class='button' type='button' data-account-delete='${ae(a.id)}'>삭제</button></div></div>`}).join('');
      const localChannelSiteId=channelSiteId();
      const connectionRows=connections.map(x=>{
        const pc=channelFor(x),cfg=pc?.config||{},enabled=Boolean(pc&&pc.status==='active'&&cfg.autoPublishEnabled!==false),max=Number(cfg.maxPostsPerDay||0),gap=Number(cfg.minHoursBetweenPosts||0),attempts=Number(cfg.maxAttempts||5),last=pc?jobs.find(j=>Number(j.channel_id)===Number(pc.id)):null;
        const siteBinding=(pc?.siteBindings||[]).find(binding=>String(binding.service_id||binding.serviceId)===localChannelSiteId)||null;
        const siteEnabled=Boolean(siteBinding?.enabled??siteBinding);
        const siteDefault=Boolean(siteBinding?.isDefault??siteBinding?.is_default);
        const autoArchive=Boolean(siteBinding?.autoArchive??siteBinding?.auto_archive);
        const siteControls=pc&&localChannelSiteId&&!channelRegistry.unavailable?`<div class="design-field"><strong>사이트 연결</strong><label><input name="siteEnabled" type="checkbox" ${siteEnabled?'checked':''}> 이 사이트의 게시채널로 사용</label><small>최고관리자 채널센터와 동일 원장</small></div><div class="design-field"><strong>기본 게시채널</strong><label><input name="siteDefault" type="checkbox" ${siteDefault?'checked':''}> 이 사이트의 기본채널</label></div><div class="design-field"><strong>게시 후 사이트 등록</strong><label><input name="autoArchive" type="checkbox" ${autoArchive?'checked':''}> 지난행사에 자동등록</label><small>행사 영상 게시 후 사이트 아카이브 연결</small></div>`:'';
        return `<section class="trade-scope-box"><div class="service-row"><div><strong>${ae(x.display_name||x.provider)}</strong><p>${ae(x.provider)} · ${ae(x.metadata?.authorizedEmail||'OAuth 인증 계정')} · ${ae(x.external_id||'')}</p><p>${pc?`게시상태 ${ae(pc.status)}${last?` · 최근작업 ${ae(last.status)}`:''}`:'게시 원장 동기화 대기'}</p></div><span class="tag ${x.status==='active'?'live':'warn'}">${ae(x.status)}</span></div>${pc?`<form data-channel-control="${pc.id}" class="trade-form"><div class="design-grid"><div class="design-field"><strong>자동 게시</strong><label><input name="autoPublishEnabled" type="checkbox" ${enabled?'checked':''}> 이 채널 자동게시 사용</label></div><div class="design-field"><strong>채널별 일일 한도</strong><input name="maxPostsPerDay" type="number" min="0" max="100" value="${max}"><small>0이면 공통 한도만 적용</small></div><div class="design-field"><strong>최소 게시 간격</strong><input name="minHoursBetweenPosts" type="number" min="0" max="168" step="1" value="${gap}"><small>시간 단위</small></div><div class="design-field"><strong>재시도 횟수</strong><input name="maxAttempts" type="number" min="1" max="20" value="${attempts}"></div><div class="design-field"><strong>채널 게시 시작</strong><input name="publishWindowStart" type="time" value="${ae(cfg.publishWindowStart||'08:00')}"></div><div class="design-field"><strong>채널 게시 종료</strong><input name="publishWindowEnd" type="time" value="${ae(cfg.publishWindowEnd||'22:00')}"></div>${siteControls}</div><p class="empty">최근 오류: ${ae(pc.last_error||last?.last_error||'없음')}</p><div class="actions"><button class="button primary" type="submit">채널 · 사이트 설정 저장</button>${x.status==='active'?`<button class="button" type="button" data-channel-disconnect="${x.id}">연결 해제</button>`:''}</div></form>`:''}${x.provider==='youtube'&&x.status==='active'?channelSettingsForm(x):''}</section>`;
      }).join('');
      const orphanRows=publishChannels.filter(c=>!connections.some(x=>String(x.provider)===String(c.provider)&&String(x.external_id)===String(c.external_account_id))).map(c=>`<div class="service-row"><div><strong>${ae(c.display_name||c.provider)}</strong><p>${ae(c.provider)} · ${ae(c.external_account_id||'')} · OAuth 연결 확인 필요</p></div><span class="tag warn">${ae(c.status)}</span></div>`).join('');
      const jobRows=(autopostData?jobs.filter(j=>j.status!=='published'):jobs).slice(0,24).map(j=>`<tr><td>${ae(j.provider||'-')}</td><td>${ae(j.display_name||'-')}</td><td><span class="tag ${j.status==='published'?'live':['failed','credentials_required'].includes(j.status)?'warn':''}">${ae(j.status)}</span></td><td>${j.scheduled_at?new Date(j.scheduled_at).toLocaleString('ko-KR'):'-'}</td><td>${j.published_at?new Date(j.published_at).toLocaleString('ko-KR'):'-'}</td><td>${ae(j.last_error||'-')}</td><td>${['failed','credentials_required'].includes(j.status)?`<button class="button" type="button" data-job-action="retry" data-job-id="${j.id}">재시도</button>`:['scheduled','queued','retrying'].includes(j.status)?`<button class="button" type="button" data-job-action="cancel" data-job-id="${j.id}">취소</button>`:''}</td></tr>`).join('');
      const youtubeAccount=registeredAccounts.find(a=>channelProviderFromRegistry(a)==='youtube'),youtubeConnected=connections.some(x=>x.provider==='youtube'&&x.status==='active');const accountSection=youtubeConnected?`<details id='channel-account-section' class='channel-detail-section'><summary>외부 채널 연결 관리</summary><p>YouTube 연결은 유지됩니다. 새 채널을 추가하거나 연결 복구가 필요한 경우에만 이 영역을 사용합니다.</p>${accountForm}<div class='channel-account-list'>${accountRows||'<div class="channel-empty">등록된 게시계정이 없습니다.</div>'}</div></details>`:`<section id='channel-account-section' class='channel-detail-section'><h2>채널 계정 추가 · 연결</h2><p>처음 한 번만 외부 채널 승인을 완료하면 이후에는 관리자 로그인으로 관리합니다.</p>${accountForm}<div class='channel-account-list'>${accountRows||'<div class="channel-empty">등록된 게시계정이 없습니다. 위에서 계정을 먼저 추가하세요.</div>'}</div></section>`;
      const connectedPilotChannels=activePublish.filter(c=>['facebook','instagram','threads'].includes(c.provider)&&activeConnections.some(x=>x.provider===c.provider&&String(x.external_id)===String(c.external_account_id)));
      const mallTestOptions=connectedPilotChannels.map(c=>`<option value="${Number(c.id)}">${ae(c.display_name||c.provider)}</option>`).join('');
      const mallTestForm=service==='mall'?`<details class="mall-social-test" id="channel-test" aria-labelledby="mallTestHeading"><summary>3. 시험 게시 · 연결 후 사용</summary><h2 id="mallTestHeading">3. 시험 게시 · 실제 SNS 발행</h2><p>채널 연결 및 정책 저장 후 게시물 1건을 실제 SNS에 시험 발행합니다. 광고·제휴 고지를 검토하고 직접 확인을 눌러야 진행됩니다.</p>${mallTestOptions?`<form id="mallSocialTestForm"><label>게시할 채널<select name="channelId" required>${mallTestOptions}</select></label><label>게시물 제목<input name="title" required maxlength="100" value="에코디몰 상품 선택 가이드"></label><label class="wide">게시 문구<textarea name="caption" maxlength="1800" required>쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.\n\n에코디몰에서 필요한 상품을 비교해 보세요.</textarea></label><label>게시할 이미지 HTTPS URL<input name="assetUrl" type="url" required placeholder="https://.../photo.jpg" pattern="https://.*"></label><label>연결할 쇼핑몰 주소<input name="linkUrl" type="url" required value="https://ekodi.kr/ekodimall"></label><button class="button primary" type="submit">시험 게시 요청 (실제 공개)</button><div class="mall-social-test-output" id="mallSocialTestResult" role="status" aria-live="polite"></div></form>`:`<div class="mall-social-blocked">Facebook, Instagram, Threads 중 OAuth 인증 및 채널 자동게시 설정을 완료하면 이 자리에서 시험 게시할 수 있습니다. YouTube는 실제 영상 URL이 필요하므로 별도 업로드를 사용합니다.</div>`}</details>`:'';
      // CHANNEL-CONNECT-GUIDE-001: 단위 사이트는 연결 안내 하나로 시작한다. 하위 서비스는 계정 등록부 기준으로만 연결되므로 예전 화면을 유지한다.
      if(channelOAuthNotice)connectGuideNotice=channelOAuthNotice;
      const connectGuide=service?null:channelConnectGuideModel({platform,connections,accounts:registeredAccounts.map(a=>({...a,channel:channelProviderFromRegistry(a)})),publishChannels,oauthNotice:connectGuideNotice,expected:EXPECTED_YOUTUBE_CHANNELS[canonicalSubjectKey()]||null});
      const connectGuideMessage=connectGuideNotice?.status==='success'?(channelOAuthConfirmed(connectGuideNotice,connections)?'연결했습니다. 채널 정보와 게시 설정을 자동으로 저장했습니다.':'승인은 끝났지만 연결이 아직 확인되지 않습니다. 잠시 후 화면을 새로 고쳐 주세요.'):'';
      $('pageTitle').textContent=service==='mall'?'SNS 통합 설정':'채널센터';
      $('breadcrumb').textContent=service==='mall'?'에코디몰 관리자 / 채널센터':workspaceLabel()+' 관리자 / 채널센터';
      $('mainPanel').classList.add('channel-shell-panel');
      $('mainPanel').innerHTML=`<div class='channel-workbench'>${channelStatusBoardHtml({rows:channelStatusRows({publishChannels,jobs}),siteLabel:workspaceLabel(),siteKey:canonicalSubjectKey()})}${tenantAutomationOverviewHtml(tenantAutomationOverviewModel({connections,publishChannels,jobs,connectionsLoaded:Array.isArray(connectionData.connections),publishingLoaded:Array.isArray(automation.channels),jobsLoaded:Array.isArray(jobsData.jobs),policy,growthOverview,ownedAutopostStatus:h?.ownedTenantAutopost||null,subjectKey:canonicalSubjectKey(),service:service||'',adminBase}))}${service==='mall'?renderMallSocialSetup({platform,connections,registeredAccounts:registeredAccounts.map(a=>({...a,provider:channelProviderFromRegistry(a)})),channels:publishChannels,jobs,policy,oauthNotice:channelOAuthNotice}):''}${service==='mall'?'':`<p class='empty'>${ae(workspaceLabel())} 전용 채널센터입니다. 이 화면과 EKODI 최고관리자의 사이트별 채널센터는 같은 연결·게시 원장을 사용하므로 어느 쪽에서 등록·수정해도 동일하게 반영됩니다.</p>`}<div class='channel-main-grid ${service==='mall'?'mall-simple-grid':''}'><div class='channel-main-column'>${service==='mall'?`<details class='channel-detail-section'><summary>전체 채널 목록 · 확장 보기</summary>${catalogPanel}</details>`:connectGuide?channelConnectGuideHtml(connectGuide,{message:connectGuideMessage}):catalogPanel}${service==='mall'?`<details id='channel-policy' class='channel-detail-section mall-social-open-policy'><summary>2. 발행 정책 · 연결 후 설정</summary>${policyForm}</details>`:`${autopostData?autopostManageHtml({contents:autopostData.contents||[],plan:autopostData.plan||[],loaded:!autopostData.unavailable,policy,channelReady:activePublish.length>0}):''}<details id='channel-policy' class='channel-detail-section'><summary>자동게시 공통 정책</summary>${policyForm}</details>`}${mallTestForm}${service==='mall'?`<details id='mall-sns-advanced' class='channel-detail-section'><summary>계정·채널 상세 관리 (고급)</summary>${accountSection}</details>`:connectGuide?`<div id='channel-account-section'><details class='channel-detail-section'><summary>등록된 계정 직접 관리</summary>${accountForm}<div class='channel-account-list'>${accountRows||'<div class="channel-empty">등록된 게시계정이 없습니다.</div>'}</div></details></div>`:accountSection}${aiForm?`<details id='channel-ai' class='channel-detail-section'><summary>AI 성과기반 배분</summary>${aiForm}</details>`:''}<details id='channel-connections' class='channel-detail-section'><summary>실제 연결 채널 · 세부 운영설정</summary><div class='service-list'>${connectionRows||'<div class="channel-empty">인증 완료된 채널이 없습니다.</div>'}${orphanRows}</div></details>${autopostData?autopostManageHtml({contents:autopostData.contents||[],loaded:!autopostData.unavailable,view:'history'}):''}<details id='channel-jobs' class='channel-detail-section'><summary>최근 게시 작업</summary>${autopostData?'<h2>예약·실패·취소 작업</h2>':''}${jobRows?`<div class='table-wrap'><table><thead><tr><th>채널</th><th>계정</th><th>상태</th><th>예약</th><th>게시</th><th>오류</th><th>조치</th></tr></thead><tbody>${jobRows}</tbody></table></div>`:'<div class="channel-empty">게시 작업 기록이 없습니다.</div>'}</details></div></div></div>`;

      bindTenantAutomationOverview($('tenantAutoOverview'));
      if(autopostData)bindAutopostManage($('channel-autopost'),{api:automationApi,contents:autopostData.contents||[],plan:autopostData.plan||[],onChanged:()=>channel()});
      if(connectGuide)bindChannelConnectGuide($('channel-connect-guide'),{model:connectGuide,siteLabel:workspaceLabel(),href:location.origin+location.pathname,refresh:()=>channel(),
        connect:provider=>{connectGuideNotice=null;return startChannelConnect(provider,{})},
        register:async(id,accountId)=>{const map=registryProvider(id);try{await externalAccountApi('/accounts',{method:'POST',body:JSON.stringify({workspaceSlug:canonicalSubjectKey(),provider:map.provider,serviceKey:map.serviceKey,providerAccountId:accountId,loginHint:'',displayName:accountId,connectionMode:'official_handoff',capabilities:[id==='naver_blog'?'channel.share':'channel.manage'],authorityRef:channelRegistryAuthority()})})}catch(error){if(error.code!=='account_already_registered')throw error}}});
      const policyReset=$('channelPolicyReset');if(policyReset)policyReset.onclick=async()=>{if(!window.confirm('저장한 자동게시 정책을 지우고 이 사이트 기본값으로 되돌릴까요?'))return;policyReset.disabled=true;try{state('기본값으로 되돌리는 중');await automationApi('/v1/policy',{method:'DELETE'});await channel()}catch(e){policyReset.disabled=false;state('저장 확인 필요');$('pageCopy').textContent=e.message}};
      bindChannelStatusBoard(document.querySelector('.csb'),{api:(site,path,opts)=>automationApi(path,opts),onChanged:()=>channel(),onDeleted:async id=>{const pc=publishChannels.find(c=>String(c.id)===String(id)),link=pc&&connections.find(x=>String(x.provider)===String(pc.provider)&&String(x.external_id)===String(pc.external_account_id)),registryId=String(link?.metadata?.registryConnectionId||'');if(registryId)await externalAccountApi('/accounts/'+encodeURIComponent(registryId),{method:'DELETE'}).catch(()=>{})}});
      // CHANNEL-CENTER-TABS-001: 채널관리를 탭(한눈에 보기·링크 확인·채널 연결·자동게시 설정·게시 기록·검색·홍보)으로 나눠 한눈에.
      if(service!=='mall'){const linkRows=channelLinkCheckRows({connections,publishChannels,jobs});mountChannelCenterTabs(document.querySelector('.channel-workbench'),{linkHtml:channelLinkCheckHtml({rows:linkRows,siteLabel:workspaceLabel()}),problems:linkRows.filter(r=>!r.ok).length,liveSrc:SITE_LIVE_DELIVERY_PATHS[canonicalSubjectKey()]||''});}
      // Keep the quick and advanced forms in sync. A manual connection check
      // must not silently turn a selected Brand Account flow back into email matching.
      const brandModeInputs=[...document.querySelectorAll('#mallSocialYoutubeConnectForm [name="youtubeBrandAccountMode"],#channelAccountForm [name="youtubeBrandAccountMode"]')];
      brandModeInputs.forEach(box=>{
        box.checked=Boolean(previousBrandSelection);
        box.addEventListener('change',()=>brandModeInputs.forEach(other=>{if(other!==box)other.checked=box.checked}));
      });
      const pilotForm=$('mallSocialTestForm');
      if(pilotForm)pilotForm.addEventListener('submit',async event=>{
        event.preventDefault();
        const output=$('mallSocialTestResult');
        const fd=new FormData(pilotForm),channelId=Number(fd.get('channelId'));
        const assetUrl=String(fd.get('assetUrl')||'').trim(),linkUrl=String(fd.get('linkUrl')||'').trim();
        if(!connectedPilotChannels.some(c=>Number(c.id)===channelId)){if(output)output.textContent='선택한 SNS의 OAuth 연결 상태를 다시 확인하세요.';return}
        if(![assetUrl,linkUrl].every(value=>{try{return new URL(value).protocol==='https:'}catch{return false}})){if(output)output.textContent='이미지와 링크 주소는 HTTPS여야 합니다.';return}
        if(!window.confirm('선택한 SNS에 시험 게시물이 실제 공개될 수 있습니다. 지금 게시 요청을 진행할까요?'))return;
        const button=pilotForm.querySelector('button[type=submit]');if(button)button.disabled=true;
        if(output)output.textContent='SNS 시험 게시를 접수하고 있습니다…';
        try{
          const result=await automationApi('/v1/publish',{method:'POST',body:JSON.stringify({channelIds:[channelId],scheduledAt:new Date().toISOString(),requestedBy:'human',content:{title:String(fd.get('title')||'').trim(),caption:String(fd.get('caption')||'').trim(),assetUrl,linkUrl,contentType:'social_post',source:'human'}})});
          if(output)output.textContent='접수됨: '+(result.jobs||[]).map(job=>'#'+job.id+' '+job.status).join(', ')+'. 실제 발행 성공 여부는 아래 최근 게시 작업에서 확인하세요.';
          state('시험 게시 접수');
        }catch(error){if(output)output.textContent='시험 게시 실패: '+String(error?.message||error);state('시험 게시 확인 필요')}
        finally{if(button)button.disabled=false}
      });
      const accountEl=$('channelAccountForm');if(accountEl)accountEl.onsubmit=async e=>{e.preventDefault();const fd=new FormData(accountEl),provider=String(fd.get('provider')||''),account=String(fd.get('account')||'').trim(),displayName=String(fd.get('displayName')||'').trim(),target=CHANNEL_TARGETS.get(provider),map=registryProvider(provider);let oauthPopup=null;try{if(provider==='youtube'&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(account))throw new Error('YouTube는 인증할 Google 이메일을 입력해 주세요.');const alreadyActive=registeredAccounts.find(a=>channelProviderFromRegistry(a)===provider&&a.status==='active'&&String(a.providerAccountId||a.loginHint||'').trim().toLowerCase()===account.toLowerCase());if(alreadyActive&&oauthLinkedForAccount(alreadyActive)){state('연결 유지');if($('pageCopy'))$('pageCopy').textContent='이미 연결된 계정입니다. 추가 OAuth 승인 없이 관리자 로그인으로 계속 사용합니다.';await channel();return}if(provider==='youtube'&&target?.automationAdapter&&platform[target.healthKey])oauthPopup=window.open('about:blank',CHANNEL_OAUTH_POPUP_NAME,'popup,width=560,height=760,resizable=yes,scrollbars=yes');if(oauthPopup){try{oauthPopup.document.title='EKODI YouTube 인증';oauthPopup.document.body.innerHTML='<p style="font-family:system-ui,sans-serif;padding:24px">YouTube 계정 등록 후 Google 인증을 시작합니다.</p>';oauthPopup.opener=null}catch{}}state('계정 등록 중');const capabilities=target?.automationAdapter?['channel.publish']:provider==='naver_blog'?['channel.share']:['channel.manage'];let registered=null;try{registered=await externalAccountApi('/accounts',{method:'POST',body:JSON.stringify({workspaceSlug:canonicalSubjectKey(),provider:map.provider,serviceKey:map.serviceKey,providerAccountId:account,loginHint:provider==='youtube'?account:'',displayName:displayName||account,connectionMode:map.connectionMode,capabilities,authorityRef:channelRegistryAuthority()})})}catch(error){if(error.code!=='account_already_registered')throw error;const summary=await externalAccountApi('/summary?workspace='+encodeURIComponent(canonicalSubjectKey()));const existing=registeredChannelAccounts(summary).find(a=>channelProviderFromRegistry(a)===provider&&String(a.providerAccountId||a.loginHint||'').trim().toLowerCase()===account.toLowerCase());if(!existing)throw error;registered={id:existing.id,status:existing.status,existing:true}}if(provider==='youtube'&&registered?.status==='active'&&oauthLinkedForAccount({...registered,provider:map.provider,serviceKey:map.serviceKey,loginHint:account})){try{if(oauthPopup&&!oauthPopup.closed)oauthPopup.close()}catch{}state('연결 유지');if($('pageCopy'))$('pageCopy').textContent='이미 연결된 YouTube 계정입니다. 추가 OAuth 승인 없이 관리자 로그인으로 계속 사용합니다.';await channel();return}if(provider==='youtube'&&target?.automationAdapter&&platform[target.healthKey]){state(registered?.existing?'YouTube 재연결 준비':'YouTube 계정 등록 완료 · 최초 연결 준비');await startChannelConnect(provider,{id:registered.id,loginHint:account,providerAccountId:account,displayName:displayName||account,status:registered.status,youtubeBrandAccountMode:fd.get('youtubeBrandAccountMode')==='on'},oauthPopup);return}try{if(oauthPopup&&!oauthPopup.closed)oauthPopup.close()}catch{}await channel()}catch(e){try{if(oauthPopup&&!oauthPopup.closed)oauthPopup.close()}catch{}state('계정 등록 확인 필요');$('pageCopy').textContent=e.message}};
      const youtubeQuick=$('mallSocialYoutubeConnectForm');
      if(youtubeQuick)youtubeQuick.onsubmit=e=>{
        e.preventDefault();
        const email=String(new FormData(youtubeQuick).get('email')||'').trim();
        const target=accountEl?.querySelector('[name="provider"]'),field=accountEl?.querySelector('[name="account"]');
        const note=$('mallSocialYoutubeMessage');
        if(!accountEl||!target||!field||!email){if(note)note.textContent='계정 연결 입력란을 불러올 수 없습니다. 새로고침 후 다시 시도하세요.';return}
        target.value='youtube';field.value=email;
        const brand=accountEl.querySelector('[name="youtubeBrandAccountMode"]');if(brand)brand.checked=new FormData(youtubeQuick).get('youtubeBrandAccountMode')==='on';
        const name=accountEl.querySelector('[name="displayName"]');if(name&&!name.value.trim())name.value=email;
        if(note)note.textContent='Google OAuth 연결을 준비합니다…';
        accountEl.requestSubmit();
      };
      const refreshConnection=$('mallSocialVerifyConnection');if(refreshConnection)refreshConnection.onclick=async()=>{refreshConnection.disabled=true;try{await channel()}finally{refreshConnection.disabled=false}};
      document.querySelectorAll('[data-account-auth]').forEach(btn=>btn.onclick=async()=>{try{const account=registeredAccounts.find(a=>String(a.id)===String(btn.dataset.accountAuth));if(!account)throw new Error('등록 계정을 찾을 수 없습니다.');state(`${CHANNEL_PROVIDERS[btn.dataset.provider]?.label||btn.dataset.provider} 인증 준비`);await startChannelConnect(btn.dataset.provider,{...account,youtubeBrandAccountMode:btn.dataset.provider==='youtube'&&Boolean(brandModeInputs.some(box=>box.checked))})}catch(e){state('인증 확인 필요');$('pageCopy').textContent=e.message}});
      document.querySelectorAll('[data-account-edit]').forEach(btn=>btn.onclick=()=>{const account=registeredAccounts.find(a=>String(a.id)===String(btn.dataset.accountEdit)),row=btn.closest('.service-row');if(!account||!row)return;if(row.nextElementSibling?.matches('[data-account-form]')){row.nextElementSibling.remove();return}row.insertAdjacentHTML('afterend',`<form class='trade-form' data-account-form><div class='design-grid'><div class='design-field'><strong>표시 이름</strong><input name='displayName' required maxlength='160' value='${ae(account.displayName||'')}'></div><div class='design-field'><strong>계정 아이디 / 이메일</strong><input name='loginHint' maxlength='240' value='${ae(account.loginHint||'')}'></div></div><div class='actions'><button class='button primary' type='submit'>저장</button></div></form>`);const form=row.nextElementSibling;form.onsubmit=async e=>{e.preventDefault();const fd=new FormData(form);try{state('계정 저장 중');await externalAccountApi('/accounts/'+encodeURIComponent(account.id),{method:'PATCH',body:JSON.stringify({displayName:String(fd.get('displayName')||'').trim(),loginHint:String(fd.get('loginHint')||'').trim()})});await channel()}catch(err){state('저장 확인 필요');$('pageCopy').textContent=err.message}}});
      document.querySelectorAll('[data-account-delete]').forEach(btn=>btn.onclick=async()=>{const account=registeredAccounts.find(a=>String(a.id)===String(btn.dataset.accountDelete));if(!account)return;if(oauthLinkedForAccount(account)){window.alert('이 계정은 게시채널로 연결돼 있습니다. 위 채널 목록에서 해당 채널을 「삭제」하면 계정 등록도 함께 지워집니다.');return}if(!window.confirm(`「${account.displayName||account.providerAccountId||'계정'}」 등록을 삭제할까요? 외부 채널 자체는 그대로 남습니다.`))return;btn.disabled=true;try{state('계정 삭제 중');await externalAccountApi('/accounts/'+encodeURIComponent(account.id),{method:'DELETE'});await channel()}catch(err){btn.disabled=false;state('삭제 확인 필요');$('pageCopy').textContent=err.message}});
      const policyEl=$('channelPolicyForm');if(policyEl)policyEl.onsubmit=async e=>{e.preventDefault();state('공통 정책 저장 중');const fd=new FormData(policyEl),providers=policyTargets.filter(target=>fd.has('provider:'+target.id)).map(target=>target.id);await automationApi('/v1/policy',{method:'PUT',body:JSON.stringify({mode:fd.get('mode'),maxDailyPosts:Number(fd.get('maxDailyPosts')||3),allowedProviders:providers,quietHours:{timezone:'Asia/Seoul',start:fd.get('start')||'08:00',end:fd.get('end')||'22:00'}})});await channel()};
      const aiEl=$('channelAiForm');if(aiEl)aiEl.onsubmit=async e=>{e.preventDefault();state('AI 배분 설정 저장 중');const fd=new FormData(aiEl),next=JSON.parse(JSON.stringify(growthPolicy));next.channels=(next.channels||[]).map(x=>({...x,enabled:fd.has('ai:'+x.id)}));await mallGrowthControl({method:'PUT',body:JSON.stringify({policy:next})});await channel()};
      document.querySelectorAll('[data-channel-control]').forEach(form=>form.onsubmit=async e=>{e.preventDefault();state('채널 · 사이트 설정 저장 중');const fd=new FormData(form),channelId=encodeURIComponent(form.dataset.channelControl);await automationApi(`/v1/channels/${channelId}/settings`,{method:'PUT',body:JSON.stringify({autoPublishEnabled:fd.get('autoPublishEnabled')==='on',maxPostsPerDay:Number(fd.get('maxPostsPerDay')||0),minHoursBetweenPosts:Number(fd.get('minHoursBetweenPosts')||0),maxAttempts:Number(fd.get('maxAttempts')||5),publishWindowStart:fd.get('publishWindowStart')||'',publishWindowEnd:fd.get('publishWindowEnd')||'',timezone:'Asia/Seoul'})});const siteId=channelSiteId();if(siteId)await automationApi(`/v1/sites/${encodeURIComponent(siteId)}/channels/${channelId}`,{method:'PUT',body:JSON.stringify({enabled:fd.get('siteEnabled')==='on',role:'primary',isDefault:fd.get('siteDefault')==='on',autoArchive:fd.get('autoArchive')==='on',archiveCategory:'past-event',priority:10})});await channel()});
      document.querySelectorAll('[data-channel-disconnect]').forEach(btn=>btn.onclick=async()=>{try{state('채널 연결 해제 중');await growth(`/v1/connections/${encodeURIComponent(btn.dataset.channelDisconnect)}/disconnect`,{method:'POST',body:'{}'});await channel()}catch(e){state('연결 해제 확인 필요');$('pageCopy').textContent=e.message}});
      document.querySelectorAll('[data-job-action]').forEach(btn=>btn.onclick=async()=>{try{state('게시 작업 처리 중');await automationApi(`/v1/jobs/${encodeURIComponent(btn.dataset.jobId)}/${btn.dataset.jobAction}`,{method:'POST',body:'{}'});await channel()}catch(e){state('게시 작업 확인 필요');$('pageCopy').textContent=e.message}});
      document.querySelectorAll('[data-channel-save]').forEach(btn=>btn.onclick=async()=>{const form=btn.closest('[data-channel-settings-form]');if(!form)return;state('YouTube 채널 설정 저장 중');const fd=new FormData(form);const payload={role:fd.get('role'),isDefault:fd.get('isDefault')==='on',publishPrivacy:fd.get('publishPrivacy'),categoryId:fd.get('categoryId'),country:fd.get('country'),defaultLanguage:fd.get('defaultLanguage'),description:fd.get('description'),keywords:fd.get('keywords'),unsubscribedTrailer:fd.get('unsubscribedTrailer'),syncToYouTube:btn.dataset.channelSave==='youtube'};try{await growth(`/v1/connections/${encodeURIComponent(form.dataset.channelSettingsForm)}/settings`,{method:'POST',body:JSON.stringify(payload)});await channel()}catch(e){state('YouTube 설정 확인 필요');$('pageCopy').textContent=e.message}});

      document.querySelectorAll('[data-channel-quick]').forEach(btn=>btn.onclick=()=>{const form=$('channelAccountForm');if(!form)return;const provider=String(btn.dataset.channelQuick||''),section=document.getElementById('channel-account-section');if(section?.tagName==='DETAILS')section.open=true;const advanced=$('mall-sns-advanced');if(advanced)advanced.open=true;const select=form.querySelector('[name="provider"]');if(select&&provider&&[...select.options].some(option=>option.value===provider))select.value=provider;section?.scrollIntoView({behavior:'smooth',block:'start'});form.querySelector('[name="account"]')?.focus()});
      document.querySelectorAll('[data-channel-panel]').forEach(btn=>btn.onclick=()=>{const panel=document.getElementById(btn.dataset.channelPanel);if(!panel)return;if(panel.tagName==='DETAILS')panel.open=true;panel.scrollIntoView({behavior:'smooth',block:'start'})});
      if(channelOAuthNotice){
        const notice=channelOAuthNotice;channelOAuthNotice=null;
        const ok=channelOAuthConfirmed(notice,connections);
        const label=CHANNEL_PROVIDERS[notice.provider]?.label||notice.provider||'채널';
        if($('pageCopy'))$('pageCopy').textContent=channelOAuthCopy(notice,ok,label);
        state(ok?'채널 연결 완료':'채널 연결 확인 필요');
      }else state('채널 설정');
    }catch(e){if(e.status===401)return loginPanel('채널 연결에는 운영공간 로그인이 필요합니다.');$('mainPanel').innerHTML=`<h2>채널 통합관리</h2><p class="empty">${ae(e.message)}</p>`;state('확인 필요')}
  }

  const MEMBER_ROLE_LABELS=Object.freeze({owner:'사이트 책임관리자',admin:'사이트 관리자',manager:'운영책임자',marketer:'마케팅담당자',accountant:'회계담당자',staff:'실무담당자',member:'회원',viewer:'조회·검수자',marketing_manager:'마케팅담당자',accounting_manager:'회계담당자',hq_manager:'본사담당자',pastor:'목회자',care_staff:'돌봄담당자'});
  const ADMIN_ROLE_SET=new Set(['owner','admin','manager','tenant_admin','workspace_admin','client_admin','store_owner','senior_pastor']);
  const memberStatusLabel=value=>({active:'활성',pre_registered:'로그인 전',disabled:'중지',expired:'기간 만료'})[value]||value||'확인 필요';
  function memberRoleOptions(current,allowed=null){const raw=Array.isArray(allowed)&&allowed.length?allowed.map(item=>typeof item==='string'?{role:item,label:MEMBER_ROLE_LABELS[item]||item}:item):Object.keys(MEMBER_ROLE_LABELS).map(role=>({role,label:MEMBER_ROLE_LABELS[role]||role}));const source=raw.filter(item=>Boolean(MEMBER_ROLE_LABELS[item.role])||item.role===current);const roles=new Map(source.map(item=>[item.role,item.label||MEMBER_ROLE_LABELS[item.role]||item.role]));if(current&&!roles.has(current))roles.set(current,MEMBER_ROLE_LABELS[current]||current);return [...roles].map(([role,label])=>'<option value="'+ae(role)+'" '+(role===current?'selected':'')+'>'+ae(label)+'</option>').join('')}
  async function memberAccessApi(path='',options={}){const token=await accessToken();if(!token)throw Object.assign(new Error('AUTH_REQUIRED'),{status:401,code:'AUTH_REQUIRED'});const headers={'content-type':'application/json',authorization:'Bearer '+token,...(options.headers||{})};const response=await fetch('/api/customers'+path,{...options,headers,cache:'no-store'});const data=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error(data.error||('member_access_'+response.status)),{status:response.status,code:data.code});return data}
  async function membersAdmin(){
    $('summaryCards').hidden=true;
    try{
      await exchangeCentralToken();if(!(await accessToken()))return loginPanel('사용자·권한 관리에는 운영공간 로그인이 필요합니다.');
      state('사용자·권한 확인 중');const tenant=workspace;const data=await memberAccessApi('/directory?tenant='+encodeURIComponent(tenant));let members=Array.isArray(data.members)?data.members:[];
      // 기존 회원 검색·실제 로그인 상태·중앙 명단 동시 등록(SITE-ADMIN-MEMBER-SEARCH-001). 최고관리자만, 실패해도 명단은 그대로 보인다.
      let central=null,centralModule=null;
      if(tenant==='cgma'&&data.authority?.scope==='platform'){try{centralModule=await import(new URL('/site-member-central.js?v=20261228a',location.origin).href);const next=centralModule.createCentralMembers({workspace:tenant,getToken:accessToken});await next.load();central=next;members=centralModule.applyCentralLogins(members,await next.logins(members.filter(m=>m.status==='pre_registered').map(m=>m.email)))}catch(error){console.warn('central members unavailable',error)}}
      const isCentralAdminRole=role=>Boolean(centralModule)&&centralModule.CENTRAL_ADMIN_GRANT_ROLES.includes(role);
      const syncCentral=async(email,role,enabled,name='')=>{if(!central)return;if(enabled&&isCentralAdminRole(role))await central.grant(email,name);else if(central.find(email)?.isAdmin)await central.revoke(email)};
      const administrators=members.filter(m=>ADMIN_ROLE_SET.has(m.role));const active=members.filter(m=>m.status==='active').length,pending=members.filter(m=>m.status==='pre_registered').length;
      const newAssignable=Array.isArray(data.authority?.assignableRoles)?data.authority.assignableRoles:[];const defaultNewRole=(newAssignable.find(item=>item.role==='admin')||newAssignable[0]||{role:'member'}).role;
      $('summaryCards').hidden=true;
      const accessTabs='<nav class="access-filter-tabs" role="group" aria-label="사용자 목록 필터">'+[['all','전체 사용자',members.length],['admin','관리자',administrators.length],['active','활성',active],['pre_registered','로그인 전',pending]].map(([key,label,count])=>'<button type="button" class="access-filter-tab" data-member-filter="'+key+'" aria-pressed="'+(key==='all'?'true':'false')+'">'+label+' <strong>'+count+'</strong></button>').join('')+'</nav>';
      // 명단은 한 줄로 접어 두고, 누르면 펼쳐서 이름·권한·상태를 고친다(2026-12-28 회장 지시).
      const rows=members.map(m=>{
        const manageable=Boolean(m.canManage),inactive=['disabled','expired'].includes(m.status),unlinked=central&&m.status==='active'&&isCentralAdminRole(m.role)&&!central.find(m.email)?.isAdmin;
        const edit=manageable?'<div class="member-row-fields"><label>이름<input data-member-name maxlength="120" value="'+ae(m.displayName||'')+'"></label><label>권한<select data-member-role="'+ae(m.email)+'">'+memberRoleOptions(m.role,m.assignableRoles)+'</select></label></div><div class="actions"><button class="button primary" type="button" data-member-save="'+ae(m.email)+'" data-member-current-status="'+ae(m.status)+'">저장</button><button class="button" type="button" data-member-toggle="'+ae(m.email)+'" data-member-status="'+ae(m.status)+'">'+(inactive?'재활성':'중지')+'</button></div>':'<p>보호된 계정이라 이 화면에서 바꿀 수 없습니다.</p>';
        return '<details class="member-row" name="member-row" data-member-row="'+ae(m.email)+'" data-member-status="'+ae(m.status||'')+'" data-member-admin="'+(ADMIN_ROLE_SET.has(m.role)?'1':'0')+'"><summary><strong>'+ae(m.displayName||m.email)+'</strong><span class="member-row-role">'+ae(MEMBER_ROLE_LABELS[m.role]||m.roleLabel||m.role)+'</span><span class="tag '+(m.status==='active'?'live':inactive?'warn':'')+'">'+ae(memberStatusLabel(m.status))+'</span></summary><div class="member-row-body"><p>'+ae(m.email)+'<br>최근 로그인: '+ae(m.lastLoginAt?new Date(m.lastLoginAt).toLocaleString('ko-KR'):'아직 로그인 전')+(unlinked?'<br>회의록·회계 권한 없음 — 「저장」을 누르면 연결됩니다':'')+'</p>'+edit+'<p class="member-row-message" data-member-message role="status"></p></div></details>'}).join('');
      $('mainPanel').innerHTML='<div class="panel-head"><div><h2>관리자 목록 · 사용자 권한</h2><p class="empty">현재 관리자와 사용자를 한 원장에서 확인합니다. 책임관리자는 관리자 이하를, 관리자는 자기보다 낮은 역할만 변경할 수 있습니다.</p></div></div><form id="memberAccessForm" class="trade-form member-access-inline"><div class="trade-grid"><label>이름<input name="displayName" maxlength="120" placeholder="이름"></label><label>로그인 이메일<input name="email" type="email" required placeholder="구글·네이버 등 로그인하는 이메일"></label><label>권한 등급<select name="role">'+memberRoleOptions(defaultNewRole,newAssignable)+'</select></label></div><div class="actions"><button class="button primary" type="submit">등록 · 재활성</button></div></form>'+accessTabs+'<p id="memberFilterEmpty" hidden>해당 조건의 사용자가 없습니다.</p><div class="member-rows">'+(rows||'<p class="empty">등록된 사용자가 없습니다.</p>')+'</div><p class="empty">자기 자신과 동급·상위 관리자, 사이트 책임관리자, 플랫폼 최고관리자는 보호됩니다. 책임관리자는 관리자 이하를, 관리자는 자기보다 낮은 역할만 설정할 수 있으며 모든 변경은 감사기록에 남습니다.</p>';
      const accessFilterButtons=[...document.querySelectorAll('#mainPanel [data-member-filter]')];for(const button of accessFilterButtons)button.addEventListener('click',()=>{const choice=button.dataset.memberFilter;for(const tab of accessFilterButtons)tab.setAttribute('aria-pressed',String(tab===button));let visible=0;for(const row of document.querySelectorAll('#mainPanel [data-member-row]')){const match=choice==='all'||(choice==='admin'&&row.dataset.memberAdmin==='1')||row.dataset.memberStatus===choice;row.hidden=!match;if(match)visible++}const empty=$('memberFilterEmpty');if(empty)empty.hidden=visible>0||members.length===0});
      const form=$('memberAccessForm');if(central)centralModule.mountMemberSearch({form,central});form.onsubmit=async event=>{event.preventDefault();const values=Object.fromEntries(new FormData(form).entries());try{state('등록 중');await memberAccessApi('/tenants/'+encodeURIComponent(tenant)+'/pre-register',{method:'POST',body:JSON.stringify(values)});if(isCentralAdminRole(values.role))await syncCentral(values.email,values.role,true,values.displayName);await membersAdmin()}catch(err){state('등록 실패');$('pageCopy').textContent=err.message}};
      const memberRow=email=>document.querySelector('[data-member-row="'+CSS.escape(email)+'"]');
      const memberMessage=(email,text)=>{const box=memberRow(email)?.querySelector('[data-member-message]');if(box)box.textContent=text};
      async function applyMember(email,busy,done,work){
        const row=memberRow(email),buttons=[...row.querySelectorAll('button')];buttons.forEach(item=>{item.disabled=true});state(busy);memberMessage(email,busy);
        try{await work(row)}catch(err){buttons.forEach(item=>{item.disabled=false});state('저장 실패');memberMessage(email,'저장하지 못했습니다: '+err.message);return}
        await membersAdmin();const next=memberRow(email);if(next){next.open=true;memberMessage(email,done)}
      }
      const updateMember=async(row,email,status,extra={})=>{
        const before=members.find(m=>m.email===email)||{},name=row.querySelector('[data-member-name]').value.trim(),role=row.querySelector('[data-member-role]').value||'member',payload={email,role,status,...extra};
        if(name&&name!==before.displayName)payload.displayName=name;
        await memberAccessApi('/tenants/'+encodeURIComponent(tenant)+'/access/update',{method:'POST',body:JSON.stringify(payload)});await syncCentral(email,role,status!=='disabled',name||before.displayName||'');
      };
      document.querySelectorAll('[data-member-save]').forEach(button=>button.onclick=()=>{const email=button.dataset.memberSave;return applyMember(email,'저장 중…','저장했습니다.',row=>updateMember(row,email,button.dataset.memberCurrentStatus==='disabled'?'disabled':'active'))});
      document.querySelectorAll('[data-member-toggle]').forEach(button=>button.onclick=()=>{
        const email=button.dataset.memberToggle,status=button.dataset.memberStatus,inactive=['disabled','expired'].includes(status);
        return applyMember(email,inactive?'재활성 중…':'중지 중…',inactive?'다시 사용할 수 있습니다.':'사용을 중지했습니다.',async row=>{
          if(inactive)return updateMember(row,email,'active',status==='expired'?{expiresAt:''}:{});
          await memberAccessApi('/tenants/'+encodeURIComponent(tenant)+'/access/revoke',{method:'POST',body:JSON.stringify({email})});await syncCentral(email,'',false);
        });
      });
      state('운영');
    }catch(e){if(e.status===401)return loginPanel('사용자·권한 관리에는 운영공간 로그인이 필요합니다.');$('summaryCards').hidden=true;$('mainPanel').innerHTML='<h2>사용자 · 관리자 · 권한</h2><p class="empty">'+ae(e.message)+'</p>';state('확인 필요')}
  }

  async function financeAdmin(){const moduleUrl=new URL('/tenant-finance-admin.js?v=c1c37d2be540',location.origin).href;const module=await import(moduleUrl);return module.mountTenantBankingAdmin({root:$('mainPanel'),summaryRoot:$('summaryCards'),getToken:accessToken,workspace,state,mode:'workspace'});}
  async function cgmaEmbeddedAdmin(key){
    if(workspace!=='cgma')return permissionPanel();
    const panel=CGMA_EMBEDDED_PANELS[key];
    if(!panel)return permissionPanel();
    const token=await accessToken();
    if(!token)return loginPanel();
    const summary=$('summaryCards'),host=$('mainPanel');
    summary.replaceChildren();host.replaceChildren();
    const frame=document.createElement('iframe');
    frame.className='cgma-embedded-admin-frame';
    frame.title=meta[key]?.[0]||'청계면상인회 관리자';
    frame.referrerPolicy='no-referrer';
    frame.loading='eager';
    frame.style.cssText='display:block;width:100%;height:70vh;min-height:360px;max-width:100%;border:0;border-radius:10px;background:white';
    frame.src=new URL('/cgma/operations-admin/?inline=1&section='+encodeURIComponent(panel),location.origin).href;
    // An unmerged Pages alias must not render an unrelated public page in an admin frame.
    try{
      const check=await fetch(frame.src,{cache:'no-store',redirect:'error',headers:{accept:'text/html'}});
      const markup=check.ok?await check.text():'';
      if(!markup.includes('async function embeddedSession()'))throw new Error('CGMA_WORKBENCH_NOT_RELEASED');
    }catch{
      const notice=document.createElement('p');notice.className='empty';
      notice.textContent='통합 관리화면의 배포 연결을 확인하고 있습니다. 기존 상인회 관리자 화면은 계속 이용할 수 있습니다.';
      const link=document.createElement('a');link.href='https://cgma.or.kr/admin/';link.className='button';
      link.textContent='기존 관리자 화면';link.rel='noopener noreferrer';
      host.append(notice,link);state('연결 확인 필요');return;
    }
    const receive=event=>{
      if(event.source!==frame.contentWindow||event.origin!==location.origin)return;
      if(event.data?.type==='ekodi:cgma-admin:ready'&&event.data.section===panel){
        frame.contentWindow.postMessage({type:'ekodi:cgma-admin:session',accessToken:token},location.origin);
        state('상인회 관리자 연결 확인 중');
      }
      if(event.data?.type==='ekodi:cgma-admin:height'){
        const h=Number(event.data.height);if(Number.isFinite(h)&&h>=260&&h<=5000)frame.style.height=Math.ceil(h+16)+'px';
      }
    };
    window.addEventListener('message',receive);
    window.addEventListener('pagehide',()=>window.removeEventListener('message',receive),{once:true});
    host.append(frame);
    state('상인회 관리자 연결 중');
  }
  async function cgmaEdocAdmin(){const moduleUrl=new URL('/cgma/admin/assets/cgma-edoc-admin.js?v=edocs-2a48844d7b',location.origin).href;const module=await import(moduleUrl);return module.mountCgmaEdocAdmin({root:$('mainPanel'),summaryRoot:$('summaryCards'),getToken:accessToken,state,workspace,orgLabel:workspaceLabel()})}
  async function cgmaFestivalAdmin(){const moduleUrl=new URL('/cgma/admin/assets/cgma-motor-festival-admin.js?v=20261019-festival-1',location.origin).href;const module=await import(moduleUrl);return module.mountCgmaMotorFestivalAdmin({root:$('mainPanel'),summaryRoot:$('summaryCards'),getToken:accessToken,state})}
  async function cgmaAccountingAdmin(){const moduleUrl=new URL('/cgma/admin/assets/cgma-accounting-ui.js?v=accounting-20261228-fiscal',location.origin).href;const module=await import(moduleUrl);return module.mountCgmaAccounting({root:$('mainPanel'),summaryRoot:$('summaryCards'),getToken:accessToken,state})}
  // Owner decision 2026-12-07: no tabs — 정회원명단 shows 승인 대기(가입신청) and the roster together.
  // 2026-12-08 회장 요청: 정관을 조별 탭으로(장 → 조 버튼, 누르면 그 조 내용), 공유 버튼(공개 정관 주소·조항 문구).
  async function cgmaBylaws(){
    const summary=$('summaryCards'),host=$('mainPanel');summary.replaceChildren();host.innerHTML='<p class="empty">정관을 불러오는 중입니다.</p>';
    const PUBLIC_URL='https://ekodi.kr/cgma/resource?id=bylaws';
    try{
      const r=await fetch('/cgma/api/resources?id=bylaws',{cache:'no-store'});const data=await r.json().catch(()=>({}));
      const body=String(data?.item?.body||'').trim();if(!r.ok||!body)throw new Error(data?.error||`HTTP ${r.status}`);
      let title='청계면상인회 정관';const intro=[],groups=[];let group=null,art=null;
      for(const line of body.split(/\r?\n/)){const t=line.trim();if(!t)continue;
        if(t.startsWith('# ')){title=t.slice(2);continue}
        if(t.startsWith('## ')){group={name:t.slice(3),articles:[]};groups.push(group);art=null;continue}
        const m=t.match(/^(제(\d+)조(?:의\d+)?)\(([^)]*)\)\s*(.*)$/);
        if(m){if(!group){group={name:'',articles:[]};groups.push(group)}art={id:m[1],no:m[2],name:m[3],lines:m[4]?[m[4]]:[]};group.articles.push(art);continue}
        if(art)art.lines.push(t);else if(group&&group.articles.length===0)(group.note||(group.note=[])).push(t);else intro.push(t)}
      const all=groups.flatMap(g=>g.articles.map(a=>({...a,group:g.name})));
      if(!all.length)throw new Error('조항을 찾지 못했습니다');
      // 요약: 2025.12.26. 개정본을 기준으로 정리한 핵심. 원문이 바뀌면(개정일이 다르면) 원문에서 장·조 제목 목차를 자동으로 보여 준다.
      const CURATED=intro.some(l=>l.includes('개정 2025.12.26'))?[
        ['목적·성격','청계면 일대(제2조) 상인이 시설개선·경영 현대화·공동사업·친목으로 상권을 활성화하는 단체이며(제3조), 정치 관여를 하지 않습니다(제8조).'],
        ['회원','정회원은 직접 사업하는 상인으로 1점포 1회원, 그 밖에는 준회원(제9조). 가입은 임원 협의로 결정(제10조), 회비·공동사업비 납부와 정관 준수 의무(제12조). 회비 미납·사업 방해 등은 임원 의결로 제명할 수 있습니다(제15조).'],
        ['총회','정기총회는 사업연도 개시 후 2개월 이내 소집, 7일 전 공고(제18·19조). 대면·서면·온라인 병행 가능, 출석 정회원 과반수 개회·과반수 찬성. 정관 개정과 회장 연임은 출석 정회원 3분의 2 이상 찬성(제21조). 1인 1표(제23조).'],
        ['임원','회장 1·사무국장 1·감사·총무(감사·총무는 두지 않을 수 있음)(제24조). 회장은 총회에서 선출, 임기 1년, 3분의 2 찬성으로 연임 제한 없이 연임(제25·26조). 사무국장·감사·총무 임기 2년. 무보수 원칙(제29조).'],
        ['운영위원회','임원 추천으로 구성하는 자문·협의기구이며 최종 결정권은 임원에게 있습니다(제30~32조).'],
        ['회계·해산','사업연도는 정부 회계연도를 따르고 회계는 투명하게 관리합니다(제33·34조). 해산은 정회원 3분의 2 이상 찬성, 정관 변경은 총회 의결(제35·36조).'],
      ]:null;
      const fromHash=decodeURIComponent((location.hash.match(/^#(제\d+조(?:의\d+)?)$/)||[])[1]||'');
      let current=all.some(a=>a.id===fromHash)?fromHash:'summary';
      const artHtml=a=>`<section class="cgma-bylaw-article" data-article="${ae(a.id)}"><h3><b>${ae(a.id)}(${ae(a.name)})</b>${a.group?`<small>${ae(a.group)}</small>`:''}</h3>${a.lines.map(l=>`<p>${ae(l)}</p>`).join('')||'<p class="muted">(내용 없음)</p>'}</section>`;
      const noteGroups=groups.filter(g=>!g.articles.length&&g.note?.length);
      const summaryHtml=()=>`<div class="cgma-bylaw-summary">${CURATED?CURATED.map(([h,t])=>`<section><h3>${ae(h)}</h3><p>${ae(t).replace(/제(\d+)(?:~(\d+)|·(\d+))?조/g,(m,a1)=>`<button type="button" class="cgma-bylaw-ref" data-bylaw-article="제${a1}조">${m}</button>`)}</p></section>`).join('')
        :groups.filter(g=>g.articles.length).map(g=>`<section><h3>${ae(g.name)}</h3><p>${g.articles.map(a=>`<button type="button" class="cgma-bylaw-ref" data-bylaw-article="${ae(a.id)}">${ae(a.id)} ${ae(a.name)}</button>`).join(' · ')}</p></section>`).join('')}
        <p class="muted">총 ${groups.filter(g=>g.articles.length).length}장 ${all.length}개 조${noteGroups.length?' · '+noteGroups.map(g=>ae(g.name)).join(' · '):''}. 조문 번호를 누르면 정관 탭의 해당 조로 이동합니다.</p></div>`;
      const draw=()=>{
        const isSummary=current==='summary',cur=all.find(a=>a.id===current),curGroup=cur?cur.group:(current.startsWith('note:')?current.slice(5):null);
        const top=`<div class="cgma-bylaw-top" role="tablist" aria-label="정관 보기"><button type="button" role="tab" aria-selected="${isSummary}" class="${isSummary?'active':''}" data-bylaw-top="summary">요약</button><button type="button" role="tab" aria-selected="${!isSummary}" class="${isSummary?'':'active'}" data-bylaw-top="text">정관</button></div>`;
        let inner='';
        if(isSummary)inner=summaryHtml();
        else{
          const tabs=groups.filter(g=>g.articles.length||g.note?.length).map(g=>{const key=g.articles.length?g.articles[0].id:`note:${g.name}`;return `<button type="button" class="cgma-bylaw-chapter${g.name===curGroup?' active':''}" data-bylaw-chapter="${ae(key)}">${ae(g.name||'조항')}</button>`}).join('')+`<button type="button" class="cgma-bylaw-chapter${current==='all'?' active':''}" data-bylaw-chapter="all">전체 보기</button>`;
          const chips=cur?(groups.find(g=>g.name===curGroup)?.articles||[]).map(a=>`<button type="button" class="cgma-bylaw-chip${a.id===current?' active':''}" data-bylaw-article="${ae(a.id)}" aria-pressed="${a.id===current}">${ae(a.no)}조 ${ae(a.name)}</button>`).join(''):'';
          const idx=all.findIndex(a=>a.id===current);
          const content=current==='all'?groups.map(g=>(g.name?`<h2 class="cgma-bylaw-group">${ae(g.name)}</h2>`:'')+g.articles.map(artHtml).join('')+(g.note||[]).map(l=>`<p>${ae(l)}</p>`).join('')).join('')
            :cur?artHtml(cur)+`<nav class="cgma-bylaw-pager">${idx>0?`<button type="button" data-bylaw-article="${ae(all[idx-1].id)}">← ${ae(all[idx-1].id)}</button>`:'<span></span>'}${idx<all.length-1?`<button type="button" data-bylaw-article="${ae(all[idx+1].id)}">${ae(all[idx+1].id)} →</button>`:'<span></span>'}</nav>`
            :`<section class="cgma-bylaw-article"><h3><b>${ae(curGroup)}</b></h3>${(groups.find(g=>g.name===curGroup)?.note||[]).map(l=>`<p>${ae(l)}</p>`).join('')}</section>`;
          inner=`<div class="cgma-bylaw-chapters" aria-label="장">${tabs}</div>${chips?`<div class="cgma-bylaw-chips" aria-label="조">${chips}</div>`:''}<div class="cgma-bylaw-body" aria-live="polite">${content}</div>`;
        }
        host.innerHTML=`<article class="cgma-bylaws"><header class="cgma-bylaws-head"><div><h2>${ae(title)}</h2>${intro.map(l=>`<p class="muted">${ae(l)}</p>`).join('')}</div><div class="cgma-bylaws-share"><button type="button" class="primary" data-bylaw-share="doc">공유</button>${cur?`<button type="button" data-bylaw-share="article">이 조항 공유</button>`:''}</div></header>
          ${top}${inner}<p class="muted cgma-bylaws-share-msg" id="cgmaBylawShareMsg" role="status"></p></article>
          <p class="muted cgma-bylaws-source">자료실의 '상인회 정관·규약' 항목과 같은 원문입니다. 정관 변경은 총회 의결 후 자료실에서 수정합니다. 공유 주소는 로그인 없이 보는 공개 정관입니다.</p>`;
      };
      const share=async kind=>{
        const cur=all.find(a=>a.id===current);
        const text=kind==='article'&&cur?`[${title}] ${cur.id}(${cur.name})\n${cur.lines.join('\n')}`:`${title} — 청계면상인회`;
        const msg=$('cgmaBylawShareMsg');
        try{if(navigator.share){await navigator.share({title,text,url:PUBLIC_URL});return}
          await navigator.clipboard.writeText(`${text}\n${PUBLIC_URL}`);if(msg)msg.textContent='공유할 내용과 주소를 복사했습니다. 카카오톡 등에 붙여넣으세요.'}
        catch(error){if(error?.name==='AbortError')return;if(msg)msg.textContent=`복사하지 못했습니다. 주소: ${PUBLIC_URL}`}
      };
      host.onclick=event=>{const t=event.target.closest('button');if(!t)return;
        if(t.dataset.bylawShare)return share(t.dataset.bylawShare);
        const top=t.dataset.bylawTop;const next=top?(top==='summary'?'summary':all[0].id):(t.dataset.bylawArticle||t.dataset.bylawChapter);if(!next)return;current=next;
        history.replaceState(null,'',/^제\d+조/.test(current)?`#${current}`:location.pathname+location.search);draw();
        host.querySelector('.cgma-bylaw-chips .active,.cgma-bylaw-chapters .active')?.scrollIntoView({block:'nearest',inline:'center'})};
      draw();
      return state(`정관 ${all.length}개 조`);
    }catch(error){host.innerHTML=`<h2>정관을 불러오지 못했습니다</h2><p class="empty">${ae(error.message)}</p>`;return state('확인 필요')}
  }
  async function cgmaMemberAdmin(){const moduleUrl=new URL('/cgma/admin/assets/cgma-member-admin.js?v=member-20261229-three-tier',location.origin).href;const module=await import(moduleUrl);return module.mountCgmaMemberAdmin({root:$('mainPanel'),summaryRoot:$('summaryCards'),getToken:accessToken,state,workspaceRole})}
  // 2026-12-11: 전체 상가상인명단(정회원·설문응답·가입대상·거절·빈점포·폐업) — 같은 모듈, 저장소 API /cheonggye-members/stores.
  async function cgmaStoreRegistry(){const moduleUrl=new URL('/cgma/admin/assets/cgma-member-admin.js?v=member-20261229-three-tier',location.origin).href;const module=await import(moduleUrl);return module.mountCgmaStoreRegistry({root:$('mainPanel'),summaryRoot:$('summaryCards'),getToken:accessToken,state})}
  function statusAdmin(){const name=workspaceLabel();$('summaryCards').innerHTML=[card('운영공간',name,'tenant scoped'),card('인증','연결됨','운영공간 권한 확인 완료'),card('공개주소',workspacePublicUrl().replace('https://ekodi.kr',''),'사용자 화면'),card('내 권한',workspaceRole||'-','Capability 기준')].join('');$('mainPanel').innerHTML=`<div class="panel-head"><div><h2>운영 상태</h2><p class="empty">사이트 운영 상태와 접근 경계를 확인합니다. 실제 플랫폼 배포 이력과 장애·로그는 공통 최고관리자에서 분리 관리합니다.</p></div><span class="tag live">관리자 연결 정상</span></div><div class="service-list"><div class="service-row"><div><strong>공개 사용자 화면</strong><p>${ae(workspacePublicUrl())}</p></div><a href="${ae(workspacePublicUrl())}" target="_blank" rel="noopener">열기</a></div><div class="service-row"><div><strong>운영공간 관리자</strong><p>${ae(adminBase)}</p></div><a href="${ae(adminBase)}">새로 확인</a></div><div class="service-row"><div><strong>플랫폼 상태 · 배포</strong><p>공통 배포·검증·오류 상태는 플랫폼 최고관리자 범위입니다.</p></div><a href="/admin/">최고관리자</a></div></div>`;state('운영 상태 확인됨')}
  function recordsAdmin(){$('summaryCards').innerHTML=[card('권한 경계','운영공간','tenant-local'),card('변경 처리','권한 기반','Capability 검증'),card('개인정보','분리 관리','공개 화면과 분리'),card('감사 기준','원본 유지','관리 작업 추적')].join('');const links=[];if(canSection('members'))links.push(`<div class="service-row"><div><strong>사용자 · 관리자 권한</strong><p>누가 어떤 범위에서 관리할 수 있는지 확인합니다.</p></div><a href="${sectionHref('members')}">관리</a></div>`);if(canSection('confirmations'))links.push(`<div class="service-row"><div><strong>지급 · 수령 기록</strong><p>확인서와 거래 연결 기록을 관리합니다.</p></div><a href="${sectionHref('confirmations')}">관리</a></div>`);$('mainPanel').innerHTML=`<h2>설정 · 기록</h2><p class="empty">운영 데이터 원본과 권한 경계를 유지하면서 변경·확인 기록을 관련 관리화면에서 추적합니다.</p><div class="service-list">${links.join('')||'<p class="empty">현재 역할에서 열 수 있는 기록 관리 화면이 없습니다.</p>'}</div>`;state('기록 관리')}
  async function amazonAdmin(){
    const renderRequestId=mallSourcingRequestId;
    state('Amazon 무료우선 정책 확인 중');
    try{
      const token=await accessToken();
      if(renderRequestId!==mallSourcingRequestId)return false;
      const headers=token?{authorization:`Bearer ${token}`}:{};
      const r=await fetch('/ekodimall/api/amazon/status',{headers,cache:'no-store'});
      const d=await r.json().catch(()=>({}));
      if(renderRequestId!==mallSourcingRequestId)return false;
      if(!r.ok)throw new Error(d.error||`amazon_${r.status}`);
      const seller=d.sellerCentral||{},aws=d.aws||{},pay=d.amazonPay||{},connection=d.connection||{},cost=d.cost||{},policy=cost.policy||{},usage=Array.isArray(cost.usage)?cost.usage:[];
      const money=v=>Number(v||0).toLocaleString(undefined,{minimumFractionDigits:0,maximumFractionDigits:2});
      const usageRows=usage.length?usage.map(row=>`<tr><td>${ae(row.serviceKey||'-')}</td><td>${ae(row.usageValue??'-')} ${ae(row.usageUnit||'')}</td><td>${row.freeRemainingPercent==null?'-':ae(row.freeRemainingPercent)+'%'}</td><td>${money(row.estimatedCostUsd)}</td></tr>`).join(''):'<tr><td colspan="4">아직 수집된 사용량이 없습니다. 비용 수집기가 연결되면 여기에 표시됩니다.</td></tr>';
      $('summaryCards').innerHTML=[
        card('아마존 판매계정',connection.configured?'등록됨':'설정 필요',connection.lastVerifiedAt?'최근 연결 테스트 기록 있음':'Seller Central · SP-API'),
        card('판매 마켓',connection.marketplaceId?'설정됨':'미설정',connection.marketplaceId||'연결 테스트로 확인'),
        card('조회 동기화',connection.configured?'준비':'연결 필요','상품 · 재고 · 주문 / 읽기 전용'),
        card('월 비용 통제',policy.freeFirstEnabled?'무료우선 ON':'정책 확인',`예산 $${money(policy.monthlyBudgetUsd)} · 예상 ${usage.length?'$'+money(cost.estimatedMonthUsd):'집계 대기'}`)
      ].join('');
      $('mainPanel').innerHTML=`<section class="amazon-workbench">
        <header class="amazon-head"><div><p class="amazon-eyebrow">판매채널 / 아마존</p><h2>아마존 판매채널</h2><p class="empty">판매계정 연결과 상품·재고·주문 조회를 통합 관리합니다.</p></div><span class="tag ${connection.lastVerifiedAt?'live':''}">${connection.lastVerifiedAt?'연결 테스트 기록 있음':connection.configured?'계정 등록됨':'설정 필요'}</span></header>
        <div class="amazon-step-grid"><div><b>1</b><span>판매자 인증</span><strong>${connection.configured?'등록됨':'설정 필요'}</strong></div><div><b>2</b><span>마켓 확인</span><strong>${connection.lastVerifiedAt?'테스트 이력 있음':'검증 필요'}</strong></div><div><b>3</b><span>데이터 조회</span><strong>읽기 전용</strong></div></div>
        <div class="actions">
          <a class="button primary" href="/ekodimall/admin/products">상품 관리</a>
          <a class="button" href="/ekodimall/admin/analytics">주문·매출</a>
          <a class="button" href="/ekodimall/admin/sourcing">판매채널 · 공급망</a>
        </div>
        <details class="amazon-detail" id="amazonAccountSettings" ${connection.configured?'':'open'}><summary><strong>판매계정 등록 · 수정</strong><span>Seller Central · SP-API 보안 인증정보</span></summary><div class="amazon-detail-body"><h3>Seller Central · SP-API 계정 연결</h3>
          <p class="empty">Amazon 앱의 LWA 자격정보를 암호화 Vault에 저장합니다. 저장된 Client Secret·Refresh Token은 다시 화면에 표시하지 않습니다.</p>
          <form id="amazonConnectionForm">
            <div class="amazon-credential-grid">
              <label>연결 이름<input name="displayName" maxlength="160" value="${ae(connection.displayName||'EKODI Mall Amazon')}"></label>
              <label>Seller ID<input name="sellerId" maxlength="120" value="${ae(connection.sellerId||'')}"></label>
              <label>Marketplace ID<input name="marketplaceId" maxlength="120" value="${ae(connection.marketplaceId||'')}" placeholder="연결 테스트 후 자동확인 가능"></label>
              <label>SP-API Endpoint<input name="endpoint" maxlength="300" value="${ae(connection.endpoint||'https://sellingpartnerapi-fe.amazon.com')}"></label>
              <label>LWA Client ID<input name="clientId" autocomplete="off" placeholder="${connection.configured?'등록됨 · 변경할 때만 입력':'amzn1.application-oa2-client...'}"></label>
              <label>LWA Client Secret<input name="clientSecret" type="password" autocomplete="new-password" placeholder="${connection.configured?'등록됨 · 변경할 때만 입력':'Client Secret'}"></label>
            </div>
            <label class="amazon-refresh">LWA Refresh Token<input name="refreshToken" type="password" autocomplete="new-password" placeholder="${connection.configured?'등록됨 · 변경할 때만 입력':'Atzr|...'}"></label>
            <div class="actions">
              <button class="button primary" type="submit">계정 연결 저장</button>
              <button class="button" id="amazonConnectionTest" type="button">읽기 전용 연결 테스트</button>
              <button class="button" id="amazonConnectionRemove" type="button">연결 해제</button>
              <a class="button" href="https://developer-docs.amazon.com/sp-api/docs/registering-your-application" target="_blank" rel="noopener">Amazon 앱 등록 안내</a>
            </div>
          </form>
          <p class="empty">상태: <strong>${ae(connection.status||'setup-required')}</strong> · Vault: <strong>${connection.vaultReady?'준비됨':'서버키 설정 필요'}</strong> · 마지막 확인: ${ae(connection.lastVerifiedAt||'-')}</p>
          ${(connection.marketplaces||[]).length?`<div class="table-wrap" style="margin-top:10px"><table><thead><tr><th>Marketplace</th><th>국가</th><th>스토어</th><th>참여</th><th>정지</th></tr></thead><tbody>${connection.marketplaces.map(m=>`<tr><td>${ae(m.name||m.marketplaceId)}</td><td>${ae(m.countryCode||'-')}</td><td>${ae(m.storeName||'-')}</td><td>${m.participationActive?'활성':'비활성'}</td><td>${m.suspended?'예':'아니오'}</td></tr>`).join('')}</tbody></table></div>`:''}
</div></details>
        <section class="amazon-readonly" id="amazonReadonlySection"><div class="amazon-readonly-head"><h3>상품 · 재고 · 주문 조회</h3><span class="tag">읽기 전용</span></div>
          <p class="empty">Seller Central에서 상품·FBA 재고·주문을 읽어 EKODI 캐시에 반영합니다. Amazon의 상품·가격·재고·주문 상태는 변경하지 않습니다.</p>
          <div class="actions">
            <button class="button primary" id="amazonReadonlySync" type="button" ${connection.configured?'':'disabled'}>상품·재고·주문 조회</button>
          </div>
          <div id="amazonReadonlyResults" class="amazon-readonly-results" role="status" aria-live="polite">최근 동기화 정보를 불러오는 중입니다.</div>
        </section>
        <details class="amazon-detail" id="amazonCostSettings"><summary><strong>비용 · AWS · 유료서비스 관리</strong><span>무료우선 · 승인 정책 · 비용표</span></summary><div class="amazon-detail-body"><h3>비용 강제실행 규칙</h3>
          <form id="amazonCostPolicyForm">
            <div class="grid two">
              <label>월 최대 유료예산(USD)<input name="monthlyBudgetUsd" type="number" min="0" step="0.01" value="${ae(policy.monthlyBudgetUsd??0)}"></label>
              <label>자동중지 기준(%)<input name="autoStopPercent" type="number" min="1" max="100" value="${ae(policy.autoStopPercent??90)}"></label>
            </div>
            <div class="grid two">
              <label><input name="freeFirstEnabled" type="checkbox" ${policy.freeFirstEnabled!==false?'checked':''}> 무료우선 강제</label>
              <label><input name="paidAwsEnabled" type="checkbox" ${policy.paidAwsEnabled?'checked':''}> 유료 AWS 허용</label>
              <label><input name="sellerPaidPlanEnabled" type="checkbox" ${policy.sellerPaidPlanEnabled?'checked':''}> Seller 유료플랜 허용</label>
              <label><input name="fbaEnabled" type="checkbox" ${policy.fbaEnabled?'checked':''}> FBA 허용</label>
              <label><input name="bedrockPaidEnabled" type="checkbox" ${policy.bedrockPaidEnabled?'checked':''}> Bedrock 유료사용 허용</label>
            </div>
            <div class="actions"><button class="button primary" type="submit">비용정책 저장</button></div>
          </form>
          <p class="empty">유료 기능 스위치를 켜더라도 기능별 승인 레코드와 금액 한도가 없으면 실제 유료 실행은 계속 차단됩니다.</p>
          <form id="amazonApprovalForm" style="margin-top:14px">
            <h3>유료기능 승인</h3>
            <div class="grid two">
              <label>기능<select name="featureKey"><option value="aws-generic">일반 AWS</option><option value="seller-paid-plan">Seller 유료플랜</option><option value="fba">FBA</option><option value="bedrock-paid">Bedrock 유료</option><option value="seller-sync">Amazon 동기화</option></select></label>
              <label>승인 한도(USD)<input name="amountLimitUsd" type="number" min="0" step="0.01" value="0"></label>
            </div>
            <label>승인 사유<input name="reason" maxlength="500" placeholder="필요성과 한도 근거"></label>
            <div class="actions"><button class="button" type="submit">이 기능 승인</button></div>
          </form>
        </div>
        <div class="panel" style="margin-top:14px">
          <h3>서비스별 사용량 · 무료잔여 · 예상비용</h3>
          <div class="table-wrap"><table><thead><tr><th>서비스</th><th>사용량</th><th>무료잔여</th><th>예상비용</th></tr></thead><tbody>${usageRows}</tbody></table></div>
          <p class="empty">${(cost.warnings||[]).length?'주의: '+(cost.warnings||[]).map(ae).join(' · '):'현재 비용경고 없음'}</p>
        </div></details>
        <details class="amazon-detail" id="amazonOptionalServices"><summary><strong>기타 연동 상태</strong><span>AWS · Amazon Pay · 지원 범위</span></summary><div class="amazon-detail-body"><h3>연결 준비 상태</h3>
          <p>Seller Central: <strong>${seller.configured?'설정 완료':'자격정보 등록 필요'}</strong></p>
          <p>AWS: <strong>${aws.configured?'보조 인프라 연결':'선택 연결'}</strong> · Amazon Pay: <strong>${pay.configured?'연결됨':'선택 연결'}</strong></p>
          <p>지원 범위: ${(seller.resources||[]).map(ae).join(' · ')||'catalog · listings · pricing · inventory · orders · fulfillment · reports'}</p>
        </div></details></section>`;
      const connectionForm=$('amazonConnectionForm');
      connectionForm?.addEventListener('submit',async event=>{
        event.preventDefault();
        const fd=new FormData(connectionForm);
        const body={
          displayName:String(fd.get('displayName')||''),
          sellerId:String(fd.get('sellerId')||''),
          marketplaceId:String(fd.get('marketplaceId')||''),
          endpoint:String(fd.get('endpoint')||''),
          clientId:String(fd.get('clientId')||''),
          clientSecret:String(fd.get('clientSecret')||''),
          refreshToken:String(fd.get('refreshToken')||'')
        };
        for(const key of ['clientId','clientSecret','refreshToken'])if(!body[key])delete body[key];
        state('Amazon 계정 연결 저장 중');
        const save=await fetch('/ekodimall/api/amazon/connection',{method:'PUT',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body)});
        const out=await save.json().catch(()=>({}));
        if(!save.ok){state('계정 연결 저장 실패');$('pageCopy').textContent=out.message||out.error||'Amazon 계정 연결을 저장하지 못했습니다.';return}
        state('Amazon 계정 연결 저장 완료');
        affiliateSourcingPanel('amazon');
      });
      $('amazonConnectionTest')?.addEventListener('click',async()=>{
        state('Amazon 읽기 전용 연결 테스트 중');
        const test=await fetch('/ekodimall/api/amazon/connection/test',{method:'POST',headers});
        const out=await test.json().catch(()=>({}));
        if(!test.ok){state('Amazon 연결 확인 실패');$('pageCopy').textContent=out.code||out.error||'Amazon 연결을 확인하지 못했습니다.';return}
        state('Amazon 연결 확인 완료');
        affiliateSourcingPanel('amazon');
      });
      $('amazonConnectionRemove')?.addEventListener('click',async()=>{
        if(!confirm('Amazon Seller Central 연결을 해제할까요? 저장된 암호화 자격정보와 Marketplace 캐시가 삭제됩니다.'))return;
        state('Amazon 연결 해제 중');
        const remove=await fetch('/ekodimall/api/amazon/connection',{method:'DELETE',headers});
        const out=await remove.json().catch(()=>({}));
        if(!remove.ok){state('Amazon 연결 해제 실패');$('pageCopy').textContent=out.error||'연결을 해제하지 못했습니다.';return}
        state('Amazon 연결 해제 완료');
        affiliateSourcingPanel('amazon');
      });
      const renderReadonlySnapshot=s=>{
        const el=$('amazonReadonlyResults'); if(!el)return;
        const listings=Array.isArray(s?.listings)?s.listings:[], inventory=Array.isArray(s?.inventory)?s.inventory:[], orders=Array.isArray(s?.orders)?s.orders:[], runs=Array.isArray(s?.runs)?s.runs:[];
        const last=runs[0];
        el.innerHTML=`Marketplace: <strong>${ae(s?.marketplaceId||connection.marketplaceId||'-')}</strong> · 상품 <strong>${listings.length}</strong> · 재고 <strong>${inventory.length}</strong> · 주문 <strong>${orders.length}</strong>${last?` · 최근 실행 <strong>${ae(last.status||'-')}</strong> (${ae(last.startedAt||'-')})`:''}`;
      };
      if(connection.marketplaceId){
        fetch('/ekodimall/api/amazon/read-model?marketplaceId='+encodeURIComponent(connection.marketplaceId),{headers,cache:'no-store'})
          .then(r=>r.ok?r.json():null).then(d=>{if(d)renderReadonlySnapshot(d)}).catch(()=>{});
      }else{
        const el=$('amazonReadonlyResults'); if(el)el.textContent='Marketplace 연결 테스트 후 사용할 수 있습니다.';
      }
      $('amazonReadonlySync')?.addEventListener('click',async()=>{
        if(!connection.configured){state('Amazon 계정 연결 필요');return}
        state('Amazon 상품·재고·주문 읽기 동기화 중');
        const sync=await fetch('/ekodimall/api/amazon/sync/read-only',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({marketplaceId:connection.marketplaceId,resources:['listings','inventory','orders']})});
        const out=await sync.json().catch(()=>({}));
        if(!sync.ok&&out.status!=='partial'){state('Amazon 읽기 동기화 확인 필요');$('pageCopy').textContent=(out.errors||[]).map(x=>x.resource+': '+x.code).join(' · ')||out.error||'읽기 동기화에 실패했습니다.';return}
        renderReadonlySnapshot(out.snapshot||{});
        state(out.status==='partial'?'Amazon 일부 읽기 완료':'Amazon 읽기 동기화 완료');
      });
      const approvalForm=$('amazonApprovalForm');
      approvalForm?.addEventListener('submit',async event=>{
        event.preventDefault();
        const fd=new FormData(approvalForm);
        const body={featureKey:String(fd.get('featureKey')||''),amountLimitUsd:Number(fd.get('amountLimitUsd')||0),reason:String(fd.get('reason')||'')};
        state('Amazon 유료기능 승인 저장 중');
        const save=await fetch('/ekodimall/api/amazon/approvals',{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body)});
        const out=await save.json().catch(()=>({}));
        if(!save.ok){state('승인 권한 또는 설정 확인 필요');$('pageCopy').textContent=out.error||'승인을 저장하지 못했습니다.';return}
        state('Amazon 유료기능 승인 완료');
        affiliateSourcingPanel('amazon');
      });
      const form=$('amazonCostPolicyForm');
      form?.addEventListener('submit',async event=>{
        event.preventDefault();
        const fd=new FormData(form);
        const body={
          freeFirstEnabled:fd.get('freeFirstEnabled')==='on',
          monthlyBudgetUsd:Number(fd.get('monthlyBudgetUsd')||0),
          autoStopPercent:Number(fd.get('autoStopPercent')||90),
          paidAwsEnabled:fd.get('paidAwsEnabled')==='on',
          sellerPaidPlanEnabled:fd.get('sellerPaidPlanEnabled')==='on',
          fbaEnabled:fd.get('fbaEnabled')==='on',
          bedrockPaidEnabled:fd.get('bedrockPaidEnabled')==='on'
        };
        state('Amazon 비용정책 저장 중');
        const save=await fetch('/ekodimall/api/amazon/cost-policy',{method:'PUT',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body)});
        const out=await save.json().catch(()=>({}));
        if(!save.ok){state('저장 권한 또는 설정 확인 필요');$('pageCopy').textContent=out.error||'비용정책을 저장하지 못했습니다.';return}
        state('Amazon 비용정책 저장 완료');
        affiliateSourcingPanel('amazon');
      });
      state((cost.warnings||[]).length?'비용 주의 필요':seller.configured?'무료우선 운영 준비':'Amazon 설정 필요');
      return true;
    }catch(e){
      if(renderRequestId!==mallSourcingRequestId)return false;
      $('summaryCards').innerHTML=[card('Amazon','확인 실패','connector status')].join('');
      $('mainPanel').innerHTML=`<h2>Amazon · AWS 무료우선 비용센터</h2><p class="empty">${ae(e.message||'상태를 확인하지 못했습니다.')}</p>`;
      state('확인 필요');
      return false;
    }
  }
  async function render(){    if(workspace==='cgma'&&section==='applications'){location.replace(`${adminBase}/member`);return}if(workspace==='ekodimission'&&section==='saturday'){location.replace((new URLSearchParams(location.search).get('embed')==='my'||window.top!==window)?'/ekodimission/prep/?embed=my':'/ekodimission/my/?tab=site&admin=saturday');return}if(section==='services')return siteServiceSettings();if(!service){if(section==='overview')return rootHome();if(isBizWorkspace&&section==='business-center')return bizCenter();if(section==='saturday')return saturdayMeeting();if(section==='activities')return activityAdmin();if(section==='status')return statusAdmin();if(section==='records')return recordsAdmin();if(section==='members')return membersAdmin();if(workspace==='cgma'&&section==='member')return cgmaMemberAdmin();if(workspace==='cgma'&&section==='stores')return cgmaStoreRegistry();if(workspace==='cgma'&&section==='bylaws')return cgmaBylaws();if(workspace==='cgma'&&section==='festival')return cgmaFestivalAdmin();if(section==='edocs')return cgmaEdocAdmin();if(workspace==='cgma'&&section==='accounting')return cgmaAccountingAdmin();if(workspace==='cgma'&&CGMA_EMBEDDED_PANELS[section])return cgmaEmbeddedAdmin(section);if(section==='chrome')return siteChromeAdmin();if(section==='design')return designAdmin();if(section==='languages')return languageAdmin();if(section==='mail')return mailAdmin();if(section==='confirmations')return confirmationAdmin();if(section==='documents')return documentsAdmin();if(section==='finance')return financeAdmin();if(isBizWorkspace&&section==='tax')return taxAdmin();if(isBizWorkspace&&section==='tax-filing')return taxFilingAdmin();if(section==='publishing'||section==='marketing')return channel();if(section==='mall')return location.replace('/ekodimall/admin');$('summaryCards').innerHTML=[card('운영공간',workspaceLabel(),'tenant scoped'),card('메뉴',meta[section]?.[0]||section,'로컬 관리')].join('');$('mainPanel').innerHTML='<p class="empty">이 운영공간의 독립 모듈입니다.</p>';return state('운영')}if(service!=='mall'){if(section==='overview'){$('summaryCards').innerHTML=[card('운영공간',workspaceLabel(),'tenant scoped'),card('하위서비스',service,'service scoped'),card('공통엔진','Channel · OAuth · Vault','shared capability'),card('권한',workspaceRole||'-','tenant role')].join('');$('mainPanel').innerHTML=`<h2>${ae(service)} 서비스 관리</h2><p class="empty">상위 운영공간의 권한을 상속하되 채널·게시 설정은 이 서비스 문맥에서 관리합니다.</p><div class="actions"><a class="button primary" href="${adminBase}/publishing">채널관리</a><a class="button" href="${adminBase}/design">사이트 스타일</a><a class="button" href="${adminBase}/languages">다국어</a></div>`;return state('운영')}if(section==='chrome')return siteChromeAdmin();if(section==='design')return designAdmin();if(section==='languages')return languageAdmin();if(section==='confirmations')return confirmationAdmin();if(section==='finance')return financeAdmin();if(section==='publishing'||section==='marketing'||section==='channels')return channel();$('summaryCards').innerHTML=[card('하위서비스',service,'service scoped'),card('운영공간',workspaceLabel(),'tenant authority')].join('');$('mainPanel').innerHTML='<p class="empty">이 하위서비스는 공통 시스템 기능을 상속합니다.</p>';return state('운영')}if(section==='chrome')return siteChromeAdmin();if(section==='design')return designAdmin();if(section==='languages')return languageAdmin();if(section==='sales')return location.replace(`${adminBase}/analytics`);if(section==='analytics')return mallAnalytics();if(section==='confirmations')return confirmationAdmin();if(section==='overview')return mallHome();if(section==='amazon')return affiliateSourcingPanel('amazon');if(section==='sourcing'||section==='growth')return growthPolicyPanel(section);if(['marketing','automation'].includes(section))return location.replace(`${adminBase}/channel-settings`);if(section==='channels'||section==='publishing')return channel();if(section==='products')return mallProducts();if(section==='suppliers')return mallSuppliers();$('summaryCards').innerHTML=[card('상품 서비스','에코디몰','EKODIBIZ 소유 운영'),card('공개주소','/ekodimall','ekodi.kr')].join('');$('mainPanel').innerHTML='<h2>상품 관리</h2><p class="empty">상품 원본은 에코디몰 독립 상품 모듈에서 관리합니다.</p>';state('운영')}
  $('workspaceLogout')?.addEventListener('click',()=>{suppressWorkspaceSsoRecovery();clearSession();location.assign(adminBase)});
  async function boot(){setup();acceptPlatformAdminHandoff();try{await exchangeCentralToken()}catch{clearSession();return loginPanel('로그인 연결에 실패했습니다. 다시 로그인해 주세요.')}if(!(await accessToken())){if(platformAdminToken()){markPlatformAdminIntent();platformAdminSessionToken=''}if(beginWorkspaceSsoRecovery())return;if(section==='channels'||section==='publishing'||section==='marketing')return channelPreAuth();return loginPanel(hasPlatformAdminIntent()?'1단계 운영공간 로그인 후 플랫폼 관리자 인증으로 자동 이어집니다.':'로그인 상태가 없거나 만료되었습니다. 관리자 로그인을 진행해 주세요.')}state('권한 확인 중');let context;try{context=await loadWorkspaceContext()}catch(e){if(e.status===401){clearSession();return loginPanel()}$('summaryCards').innerHTML=[card('운영공간',workspaceLabel(),'권한 확인 필요')].join('');$('mainPanel').innerHTML=`<h2>권한 확인 실패</h2><p class="empty">${e.message}</p>`;return state('확인 필요')}if(!context)return deniedPanel();applyWorkspaceContext(context);if(canSection('services')){await loadSiteServices();renderNav(workspaceRole)}if(!roleCapabilities(workspaceRole).length)return deniedPanel();const missionReturn=consumeMissionReturn();if(missionReturn){location.replace(missionReturn);return}if(!canSection(section))return permissionPanel();if(service==='mall'&&section==='sourcing'&&hasPlatformAdminIntent()&&!platformAdminToken()){clearPlatformAdminIntent();state('플랫폼 관리자 인증으로 연결 중');outerWindow().location.assign(platformAdminAuthUrl());return}return render()}

  boot().catch(error=>{
    const message=String(error?.message||error||'관리자 화면 초기화에 실패했습니다.');
    try{$('summaryCards').innerHTML=[card('관리자 화면','초기화 실패','자동 복구 가능'),card('운영공간',workspaceLabel(),'tenant scoped')].join('')}catch{}
    try{$('mainPanel').innerHTML=`<h2>관리자 화면을 불러오지 못했습니다</h2><p class="empty">${ae(message)}</p><div class="actions"><button class="button primary" id="workspaceBootRetry" type="button">다시 시도</button><a class="button" href="${ae(workspaceAuthUrl())}">관리자 재인증</a><a class="button" href="${ae(workspacePublicUrl())}" target="_blank" rel="noopener">사용자 화면</a></div><p class="empty">새로고침 없이 다시 시도할 수 있으며, 반복 실패 시 관리자 재인증으로 복구합니다.</p>`;state('초기화 확인 필요');$('workspaceBootRetry')?.addEventListener('click',()=>location.reload(),{once:true})}catch{}
  });
}



function workspaceAdminCompact() {
  return mountTenantAdminMetricsTabs();
}

const MALL_SOURCING_TABS_CSS=`
.mall-sourcing-head{display:block;margin:0 0 10px}
.mall-sourcing-heading{min-width:0}
.mall-sourcing-heading h2{font-size:18px;margin:0 0 4px}
.mall-sourcing-heading p{font-size:12px;margin:0}
.mall-sourcing-level{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-start;gap:6px;padding:10px;border:1px solid #e1e7ef;border-radius:10px;background:#f9fbff;margin:0 0 10px;max-width:100%;min-width:0}
.mall-sourcing-primary{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}
.mall-sourcing-tabs,.mall-sourcing-detail-tabs{display:flex;flex-wrap:wrap;align-content:flex-start;max-width:100%;justify-content:flex-start}
.mall-sourcing-detail-tabs{background:#fff}
.mall-source-tab{appearance:none;border:1px solid #d6dfeb;background:#fff;color:#1f3146;padding:8px 11px;border-radius:8px;white-space:normal;overflow-wrap:anywhere;text-align:center;line-height:1.35;min-height:36px;cursor:pointer;font:inherit;font-size:12px}
.mall-source-level-one{font-weight:600}
.mall-source-level-three{font-weight:500}
.mall-source-tab:hover,.mall-source-tab:focus-visible{border-color:#3565c2;outline-offset:2px}
.mall-source-tab.is-active{background:#173b7a;color:#fff;border-color:#173b7a;font-weight:700}
.mall-source-tab-live:not(.is-active){border-color:#9ccfb1}
.mall-source-tab-pending:not(.is-active){border-style:dashed}
.mall-source-detail{border-top:1px solid #e3e8f0;padding-top:12px;min-width:0}
.mall-source-detail h3{margin:0 0 10px}
.mall-source-detail .service-list{margin-bottom:12px}
.mall-source-policy{margin-top:12px}
.mall-source-advanced{margin:12px 0;border:1px solid #e3e8f0;border-radius:8px;padding:10px}
.mall-source-advanced summary{cursor:pointer;font-weight:600}
.amazon-workbench>[hidden]{display:none!important}
@media(max-width:1100px){.mall-sourcing-primary{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:650px){.mall-sourcing-primary{grid-template-columns:repeat(2,minmax(0,1fr))}.mall-sourcing-level{gap:5px;padding:7px}.mall-source-tab{font-size:12px;min-height:38px;padding:7px 9px}.mall-sourcing-tabs .mall-source-tab{flex:0 1 auto}}
@media(max-width:400px){.mall-sourcing-primary{grid-template-columns:repeat(2,minmax(0,1fr))}.mall-sourcing-detail-tabs .mall-source-tab{flex:1 1 calc(50% - 5px)}}
`;
const MALL_SOCIAL_CSS=`.mall-social-start{grid-template-columns:max-content minmax(140px,1fr) max-content max-content}@media(max-width:700px){.mall-social-start{grid-template-columns:1fr}}.mall-social-provider.youtube-pending .mall-social-provider-actions{display:none}.mall-simple-grid{grid-template-columns:minmax(0,1fr)!important}.mall-simple-grid .channel-main-column{min-width:0}.mall-social-open-policy>summary{cursor:pointer;font-weight:700}.mall-social-test>summary{cursor:pointer;font-weight:700;padding:8px}.mall-social-start .button{white-space:nowrap}.mall-social-setup{display:grid;gap:12px;padding:16px;border:1px solid #d5dbe3;border-radius:12px;background:#fff;color:#171717}.mall-social-heading{display:flex;align-items:start;justify-content:space-between;gap:12px}.mall-social-heading h2{font-size:18px;margin:0 0 4px;color:#111}.mall-social-heading p{font-size:12px;color:#555;margin:0}.mall-social-steps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.mall-social-steps span{display:flex;gap:7px;align-items:center;background:#f6f6f6;border:1px solid #e5e5e5;border-radius:7px;font-size:12px;padding:9px}.mall-social-steps b{background:#222;color:#fff;border-radius:50%;width:22px;height:22px;text-align:center;line-height:22px;flex:0 0 22px}.mall-social-providers{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.mall-social-provider{min-width:0;display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid #e2e2e2;border-radius:9px;background:#fff}.mall-social-provider-head{display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap}.mall-social-provider-head strong{font-size:14px}.mall-social-pill{font-size:11px;color:#555;padding:4px 7px;background:#f3f3f3;border:1px solid #ddd;border-radius:20px;white-space:nowrap}.mall-social-pill.ready{color:#11452a;background:#eaf6ee;border-color:#bbdfc6}.mall-social-provider p{font-size:11px;margin:0;color:#555;line-height:1.45;min-height:33px}.mall-social-provider-meta{font-size:11px;font-weight:600;color:#333}.mall-social-provider-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:auto}.mall-social-provider-actions .button{font-size:11px;padding:7px 8px}.mall-social-provider-actions button:disabled{opacity:.55;cursor:not-allowed}.mall-social-blocker{display:block;color:#865019;font-size:10px;line-height:1.45}.mall-social-summary{display:flex;flex-wrap:wrap;gap:12px;border-top:1px solid #eaeaea;padding-top:11px;font-size:12px}.mall-social-summary b{font-weight:700;margin-right:4px}.mall-social-security{margin:0;font-size:11px;color:#666;line-height:1.5}.mall-social-test{border:1px solid #ddd;border-radius:10px;padding:14px;background:#fff}.mall-social-test h2{font-size:15px;margin:0 0 5px}.mall-social-test p{font-size:12px;color:#555;margin:0 0 10px}.mall-social-test form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mall-social-test label{display:grid;gap:5px;font-size:12px;font-weight:600}.mall-social-test label.wide{grid-column:1/-1}.mall-social-test input,.mall-social-test select,.mall-social-test textarea{min-width:0;width:100%;font:inherit;font-size:13px;padding:9px;border:1px solid #ccc;border-radius:7px;background:#fff;color:#111}.mall-social-test textarea{resize:vertical;min-height:72px}.mall-social-test button{justify-self:start}.mall-social-test-output{grid-column:1/-1;font-size:12px;min-height:18px}.mall-social-blocked{padding:10px;border:1px dashed #ddd;border-radius:8px;font-size:12px;color:#555}.mall-social-open-policy{background:#fff;border:1px solid #ddd;border-radius:10px;padding:12px}.mall-social-open-policy>.trade-form{margin:0;padding:0;border:0}.mall-social-next{padding:9px 11px;background:#f9f8f4;border:1px solid #dfd7c9;border-radius:8px;font-size:12px;color:#64421f;line-height:1.5}.mall-social-next.ready{color:#165537;background:#f2fbf5;border-color:#bedccb}.mall-social-next strong{margin-right:7px}.mall-social-start{display:grid;grid-template-columns:max-content minmax(190px,1fr) max-content;align-items:center;gap:9px;border:1px solid #e2e2e2;border-radius:9px;background:#fff;padding:10px}.mall-social-start label{font-size:12px;font-weight:700}.mall-social-start input{min-height:38px;width:100%;padding:8px;border:1px solid #bbb;border-radius:6px;color:#111;font-size:13px}.mall-social-start small{grid-column:1/-1;font-size:11px;color:#666}.mall-social-start #mallSocialYoutubeMessage{grid-column:1/-1;font-size:12px;color:#2a456b}.mall-social-start .button{font-size:12px;padding:8px 12px}@media(max-width:700px){.mall-social-start{grid-template-columns:1fr}.mall-social-start small,.mall-social-start #mallSocialYoutubeMessage{grid-column:1}}@media(max-width:1200px){.mall-social-providers{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:700px){.mall-social-setup{padding:12px;gap:10px}.mall-social-heading h2{font-size:16px}.mall-social-steps{grid-template-columns:repeat(2,minmax(0,1fr))}.mall-social-providers{grid-template-columns:1fr}.mall-social-provider p{min-height:0}.mall-social-test form{grid-template-columns:1fr}.mall-social-heading{flex-wrap:wrap}.mall-social-summary{gap:8px}.mall-social-test{padding:12px}}`;
const MALL_CHANNEL_CSS=`.panel.channel-shell-panel{padding:0;border:0;background:transparent}.channel-workbench{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}.channel-quickbar{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 16px;border:1px solid #d9e5f6;border-radius:12px;background:#f3f7ff}.channel-quick-copy{display:flex;align-items:center;gap:11px;min-width:0}.channel-quick-icon{display:grid;place-items:center;flex:0 0 36px;width:36px;height:36px;border-radius:10px;background:#e3ecff;color:#1f57b7;font-size:18px;font-weight:900}.channel-quick-copy strong{display:block;font-size:14px;color:#172033}.channel-quick-copy p{margin:3px 0 0;color:#667085;font-size:12px;line-height:1.55}.channel-quick-actions{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}.channel-main-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;align-items:start}.channel-main-column{display:grid;gap:12px;min-width:0}.channel-primary-card,.channel-detail-section,.channel-help{background:#fff;border:1px solid #e6eaf1;border-radius:12px}.channel-primary-card,.channel-detail-section{padding:14px}.channel-primary-card h2,.channel-detail-section h2,.channel-help h2{margin:0 0 5px;font-size:16px}.channel-primary-card>p,.channel-detail-section>p{margin:0 0 12px;color:#6b7280;font-size:12px}.channel-table-wrap{position:relative;overflow:auto;border:1px solid #edf0f5;border-radius:10px}.channel-table{width:100%;border-collapse:collapse;min-width:720px}.channel-table th{padding:9px 10px;background:#fafbfc;color:#667085;font-size:11px;font-weight:800}.channel-table td{padding:10px;border-top:1px solid #edf0f5;font-size:12px;vertical-align:middle}.channel-platform{display:flex;align-items:center;gap:9px;min-width:150px}.channel-platform-mark{display:grid;place-items:center;flex:0 0 30px;width:30px;height:30px;border-radius:9px;background:#eef3ff;color:#1f3c88;font-size:10px;font-weight:900}.channel-platform strong{display:block;font-size:13px}.channel-platform small{display:block;margin-top:2px;color:#8a94a6;font-size:10px}.channel-auto-state{display:inline-flex;align-items:center;gap:6px;color:#596579}.channel-auto-dot{width:8px;height:8px;border-radius:999px;background:#cbd5e1}.channel-auto-state.on{color:#287347}.channel-auto-state.on .channel-auto-dot{background:#2f9e5b}.channel-action{display:flex;justify-content:flex-end;gap:6px}.channel-action .button{margin:0}.channel-detail-section{scroll-margin-top:18px}.channel-detail-section>summary{cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:14px;font-weight:800;color:#263244}.channel-detail-section>summary::-webkit-details-marker{display:none}.channel-detail-section>summary::after{content:'펼치기';font-size:11px;font-weight:700;color:#667085}.channel-detail-section[open]>summary::after{content:'접기'}.channel-detail-section[open]>summary{padding-bottom:12px;border-bottom:1px solid #edf0f5;margin-bottom:12px}.channel-help{position:sticky;top:16px;padding:14px}.channel-help-step{display:grid;grid-template-columns:28px 1fr;gap:9px;padding:10px 0;border-top:1px solid #edf0f5}.channel-help-step:first-of-type{border-top:0}.channel-help-step b{display:grid;place-items:center;width:26px;height:26px;border-radius:999px;background:#eaf1ff;color:#1f57b7;font-size:11px}.channel-help-step strong{display:block;font-size:12px}.channel-help-step p{margin:3px 0 0;color:#7d8796;font-size:11px;line-height:1.55}.channel-help-links{display:grid;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid #edf0f5}.channel-help-links button{width:100%;text-align:left}.channel-account-list{display:grid;gap:8px;margin-top:12px}.channel-empty{padding:12px;border:1px dashed #dce3ee;border-radius:9px;background:#fafbfc;color:#7d8796;font-size:12px}@media(max-width:980px){.channel-main-grid{grid-template-columns:1fr}.channel-help{position:static}.channel-quickbar{align-items:flex-start;flex-direction:column}.channel-quick-actions{justify-content:flex-start;width:100%}}@media(max-width:620px){.channel-quick-actions{display:grid;grid-template-columns:1fr;width:100%}.channel-quick-actions .button{justify-content:center;min-height:42px}.channel-primary-card,.channel-detail-section,.channel-help{padding:12px}.channel-table{min-width:660px}}`;

// embed: 상인회 마이페이지(/cgma/my/) 탭 안 같은 출처 프레임(?embed=my)에서만 — 상단 막대·왼쪽 메뉴·설명 머리를 숨기고 본문만 보인다. 권한 확인은 그대로.
export const WORKSPACE_ADMIN_EMBED_CSS='html[data-ekodi-admin-embed="my"] #sectionNav.church-admin-detail-tabs,html[data-ekodi-admin-embed="my"] [data-ekodi-admin-topbar],html[data-ekodi-admin-embed="my"] [data-ekodi-admin-sidebar],html[data-ekodi-admin-embed="my"] [data-ekodi-admin-subnav],html[data-ekodi-admin-embed="my"] main>.heading,html[data-ekodi-admin-embed="my"] [data-ekodi-admin-view-tabs]{display:none!important}html[data-ekodi-admin-embed="my"] .layout{display:block!important;min-height:0!important}html[data-ekodi-admin-embed="my"] main{padding:8px!important;max-width:none!important;margin:0!important}html[data-ekodi-admin-embed="my"] body{background:transparent!important;min-height:0!important}';
export function workspaceAdminPage(pathname='',{embed=false}={}){const loadTradeAdmin=!pathname||/^\/[a-z0-9-]+\/trade\/admin(?:\/|$)/i.test(String(pathname));return new Response(`<!doctype html><html lang="ko"${embed?' data-ekodi-admin-embed="my"':''} data-ekodi-workspace-admin-runtime="20261002-common-engine-ui-v1" data-ekodi-admin-common-engine="workspace" data-ekodi-admin-menu-model="single-task-menu" data-ekodi-authority-scope="tenant" data-ekodi-admin-layout="direct-left" data-ekodi-admin-theme="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><title>EKODI Workspace Admin</title>${embed?'':'<script src="/shell/site-admin-handoff.js?v=20261226-2"></script>'}<link rel="stylesheet" href="/workspace-admin.css?v=20261009-common-engine-ui-v1"></head><body><header class="topbar" data-ekodi-admin-topbar><a class="brand" href="/">EKODI</a><div class="context"><strong id="workspaceName">운영공간</strong><span id="serviceName">관리</span></div></header><div class="layout"><aside class="sidebar" data-ekodi-admin-sidebar><div id="adminScopeSwitcher" class="admin-scope-switcher" data-ekodibiz-site-switch aria-label="관리 사이트 전환" hidden></div><div class="scope"><span>고객 운영공간</span><strong id="scopeLabel">운영공간 확인 중</strong></div><nav id="adminNav" data-ekodi-admin-nav data-ekodi-admin-nav-mode="direct"></nav><p class="boundary">플랫폼 공통 관리는 <a href="https://ekodi.kr/admin/">ekodi.kr/admin</a>에서 수행합니다.</p><div class="sidebar-footer" data-ekodi-admin-sidebar-footer><a class="public-link" id="publicLink" href="/">사용자 화면</a><button id="workspaceLogout" data-ekodi-logout type="button">로그아웃</button></div></aside><main data-ekodi-admin-main><nav id="sectionNav" class="admin-subnav" data-ekodi-admin-subnav aria-label="세부 메뉴" hidden></nav><section class="heading"><div><p class="eyebrow" id="breadcrumb">WORKSPACE ADMIN</p><h1 id="pageTitle">대시보드</h1><p id="pageCopy">이 운영공간에 속한 서비스와 데이터를 관리합니다.</p></div><span class="state" id="pageState">확인 중</span></section><nav class="admin-view-tabs" aria-label="관리자 화면 보기" role="tablist" data-ekodi-admin-view-tabs><button type="button" role="tab" id="adminWorkTab" aria-controls="mainPanel" aria-selected="true" data-admin-view="work">업무</button><button type="button" role="tab" id="adminMetricsTab" aria-controls="summaryCards" aria-selected="false" data-admin-view="metrics">운영 지표</button></nav><section class="cards" id="summaryCards" role="tabpanel" aria-labelledby="adminMetricsTab" hidden></section><section class="panel" id="mainPanel" role="tabpanel" aria-labelledby="adminWorkTab"><div class="loading-shell" aria-live="polite"><p class="loading">관리자 인증과 운영공간 권한을 확인하고 있습니다.</p><div class="loading-bar mid"></div><div class="loading-bar"></div><div class="loading-bar short"></div></div></section></main></div><script src="/workspace-admin.js?v=20261002-common-engine-ui-v1" defer></script>${loadTradeAdmin?"<script src=\"/workspace-trade-admin.js?v=20260909-admin-ui-v8\" defer></script>":''}</body></html>`,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','content-security-policy':`default-src 'self'; style-src 'self'; script-src 'self' https://cdn.jsdelivr.net; connect-src 'self' https://renzehysxirjilvdxacv.supabase.co; img-src 'self' blob: data:; frame-ancestors ${embed?"'self'":"'none'"}; base-uri 'self'; form-action 'self'`,...(embed?{'x-frame-options':'SAMEORIGIN','x-ekodi-admin-embed':'my'}:{}),'x-ekodi-route':'workspace-admin','x-ekodi-authority-scope':'tenant'}})}

const AMAZON_ADMIN_CSS=`.admin-nav-nested{padding-left:18px!important;margin-left:10px!important;width:calc(100% - 10px)!important;border-left:2px solid #cad5e5!important;font-size:11.5px!important;border-radius:0 7px 7px 0!important}.amazon-workbench{display:grid;gap:12px;min-width:0}.amazon-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}.amazon-head h2{font-size:21px;margin:0 0 5px}.amazon-head .empty{margin:0}.amazon-eyebrow{color:#64748b;font-size:11px;font-weight:800;margin:0 0 4px}.amazon-head>.tag{white-space:nowrap}.amazon-step-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.amazon-step-grid>div{display:grid;grid-template-columns:28px 1fr;gap:2px 8px;align-items:center;border:1px solid #e1e7ef;background:#f8fafc;border-radius:9px;padding:11px}.amazon-step-grid b{grid-row:span 2;display:grid;place-items:center;background:#e2e8f0;border-radius:50%;width:26px;height:26px;font-size:11px}.amazon-step-grid span{font-size:11px;color:#64748b}.amazon-step-grid strong{font-size:12px}.amazon-detail{border:1px solid #e1e7ef;border-radius:11px;background:#fff;overflow:hidden}.amazon-detail>summary{padding:13px 15px;cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px}.amazon-detail>summary::-webkit-details-marker{display:none}.amazon-detail>summary strong{font-size:13px}.amazon-detail>summary span{font-size:11px;color:#64748b}.amazon-detail[open]>summary{border-bottom:1px solid #e1e7ef}.amazon-detail-body{padding:14px}.amazon-detail-body h3{font-size:15px;margin:0 0 9px}.amazon-credential-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.amazon-credential-grid label,.amazon-refresh{display:grid;gap:5px;font-size:12px;color:#475569;min-width:0}.amazon-credential-grid input,.amazon-refresh input{min-width:0;width:100%;padding:9px;border:1px solid #cbd5e1;border-radius:7px;background:#fff;font:inherit;font-size:12px}.amazon-refresh{margin-top:10px}.amazon-readonly{border:1px solid #dbe3ee;background:#fff;border-radius:11px;padding:14px}.amazon-readonly-head{display:flex;justify-content:space-between;align-items:center;gap:8px}.amazon-readonly-head h3{font-size:15px;margin:0}.amazon-readonly-results{font-size:12px;background:#f8fafc;padding:10px;border-radius:8px;line-height:1.5}.amazon-workbench button:disabled{cursor:not-allowed;opacity:.5}@media(max-width:860px){.amazon-step-grid{grid-template-columns:1fr}}@media(max-width:620px){.amazon-head{flex-direction:column}.amazon-credential-grid{grid-template-columns:1fr}.amazon-detail>summary{flex-direction:column;align-items:flex-start}.amazon-detail-body{padding:10px}}`;

const MALL_SOCIAL_LAYOUT_CSS=`
/* Site switch is always the first action on the left of the current workspace. */
.admin-scope-switcher{justify-content:flex-start;margin:-2px 0 10px;gap:10px}
.admin-scope-switcher .admin-scope-label{margin-right:0!important;font-size:12px;color:#475569}
.admin-scope-switcher .admin-scope-select{width:auto;min-width:210px;max-width:min(340px,70vw)}
/* Compact overview, then actionable steps, then provider management. */
.mall-social-setup{gap:10px;padding:14px}
.mall-social-heading{align-items:center}
.mall-social-heading h2{font-size:19px}
.mall-social-summary{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;border-top:0;padding-top:0}
.mall-social-summary span{min-width:0;padding:8px 10px;background:#f8fafc;border:1px solid #e3e9f0;border-radius:8px;font-size:12px;line-height:1.35}
.mall-social-summary b{display:block;margin:0 0 3px;color:#64748b;font-size:11px}
.mall-social-steps{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
.mall-social-steps button{display:flex;align-items:center;gap:8px;min-width:0;min-height:40px;padding:8px 10px;border:1px solid #dbe3ee;border-radius:8px;background:#fff;color:#273449;font:inherit;font-size:13px;font-weight:700;text-align:left;cursor:pointer}
.mall-social-steps button:hover{border-color:#9db5db;background:#f4f7fc}
.mall-social-steps button:focus-visible{outline:2px solid #315d9a;outline-offset:2px}
.mall-social-steps button b{display:grid;place-items:center;width:22px;height:22px;flex:0 0 22px;border-radius:50%;background:#315d9a;color:#fff;font-size:12px}
.mall-social-providers{scroll-margin-top:14px}
.mall-social-provider{gap:6px;padding:12px}
.mall-social-provider p{min-height:0;font-size:12px;line-height:1.45}
.mall-social-provider-meta{font-size:12px}
.mall-social-provider-actions .button{font-size:12px}
.mall-social-security{font-size:12px}
.channel-workbench{gap:10px}
@media(max-width:1100px){.mall-social-summary{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:700px){.admin-scope-switcher{justify-content:flex-start;margin:0 -12px 10px;padding:8px 12px}.admin-scope-switcher .admin-scope-select{min-width:0;max-width:65vw}.mall-social-heading{align-items:flex-start}.mall-social-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.mall-social-steps{grid-template-columns:repeat(2,minmax(0,1fr))}.mall-social-steps button{min-height:44px}.mall-social-setup{padding:12px}}
@media(max-width:390px){.admin-scope-switcher{flex-wrap:wrap}.admin-scope-switcher .admin-scope-select{max-width:100%;flex:1 1 190px}.mall-social-summary{grid-template-columns:1fr 1fr}}
`;
const WORKSPACE_ADMIN_VIEW_CSS = `
/* Shared tenant-admin structure: concise heading, actionable tab, optional metrics. */
.layout main > .heading{display:flex!important;align-items:flex-start;justify-content:space-between;gap:12px;margin:0 0 10px;padding:0;background:transparent;min-width:0}
.layout main > .heading h1{font-size:clamp(20px,2vw,25px);line-height:1.35;margin:0 0 3px;word-break:keep-all;overflow-wrap:normal}
.layout main > .heading .eyebrow{font-size:11px;margin:0 0 3px}
.layout main > .heading p:not(.eyebrow){font-size:13px;line-height:1.5;margin:0;color:#64748b;word-break:keep-all}
.layout main > .heading .state{display:none!important}
.admin-view-tabs{display:flex;align-items:center;gap:6px;min-width:0;min-height:42px;padding:0 0 8px;margin:0 0 10px;border-bottom:1px solid #dfe5ec;flex-wrap:wrap}
.admin-view-tabs button{flex:0 0 auto;min-height:38px;padding:7px 15px;border:1px solid #d6e0ea;border-radius:9px;background:#fff;color:#475569;font:inherit;font-size:13px;font-weight:700;cursor:pointer;word-break:keep-all}
.admin-view-tabs button:hover{background:#f1f6ff;border-color:#a5bee0}
.admin-view-tabs button.active{border-color:#9bbce5;background:#eaf3ff;color:#0b4fb3;font-weight:850}
.admin-view-tabs button:focus-visible{outline:2px solid #155eef;outline-offset:2px}
.layout main > .cards[hidden],.layout main > .panel[hidden]{display:none!important}
.layout main > #summaryCards{grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:10px;min-width:0}
.layout main > #summaryCards .card{padding:12px;box-shadow:none}
.layout main > #summaryCards .card small{font-size:11px;line-height:1.45;word-break:keep-all}
@media(max-width:700px){.layout main > .heading{margin:0 0 8px}.layout main > .heading h1{font-size:20px}.admin-view-tabs button{min-height:44px;padding:9px 12px}.layout main > #summaryCards{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:360px){.layout main > #summaryCards{grid-template-columns:1fr}}
`;

// ADMIN-MOBILE-TABS-001: one phone layout for every site admin (교회·선교회·상인회·비즈 …).
// Only menus the signed-in role may open are rendered (server-authorized), and on phones they become a single
// horizontally scrolling row of tab buttons instead of a long vertical list. Headings and inert rows are hidden.
const ADMIN_MOBILE_TABS_CSS=`@media(max-width:760px){
html[data-ekodi-admin-mobile-tabs="true"] header.topbar[data-ekodi-admin-topbar]{position:sticky!important;top:0!important;z-index:1200!important;padding-right:184px!important;min-height:52px!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar{padding:6px 10px!important;gap:4px!important;height:auto!important;min-height:0!important;position:static!important;width:auto!important;border-right:0!important;border-bottom:1px solid #e1e7ef!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar .scope,html[data-ekodi-admin-mobile-tabs="true"] .sidebar .boundary{display:none!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar #adminNav{display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:5px!important;overflow:visible!important;margin:0!important;padding:2px 0!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar #adminNav :is(.admin-nav-accordion,.admin-nav-accordion-panel,.admin-nav-subitems){display:contents!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar #adminNav :is(.admin-nav-accordion-toggle,.church-admin-nav-heading,.church-admin-nav-unavailable,.admin-nav-subitems-label){display:none!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar #adminNav a{flex:0 1 auto!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;width:auto!important;min-width:0!important;min-height:34px!important;height:auto!important;margin:0!important;padding:6px 11px!important;border:1px solid #d6e0ea!important;border-radius:999px!important;background:#fff!important;color:#344256!important;font-size:13px!important;font-weight:650!important;line-height:1.2!important;white-space:nowrap!important;text-decoration:none!important;box-shadow:none!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar #adminNav a:is(.active,[aria-current]){border-color:#1f3c88!important;background:#1f3c88!important;color:#fff!important;font-weight:800!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar .sidebar-footer{position:fixed!important;top:calc(env(safe-area-inset-top,0px) + 9px)!important;right:10px!important;left:auto!important;bottom:auto!important;z-index:1300!important;display:flex!important;flex-direction:row!important;gap:5px!important;width:auto!important;margin:0!important;padding:0!important;border:0!important;background:transparent!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar .sidebar-footer>*{flex:0 0 auto!important;width:auto!important;min-width:0!important;min-height:34px!important;padding:6px 10px!important;font-size:12.5px!important;line-height:1.2!important;margin:0!important;border-radius:8px!important;white-space:nowrap!important}
html[data-ekodi-admin-mobile-tabs="true"] .sidebar .sidebar-footer .ekodi-admin-module-health-link{display:none!important}
html[data-ekodi-admin-mobile-tabs="true"] :is(.church-admin-detail-tabs,.admin-view-tabs):not([hidden]){display:flex!important;flex-wrap:wrap!important;gap:5px!important;overflow:visible!important;margin:0 0 8px!important;padding:0 0 8px!important}
html[data-ekodi-admin-mobile-tabs="true"] :is(.church-admin-detail-tabs a,.admin-view-tabs button){flex:1 1 auto!important;min-width:0!important;min-height:34px!important;padding:6px 10px!important;font-size:13px!important;white-space:nowrap!important;text-align:center!important;justify-content:center!important}
html[data-ekodi-admin-mobile-tabs="true"] main[data-ekodi-admin-main]{padding:8px 10px 16px!important;min-width:0!important;max-width:100%!important}
html[data-ekodi-admin-mobile-tabs="true"] main #mainPanel{padding:10px!important;margin:0!important;min-width:0!important;max-width:100%!important;border-radius:12px!important}
html[data-ekodi-admin-mobile-tabs="true"] main .heading{margin:0 0 8px!important;padding:0!important;gap:6px!important}
html[data-ekodi-admin-mobile-tabs="true"] main .heading h1{font-size:19px!important;margin:2px 0!important}
html[data-ekodi-admin-mobile-tabs="true"] main .heading #pageCopy{font-size:13px!important;margin:2px 0 0!important}
html[data-ekodi-admin-mobile-tabs="true"] main #summaryCards:empty{display:none!important}
}`;
// 메뉴가 적은 사이트에서 왼쪽 메뉴 칸이 화면 높이만큼 늘어나지 않게 한다(SITE-COMMON-ADMIN-001).
const SIDEBAR_COMPACT_CSS='@media(min-width:761px){#adminNav{align-content:start!important;align-items:start!important}}';
export function workspaceAdminCss(){return new Response(WORKSPACE_ADMIN_EMBED_CSS+CHANNEL_CENTER_TABS_CSS+AUTOPOST_MANAGE_CSS+CHANNEL_CONNECT_GUIDE_CSS+CHURCH_ADMIN_NAV_CSS+TENANT_SERVICE_CSS+TENANT_O2O_CSS+TENANT_AUTOMATION_CSS+CHANNEL_STATUS_BOARD_CSS+CSS+MALL_DASH_CSS+MALL_SOURCING_TABS_CSS+MALL_SOCIAL_CSS+MALL_CHANNEL_CSS+AMAZON_ADMIN_CSS+MALL_SOCIAL_LAYOUT_CSS+WORKSPACE_ADMIN_VIEW_CSS+tenantAdminMetricsTabsCss+ADMIN_MOBILE_TABS_CSS+`html[data-ekodi-shell-surface="admin"] .sidebar #adminNav{align-content:start!important;grid-auto-rows:max-content!important;gap:3px!important}html[data-ekodi-shell-surface="admin"] .sidebar #adminNav .admin-nav-accordion{align-content:start!important;grid-template-rows:max-content max-content!important}html[data-ekodi-shell-surface="admin"] .sidebar #adminNav .admin-nav-accordion-toggle{min-height:36px!important;height:auto!important}html[data-ekodi-shell-surface="admin"] .sidebar #adminNav .admin-nav-accordion-panel{align-content:start!important;grid-auto-rows:max-content!important}html[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar.sidebar{background:#fff!important;color:#172033!important}html[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar.sidebar [data-ekodi-admin-nav] :is(a,button){color:#273244!important}html[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar.sidebar [data-ekodi-admin-nav] :is(a,button)[aria-current="page"],html[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar.sidebar [data-ekodi-admin-nav] :is(a,button).active{color:#111827!important;background:#eceff3!important;font-weight:800!important}html[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar.sidebar #adminNav{align-content:start!important;grid-auto-rows:max-content!important;gap:3px!important}html[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar.sidebar .admin-nav-accordion{align-content:start!important;grid-template-rows:max-content max-content!important}html[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar.sidebar .admin-nav-accordion-toggle{min-height:36px!important;height:auto!important}html[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar.sidebar .admin-nav-accordion-panel{align-content:start!important;grid-auto-rows:max-content!important}`+`.cards:empty{display:none!important}.confirmation-counts{font-size:13px;font-weight:500;color:#6b7280;margin-left:8px}.confirmation-new{margin-top:16px;border:1px solid #e6eaf1;border-radius:10px;padding:10px 14px;background:#fff}.confirmation-new>summary{cursor:pointer;font-weight:700;padding:4px 0}.cgma-bylaws{max-width:860px;background:#fff;border:1px solid #e6eaf1;border-radius:12px;padding:22px 26px;line-height:1.75}.cgma-bylaws h2{font-size:22px;margin:0 0 12px}.cgma-bylaws h3{font-size:17px;margin:20px 0 8px;color:#1f3a5f}.cgma-bylaws p{margin:0 0 8px}.cgma-bylaws-source{margin-top:10px;font-size:13px}.cgma-bylaws-head{display:flex;gap:12px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap;margin-bottom:10px}.cgma-bylaws-head .muted{margin:0}.cgma-bylaws-share{display:flex;gap:6px;flex-wrap:wrap}.cgma-bylaws-share button{min-height:40px;padding:6px 14px;border-radius:999px;border:1px solid #c9d4e4;background:#fff;font-weight:700;cursor:pointer}.cgma-bylaws-share button.primary{background:#1f3a5f;border-color:#1f3a5f;color:#fff}.cgma-bylaw-chapters{display:flex;gap:6px;flex-wrap:wrap;padding:4px 0 8px;border-bottom:1px solid #e6eaf1;scrollbar-width:thin}.cgma-bylaw-chapter{flex:0 0 auto;min-height:40px;padding:6px 12px;border-radius:10px;border:1px solid #d6deea;background:#f7f9fc;font-weight:700;color:#1f3a5f;cursor:pointer;white-space:nowrap}.cgma-bylaw-chapter.active{background:#1f3a5f;border-color:#1f3a5f;color:#fff}.cgma-bylaw-chips{display:flex;flex-wrap:wrap;gap:6px;padding:10px 0}.cgma-bylaw-chip{min-height:38px;padding:5px 11px;border-radius:999px;border:1px solid #d6deea;background:#fff;font-size:14px;cursor:pointer}.cgma-bylaw-chip.active{background:#e8f0fb;border-color:#1f3a5f;color:#1f3a5f;font-weight:800}.cgma-bylaw-body{padding-top:6px}.cgma-bylaw-article{padding:12px 0;border-top:1px solid #eef1f6}.cgma-bylaw-article:first-child{border-top:0}.cgma-bylaw-article h3{display:flex;gap:8px;align-items:baseline;flex-wrap:wrap;margin:0 0 6px;font-size:18px}.cgma-bylaw-article h3 small{font-size:13px;color:#6b7a90;font-weight:600}.cgma-bylaw-group{font-size:17px;color:#1f3a5f;margin:18px 0 4px}.cgma-bylaw-pager{display:flex;justify-content:space-between;gap:8px;margin-top:14px}.cgma-bylaw-pager button{min-height:40px;padding:6px 12px;border-radius:10px;border:1px solid #d6deea;background:#fff;cursor:pointer}.cgma-bylaws-share-msg{min-height:1em;margin:8px 0 0;font-size:13px}.cgma-bylaw-top{display:flex;gap:0;margin:4px 0 12px;border-bottom:2px solid #e6eaf1}.cgma-bylaw-top button{min-height:44px;padding:8px 22px;border:0;border-bottom:3px solid transparent;margin-bottom:-2px;background:none;font-size:16px;font-weight:800;color:#6b7a90;cursor:pointer}.cgma-bylaw-top button.active{color:#1f3a5f;border-bottom-color:#1f3a5f}.cgma-bylaw-summary section{padding:10px 0;border-top:1px solid #eef1f6}.cgma-bylaw-summary section:first-child{border-top:0}.cgma-bylaw-summary h3{margin:0 0 4px;font-size:16px;color:#1f3a5f}.cgma-bylaw-summary p{margin:0}.cgma-bylaw-ref{border:0;background:none;padding:0;color:#1f5fbf;text-decoration:underline;font:inherit;cursor:pointer}@media(max-width:640px){.cgma-bylaws{padding:16px 14px}}`+`:root[data-ekodi-shell-surface="admin"][data-ekodi-admin-theme="light"]{color-scheme:light!important;background:#f5f7fb!important;--ekodi-ui-bg:#f5f7fb;--ekodi-ui-surface:#fff;--ekodi-ui-surface-raised:#fff;--ekodi-ui-border:#e6eaf1;--ekodi-ui-text:#172033;--ekodi-ui-muted:#6b7280;--ekodi-ui-accent:#315d9a}:root[data-ekodi-shell-surface="admin"][data-ekodi-admin-theme="light"] body{background:#f5f7fb!important;color:#172033!important}:root[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar{top:0!important;height:100dvh!important}:root[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-nav[data-ekodi-admin-nav-mode="direct"]{flex:1 1 auto!important;min-height:0!important;overflow-y:auto!important;overflow-x:hidden!important;scrollbar-gutter:stable!important}:root[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-sidebar:has([data-ekodi-admin-nav-mode="direct"]){overflow:hidden!important}:root[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-main{background:#f5f7fb!important;color:#172033!important}@media(max-width:860px){:root[data-ekodi-shell-surface="admin"] .ekodi-admin-shell-nav[data-ekodi-admin-nav-mode="direct"]{flex:0 0 auto!important;min-height:auto!important;flex-wrap:wrap!important;overflow:visible!important;scrollbar-gutter:auto!important}}`+SIDEBAR_COMPACT_CSS,{headers:{'content-type':'text/css; charset=utf-8','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}})}
export function workspaceAdminScript(){const payload=tenantAdminPolicySnapshot();return new Response(`${ADMIN_PAGE_DESCRIPTION_PRELUDE}window.__EKODI_WORKSPACE_ADMIN_RUNTIME__='20261002-common-engine-ui-v1';\n((__name)=>{\nconst youtubeDataApiDisabledProject=${youtubeDataApiDisabledProject.toString()};\nconst youtubeDataApiCloudUrl=${youtubeDataApiCloudUrl.toString()};\nconst renderMallSocialSetup=${renderMallSocialSetup.toString()};
const renderMallSupplierAdmin=${renderMallSupplierAdmin.toString()};
const SITE_LIVE_DELIVERY_PATHS=${JSON.stringify(siteLiveDeliveryPaths())};\nconst mountTenantAdminMetricsTabs=${mountTenantAdminMetricsTabs.toString()};\nconst summarizeTenantServiceMenuProjection=${summarizeTenantServiceMenuProjection.toString()};\nconst recommendTenantServicePreset=${recommendTenantServicePreset.toString()};\nconst renderTenantServiceAdmin=${renderTenantServiceAdmin.toString()};\nconst O2O_TENANT_PUBLIC_ROOTS=${JSON.stringify(O2O_TENANT_PUBLIC_ROOTS)};\nconst tenantO2OSiteId=${tenantO2OSiteId.toString()};\nconst mountTenantO2OManager=${mountTenantO2OManager.toString()};\nconst mountTenantNotificationMetrics=${mountTenantNotificationMetrics.toString()};\nconst tenantAutomationOverviewModel=${tenantAutomationOverviewModel.toString()};\nconst tenantAutomationOverviewHtml=${tenantAutomationOverviewHtml.toString()};\nconst channelStatusRows=${channelStatusRows.toString()};\nconst channelPublicLink=${channelPublicLink.toString()};\nconst channelLinkCheckRows=${channelLinkCheckRows.toString()};\nconst autopostManageHtml=${autopostManageHtml.toString()};\nconst channelConnectReason=${channelConnectReason.toString()};\nconst channelIdFromAddress=${channelIdFromAddress.toString()};\nconst EXPECTED_YOUTUBE_CHANNELS=${JSON.stringify(EXPECTED_YOUTUBE_CHANNELS)};\nconst channelConnectGuideModel=${channelConnectGuideModel.toString()};\nconst channelConnectGuideHtml=${channelConnectGuideHtml.toString()};\nconst channelConnectRequestText=${channelConnectRequestText.toString()};\nconst bindChannelConnectGuide=${bindChannelConnectGuide.toString()};\nconst bindAutopostManage=${bindAutopostManage.toString()};\nconst channelLinkCheckHtml=${channelLinkCheckHtml.toString()};\nconst mountChannelCenterTabs=${mountChannelCenterTabs.toString()};\nconst channelStatusBoardHtml=${channelStatusBoardHtml.toString()};\nconst bindChannelStatusBoard=${bindChannelStatusBoard.toString()};\nconst bindTenantAutomationOverview=${bindTenantAutomationOverview.toString()};
const confirmTenantServicePreference=${confirmTenantServicePreference.toString()};\nconst SITE_MY_PATHS=${JSON.stringify(WORKSPACE_SITE_MY_PATHS)};\nconst COMMON_SITES=${JSON.stringify(COMMON_SITE_ADMINS)};\nconst CHURCH_ADMIN_MENU=${JSON.stringify(CHURCH_ADMIN_MENU)};\nconst mountChurchAdminNavigation=${mountChurchAdminNavigation.toString()};\n(${clientMain.toString()})(${JSON.stringify(payload)},${JSON.stringify(ekodiBizAdminScopeSnapshot())},${JSON.stringify(channelTargetOptions())});
(${workspaceAdminCompact.toString()})();\n})((target)=>target);`,{headers:{'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}})}
export function isWorkspaceAdminPath(pathname){return isWorkspaceAdminPathShape(pathname)}
