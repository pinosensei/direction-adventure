import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {layout,encodeTrip,decodeTrip,beside} from '../town-adventure-core.mjs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const between=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b));
const {maps,step}=vm.runInNewContext(between('const xs=','let pos=POS_TOWN;')+between('const MAPS=','let MAP=MAPS.town;')+
 between('const SEGMENT_SECONDS=','const headingNames=')+between('const inR=','function walkFrame(t){')+';({maps:MAPS,step:stepOnRoad})');
const menu=html.match(/id="mapMenu"[^>]*>([\s\S]*?)<\/div>/)[1];
assert.deepEqual([...menu.matchAll(/data-map="([^"]+)"/g)].map(m=>m[1]),['park','town','river','zoo']);
assert.match(html,/first=readClassJoin\(\)&&Object\.hasOwn\(MAPS,last\)\?last:'park'/);
const almost=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,`${x} not equal to ${y}`);
const hold=(map,position,dir,ms)=>{let result=position;for(let i=0;i<ms;i+=10)result=step(map,result,dir,Math.min(ms-i,10)/1000);return result;};
for(const map of Object.values(maps)){
 const board=layout(map),spawn=board.nodes[board.start];
 const position=hold(map,spawn,'up',1000);
 almost(position.y,spawn.y-25/2.2);
 assert.ok(decodeTrip(board,encodeTrip(position,'up',false)));
 for(const axis of ['left','right','up','down']){
  let p=spawn;
  for(let t=0;t<100;t++){
   p=step(map,p,axis,0.016);if(p.blocked)break;
   assert.ok(decodeTrip(board,encodeTrip(p,p.pose,true)),map.id+' walking '+axis+' on reachable roads');
  }
 }
}
const park=layout(maps.park),slot=Object.keys(park.access).find(s=>park.access[s]?.length);
const anchor=park.nodes[park.access[slot][0]];
const neighbor=park.nodes[Object.values(anchor.ways)[0]];
const len=Math.hypot(neighbor.x-anchor.x,neighbor.y-anchor.y);
const betweenNodes={x:anchor.x+(neighbor.x-anchor.x)*Math.min(.3,.6/len),y:anchor.y+(neighbor.y-anchor.y)*Math.min(.3,.6/len)};
assert.ok(beside(park,slot,encodeTrip(betweenNodes,'up',false)),'a continuous point directly beside the right plot is accepted');
assert.ok(!beside(park,slot,encodeTrip(park.nodes[park.start],'up',false)),'a distant point cannot reveal the plot');
assert.equal(decodeTrip(park,'23.37_82.81_00'),null,'off-road data is rejected');
assert.ok(decodeTrip(park,park.start),'old exact junction positions still restore');
console.log('PASS: Park Town first, original pace on all four maps, valid continuous roadside stops and legacy positions.');
