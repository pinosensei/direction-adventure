// Preparation only. Preserve every existing rule outside this new subtree.
import {readFile,writeFile} from 'node:fs/promises';
const [before,after]=process.argv.slice(2);
if(!before||!after||before===after)throw Error('Usage: node firebase/merge-adventure-rules.mjs current-rules.json candidate-rules.json');
const old=JSON.parse(await readFile(before,'utf8')), classroom=old?.rules?.rooms?.$room?.classroom;
if(!classroom?.pair||!classroom?.timer||!classroom?.roster)throw Error('Export the current Direction Adventure rules, including the published classroom rules.');
const fresh=JSON.parse(await readFile(new URL('adventures-rules-fragment.json',import.meta.url),'utf8'));
if(Object.hasOwn(classroom,'adventures')&&JSON.stringify(classroom.adventures)!==JSON.stringify(fresh))throw Error('Adventure rules already exist: compare them before replacing.');
classroom.adventures=fresh;
await writeFile(after,JSON.stringify(old,null,2)+'\n',{flag:'wx'});
