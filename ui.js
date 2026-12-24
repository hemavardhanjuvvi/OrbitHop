// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
'use strict';
const el=id=>document.getElementById(id);
const put=(id,value)=>el(id).textContent=value;
for(const site of Object.keys(sites))el('site').add(new Option(site));
for(const [key,shell] of Object.entries(constellations))el('shell').add(new Option(shell.name,key));
const blocked={none:[],east:[{from:45,to:135,el:60}],north:[{from:315,to:45,el:40}],balcony:[{from:270,to:180,el:90}]};
const prefix={synthetic:'OH',starlink:'SL',kuiper:'KU'};
const loaded={};
const name=id=>loaded[el('shell').value]?loaded[el('shell').value].names[id]:prefix[el('shell').value]+' '+String(id).padStart(4,'0');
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
  put('sat',r?name(r.id)+(r.hops?' · '+r.hops+' ISL hops':''):'—');
  el('path').classList.toggle('down',!r);
  el('status').classList.toggle('bad',!r);
  put('count',row.paths);
  const alt=row.backup;
  put('backup',alt?'Backup · '+name(alt.id)+(alt.hops?' via '+alt.hops+' ISL hops':'')+' → '+alt.hub+' · '+alt.rtt.toFixed(2)+' ms':r?'No backup using both a different satellite and a different gateway.':'No backup available.');
  put('delay',r?r.rtt.toFixed(2)+' ms':'—');
  put('angle',r?r.el.toFixed(1)+'°':'—');
  put('status',row.reason.replaceAll('_',' ').toUpperCase());
  const labels={...requirements,evidenceWindow:'Evidence outside validity window',position:'Location bound exceeded or unknown',binding:'Terminal site mismatch',unknownSite:'Unknown site'};
  put('event',r?'Gateway elevation '+r.down.toFixed(1)+'°'+(r.fade?' · rain fade '+r.fade.toFixed(1)+' dB':''):row.issues.length?'Blocked · '+row.issues.map(k=>labels[k]||k).join(' / '):({sky_mask:'No satellite above the elevation mask',obstructed:'Every visible satellite is behind an obstruction',rain:'Rain fade is above the margin on every visible satellite',no_common_view:'No satellite sees both the terminal and an online gateway',gateway:'All gateways offline',configuration:'Invalid configuration'})[row.reason]??'No eligible route');
  const ctx=el('plot').getContext('2d');
  ctx.clearRect(0,0,720,120);
  report.rows.forEach(({route,backup},i)=>{
    const h=route?route.rtt*4.8:120;
    ctx.fillStyle=route?'#55cabb':report.rows[i].reason==='rain'?'#7aa2ff':'#ff9966';
    ctx.fillRect(i,120-h,1,h);
    if(backup){ctx.fillStyle='#ffd07c';ctx.fillRect(i,0,1,6)}
  });
  const start=el('start').valueAsNumber,duration=el('duration').valueAsNumber;
  if(duration>0){ctx.fillStyle='#d46bff';ctx.fillRect(start*6,113,duration*6,7)}
  ctx.fillStyle='white';ctx.fillRect(Math.min(+el('time').value,718),0,2,120);
  sky(row);
  globe();
}
function globe(){
  if(!report)return;
  const row=report.rows[+el('time').value],online=Object.fromEntries(Object.keys(hubs).map(k=>[k,el(k).checked&&row.reason!=='gateway']));
  drawGlobe(el('globe'),{row,key:el('shell').value,site:el('site').value,mask:+el('mask').value,online});
}
function sky(current){
  const c=el('sky').getContext('2d'),m=130,rr=106,xy=(az,e)=>{const r=(90-e)/90*rr,a=az*Math.PI/180;return [m+r*Math.sin(a),m-r*Math.cos(a)]};
  c.clearRect(0,0,260,260);
  c.fillStyle='#0b1b2c';c.beginPath();c.arc(m,m,rr,0,7);c.fill();
  for(const {from,to,el:top} of blocked[el('obstruction').value]){
    const span=((to-from+360)%360)||360;
    c.fillStyle='rgba(255,102,102,.28)';c.beginPath();
    for(let k=0;k<=span;k+=3){const [x,y]=xy(from+k,0);k?c.lineTo(x,y):c.moveTo(x,y)}
    for(let k=span;k>=0;k-=3){const [x,y]=xy(from+k,Math.min(top,89.9));c.lineTo(x,y)}
    c.fill();
  }
  c.strokeStyle='#293e53';c.lineWidth=1;
  for(const e of [0,30,60]){c.beginPath();c.arc(m,m,(90-e)/90*rr,0,7);c.stroke()}
  c.setLineDash([4,4]);c.strokeStyle='#72ead3';c.beginPath();c.arc(m,m,(90-+el('mask').value)/90*rr,0,7);c.stroke();c.setLineDash([]);
  c.fillStyle='#acbfd2';c.font='bold 15px monospace';c.textAlign='center';
  for(const [t,az] of [['N',0],['E',90],['S',180],['W',270]]){const [x,y]=xy(az,-10);c.fillText(t,x,y+5)}
  c.fillStyle='#55cabb';
  for(const {route} of report.rows)if(route){const [x,y]=xy(route.az,route.el);c.fillRect(x-1,y-1,2,2)}
  if(current.route){const [x,y]=xy(current.route.az,current.route.el);c.fillStyle='white';c.beginPath();c.arc(x,y,5,0,7);c.fill()}
}
// Nothing from the last valid run may stay on screen next to inputs that did not produce it.
function invalid(message,what){
  stop();
  report=null;
  put('validate',message);
  for(const id of ['trace','download','play','time'])el(id).disabled=true;
  put('status','INVALID '+what);
  for(const id of ['city','hub','sat','delay','angle','count','seconds','backup','event','gaps'])put(id,'—');
  put('rainYear','');
  el('path').classList.add('down');el('status').classList.add('bad');
  for(const id of ['plot','sky','globe']){const c=el(id);c.getContext('2d').clearRect(0,0,c.width,c.height)}
  put('stats','Correct the '+what.toLowerCase()+' to recalculate.');
}
function compute(){
  const p=fixture(el('site').value);
  for(const k of Object.keys(requirements))p[k]=el(k).checked;
  for(const k of Object.keys(hubs))p.online[k]=el(k).checked;
  p.expiresAt=Number(el('validity').value);
  p.offset=el('offset').valueAsNumber;
  p.mask=+el('mask').value;p.margin=+el('margin').value;
  p.constellation=el('shell').value;p.isl=el('routing').value==='isl';p.scheduler=el('scheduler').value;
  p.obstructions=blocked[el('obstruction').value].map(x=>({...x}));
  const site=el('site').value,choice=el('storm').value,peak=choice==='site'?RAIN_SITES[site].r001:+choice;
  p.fadeMargin=+el('fade').value;
  p.storm=peak?{start:el('stormStart').valueAsNumber,duration:el('stormLength').valueAsNumber,peak}:null;
  put('rainNote',site+' · ITU-R P.837 rate exceeded 0.01% of a year: '+RAIN_SITES[site].r001+' mm/h. Fade uses the P.618 slant-path model for each satellite elevation.');
  const isl=el('routing');isl.disabled=Boolean(loaded[p.constellation]);if(isl.disabled)p.isl=false;
  el('exportTle').disabled=!constellations[p.constellation];
  let windowChange;
  try{
    windowChange=outageWindow(el('start').valueAsNumber,el('duration').valueAsNumber);
  }catch(e){return invalid(e.message,'WINDOW')}
  const whole=(x,low,high)=>Number.isInteger(x)&&x>=low&&x<=high;
  if(p.storm&&!(whole(p.storm.start,0,119)&&whole(p.storm.duration,1,120)))
    return invalid('Storm start must be 0–119 and length 1–120 whole minutes.','STORM');
  put('validate','');
  for(const id of ['trace','download','play','time'])el(id).disabled=false;
  report=run(p,720,windowChange);
  const year=rainyear(p),hours=x=>x<10?x.toFixed(1):x.toFixed(0);
  put('rainYear',year?'Average year at '+p.fadeMargin+' dB margin: rain cuts the link for about '+hours(year.chosen)+' h'+(hours(year.highest)!==hours(year.chosen)?', or '+hours(year.highest)+' h if the terminal moves to the highest usable satellite.':'.'):'');
  put('stats',(100*report.availability).toFixed(2)+'% connected · '+(report.backupSeconds/60).toFixed(1)+' min with backup · '+report.switches+' route changes ('+report.forcedSwitches+' forced) · longest gap '+report.longestGap+' s · P95 '+(report.p95===null?'—':report.p95.toFixed(2)+' ms'));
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
  el('start').value=el('duration').value=0;
  el('validity').selectedIndex=0;el('site').selectedIndex=0;
  for(const id of ['shell','routing','scheduler','obstruction','storm'])el(id).selectedIndex=0;
  el('fade').value=10;el('stormStart').value=30;el('stormLength').value=60;el('mask').value=25;el('margin').value=1;
  compute();
};
el('download').onclick=()=>{
  const csv=['seconds,status,satellite,exit_satellite,isl_hops,azimuth_deg,elevation_deg,rain_fade_db,gateway,propagation_ms,paths,issues,backup_satellite,backup_gateway',...report.rows.map(({t,reason,route:r,paths,issues,backup})=>[t,reason,r?.id,r?.exit,r?.hops,r?.az.toFixed(1),r?.el.toFixed(1),r?.fade?.toFixed(2),r?.hub,r?.rtt.toFixed(3),paths,issues.join('|'),backup?.id,backup?.hub].join(','))];
  const link=document.createElement('a');
  link.download='orbithop-history.csv';
  link.href=URL.createObjectURL(new Blob([csv.join('\n')],{type:'text/csv'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
el('tleFile').onchange=async event=>{
  const file=event.target.files[0];
  if(!file)return;
  try{
    if(file.size>2500000)throw Error('Element sets are limited to 2.5 MB.');
    put('tleInfo','Reading '+file.size+' bytes…');
    const info=loadTLE(await file.text());
    loaded[info.key]=info;
    el('shell').add(new Option('TLE · '+info.count+' satellites',info.key));
    el('shell').value=info.key;
    put('tleInfo',info.count+' satellites, SGP4 from '+new Date(info.start).toISOString().slice(0,16).replace('T',' ')+' UTC. Laser links need a Walker shell.');
    compute();
  }catch(e){put('tleInfo',e.message)}
  event.target.value='';
};
el('exportTle').onclick=()=>{
  const key=el('shell').value,link=document.createElement('a');
  link.download='orbithop-'+key+'.tle';
  link.href=URL.createObjectURL(new Blob([walkerTLE(constellations[key],Date.UTC(2026,0,1,0,30))],{type:'text/plain'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
el('trace').onclick=()=>{
  const link=document.createElement('a');
  link.download='orbithop-link.json';
  link.href=URL.createObjectURL(new Blob([exportTrace(report)],{type:'application/json'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
};
el('globe').onpointerdown=e=>{
  const g=el('globe');let {clientX:x,clientY:y}=e;
  g.setPointerCapture(e.pointerId);
  g.onpointermove=m=>{view.lon-=(m.clientX-x)*.25;view.lat=Math.max(-80,Math.min(80,view.lat+(m.clientY-y)*.25));x=m.clientX;y=m.clientY;globe()};
  g.onpointerup=g.onpointercancel=()=>{g.onpointermove=null};
};
if(typeof addEventListener==='function')addEventListener('resize',globe);
stop();compute();
