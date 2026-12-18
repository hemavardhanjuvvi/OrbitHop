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
