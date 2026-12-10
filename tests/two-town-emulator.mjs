// Local Auth + Database emulator integration test; never accepts a real endpoint.
import assert from 'node:assert/strict';
import {makeSession,prune,resolveInvites} from '../class-pairs.mjs';
import {reduceGuess,roleChoice,layout,encodeTrip} from '../town-adventure-core.mjs';
const dbPort=9000,authPort=9099;
const ns='demo-direction-adventure-default-rtdb',room='fake-room-'+Date.now(),code='58374';
const sign=async (teacher=false)=>{
 const form={returnSecureToken:true,...(teacher?{email:'fake-'+Date.now()+'@example.test',password:'DemoOnly-QA-48!'}:{})};
 const r=await fetch('http://127.0.0.1:'+authPort+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-direction-adventure-local-key',
   {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(form)});
 assert.ok(r.ok,'local auth emulator: '+r.status);return r.json();
};
async function op(method,path,actor,body,status=200){
 const u=new URL('http://127.0.0.1:'+dbPort+'/'+path+'.json');u.searchParams.set('ns',ns);
 if(actor?.idToken)u.searchParams.set('auth',actor.idToken);
 const res=await fetch(u,{method,body:body===undefined?undefined:JSON.stringify(body),headers:{'Content-Type':'application/json',...(actor==='admin'?{Authorization:'Bearer owner'}:{})}});
 const out=await res.json();assert.equal(res.status,status,method+' '+path+': '+JSON.stringify(out));return out;
}
const T=await sign(true),A=await sign(),B=await sign(),Outside=await sign(),a=A.localId,b=B.localId;
const root='rooms/'+room,p=root+'/classroom';
await op('PUT','teachers/'+T.localId,'admin',true);
await op('PATCH','',T,{[root]:{owner:T.localId,createdAt:{'.sv':'timestamp'},public:{name:'Demo Class',code,stage:'lobby'}},['codes/'+code]:room,['teacherRooms/'+T.localId+'/'+room]:true});
assert.equal(await op('GET','codes/'+code,A),room);
for(const [u,seat,name] of [[A,'1','Aya'],[B,'2','John']]){
 const id=u.localId;
 await op('PATCH',root,u,{['members/'+id]:{name,seat,char:'pino',lang:'en',online:true,joinedAt:{'.sv':'timestamp'}},['seats/'+seat]:id});
}
const epoch=crypto.randomUUID(),roster={[a]:{name:'Aya',seat:'1'},[b]:{name:'John',seat:'2'}},seats={[a]:'1',[b]:'2'};
await op('PUT',p,T,{enabled:true,roster,pair:makeSession(epoch,seats)});
assert.deepEqual(await op('GET',p+'/roster',A),roster);
assert.deepEqual(await op('GET',p+'/roster',B),roster);
await op('GET',p+'/roster',Outside,undefined,401);
await op('GET',root+'/members',A,undefined,401);
await op('GET',p+'/roster',null,undefined,401);
const invite=p+'/pair/inbox/'+b+'/'+a;
await op('PUT',invite,A,{epoch,state:'pending'});
assert.equal((await op('GET',invite,B)).state,'pending');
await op('GET',invite,Outside,undefined,401);
await op('PUT',invite,B,{epoch,state:'declined'});
assert.equal((await op('GET',invite,A)).state,'declined');
await op('PUT',invite,A,{epoch,state:'pending'});
await op('PUT',invite,B,{epoch,state:'accepted'});
const state=await op('GET',p+'/pair',T);
assert.ok(resolveInvites(prune(state,seats)));
await op('PUT',p+'/pair',T,state);
assert.equal((await op('GET',p+'/pair/assigned/'+a,A)).other,b);
assert.equal((await op('GET',p+'/pair/assigned/'+b,B)).other,a);
await op('GET',p+'/pair/assigned/'+b,A,undefined,401);
const endsAt=Date.now()+60000;
await op('PUT',p+'/timer',T,{endsAt});
for(const u of [A,B])assert.equal((await op('GET',p+'/timer',u)).endsAt,endsAt);
await op('PUT',p+'/timer',A,{endsAt:endsAt+60000},401);
await op('PUT',p+'/timer',T,{endsAt:Date.now()});
// Compare the same pair's private towns and its two independent progress records.
const pair=(await op('GET',p+'/pair/assigned/'+a,A)).id;
const adventure=p+'/adventures/'+pair;
const map={pos:[{x:10,y:11},{x:30,y:11},{x:50,y:11},{x:70,y:11},{x:90,y:11}],
 rows:[{y:20,x0:3,x1:98},{y:46,x0:3,x1:98}],
 cols:[20,40,60,80].map(x=>({x,y0:0,y1:83})),start:{x:20,y:46}};
const board=layout(map);
function build(prefix){return {shape:'town',places:Object.fromEntries(Array.from({length:5},(_,i)=>['p'+prefix+i.toString().padStart(15,'0'),{slot:'s'+i+'_1',name:['Library','School','Park','Zoo','Store'][i]}]))};}
const towns={[a]:build('a'),[b]:build('b')};
const confirm=(id)=>({['towns/'+id]:towns[id],['tracks/'+id]:{shape:'town',phase:'talk'}});
await op('PUT',p+'/timer',T,{endsAt:Date.now()+60000});
await op('PATCH',adventure,A,confirm(a),401);
await op('PUT',p+'/timer',T,{endsAt:Date.now()-400});
await op('PATCH',adventure,A,confirm(a));
await op('PUT',adventure+'/role',A,{local:a,seq:1},401);
await op('PATCH',adventure,B,confirm(b));
await op('GET',adventure+'/towns/'+a,B,undefined,401);
await op('GET',adventure+'/towns/'+b,A,undefined,401);
await op('GET',adventure+'/tracks/'+a,Outside,undefined,401);
await op('GET',adventure+'/tracks/'+a,null,undefined,401);
const visible=await op('GET',adventure+'/tracks/'+a,B);
assert.deepEqual(visible,{shape:'town',phase:'talk'});
async function share(u,id){
 const names=Object.fromEntries(Object.entries(towns[id].places).slice(0,4).map(([id,p])=>[id,p.name]));
 await op('PUT',adventure+'/tracks/'+id,u,{shape:'town',phase:'hunt',names});
 return Object.keys(names);
}
await op('PUT',adventure+'/role',A,{local:a,seq:1});
const idsA=await share(A,a),idsB=await share(B,b);
assert.equal((await op('GET',adventure+'/tracks/'+a,B)).names[idsA[0]],'Library');
await op('PUT',adventure+'/trips/'+a+'/node',A,board.start,401);
await op('PUT',adventure+'/trips/'+a+'/node',Outside,board.start,401);
await op('PUT',adventure+'/tracks/'+a+'/full',B,towns[a].places,401);
async function find(localActor,tourist,home,target,adjacent=true){
 const {slot}=towns[home].places[target], node=adjacent?board.access[slot][0]:board.start;
 const role=await op('GET',adventure+'/role',tourist);
 const pos=encodeTrip(board.nodes[node],'up',false);
 assert.ok(pos.length<=20);
 const guess={key:crypto.randomUUID(),target,slot,node:pos,seq:role.seq};
 await op('PATCH',adventure+'/trips/'+home,tourist,{node:pos,guess});
 const track=await op('GET',adventure+'/tracks/'+home,localActor);
 const g=(await op('GET',adventure+'/trips/'+home,localActor)).guess;
 const result=reduceGuess(towns[home],board,track,g,role);
 assert.ok(result);
 await op('PUT',adventure+'/tracks/'+home,localActor,result);
 return result;
}
assert.equal((await find(A,B,a,idsA[0],false)).last.code,'near');
assert.equal((await find(A,B,a,idsA[0])).last.code,'found');
let role=roleChoice(await op('GET',adventure+'/role',A),b,1);
await op('PUT',adventure+'/role',A,role);
assert.equal((await find(B,A,b,idsB[0])).last.code,'found');
role=roleChoice(await op('GET',adventure+'/role',B),a,2);
await op('PUT',adventure+'/role',B,role);
assert.equal(Object.keys((await op('GET',adventure+'/tracks/'+a,B)).found).length,1);
assert.equal((await op('GET',adventure+'/tracks/'+a,B)).full,undefined);
for(const id of idsA.slice(1))await find(A,B,a,id);
assert.equal(Object.keys((await op('GET',adventure+'/tracks/'+a,B)).full).length,5);
assert.equal((await op('GET',adventure+'/role',B)).local,a);
role=roleChoice(await op('GET',adventure+'/role',A),b,3);
await op('PUT',adventure+'/role',A,role);
assert.equal(Object.keys((await op('GET',adventure+'/tracks/'+b,A)).found).length,1);
assert.equal((await op('GET',adventure+'/tracks/'+b,A)).full,undefined);
await op('PATCH',root,B,{['members/'+b]:null,'seats/2':null});
await op('GET',p+'/roster',B,undefined,401);
await op('GET',adventure+'/tracks/'+a,B,undefined,401);
const latest=await op('GET',p,T);
latest.roster={[a]:roster[a]};
prune(latest.pair,{[a]:'1'});
await op('PUT',p,T,latest);
assert.equal(await op('GET',p+'/pair/assigned/'+a,A),null);
await op('PATCH','',T,{[root]:null,['codes/'+code]:null,['teacherRooms/'+T.localId+'/'+room]:null});
console.log('PASS: timed private town confirmation, guarded game lanes, adjacent guess, early swaps, two persistent discoveries, reveal only at 4, and class cleanup.');
