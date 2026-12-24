// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
'use strict';
// Real orbits from two-line element sets, propagated with SGP4 by the vendored satellite.js (MIT).
// CelesTrak publishes Starlink and Kuiper element sets that this module reads offline.
const SGP4=typeof module==='undefined'?satellite:require('./vendor/satellite.min.js');
const TLE_LIMIT=2500000,SAT_LIMIT=15000,EARTH_RADIUS=6371,DEG2RAD=Math.PI/180;
function checksum(line){
  let sum=0;
  for(const c of line.slice(0,68))sum+=c==='-'?1:/[0-9]/.test(c)?+c:0;
  return sum%10;
}
function parseTLE(text){
  if(typeof text!=='string'||text.length>TLE_LIMIT)throw Error('Element sets are limited to 2.5 MB.');
  const lines=text.split(/\r?\n/).map(l=>l.trimEnd()).filter(Boolean),sats=[];
  for(let i=0;i<lines.length;){
    let name=null;
    if(!lines[i].startsWith('1 ')){name=lines[i].trim().slice(0,40);i++}
    const l1=lines[i],l2=lines[i+1];
    if(!l1?.startsWith('1 ')||!l2?.startsWith('2 ')||l1.length!==69||l2.length!==69)
      throw Error('Line '+(i+1)+' does not start a valid two-line element set.');
    if(checksum(l1)!==+l1[68]||checksum(l2)!==+l2[68])throw Error('Checksum mismatch at line '+(i+1)+'.');
    if(l1.slice(2,7)!==l2.slice(2,7))throw Error('Catalogue numbers differ at line '+(i+1)+'.');
    const satrec=SGP4.twoline2satrec(l1,l2);
    if(!satrec.error)sats.push({name:name??'NORAD '+l1.slice(2,7).trim(),norad:l1.slice(2,7).trim(),satrec});
    i+=2;
    if(sats.length>SAT_LIMIT)throw Error('At most '+SAT_LIMIT+' satellites per file.');
  }
  if(!sats.length)throw Error('No usable element sets found.');
  // Start the simulation at the newest epoch, rounded to the second, where SGP4 is most accurate.
  const newest=Math.max(...sats.map(s=>(s.satrec.jdsatepoch+(s.satrec.jdsatepochF??0)-2440587.5)*86400000));
  return {sats,start:Math.round(newest/1000)*1000};
}
function ecef(satrec,ms){
  const date=new Date(ms),pv=SGP4.propagate(satrec,date);
  if(!pv||!pv.position||!Number.isFinite(pv.position.x))return null;
  const f=SGP4.eciToEcf(pv.position,SGP4.gstime(date)),r=Math.hypot(f.x,f.y,f.z);
  return r>EARTH_RADIUS+150?{u:[f.x/r,f.y/r,f.z/r],r}:null;
}
// Satellites that may serve India in each five-minute window. Everything outside a cap around
// 22 N 80 E wide enough for every site, the widest visibility cone and five minutes of motion
// is skipped, which keeps a 9000-satellite file fast without changing which links exist.
const INDIA=[Math.cos(22*DEG2RAD)*Math.cos(80*DEG2RAD),Math.cos(22*DEG2RAD)*Math.sin(80*DEG2RAD),Math.sin(22*DEG2RAD)];
function createSet(text){
  const {sats,start}=parseTLE(text),windows=new Map(),steps=new Map();
  function candidates(w){
    if(!windows.has(w)){
      const mid=start+(w*300+150)*1000,ids=[];
      sats.forEach((s,id)=>{
        const p=ecef(s.satrec,mid);if(!p)return;
        const a=p.r,gamma=Math.acos(EARTH_RADIUS/a*Math.cos(25*DEG2RAD))-25*DEG2RAD;
        const travel=150*Math.sqrt(398600.4418/a)/EARTH_RADIUS;
        const cap=Math.cos(Math.min(Math.PI,13*DEG2RAD+gamma+travel+2*DEG2RAD));
        if(p.u[0]*INDIA[0]+p.u[1]*INDIA[1]+p.u[2]*INDIA[2]>=cap)ids.push(id);
      });
      windows.set(w,ids);
    }
    return windows.get(w);
  }
  function at(t){
    if(!steps.has(t)){
      const ids=[],units=[],radii=[];
      for(const id of candidates(Math.floor(t/300))){
        const p=ecef(sats[id].satrec,start+t*1000);
        if(p){ids.push(id);units.push(p.u);radii.push(p.r)}
      }
      steps.set(t,{ids,units,radii});
    }
    return steps.get(t);
  }
  return {count:sats.length,start,names:sats.map(s=>s.name),at};
}
// Export a Walker shell as circular element sets aligned with the model's Earth-fixed frame,
// so other SGP4 tools can load the same constellation.
function walkerTLE(shell,startMs){
  if(!Number.isFinite(startMs))throw Error('The start time is not a valid date. Use a form like 2026-01-01T00:30:00Z.');
  const gmst=SGP4.gstime(new Date(startMs))/DEG2RAD,a=EARTH_RADIUS+shell.altitude;
  const motion=86400/(2*Math.PI*Math.sqrt(a**3/398600));
  const day=new Date(startMs),jan1=Date.UTC(day.getUTCFullYear(),0,1);
  const epoch=String(day.getUTCFullYear()%100).padStart(2,'0')+(1+(startMs-jan1)/86400000).toFixed(8).padStart(12,'0');
  const fix=line=>line.padEnd(68)+checksum(line.padEnd(68));
  const out=[];
  for(let id=0;id<shell.planes*shell.perPlane;id++){
    const plane=Math.floor(id/shell.perPlane),slot=id%shell.perPlane,n=String(90000+id%9999).padStart(5,'0');
    const raan=((plane*360/shell.planes+gmst)%360+360)%360,anomaly=(360*(slot+plane*shell.phasing/shell.planes)/shell.perPlane)%360;
    out.push('SIM-'+String(id).padStart(4,'0'),
      fix('1 '+n+'U 26001A   '+epoch+'  .00000000  00000-0  00000-0 0  999'),
      fix('2 '+n+' '+shell.inclination.toFixed(4).padStart(8)+' '+raan.toFixed(4).padStart(8)+' 0000001   0.0000 '
        +anomaly.toFixed(4).padStart(8)+' '+motion.toFixed(8).padStart(11)+'    1'));
  }
  return out.join('\n');
}
if(typeof module!=='undefined')module.exports={parseTLE,createSet,walkerTLE,checksum};
