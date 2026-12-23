// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
'use strict';
// Rain fade on the terminal's slant path, ported from the ITU-R recommendations as implemented in
// ITU-Rpy (MIT). P.838-3 gives specific attenuation, P.839-4 the rain height and P.618-13 steps 1-9
// the effective path length. The P.618 method predicts the attenuation exceeded 0.01% of a year from
// the rain rate exceeded 0.01% of a year. Applying it to the instantaneous rate of a passing storm is
// an engineering approximation, not a time-series model.
const RAIN_SITES=Object.freeze({
  // ITU-R P.839-4 rain height, P.1511 terrain height (km) and P.837-7 rate exceeded 0.01% (mm/h),
  // read from the ITU maps through ITU-Rpy 0.4.0.
  Pune:Object.freeze({lat:18.52,rainHeight:5.2498,altitude:0.5778,r001:63.36}),
  Jaipur:Object.freeze({lat:26.91,rainHeight:5.4132,altitude:0.4416,r001:61.79}),
  Kochi:Object.freeze({lat:9.93,rainHeight:5.0713,altitude:0.003,r001:106.62}),
  Guwahati:Object.freeze({lat:26.14,rainHeight:5.18,altitude:0.0795,r001:89.29})
});
const P838={
  kh:{a:[-5.33980,-0.35351,-0.23789,-0.94158],b:[-0.10008,1.2697,0.86036,0.64552],c:[1.13098,0.454,0.15354,0.16817],m:-0.18961,k:0.71147},
  kv:{a:[-3.80595,-3.44965,-0.39902,0.50167],b:[0.56934,-0.22911,0.73042,1.07319],c:[0.81061,0.51059,0.11899,0.27195],m:-0.16398,k:0.63297},
  ah:{a:[-0.14318,0.29591,0.32177,-5.37610,16.1721],b:[1.82442,0.77564,0.63773,-0.96230,-3.29980],c:[-0.55187,0.19822,0.13164,1.47828,3.4399],m:0.67849,k:-1.95537},
  av:{a:[-0.07771,0.56727,-0.20238,-48.2991,48.5833],b:[2.3384,0.95545,1.1452,0.791669,0.791459],c:[-0.76284,0.54039,0.26809,0.116226,0.116479],m:-0.053739,k:0.83433}
};
const deg=Math.PI/180;
function fit(t,f){
  const x=Math.log10(f);
  return t.a.reduce((s,a,j)=>s+a*Math.exp(-(((x-t.b[j])/t.c[j])**2)),0)+t.m*x+t.k;
}
function coefficients(f,el,tau=45){
  const KH=10**fit(P838.kh,f),KV=10**fit(P838.kv,f),aH=fit(P838.ah,f),aV=fit(P838.av,f);
  const c=Math.cos(el*deg)**2*Math.cos(2*tau*deg);
  const k=(KH+KV+(KH-KV)*c)/2;
  return {k,alpha:(KH*aH+KV*aV+(KH*aH-KV*aV)*c)/(2*k)};
}
function rainAttenuation(site,el,rate,f=12,tau=45){
  const s=RAIN_SITES[site];
  if(!s||!(el>=5&&el<=90)||!(rate>=0)||!(f>=1&&f<=100))throw RangeError('Invalid rain input');
  if(rate===0)return 0;
  const hr=s.rainHeight,hs=s.altitude,sin=Math.sin(el*deg),cos=Math.cos(el*deg);
  const Ls=(hr-hs)/sin,Lg=Math.abs(Ls*cos);
  const {k,alpha}=coefficients(f,el,tau),gamma=k*rate**alpha;
  const r001=1/(1+0.78*Math.sqrt(Lg*gamma/f)-0.38*(1-Math.exp(-2*Lg)));
  const eta=Math.atan2(hr-hs,Lg*r001)/deg;
  const dh=hr-hs<=0?1e-9:hr-hs;
  const Lr=eta>el?Lg*r001/cos:dh/sin;
  const xi=Math.abs(s.lat)<36?36-Math.abs(s.lat):0;
  const v001=1/(1+Math.sqrt(sin)*(31*(1-Math.exp(-(el/(1+xi))))*Math.sqrt(Lr*gamma)/f**2-0.45));
  return gamma*Lr*v001;
}
// Attenuation exceeded for p percent of an average year, P.618-13 step 10. Valid from 0.001 to 5 percent.
function yearlyFade(site,el,p,f=12,tau=45){
  if(!(p>=0.001&&p<=5))throw RangeError('P.618 covers 0.001 to 5 percent of the year');
  const s=RAIN_SITES[site],A=rainAttenuation(site,el,s?.r001,f,tau),lat=Math.abs(s.lat),sin=Math.sin(el*deg);
  const beta=p>=1||lat>=36?0:-0.005*(lat-36)+(el>=25?0:1.8-4.25*sin);
  return A*(p/0.01)**-(0.655+0.033*Math.log(p)-0.045*Math.log(A)-beta*(1-p)*sin);
}
// Percent of the year in which rain costs more than margin dB at this elevation, held to the method's range.
function rainShare(site,el,margin,f=12){
  let lo=Math.log(0.001),hi=Math.log(5);
  if(yearlyFade(site,el,0.001,f)<=margin)return 0.001;
  if(yearlyFade(site,el,5,f)>=margin)return 5;
  for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(yearlyFade(site,el,Math.exp(mid),f)>margin)lo=mid;else hi=mid}
  return Math.exp((lo+hi)/2);
}
// A storm cell passing over the terminal: raised-cosine rain rate from start to start + duration.
function stormRate(storm,t){
  if(!storm)return 0;
  const x=(t/60-storm.start)/storm.duration;
  return x<0||x>1?0:storm.peak*(1-Math.cos(2*Math.PI*x))/2;
}
if(typeof module!=='undefined')module.exports={RAIN_SITES,coefficients,rainAttenuation,yearlyFade,rainShare,stormRate};
