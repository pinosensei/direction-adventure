import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const s=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const t=fs.readFileSync(new URL('../teacher.html',import.meta.url),'utf8');
const body=x=>x.match(/<script(?:[^>]*)>([\s\S]*?)<\/script>/)[1].replace(/^import .*$/gm,'');
new vm.Script(body(s));new vm.Script(body(t));
assert.deepEqual([...new Set([...s.matchAll(/data-map="([^"]+)"/g)].map(m=>m[1]))].sort(),['park','river','town','zoo']);
assert.doesNotMatch(body(s),/chatgpt\.com|chatgpt\.site|Continue with ChatGPT/i);
const take=(a,b)=>s.slice(s.indexOf(a),s.indexOf(b));
const names=take('const xs=','let pos=POS_TOWN;');
const roadScripts=names+'\n'+take('const MAPS=','let MAP=MAPS.town;')+'\n'+take('function intersections(map){','function readLights(map){');
const stat=vm.runInNewContext(roadScripts+'\nJSON.stringify(Object.fromEntries(Object.entries(MAPS).map(([id,m])=>[id,{lots:m.pos.length,intersections:intersections(m),save:m.saveKey}])))');
const maps=JSON.parse(stat);
assert.equal(maps.park.lots,29);
for(const m of Object.values(maps)){
 assert.ok(m.intersections.length>=6);
 assert.equal(new Set(m.intersections.map(v=>v.id)).size,m.intersections.length);
}
assert.equal(new Set(Object.values(maps).map(v=>v.save)).size,4);
console.log('PASS: four original map choices, 29 Park Town lots, distinct saves, optional roadside intersections in all four, no ChatGPT student auth.');
