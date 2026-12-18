'use strict';
const el=id=>document.getElementById(id);
const put=(id,value)=>el(id).textContent=value;
for(const site of Object.keys(sites))el('site').add(new Option(site));
function addCheck(parent,id,title){
  const label=document.createElement('label'),box=document.createElement('input');
  box.type='checkbox';box.checked=true;box.id=id;
  label.append(box,' '+title);
  el(parent).append(label);
}
for(const [id,title] of Object.entries(requirements))addCheck('checks',id,title);
for(const hub of Object.keys(hubs))addCheck('stations',hub,hub);
let report,timer;
function draw(){
  const row=report.rows[+el('time').value],r=row.route;
  put('seconds',row.t);
  put('city',el('site').value);
  put('hub',r?.hub??'—');
  put('sat',r?'VY '+String(r.id).padStart(3,'0'):'—');
  el('path').style.opacity=r?1:0;
  put('count',row.paths);
  put('delay',r?r.rtt.toFixed(2)+' ms':'—');
  put('angle',r?r.el.toFixed(1)+'°':'—');
  put('status',row.reason.replaceAll('_',' ').toUpperCase());
  const labels={...requirements,evidenceWindow:'Evidence outside validity window',position:'Location bound exceeded or unknown',binding:'Terminal site mismatch',unknownSite:'Unknown site'};
  put('event',r?'Gateway elevation '+r.down.toFixed(1)+'°':row.issues.length?'Blocked · '+row.issues.map(k=>labels[k]||k).join(' / '):'No eligible route');
  const ctx=el('plot').getContext('2d');
  ctx.clearRect(0,0,720,120);
  report.rows.forEach(({route},i)=>{
    const h=route?route.rtt*4.8:120;
    ctx.fillStyle=route?'#55cabb':'#ff9966';
    ctx.fillRect(i,120-h,1,h);
  });
  ctx.fillStyle='white';ctx.fillRect(+el('time').value,0,2,120);
}
function compute(){
  const p=fixture(el('site').value);
  for(const k of Object.keys(requirements))p[k]=el(k).checked;
  for(const k of Object.keys(hubs))p.online[k]=el(k).checked;
  p.expiresAt=Number(el('validity').value);
  p.offset=el('offset').valueAsNumber;
  p.mask=+el('mask').value;p.margin=+el('margin').value;
  report=run(p);
  put('stats',(100*report.availability).toFixed(2)+'% connected · '+report.switches+' route changes · longest gap '+report.longestGap+' s · P95 '+(report.p95===null?'—':report.p95.toFixed(2)+' ms'));
  put('gaps',report.outages.length?'':'No gaps in this sample.');
  for(const gap of report.outages){
    const line=document.createElement('div');
    line.textContent=gap.start+' – '+gap.end+' · '+gap.reason.replaceAll('_',' ');
    el('gaps').append(line);
  }
  draw();
}
function stop(){clearInterval(timer);timer=null;put('play','Play ×100')}
el('play').onclick=()=>{
  if(timer)return stop();
  if(+el('time').value===719)el('time').value=0;
  put('play','Pause');
  timer=setInterval(()=>{
    el('time').value=+el('time').value+1;
    draw();
    if(+el('time').value===719)stop();
  },100);
};
el('time').oninput=draw;
document.querySelector('aside').oninput=compute;
el('reset').onclick=()=>{
  stop();
  document.querySelectorAll('input[type=checkbox]').forEach(b=>b.checked=true);
  el('offset').value=el('time').value=0;
  el('validity').selectedIndex=0;el('site').selectedIndex=0;el('mask').value=25;el('margin').value=1;
  compute();
};
el('download').onclick=()=>{
  const csv=['seconds,status,satellite,gateway,propagation_ms,paths,issues',...report.rows.map(({t,reason,route:r,paths,issues})=>[t,reason,r?.id,r?.hub,r?.rtt.toFixed(3),paths,issues.join('|')].join(','))];
  const link=document.createElement('a');
  link.download='vyom-history.csv';
  link.href=URL.createObjectURL(new Blob([csv.join('\n')],{type:'text/csv'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
stop();compute();
