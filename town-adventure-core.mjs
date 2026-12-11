const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const fixed=x=>Math.round(x*100)/100;
const key=(x,y)=>fixed(x)+'_'+fixed(y);
const close=(a,b)=>Math.abs(a-b)<.055;
export const GOAL=4;
export const MAP_IDS=['town','river','zoo','park'];
export const SLOT=/^s\d{1,2}_\d$/;
export const EMPTY_TRIP={};
const faces=['up','right','down','left'];

// Keep positions in the existing short RTDB node string. Old exact junction
// IDs still decode, so rejoining and role switches keep previous positions.
export function encodeTrip(p,direction,moving=false){
 return key(p.x,p.y)+'_'+Math.max(0,faces.indexOf(direction))+(moving?'1':'0');
}
export function onRoad(board,p){
 if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>100||p.y>100)return false;
 const between=(n,a,b)=>n>=Math.min(a,b)-.011&&n<=Math.max(a,b)+.011;
 return board.edges.some(([a,b])=>close(a.x,b.x)?
   close(p.x,a.x)&&between(p.y,a.y,b.y):
   close(p.y,a.y)&&between(p.x,a.x,b.x));
}
export function decodeTrip(board,id){
 if(typeof id!=='string'||!/^\d{1,3}(?:\.\d{1,2})?_\d{1,3}(?:\.\d{1,2})?(?:_[0-3][01])?$/.test(id))return null;
 const [x,y,pose]=id.split('_'),p={x:Number(x),y:Number(y)};
 if(!onRoad(board,p))return null;
 return {...p,direction:faces[Number(pose?.[0])]||'up',moving:pose?.[1]==='1',legacy:!pose};
}

export function walkerPoint(walk,now){
 const fraction=walk.duration?clamp((now-walk.started)/walk.duration,0,1):1;
 return {x:walk.from.x+(walk.to.x-walk.from.x)*fraction,y:walk.from.y+(walk.to.y-walk.from.y)*fraction};
}
// RTDB keys cannot contain periods. Keep whole-number keys unchanged and
// encode the decimal separator on the illustrated map's fractional roads.
export function encodeSignal(id){
 const point=decodeSignal(id);
 return point?point.x.toString().replace('.','-')+'_'+point.y.toString().replace('.','-'):null;
}
export function decodeSignal(id){
 if(typeof id!=='string'||!/^\d{1,3}(?:[.-]\d{1,2})?_\d{1,3}(?:[.-]\d{1,2})?$/.test(id))return null;
 const [x,y]=id.split('_').map(n=>Number(n.replace('-','.')));
 return x<=100&&y<=100?{x,y}:null;
}

export function layout(map){
 const slots={};
 map.pos.forEach((p,i)=>{
  const w=p.w||15.5,h=p.h||20,n=p.n||4,cols=n===1?1:2,rows=Math.ceil(n/cols);
  for(let j=0;j<n;j++)slots['s'+i+'_'+j]={x:p.x-w/2+w*(j%cols+.5)/cols,y:p.y-h/2+h*(Math.floor(j/cols)+.5)/rows,w:w/cols,h:h/rows};
 });
 const nodes=Object.create(null);
 function node(x,y){const id=key(x,y);nodes[id]??={id,x:fixed(x),y:fixed(y),ways:{} };return nodes[id];}
 // Cut existing roads at intersections and near each buildable space. The graph is
 // the same for both tablets and contains no student-created buildings.
 const vert=map.cols.map(r=>({line:r.x,min:r.y0,max:r.y1,v:true,cuts:[r.y0,r.y1]}));
 const horiz=map.rows.map(r=>({line:r.y,min:r.x0,max:r.x1,v:false,cuts:[r.x0,r.x1]}));
 const between=(v,s)=>v>=s.min-.04&&v<=s.max+.04;
 for(const v of vert)for(const h of horiz)if(between(v.line,h)&&between(h.line,v)){v.cuts.push(h.line);h.cuts.push(v.line);}
 const segs=[...vert,...horiz];
 function project(p,s){
  const q=s.v?{x:s.line,y:clamp(p.y,s.min,s.max)}:{x:clamp(p.x,s.min,s.max),y:s.line};
  return {s,q,d:Math.hypot((q.x-p.x)*1.43,q.y-p.y)};
 }
 const spawn=segs.map(s=>project(map.start,s)).sort((a,b)=>a.d-b.d)[0];
 spawn.s.cuts.push(spawn.s.v?spawn.q.y:spawn.q.x);
 const candidates={};
 for(const [id,p] of Object.entries(slots)){
  const hits=segs.map(s=>project(p,s)).sort((a,b)=>a.d-b.d);
  const adjacent=new Map();
  for(const {s} of hits){
   const offset=s.line-(s.v?p.x:p.y);
   const acrossHalf=(s.v?p.w:p.h)/2;
   const along=s.v?p.y:p.x, half=(s.v?p.h:p.w)/2;
   // Find the first frontage road on each side, rather than just the
   // closest road overall. Its span has to actually face the building.
   const side=(s.v?'x':'y')+(offset<0?'-':'+');
   const gap=Math.abs(offset)-acrossHalf;
   if(!adjacent.has(side)&&gap>=-.05&&gap<=(s.v?9:10)&&s.max>=along-half&&s.min<=along+half)
    adjacent.set(side,s);
  }
  candidates[id]=hits.filter(({s},i)=>i<4||[...adjacent.values()].includes(s)).map(({s,q,d},i)=>{
   s.cuts.push(s.v?q.y:q.x);
   return {s,q,node:key(q.x,q.y),d,legacy:i<4,frontage:[...adjacent.values()].includes(s)};
  });
 }
 for(const s of segs){
  const a=[...new Set(s.cuts.map(fixed))].sort((a,b)=>a-b).map(n=>s.v?node(s.line,n):node(n,s.line));
  for(let i=1;i<a.length;i++){
   const from=a[i-1],to=a[i];
   from.ways[s.v?'down':'right']=to.id;to.ways[s.v?'up':'left']=from.id;
  }
 }
 const start=key(spawn.q.x,spawn.q.y), queue=[start], reachable=new Set(queue);
 for(let i=0;i<queue.length;i++)for(const u of Object.values(nodes[queue[i]]?.ways||{}))if(!reachable.has(u)){queue.push(u);reachable.add(u);}
 const access={},approaches={};
 for(const [id,opts] of Object.entries(candidates)){
  const good=opts.filter(o=>reachable.has(o.node));
  const d=good.find(o=>o.legacy)?.d;
  const usable=good.filter(o=>o.frontage||o.legacy&&d!==undefined&&o.d<=d+2.1);
  if(!usable.length)continue;
  access[id]=[...new Set(usable.map(o=>o.node))];
  approaches[id]=usable.map(({s,q})=>{
   const p=slots[id],tol=s.v?clamp(p.h/2+2,5,9):clamp(p.w/2+1.6,4,7);
   const along=s.v?q.y:q.x;
   return {v:s.v,line:s.line,min:Math.max(s.min,along-tol),max:Math.min(s.max,along+tol)};
  });
 }
 const edges=[];
 for(const id of reachable){
  const n=nodes[id];
  for(const d of ['right','down'])if(n.ways[d]&&reachable.has(n.ways[d]))edges.push([n,nodes[n.ways[d]]]);
 }
 return {slots,nodes,start,access,approaches,reachable,edges};
}
export function beside(board,id,node){
 const n=decodeTrip(board,node);
 if(!n)return false;
 return (board.approaches[id]||[]).some(({v,line,min,max})=>{
  const along=v?n.y:n.x;
  return close(v?n.x:n.y,line)&&along>=min-.011&&along<=max+.011;
 });
}
export function confirmable(town,board){
 const names=new Set(Object.values(town?.places||{}).filter(v=>board.access[v.slot]?.length).map(v=>v.name));
 return names.size>=GOAL;
}
export function choices(t){return Object.entries(t?.names||{}).filter(([,v])=>typeof v==='string');}
export function foundCount(t){return Object.keys(t?.found||{}).length;}
export function reduceGuess(town,board,track,guess,role){
 if(!track||track.phase!=='hunt'||track.full||!guess||guess.seq!==role?.seq||track.last?.key===guess.key)return;
 let code='wrong';
 const v=town.places[guess.target];
 if(v&&track.names?.[guess.target]&&v.slot===guess.slot&&!track.found?.[guess.target]){
  if(beside(board,v.slot,guess.node)){
   code='found';track.found={...(track.found||{}),[guess.target]:v};
   if(foundCount(track)>=GOAL){code='won';track.full=town.places;}
  }else code='near';
 }
 track.last={key:guess.key,code};return track;
}
export function roleChoice(previous,desired,seq){
 if(!previous&&seq===0)return {local:desired,seq:1};
 if(previous&&previous.seq===seq&&previous.local!==desired)return {local:desired,seq:seq+1};
}
