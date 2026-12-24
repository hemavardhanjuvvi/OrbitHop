// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,policy,requirements,run,evaluate,leg,orbit,sites}=require('./model');
const {metrics,benchmark}=require('./cli');
test('overhead slant range and orbit norm',()=>{
  assert.equal(leg([1,0,0],[1,0,0]).km,550);
  for(let id=0;id<720;id++)assert(Math.abs(Math.hypot(...orbit(id,600))-1)<1e-12);
});
for(const k of Object.keys(requirements))test('missing or invalid '+k+' immediately disconnects',()=>{
  const p=fixture(),r=evaluate(0,p).route;
  assert(r);
  for(const value of [false,undefined,'true',1,null]){
    p[k]=value;
    assert.equal(evaluate(10,p,r).route,null);
    assert(policy(p).includes(k));
  }
});
test('position uncertainty consumes binding budget',()=>{
  const p=fixture();p.offset=90;
  assert.deepEqual(policy(p),[]);
  for(const value of [90.01,-1,Infinity,NaN,'0',null]){
    p.offset=value;assert(policy(p).includes('position'));
  }
});
test('no foreign fallback and no sticky routing after loss',()=>{
  const p=fixture(),first=evaluate(0,p).route;
  assert.equal(first.hub,'Mumbai');
  p.online={Hyderabad:true,London:true};
  assert.equal(evaluate(0,p,first).route.hub,'Hyderabad');
  p.online={London:true};
  assert.equal(evaluate(0,p,first).reason,'gateway');
});
test('restricted interval includes idle periods and ends at restored eligibility',()=>{
  const r=run(fixture(),10,(p,t)=>p.clear=t<20||t>=80);
  assert.deepEqual(r.outages,[{start:20,end:80,reason:'policy'}]);
  assert.equal(r.availability,.4);
});
test('all paths satisfy geometry and maximum tolerance',()=>{
  for(const site of Object.keys(sites)){
    const p=fixture(site);
    let prev;
    for(let t=0;t<7200;t+=60){
      const best=evaluate(t,p).route,r=evaluate(t,p,prev).route;
      if(r)assert(r.el>=25&&r.down>=25&&r.rtt>=2200/299.792458&&r.rtt<=best.rtt+1);
      else assert(!best);
      prev=r;
    }
  }
});
test('no observations yield no delay estimate or location labels',()=>{
  const p=fixture();p.registered=false;
  const r=run(p);
  assert.equal(r.p95,null);assert.match(metrics(r),/NaN/);assert.doesNotMatch(metrics(r),/Pune/);
});
test('benchmark reproduces the published data',()=>{
  assert.equal(benchmark(),require('fs').readFileSync(__dirname+'/results.csv','utf8').trim().replaceAll('\r',''));
});
test('fixed site change requires a matching binding',()=>{
  const p=fixture();p.site='Jaipur';
  assert.deepEqual(evaluate(0,p).issues,['binding']);
  assert.equal(evaluate(0,fixture('Jaipur')).reason,'connected');
});
test('inherited eligibility and gateway fields do not grant access',()=>{
  assert.equal(evaluate(0,Object.create(fixture())).reason,'policy');
  const p=fixture();p.online=Object.create(p.online);
  assert.equal(evaluate(0,p).reason,'gateway');
  assert.equal(evaluate(0,null).reason,'policy');
  assert(Object.isFrozen(sites.Pune));
});
test('evidence is valid only in the half-open time interval',()=>{
  const p=fixture();p.issuedAt=10;p.expiresAt=20;
  assert.deepEqual(run(p,3).rows.map(r=>r.reason),['policy','connected','policy']);
  for(const v of [null,undefined,NaN,Infinity,'20',-5,11.5]){
    p.expiresAt=v;
    assert(policy(p,10).includes('evidenceWindow'));
  }
});
test('changing the reason does not split a continuous interruption',()=>{
  const result=run(fixture(),8,(p,t)=>{
    if(t>=10&&t<40)p.online={};
    if(t>=40&&t<70)p.registered=false;
  });
  assert.equal(result.outages.length,2);
  assert.equal(result.longestGap,60);
  assert.equal(result.availability,.25);
});
test('day-long policy trace never returns a route during a denial',()=>{
  const p=fixture();p.expiresAt=100;
  const trace=run(p,8640);
  assert(trace.rows.slice(10).every(r=>!r.route&&r.issues.includes('evidenceWindow')));
  assert.equal(trace.longestGap,86300);
});
test('never credits a full sample past evidence expiry',()=>{
  const p=fixture();p.expiresAt=19;
  assert.equal(run(p,2).availability,.5);
  assert.equal(evaluate(18,p).reason,'connected');
  assert.equal(evaluate(19,p).reason,'policy');
  assert.throws(()=>evaluate(0,p,null,0));
});
test('dashboard draws the selected scenario and handles denied evidence',()=>{
  const fs=require('node:fs'),vm=require('node:vm');
  const read=file=>fs.readFileSync(__dirname+'/'+file,'utf8');
  const nodes={},aside={};
  function element(){
    const classes=new Set();
    return {style:{},add(){},classList:{has:c=>classes.has(c),add:c=>classes.add(c),toggle:(c,on)=>on?classes.add(c):classes.delete(c)},append(...children){
      for(const e of children)if(e.id)nodes[e.id]=e;
    },getContext(){return new Proxy({},{get:(o,k)=>k in o?o[k]:()=>{},set:(o,k,v)=>(o[k]=v,true)})}};
  }
  for(const [,id] of read('index.html').matchAll(/ id="([^"]+)"/g))nodes[id]=element();
  for(const [id,value] of Object.entries({time:0,mask:25,margin:1,site:'Pune',validity:86400,shell:'synthetic',routing:'bent',scheduler:'continuous',obstruction:'none',storm:'0',fade:10}))nodes[id].value=value;
  nodes.stormStart.valueAsNumber=30;nodes.stormLength.valueAsNumber=60;
  nodes.start.valueAsNumber=nodes.duration.valueAsNumber=nodes.offset.valueAsNumber=0;
  const ctx=vm.createContext({structuredClone,clearInterval,setInterval:()=>1,Option:class {},document:{
    getElementById:id=>nodes[id],createElement:element,querySelector:()=>aside}});
  for(const [,file] of read('index.html').matchAll(/<script src="([^"]+)"/g))
    vm.runInContext(read(file),ctx,{filename:file});
  assert.equal(nodes.hub.textContent,'Mumbai');
  nodes.duration.valueAsNumber=121;aside.oninput();assert(nodes.trace.disabled);
  nodes.duration.valueAsNumber=0;
  nodes.Mumbai.checked=false;aside.oninput();
  assert.equal(nodes.hub.textContent,'Hyderabad');
  nodes.validity.value=3600;nodes.time.value=360;aside.oninput();
  assert(nodes.path.classList.has('down'));assert(nodes.status.classList.has('bad'));
  assert.match(nodes.event.textContent,/validity/);
  nodes.time.value=359;nodes.time.oninput();
  assert.doesNotMatch(nodes.event.textContent,/validity/);
  assert(!nodes.path.classList.has('down'));
  nodes.validity.value=86400;nodes.shell.value='kuiper';nodes.routing.value='isl';nodes.obstruction.value='east';aside.oninput();
  assert.match(nodes.sat.textContent,/^KU \d{4}/);assert.match(nodes.stats.textContent,/forced/);
  nodes.shell.value='starlink';nodes.routing.value='bent';nodes.obstruction.value='none';nodes.site.value='Kochi';nodes.storm.value='150';nodes.fade.value=6;aside.oninput();
  assert.match(nodes.gaps.textContent+nodes.stats.textContent,/./);assert.match(nodes.rainNote.textContent,/106.62/);
  const before=nodes.stats.textContent;nodes.storm.value='0';aside.oninput();assert.notEqual(nodes.stats.textContent,before);
  // An impossible storm must stop playback and clear the last city's results.
  nodes.play.onclick();assert.equal(nodes.play.textContent,'Pause');
  nodes.storm.value='150';nodes.stormLength.valueAsNumber=0;nodes.site.value='Pune';aside.oninput();
  assert.equal(nodes.play.textContent,'Play ×100');assert(nodes.play.disabled&&nodes.trace.disabled);
  assert.equal(nodes.status.textContent,'INVALID STORM');assert(nodes.status.classList.has('bad'));
  for(const id of ['city','hub','sat','delay'])assert.equal(nodes[id].textContent,'—');
  assert.doesNotMatch(nodes.stats.textContent,/connected/);
  nodes.stormLength.valueAsNumber=60;aside.oninput();
  assert.equal(nodes.city.textContent,'Pune');assert(!nodes.play.disabled);assert.match(nodes.stats.textContent,/connected/);
});
const {exportTrace,outageWindow}=require('./trace');
test('trace preserves outage boundaries and excludes identifying metadata',()=>{
  const p=fixture();p.expiresAt=1200;
  const data=JSON.parse(exportTrace(run(p,720,outageWindow(5,10))));
  assert.deepEqual(data,{format:'orbithop-link-v1',seconds:10,states:'1'.repeat(30)+'G'.repeat(60)+'1'.repeat(30)+'P'.repeat(600)});
});
test('invalid outages and incomplete histories are rejected',()=>{
  for(const n of [NaN,1.5,-2,121])assert.throws(()=>outageWindow(0,n));
  assert.throws(()=>outageWindow(119,2));
  assert.throws(()=>exportTrace(run(fixture(),2)));
  const r=run(fixture(),720,outageWindow(0,120));r.rows[5].t=4;
  assert.throws(()=>exportTrace(r));
});
test('gateway recovery never restores a denied terminal',()=>{
  const p=fixture();p.clear=false;
  assert.equal(JSON.parse(exportTrace(run(p,720,outageWindow(0,10)))).states,'P'.repeat(720));
});
test('backup requires distinct endpoints and passes the same eligibility checks',()=>{
  const p=fixture(),r=run(p,60);
  assert(r.backupSeconds>0);
  for(const {route,backup} of r.rows)if(backup){
    assert.notEqual(route.id,backup.id);
    assert.notEqual(route.hub,backup.hub);
    assert(backup.el>=25&&backup.down>=25);
  }
  p.online={Mumbai:true};
  const one=evaluate(0,p);
  assert(one.paths>1);assert.equal(one.backup,null);
  p.clear=false;
  assert.equal(evaluate(0,p).backup,null);
});
const {constellations,azimuth,grid}=require('./model');
const {shells}=require('./cli');
test('filed shells have the right size, altitude and closed +Grid',()=>{
  for(const [key,s] of Object.entries(constellations)){
    const count=s.planes*s.perPlane,links=grid(key);
    assert.equal(links.length,count);
    for(let id=0;id<count;id+=97)assert(Math.abs(Math.hypot(...orbit(id,1234,s))-1)<1e-12);
    for(let v=0;v<count;v++)for(const w of links[v])assert(links[w].includes(v));
  }
  assert.equal(constellations.starlink.planes*constellations.starlink.perPlane,1584);
  assert.equal(constellations.kuiper.planes*constellations.kuiper.perPlane,1156);
});
test('azimuth follows compass convention',()=>{
  const near=(x,y)=>assert(Math.abs(x-y)<1e-9);
  near(azimuth([0,0],[Math.cos(.1),0,Math.sin(.1)],6921),0);
  near(azimuth([0,0],[Math.cos(.1),Math.sin(.1),0],6921),90);
  near(azimuth([0,0],[Math.cos(.1),-Math.sin(.1),0],6921),270);
});
test('ISL routes match a brute-force shortest path and never lose to bent pipe',()=>{
  const shell=constellations.kuiper,a=6371+shell.altitude,links=grid('kuiper');
  for(const t of [0,1830,4410]){
    const p=fixture('Kochi');p.constellation='kuiper';p.isl=true;p.margin=0;p.online={Kolkata:true};
    const r=evaluate(t,p).route;
    const pos=Array.from({length:1156},(_,id)=>orbit(id,t,shell));
    const g=ground=>{const [la,lo]=ground.map(x=>x*Math.PI/180);return [Math.cos(la)*Math.cos(lo),Math.cos(la)*Math.sin(lo),Math.sin(la)]};
    const term=g(sites.Kochi),hub=g([22.57,88.36]);
    const dist=pos.map(s=>{const d=leg(hub,s,a);return d.el>=25?d.km:Infinity});
    for(let changed=true;changed;){changed=false;
      for(let v=0;v<1156;v++)for(const w of links[v]){const d=dist[w]+a*Math.hypot(...pos[v].map((x,i)=>x-pos[w][i]));if(d<dist[v]-1e-9){dist[v]=d;changed=true}}}
    let best=Infinity;
    for(let id=0;id<1156;id++){const u=leg(term,pos[id],a);if(u.el>=25)best=Math.min(best,2*(u.km+dist[id])/299.792458)}
    assert(Math.abs(r.rtt-best)<1e-9);
    p.isl=false;const bent=evaluate(t,p).route;
    if(bent)assert(r.rtt<=bent.rtt+1e-9);
  }
});
test('Starlink scheduler only changes satellites at 15 s epochs unless the route is lost',()=>{
  const p=fixture();p.constellation='starlink';p.scheduler='starlink15';p.margin=0;
  let prev=null,epochSwitches=0;
  for(const row of run(p).rows){
    const r=row.route,changed=r&&prev&&(r.id!==prev.id||r.hub!==prev.hub);
    const epoch=Math.floor((row.t-12)/15)>Math.floor((row.t-22)/15);
    if(changed&&!row.forced){assert(epoch);epochSwitches++}
    prev=r;
  }
  assert(epochSwitches>0);
});
test('obstruction sectors block only matching sky and export as visibility gaps',()=>{
  const p=fixture();p.constellation='starlink';p.obstructions=[{from:300,to:60,el:70}];
  for(const {route} of run(p,60).rows)if(route)assert(!(route.az>=300||route.az<60)||route.el>=70);
  p.obstructions=[{from:0,to:180,el:90},{from:180,to:0,el:90}];
  const r=evaluate(0,p);
  assert.equal(r.reason,'obstructed');
  assert.equal(JSON.parse(exportTrace(run(p,720))).states,'S'.repeat(720));
});
test('unknown shells, routing flags and malformed sectors are configuration errors',()=>{
  for(const change of [p=>p.constellation='oneweb',p=>p.isl='true',p=>p.scheduler='random',
    p=>p.obstructions=[{from:10,to:10,el:20}],p=>p.obstructions=[{from:0,to:90,el:20,x:1}],p=>p.obstructions={}]){
    const p=fixture();change(p);assert.equal(evaluate(0,p).reason,'configuration');
  }
});
test('constellation benchmark reproduces the published data',()=>{
  assert.equal(shells(),require('fs').readFileSync(__dirname+'/constellations.csv','utf8').trim().replaceAll('\r',''));
});
const {rainAttenuation,stormRate,coefficients,yearlyFade,rainShare}=require('./rain');
const {parseTLE,walkerTLE,checksum}=require('./tle');
const {loadTLE,tleSets}=require('./model');
const {monsoon,rainyears}=require('./cli'),{rainyear}=require('./model');
test('rain fade port matches ITU-Rpy for 360 site, frequency, elevation and rate cases',()=>{
  const ref=require('./itu-reference.json');
  assert.equal(ref.rows.length,360);
  for(const [site,f,el,rate,a] of ref.rows)assert(Math.abs(rainAttenuation(site,el,rate,f)-a)<=1e-4*Math.max(a,1e-3),site+' '+f+' '+el+' '+rate);
  const {k,alpha}=coefficients(12,45);assert(k>0.02&&k<0.03&&alpha>1.1&&alpha<1.25);
  assert.throws(()=>rainAttenuation('Delhi',40,10));assert.throws(()=>rainAttenuation('Pune',2,10));
});
test('yearly rain statistics match ITU-Rpy for 320 cases and invert cleanly',()=>{
  const ref=require('./itu-reference.json').yearly;
  assert.equal(ref.length,320);
  for(const [site,f,el,p,a] of ref)assert(Math.abs(yearlyFade(site,el,p,f)-a)<=1e-5*a,[site,f,el,p].join(' '));
  for(const site of ['Pune','Kochi'])for(const margin of [3,10])for(const el of [25,50,80])
    assert(Math.abs(yearlyFade(site,el,rainShare(site,el,margin))-margin)<1e-6);
  assert.equal(rainShare('Pune',80,60),0.001);assert.equal(rainShare('Kochi',25,0.1),5);
  assert.throws(()=>yearlyFade('Pune',40,0.0001));assert.throws(()=>yearlyFade('Pune',40,6));assert.throws(()=>yearlyFade('Delhi',40,1));
});
test('hours lost to rain average the ITU statistics over the satellites in view',()=>{
  assert.equal(rainyears(),require('fs').readFileSync(__dirname+'/rainyear.csv','utf8').trim());
  const p=fixture('Kochi');p.constellation='starlink';p.storm={start:0,duration:60,peak:200};
  const y=rainyear(p),all=Array.from({length:66},(_,i)=>rainShare('Kochi',25+i,10)*87.66);
  assert.equal(y.samples,120);assert(y.highest<=y.chosen&&y.chosen<Math.max(...all)&&y.highest>Math.min(...all));
  p.clear=false;assert.equal(rainyear(p),null);
});
test('storm profile is a raised cosine inside its window only',()=>{
  const s={start:10,duration:20,peak:80};
  assert.equal(stormRate(s,599),0);assert.equal(stormRate(s,1801),0);assert.equal(stormRate(null,900),0);
  assert(Math.abs(stormRate(s,1200)-80)<1e-9);assert(Math.abs(stormRate(s,900)-40)<1e-9);
});
test('rain removes only paths whose fade exceeds the margin and exports a v2 trace',()=>{
  const p=fixture('Kochi');p.constellation='starlink';p.fadeMargin=10;p.storm={start:30,duration:60,peak:106.62};
  const r=run(p);
  let rain=0;
  for(const row of r.rows){
    if(row.route){assert(row.route.fade<=10);if(row.t<1800||row.t>=5400)assert.equal(row.route.fade,0)}
    if(row.reason==='rain'){rain++;assert(row.t>1800&&row.t<5400)}
  }
  assert(rain>100);
  const trace=JSON.parse(exportTrace(r));
  assert.equal(trace.format,'orbithop-link-v2');assert.equal(trace.states.split('R').length-1,rain);
  assert.equal(JSON.parse(exportTrace(run(fixture(),720))).format,'orbithop-link-v1');
});
test('storm and fade margin inputs are validated',()=>{
  for(const change of [p=>p.fadeMargin=7,p=>p.storm={start:0,duration:0,peak:10},p=>p.storm={start:0,duration:10,peak:-1},
    p=>p.storm={start:0,duration:10,peak:10,extra:1},p=>p.storm=[]]){
    const p=fixture();change(p);assert.equal(evaluate(0,p).reason,'configuration');
  }
});
test('element sets reject bad checksums and mismatched catalogue numbers',()=>{
  const text=walkerTLE(constellations.synthetic,Date.UTC(2026,0,1,0,30)),lines=text.split('\n');
  assert.equal(parseTLE(text).sats.length,720);
  assert.equal(parseTLE(lines.filter((_,i)=>i%3).join('\n')).sats[0].name,'NORAD 90000');
  const bad=[...lines];bad[1]=bad[1].slice(0,68)+((+bad[1][68]+1)%10);
  assert.throws(()=>parseTLE(bad.join('\n')),/Checksum/);
  const swap=[...lines];swap[2]=lines[5];
  assert.throws(()=>parseTLE(swap.join('\n')),/Catalogue/);
  assert.throws(()=>parseTLE('hello'),/two-line/);
  assert.equal(checksum('1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  292'),7);
});
test('SGP4 on exported element sets reproduces the analytic shell',()=>{
  const start=Date.UTC(2026,0,1,0,30),info=loadTLE(walkerTLE(constellations.starlink,start));
  assert.equal(info.count,1584);assert.equal(info.start,start);
  const set=tleSets.get(info.key);
  for(const t of [0,3600,7190]){
    const {ids,units,radii}=set.at(t);
    assert(ids.length>50);
    ids.forEach((id,k)=>{
      const w=orbit(id,t,constellations.starlink),u=units[k];
      assert(Math.acos(Math.min(1,w[0]*u[0]+w[1]*u[1]+w[2]*u[2]))<0.5*Math.PI/180);
      assert(Math.abs(radii[k]-6921)<10);
    });
  }
  const p=fixture();p.constellation=info.key;
  const a=run(p),q=fixture();q.constellation='starlink';const b=run(q);
  assert.equal(a.availability,1);assert(Math.abs(a.p95-b.p95)<0.2);
  p.isl=true;assert.equal(evaluate(0,p).reason,'configuration');
});
test('loaded element sets keep the Starlink cadence on UTC seconds',()=>{
  for(const second of [0,7,41]){
    const info=loadTLE(walkerTLE(constellations.starlink,Date.UTC(2026,0,1,0,30,second)));
    assert.equal(info.start/1000%60,second);
    const p=fixture();p.constellation=info.key;p.scheduler='starlink15';p.margin=0;
    let prev=null,n=0;
    for(const {t,route:r,forced} of run(p,360).rows){
      if(r&&prev&&!forced&&(r.id!==prev.id||r.hub!==prev.hub)){
        const utc=second+t;n++;
        assert([12,27,42,57].some(k=>(utc-k+60)%60<10),'switch at UTC second '+utc%60);
      }
      prev=r;
    }
    assert(n>5);
  }
});
test('element set export rejects a date that cannot be read',()=>{
  assert.throws(()=>walkerTLE(constellations.synthetic,Date.parse('yesterday')),/not a valid date/);
});
test('monsoon benchmark reproduces the published data',()=>{
  assert.equal(monsoon(),require('fs').readFileSync(__dirname+'/monsoon.csv','utf8').trim().replaceAll('\r',''));
});
test('every source file carries the licence header and the licence is PolyForm Noncommercial',()=>{
  const fs=require('node:fs'),path=require('node:path');
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.name.startsWith('.')||['vendor','node_modules','licenses'].includes(e.name)?[]:
    e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
  const files=walk(__dirname).filter(f=>/\.(js|py|html)$/.test(f));
  assert(files.length>5);
  for(const f of files)assert.match(fs.readFileSync(f,'utf8').slice(0,400),/SPDX-License-Identifier: PolyForm-Noncommercial-1\.0\.0[\s\S]*Required Notice: Copyright 2026 Hemavardhan Juvvi/,f);
  assert.match(fs.readFileSync(__dirname+'/LICENSE','utf8'),/^# PolyForm Noncommercial License 1\.0\.0/);
  assert.match(fs.readFileSync(__dirname+'/NOTICE','utf8'),/^Required Notice: Copyright 2026 Hemavardhan Juvvi/);
});
test('the globe draws the laser path that the router chose',()=>{
  const vm=require('node:vm'),fs=require('node:fs'),read=f=>fs.readFileSync(__dirname+'/'+f,'utf8'),ctx=vm.createContext({structuredClone});
  for(const file of ['vendor/satellite.min.js','rain.js','tle.js','model.js','coast.js','globe.js'])vm.runInContext(read(file),ctx,{filename:file});
  const checked=vm.runInContext(`(()=>{
    let n=0;const bad=[];
    for(const key of ['starlink','kuiper'])for(const site of ['Kochi','Guwahati']){
      const p=fixture(site);p.constellation=key;p.isl=true;p.online.Hyderabad=p.online.Kolkata=false;
      for(let t=0;t<7200;t+=600){
        const r=evaluate(t,p).route;if(!r||!r.hops)continue;
        const shell=constellations[key],a=radius(shell),at=id=>orbit(id,t,shell),path=islPath(key,t,r.id,r.exit);
        let km=leg(ground(sites[site]),at(r.id),a).km+leg(ground(hubs[r.hub]),at(r.exit),a).km;
        for(let i=1;i<path.length;i++){if(!grid(key)[path[i-1]].includes(path[i]))bad.push('not a link');const u=at(path[i-1]),v=at(path[i]);km+=a*Math.hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2])}
        if(path.length!==r.hops+1||Math.abs(2*km/LIGHT-r.rtt)>1e-6)bad.push([key,site,t]);
        n++;
      }
    }
    return {n,bad:JSON.stringify(bad)};
  })()`,ctx);
  assert(checked.n>20);assert.equal(checked.bad,'[]');
});
test('the globe marks as usable exactly the satellites above the elevation mask',()=>{
  for(const mask of [25,35,45])for(let t=0;t<600;t+=200)for(let id=0;id<720;id++){
    const up=leg(ground73(),orbit(id,t)),near=dot3(ground73(),orbit(id,t))>=Math.cos(Math.acos(6371/6921*Math.cos(mask*Math.PI/180))-mask*Math.PI/180);
    if(Math.abs(up.el-mask)>1e-3)assert.equal(near,up.el>mask);
  }
  function ground73(){const [la,lo]=sites.Pune.map(v=>v*Math.PI/180);return [Math.cos(la)*Math.cos(lo),Math.cos(la)*Math.sin(lo),Math.sin(la)]}
  function dot3(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
});
