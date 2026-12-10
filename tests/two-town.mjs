import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {encodeSignal,decodeSignal,walkerPoint,walkerStep} from '../town-adventure-core.mjs';

// The illustrated map has fractional intersections; these round-trip without
// database-unsafe periods. Existing integer-coordinate markers remain valid.
assert.equal(encodeSignal('5.78_13.13'),'5-78_13-13');
assert.deepEqual(decodeSignal('5-78_13-13'),{x:5.78,y:13.13});
assert.equal(encodeSignal('20_50'),'20_50');
assert.deepEqual(decodeSignal('20_50'),{x:20,y:50});
assert.equal(encodeSignal('5.78/13.13'),null);
assert.equal(encodeSignal('105_50'),null);
const spawn={id:'a',x:20,y:40},east={id:'b',x:30,y:40},north={id:'c',x:30,y:30};
const first=walkerStep(null,'round:park',spawn,0);
assert.equal(first.duration,0);
const right=walkerStep(first,'round:park',east,100);
assert.equal(right.direction,'right');
assert.deepEqual(walkerPoint(right,100+right.duration/2),{x:25,y:40});
assert.equal(walkerStep(right,'round:park',east,200),right);
const turn=walkerStep(right,'round:park',north,100+right.duration/2);
assert.equal(turn.direction,'up');
assert.deepEqual(walkerPoint(turn,turn.started),{x:25,y:40});
assert.deepEqual(walkerPoint(turn,turn.started+turn.duration),{x:30,y:30});
assert.equal(walkerStep(turn,'swapped:town',spawn,700).duration,0);
import vm from 'node:vm';
import {layout,beside,confirmable,foundCount,reduceGuess,roleChoice} from '../town-adventure-core.mjs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const both=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b));
const maps=vm.runInNewContext(both('const xs=','let pos=POS_TOWN;')+both('const MAPS=','let MAP=MAPS.town;')+';MAPS');
for(const map of Object.values(maps)){
 const b=layout(map);
 assert.ok(b.reachable.has(b.start),map.id);
 assert.ok(Object.keys(b.access).length>=8,map.id);
 for(const [slot,points] of Object.entries(b.access))assert.ok(points.every(n=>beside(b,slot,n)),map.id+' '+slot);
}
const board=layout(maps.park);
const towns=['aya','john'].map((name,i)=>({shape:'park',places:Object.fromEntries(Object.keys(board.access).slice(i*6,i*6+6).map((slot,j)=>['p'+(''+(i*6+j)).padStart(16,'0'),{slot,name:name+' place '+j}]))}));
const track=t=>({shape:t.shape,phase:'hunt',names:Object.fromEntries(Object.entries(t.places).slice(0,4).map(([id,v])=>[id,v.name]))});
const a=track(towns[0]),b=track(towns[1]);assert.ok(confirmable(towns[0],board));
let role=roleChoice(null,'aya',0);
const attempt=(turn,t,track,id,near=true)=>{const v=t.places[id];return reduceGuess(t,board,track,{key:crypto.randomUUID(),target:id,slot:v.slot,seq:turn.seq,node:near?board.access[v.slot][0]:Object.keys(board.nodes).find(n=>!beside(board,v.slot,n))},turn);};
const aa=Object.keys(a.names),bb=Object.keys(b.names);
assert.equal(attempt(role,towns[0],a,aa[0],false).last.code,'near');assert.equal(foundCount(a),0);
assert.equal(attempt(role,towns[0],a,aa[0]).last.code,'found');assert.equal(foundCount(a),1);assert.ok(!a.full);
role=roleChoice(role,'john',1);assert.equal(foundCount(b),0);assert.ok(!roleChoice(role,'aya',1));
assert.equal(attempt(role,towns[1],b,bb[0]).last.code,'found');assert.equal(foundCount(b),1);assert.ok(!b.full);
role=roleChoice(role,'aya',2);assert.equal(foundCount(a),1);
for(const id of aa.slice(1))attempt(role,towns[0],a,id);
assert.equal(foundCount(a),4);assert.deepEqual(a.full,towns[0].places);assert.ok(!b.full);assert.equal(role.local,'aya');
role=roleChoice(role,'john',3);assert.equal(foundCount(b),1);assert.ok(!b.full);
console.log('PASS: same four maps, adjacent access, optional switches, and independent 4-find progress.');
