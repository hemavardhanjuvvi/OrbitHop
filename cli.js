'use strict';
const {fixture,run,sites,constellations}=require('./model');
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
function metrics(r){
  return ['# TYPE vyom_connected_ratio gauge','vyom_connected_ratio '+r.availability,
    '# TYPE vyom_longest_gap_seconds gauge','vyom_longest_gap_seconds '+r.longestGap,
    '# TYPE vyom_route_changes gauge','vyom_route_changes '+r.switches,
    '# TYPE vyom_p95_propagation_seconds gauge','vyom_p95_propagation_seconds '+(r.p95===null?'NaN':r.p95/1000)].join('\n');
}
if(require.main===module){
  if(process.argv[2]==='metrics')console.log(metrics(run(fixture())));
  else if(process.argv[2]==='constellations')console.log(shells());
  else console.log(benchmark());
}
module.exports={benchmark,metrics,shells};
