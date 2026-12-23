// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
'use strict';
// The globe: every satellite of the shell, the ones this terminal can use, and the path in use.
const land=COAST.map(ring=>{const out=[];for(let i=0;i<ring.length;i+=2)out.push(ground([ring[i],ring[i+1]]));return out});
const view={lat:14,lon:80,zoom:1.55};
// Satellites between the one serving the terminal and the one above the gateway, over +Grid links.
function islPath(key,t,from,to){
  const links=grid(key),shell=constellations[key],n=links.length,pos=new Array(n),dist=new Float64Array(n).fill(Infinity),back=new Int32Array(n).fill(-1),open=new Set([from]);
  const at=id=>pos[id]??=orbit(id,t,shell);
  dist[from]=0;
  while(open.size){
    let v=-1;for(const w of open)if(v<0||dist[w]<dist[v])v=w;
    if(v===to)break;
    open.delete(v);
    for(const w of links[v]){const a=at(v),b=at(w),d=dist[v]+Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);if(d<dist[w]){dist[w]=d;back[w]=v;open.add(w)}}
  }
  const path=[to];while(path[0]!==from&&back[path[0]]>=0)path.unshift(back[path[0]]);
  return path;
}
function skyAt(key,t){ // unit vectors and radii in Earth radii
  if(tleSets.has(key)){const {ids,units,radii}=tleSets.get(key).at(t);return ids.map((id,k)=>({id,u:units[k],r:radii[k]/R}))}
  const shell=constellations[key],r=radius(shell)/R,out=[];
  for(let id=0;id<shell.planes*shell.perPlane;id++)out.push({id,u:orbit(id,t,shell),r});
  return out;
}
function drawGlobe(canvas,{row,key,site,mask,online}){
  const box=canvas.clientWidth||600,z=typeof devicePixelRatio==='number'?Math.min(2,devicePixelRatio):1,H=Math.min(460,box*.78);
  canvas.width=box*z;canvas.height=H*z;
  const c=canvas.getContext('2d');c.setTransform(z,0,0,z,0,0);
  const S=H/2*.93*view.zoom,cx=box/2,cy=H/2,la=view.lat*rad,lo=view.lon*rad;
  const out=[Math.cos(la)*Math.cos(lo),Math.cos(la)*Math.sin(lo),Math.sin(la)],east=[-Math.sin(lo),Math.cos(lo),0],north=[-Math.sin(la)*Math.cos(lo),-Math.sin(la)*Math.sin(lo),Math.cos(la)];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const flat=(u,r=1)=>({x:cx+S*r*dot(u,east),y:cy-S*r*dot(u,north),d:r*dot(u,out)});
  const hidden=(u,r)=>dot(u,out)<0&&r*Math.hypot(dot(u,east),dot(u,north))<1;
  c.fillStyle='#050e18';c.fillRect(0,0,box,H);
  c.fillStyle='#0d2438';c.beginPath();c.arc(cx,cy,S,0,7);c.fill();
  c.save();c.beginPath();c.arc(cx,cy,S,0,7);c.clip();
  c.fillStyle='#1f4a52';c.strokeStyle='#3c7d80';c.lineWidth=.8;
  for(const ring of land){
    if(!ring.some(u=>dot(u,out)>0))continue;
    c.beginPath();
    for(const u of ring){let e=dot(u,east),n=dot(u,north);if(dot(u,out)<0){const k=1.02/Math.hypot(e,n);e*=k;n*=k}c.lineTo(cx+S*e,cy-S*n)}
    c.closePath();c.fill();c.stroke();
  }
  c.restore();
  const home=ground(sites[site]),floor=minDot;
  const list=skyAt(key,row.t),byId=new Map(list.map(s=>[s.id,s]));let usable=0;
  for(const s of list){
    if(hidden(s.u,s.r))continue;
    const sees=dot(home,s.u)>=floor(mask,s.r*R),p=flat(s.u,s.r);
    if(sees)usable++;
    c.fillStyle=sees?'#ffd07c':p.d>0?'#7f9bb4':'#3b5268';c.beginPath();c.arc(p.x,p.y,sees?3.4:1.5,0,7);c.fill();
  }
  const r=row.route,line=(pts,color,w)=>{c.strokeStyle=color;c.lineWidth=w;c.lineJoin='round';c.beginPath();for(const p of pts)c.lineTo(p.x,p.y);c.stroke()};
  if(r&&byId.has(r.id)&&byId.has(r.exit)){
    const chain=(r.hops?islPath(key,row.t,r.id,r.exit):[r.id]).map(id=>byId.get(id)).map(s=>flat(s.u,s.r));
    line([flat(home),...chain,flat(ground(hubs[r.hub]))],'#050e18',6);line([flat(home),...chain,flat(ground(hubs[r.hub]))],'#72ead3',2.6);
    c.fillStyle='white';for(const p of chain){c.beginPath();c.arc(p.x,p.y,4.6,0,7);c.fill()}
  }
  c.font='13px system-ui';c.textBaseline='middle';
  const pin=(name,at,color,left)=>{const p=flat(ground(at));if(p.d<0)return;c.fillStyle=color;c.beginPath();c.arc(p.x,p.y,5,0,7);c.fill();c.textAlign=left?'right':'left';const x=p.x+(left?-10:10),y=p.y-(name==='Pune'?13:0);c.strokeStyle='#050e18';c.lineWidth=4;c.strokeText(name,x,y);c.fillText(name,x,y)};
  for(const [name,at] of Object.entries(hubs))pin(name+(online[name]?'':' (off)'),at,online[name]?'#9fc2ff':'#8a94a3',at[1]<76);
  pin(site,sites[site],r?'#72ead3':'#ff9966',sites[site][1]<76&&site!=='Pune');
  return usable;
}
