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
