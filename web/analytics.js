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
export const eligible=rows=>rows.length>=21&&rows.at(-1)[0]-rows.at(-21)[0]<=60;
export function parseDaily(input,order='auto'){
  if(new TextEncoder().encode(input).length>100000)throw Error('Use a UTF-8 file up to 100 KB.');
  const lines=input.replace(/^\uFEFF/,'').replace(/[\r\n]+$/,'').split(/\r\n?|\n/);
  const header=lines.shift();
  const cell=s=>s.trim().replace(/^"([^"]*)"$/,'$1').trim();
  const sep=[',',';','\t'].find(ch=>{
    const h=header.split(ch).map(t=>cell(t).toLowerCase());
    return h.length===2&&h[0]==='date'&&h[1]==='count';
  });
  if(!sep)throw Error('Use only two columns with the header date,count. Comma, semicolon and tab separators work.');
  if(lines.length<1||lines.length>1096)throw Error('Provide 1 to 1,096 daily totals for one region.');
  let dmy=false,mdy=false,ambiguous=false;
  const data=lines.map((s,i)=>{
    const fail=msg=>{throw Error('Row '+(i+2)+' needs '+msg)};
    const a=s.split(sep);
    if(a.length!==2)fail('two values. Write counts without thousands separators.');
    const [date,count]=a.map(cell);
    if(!/^\d{1,8}$/.test(count))fail('a whole count between 0 and 99,999,999 without commas.');
    const isoDate=/^(\d{4})-(\d\d)-(\d\d)$/.exec(date);
    if(isoDate)return [true,+isoDate[2],+isoDate[3],+isoDate[1],+count];
    const m=/^(\d{1,2})([-/])(\d{1,2})\2(\d{4})$/.exec(date);
    if(!m)fail('a date like 2025-09-01 or 01/09/2025.');
    const x=+m[1],y=+m[3];
    if(!x||!y||x>31||y>31||x>12&&y>12)fail('a valid calendar date.');
    if(x>12)dmy=true;
    if(y>12)mdy=true;
    if(x!==y)ambiguous=true;
    return [false,x,y,+m[4],+count];
  });
  if(dmy&&mdy)throw Error('Mixed date formats. Use YYYY-MM-DD throughout.');
  if(order==='auto'&&!dmy&&!mdy&&ambiguous)throw Error('Dates are ambiguous. Select a date order above.');
  const dayFirst=order==='dmy'||order==='auto'&&dmy;
  const seen=new Set();
  return data.map(([standard,x,y,year,n],i)=>{
    const month=!standard&&dayFirst?y:x,day=!standard&&dayFirst?x:y;
    const t=Date.UTC(year,month-1,day),d=(t-ORIGIN)/DAY;
    if(year<2009||t>Date.now()+19800000||new Date(t).getUTCDate()!==day||month<1||month>12)
      throw Error('Row '+(i+2)+' has an invalid or future date. Check the date order.');
    if(seen.has(d))throw Error('Duplicate date at row '+(i+2)+'. Use one total per date.');
    seen.add(d);
    return [d,n];
  }).sort((a,b)=>a[0]-b[0]);
}
export function parseSeries(input){
  const rows=parseDaily(input);
  if(!eligible(rows))throw Error('Provide at least 21 recent reports within 61 days.');
  return rows;
}
