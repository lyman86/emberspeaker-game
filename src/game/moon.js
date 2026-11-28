import * as T from 'three';
import {aimBossCast,advanceBossCast,bossAttack,bossHasSight} from './combat.js';
import {bossTell,stopBossVoice} from './boss-sounds.js';
import {MOON_RINGS} from './moon-maps.js';
import {frost,shadow,safe,moonTrace,moonSweep,oathCurtain,oathBladeTrail,oathEdge,oathSuspendedBlades} from './moon-vfx.js';

export const MOON_FOLEY=['ms_signal','ms_echo','ms_step','ms_elf','ms_shade','ms_witch','ms_warden','ms_twin','ms_blade','ms_break','ms_prayer','ms_impact','ms_return','ms_trial'];
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const ringPositions=MOON_RINGS.map(([x,z])=>V(x*4+2,0,z*4+2));
const rotation=[
 ['edict','refraction','seizure'],
 ['curtain','seizure','refraction','edict'],
 ['verdict','refraction','curtain','seizure','edict'],
];
const spells={
 edict:{name:'缄名反刃 · 横移闪避，亮戒时慎攻',wind:.42,rest:.77,active:.24,cue:'ms_blade'},
 refraction:{name:'折影穿刺 · 侧移离开折射线',wind:.48,rest:.72,active:.67,cue:'ms_return'},
 seizure:{name:'瞬步夺印 · 躲开拔刀，踩亮印破招',wind:.48,rest:.81,active:2.40,cue:'ms_prayer'},
 curtain:{name:'回燕刀幕 · 穿过两道刀幕的缺口',wind:.52,rest:.76,active:2.16,cue:'ms_twin'},
 verdict:{name:'三影终审 · 连躲三次追斩',wind:.58,rest:1.10,active:1.86,cue:'ms_trial'},
};
const sealRadius=2.6, sealHold=.20, sealRelease=2.13, sealLead=.60, curtainTravel=1.24, curtainDelay=.92;
const verdictGap=.80, verdictLead=.60;
const near=(a,b,r)=>Math.hypot(a.x-b.x,a.z-b.z)<=r;
const canSee=(e,at,p)=>bossHasSight(e,at,p);
const arena=p=>p.x>=60&&p.x<100&&p.z>=36&&p.z<72;
const direction=(a,b)=>{
 const d=b.clone().sub(a).setY(0);
 return d.lengthSq()>.0001?d.normalize():V(0,0,1);
};
const actorDir=e=>V(Math.sin(e.facing),0,Math.cos(e.facing));
const still=(e,c)=>{const angle=Math.atan2(c.dir.x,c.dir.z);e.facing=angle;e.state='attack';};

function inLane(p,{origin,dir,length,width}){
 const x=p.x-origin.x,z=p.z-origin.z,depth=x*dir.x+z*dir.z;
 return depth>=0&&depth<=length&&Math.abs(x*dir.z-z*dir.x)<=width/2;
}

function hit(e,origin,damage,check,options={}){
 const g=e.game,attack=bossAttack(e,options.kind??'heavy',options.break);
 if(attack)attack.scale=options.scale??1;
 for(const a of [g.player,...g.allies]){
  if(a.alive&&!(a.invuln>0)&&check(a.pos,a))a.hurt(damage*(a===g.player?1:.65),origin,attack);
 }
}

function lane(e,origin,dir,length,width){
 return {origin,dir,width,length:e.game.level.displacement(origin,origin.clone().addScaledVector(dir,length),.18).distanceTo(origin)};
}
const warn=(e,c,options)=>c.visuals.push(moonTrace(e.game,options));

function nearestSeal(pos){
 return ringPositions.reduce((a,b)=>a.distanceToSquared(pos)<=b.distanceToSquared(pos)?a:b);
}

function bladeMotion(e,c,dir,clip,lead,beat){
 c.dir.copy(dir);still(e,c);
 e.playTimed(clip,lead,{fade:.065});
 c.beats.push(beat);
}

// Lock movement and the damage footprint together. Decorations can shorten the step.
function flank(e,c,target,angle,reach,seconds){
 const dir=direction(e.pos,target).applyAxisAngle(V(0,1),angle);
 const to=e.pos.clone().addScaledVector(dir,reach);
 to.x=T.MathUtils.clamp(to.x,61.6,98.4);to.z=T.MathUtils.clamp(to.z,37.6,70.4);
 const end=e.game.level.displacement(e.pos,to,e.radius);
 if(!canSee(e,end,target)||end.distanceTo(target)<2.8)return e.pos.clone();
 if(end.distanceToSquared(e.pos)>.36)warn(e,c,{origin:end,width:1.15,mode:1,seconds,color:frost});
 return end;
}

function nightStep(e,end){
 if(end.distanceToSquared(e.pos)<.36)return;
 const {fx,low}=e.game;
 if(e.model&&!low)fx.afterimage(e,[.36,.72,1.28],.22);
 fx.bolt(e.pos.clone().setY(.69),end.clone().setY(.69),{color:frost,dur:.11,width:.085,branches:0});
 e.pos.copy(end);
 if(e.root)e.root.rotation.y=e.facing;
}

function linedHit(e,l,damage,color,scale,guardBreak=false,struck=null){
 oathEdge(e.game,l,color);
 hit(e,l.origin,damage,(p,a)=>inLane(p,l)&&(!struck||!struck.has(a)&&struck.add(a)),{scale,break:guardBreak});
}

function lockVerdict(e,c,index,lead){
 const g=e.game,target=g.player.pos.clone().setY(0),beat=verdictGap*index;
 const end=flank(e,c,target,index===1?-1.22:1.22,6,lead);
 const dir=direction(end,target);
 const lanes=[lane(e,end,dir,end.distanceTo(target)+3.3,index===2?3.1:2.8)];
 if(index===2){
  const ghostDir=dir.clone().applyAxisAngle(V(0,1),1.2);
  const ghost=g.level.displacement(target,target.clone().addScaledVector(ghostDir,-5.25),.18);
  lanes.push(lane(e,ghost,ghostDir,ghost.distanceTo(target)+3.4,2.65));
 }
 c.slash={end,lanes};
 e.intent=index===2?'终审 · 交叉追斩，避开两条剑路':`终审 · 第 ${index+1} 刃，横移出剑路`;
 bladeMotion(e,c,dir,index===1?'oathBackCut':'oathVerdict',lead,beat);
 for(const l of lanes){
  warn(e,c,{...l,seconds:lead,color:shadow});
  c.visuals.push(oathSuspendedBlades(g,l,lead));
 }
}

function beginOath(e,kind){
 const g=e.game,s=e.moon,spec=spells[kind],goal=g.player.pos;
 const c=s.cast={kind,t:0,windup:spec.wind,origin:e.pos.clone().setY(0),dir:direction(e.pos,goal),
  active:spec.active,rest:spec.rest,visuals:[],events:new Set(),beats:[]};
 oathBladeTrail(e,c,c.beats);
 e.intent=spec.name;
 c.audio=bossTell(e,kind,spec.cue,.87);
 switch(kind){
 case 'edict': {
  const end=flank(e,c,goal,.67,5,c.windup);
  const strike=lane(e,end,direction(end,goal),end.distanceTo(goal)+3,2.9);
  c.slash={end,lanes:[strike]};
  bladeMotion(e,c,strike.dir,'oathParry',c.windup,0);
  warn(e,c,{...strike,seconds:c.windup,color:shadow});
  g.fx.glyph(c.origin,{tex:'magic1',color:frost,r:2,dur:c.windup,spin:-1.65});
  break;
 }
 case 'refraction': {
  const candidates=ringPositions.filter(at=>canSee(e,c.origin,at)&&canSee(e,at,goal)&&at.distanceTo(c.origin)>2.2);
  const mirror=candidates.reduce((best,at)=>!best||at.distanceToSquared(goal)<best.distanceToSquared(goal)?at:best,null);
  const dir=direction(c.origin,mirror??goal);
  c.lanes=[lane(e,c.origin,dir,mirror?c.origin.distanceTo(mirror)+.15:c.origin.distanceTo(goal)+3.5,2.55)];
  if(mirror)c.lanes.push(lane(e,mirror,direction(mirror,goal),mirror.distanceTo(goal)+3.5,2.85));
  const distance=Math.min(6,c.lanes[0].length*.62,Math.max(0,e.pos.distanceTo(goal)-3));
  c.end=g.level.displacement(e.pos,e.pos.clone().addScaledVector(dir,distance),e.radius);
  c.risk=c.lanes[1]&&inLane(goal,c.lanes[1]);c.struck=new Set();
  bladeMotion(e,c,dir,'oathThrust',c.windup,0);
  c.lanes.forEach((l,i)=>warn(e,c,{...l,seconds:c.windup+i*.42,color:i?shadow:frost}));
  if(c.lanes[1])warn(e,c,{origin:mirror,width:1.5,seconds:c.windup+.42,mode:1,color:frost});
  break;
 }
 case 'seizure': {
  c.seal=nearestSeal(goal);c.held=0;c.sealProgress=0;
  const end=flank(e,c,goal,-.88,5,c.windup);
  const strike=lane(e,end,direction(end,goal),end.distanceTo(goal)+2.6,2.60);
  c.slash={end,lanes:[strike]};
  bladeMotion(e,c,strike.dir,'oathBackCut',c.windup,0);
  warn(e,c,{...strike,seconds:c.windup,color:shadow});
  warn(e,c,{origin:c.seal,width:sealRadius,seconds:c.windup+sealRelease,mode:1,color:safe});
  g.fx.glyph(c.seal,{tex:'magic2',color:safe,r:2.1,dur:c.windup+sealRelease,spin:-.9});
  g.fx.pillar(c.seal,'ice',g.low?7:17,3.2);
  break;
 }
 case 'curtain': {
  const start=goal.z<54?38:70;
  c.walls=[start,108-start].map((z,i)=>({z0:z,z1:108-z,delay:i*curtainDelay,
   visual:null,struck:new Set()}));
  showCurtain(e,c,c.walls[0],goal.x,c.windup);
  break;
 }
 case 'verdict':
  lockVerdict(e,c,0,c.windup);
  break;
 }
}

function showCurtain(e,c,wall,x,lead){
 const middle=T.MathUtils.clamp(x,65,95);
 wall.gap=[middle-3.1,middle+3.1];
 wall.visual=oathCurtain(e.game,60,100,wall.gap,wall.z0);
 c.visuals.push(wall.visual);
 const dir=V(0,0,Math.sign(wall.z1-wall.z0));
 const beat=wall.delay;
 warn(e,c,{origin:V(middle,0,wall.z0),dir,width:6.2,length:32,seconds:lead,color:safe});
 bladeMotion(e,c,dir,beat?'oathBackCut':'oathDraw',lead,beat);
}

function sealBurst(g,point,r,voice='ms_break'){
 g.fx.shockwave(point,{r1:r,dur:.43,strength:.018});
 g.fx.pillar(point,'ice',g.low?12:25,5);
 g.gfx.flash?.(point,0xa99af5,64,.45);g.gfx.addShake(.23);
 g.audio.play(voice,point,.86);
}

function volley(e,c,lanes,damage,color,scale,guardBreak=false){
 const g=e.game;
 for(const l of lanes)moonSweep(g,l,color);
 const origin=lanes[0].origin;
 g.audio.play(c.events.size>1?'ms_return':'ms_impact',origin,.82);
 hit(e,origin,damage,p=>lanes.some(l=>inLane(p,l)),{scale,break:guardBreak});
}

function oathTick(e,c,dt){
 const g=e.game,p=g.player,elapsed=c.t-c.windup;
 if(c.kind==='seizure'&&elapsed<sealRelease){
  c.held=near(p.pos,c.seal,sealRadius)&&p.pos.y<.8?c.held+dt:0;
  c.sealProgress=Math.min(1,c.held/sealHold);
  if(c.held>=sealHold){breakOath(e,e.moon,[e],'誓印已夺回 · 趁罗兰失衡反击');return;}
 }
 if(elapsed<0)return;
 if(c.kind==='seizure'&&elapsed>.31&&elapsed<sealRelease-sealLead){
  if(e.pos.distanceTo(p.pos)>5.6){e._walk(p.pos.x,p.pos.z,dt,e.T.speed*.87);e.locomote('Running_A',e.T.speed*.87);}
  else {e.face?.(p.pos.x,p.pos.z);e.play('Idle_B');}
 }
 const event=(key,t,fn)=>{if(elapsed+1e-8>=t&&!c.events.has(key)){c.events.add(key);fn();}};
 switch(c.kind){
 case 'edict':
  event('cut',0,()=>{
   const {end,lanes:[l]}=c.slash;
   nightStep(e,end);
   if(c.provoked)linedHit(e,l,190,shadow,.76,true);
   else linedHit(e,l,137,frost,.50);
   g.audio.play('ms_impact',end,c.provoked?.88:.78);
  });
  break;
 case 'refraction':
  event('blade',0,()=>{
   nightStep(e,c.end);
   linedHit(e,c.lanes[0],129,frost,.48,false,c.struck);
   g.audio.play('ms_blade',e.pos,.82);
  });
  event('reverse',.14,()=>{
   if(c.lanes[1])bladeMotion(e,c,c.lanes[0].dir,'oathBackCut',.28,.42);
  });
  event('reflected',.42,()=>{
   const l=c.lanes[1];
   if(!l)return;
   if(c.risk&&p.has?.('branchboots')&&(p._branchBootAt??0)<=g.time&&!inLane(p.pos,l)){
    p._branchBootAt=g.time+10;p._branchStepUntil=g.time+9;
   }
   sealBurst(g,l.origin,5.8,'ms_return');
   linedHit(e,l,172,shadow,.67,false,c.struck);
  });
  break;
 case 'seizure':
  event('blade',0,()=>{
   const {end,lanes:[l]}=c.slash;
   nightStep(e,end);linedHit(e,l,117,frost,.46);
   g.audio.play('ms_blade',end,.83);
  });
  event('lock',sealRelease-sealLead,()=>{
   c.mark=p.pos.clone().setY(0);
   warn(e,c,{origin:c.mark,width:3.25,seconds:sealLead,mode:1,color:shadow});
   bladeMotion(e,c,direction(e.pos,c.mark),'oathPress',sealLead,sealRelease);
   e.intent='落印追击 · 离开脚下印记，或夺回亮印';
  });
  event('seal',sealRelease,()=>{
   sealBurst(g,c.mark,5.5);
   g.fx.ring(c.mark,{color:shadow,r0:.6,r1:3.25,dur:.28,opacity:.9});
   hit(e,c.mark,175,pos=>near(c.mark,pos,3.25),{break:true,scale:.65});
  });
  break;
 case 'curtain':
  event('secondTell',curtainDelay-.52,()=>{
   const first=c.walls[0].gap;
   const center=(first[0]+first[1])/2;
   const gap=T.MathUtils.clamp(p.pos.x,66,94);
   showCurtain(e,c,c.walls[1],Math.abs(gap-center)<3?center+(center<80?3.6:-3.6):gap,.52);
  });
  for(const [i,wall] of c.walls.entries()){
   const t=elapsed-wall.delay;
   if(t<-1e-8)continue;
   event('wall'+i,wall.delay,()=>g.audio.play(i?'ms_return':'ms_impact',e.pos,.87));
   const z=T.MathUtils.lerp(wall.z0,wall.z1,T.MathUtils.clamp(t/curtainTravel,0,1));
   const before=wall.z??wall.z0;
   wall.z=z;
   wall.visual.move(z,true);
   hit(e,e.pos,134,(pos,a)=>arena(pos)&&pos.z>=Math.min(before,z)-.7&&pos.z<=Math.max(before,z)+.7
    &&(pos.x<wall.gap[0]||pos.x>wall.gap[1])&&!wall.struck.has(a)&&wall.struck.add(a),{scale:.49});
   if(t>=curtainTravel)wall.visual.stop();
  }
  break;
 case 'verdict':
  for(let i=0;i<3;i++){
   const beat=verdictGap*i;
   if(i)event('lock'+i,beat-verdictLead,()=>lockVerdict(e,c,i,verdictLead));
   event('cut'+i,beat,()=>{
    const {end,lanes}=c.slash,struck=new Set();
    nightStep(e,end);
    for(const l of lanes)linedHit(e,l,i===2?176:138,i===2?shadow:frost,i===2?.64:.48,i===2,struck);
    g.audio.play(i===2?'ms_trial':'ms_impact',end,.88);
    g.gfx.flash?.(end,0xaa8ff4,i===2?85:48,.22);
    if(i===2)g.gfx.addShake(.22);
   });
  }
  break;
 }
}

function cancel(s){
 const c=s?.cast;
 if(!c)return;
 for(const v of c.visuals??[])v.stop();
 c.audio?.stop?.();
 s.cast=null;
}
export function clearMoonCast(e){
 cancel(e.moon);stopBossVoice(e);e.moon=null;
 if(e.tag==='moon_twins'&&e.game.level?.moonDuel?.cast?.leader===e)cancel(e.game.level.moonDuel);
}

function updateRoland(e,dt,dist){
 const g=e.game,p=g.player;
 if(e.asleep||!arena(p.pos)){
  if(e.moon?.cast){cancel(e.moon);stopBossVoice(e);e.moon.rest=.8;e.intent='';}
  e.play('Idle_B');e.state='idle';return;
 }
 const s=e.moon??={rest:.82,exposed:0,index:0,phase:1};
 if(s.cast){
  const c=s.cast;advanceBossCast(e,c,dt);
  oathTick(e,c,dt);
  if(s.cast!==c)return;
  if(c.t>=c.windup+c.active){
   s.cast=null;s.rest=c.rest;s.exposed=c.rest;e.intent='收势 · 趁现在反击';e.state='chase';
   s.restMotion=e.current;
   c.visuals.forEach(v=>v.stop());
  }
  return;
 }
 const phase=e.hp/e.maxHp>.70?1:e.hp/e.maxHp>.35?2:3;
 if(phase!==s.phase){
  e.phase=s.phase=phase;s.index=0;s.rest=Math.max(.38,Math.min(.68,s.rest));
  g.fx.pillar(e.pos,'ice',g.low?22:42,5);g.fx.shockwave(e.pos,{r1:10,dur:.52,strength:.02});
  g.audio.play('ms_trial',e.pos,.65);
  g.ui.banner(phase===2?'月影夺剑':'罗兰 · 撤回命令',phase===2?'回燕刀幕 · 从发光缺口穿过':'三影终审 · 每次亮痕锁定后斜移');
 }
 s.rest=Math.max(0,s.rest-dt);s.exposed=Math.max(0,s.exposed-dt);
 if(s.rest>0){
  if(e.current!==s.restMotion||!s.restMotion?.isRunning())e.play('Idle_B');
  return;
 }
 if(dist>19||!canSee(e,e.pos,p.pos)){
  e.state='chase';e._walk(p.pos.x,p.pos.z,dt,e.T.speed);e.locomote('Running_A',e.T.speed);return;
 }
 const set=rotation[phase-1];beginOath(e,set[s.index++%set.length]);
}

function updateTwins(e,dt,dist){
 const g=e.game,p=g.player,twins=g.enemies.filter(a=>a.alive&&a.tag==='moon_twins');
 if(e.asleep){e.play('Idle_B');return;}
 const s=g.level.moonDuel??={rest:1.0,exposed:0,index:0,cast:null};
 if(twins.find(a=>!(a.warcryUntil>g.time))===e){
  s.rest=Math.max(0,s.rest-dt);s.exposed=Math.max(0,s.exposed-dt);
  if(s.cast){
   const c=s.cast;advanceBossCast(c.leader,c,dt);
   if(c.t>=c.windup){
    const {leader,lanes}=c;
    if(lanes?.length)volley(leader,c,lanes,twins.length===1?163:138,frost,.58);
    s.cast=null;s.rest=2.45;s.exposed=1.30;
   }
  }else if(!s.rest){
   const visible=a=>!(a.warcryUntil>g.time)&&a.pos.distanceTo(p.pos)<19&&canSee(a,a.pos,p.pos);
   const preferred=twins[s.index%twins.length];
   const leader=visible(preferred)?preferred:twins.find(visible);
   if(leader){
    s.index=twins.indexOf(leader)+1;
    const origin=leader.pos.clone().setY(0);
    const c=s.cast={leader,origin,t:0,windup:1.18,dir:direction(origin,p.pos),visuals:[],events:new Set(),poise:0};
    const link=twins.find(a=>a!==leader);
    leader.playTimed(leader.type==='moontwin_l'?'attack':'moonCast',c.windup);
    leader.intent='双影 · 守门斩';
    if(link){
     link.intent='束结暴露';
     g.fx.bolt(leader.pos.clone().setY(1.3),link.pos.clone().setY(1.3),{color:safe,dur:.68,width:.048,branches:0});
     g.fx.ring(link.pos,{color:safe,r0:.9,r1:1.8,dur:c.windup,opacity:.78});
    }
    bossTell(leader,leader.type==='moontwin_l'?'blade':'binding','ms_twin',.86);
    aimBossCast(c,.78,lead=>{
     c.lanes=[lane(leader,origin,c.dir,22,leader.type==='moontwin_l'?4.0:3.2)];
     warn(leader,c,{...c.lanes[0],seconds:lead,color:shadow});
    });
   }
  }
 }
 if(!s.cast)e.intent='';
 if(s.cast||s.exposed>0){if(s.cast?.leader!==e)e.play('Idle_B');return;}
 const partner=twins.find(a=>a!==e),last=twins.length===1||twins.some(a=>a.hp/a.maxHp<.28);
 if(dist>(last?3.8:e.type==='moontwin_l'?6:10)){
  const target=partner&&!last?p.pos.clone().addScaledVector(direction(partner.pos,e.pos),e.type==='moontwin_l'?1.5:4):p.pos;
  e._walk(target.x,target.z,dt,e.T.speed);e.locomote('Running_A',e.T.speed);
 }else {e.face(p.pos.x,p.pos.z);e.play('Idle_B');}
}

const minor={
 moonelf:{wind:.57,range:6.8,width:1.6,dmg:104,period:5.6,cue:'ms_elf'},
 moonshade:{wind:.83,range:13,width:2.15,dmg:132,period:5.9,cue:'ms_shade'},
 moonwitch:{wind:1.12,range:17,width:2.95,dmg:120,period:6.9,cue:'ms_witch'},
 moonwarden:{wind:1.18,range:8.0,width:4.5,dmg:164,period:7.0,cue:'ms_warden'},
};

function updateMinor(e,dt,dist){
 const g=e.game,s=e.moon??={rest:1.1+Math.random()*1.7},m=minor[e.type],target=e.tgt;
 if(s.cast){
  const c=s.cast;
  if(e.stagger>0||e.frozen>0){cancel(s);s.rest=2.5;return false;}
  c.t+=dt;
  if(c.t>=m.wind){
   const l=c.lanes[0];
   if(e.type==='moonshade'){
    const end=l.origin.clone().addScaledVector(l.dir,Math.max(0,l.length-.85));
    e.pos.copy(g.level.displacement(e.pos,end,e.radius));
   }
   moonSweep(g,l,e.type==='moonwitch'?shadow:frost);
   hit(e,l.origin,m.dmg,p=>inLane(p,l)&&canSee(e,l.origin,p));
   g.audio.play(e.type==='moonwarden'?'ms_impact':'ms_return',e.pos,.49);
   s.cast=null;s.rest=m.period;e.state='chase';e.repath=0;
  }
  return true;
 }
 s.rest=Math.max(0,s.rest-dt);
 if(s.rest||e.stagger>0||e.frozen>0||dist>m.range-1.25||!canSee(e,e.pos,target.pos))return false;
 const origin=e.pos.clone().setY(0),dir=direction(origin,target.pos),l=lane(e,origin,dir,m.range,m.width);
 const c=s.cast={t:0,origin,dir,lanes:[l],visuals:[]};
 still(e,c);e.cd=1.2;e.playTimed(e.type==='moonwitch'?'moonCast':'attack',m.wind);
 c.audio=g.audio.play(m.cue,e.pos,.64);
 warn(e,c,{...l,seconds:m.wind,color:e.type==='moonwitch'?shadow:[1.26,.54,1.35]});return true;
}

export function moonUpdate(e,dt,dist){
 if(e.T.episode!==8)return false;
 if(e.type==='oathroland'){updateRoland(e,dt,dist);return true;}
 if(e.tag==='moon_twins'){updateTwins(e,dt,dist);return true;}
 return updateMinor(e,dt,dist);
}

function breakOath(e,s,actors,message){
 const g=e.game;
 cancel(s);s.rest=s.exposed=2.55;
 for(const actor of actors){
  stopBossVoice(actor);
  actor.intent='破绽';actor.play('Hit_A',{once:true,restart:true,fade:.07});
 }
 if(g.player.has?.('oathwrap')&&(g.player._oathWrapAt??0)<=g.time){
  g.player._oathWrapAt=g.time+12;g.player.gainRes(10);
 }
 g.audio.play('ms_break',e.pos,.91);g.fx.pillar(e.pos,'ice',22,3);
 g.ui.toast(message);
}

export function moonPoise(e,amount){
 if(e.T.episode!==8||!e.alive||e.asleep||e.tag!=='moon_twins')return;
 const s=e.game.level.moonDuel,c=s?.cast;
 if(!c||c.leader===e||c.t>=c.windup)return;
 c.poise+=amount;
 if(c.poise>=1)breakOath(e,s,e.game.enemies.filter(a=>a.alive&&a.tag==='moon_twins'),'双子束线断裂 · 两人失衡');
}

export function moonDamage(e,n,opts,g){
 if(e.T.episode!==8)return n;
 const stage=e.tag==='moon_twins'?g.level.moonDuel:e.moon;
 if(e.T.boss&&!e.asleep)moonPoise(e,Math.min(.62,n/e.maxHp*(opts.ally?6:17)));
 let factor=stage?.exposed>0?1.23:e.T.boss?.92:1;
 const p=g.player,c=e.type==='oathroland'?stage?.cast:null;
 if(c?.kind==='edict'&&c.t<c.windup&&!c.provoked&&!opts.ally&&!opts.quiet&&arena(p.pos)){
  c.provoked=true;
  g.audio.play('ms_prayer',e.pos,.60);
  e.intent='反刃加重 · 横移出剑路';
 }
 if(!e.asleep&&!opts.ally&&!opts.quiet&&p.has?.('witnessband')){
  if((p._witnessBandUntil??0)>g.time){p._witnessBandUntil=0;factor*=1.08;}
  if(e.T.boss&&stage?.exposed>0&&(p._witnessBandAt??0)<=g.time){
   p._witnessBandAt=g.time+10;p._witnessBandUntil=g.time+5;
  }
 }
 if(e.type==='moonwarden'&&e.state!=='attack'&&direction(e.pos,opts.from??g.player.pos).dot(actorDir(e))>.56)factor*=.63;
 return Math.max(1,Math.round(n*factor));
}

export function moonFootstep(e,previous){
 const action=e.current,end=action.time,half=action.getClip().duration/2;
 if(end>=previous&&!(previous<half&&end>=half))return;
 e.game.audio.play('ms_step',e.pos,e.type==='oathroland'?.62:.37);
}
