// Local Auth + Database emulator integration test; never accepts a real endpoint.
import assert from 'node:assert/strict';
import {makeSession,prune,resolveInvites} from '../class-pairs.mjs';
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
await op('PATCH',root,B,{['members/'+b]:null,'seats/2':null});
await op('GET',p+'/roster',B,undefined,401);
const latest=await op('GET',p,T);
latest.roster={[a]:roster[a]};
prune(latest.pair,{[a]:'1'});
await op('PUT',p,T,latest);
assert.equal(await op('GET',p+'/pair/assigned/'+a,A),null);
await op('PATCH','',T,{[root]:null,['codes/'+code]:null,['teacherRooms/'+T.localId+'/'+room]:null});
console.log('PASS: code-only anonymous join, room-only roster, invite acceptance and decline, paired seats, teacher-only shared timer, leave and cleanup.');
