import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync,statSync} from 'node:fs';
import {forecast,review,check,parseSeries,fit,iso,sum,evaluate} from '../web/analytics.js';
const load=file=>JSON.parse(readFileSync('web/'+file+'.json','utf8'));
const {areas,start,report}=load('snapshot'),{paths}=load('india');
const codes=Object.keys(areas).filter(k=>k!=='IN');
const national=areas.IN.series;
test('unique boundaries and coverage arithmetic match all 36 regions',()=>{
  assert.equal(iso(0),start);assert.equal(report,'2026-06-30');
  assert.equal(codes.length,36);assert.deepEqual(Object.keys(paths).sort(),[...codes].sort());
  assert.equal(new Set(Object.values(paths)).size,36);
  for(const c of codes){
    const {rate,holders,pop}=areas[c];
    assert.match(paths[c],/^M[0-9MZ, ]+Z$/);
    assert.equal(rate,Number((holders/pop*100).toFixed(2)));
  }
  assert.equal(codes.filter(c=>areas[c].rate<areas.IN.rate).length,19);
  assert.equal(sum(codes.map(c=>areas[c].pop)),areas.IN.pop);
  assert.equal(areas.IN.holders-sum(codes.map(c=>areas[c].holders)),3);
});
test('missing dates are omitted, reporting totals reconcile',()=>{
  assert.equal(national.length,79);
  for(const [day,count] of national)
    assert.equal(sum(codes.map(c=>areas[c].series.find(v=>v[0]===day)?.[1]??0)),count);
});
test('30 daily estimates with nonnegative ranges for every area',()=>{
  for(const {series} of Object.values(areas)){
    const f=forecast(series);assert.equal(f.days.length,30);
    f.days.forEach(({d,y,lo,hi,spike},i)=>{
      assert.equal(d,f.end+1+i);assert.ok(Number.isInteger(y)&&y>=0);
      assert.ok(lo===null?hi===null:lo<=y&&y<=hi);assert.equal(spike,y>=f.threshold);
    });
    assert.equal(f.total,sum(f.days.map(x=>x.y)));
  }
});
test('national test is chronological and metrics reproducible',()=>{
  const e=evaluate(national);
  assert.equal(iso(e.cut),'2025-10-20');assert.equal(iso(e.end),'2025-11-19');
  assert.equal(e.n,30);assert.equal(e.wape.toFixed(1),'58.2');assert.equal(e.naiveWape.toFixed(1),'68.0');
  const train=national.filter(r=>r[0]<=e.cut),predict=fit(train);
  const test=national.filter(r=>r[0]>e.cut&&r[0]<=e.end);
  assert.equal(sum(test.map(([d,y])=>Math.abs(y-predict(d))))/30,e.mae);
  assert.equal(evaluate(national.slice(0,21)),null);
});
test('flat history, zero counts and both tails',()=>{
  const flat=Array.from({length:60},(_,i)=>[i,100]);
  assert.equal(check(flat,0).flag,true);assert.equal(check(flat,200).flag,true);assert.equal(check(flat,130).flag,false);
  assert.equal(forecast(flat).total,3000);
  assert.equal(forecast(flat.map(([i])=>[i,0])).evaluation.wape,null);
  for(const x of [NaN,Infinity,-1,1.1,100000000,'2',null])assert.throws(()=>check(flat,x));
});
test('later observations cannot affect historical quality decisions',()=>{
  assert.deepEqual(review(national).slice(1),review(national.slice(0,-1)));
  assert.equal(review(national).filter(x=>x.flag).length,5);
});
test('CSV dates, counts, sorting, schema, limits and invalid records',()=>{
  const csv='date,count\n'+national.map(([d,y])=>iso(d)+','+y).reverse().join('\n');
  assert.deepEqual(parseSeries(csv),national);
  for(const bad of [csv+'\n2025-09-01,1',csv+'\n2025-02-29,1',csv+'\n2038-12-31,1',csv+'\n2025-10-11,=2+2',
    csv+'\n2025-10-11,123456789012',csv.replace('date,count','date,count,id'),'date,count\n2025-01-01,2','a'.repeat(100001)])
    assert.throws(()=>parseSeries(bad));
});
test('public payload size and file boundaries',()=>{
  const files=readdirSync('web');
  assert.ok(sum(files.map(f=>statSync('web/'+f).size))<160000);
  assert.ok(files.every(f=>/\.(js|json|txt|html|css|svg)$/.test(f)));
  assert.equal(files.some(f=>f.startsWith('.')),false);
});

test('the quoted UTF-8 CSV download imports unchanged',()=>{
  const csv='\uFEFF'+[['date','count'],...national.map(([d,y])=>[iso(d),y])]
    .map(row=>row.map(s=>'"'+String(s)+'"').join(',')).join('\r\n');
  assert.deepEqual(parseSeries(csv),national);
  assert.throws(()=>parseSeries(csv+'\r\n"2025-10-11","=2+2"'));
  assert.throws(()=>parseSeries(csv.replace('"date","count"', '"date,count"')));
});

import {capacityPlan,windows} from '../web/analytics.js';
test('capacity totals, fractional, empty and boundary values',()=>{
  const days=[{d:5,y:100},{d:6,y:101},{d:7,y:114}];
  assert.deepEqual(capacityPlan(days,100),{extra:[0,1,14],first:6,peak:14,over:2,total:15});
  assert.equal(capacityPlan(days,0).total,315);
  assert.equal(capacityPlan(days,99999999).over,0);
  for(const invalid of [-1,1.5,null,NaN,100000000,'1'])assert.equal(capacityPlan(days,invalid),null);
});
test('rolling tests use strictly prior information and preserve missing windows',()=>{
  const series=Array.from({length:90},(_,i)=>[i,100+i]);
  const original=windows(series);
  const changed=windows(series.concat([[119,0]]));
  assert.equal(original.length,2);
  assert.equal(changed[0].n,1);
  const gap=windows(series.concat([[150,100]]));
  assert.equal(gap[1].n,0);assert.equal(gap[1].wape,null);
  const altered=series.map(([d,y])=>[d,d>59?0:y]);
  assert.deepEqual(windows(altered)[1],original[1]);
  assert.equal(windows(altered)[0].naiveWape,null);
  assert.equal(windows(series.slice(0,28)).length,0);
});
test('every eligible primary test is the latest well-reported window',()=>{
  for(const {series} of Object.values(areas)){
    const eligible=series.map(([d])=>d).filter(end=>
      series.filter(([d])=>d<=end-30).length>=28 &&
      series.filter(([d])=>d>end-30&&d<=end).length>=28);
    assert.equal(evaluate(series)?.end,eligible.at(-1));
  }
});
test('non-daily, duplicate and unsafe input is rejected and optional dates stay absent',()=>{
  const line=d=>iso(d)+',1';
  const valid=Array.from({length:21},(_,i)=>line(i));
  const csv=rows=>['date,count',...rows].join('\n');
  for(const extra of ['2025-12-01,-1','2025-12-01,1.5','2025-12-01,1,2','2025-12-01,100000000000',valid[0],'2025-12-01, 2','2008-12-31,0'])
    assert.throws(()=>parseSeries(csv([...valid,extra])));
  assert.throws(()=>parseSeries(csv([...valid.slice(1),line(100)])));
  assert.throws(()=>parseSeries(csv(Array(1097).fill(line(1)))));
  assert.equal(parseSeries(csv([...valid.slice(1),line(61)])).length,21);
});
