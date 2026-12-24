// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
"use strict";
const Rain=typeof module==='undefined'?{rainAttenuation,stormRate,rainShare}:require('./rain');
const Orbits=typeof module==='undefined'?{createSet}:require('./tle');
const R=6371, rad=Math.PI/180, MU=398600, EARTH_DAY=86164, LIGHT=299.792458;
const sites={Pune:[18.52,73.86],Jaipur:[26.91,75.79],Kochi:[9.93,76.27],Guwahati:[26.14,91.74]};
const hubs={Mumbai:[19.08,72.88],Hyderabad:[17.39,78.49],Kolkata:[22.57,88.36]};
// Walker-delta shells. Starlink and Kuiper values follow public FCC filings, as used by Hypatia.
// Phasing factor 1 and the epoch are assumptions; real satellites drift from these slots.
const constellations={
  synthetic:{name:'Synthetic 24 × 30',planes:24,perPlane:30,altitude:550,inclination:53,phasing:1},
  starlink:{name:'Starlink shell 1 · 72 × 22',planes:72,perPlane:22,altitude:550,inclination:53,phasing:1},
  kuiper:{name:'Kuiper 630 km · 34 × 34',planes:34,perPlane:34,altitude:630,inclination:51.9,phasing:1}
};
function radius(shell){return R+shell.altitude}
// Element sets loaded at run time. Keys are kept out of the frozen catalogue above.
const tleSets=new Map();
function loadTLE(text){
  const set=Orbits.createSet(text),key='tle-'+(tleSets.size+1);
  tleSets.set(key,set);
  return {key,count:set.count,start:set.start,names:set.names};
}
function orbit(id,t,shell=constellations.synthetic){
  const {planes,perPlane,inclination,phasing}=shell,a=radius(shell);
  const plane=Math.floor(id/perPlane),u=2*Math.PI*(id%perPlane+plane*phasing/planes)/perPlane+t*Math.sqrt(MU/a**3);
  const n=plane*Math.PI*2/planes-t*2*Math.PI/EARTH_DAY;
  const x=Math.cos(u),y=Math.sin(u)*Math.cos(inclination*rad);
  return [x*Math.cos(n)-y*Math.sin(n),x*Math.sin(n)+y*Math.cos(n),Math.sin(u)*Math.sin(inclination*rad)];
}
function ground([lat,lon]){
  return [Math.cos(lat*rad)*Math.cos(lon*rad),Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad)];
}
function leg(g,s,a=R+550){
  const dot=g.reduce((v,x,i)=>v+x*s[i],0);
  const km=Math.sqrt(a*a+R*R-2*a*R*dot);
  return {km,el:Math.asin(Math.max(-1,Math.min(1,(a*dot-R)/km)))/rad};
}
// Azimuth clockwise from north, as a dish obstruction map draws it.
function azimuth([lat,lon],s,a){
  const g=ground([lat,lon]),d=s.map((v,i)=>a*v-R*g[i]);
  const east=[-Math.sin(lon*rad),Math.cos(lon*rad),0];
  const north=[-Math.sin(lat*rad)*Math.cos(lon*rad),-Math.sin(lat*rad)*Math.sin(lon*rad),Math.cos(lat*rad)];
  const e=d.reduce((v,x,i)=>v+x*east[i],0),n=d.reduce((v,x,i)=>v+x*north[i],0);
  return (Math.atan2(e,n)/rad+360)%360;
}
// Smallest dot product between ground and satellite directions that can reach an elevation.
function minDot(el,a){
  const e=el*rad,gamma=Math.acos(R/a*Math.cos(e))-e;
  return Math.cos(gamma)-1e-9;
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
for(const table of [sites,hubs,requirements,constellations]){
  for(const value of Object.values(table))if(typeof value==='object')Object.freeze(value);
  Object.freeze(table);
}
function fixture(site='Pune'){
  return {site,boundSite:site,issuedAt:0,expiresAt:86400,offset:0,error:10,mask:25,margin:1,
    constellation:'synthetic',isl:false,scheduler:'continuous',obstructions:[],storm:null,fadeMargin:10,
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
function validSector(s){
  return s&&typeof s==='object'&&!Array.isArray(s)&&Object.keys(s).length===3
    &&['from','to'].every(k=>Number.isInteger(s[k])&&s[k]>=0&&s[k]<360)
    &&Number.isInteger(s.el)&&s.el>0&&s.el<=90&&s.from!==s.to;
}
function configured(p){
  return own(p,'mask')&&own(p,'margin')&&[25,35,45].includes(p.mask)&&[0,1,2].includes(p.margin)
    &&own(p,'constellation')&&(Object.hasOwn(constellations,p.constellation)||tleSets.has(p.constellation))
    &&own(p,'isl')&&typeof p.isl==='boolean'&&!(p.isl&&tleSets.has(p.constellation))
    &&own(p,'fadeMargin')&&[3,6,10,15].includes(p.fadeMargin)&&own(p,'storm')&&validStorm(p.storm)
    &&own(p,'scheduler')&&['continuous','starlink15'].includes(p.scheduler)
    &&own(p,'obstructions')&&Array.isArray(p.obstructions)&&p.obstructions.length<=8&&p.obstructions.every(validSector);
}
function validStorm(s){
  return s===null||(s&&typeof s==='object'&&!Array.isArray(s)&&Object.keys(s).length===3
    &&Number.isInteger(s.start)&&s.start>=0&&s.start<=1440&&Number.isInteger(s.duration)&&s.duration>=1&&s.duration<=240
    &&Number.isFinite(s.peak)&&s.peak>0&&s.peak<=250);
}
function blockedBy(sectors,az,el){
  return sectors.some(({from,to,el:top})=>el<top&&(from<to?az>=from&&az<to:az>=from||az<to));
}
// Starlink reassigns terminals on a global 15 s cadence at seconds 12, 27, 42 and 57 of the UTC minute.
// Walker shells start on a whole minute. A loaded file starts at its newest epoch, on any second.
function crossesEpoch(t,span,key){
  t+=(tleSets.get(key)?.start??0)/1000%60;
  return Math.floor((t-12)/15)>Math.floor((t-span-12)/15);
}
const coords=Object.fromEntries(Object.entries({...sites,...hubs}).map(([k,v])=>[k,ground(v)]));
const gridCache=new Map();
// +Grid: each satellite links to its two in-plane neighbours and the same slot in adjacent planes.
function grid(key){
  if(!gridCache.has(key)){
    const {planes,perPlane}=constellations[key],links=[];
    for(let id=0;id<planes*perPlane;id++){
      const plane=Math.floor(id/perPlane),slot=id%perPlane;
      links.push([plane*perPlane+(slot+1)%perPlane,plane*perPlane+(slot+perPlane-1)%perPlane,
        ((plane+1)%planes)*perPlane+slot,((plane+planes-1)%planes)*perPlane+slot]);
    }
    gridCache.set(key,links);
  }
  return gridCache.get(key);
}
// Multi-source Dijkstra over inter-satellite links. Sources start with their downlink distance.
// The search stops once every target (a satellite the terminal can use) is settled.
function islDistances(positions,links,a,sources,targets){
  const n=positions.length,dist=new Float64Array(n).fill(Infinity),exit=new Int32Array(n).fill(-1),hops=new Int32Array(n);
  const done=new Uint8Array(n),keys=[],nodes=[];
  let remaining=new Set(targets).size;
  const push=(d,v)=>{let i=keys.length;keys.push(d);nodes.push(v);
    while(i){const j=(i-1)>>1;if(keys[j]<=d)break;keys[i]=keys[j];nodes[i]=nodes[j];i=j}keys[i]=d;nodes[i]=v};
  const pop=()=>{const v=nodes[0],d=keys.pop(),w=nodes.pop(),size=keys.length;
    if(size){let i=0;for(;;){const l=2*i+1,r=l+1;let m=l;if(l>=size)break;if(r<size&&keys[r]<keys[l])m=r;if(keys[m]>=d)break;keys[i]=keys[m];nodes[i]=nodes[m];i=m}keys[i]=d;nodes[i]=w}
    return v};
  const wanted=new Uint8Array(n);for(const v of targets)wanted[v]=1;
  for(const [v,d] of sources)if(d<dist[v]){dist[v]=d;exit[v]=v;push(d,v)}
  while(keys.length&&remaining){
    const d=keys[0],v=pop();
    if(done[v])continue;
    done[v]=1;
    if(wanted[v])remaining--;
    const pv=positions[v];
    for(const w of links[v]){
      if(done[w])continue;
      const pw=positions[w],dx=pv[0]-pw[0],dy=pv[1]-pw[1],dz=pv[2]-pw[2],nd=d+a*Math.sqrt(dx*dx+dy*dy+dz*dz);
      if(nd<dist[w]){dist[w]=nd;exit[w]=exit[v];hops[w]=hops[v]+1;push(nd,w)}
    }
  }
  return {dist,exit,hops};
}
function evaluate(t,p,previous,span=1){
  if(!Number.isSafeInteger(t)||t<0)throw RangeError('Invalid time');
  if(!Number.isSafeInteger(span)||span<1||!Number.isSafeInteger(t+span))throw RangeError('Invalid interval');
  const issues=policy(p,t);
  if(!issues.includes('evidenceWindow')&&p.expiresAt<t+span)issues.push('evidenceWindow');
  const blocked=reason=>({t,reason,issues,paths:0,route:null,backup:null});
  if(issues.length)return blocked('policy');
  if(!configured(p))return blocked('configuration');
  const active=Object.keys(hubs).filter(h=>own(p,'online')&&own(p.online,h)&&p.online[h]===true);
  if(!active.length)return blocked('gateway');
  const terminal=coords[p.site],rate=Rain.stormRate(p.storm,t),ingress=[];
  let visible=false,clearSky=false,dry=false,count=0,positions=null,shell=null,a=0;
  const consider=(id,u,radiusKm)=>{
    if(terminal[0]*u[0]+terminal[1]*u[1]+terminal[2]*u[2]<minDot(p.mask,radiusKm))return;
    const up=leg(terminal,u,radiusKm);
    if(up.el<p.mask)return;
    visible=true;
    const az=azimuth(sites[p.site],u,radiusKm);
    if(blockedBy(p.obstructions,az,up.el))return;
    clearSky=true;
    const fade=rate?Rain.rainAttenuation(p.site,up.el,rate):0;
    if(fade>p.fadeMargin)return;
    dry=true;
    ingress.push({id,el:up.el,az,km:up.km,fade,u,a:radiusKm});
  };
  if(tleSets.has(p.constellation)){
    const {ids,units,radii}=tleSets.get(p.constellation).at(t);
    for(let k=0;k<ids.length;k++)consider(ids[k],units[k],radii[k]);
  }else{
    shell=constellations[p.constellation];a=radius(shell);count=shell.planes*shell.perPlane;positions=new Array(count);
    for(let id=0;id<count;id++)consider(id,positions[id]=orbit(id,t,shell),a);
  }
  const downMin=p.isl?minDot(25,a):1;
  const paths=[];
  if(p.isl){
    const links=grid(p.constellation);
    if(ingress.length)for(const hub of active){
      const sources=[];
      for(let id=0;id<count;id++){
        const s=positions[id],g=coords[hub];
        if(g[0]*s[0]+g[1]*s[1]+g[2]*s[2]<downMin)continue;
        const down=leg(g,s,a);
        if(down.el>=25)sources.push([id,down.km]);
      }
      if(!sources.length)continue;
      const {dist,exit,hops}=islDistances(positions,links,a,sources,ingress.map(u=>u.id));
      for(const u of ingress)if(dist[u.id]<Infinity){
        const down=leg(coords[hub],positions[exit[u.id]],a);
        paths.push({id:u.id,exit:exit[u.id],hops:hops[u.id],hub,el:u.el,az:u.az,fade:u.fade,down:down.el,rtt:2*(u.km+dist[u.id])/LIGHT});
      }
    }
  }else for(const u of ingress)for(const hub of active){
    const down=leg(coords[hub],u.u,u.a);
    if(down.el<25)continue;
    paths.push({id:u.id,exit:u.id,hops:0,hub,el:u.el,az:u.az,fade:u.fade,down:down.el,rtt:2*(u.km+down.km)/LIGHT});
  }
  if(!paths.length)return blocked(!visible?'sky_mask':!clearSky?'obstructed':!dry?'rain':'no_common_view');
  paths.sort((x,y)=>x.rtt-y.rtt);
  const old=paths.find(x=>x.id===previous?.id&&x.hub===previous.hub);
  const epoch=p.scheduler!=='starlink15'||crossesEpoch(t,span,p.constellation);
  const route=old&&(!epoch||old.rtt<=paths[0].rtt+p.margin)?old:paths[0];
  const forced=Boolean(previous&&!old);
  const backup=paths.find(x=>x.id!==route.id&&x.hub!==route.hub)??null;
  const highest=paths.reduce((m,x)=>Math.max(m,x.el),0);
  return {t,issues,reason:'connected',paths:paths.length,route,backup,forced,highest};
}
function run(p,count=720,change=()=>{}){
  if(!Number.isInteger(count)||count<1||count>8640)throw RangeError('Invalid duration');
  const rows=[],delays=[],outages=[];
  let switches=0,forced=0,prev=null,gap=0,longestGap=0;
  for(let i=0;i<count;i++){
    const input=structuredClone(p);
    change(input,i*10);
    const row=evaluate(i*10,input,prev,10),r=row.route;
    rows.push(row);
    if(r){
      gap=0;
      delays.push(r.rtt);
      if(prev&&(prev.hub!==r.hub||prev.id!==r.id)){switches++;if(row.forced)forced++}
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
  return {rows,outages,longestGap,switches,forcedSwitches:forced,backupSeconds:rows.filter(r=>r.backup).length*10,
    availability:delays.length/count,p95:delays[Math.ceil(delays.length*.95)-1]??null};
}
// Hours of an average year in which rain alone cuts the link. For every moment of the orbit, P.618 gives the share of
// the year in which rain exceeds the margin at that elevation. Weather does not follow satellites, so the two average.
// highest: the terminal moves to the highest usable satellite when it rains. chosen: it stays on the fastest path.
function rainyear(p,seconds=7200,step=60){
  const q={...structuredClone(p),storm:null},known=new Map(),hours=8766/100;
  const share=el=>{const k=Math.round(el*4)/4;if(!known.has(k))known.set(k,Rain.rainShare(p.site,k,p.fadeMargin));return known.get(k)};
  let n=0,best=0,kept=0,prev=null;
  for(let t=0;t<seconds;t+=step){
    const row=evaluate(t,q,prev,step);prev=row.route;
    if(!row.route)continue;
    n++;best+=share(row.highest);kept+=share(row.route.el);
  }
  return n?{highest:best/n*hours,chosen:kept/n*hours,samples:n}:null;
}
if(typeof module!=='undefined')module.exports={rainyear,fixture,requirements,policy,evaluate,run,sites,hubs,leg,orbit,azimuth,constellations,grid,loadTLE,tleSets};
