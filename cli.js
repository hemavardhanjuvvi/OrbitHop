// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
'use strict';
const {fixture,run,rainyear,sites,constellations,loadTLE}=require('./model');
const {RAIN_SITES}=require('./rain');
const {walkerTLE}=require('./tle');
const cases={
  fastest:p=>p.margin=0,
  sticky:()=>{},
  obstructed:p=>p.mask=35,
  gateway_loss:(p,t)=>{if(t>=1200&&t<1800)p.online.Mumbai=false},
  expired:p=>p.expiresAt=3600,
  restricted:(p,t)=>{if(t>=1200&&t<1800)p.clear=false}
};
function benchmark(){
  const rows=['site,scenario,connected_seconds,route_changes,p95_propagation_ms,longest_gap_seconds'];
  for(const site of Object.keys(sites))for(const [scenario,change] of Object.entries(cases)){
    const r=run(fixture(site),720,change);
    rows.push([site,scenario,Math.round(r.availability*7200),r.switches,r.p95?.toFixed(3),r.longestGap].join(','));
  }
  return rows.join('\n');
}
// Mumbai and Hyderabad fail from minute 20 to 50, leaving only Kolkata.
const modes={bent_pipe:p=>{},isl:p=>{p.isl=true},starlink15:p=>{p.scheduler='starlink15'}};
function shells(){
  const rows=['site,constellation,mode,connected_seconds,route_changes,forced_changes,p95_propagation_ms,longest_gap_seconds'];
  for(const site of Object.keys(sites))for(const shell of Object.keys(constellations))for(const [mode,set] of Object.entries(modes)){
    const p=fixture(site);p.constellation=shell;set(p);
    const r=run(p,720,(q,t)=>{if(t>=1200&&t<3000)q.online.Mumbai=q.online.Hyderabad=false});
    rows.push([site,shell,mode,Math.round(r.availability*7200),r.switches,r.forcedSwitches,r.p95?.toFixed(3),r.longestGap].join(','));
  }
  return rows.join('\n');
}
// A storm peaking at each site's ITU-R P.837 rate exceeded 0.01% of the year, minutes 30 to 90.
function monsoon(){
  const rows=['site,peak_mm_per_h,fade_margin_db,connected_seconds,rain_outage_seconds,longest_gap_seconds,p95_propagation_ms'];
  for(const site of Object.keys(sites))for(const margin of [6,10,15]){
    const p=fixture(site);p.constellation='starlink';p.fadeMargin=margin;
    p.storm={start:30,duration:60,peak:RAIN_SITES[site].r001};
    const r=run(p);
    const rain=r.outages.filter(o=>o.reason==='rain').reduce((s,o)=>s+o.end-o.start,0);
    rows.push([site,RAIN_SITES[site].r001,margin,Math.round(r.availability*7200),rain,r.longestGap,r.p95?.toFixed(3)].join(','));
  }
  return rows.join('\n');
}
// Hours per year lost to rain, from the ITU's long-term statistics, over one day of orbits.
function rainyears(){
  const rows=['site,constellation,fade_margin_db,hours_lost_highest_satellite,hours_lost_fastest_path'];
  for(const site of Object.keys(sites))for(const shell of ['starlink','kuiper'])for(const margin of [3,6,10,15]){
    const p=fixture(site);p.constellation=shell;p.fadeMargin=margin;
    const y=rainyear(p,86400,120);
    rows.push([site,shell,margin,y.highest.toFixed(1),y.chosen.toFixed(1)].join(','));
  }
  return rows.join('\n');
}
function metrics(r){
  return ['# TYPE orbithop_connected_ratio gauge','orbithop_connected_ratio '+r.availability,
    '# TYPE orbithop_longest_gap_seconds gauge','orbithop_longest_gap_seconds '+r.longestGap,
    '# TYPE orbithop_route_changes gauge','orbithop_route_changes '+r.switches,
    '# TYPE orbithop_p95_propagation_seconds gauge','orbithop_p95_propagation_seconds '+(r.p95===null?'NaN':r.p95/1000)].join('\n');
}
if(require.main===module){
  if(process.argv[2]==='metrics')console.log(metrics(run(fixture())));
  else if(process.argv[2]==='constellations')console.log(shells());
  else if(process.argv[2]==='monsoon')console.log(monsoon());
  else if(process.argv[2]==='rainyear')console.log(rainyears());
  else if(process.argv[2]==='export-tle'){
    const shell=constellations[process.argv[3]];
    if(!shell)throw Error('Usage: node cli.js export-tle synthetic|starlink|kuiper [ISO start]');
    console.log(walkerTLE(shell,Date.parse(process.argv[4]??'2026-01-01T00:30:00Z')));
  }else if(process.argv[2]==='tle'){
    const fs=require('node:fs'),file=process.argv[3],site=process.argv[4]??'Pune';
    if(!file||!fs.statSync(file).isFile()||!sites[site])throw Error('Usage: node cli.js tle FILE [Pune|Jaipur|Kochi|Guwahati]');
    const info=loadTLE(fs.readFileSync(file,'utf8')),p=fixture(site);p.constellation=info.key;
    console.log('# '+info.count+' satellites from '+new Date(info.start).toISOString()+'\n'+metrics(run(p)));
  }
  else console.log(benchmark());
}
module.exports={benchmark,metrics,shells,monsoon,rainyears};
