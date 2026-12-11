import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {beside,encodeTrip,layout,reduceGuess} from '../town-adventure-core.mjs';
const src=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const maps=vm.runInNewContext(part('const xs=','let pos=POS_TOWN;')+part('const MAPS=','let MAP=MAPS.town;')+';MAPS');
const park=layout(maps.park);
const backdrop=src.match(/<svg id="bg4"[\s\S]*?<\/svg>/)[0];
assert.deepEqual([...backdrop.matchAll(/data-landmark="([^"]+)"/g)].map(x=>x[1]),['stadium','factory','rock','forest','fountain','clock','parking','bike-parking','stadium-parking']);
assert.match(backdrop,/data-park-landmarks="" pointer-events="none"/);
assert.equal(Object.keys(park.slots).length,32);
assert.match(src,/park:'bg4'[^\n]+\n[^\n]*old.cloneNode\(true\)/);

// Bottom-left Park Town plot: both front (bottom) and back roads accepted.
// In the previous implementation, neither horizontal road was selected.
const place='s26_0',trip=(x,y)=>encodeTrip({x,y},'left',false);
assert.ok(beside(park,place,trip(20.16,86.82)),'front from directly in front');
assert.ok(beside(park,place,trip(23.7,86.82)),'front with a small stop error');
assert.ok(beside(park,place,trip(20.16,67.6)),'opposite immediate road still works');
assert.ok(beside(park,place,trip(15.25,74)),'side road with reasonable leeway');
assert.ok(!beside(park,place,trip(20.16,52.09)),'road across the next block is still too far');
assert.ok(!beside(park,place,trip(33,86.82)),'same street but past the next block');
assert.ok(!beside(park,place,trip(20.16,83)),'off-road positions are never accepted');
// Actual reveal logic: near + correct tap counts; other spot and remote taps do not.
const town={places:{library:{slot:place,name:'Library'}}};
const track=()=>({phase:'hunt',names:{library:'Library'}});
const guess=(x,y,slot)=>({target:'library',slot,node:trip(x,y),seq:1,key:'a'});
assert.equal(reduceGuess(town,park,track(),guess(23.7,86.82,place),{seq:1}).last.code,'found');
assert.equal(reduceGuess(town,park,track(),guess(23.7,86.82,'s25_0'),{seq:1}).last.code,'wrong');
assert.equal(reduceGuess(town,park,track(),guess(20.16,52.09,place),{seq:1}).last.code,'near');
console.log('PASS: map-only landmarks; Park Town front, back, and side frontage; a small stopping margin; off-road, wrong, and distant taps rejected.');
