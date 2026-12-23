// SPDX-License-Identifier: PolyForm-Noncommercial-1.0.0
// Required Notice: Copyright 2026 Hemavardhan Juvvi (https://github.com/hemavardhanjuvvi)
'use strict';
// One shared backhaul. The interchange contains no site or device identifiers.
function outageWindow(start,duration){
  if(!Number.isInteger(start)||!Number.isInteger(duration)||start<0||duration<0||start+duration>120)
    throw RangeError('The interruption must fit within 120 minutes.');
  return (input,t)=>{
    if(t>=60*start&&t<60*(start+duration))input.online={};
  };
}
function exportTrace(report){
  const rows=report.rows;
  if(!Array.isArray(rows)||rows.length!==720)throw Error('Expected a two-hour trace');
  const states=Array.from(rows,(row,i)=>{
    if(row?.t!==10*i)throw Error('Missing or unordered sample');
    if(row.reason==='connected'&&row.route&&row.issues?.length===0)return '1';
    if(row.route!==null)throw Error('Inconsistent route');
    if(row.reason==='policy')return 'P';
    if(row.reason==='gateway')return 'G';
    if(['sky_mask','no_common_view','obstructed'].includes(row.reason))return 'S';
    if(row.reason==='rain')return 'R';
    throw Error('Invalid scenario configuration');
  }).join('');
  // v1 readers predate rain fade, so v2 is used only when a sample is lost to rain.
  return JSON.stringify({format:states.includes('R')?'orbithop-link-v2':'orbithop-link-v1',seconds:10,states});
}
if(typeof module!=='undefined')module.exports={outageWindow,exportTrace};
