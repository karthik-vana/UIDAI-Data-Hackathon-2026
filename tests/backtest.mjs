import {readFileSync} from 'node:fs';
import {iso,windows,quantile,evaluate} from '../web/analytics.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const {areas}=JSON.parse(readFileSync(new URL('../web/snapshot.json',import.meta.url)));
const median=a=>quantile(a,.5);
// Challenger uses the median of each weekday, with a pooled fallback.
function challenger(train){
  const last=train.slice(-56),base=median(last.map(a=>a[1]));
  return d=>Math.round(median(last.filter(([t])=>(d-t)%7===0).map(a=>a[1]))??base);
}
test('compare the deployed model, weekday baseline and median challenger',()=>{
  const scores=[];
  for(const [region,{series}] of Object.entries(areas)){
    const alternative=windows(series,challenger),folds=windows(series);
    folds.forEach(({cut,end,n,mae,naive,wape,naiveWape},i)=>{
      assert.equal(end-cut,30);
      if(i)assert.equal(end,folds[i-1].cut);
      assert.equal(n,series.filter(([d])=>d>cut&&d<=end).length);
      assert.ok(series.filter(([d])=>d<=cut).length>=28);
      if(!n)return;
      assert.ok([mae,naive,alternative[i].mae].every(x=>Number.isFinite(x)&&x>=0));
      scores.push({region,start:iso(cut+1),end:iso(end),n,mae,naive,wape,naiveWape,
        challengerMAE:alternative[i].mae,challengerWAPE:alternative[i].wape});
    });
  }
  const india=scores.filter(s=>s.region==='IN');
  assert.deepEqual(india.map(s=>s.n),[11,19,19]);
  const dense=Object.values(areas).map(a=>evaluate(a.series)).filter(Boolean);
  const local=scores.filter(s=>s.region!=='IN');
  console.log(JSON.stringify({india,regionalWindows:local.length,challengerWins:local.filter(s=>s.challengerMAE<s.mae).length,
    denseTests:dense.length,denseModelWins:dense.filter(e=>e.mae<e.naive).length},null,2));
});
