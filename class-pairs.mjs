export function rosterOf(members, adult) {
  return Object.fromEntries(Object.entries(members || {})
    .filter(([uid,m]) => m?.online && /^[1-9][0-9]?$/.test(m.seat) && (uid !== adult || m.seat === '45'))
    .sort((a,b) => Number(a[1].seat)-Number(b[1].seat))
    .map(([uid,m]) => [uid, m.seat]));
}
export function makeSession(epoch, roster) {
  return {status:{epoch,phase:'choose'},roster};
}
export function removePair(s, uid) {
  if(!s.assigned?.[uid]) return;
  const other=s.assigned[uid].other;
  delete s.assigned[uid]; delete s.assigned[other];
  if(s.occupied){delete s.occupied[uid];delete s.occupied[other];}
  if(s.maps){delete s.maps[uid];delete s.maps[other];}
}
export function prune(s, roster) {
  for(const uid of Object.keys(s.assigned||{})) {
    const other=s.assigned[uid]?.other;
    if(other && (!roster[uid] || !roster[other]))removePair(s,uid);
  }
  for(const [to,inbox] of Object.entries(s.inbox||{})){
    if(!roster[to]){delete s.inbox[to];continue;}
    for(const from of Object.keys(inbox||{}))if(!roster[from])delete inbox[from];
  }
  s.roster=roster;
  return s;
}
export function assign(s,a,b){
  if(a===b||!s.roster?.[a]||!s.roster?.[b]||s.assigned?.[a]||s.assigned?.[b])return false;
  const id=crypto.randomUUID();
  s.assigned??={};
  s.assigned[a]={epoch:s.status.epoch,id,other:b,role:'navigator'};
  s.assigned[b]={epoch:s.status.epoch,id,other:a,role:'explorer'};
  s.occupied??={};s.occupied[a]=true;s.occupied[b]=true;
  for(const [to,inbox] of Object.entries(s.inbox||{})){
    if(to===a||to===b)delete s.inbox[to];
    else {delete inbox[a];delete inbox[b];}
  }
  return true;
}
export function resolveInvites(s){
  if(s.status?.phase!=='choose')return false;
  let changed=false;
  for(const [to, inbox] of Object.entries(s.inbox||{})){
    for(const [from, invite] of Object.entries(inbox||{})){
      if(invite?.epoch===s.status.epoch&&invite.state==='accepted'&&assign(s,from,to)){changed=true;break;}
    }
  }
  return changed;
}
export const roleNow=(role,phase)=>phase==='round2'?(role==='navigator'?'explorer':'navigator'):role;
export const pairReady=(s,u)=>s.maps?.[u]?.id===s.assigned?.[u]?.id && !!s.assigned?.[u];
