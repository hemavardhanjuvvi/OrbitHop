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
    },getContext(){return {fillRect(){},clearRect(){}}}};
  }
  for(const [,id] of read('index.html').matchAll(/ id="([^"]+)"/g))nodes[id]=element();
  for(const [id,value] of Object.entries({time:0,mask:25,margin:1,site:'Pune',validity:86400}))nodes[id].value=value;
  nodes.start.valueAsNumber=nodes.duration.valueAsNumber=nodes.offset.valueAsNumber=0;
  const ctx=vm.createContext({structuredClone,clearInterval,Option:class {},document:{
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
});
const {exportTrace,outageWindow}=require('./trace');
test('trace preserves outage boundaries and excludes identifying metadata',()=>{
  const p=fixture();p.expiresAt=1200;
  const data=JSON.parse(exportTrace(run(p,720,outageWindow(5,10))));
  assert.deepEqual(data,{format:'vyom-link-v1',seconds:10,states:'1'.repeat(30)+'G'.repeat(60)+'1'.repeat(30)+'P'.repeat(600)});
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
