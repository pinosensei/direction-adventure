// Merge ONLY the new classroom subtree into a fresh export of the existing
// Realtime Database rules. The result is for review; this script never deploys.
import {readFile,writeFile} from 'node:fs/promises';
const [before,after]=process.argv.slice(2);
if(!before||!after||before===after)throw Error('Usage: node firebase/merge-classroom-rules.mjs current-rules.json candidate-rules.json');
const old=JSON.parse(await readFile(before,'utf8'));
const room=old?.rules?.rooms?.$room;
if(!room?.members||!room?.public||!room?.seats||!old?.rules?.teachers||!old?.rules?.codes)throw Error('A fresh export of the Direction Adventure rules is required.');
const fragment=JSON.parse(await readFile(new URL('classroom-rules-fragment.json',import.meta.url),'utf8'));
if(Object.hasOwn(room,'classroom')&&JSON.stringify(room.classroom)!==JSON.stringify(fragment))throw Error('Classroom rules already exist and differ; review manually.');
room.classroom=fragment;
await writeFile(after,JSON.stringify(old,null,2)+'\n',{flag:'wx'});
