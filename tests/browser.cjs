// Run against a locally served, unmodified web/ on the standard GitHub runner.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const base='http://127.0.0.1:8000/';
const errors=[],violations=new Set();
const csv='date,count\n'+Array.from({length:28},(_,i)=>'2025-12-'+String(i+1).padStart(2,'0')+',100').join('\n');
async function readExport(page,button='#export'){
  const [dl]=await Promise.all([page.waitForEvent('download'),page.click(button)]);
  const text=await fs.readFile(await dl.path(),'utf8');
  return text.trim().split(/\r?\n/);
}
async function audit(page,name){
  const result=await page.evaluate(async()=>{
    const run=await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
    return run.violations.map(v=>[v.id,v.nodes.length,v.nodes[0].target,v.nodes[0].failureSummary]);
  });
  for(const item of result)violations.add(name+' '+JSON.stringify(item));
  console.log('Accessibility scan',name,result.length,'rule violations');
}
async function smoke(browser,width){
  const context=await browser.newContext({viewport:{width,height:860},reducedMotion:'reduce',acceptDownloads:true});
  if(width===320||width===1366)await context.addInitScript({path:require.resolve('axe-core/axe.min.js')});
  const page=await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(![base,'blob:','data:'].some(p=>r.url().startsWith(p)))errors.push('unexpected external request')});
  const $=s=>page.locator(s);
  const fit=async label=>{
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    assert.equal(overflow,0,label+' horizontal overflow at '+width);
  };
  await page.goto(base);
  await $('#list .rank').first().waitFor();
  console.log('Width',width,'ms to ranking',await page.evaluate(()=>Math.round(performance.now())));
  await fit('coverage');
  assert.equal(await $('.area').count(),36);
  assert.equal(await $('.rank').count(),36);
  if(width===320||width===1366)await audit(page,'coverage');
  await $('#zoomIn').click();assert.ok(await $('#zoomOut').isEnabled());
  await $('#zoomOut').click();await $('#zoomIn').click();await $('#reset').click();
  assert.ok(await $('#zoomOut').isDisabled());
  await $('#about').click();await $('#dialog[open]').waitFor();await page.keyboard.press('Escape');
  await $('#help').click();await $('#close').click();
  await $('.area[data-code="AN"]').focus();await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.code),'AP');
  await page.keyboard.press('Enter');await $('#back').waitFor();await fit('details');
  await $('#back').click();await $('#find').waitFor();
  await $('#sort').selectOption('high');assert.equal(await $('.rank').first().getAttribute('data-rank'),'LD');
  await $('#sort').selectOption('name');assert.equal(await $('.rank').first().getAttribute('data-rank'),'AN');
  await $('#sort').selectOption('below');assert.equal(await $('.rank').count(),19);
  await $('#find').fill('unknown');assert.ok(await $('#export').isDisabled());
  await $('#find').fill('Nagaland');await $('.rank').click();await $('#back').click();
  assert.equal(await $('#sort').inputValue(),'below');assert.equal(await $('#find').inputValue(),'Nagaland');
  const filtered=await readExport(page);assert.equal(filtered.length,2);assert.match(filtered[1],/-32.18/);
  await $('#clear').click();assert.equal(await $('.rank').count(),36);
  await $('[data-rank="AP"]').click();await $('#plan').click();
  await $('#capacity').waitFor();assert.equal(await $('#region').inputValue(),'AP');
  await $('#region').selectOption('IN');await fit('forecast');
  await $('#method').click();await $('#close').click();
  await $('summary').click();assert.equal(await $('.folds tbody tr').count(),3);
  if(width===320||width===1366)await audit(page,'forecast');
  await $('#capacity').fill('-1');assert.ok(await $('#export').isDisabled());
  await $('#capacity').fill('0');assert.match(await $('#capacityResult').innerText(),/30 days/);
  const schedule=await readExport(page);assert.equal(schedule.length,31);assert.match(schedule[0],/extra_slots/);
  await $('#median').click();assert.equal(await $('#capacity').inputValue(),'47850');
  await $('[data-tab="quality"]').click();await $('#observed').waitFor();await fit('quality');
  await $('#observed').fill('150000');assert.match(await $('#verdict').innerText(),/Unusually high/);
  await $('#flags').check();assert.equal(await $('#checks tr').count(),5);
  await $('[data-review]').first().check();assert.match(await $('#pending').innerText(),/4 of 5/);
  const reviews=await readExport(page);assert.equal(reviews.length,6);assert.match(reviews[1],/checked/);
  if(width===320||width===1366)await audit(page,'quality');
  const upload=buffer=>$('#csv').setInputFiles({name:'counts.csv',mimeType:'text/csv',buffer:Buffer.from(buffer)});
  const apply=async()=>{
    await $('#apply:enabled').waitFor();
    await $('#apply').click();
    await $('#dialog').waitFor({state:'hidden'});
  };
  const checkDialog=async()=>{
    const bounds=await page.evaluate(()=>{
      const d=document.querySelector('dialog'),a=d.querySelector('#apply').getBoundingClientRect();
      const close=d.querySelector('#close').getBoundingClientRect(),body=d.querySelector('.modal-body');
      return [close.top>=0,a.bottom<=innerHeight,body.clientHeight>0,body.scrollWidth<=body.clientWidth,d.scrollWidth<=d.clientWidth];
    });
    assert.ok(bounds.every(Boolean),'Dialog overflow at '+width+': '+bounds);
  };
  if(width===320)await page.setViewportSize({width,height:480});
  await $('#upload').click();await fit('dialog');await checkDialog();
  assert.ok(await $('#apply').isDisabled());
  if(width===320||width===1366)await audit(page,'file dialog');
  const example=await readExport(page,'#example');assert.equal(example.length,80);
  await upload('invalid,count\n1,2');await $('#problem:not(:empty)').waitFor();
  assert.ok(await $('#apply').isDisabled());
  await upload(example.join('\n'));await $('#apply:enabled').waitFor();
  assert.match(await $('#preview').innerText(),/40,41,308 enrolments/);
  await checkDialog();
  await $('#cancel').click();assert.equal(await $('.tag').innerText(),'Historical data');
  assert.match(await $('#pending').innerText(),/4 of 5/);
  await $('#upload').click();
  const spreadsheet=example.slice(1).map(s=>s.replace(/"/g,'').replace(/^(\d{4})-(\d\d)-(\d\d)/,'$3-$2-$1'));
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),$('#csv').click()]);
  await picker.setFiles({name:'spreadsheet.csv',mimeType:'text/csv',buffer:Buffer.from('Date,Count\r\n'+spreadsheet.join('\r\n'))});
  await $('#apply:enabled').waitFor();
  assert.match(await $('#preview').innerText(),/79 reported dates · 43 missing days/);
  await apply();
  assert.equal(await $('.tag').innerText(),'Local CSV');
  assert.deepEqual(await readExport(page,'#original'),example);
  await $('#upload').click();await $('#byText').click();
  await $('#paste').fill('date\tcount\n04/05/2025\t101\n06/05/2025\t102');
  assert.match(await $('#problem').innerText(),/ambiguous/);
  assert.ok(await $('#apply').isDisabled());
  await $('#dateOrder').selectOption('dmy');await $('#apply:enabled').waitFor();
  assert.match(await $('#preview').innerText(),/203 enrolments/);
  await checkDialog();
  if(width===320||width===1366)await audit(page,'paste dialog');
  await $('#paste').fill('date,count\n2025-10-01,1\n2025-10-01,2');
  assert.ok(await $('#apply').isDisabled());
  await page.keyboard.press('Escape');assert.equal(await $('.tag').innerText(),'Local CSV');
  await $('#upload').click();await upload('date,count\n2025-12-01,1\n2025-12-03,2');
  await apply();assert.equal(await $('#results tbody tr').count(),2);
  assert.equal(await $('#observed').count(),0);
  await $('[data-tab="forecast"]').click();await $('#results .info').filter({hasText:'Forecast unavailable'}).waitFor();
  assert.match(await $('#results .info').innerText(),/Forecast unavailable/);
  assert.equal(await $('#capacity').count(),0);
  await $('#restore').click();assert.equal(await $('.tag').innerText(),'Historical data');
  if(width===320)await page.setViewportSize({width,height:860});
  await $('[data-tab="quality"]').click();await $('#observed').waitFor();
  await $('#upload').click();await upload(csv);
  await apply();await $('#flags').check();assert.ok(await $('#export').isDisabled());
  await $('[data-tab="forecast"]').click();await $('#capacity').waitFor();
  assert.equal(await $('#capacity').inputValue(),'100');
  await $('#region').selectOption('AP');assert.equal(await $('.tag').innerText(),'Historical data');
  await $('[data-tab="coverage"]').click();await $('#audit').click();await $('#observed').waitFor();
  assert.equal(await $('#region').inputValue(),'AP');
  if(width===1366){
    await $('[data-tab="coverage"]').click();await $('#back').waitFor();
    await $('#upload').click();await $('#byText').click();await $('#paste').fill(csv);
    await apply();await $('#capacity').waitFor();
    assert.equal(await $('#region').inputValue(),'AP');
    assert.equal(await $('#capacity').inputValue(),'100');
    await page.route('**/india.json',route=>route.abort());
    await page.goto(base+'?failure=map');await $('#find').waitFor();
    assert.equal(await $('.area').count(),0);assert.equal(await $('.rank').count(),36);
    await page.route('**/snapshot.json',route=>route.abort());
    await page.reload();await $('#retry').waitFor();
    await page.unrouteAll();await $('#retry').click();await $('#find').waitFor();
  }
  await context.close();console.log('Passed journeys',width);
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    for(const width of [320,390,768,1024,1366])await smoke(browser,width);
    assert.deepEqual(errors,[]);
    assert.deepEqual([...violations],[]);
  }finally{
    for(const issue of violations)console.log('Accessibility finding',issue);
    await browser.close();
  }
})().catch(err=>{console.error(err);process.exitCode=1});
