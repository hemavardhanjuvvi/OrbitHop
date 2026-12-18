"use strict";
const R=6371, a=R+550, rad=Math.PI/180;
const sites={Pune:[18.52,73.86],Jaipur:[26.91,75.79],Kochi:[9.93,76.27],Guwahati:[26.14,91.74]};
const hubs={Mumbai:[19.08,72.88],Hyderabad:[17.39,78.49],Kolkata:[22.57,88.36]};
function ground([lat,lon]){
  return [Math.cos(lat*rad)*Math.cos(lon*rad),Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad)];
}
function orbit(id,t){
  const plane=Math.floor(id/30), u=2*Math.PI*(id%30+plane/24)/30+t*Math.sqrt(398600/a**3);
  const n=plane*Math.PI/12-t*2*Math.PI/86164;
  const x=Math.cos(u),y=Math.sin(u)*Math.cos(53*rad);
  return [x*Math.cos(n)-y*Math.sin(n),x*Math.sin(n)+y*Math.cos(n),Math.sin(u)*Math.sin(53*rad)];
}
function leg(g,s){
  const dot=g.reduce((v,x,i)=>v+x*s[i],0);
  const km=Math.sqrt(a*a+R*R-2*a*R*dot);
  return {km,el:Math.asin(Math.max(-1,Math.min(1,(a*dot-R)/km)))/rad};
}

const requirements={
  permission:'Service and satellite permission',
  spectrum:'Spectrum assignment',
  indiaOps:'India operations centre',
  registered:'Terminal registered',
  authentic:'Location integrity verified',
  clear:'Outside restricted area',
  premises:'Original or approved premises'
};
for(const table of [sites,hubs,requirements]){
  for(const value of Object.values(table))if(Array.isArray(value))Object.freeze(value);
  Object.freeze(table);
}
function fixture(site='Pune'){
  return {site,boundSite:site,issuedAt:0,expiresAt:86400,offset:0,error:10,mask:25,margin:1,
    ...Object.fromEntries(Object.keys(requirements).map(k=>[k,true])),
    online:Object.fromEntries(Object.keys(hubs).map(k=>[k,true]))};
}
function own(record,key){
  return record && typeof record==='object' && !Array.isArray(record)
    && Object.hasOwn(record,key);
}
function policy(p,t=0){
  const issues=Object.keys(requirements).filter(k=>!own(p,k)||p[k]!==true);
  if(!own(p,'site')||typeof p.site!=='string'||!Object.hasOwn(sites,p.site))issues.push('unknownSite');
  if(!own(p,'boundSite')||p.boundSite!==p.site)issues.push('binding');
  if(!['issuedAt','expiresAt'].every(k=>own(p,k)&&Number.isSafeInteger(p[k])&&p[k]>=0)
    ||!Number.isSafeInteger(t)||t<p.issuedAt||t>=p.expiresAt)issues.push('evidenceWindow');
  if(!['offset','error'].every(k=>own(p,k)&&Number.isFinite(p[k])&&p[k]>=0)
    ||p.offset+p.error>100)issues.push('position');
  return issues;
}
const coords=Object.fromEntries(Object.entries({...sites,...hubs}).map(([k,v])=>[k,ground(v)]));
function evaluate(t,p,previous,span=1){
  if(!Number.isSafeInteger(t)||t<0)throw RangeError('Invalid time');
  if(!Number.isSafeInteger(span)||span<1||!Number.isSafeInteger(t+span))throw RangeError('Invalid interval');
  const issues=policy(p,t);
  if(!issues.includes('evidenceWindow')&&p.expiresAt<t+span)issues.push('evidenceWindow');
  const blocked=reason=>({t,reason,issues,paths:0,route:null,backup:null});
  if(issues.length)return blocked('policy');
  if(!own(p,'mask')||!own(p,'margin')||![25,35,45].includes(p.mask)||![0,1,2].includes(p.margin))return blocked('configuration');
  const active=Object.keys(hubs).filter(h=>own(p,'online')&&own(p.online,h)&&p.online[h]===true);
  if(!active.length)return blocked('gateway');
  const paths=[];
  let visible=false;
  for(let id=0;id<720;id++){
    const s=orbit(id,t),up=leg(coords[p.site],s);
    if(up.el<p.mask)continue;
    visible=true;
    for(const hub of active){
      const down=leg(coords[hub],s);
      if(down.el<25)continue;
      paths.push({id,hub,el:up.el,down:down.el,rtt:2*(up.km+down.km)/299.792458});
    }
  }
  if(!paths.length)return blocked(visible?'no_common_view':'sky_mask');
  paths.sort((x,y)=>x.rtt-y.rtt);
  const old=paths.find(x=>x.id===previous?.id&&x.hub===previous.hub);
  const route=old&&old.rtt<=paths[0].rtt+p.margin?old:paths[0];
  const backup=paths.find(x=>x.id!==route.id&&x.hub!==route.hub)??null;
  return {t,issues,reason:'connected',paths:paths.length,route,backup};
}
function run(p,count=720,change=()=>{}){
  if(!Number.isInteger(count)||count<1||count>8640)throw RangeError('Invalid duration');
  const rows=[],delays=[],outages=[];
  let switches=0,prev=null,gap=0,longestGap=0;
  for(let i=0;i<count;i++){
    const input=structuredClone(p);
    change(input,i*10);
    const row=evaluate(i*10,input,prev,10),r=row.route;
    rows.push(row);
    if(r){
      gap=0;
      delays.push(r.rtt);
      if(prev&&(prev.hub!==r.hub||prev.id!==r.id))switches++;
    }else{
      gap+=10;
      longestGap=Math.max(gap,longestGap);
      const last=outages.at(-1);
      if(last?.reason===row.reason&&last.end===row.t)last.end+=10;
      else outages.push({start:row.t,end:row.t+10,reason:row.reason});
    }
    prev=r;
  }
  delays.sort((a,b)=>a-b);
  return {rows,outages,longestGap,switches,backupSeconds:rows.filter(r=>r.backup).length*10,availability:delays.length/count,p95:delays[Math.ceil(delays.length*.95)-1]??null};
}
if(typeof module!=='undefined')module.exports={fixture,requirements,policy,evaluate,run,sites,hubs,leg,orbit};
