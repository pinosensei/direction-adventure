import {GOAL,MAP_IDS,layout,choices,foundCount,confirmable,reduceGuess,roleChoice,encodeSignal,decodeSignal,encodeTrip,decodeTrip,walkerPoint} from './town-adventure-core.mjs?v=5';
const $=id=>document.getElementById(id);
const E=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
const coords=(el,z)=>{el.style.left=z.x+'%';el.style.top=z.y+'%';};
const namesOnly=v=>Object.entries(v||{}).filter(([,x])=>x&&typeof x.slot==='string'&&typeof x.name==='string');
export function createTownAdventure(api){
 const dlg=$('townPlay'),opener=$('townOpen'), status=$('townNotice');
 let ctx=null,un=[],mine=null,t={},peerT={},trip={},peerTrip={},role=null,enabled=false,auto=false,pending=false,handling=false,selected=null,msg='',closed=false,paintKey='';
 let nav=null,marker=null,awaiting=null,listCollapsed=false;
 const L=(en,ja)=>api.lang()==='ja'?ja:en;
 const views=Object.fromEntries(MAP_IDS.map(id=>[id,layout(api.map(id))]));
 const here=()=>api.state();
 const finished=()=>Number.isFinite(here().ends)&&here().ends<=here().now;
 const db=(s)=>api.ref(ctx.path+'/'+s);
 const side=()=>role?.local===ctx?.uid;
 const current=()=>side()?t:peerT;
 function disable(){
  clearNavigation();listCollapsed=false;
  un.forEach(fn=>fn());un=[];ctx=null;mine=null;t={};peerT={};trip={};peerTrip={};role=null;enabled=false;auto=false;closed=false;msg='';selected=null;pending=false;handling=false;paintKey='';
  dlg.classList.remove('town-nav','town-list-collapsed');opener.hidden=true;if(dlg.open)dlg.close();
 }
 function watch(path,fn){const c=ctx;un.push(api.listen(db(path),v=>{if(c===ctx){fn(v);refresh();}},()=>{}));}
 function update(){
  const s=here();
  if(!s.room||!s.assignment?.id||!s.assignment.other||!s.uid){if(ctx)disable();return;}
  if(!ctx||ctx.pair!==s.assignment.id||ctx.room!==s.room){
   disable();ctx={uid:s.uid,peer:s.assignment.other,room:s.room,pair:s.assignment.id,path:'rooms/'+s.room+'/classroom/adventures/'+s.assignment.id};
   const c=ctx;
   watch('role',v=>{enabled=true;if(role?.seq!==v?.seq){clearNavigation();selected=null;msg='';}role=v;});
   watch('towns/'+c.uid,v=>mine=v);
   watch('tracks/'+c.uid,v=>t=v||{});watch('tracks/'+c.peer,v=>peerT=v||{});
   watch('trips/'+c.uid,v=>trip=v||{});watch('trips/'+c.peer,v=>peerTrip=v||{});
  }
  refresh();
 }
 function refresh(){
  if(!ctx)return;
  opener.hidden=!enabled||!finished();
  opener.textContent=L('🧭 Pair adventure','🧭 ペアで宝さがし');
  if(enabled&&finished()&&!auto){auto=true;if(!closed)open();}
  if(enabled&&role?.local===ctx.uid&&mine&&t.phase==='hunt'&&trip.guess?.seq===role.seq)judge(trip.guess);
  if(awaiting&&peerT.last?.key===awaiting.key)clearGuess();
  if(dlg.open){syncNavigation();render();}
 }
 function open(){
  if(!enabled||!finished())return;
  closed=false;
  if(!dlg.open&&!api.lobbyOpen()){api.stopWalk();dlg.showModal();}
  if(!dlg.open){auto=false;return;}
  paintKey='';syncNavigation();render();
 }
 function close(){stopTravel();closed=true;clearNavigation();if(dlg.open)dlg.close();opener.focus({preventScroll:true});}
 opener.onclick=open;
 $('townClose').onclick=close;
 dlg.addEventListener('cancel',e=>{e.preventDefault();close();});
 function btn(label,fn,{key='',off=false,kind=''}={}){
  const n=E('button',label,'btn '+kind);n.type='button';n.disabled=off;n.dataset.townFocus=key;n.onclick=fn;return n;
 }
 function fail(e){msg=L('Couldn’t update the adventure. Try again.','宝さがしを更新できません。もう一度お試しください。');console.warn('Classroom adventure update:',e?.code||e?.message||'connection');}
 async function action(fn){
  if(pending||!ctx)return;
  const c=ctx;pending=true;msg='';
  try{await fn(c);}catch(e){if(ctx===c)fail(e);}
  finally{if(ctx===c){pending=false;render();}}
 }
 function capture(){
  const v=api.capture(),entries=[];
  for(const [i,b] of v.placements.entries()){
   let full=!!b[0]&&api.fullBlock(b);
   for(const [j,item] of b.entries())if(item&&(!full||j===0)&&api.validName(item[1]))entries.push({slot:'s'+i+'_'+j,name:item[1]});
  }
  const places={};for(const p of entries)places['p'+crypto.randomUUID().replace(/-/g,'').slice(0,16)]=p;
  const signals=Object.fromEntries((v.signals||[]).slice(0,6).map(encodeSignal).filter(Boolean).map(id=>[id,true]));return {shape:v.shape,places,...(Object.keys(signals).length?{signals}:{})};
 }
 function confirmTown(){
  if(!finished()||!ctx||mine)return;
  const newTown=capture(), board=views[newTown.shape];
  if(!confirmable(newTown,board)){msg=L('Add at least four different places that can be reached by road. Ask the teacher for more building time if needed.','道から行けるちがう場所が４つ必要です。必要なら先生に時間を追加してもらおう。');render();return;}
  action(c=>api.multi(db(''),{['towns/'+c.uid]:newTown,['tracks/'+c.uid]:{shape:newTown.shape,phase:'talk'}}));
 }
 function choose(who){
  if(!t.shape||!peerT.shape)return;
  stopTravel();
  const seq=role?.seq||0;
  action(()=>api.tx(db('role'),v=>roleChoice(v,who,seq)));
 }
 function share(id){
  action(()=>api.tx(db('tracks/'+ctx.uid),v=>{
   const item=mine?.places?.[id];
   if(!v||v.phase!=='talk'||!item||!views[mine.shape].access[item.slot]?.length)return;
   if(Object.values(v.names||{}).includes(item.name))return;
   v.names={...(v.names||{}),[id]:item.name};return v;
  }));
 }
 function begin(){
  action(()=>api.tx(db('tracks/'+ctx.uid),v=>{if(!v||v.phase!=='talk'||choices(v).length<GOAL)return;return {...v,phase:'hunt',...(mine.signals?{signals:mine.signals}:{})};}));
 }
 function clearGuess(){
  if(awaiting)clearTimeout(awaiting.timer);
  awaiting=null;
 }
 function clearNavigation(){
  if(nav?.raf)cancelAnimationFrame(nav.raf);
  if(nav?.remoteRaf)cancelAnimationFrame(nav.remoteRaf);
  nav=null;marker=null;clearGuess();
 }
 const canTravel=()=>!!(nav&&ctx&&dlg.open&&role&&!side()&&peerT.phase==='hunt'&&!peerT.full&&!pending&&!awaiting);
 const navScene=()=>role.seq+':'+role.local+':'+current().shape;
 function syncNavigation(){
  const track=current(),board=views[track.shape];
  if(!role||!board||track.phase!=='hunt'){if(nav)clearNavigation();return;}
  const spectator=side(),wire=(spectator?trip:peerTrip).node||board.start;
  const scene=navScene(),point=decodeTrip(board,wire)||decodeTrip(board,board.start)||board.nodes[board.start];
  if(!nav||nav.scene!==scene){
   clearNavigation();
   nav={scene,wire,point,face:point.direction||'up',pose:point.direction||'up',held:null,last:0,raf:0,remoteRaf:0,tween:null,sent:null,pushedAt:0};
  }else if(spectator&&wire!==nav.wire){
   const n=nav,now=performance.now(),from=n.tween?walkerPoint(n.tween,now):n.point;
   n.wire=wire;n.point=point;n.pose=point.direction||'up';
   if(n.remoteRaf)cancelAnimationFrame(n.remoteRaf);
   n.remoteRaf=0;n.tween=null;
   // Follow only positions actually received. Never predict past release or
   // ease after a stop update. Snap instead of cutting across a corner.
   const aligned=Math.abs(point.x-from.x)<.011||Math.abs(point.y-from.y)<.011;
   if(point.moving&&aligned&&!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches){
    n.tween={from,to:point,started:now,duration:125};
    n.remoteRaf=requestAnimationFrame(function follow(at){
     if(nav!==n||!n.tween)return;
     if(at>=n.tween.started+n.tween.duration){n.tween=null;n.remoteRaf=0;paintTourist();return;}
     paintTourist(at);n.remoteRaf=requestAnimationFrame(follow);
    });
   }
   paintTourist();
  }
  if(!spectator&&track.full&&nav.held)stopTravel(false);
 }
 function sendPosition(moving,force=false){
  const n=nav,c=ctx,at=performance.now();
  if(!n||!c||side()||peerT.full||!role||n.scene!==navScene()||(!force&&at-n.pushedAt<140))return;
  const value=encodeTrip(n.point,n.pose,moving);
  if(n.sent===value)return;
  n.sent=value;n.pushedAt=at;
  api.set(db('trips/'+c.peer+'/node'),value).catch(e=>{
   if(ctx===c&&nav===n&&n.sent===value){n.sent=null;stopTravel(false);fail(e);render();}
  });
 }
 function syncArrows(){
  for(const el of dlg.querySelectorAll('.town-pad [data-direction]'))
   el.classList.toggle('pressed',nav?.held?.direction===el.dataset.direction);
 }
 function stopTravel(publish=true,source){
  const n=nav;
  if(!n?.held||(source!==undefined&&source!==n.held.source))return;
  if(n.raf)cancelAnimationFrame(n.raf);
  n.raf=0;n.last=0;n.held=null;n.pose=n.face;
  paintTourist();syncArrows();
  if(publish)sendPosition(false,true);
 }
 function startTravel(direction,source){
  if(!canTravel()||nav.held?.source===source)return;
  if(nav.held)stopTravel();
  if(msg){msg='';status.textContent='';}
  const n=nav;
  if(n.face!==direction){
   // Like solo mode, a new direction turns first; hold that arrow to walk.
   n.face=direction;n.pose=direction;paintTourist();sendPosition(false,true);return;
  }
  n.held={direction,source};n.last=0;syncArrows();paintTourist();
  n.raf=requestAnimationFrame(function advance(at){
   if(nav!==n||!n.held||!canTravel()){if(nav===n)stopTravel();return;}
   if(n.last){
    const p=api.roadStep(peerT.shape,n.point,direction,Math.min((at-n.last)/1000,.06));
    n.point={x:p.x,y:p.y};n.pose=p.pose;
    if(p.blocked){
     stopTravel();
     msg=p.blocked==='end'?L('End of the road.','道はここまで！'):L('No road this way. Walk to a corner first.','こっちに道はないよ。まずかどまで歩こう！');
     status.textContent=msg;return;
    }
    paintTourist(at);sendPosition(true);
   }
   n.last=at;
   n.raf=requestAnimationFrame(advance);
  });
 }
 function wireArrow(el,direction){
  el.addEventListener('pointerdown',e=>{
   if(e.button!==0||!e.isPrimary)return;
   e.preventDefault();el.setPointerCapture?.(e.pointerId);startTravel(direction,e.pointerId);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(type,e=>stopTravel(true,e.pointerId));
  el.addEventListener('contextmenu',e=>e.preventDefault());
  el.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)startTravel(direction,'button:'+e.key);}});
  el.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();stopTravel(true,'button:'+e.key);}});
 }
 function guess(slot){
  if(!canTravel())return;
  if(!selected){msg=L('Choose a place to ask about first.','先に探す場所をえらんでね。');render();return;}
  const board=views[peerT.shape];
  if(!board?.slots[slot])return;
  stopTravel(false);
  const seq=role.seq,target=selected,node=encodeTrip(nav.point,nav.pose),key=crypto.randomUUID();
  awaiting={key,timer:setTimeout(()=>{if(awaiting?.key===key){clearGuess();msg=L('No reply yet. Tap the place to try again.','まだ返事がないよ。もう一度場所をタップしてね。');render();}},3200)};
  nav.sent=node;
  action(async()=>{
   try{await api.multi(db('trips/'+ctx.peer),{node,guess:{key,target,slot,node,seq}});}
   catch(e){clearGuess();if(nav)nav.sent=null;throw e;}
  });
 }
 function judge(g){
  if(handling||t.last?.key===g.key||t.full)return;
  if(g.node!==(trip.node||views[mine.shape].start))return;
  const c=ctx, seen=role;handling=true;
  api.tx(db('tracks/'+c.uid),v=>{
   if(ctx!==c||role?.seq!==seen.seq||!side())return;
   return reduceGuess(mine,views[mine.shape],v,g,seen);
  }).catch(e=>{if(ctx===c)fail(e);}).finally(()=>{if(ctx===c){handling=false;render();}});
 }
 const phrase=n=>/^([aeiou])/i.test(n)?'an':'a';
 function paintTourist(at=performance.now()){
  if(!marker||!nav)return;
  const dir=nav.pose,h=dir==='left'||dir==='right';
  if(marker.dataset.facing!==dir){marker.dataset.facing=dir;marker.replaceChildren(api.walker(dir));}
  marker.classList.toggle('h',h);marker.classList.toggle('v',!h);
  marker.classList.toggle('walking',!!(nav.held||nav.tween));
  coords(marker,nav.tween?walkerPoint(nav.tween,at):nav.point);
 }
 function drawWalker(map){
  marker=E('span','','character town-walker');
  marker.setAttribute('role','img');marker.setAttribute('aria-label',L('Tourist','観光客'));
  map.append(marker);paintTourist();
 }
 function render(){
  if(!ctx||!dlg.open)return;
  const c=ctx,local=side(),track=current(),partner=api.name(c.peer);
  const navigating=!!role&&track.phase==='hunt';
  const sig=JSON.stringify([api.lang(),role,mine,t,peerT,peerTrip.guess?.key,selected,msg,pending,finished(),partner,listCollapsed]);
  if(sig===paintKey)return;paintKey=sig;
  // Position-only snapshots never rebuild the pad or break pointer capture.
  if(nav?.held)stopTravel();
  marker=null;
  dlg.classList.toggle('town-nav',navigating);
  dlg.classList.toggle('town-list-collapsed',navigating&&listCollapsed);
  const focus=dlg.contains(document.activeElement)?document.activeElement?.dataset.townFocus:null;
  const top=$('townActions'),shell=$('townBody');top.replaceChildren();shell.replaceChildren();
  const last=peerT.last?.key===peerTrip.guess?.key&&peerT.last?.code;
  const feedback=last?{near:L('Stop on the road next to that place, then tap it.','その場所のすぐとなりの道で止まって、タップしてね。'),wrong:L('Not there. Ask your partner again!','そこではありません。もう一度ペアに聞いてね。'),found:L('You found it!','見つけたよ！')}[last]:'';
  const won=!!track.full;
  status.textContent=msg||(navigating&&won?L('🎉 Four places found!','🎉 ４つ見つけたよ！'):navigating&&!local?feedback||'':'');
  $('townTitle').textContent=role?L(local?'Local':'Tourist',local?'町の人':'観光客'):L('Pair adventure','ペアで宝さがし');
  $('townPartner').textContent=L('Partner: '+partner,'ペア：'+partner);
  $('townClose').textContent=L('Back to map','地図にもどる');
  if(role)top.append(btn(L('Switch roles','役割を交代'),()=>choose(local?c.peer:c.uid),{key:'swap',off:pending,kind:'town-green'}));
  if(!role){
   const card=E('section','','town-card town-welcome');
   if(!mine){
    card.append(E('h3',L('Confirm your town','自分の町を決定')),E('p',L('Both towns are kept separately. Your partner won’t see where you placed your buildings.','二人の町は別々に保存されます。相手には建物の位置が見えません。')),
     btn(L('Confirm My Town','わたしの町を決定'),confirmTown,{key:'confirm',off:pending||!finished(),kind:'town-green'}));
   }else if(!peerT.shape)card.append(E('h3',L('Your town is ready','自分の町は準備完了')),E('p',L('Waiting for '+partner+' to confirm their town.','相手が町を決定するのを待っています。')));
   else card.append(E('h3',L('Who will be the Local first?','最初に町の人になるのはどちら？')),E('p',L('Decide with your partner. One of you taps a role.','ペアで相談し、一人が役をタップしましょう。')),
    btn(L('I’m the Local','わたしは町の人'),()=>choose(c.uid),{key:'local',off:pending,kind:'town-green'}),
    btn(L('I’m the Tourist','わたしは観光客'),()=>choose(c.peer),{key:'tourist',off:pending}));
   shell.append(card);return;
  }
  if(!track?.shape||!views[track.shape])return;
  const b=views[track.shape];
  const visible=local?mine?.places:(track.full||track.found);
  const talk=track.phase==='talk',win=!!track.full;
  const choicesLeft=choices(track).filter(([id])=>!track.found?.[id]);
  if(!choicesLeft.some(x=>x[0]===selected))selected=choicesLeft[0]?.[0]??null;
  const canvas=E('section','','town-card town-board'),rail=E('aside','','town-card town-rail');
  const title=talk?L('What do you have in your town?','町には何がありますか？'):win?L('Town unlocked!','町の全体が見えたよ！'):L('Find four places','４つの場所を見つけよう');
  canvas.append(E('h3',title,navigating?'town-nav-heading':''));
  if(navigating){
   const target=track.names?.[selected];
   const hint=win?L('Town unlocked!','町の全体が見えたよ！'):local?L('Give directions out loud.','英語で道を教えよう。'):target?L('Where is the '+target.toLowerCase()+'?','すぐとなりの道まで進んでからタップ。'):L('Choose a destination.','行き先をえらんでね。');
   $('townPartner').append(' · ',E('span',hint,'town-nav-status'));
  }
  const map=E('div','','town-map ad-'+track.shape);
  map.setAttribute('aria-label',L('Adventure map','宝さがしの地図'));
  const art=api.backdrop(track.shape);if(art)map.append(art);
  const bySlot=Object.fromEntries(namesOnly(visible).map(([uid,x])=>[x.slot,{...x,id:uid}]));
  if(local||!talk){
   for(const [id,slot] of Object.entries(b.slots)){
    const v=bySlot[id];
    if(local&&!v)continue;
    if(win&&!v)continue;
    const enabledSpot=talk&&local&&v&&!!b.access[id]?.length&&!Object.values(track.names||{}).includes(v.name)||!local&&!talk&&!win&&!v;
    const tag=enabledSpot?btn('',()=>local?share(v.id):guess(id),{key:'plot-'+id}):E('span');
    tag.className='town-plot'+(v?' filled':'')+(v&&track.found?.[v.id]?' discovered':'');
    coords(tag,slot);tag.style.width=slot.w*.9+'%';tag.style.height=slot.h*.9+'%';
    const name=v?v.name:L('Empty-looking spot','場所');
    tag.setAttribute('aria-label',name);tag.title=name;
    if(v)tag.append(api.icon(v.name),E('small',api.label(v.name)));
    map.append(tag);
   }
   for(const id of Object.keys((local?mine?.signals:track.signals)||{})){
     const point=decodeSignal(id);if(!point)continue;
     const {x,y}=point;
     const marker=E('span','','road-signal');coords(marker,{x:x+1.05,y:y-1.2});marker.setAttribute('aria-label',L('Traffic light','信号'));
     const lamp=E('span','','signal-shape');for(let i=0;i<3;i++)lamp.append(E('i'));marker.append(lamp);map.append(marker);
   }
   if(navigating)drawWalker(map);
   canvas.append(map);
  }else canvas.append(E('p',L('Your partner will tell you the places they have. Their locations stay hidden.','ペアが町の場所を紹介します。場所の位置はまだ見えません。'),'town-hint'));
  if(local&&talk){
   const next=Object.values(mine?.places||{}).find(x=>!Object.values(track.names||{}).includes(x.name))?.name||'library';
   rail.append(E('div','I have '+phrase(next.toLowerCase())+' '+next.toLowerCase()+'.','town-speech'),
    E('p',L('Say it, then tap that building to share its name and picture. Share at least four places.','言ってから、建物をタップして紹介しよう。４つ以上紹介するよ。')));
  }else if(navigating&&!win&&!local){
   const pad=E('div','','town-pad');
   pad.setAttribute('aria-label',L('Press to turn. Hold the same arrow to walk. Release to stop.','矢印を押して向きを変え、同じ矢印を長押しして歩きます。離すと止まります。'));
   for(const [d,text] of [['up','↑'],['left','←'],['down','↓'],['right','→']]){
    const a=btn(text,null,{key:d});
    a.setAttribute('aria-label',{up:L('Up','上'),left:L('Left','左'),down:L('Down','下'),right:L('Right','右')}[d]);
    a.dataset.direction=d;wireArrow(a,d);pad.append(a);
   }
   canvas.append(pad);
  }
  const count=Math.min(GOAL,foundCount(track));
  rail.append(E('h4',talk?L('Places shared: '+choices(track).length,'紹介：'+choices(track).length):L('Places · '+count+' / '+GOAL,'行き先 · '+count+' / '+GOAL),navigating?'town-dest-title':''));
  if(navigating){
   const toggle=btn(listCollapsed?L('Show places','行き先を表示'):L('Hide places','行き先を隠す'),()=>{listCollapsed=!listCollapsed;render();},{key:'places-toggle',kind:'town-list-collapse'});
   toggle.setAttribute('aria-expanded',String(!listCollapsed));toggle.setAttribute('aria-controls','townDestinations');rail.append(toggle);
  }
  const words=E('div','','town-words');
  words.id='townDestinations';
  for(const [id,name] of choices(track)){
   const found=!!track.found?.[id], can=!local&&!talk&&!win&&!found;
   const tag=can?btn('',()=>{if(!awaiting){selected=id;msg='';render();}},{key:'word-'+id}):E('span');
   tag.className='town-word'+(found?' done':'')+(can&&id===selected?' choose':'');
   if(can)tag.setAttribute('aria-pressed',String(id===selected));
   tag.append(api.icon(name),E('span',(found?'✓ ':'')+api.label(name)));words.append(tag);
  }
  rail.append(words);
  if(talk&&local)rail.append(btn(L('Start exploring','宝さがしを始める'),begin,{key:'hunt',off:pending||choices(track).length<GOAL,kind:'town-green'}));
  const group=E('div','','town-layout');group.append(canvas,rail);shell.append(group);
  if(focus){const found=[...dlg.querySelectorAll('[data-town-focus]')].find(el=>el.dataset.townFocus===focus&&!el.disabled);found?.focus({preventScroll:true});}
 }
 window.addEventListener('keydown',e=>{
  if(!dlg.open||side())return;
  const d={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'}[e.key];
  if(d&&nav){e.preventDefault();if(!e.repeat)startTravel(d,e.key);}
 });
 window.addEventListener('keyup',e=>{if(nav?.held?.source===e.key){e.preventDefault();stopTravel(true,e.key);}});
 window.addEventListener('blur',()=>stopTravel());
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopTravel();});
 return {update,disable};
}
