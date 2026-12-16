// 관리자 브라우저(국내 IP)에서 브이월드 연속지적도를 조회하는 격리 프레임.
// - 브이월드는 해외 클라우드 IP를 차단하므로 서버가 아니라 운영자 브라우저에서 조회한다.
// - 브이월드 공식 예제와 같이 JSONP를 쓰되, sandbox="allow-scripts"(allow-same-origin 없음) 프레임 안에서만
//   실행한다. 프레임은 쿠키·세션·관리자 DOM에 접근할 수 없고, 결과는 postMessage로만 부모에 넘긴다.
// - 부모 화면이 지번 일치·경계 형식을 다시 검증한 뒤 기존 감사 API(upsert_parcel)로 저장한다.

export const CADASTRE_FRAME_PATH='/cheonggye/local-region-forest-cadastre-frame';
export const CADASTRE_FRAME_SCRIPT_PATH='/cheonggye/local-region-forest-cadastre-frame.js';

export const CADASTRE_FRAME_CSP="default-src 'none'; script-src https://ekodi.kr https://api.vworld.kr; base-uri 'none'; form-action 'none'; frame-ancestors https://ekodi.kr";

export function localRegionForestCadastreFrame(){
  const html='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><title>지적 조회</title></head><body><script src="'+CADASTRE_FRAME_SCRIPT_PATH+'"></script></body></html>';
  return new Response(html,{headers:{
    'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',
    'content-security-policy':CADASTRE_FRAME_CSP,'referrer-policy':'strict-origin-when-cross-origin',
    'x-robots-tag':'noindex, nofollow','x-ekodi-route':'local-region-forest-cadastre-frame',
  }});
}

function frameMain(){
  var PARENT_ORIGIN='https://ekodi.kr';
  var seq=0;
  function jsonp(base,params){
    return new Promise(function(resolve,reject){
      var name='vwcb'+(++seq)+'_'+Date.now();
      var script=document.createElement('script');
      var timer=setTimeout(function(){cleanup();reject(new Error('timeout'))},15000);
      function cleanup(){clearTimeout(timer);try{delete window[name]}catch(e){window[name]=undefined}script.remove()}
      window[name]=function(data){cleanup();resolve(data)};
      var q=new URLSearchParams(params);q.set('callback',name);
      script.src=base+'?'+q.toString();
      script.onerror=function(){cleanup();reject(new Error('network'))};
      document.head.appendChild(script);
    });
  }
  function matches(pnu,want){
    pnu=String(pnu||'');
    return /^\d{19}$/.test(pnu)&&pnu.charAt(10)===(want.mountain?'2':'1')&&Number(pnu.slice(11,15))===want.main&&Number(pnu.slice(15,19))===want.sub;
  }
  async function lookup(key,item){
    var out={type:'ekodi-cadastre-result',id:item.id,lot:item.lot,status:'mismatch',candidates:[]};
    for(var i=0;i<item.addresses.length;i++){
      var s=await jsonp('https://api.vworld.kr/req/search',{service:'search',request:'search',version:'2.0',type:'address',category:'parcel',crs:'EPSG:4326',size:'10',page:'1',format:'json',errorformat:'json',query:item.addresses[i],key:key,apiKey:key});
      var r=s&&s.response||{};out.searchStatus=String(r.status||'');
      if(r.status==='ERROR'){out.status='error';out.reason=String(r.error&&(r.error.text||r.error.code)||'search error');return out}
      var items=(r.result&&r.result.items)||[];
      out.candidates=items.slice(0,5).map(function(x){return String(x.id||'')});
      var pick=items.find(function(x){return matches(x.id,item.want)});
      if(!pick)continue;
      var d=await jsonp('https://api.vworld.kr/req/data',{service:'data',version:'2.0',request:'getfeature',format:'json',size:'1',page:'1',geometry:'true',attribute:'true',crs:'EPSG:4326',data:'LP_PA_CBND_BUBUN',key:key,domain:PARENT_ORIGIN,attrfilter:'pnu:=:'+String(pick.id)});
      var dr=d&&d.response||{};out.dataStatus=String(dr.status||'');
      var f=dr.result&&dr.result.featureCollection&&dr.result.featureCollection.features&&dr.result.featureCollection.features[0];
      if(!f){out.status='not_found';return out}
      out.status='found';out.pnu=String(f.properties&&f.properties.pnu||pick.id);out.jibun=String(f.properties&&f.properties.jibun||'');
      out.geometry=f.geometry&&{type:f.geometry.type,coordinates:f.geometry.coordinates};
      return out;
    }
    return out;
  }
  window.addEventListener('message',async function(event){
    if(event.source!==window.parent||event.origin!==PARENT_ORIGIN)return;
    var m=event.data;if(!m||m.type!=='ekodi-cadastre-lookup'||typeof m.key!=='string'||!Array.isArray(m.items))return;
    for(var i=0;i<m.items.length;i++){
      var res;
      try{res=await lookup(m.key,m.items[i])}catch(err){res={type:'ekodi-cadastre-result',id:m.items[i].id,lot:m.items[i].lot,status:'error',reason:String(err&&err.message||err)}}
      window.parent.postMessage(res,PARENT_ORIGIN);
    }
    window.parent.postMessage({type:'ekodi-cadastre-done'},PARENT_ORIGIN);
  });
  window.parent.postMessage({type:'ekodi-cadastre-ready'},PARENT_ORIGIN);
}

export function localRegionForestCadastreFrameScript(){
  return new Response('('+frameMain.toString()+')();',{headers:{
    'content-type':'text/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':'local-region-forest-cadastre-frame',
  }});
}
