import {icons} from './icons.js';
import {iso,forecast,review,check,parseDaily,eligible,ORIGIN,DAY,windows,capacityPlan} from './analytics.js';

const $=s=>document.querySelector(s);
const main=$('#main'), dialog=$('#dialog');
const icon=k=>`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const fmt=n=>n.toLocaleString('en-IN',{maximumFractionDigits:1});
const pct=n=>n.toFixed(2)+'%';
const dt=(d,year=false)=>new Date(ORIGIN+d*DAY).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:year?'numeric':undefined,timeZone:'UTC'});
const long=d=>dt(d,true);
const select=(id,label,options,chosen)=>`<label class="select"><span class="sr">${label}</span><select id="${id}">${options.map(([key,text])=>`<option value="${key}" ${key===chosen?'selected':''}>${text}</option>`).join('')}</select>${icon('ChevronDown')}</label>`;
const button=(id,name,key,classes='')=>`<button type="button" id="${id}" class="btn ${classes}">${icon(key)}${name}</button>`;
const card=(label,value,sub,ico,accent='green')=>`<article class="metric ${accent}"><div class="glyph">${icon(ico)}</div><div><h2>${label}</h2><strong>${value}</strong><div class="sub">${sub}</div></div></article>`;
const download=(rows,name)=>{
  const csv=rows.map(row=>row.map(s=>'"'+String(s??'').replaceAll('"','""')+'"').join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8;'}));
  const a=document.createElement('a');a.download=name?'samaveshi-'+name+'.csv':`samaveshi-${tab}-${tab==='coverage'?'india':region}${local&&tab!=='coverage'?'-local':''}.csv`;a.href=url;(dialog.open?dialog:document.body).append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  notify(`Exported ${rows.length-1} rows`);
};
let timer;
const checked=new Set();
let appointments=null;
function setSeries(series){
  local=series;
  checked.clear();
  flagsOnly=false;
  appointments=null;
}
const gapText=rate=>{
  const pp=+(rate-national).toFixed(2);
  return pp===0?'Same as India':Math.abs(pp).toFixed(2)+' percentage points '+(pp<0?'below':'above')+' India';
};
function notify(msg){clearTimeout(timer);$('#notice').textContent=msg;timer=setTimeout(()=>$('#notice').textContent='',3200)}
function modal(title,body){
  $('#modal').innerHTML=`<div class="row"><h2 id="modal-title">${title}</h2><button class="square" id="close" aria-label="Close">${icon('X')}</button></div>${body}`;
  $('#close').onclick=()=>dialog.close();
  dialog.onclose=()=>{if(!dialog.open)$('#modal').replaceChildren()};
  dialog.showModal();dialog.scrollTop=0;$('#close').focus();
}
dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
function notes(){
  modal('Data notes',`<h3>Coverage · 30 June 2026</h3>
  <p>UIDAI divides estimated living Aadhaar holders by projected 2026 population. People are counted at their current Aadhaar address. Migration and differences in the estimates can push the result above 100%. India’s published total is three higher than the sum of the regional estimates.</p>
  <p>We compare each rate with India’s 94.59% in percentage points. A gap suggests where to check access, age mix and population estimates. It cannot establish why coverage differs or how many people need a service. District denominators are unavailable.</p>
  <a href="https://www.uidai.gov.in/images/AadhaarSaturationReport.pdf" target="_blank" rel="noopener">UIDAI saturation report (updated periodically)</a>
  <h3>Map</h3><p>Survey of India boundaries via the <a href="https://nwdp.nwic.gov.in/dataset/state-boundary" target="_blank" rel="noopener">National Water Data Portal</a>. Simplified for display. Dots and leader lines make small areas easier to select. Arrow keys cycle through map regions. Press Enter to select. Search and ranking filters dim other regions. The colour bands are illustrative.</p>
  <h3>Enrolment activity · Sep–Dec 2025</h3><p>The original archive is truncated. We checked its rows against a fuller <a href="https://github.com/deeptalon/UIDAI_Data_Hackathon_2026/tree/c6a568e86fd072eca3754c9bc88693c588668bed" target="_blank" rel="noopener">public hackathon data mirror</a>. We removed exact repeats, harmonised state names, excluded unknown locations and used the later daily portion. Counts combine three age groups. National activity covers 79 of 122 dates. Gaps remain unknown. Some reports may combine multiple days.</p>
  <h3>Forecast and quality</h3><p>Each forecast fits seven weekday effects to up to 56 reports, caps unusually large training values and shrinks sparse estimates toward the median. The spike threshold is 25% above the median of the latest 28 reports. A high forecast is a reason to check capacity.</p>
  <p>The primary test needs at least 28 reports in 30 days and 28 earlier observations. Separate 30-day windows count only observed dates. These windows may overlap the primary test. MAE is average absolute error in enrolments. WAPE divides total absolute error by total actual enrolments. Lower is better. The baseline repeats each weekday’s last known count, falling back to the recent median if unavailable. Ranges use the 80th percentile of test errors and may miss future spikes.</p>
  <p>Quality checks use the previous 14–28 reported totals. The expected count is their median. Flags use three times the largest of 1, the square root of that median or 1.4826 times the median absolute deviation. A flag is a request to verify the report.</p>
  <p>Files are processed in this tab and cleared on reload. This independent project has no connection to a live UIDAI feed. <a href="./icons-LICENSE.txt">Icon credits</a></p>`);
}
$('.skip').onclick=e=>{e.preventDefault();main.focus()};
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
$('#help').onclick=notes;
let data,map,areas,codes,national,region='IN',tab,sort='low',query='',local=null,flagsOnly=false;
function coverageCSV(rows){
  download([['region','coverage_pct','difference_from_india_pp','projected_population','estimated_living_holders','as_of'],
    ...rows.map(c=>[areas[c].name,areas[c].rate,(areas[c].rate-national).toFixed(2),areas[c].pop,areas[c].holders,data.report])]);
}
const colours=['#ac4027','#f4ad60','#f4d994','#71c8b6','#157d75'];
const colour=rate=>colours[rate<80?0:rate<90?1:rate<95?2:rate<100?3:4];
function heading(title,sub,extras=''){
  return `<div class="heading"><div><h1>${title}</h1><p>${sub}</p></div><div class="actions">${extras}${button('export','Export CSV','Download','primary')}</div></div>`;
}
function go(next){
  if(next===tab)render();else location.hash=next;
}
function render(){
  if(!areas)return;
  if(dialog.open)dialog.close();
  tab=location.hash.slice(1);
  if(!['coverage','forecast','quality'].includes(tab))tab='coverage';
  document.querySelectorAll('[data-tab]').forEach(a=>a.dataset.tab===tab?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  document.title='Samaveshi Aadhaar · '+$('[aria-current]').textContent;
  if(tab==='coverage')coverage();else analysis();
  window.scrollTo(0,0);
}
const labelPoints={
  AN:[898,938,815,940],AP:[369,865],AR:[908,320],AS:[843,393],BR:[608,430],CG:[479,614],
  CH:[306,247,171,209],DH:[167,639,82,675],DL:[315,328,389,343],GA:[189,832,137,837],
  GJ:[118,553],HP:[317,211],HR:[271,313],JH:[601,509],JK:[263,135],KA:[251,846],
  KL:[267,1011,200,1027],LD:[145,998,75,990],LK:[321,89],MH:[275,682],ML:[794,429],
  MN:[891,458],MP:[345,539],MZ:[858,514,913,554],NL:[900,401,970,417],OD:[568,617],PB:[261,249],
  PY:[411,949,497,957],RJ:[179,401],SK:[700,354,680,291],TN:[346,990],TR:[825,496,765,526],
  TS:[385,741],UK:[387,268],UP:[441,420],WB:[671,532],IN:[0,0]};
function mapPanel(){
  if(!map)return '<div class="pad">Map unavailable. Use the full regional ranking to select an area.</div>';
  return `<div class="plot" id="plot">
    <div class="zoom">${[['zoomIn','Zoom in','Plus'],['zoomOut','Zoom out','Minus'],['reset','Reset map','Maximize2']].map(([id,title,key])=>`<button class="square" id="${id}" title="${title}" aria-label="${title}">${icon(key)}</button>`).join('')}</div>
    <svg role="group" aria-label="India. Select a state or union territory" viewBox="-35 -12 1080 1180" id="india">
    <g id="viewport">
    ${codes.map(c=>`<path class="area" data-code="${c}" role="button" tabindex="${c===(region==='IN'?codes[0]:region)?0:-1}" aria-describedby="mapkeys" aria-pressed="${c===region}" aria-label="${areas[c].name}, ${pct(areas[c].rate)}" d="${map.paths[c]}" fill="${colour(areas[c].rate)}" fill-rule="evenodd"/>`).join('')}
    ${codes.map(c=>{
      const [x,y,x1,y1]=labelPoints[c],external=!!x1,dark=areas[c].rate<80||areas[c].rate>=100;
      return `<g class="marker" data-code="${c}" aria-hidden="true">${external?`<path d="M${x} ${y} L${x1} ${y1}" stroke="#4a626e" stroke-width="1.8"/><circle cx="${x}" cy="${y}" r="9" fill="${colour(areas[c].rate)}" stroke="#284c59" stroke-width="2"/><rect x="${x1-28}" y="${y1-16}" width="56" height="32" rx="7" fill="white" stroke="#bccdcf"/>`:''}<text x="${x1||x}" y="${(y1||y)+8}" fill="${dark&&!external?'white':'#123548'}">${c==='LK'?'LA':c}</text></g>`;
    }).join('')}</g></svg>
    <div id="hint" hidden></div><span id="mapkeys" class="sr">Arrow keys move between regions. Enter or Space selects. Tab moves to the next control.</span>
    <div class="mapnote">${icon('MapPin')} Select a region</div></div>`;
}
function coverage(){
  const below=codes.filter(c=>areas[c].rate<national);
  const lowest=areas[below.sort((a,b)=>areas[a].rate-areas[b].rate)[0]];
  main.innerHTML=heading('Coverage overview','Compare Aadhaar coverage across all 36 states and union territories.',`<span class="date">${icon('CalendarDays')}30 Jun 2026</span>`+button('upload','Import CSV','Upload'))+
  `<section class="metrics">
  ${card('National coverage',pct(national),'Of projected population','Target')}
  ${card('Below national rate',below.length+' <small>of 36</small>','States and union territories','Layers','blue')}
  ${card('Largest coverage gap',(national-lowest.rate).toFixed(2)+' <small>pp</small>',lowest.name+' · '+pct(lowest.rate)+' coverage','MapPin','orange')}
  </section>
  <div class="grid">
    <section class="panel map"><div class="maphead">
      <div class="row"><h2>India coverage map</h2><button id="about" class="plain">${icon('Info')} How to read</button></div>
      <div class="legend">${['Below 80%','80–<90%','90–<95%','95–<100%','100%+'].map((s,i)=>`<span><i style="background:${colours[i]}"></i>${s.replace('<','&lt;')}</span>`).join('')}</div></div>
      ${mapPanel()}<div class="credit">Source · UIDAI, 30 Jun 2026 · Map by Survey of India via <a href="https://nwdp.nwic.gov.in/dataset/state-boundary">NWIC</a></div>
    </section>
    <section class="panel side" id="side" aria-label="Regional comparisons"></section>
  </div>
  <p class="explain">${icon('Info')}<span>“pp” means percentage points. Coverage can exceed 100% because population estimates and current addresses differ. Check local conditions before planning outreach.</span></p>`;
  $('#about').onclick=notes;
  $('#upload').onclick=importCSV;
  $('#export').onclick=()=>coverageCSV(filtered());
  if(map)bindMap();
  if(region==='IN')ranking();else details(region,false);
}
function filtered(){
  const q=query.toLowerCase().trim().replaceAll('&','and');
  return codes.filter(c=>[c,areas[c].name.replaceAll('&','and'),c==='LK'?'LA':''].some(s=>s.toLowerCase().includes(q))&&(sort!=='below'||areas[c].rate<national))
    .sort((a,b)=>sort==='name'?areas[a].name.localeCompare(areas[b].name):(sort==='high'?-1:1)*(areas[a].rate-areas[b].rate));
}
function mark(code){
  document.querySelectorAll('.area').forEach(el=>el.classList.toggle('selected',el.dataset.code===code));
}
function ranking(){
  choose('IN');mark(null);
  $('#side').innerHTML=`<div class="sidehead">
    <div class="row"><h2>Regional ranking</h2>${select('sort','Order regions',[['low','Lowest first'],['high','Highest first'],['below','Below India'],['name','A to Z']],sort)}</div>
    <label class="search">${icon('Search')}<input type="search" id="find" aria-label="Search states and union territories" placeholder="Search a state or territory" maxlength="80"></label>
    <div class="row muted"><span id="total" aria-live="polite"></span><button class="plain clear" id="clear">Reset filters</button><span>Coverage</span></div></div>
    <div id="list" class="list"></div>`;
  $('#clear').onclick=()=>{
    $('#find').value=query='';$('#sort').value=sort='low';list();$('#find').focus();
  };
  $('#find').value=query;
  $('#find').oninput=e=>{query=e.target.value;list()};
  $('#sort').onchange=e=>{sort=e.target.value;list()};
  list();
}
function list(){
  const filteredCodes=filtered();
  $('#total').textContent=filteredCodes.length+(filteredCodes.length===1?' region':' regions');
  $('#clear').hidden=!query&&sort==='low';
  document.querySelectorAll('#viewport [data-code]').forEach(el=>el.classList.toggle('dim',!filteredCodes.includes(el.dataset.code)));
  $('#export').disabled=!filteredCodes.length;
  const rows=filteredCodes.map((c,i)=>{
    const {name,rate}=areas[c];
    return `<tr><td class="rankno">${i+1}</td>
      <td><button class="rank" data-rank="${c}" aria-label="${name}, ${pct(rate)} coverage">${name}</button></td>
      <td><span class="track"><i style="width:${rate/110*100}%;background:${colour(rate)}"></i></span></td>
      <td><strong>${pct(rate)}</strong>${icon('ChevronRight')}</td></tr>`;
  }).join('');
  $('#list').innerHTML=rows?`<table aria-label="Regional ranking"><colgroup><col><col><col><col></colgroup><thead class="sr"><tr><th>Position</th><th>Region</th><th>Comparison bar</th><th>Coverage</th></tr></thead><tbody>${rows}</tbody></table>`:'<p class="pad">No matching region. Try another name or change the filter.</p>';
  $('#list').scrollTop=0;
  document.querySelectorAll('[data-rank]').forEach(el=>{
    el.onclick=()=>details(el.dataset.rank);
    el.onmouseenter=el.onfocus=()=>mark(el.dataset.rank);
    el.onmouseleave=el.onblur=()=>mark(region);
  });
}
function choose(c){
  if(region!==c){stopWatching();setSeries(null)}
  region=c;
}
function details(c,focus=true){
  choose(c);mark(c);$('#export').disabled=false;
  const {name,rate,holders,pop}=areas[c],below=rate<national;
  $('#export').onclick=()=>coverageCSV([c]);
  document.querySelectorAll('.area').forEach(el=>{
    el.setAttribute('aria-pressed',String(el.dataset.code===c));
    el.tabIndex=el.dataset.code===c?0:-1;
    el.classList.remove('dim');
  });
  document.querySelectorAll('.marker').forEach(el=>el.classList.remove('dim'));
  $('#side').innerHTML=`<div class="detail">
    <button class="plain" id="back">${icon('ListFilter')} ${query||sort!=='low'?'Back to ranking':'Show all regions'}</button>
    <h2>${name}</h2><div class="big">${pct(rate)}</div>
    <p>${gapText(rate)}</p>
    <div class="compare">${[[c,name,rate],['IN','All India',national]].map(([code,title,n])=>`<div class="row"><span>${title}</span><b>${pct(n)}</b></div><div class="track"><i style="background:${code==='IN'?'#56738e':colour(rate)};width:${n/110*100}%"></i></div>`).join('')}</div>
    <div class="row stat">Projected population <b>${fmt(pop)}</b></div>
    <div class="row stat">Estimated living holders <b>${fmt(holders)}</b></div>
    <p class="info">${below?'Check service access and age-group coverage locally before scheduling additional camps.':rate>=100?'Coverage exceeds 100%. Review migration and projected population before interpreting the rate.':'Check for local gaps that a regional average can hide.'}</p>
    <div class="actions">${button('plan','Forecast','ChartLine','primary')}${button('audit','Quality checks','Activity')}</div>
  </div>`;
  $('#back').onclick=()=>{
    choose('IN');coverage();
    const row=document.querySelector(`[data-rank="${c}"]`);
    (row||$('#find')).focus();
  };
  $('#plan').onclick=()=>go('forecast');$('#audit').onclick=()=>go('quality');
  if(focus){$('#back').focus({preventScroll:true});if(innerWidth<=860)$('#side').scrollIntoView({block:'start'})}
}
function bindMap(){
  const svg=$('#india'),tip=$('#hint'),plot=$('#plot'),view=$('#viewport');
  let scale=1,dx=0,dy=0,drag=null,moved=false;
  function update(){
    const clamp=(v,w)=>Math.max(-w*(scale-1),Math.min(w*(scale-1),v));
    dx=clamp(dx,520);dy=clamp(dy,580);
    view.setAttribute('transform',`translate(${dx+500*(1-scale)} ${dy+570*(1-scale)}) scale(${scale})`);
    $('#zoomIn').disabled=scale>=4;$('#zoomOut').disabled=scale<=1;
    svg.classList.toggle('zoomed',scale>1);tip.hidden=true;
  }
  $('#zoomIn').onclick=()=>{scale=Math.min(4,scale+.5);update()};
  $('#zoomOut').onclick=()=>{scale=Math.max(1,scale-.5);update()};
  $('#reset').onclick=()=>{scale=1;dx=dy=0;update()};
  update();
  const get=e=>e.target.closest('[data-code]')?.dataset.code;
  svg.onpointerdown=e=>{
    moved=false;if(scale===1)return;
    drag=[e.clientX,e.clientY,dx,dy];e.target.setPointerCapture(e.pointerId);
  };
  svg.onpointerup=svg.onpointercancel=()=>{drag=null};
  svg.onpointermove=e=>{
    if(drag){
      const x=e.clientX-drag[0],y=e.clientY-drag[1];
      if(Math.hypot(x,y)>5)moved=true;
      if(moved){const ratio=svg.getScreenCTM().a;dx=drag[2]+x/ratio;dy=drag[3]+y/ratio;update()}
      return;
    }
    const c=get(e);tip.hidden=!c;if(!c)return;
    const rect=plot.getBoundingClientRect();tip.textContent=areas[c].name+' · '+pct(areas[c].rate);
    tip.style.left=Math.max(5,Math.min(rect.width-tip.offsetWidth-5,e.clientX-rect.left+12))+'px';
    tip.style.bottom='auto';tip.style.top=Math.max(5,e.clientY-rect.top-tip.offsetHeight-10)+'px';
  };
  svg.onpointerleave=()=>{tip.hidden=true};
  svg.onclick=e=>{const c=get(e);tip.hidden=true;if(c&&!moved)details(c)};
  function centre(c){
    const [x,y]=labelPoints[c];
    if(scale>1){dx=(500-x)*scale;dy=(570-y)*scale;update()}
    tip.textContent=areas[c].name+' · '+pct(areas[c].rate);
    tip.style.left='10px';tip.style.top='auto';tip.style.bottom='10px';tip.hidden=false;
  }
  svg.onfocusin=e=>{if(get(e)&&e.target.matches(':focus-visible'))centre(get(e))};
  svg.onfocusout=()=>{tip.hidden=true;tip.style.bottom='auto'};
  svg.onkeydown=e=>{
    const c=get(e);
    if(!c)return;
    if(['Enter',' '].includes(e.key)){e.preventDefault();details(c);return}
    const step={ArrowUp:-1,ArrowLeft:-1,ArrowRight:1,ArrowDown:1}[e.key];
    if(!step)return;
    e.preventDefault();
    const next=codes[(codes.indexOf(c)+step+codes.length)%codes.length];
    const el=svg.querySelector(`.area[data-code="${next}"]`);
    e.target.tabIndex=-1;el.tabIndex=0;el.focus({preventScroll:true});centre(next);
  };
}
async function start(){
  try{
    const request=async url=>{const r=await fetch(url);if(!r.ok)throw Error();return r.json()};
    [data,map]=await Promise.all([request('./snapshot.json'),request('./india.json').catch(()=>null)]);
    areas=data.areas;codes=Object.keys(areas).filter(c=>c!=='IN');national=areas.IN.rate;
    if(codes.length!==36||!codes.every(c=>/^[A-Z]{2}$/.test(c)&&labelPoints[c])||
       !Object.values(areas).every(a=>/^[A-Za-z &]+$/.test(a.name)&&Number.isFinite(a.rate)&&
       Number.isSafeInteger(a.holders)&&Number.isSafeInteger(a.pop)&&a.pop>0&&
       Math.abs(100*a.holders/a.pop-a.rate)<.0051&&a.series.length>=21&&
       a.series.every(([d,y],i,rows)=>Number.isInteger(d)&&Number.isSafeInteger(y)&&y>=0&&(!i||d>rows[i-1][0]))))throw Error();
    if(!codes.every(c=>/^M[0-9MZ, ]+Z$/.test(map?.paths?.[c])))map=null;
    render();window.onhashchange=render;
  }catch{
    main.innerHTML='<div class="panel pad"><h1>Data could not load</h1><p>Check your connection and try again.</p><button class="btn" id="retry">Retry</button></div>';
    $('#retry').onclick=()=>location.reload();
  }
}
start();
// Built-in figures are dated snapshots. A private aggregate series can replace activity for this tab.
let watcher=null;
function stopWatching(){
  if(watcher)clearInterval(watcher.interval);
  watcher=null;
}
const daily=rows=>[['date','count'],...rows.map(([d,y])=>[iso(d),y])];
function importCSV(){
  const chosen=region,area=areas[chosen].name;
  let mode='file',seq=0,source='',sample=null,handle=null,modified;
  modal('Import daily totals',`<div class="modal-body" tabindex="0" role="region" aria-label="Import settings">
    <p><strong>${area}</strong> · Daily enrolment counts only. Coverage stays unchanged.</p>
    <p>Use <code>date,count</code> with dates like 2025-09-01 and whole counts without commas. Up to 1,096 dates and 100 KB. No Aadhaar numbers, names or biometrics. Data stays in this tab until cleared, refreshed or switched to another region.</p>
    ${button('example','Download example','FileDown')}
    <div class="modes"><button id="byFile" aria-pressed="true">Choose file</button><button id="byText" aria-pressed="false">Paste data</button></div>
    <div id="fileBox">
      <label class="pick"><strong>Choose a CSV file</strong>
      <input id="csv" type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain,application/vnd.ms-excel" aria-label="Choose a CSV file"></label>
      <p class="muted">UTF-8 text · Comma, tab or semicolon separated</p>
      ${tab==='quality'&&typeof window.showOpenFilePicker==='function'?button('watch','Monitor local CSV','Activity')+'<p class="muted">Optional. After applying, check changes every 15 seconds on this screen.</p>':''}
    </div>
    <div id="textBox" hidden><label for="paste">Paste both columns including the header</label>
      <textarea id="paste" rows="4" placeholder="date,count&#10;2025-09-01,74989" spellcheck="false" autocomplete="off"></textarea></div>
    <label for="dateOrder">Date order</label>
    <select id="dateOrder"><option value="auto">Automatic · prefer YYYY-MM-DD</option><option value="dmy">Day first · DD/MM/YYYY</option><option value="mdy">Month first · MM/DD/YYYY</option></select>
    <p id="problem" role="alert"></p>
    <div id="preview" role="status"></div>
    </div><div class="foot"><button id="cancel" class="btn">Cancel</button><button id="apply" class="btn primary" disabled>Apply totals</button></div>`);
  const file=$('#csv'),text=$('#paste'),preview=$('#preview'),problem=$('#problem'),apply=$('#apply'),order=$('#dateOrder');
  const active=token=>token===seq&&dialog.open&&problem.isConnected&&chosen===region;
  const reset=()=>{
    sample=null;apply.disabled=true;preview.textContent='';problem.textContent='';
  };
  const validate=()=>{
    reset();
    if(!source)return;
    try{
      sample=parseDaily(source,order.value);
      const start=sample[0][0],end=sample.at(-1)[0];
      const gaps=end-start+1-sample.length;
      const n=sample.reduce((total,r)=>total+r[1],0);
      preview.textContent=area+' · '+long(start)+' – '+long(end)+'\n'+sample.length+' reported dates · '+gaps+' missing days\n'+fmt(n)+' enrolments'+(handle?' · Monitoring on apply':'')+'\n'+(eligible(sample)?'Forecast available.':'Forecast needs 21 reports in the last 61 days.')+' Verify the source and date order before applying.';
      apply.disabled=false;
    }catch(e){problem.textContent=e.message}
  };
  function switchTo(next){
    if(mode===next)return;
    mode=next;seq++;handle=null;file.value='';order.value='auto';
    $('#fileBox').hidden=next!=='file';$('#textBox').hidden=next!=='text';
    $('#byFile').setAttribute('aria-pressed',String(next==='file'));
    $('#byText').setAttribute('aria-pressed',String(next==='text'));
    source=next==='text'?text.value:'';
    validate();(next==='text'?text:file).focus();
  }
  $('#byFile').onclick=()=>switchTo('file');
  $('#byText').onclick=()=>switchTo('text');
  text.oninput=()=>{source=text.value;validate()};
  order.onchange=()=>{validate();(problem.textContent?problem:preview).scrollIntoView({block:'nearest'})};
  $('#example').onclick=()=>download(daily(areas[chosen].series),'example-'+chosen);
  $('#cancel').onclick=()=>dialog.close();
  async function read(picked){
    const token=++seq;
    handle=null;source='';reset();preview.textContent='Reading file…';
    try{
      if(!picked){
        const [h]=await window.showOpenFilePicker({multiple:false,types:[{description:'Daily totals',accept:{'text/csv':['.csv']}}]});
        picked=await h.getFile();
        if(!active(token))return;
        handle=h;modified=picked.lastModified;
      }
      if(!active(token))return;
      if(!picked.size||picked.size>100000){reset();problem.textContent='Choose a non-empty CSV up to 100 KB.';problem.scrollIntoView({block:'nearest'});return}
      const raw=await picked.text();
      if(!active(token))return;
      source=raw;validate();
    }catch(e){
      if(!active(token))return;
      reset();if(e.name!=='AbortError')problem.textContent='Could not open the file. Check access or paste the two columns.';
    }
    if(active(token))(problem.textContent?problem:preview).scrollIntoView({block:'nearest'});
  }
  file.onchange=()=>{const f=file.files[0];file.value='';if(f)read(f)};
  if($('#watch'))$('#watch').onclick=()=>read(null);
  apply.onclick=()=>{
    if(!sample||!active(seq))return;
    stopWatching();setSeries(sample);
    if(handle)monitor(handle,modified,order.value);
    dialog.close();
    if(tab==='coverage')go(eligible(sample)?'forecast':'quality');
    else {analysis();$('#upload').focus()}
    notify('Local totals loaded for '+area);
  };
}
function monitor(handle,modified,order){
  const entry={updated:modified,busy:false};
  watcher=entry;
  entry.interval=setInterval(async()=>{
    if(document.hidden||entry.busy||tab!=='quality'||dialog.open)return;
    entry.busy=true;
    try{
      const next=await handle.getFile();
      if(next.lastModified===entry.updated)return;
      if(next.size>100000)throw Error();
      const updated=parseDaily(await next.text(),order);
      if(watcher!==entry||tab!=='quality'||dialog.open)return;
      setSeries(updated);entry.updated=next.lastModified;
      analysis();notify('Local totals refreshed. Check the latest report.');
    }catch{
      if(watcher===entry){
        stopWatching();analysis();
        $('#watchstate').textContent='Monitoring stopped. Check file access and format. Showing the last valid totals.';
      }
    }finally{entry.busy=false}
  },15000);
}
function recorded(history,demand){
  $('#results').innerHTML=`<section class="panel pad"><h2>Recorded daily totals</h2>
  <p class="info">${demand?'Forecast unavailable. Include at least 21 reports in the latest 61 days.':'Flagging needs 14 earlier reports for each date.'} Missing days stay unknown.</p>
  <div class="tablewrap" tabindex="0" role="region" aria-label="Recorded daily totals"><table><thead><tr><th>Date</th><th>Enrolments</th></tr></thead>
  <tbody>${history.map(([d,n])=>`<tr><td>${long(d)}</td><td>${fmt(n)}</td></tr>`).join('')}</tbody></table></div></section>`;
  $('#export').onclick=()=>download(daily(history),'daily-'+region);
}
function analysis(){
  const demand=tab==='forecast',history=local||areas[region].series;
  const title=demand?'Demand forecast':'Quality checks';
  const area=areas[region].name;
  main.innerHTML=heading(title,demand?'Estimate daily enrolments for the next 30 days after the last report.':'Find unusual daily enrolment totals and check new reports.',button('upload',local?'Replace CSV':'Import CSV','Upload')+(local?button('restore','Clear CSV','X')+button('original','Daily CSV','FileDown'):''))+
  `<section class="controls panel"><div class="control"><span>Region</span>${select('region','Region',[['IN','All India'],...codes.map(c=>[c,areas[c].name])],region)}</div>
    <div class="control"><span class="tag">${local?'Local CSV':'Historical data'}</span><span>${history.length} reports · ${long(history[0][0])} – ${long(history.at(-1)[0])}</span></div>
    <button class="plain" id="method">${icon('Info')} Method</button></section>
    <div id="watchstate" role="status">${watcher?(demand?'Local file monitoring pauses outside Quality checks.':'Monitoring the selected file every 15 seconds while this tab is visible. Clear CSV to stop.') : ''}</div><div id="results"></div>`;
  $('#region').onchange=e=>{choose(e.target.value);analysis();$('#region').focus()};
  $('#method').onclick=notes;
  $('#upload').onclick=importCSV;
  if(local){
    $('#restore').onclick=()=>{stopWatching();setSeries(null);analysis();$('#upload').focus();notify('Restored historical data')};
    $('#original').onclick=()=>download(daily(history),'daily-'+region);
    $('#watchstate').append(' User-provided totals. Check the region and source independently.');
  }
  if(demand?!eligible(history):history.length<15){recorded(history,demand);return}
  if(demand)demandView(history);else qualityView(history);
}
function trend(history,f){
  const {days,end,evaluation}=f;
  const observed=history.filter(([d])=>d>end-30);
  const high=Math.max(1,...observed.map(r=>r[1]),...days.map(v=>v.hi??v.y));
  const max=Math.ceil(high/4)*4;
  const X=d=>65+(d-(end-29))*674/59,Y=v=>232-v/max*203;
  const path=days.map(v=>X(v.d)+','+Y(v.y)).join(' ');
  const interval=evaluation?days.map(v=>[X(v.d),Y(v.hi)]).concat([...days].reverse().map(v=>[X(v.d),Y(v.lo)])).map(r=>r.join(',')).join(' '):'';
  return `<div class="chart" tabindex="0" role="region" aria-label="Daily enrolments. Scroll horizontally on small screens.">
  <svg viewBox="0 0 758 284" role="img" aria-label="Reported enrolments for the last 30 calendar days, then a 30-day forecast. Daily estimates are listed below.">
  ${[0,1,2,3,4].map(i=>`<path d="M60 ${Y(i*max/4)} H744" stroke="#dbe4e9" stroke-dasharray="4 4"/><text class="ytick" x="52" y="${Y(i*max/4)+4}" text-anchor="end">${new Intl.NumberFormat('en-IN',{notation:'compact', maximumFractionDigits:1}).format(i*max/4)}</text>`).join('')}
  ${observed.map(([d,y])=>`<rect x="${X(d)-4}" y="${Y(y)}" width="8" height="${232-Y(y)}" rx="2" fill="#819ab3"><title>${dt(d)} · ${fmt(y)} reported</title></rect>`).join('')}
  <path d="M${X(end+.5)} 13V237" stroke="#618293" stroke-dasharray="3 4"/>
  ${interval?`<polygon points="${interval}" fill="#d5f1e9"/>`:''}
  <polyline points="${path}" fill="none" stroke="#00796e" stroke-width="3" stroke-linejoin="round"/>
  ${days.map(v=>`<circle cx="${X(v.d)}" cy="${Y(v.y)}" r="${v.spike?5:3}" fill="${v.spike?'#b4492d':'#00796e'}"><title>${dt(v.d)} · ${fmt(v.y)} estimated</title></circle>`).join('')}
  ${[-29,-19,-9,1,11,21,30].map(i=>`<text class="xtick" x="${X(end+i)}" y="259" text-anchor="${i===30?'end':'middle'}">${dt(end+i)}</text>`).join('')}
  </svg></div>`;
}
const errPct=v=>v===null?'Unavailable':v.toFixed(1)+'%';
function testHistory(history){
  const folds=windows(history);
  if(!folds.length)return '';
  return `<details class="folds">
    <summary>Compare recent 30-day tests</summary>
    <p>Each test fits the model using only earlier reports. Only reported days are scored. Few reports can make a result misleading. These tests can overlap the main evaluation.</p>
    <div class="tablewrap" tabindex="0" role="region" aria-label="Recent forecast tests"><table>
      <thead><tr><th>Test dates</th><th>Reported</th><th>Model MAE</th><th>Baseline MAE</th><th>Model WAPE</th><th>Baseline WAPE</th></tr></thead>
      <tbody>${folds.map(r=>`<tr><td>${long(r.cut+1)} – ${long(r.end)}</td><td>${r.n} / 30</td><td>${r.n?fmt(r.mae):'Unavailable'}</td><td>${r.n?fmt(r.naive):'Unavailable'}</td><td>${errPct(r.wape)}</td><td>${errPct(r.naiveWape)}</td></tr>`).join('')}</tbody></table></div>
    <p class="muted">MAE is the average absolute error in daily enrolments. WAPE divides all absolute errors by the total reported volume. Lower is better. The baseline reuses the latest matching weekday.</p></details>`;
}
function demandView(history){
  const f=forecast(history),{days,evaluation:e,end,threshold}=f;
  const recent=history.filter(([d])=>d>end-30).length;
  const peak=days.reduce((p,v)=>v.y>p.y?v:p),spikes=days.filter(d=>d.spike);
  $('#results').innerHTML=`<p class="series-note"><strong>${local?'Local scenario':'Historical scenario'} · ${recent} of 30 recent days reported.</strong> ${recent<28?'Missing dates are unknown. ':''}${e?.wape!=null?'Backtest WAPE '+fmt(e.wape)+'% (lower is better). '+(e.wape>30?'High forecast error. ':''):'No reliable percentage error available. '}Exploratory estimate only. Verify demand before changing capacity.</p>
    <section class="metrics">
    ${card('30-day estimate',fmt(f.total),dt(end+1)+' – '+long(end+30),'CalendarRange')}
    ${card('Highest daily estimate',fmt(peak.y),'First on '+long(peak.d),'ChartLine','blue')}
    ${card('Potential spike days',spikes.length+' <small>of 30</small>',fmt(threshold)+' or more enrolments','Activity','orange')}
    </section>
    <div class="grid analysis">
    <section class="panel pad"><h2>Daily enrolments</h2>
      <div class="legend"><span><i style="background:#819ab3"></i>Reported</span><span><i style="background:#00796e"></i>Forecast</span>${e?'<span><i style="background:#b4e6d9"></i>Test error range</span>':''}</div>
      ${trend(history,f)}
      <p class="muted">Blank days have no report. The threshold is 25% above the median of the last 28 reports, rounded up to at least one.</p>
    </section>
    <section class="panel pad"><h2>Capacity planner</h2><p>Compare the forecast with available daily appointments.</p>
    <label for="capacity">Appointments per day</label>
    <input id="capacity" type="number" inputmode="numeric" value="${appointments??Math.round(f.typical)}" min="0" max="99999999" step="1">
    <div class="info" id="capacityResult" role="status"></div>
    <p class="muted">Starts at the recent median. This scenario assumes the same capacity every day.</p>
    <button type="button" class="plain" id="median">Reset to median</button></section></div>
    <section class="panel pad check"><h2>How reliable is this forecast?</h2>${e?`<p>We tested ${e.n} reports between ${long(e.cut+1)} and ${long(e.end)}, using earlier data only.</p>
      <div class="summary"><span>Model MAE <b>${fmt(e.mae)}</b></span><span>Weekday baseline MAE <b>${fmt(e.naive)}</b></span><span>Model WAPE <b>${e.wape===null?'Undefined':e.wape.toFixed(1)+'%'}</b></span><span>Weekday baseline WAPE <b>${e.naiveWape===null?'Undefined':e.naiveWape.toFixed(1)+'%'}</b></span></div>
      <p class="warn">${e.mae>e.naive?'The baseline performed better in this test. ':''}${e.wape>30?'High error. ':''}The range uses past errors. Actual totals may fall outside it.</p>`:'<p class="warn">Too few reports for a reliable test. Ranges are unavailable. Treat these estimates as exploratory.</p>'}${testHistory(history)}</section>
    <section class="panel records"><h2>30-day schedule</h2><div class="tablewrap" tabindex="0" role="region" aria-label="Forecast schedule"><table><thead><tr><th>Date</th><th>Estimate</th><th>Extra slots</th><th>Indicative range</th><th>Spike check</th></tr></thead><tbody>
    ${days.map(v=>`<tr><td>${long(v.d)}</td><td>${fmt(v.y)}</td><td data-extra></td><td>${e?fmt(v.lo)+' – '+fmt(v.hi):'Unavailable'}</td><td>${v.spike?'<b class="warn">Possible spike</b>':'Below threshold'}</td></tr>`).join('')}
    </tbody></table></div></section>`;
  const capacity=$('#capacity'),cells=[...document.querySelectorAll('[data-extra]')];
  let plan;
  capacity.oninput=()=>{
    const n=capacity.valueAsNumber;
    plan=capacityPlan(days,n);
    capacity.setAttribute('aria-invalid',String(!plan));
    $('#export').disabled=!plan;
    if(plan)appointments=n;
    cells.forEach((el,i)=>{el.textContent=plan?fmt(plan.extra[i]):'—'});
    $('#capacityResult').textContent=!plan?'Enter a whole number from 0 to 99,999,999.':
      plan.over?`${plan.over} days over capacity. First on ${long(plan.first)}. ${fmt(plan.total)} extra appointments in total, up to ${fmt(plan.peak)} in a day.`:
      'The point estimates fit this capacity. Allow a margin for uncertainty.';
  };
  $('#median').onclick=()=>{capacity.value=Math.round(f.typical);capacity.oninput();capacity.focus()};
  capacity.oninput();
  $('#export').onclick=()=>download([['region','source','last_observed','date','predicted','low','high','spike_threshold','possible_spike','test_wape_pct','daily_capacity','extra_slots','test_mae','baseline_mae','baseline_wape_pct','recent_reports_of_30'],...days.map((v,i)=>[areas[region].name,local?'local aggregate':'historical replay',iso(end),iso(v.d),v.y,v.lo,v.hi,threshold,v.spike,e?.wape?.toFixed(2),appointments,plan.extra[i],e?.mae.toFixed(2),e?.naive.toFixed(2),e?.naiveWape?.toFixed(2),recent])]);
}
function qualityView(history){
  const rows=review(history),flagged=rows.filter(r=>r.flag);
  const last=rows[0],gaps=history.at(-1)[0]-history[0][0]+1-history.length;
  $('#results').innerHTML=`<section class="metrics">
    ${card('Reports reviewed',rows.length,'After 14 initial reports','ScanEye')}
    ${card('Flagged totals',flagged.length,'Outside the expected range','TriangleAlert','orange')}
    ${card('Unreported days',gaps,'Within the selected history','CalendarDays','blue')}
    </section>
    <div class="grid analysis">
      <section class="panel pad"><h2>Check a new report</h2><p>Enter one daily total for ${dt(last.d+1,true)}. The result updates as you type. It stays in your browser.</p>
      <label for="observed">Total enrolments for this region</label><input id="observed" type="number" step="1" min="0" max="99999999" inputmode="numeric" placeholder="Enter daily count">
      <div class="info" id="verdict" role="status"></div></section>
      <section class="panel pad"><h2>Review guidance</h2><p>Check an unusual total against reporting delays, duplicated batches, closures or enrolment camps. Confirm the source before taking action.</p><p class="muted">Each check uses only earlier reports. Missing dates remain unknown. No live feed is connected.</p></section>
    </div>
    <section class="panel records"><div class="row"><h2>Report history</h2><label class="toggle"><input type="checkbox" id="flags" ${flagsOnly?'checked':''}> Flagged only</label></div>
      <p class="muted review-note"><strong id="pending" role="status"></strong> Mark a flag after checking the source. Review marks stay in this tab until you change the data or region, or refresh. Export to keep a copy.</p>
      <div class="tablewrap" tabindex="0" role="region" aria-label="Report history"><table><thead><tr><th>Date</th><th>Reported</th><th>Expected range</th><th>Result</th><th>Reviewed</th></tr></thead><tbody id="checks"></tbody></table></div>
    </section>`;
  const input=$('#observed'),out=$('#verdict');
  input.oninput=()=>{
    const expected=check(history,0);
    out.classList.remove('warning');
    if(input.value===''&&!input.validity.badInput){out.textContent=`Expected range · ${fmt(expected.low)} – ${fmt(expected.high)} enrolments.`;return}
    try{
      const result=check(history,input.valueAsNumber);
      out.classList.toggle('warning',result.flag);
      out.textContent=(result.flag?(result.score>0?'Unusually high. ':'Unusually low. '):'Within range. ')+`Expected ${fmt(result.low)} – ${fmt(result.high)}. Recent median ${fmt(result.expected)}.`;
    }catch(err){out.textContent=err.message}
  };
  input.oninput();
  const pending=()=>{$('#pending').textContent=`${flagged.length-checked.size} of ${flagged.length} flags awaiting review.`};
  pending();
  $('#checks').onchange=e=>{
    if(!e.target.matches('[data-review]'))return;
    const day=Number(e.target.dataset.review);
    if(e.target.checked)checked.add(day);else checked.delete(day);
    pending();
  };
  $('#flags').onchange=e=>{
    flagsOnly=e.target.checked;
    const shown=flagsOnly?flagged:rows;
    $('#checks').innerHTML=shown.map(v=>`<tr><td>${long(v.d)}</td><td>${fmt(v.observed)}</td><td>${fmt(v.low)} – ${fmt(v.high)}</td><td>${v.flag?`<b class="warn">${v.score>0?'High':'Low'} · Flagged</b>`:'Within range'}</td><td>${v.flag?`<label class="toggle"><input type="checkbox" data-review="${v.d}" aria-label="Reviewed ${long(v.d)}" ${checked.has(v.d)?'checked':''}> Checked</label>`:'—'}</td></tr>`).join('')||'<tr><td colspan="5">No flags in this history.</td></tr>';
    $('#export').disabled=!shown.length;
    $('#export').onclick=()=>download([['region','source','date','reported','median','low','high','flagged','review_status'],...shown.map(v=>[areas[region].name,local?'local aggregate':'historical replay',iso(v.d),v.observed,v.expected,v.low,v.high,v.flag,v.flag?(checked.has(v.d)?'checked':'pending'):'not flagged'])]);
  };
  $('#flags').onchange({target:$('#flags')});
}
