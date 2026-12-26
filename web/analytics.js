// Inputs are dated aggregate counts. Integer days are UTC offsets from 1 September 2025.
export const DAY=86400000, ORIGIN=Date.UTC(2025,8,1);
export const iso=d=>new Date(ORIGIN+d*DAY).toISOString().slice(0,10);
export const sum=a=>a.reduce((s,v)=>s+v,0);
export const avg=a=>a.length?sum(a)/a.length:0;
export function quantile(arr,p){
  const xs=[...arr].sort((a,b)=>a-b), t=(xs.length-1)*p, i=Math.floor(t);
  if(!xs.length) return null;
  return xs[i]+(xs[Math.ceil(t)]-xs[i])*(t-i);
}
const median=a=>quantile(a,.5);
const sameWeekday=(history,day)=>history.filter(([d])=>(day-d)%7===0).map(r=>r[1]);
// Ridge fit with seven weekday offsets, shrunk toward a robust overall location.
// Each point can affect only later dates. The prediction is conditional on reporting.
export function fit(history){
  if(history.length<21) throw Error('Use at least 21 reporting days.');
  const train=history.slice(-56), values=train.map(r=>r[1]);
  const centre=median(values),limit=quantile(values,.9);
  const offsets=Array.from({length:7},(_,i)=>{
    const matches=sameWeekday(train,i);
    return sum(matches.map(y=>Math.min(y,limit)-centre))/(matches.length+4);
  });
  return day=>Math.max(0,Math.round(centre+offsets[((day%7)+7)%7]));
}
// Each scored date is strictly later than the forecast origin.
// No missing day enters the numerator, denominator or training as a zero.
function atOrigin(train,test,end,trainer=fit){
  if(train.length<28||!test.length)return null;
  const predict=trainer(train),base=median(train.slice(-28).map(r=>r[1]));
  const errors=test.map(([d,y])=>Math.abs(y-predict(d)));
  const baseline=test.map(([d,y])=>Math.abs(y-(sameWeekday(train,d).at(-1)??base)));
  const total=sum(test.map(r=>r[1]));
  return {cut:end-30,end,n:test.length,mae:avg(errors),naive:avg(baseline),
    wape:total?100*sum(errors)/total:null,naiveWape:total?100*sum(baseline)/total:null,
    radius:Math.ceil(quantile(errors,.8))};
}
export function evaluate(history){
  let first=history.length;
  for(let i=history.length-1;i>=28;i--){
    const end=history[i][0];
    while(first>0 && history[first-1][0]>end-30)first--;
    if(first<28)break;
    if(i-first+1>=28)return atOrigin(history.slice(0,first),history.slice(first,i+1),end);
  }
  return null;
}
// Separate sensitivity analysis. Show incomplete windows instead of dropping
// unfavourable periods. Do not use them to calibrate the displayed range.
export function windows(history,trainer=fit){
  const result=[];
  for(let i=0;i<3;i++){
    const end=history.at(-1)[0]-30*i,cut=end-30;
    const train=history.filter(([d])=>d<=cut);
    if(train.length<28)break;
    const test=history.filter(([d])=>d>cut&&d<=end);
    result.push(atOrigin(train,test,end,trainer)??{cut,end,n:0,mae:null,naive:null,wape:null,naiveWape:null});
  }
  return result;
}
export function capacityPlan(days,n){
  if(!Number.isSafeInteger(n)||n<0||n>99999999)return null;
  const extra=days.map(v=>Math.max(v.y-n,0));
  return {extra,first:days.find(v=>v.y>n)?.d,peak:Math.max(...extra),
    over:extra.filter(x=>x>0).length,total:sum(extra)};
}
export function forecast(history){
  const end=history.at(-1)[0],predict=fit(history),evaluation=evaluate(history);
  const values=history.slice(-28).map(r=>r[1]);
  const typical=median(values),threshold=Math.ceil(Math.max(1,typical*1.25));
  const days=Array.from({length:30},(_,i)=>{
    const d=end+i+1, y=predict(d);
    return {d,y,lo:evaluation?Math.max(0,y-evaluation.radius):null,
      hi:evaluation?y+evaluation.radius:null,spike:y>=threshold};
  });
  return {days,evaluation,typical,threshold,end,total:sum(days.map(r=>r.y))};
}
export function check(history,observed){
  if(!Number.isSafeInteger(observed)||observed<0||observed>99999999)
    throw Error('Enter a whole aggregate count from 0 to 99,999,999.');
  const values=history.slice(-28).map(r=>r[1]);
  if(values.length<14)return null;
  const expected=median(values),mad=median(values.map(y=>Math.abs(y-expected)));
  const spread=Math.max(1,1.4826*mad,Math.sqrt(expected));
  const score=(observed-expected)/spread;
  return {expected,score,observed,low:Math.max(0,Math.ceil(expected-3*spread)),
    high:Math.floor(expected+3*spread),flag:Math.abs(score)>3};
}
export function review(history){
  return history.map(([d,y],i)=>({d,...check(history.slice(Math.max(0,i-28),i),y)})).slice(14).reverse();
}
export function parseSeries(input){
  if(input.length>100000) throw Error('Choose a CSV under 100 KB.');
  const lines=input.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
  // Accept quoted fields from the app's own CSV downloads. Embedded quotes,
  // extra columns, formulas and multiline values stay invalid.
  const fields=line=>line.trim().split(',').map(token=>token.replace(/^"([^"]*)"$/, '$1')).join(',');
  if(fields(lines.shift())!=='date,count')throw Error('Use only two columns with the exact header date,count.');
  if(lines.length<21||lines.length>1096)throw Error('Provide 21 to 1,096 daily totals for one area.');
  const seen=new Set(),rows=lines.map((line,i)=>{
    const m=/^(\d{4}-\d{2}-\d{2}),(\d{1,8})$/.exec(fields(line));
    if(!m)throw Error('Row '+(i+2)+' needs YYYY-MM-DD and a whole count of up to eight digits.');
    const time=Date.parse(m[1]+'T00:00:00Z'),d=(time-ORIGIN)/DAY;
    if(!Number.isFinite(time)||iso(d)!==m[1]||time<Date.UTC(2009,0,1)||time>Date.now()+19800000)
      throw Error('Row '+(i+2)+' has an invalid or future date.');
    if(seen.has(d))throw Error('Duplicate date at row '+(i+2)+'. Use one daily total.');
    seen.add(d);
    return [d,Number(m[2])];
  }).sort((a,b)=>a[0]-b[0]);
  if(rows.at(-1)[0]-rows.at(-21)[0]>60)throw Error('Too many gaps. Provide at least 21 recent reports within 61 days.');
  return rows;
}
