import { normalizeRegionalCommerceProgramContract } from './regional-commerce-program-contract.js';

const PROGRAMS=Object.freeze({
  'cheonggye-pass':normalizeRegionalCommerceProgramContract({
    id:'cheonggye-pass',
    regionId:'local:cheonggye',
    publicName:'청계패스',
    mode:'hybrid',
    providerId:null,
    providerStatus:'unassigned',
    adapterVersion:'v1',
    publicPath:'/cgpass',
    adminPath:'/cgpass/admin',
    regionalEntryPath:'/cgconnect/pass',
    regionalAdminEntryPath:'/cgconnect/admin/pass',
    capabilities:[
      'catalog',
      'merchant-enrollment',
      'merchant-status',
      'benefit-rules',
      'coupon',
      'points',
      'voucher',
      'transaction-summary',
      'settlement-summary',
      'webhook-events',
      'health',
    ],
  }),
});

export function regionalCommerceProgramById(id){
  return PROGRAMS[String(id||'').trim().toLowerCase()]||null;
}

export function regionalCommerceProgramFromPath(pathname){
  const path=String(pathname||'').split(/[?#]/)[0].replace(/\/+$/,'')||'/';
  const program=regionalCommerceProgramById('cheonggye-pass');
  if(path===program.publicPath||path===program.adminPath||path.startsWith(program.adminPath+'/')){
    return Object.freeze({program,admin:path===program.adminPath||path.startsWith(program.adminPath+'/'),canonical:true});
  }
  return null;
}

// 2026-12-29 회장 지시: 청계잇다 주소는 /cgconnect. 예전 /cheonggye 주소는 같은 화면으로 옮겨 준다.
// 독립 게시판(/cheonggye/board)은 자체 주소 계약이 있어 그대로 둔다.
export function legacyCheonggyeCanonicalPath(pathname){
  const path=String(pathname||'').split(/[?#]/)[0];
  if(!/^\/cheonggye(?:\/|$)/i.test(path)||/^\/cheonggye\/board(?:\/|$)/i.test(path))return '';
  return (legacyCheonggyePassCanonicalPath(path)||'/cgconnect'+path.slice('/cheonggye'.length)).replace(/(.)\/$/,'$1');
}

// Keep legacy entry points as 308 aliases without changing the immutable program ID.
export function legacyCheonggyePassCanonicalPath(pathname){
  const path=String(pathname||'').split(/[?#]/)[0].replace(/\/+$/,'')||'/';
  const aliases=[
    ['/cheonggyepass/admin','/cgpass/admin'],
    ['/cheonggye/admin/pass','/cgpass/admin'],
    ['/cgconnect/admin/pass','/cgpass/admin'],
    ['/cheonggyepass','/cgpass'],
    ['/cheonggye/pass','/cgpass'],
    ['/cgconnect/pass','/cgpass'],
  ];
  for(const [legacy,canonical] of aliases){
    if(path===legacy||path.startsWith(legacy+'/'))return canonical+path.slice(legacy.length);
  }
  return '';
}

export function regionalCommerceProgramFromLocalRoute(route){
  if(!route?.region)return null;
  const segments=route.segments||[];
  if(route.admin){
    if(String(segments[1]||'').toLowerCase()!=='pass')return null;
  }else if(String(segments[0]||'').toLowerCase()!=='pass')return null;
  return regionalCommerceProgramById(`${route.region.publicSlug}-pass`);
}

export function regionalCommerceProgramRegistrySnapshot(){
  return Object.freeze(Object.values(PROGRAMS).map(program=>Object.freeze({...program})));
}
