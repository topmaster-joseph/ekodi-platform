// EKODI AI 통계분석 도우미 — browser client (EKODI-AI-STATS-001). No network calls here: data stays on device. (The header login indicator lives in account.js.)
import { STATS_ENGINE_VERSION, parseCsv, describe, welchTTest, crosstab, pearson, olsRegression, cronbachAlpha, growth, interpret, fmtP, josa } from './engine?v=20261205-stats-2';
import { bootAccount } from '/ai/api/ui/account.js?v=20261205-ui-1';

const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=(v,d=3)=>Number.isFinite(v)?Number(v).toLocaleString('ko-KR',{maximumFractionDigits:d}):'—';
const ERRORS={csv_needs_header_and_rows:'열 이름 한 줄과 데이터가 한 줄 이상 필요합니다.',csv_too_many_rows:'행이 너무 많습니다(최대 20,000행).',csv_too_many_columns:'열이 너무 많습니다(최대 60열).',no_numeric_values:'숫자 값이 없습니다.',ttest_needs_two_per_group:'각 집단에 값이 2개 이상 필요합니다.',ttest_zero_variance:'값이 모두 같아 비교할 수 없습니다.',crosstab_needs_two_categories_each:'두 변수 모두 범주가 2개 이상이어야 합니다.',crosstab_too_many_cells:'범주가 너무 많습니다.',correlation_needs_three_pairs:'짝지어진 숫자가 3쌍 이상 필요합니다.',correlation_zero_variance:'한 변수의 값이 모두 같습니다.',regression_needs_predictor:'예측변수를 하나 이상 고르세요.',regression_needs_more_rows:'변수 수보다 데이터가 더 많아야 합니다.',regression_collinear:'예측변수끼리 완전히 겹쳐(다중공선성) 계산할 수 없습니다.',alpha_needs_two_items:'문항을 2개 이상 고르세요.',alpha_needs_three_complete_rows:'모든 문항에 답한 응답이 3건 이상 필요합니다.',alpha_zero_variance:'응답 합계에 변화가 없습니다.',growth_needs_two_points:'연도별 값이 2개 이상 필요합니다.',growth_needs_distinct_years:'서로 다른 연도가 필요합니다.'};
const message=e=>ERRORS[e?.message]||'계산할 수 없는 데이터입니다. 열과 값을 확인해 주세요.';
const SAMPLE='성별,만족도,재방문,나이,방문횟수,문항1,문항2,문항3\n남,4,예,34,3,4,4,5\n여,5,예,41,6,5,4,5\n남,3,아니오,29,1,3,3,3\n여,4,예,52,5,4,5,4\n남,2,아니오,23,1,2,2,3\n여,5,예,47,7,5,5,5\n남,4,예,38,4,4,3,4\n여,3,아니오,31,2,3,3,2\n남,5,예,45,6,5,4,5\n여,4,예,36,3,4,4,4\n남,3,아니오,27,2,3,2,3\n여,5,예,58,8,5,5,4';

let data=null;
const cols=()=>data?.columns||[];
function options(select,list){select.innerHTML=list.map(c=>`<option value="${esc(c.name)}">${esc(c.name)}${c.numeric?' (숫자)':' (범주)'}</option>`).join('')}
function column(name){return cols().find(c=>c.name===name)}

function load(text){
  try{data=parseCsv(text)}catch(e){data=null;$('dataSummary').textContent=message(e);$('analysisControls').hidden=true;$('runRow').hidden=true;return}
  const numeric=cols().filter(c=>c.numeric).length;
  $('dataSummary').textContent=`불러옴: ${data.rows}행 × ${cols().length}열 (숫자 열 ${numeric}개, 범주 열 ${cols().length-numeric}개)`;
  for(const id of ['colA','colB','colMulti'])options($(id),cols());
  $('analysisControls').hidden=false;$('runRow').hidden=false;layout();
}
function layout(){
  const t=$('analysisType').value,multi=['ols','alpha'].includes(t);
  $('fieldMulti').hidden=!multi;$('fieldB').hidden=t==='describe'||t==='alpha';
  $('fieldA').firstChild.textContent=t==='ttest'?'집단 구분 (범주)':t==='ols'?'결과 변수 (Y)':t==='alpha'?'':'변수 A';
  $('fieldA').hidden=t==='alpha';
  $('fieldB').firstChild.textContent=t==='ttest'?'비교할 값 (숫자)':'변수 B';
  $('fieldMulti').firstChild.textContent=t==='ols'?'예측변수 X (여러 개 선택)':'문항 (여러 개 선택)';
}
function table(head,rows){return `<div class="st-table"><table><thead><tr>${head.map(h=>`<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`}
function render(html,text){$('result').innerHTML=`${html}${text?`<p class="st-interpret">${esc(text)}</p><button type="button" class="st-ghost" id="copyResult">해석 문장 복사</button>`:''}`;
  const btn=$('copyResult');if(btn)btn.addEventListener('click',()=>navigator.clipboard?.writeText(text).then(()=>{btn.textContent='복사됨'}).catch(()=>{}));}

function run(){
  if(!data)return;
  const t=$('analysisType').value,a=column($('colA').value),b=column($('colB').value);
  const multi=[...$('colMulti').selectedOptions].map(o=>column(o.value)).filter(Boolean);
  try{
    if(t==='describe'){if(!a.numeric)throw new Error('no_numeric_values');const s=describe(a.values);
      render(table(['항목','값'],[['응답 수',s.n],['결측',s.missing],['평균',n(s.mean)],['표준편차',n(s.sd)],['중앙값',n(s.median)],['1사분위',n(s.q1)],['3사분위',n(s.q3)],['최솟값',n(s.min)],['최댓값',n(s.max)]]),`${a.name}의 평균은 ${n(s.mean,2)}, 표준편차는 ${n(s.sd,2)}입니다(응답 ${s.n}건).`);return}
    if(t==='ttest'){if(!b.numeric)throw new Error('no_numeric_values');const groups=[...new Set(a.values.filter(v=>v!==null).map(String))];
      if(groups.length!==2){$('result').innerHTML=`<p class="st-warn">집단 구분 변수에는 범주가 정확히 2개여야 합니다(현재 ${groups.length}개).</p>`;return}
      const pick=g=>b.values.filter((v,i)=>String(a.values[i])===g&&Number.isFinite(v));const r=welchTTest(pick(groups[0]),pick(groups[1]));
      render(table(['집단','N','평균'],[[groups[0],r.nA,n(r.meanA)],[groups[1],r.nB,n(r.meanB)]])+table(['t','자유도','p','Cohen\'s d'],[[n(r.t),n(r.df,1),fmtP(r.p),n(r.cohenD)]]),interpret(r).replace('두 집단',`${josa(groups[0],'과','와')} ${groups[1]}`));return}
    if(t==='crosstab'){const r=crosstab(a.values,b.values);
      render(table([`${a.name} \\ ${b.name}`,...r.cols],r.rows.map((row,i)=>[row,...r.table[i]]))+table(['χ²','자유도','p','Cramér\'s V'],[[n(r.chi2),r.df,fmtP(r.p),n(r.cramersV)]]),interpret(r));return}
    if(t==='pearson'){if(!a.numeric||!b.numeric)throw new Error('no_numeric_values');const r=pearson(a.values,b.values);
      render(table(['r','N','t','p'],[[n(r.r),r.n,n(r.t),fmtP(r.p)]]),interpret(r));return}
    if(t==='ols'){const xs=multi.filter(c=>c.numeric&&c.name!==a.name);if(!a.numeric)throw new Error('no_numeric_values');const r=olsRegression(a.values,xs.map(c=>c.values),xs.map(c=>c.name));
      render(table(['변수','계수 b','표준오차','t','p'],r.coefs.map(c=>[c.name,n(c.b),n(c.se),n(c.t),fmtP(c.p)]))+table(['N','R²','수정 R²','F','p(F)'],[[r.n,n(r.r2),n(r.adjR2),n(r.F),fmtP(r.pF)]]),interpret(r));return}
    if(t==='alpha'){const items=multi.filter(c=>c.numeric);const r=cronbachAlpha(items.map(c=>c.values));
      render(table(['문항 수','응답 수','Cronbach α'],[[r.k,r.n,n(r.alpha)]]),interpret(r));return}
  }catch(e){$('result').innerHTML=`<p class="st-warn">${esc(message(e))}</p>`}
}

function evidence(){
  const series=$('evSeries').value.split(/\n/).map(l=>l.split(/[,\t]/).map(s=>s.trim().replace(/,/g,''))).filter(p=>p.length>=2&&p[0]).map(([y,v])=>({year:Number(y),value:Number(v)}));
  const region=$('evRegion').value.trim(),ind=$('evIndicator').value.trim(),unit=$('evUnit').value.trim(),source=$('evSource').value.trim(),tbl=$('evTable').value.trim();
  if(!ind||!source){$('evidenceOut').innerHTML='<p class="st-warn">지표 이름과 출처 기관은 꼭 넣어 주세요. 출처 없는 숫자는 사업계획서 근거로 쓰기 어렵습니다.</p>';return}
  try{const g=growth(series);const dir=g.change>=0?'증가':'감소';
    const cite=`(출처: ${source}${tbl?`, 「${tbl}」`:''}, ${g.first.year}·${g.last.year}년 기준)`;
    const text=`${region?region+'의 ':''}${josa(ind,'은','는')} ${g.first.year}년 ${n(g.first.value,0)}${unit}에서 ${g.last.year}년 ${josa(n(g.last.value,0)+unit,'으로','로')} ${g.years}년간 ${n(Math.abs(g.change),0)}${unit}(${n(Math.abs(g.pct)*100,1)}%) ${dir}하였으며${Number.isFinite(g.cagr)?`, 연평균 ${n(Math.abs(g.cagr)*100,2)}% ${g.cagr>=0?'증가':'감소'}한 것으로 나타난다`:''} ${cite}.`;
    $('evidenceOut').innerHTML=table(['기간','변화량','증감률','연평균 증감률'],[[`${g.first.year}→${g.last.year}`,`${n(g.change,0)}${unit}`,`${n(g.pct*100,1)}%`,Number.isFinite(g.cagr)?`${n(g.cagr*100,2)}%`:'—']])+`<p class="st-interpret">${esc(text)}</p><button type="button" class="st-ghost" id="copyEvidence">문단 복사</button><p class="st-note">제출 전 원 통계표에서 숫자와 기준연도를 한 번 더 확인하세요.</p>`;
    $('copyEvidence').addEventListener('click',e=>navigator.clipboard?.writeText(text).then(()=>{e.target.textContent='복사됨'}).catch(()=>{}));
  }catch(e){$('evidenceOut').innerHTML=`<p class="st-warn">${esc(message(e))}</p>`}
}

$('engineVersion').textContent=STATS_ENGINE_VERSION;
$('loadData').addEventListener('click',async()=>{const f=$('csvFile').files?.[0];if(f){if(f.size>5*1024*1024){$('dataSummary').textContent='파일이 너무 큽니다(최대 5MB).';return}load(await f.text())}else load($('csvText').value)});
$('loadSample').addEventListener('click',()=>{$('csvText').value=SAMPLE;load(SAMPLE)});
$('analysisType').addEventListener('change',layout);
$('runAnalysis').addEventListener('click',run);
$('makeEvidence').addEventListener('click',evidence);

// EKODI-AI-ACCOUNT-001: same login indicator as /ai (sign-in state only, handled in account.js).
bootAccount(document.getElementById('aiAccount'));
