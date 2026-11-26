import * as T from 'three';
import {aimBossCast,advanceBossCast,bossAttack,bossHasSight,lockBossRush,BOSS_RUSH_ANGLE,releaseBossRush} from './combat.js';
import {bossTell,stopBossVoice} from './boss-sounds.js';
import {MOON_RINGS} from './moon-maps.js';
import {frost,shadow,safe,moonTrace,moonSweep,oathPhantom} from './moon-vfx.js';

export const MOON_FOLEY=['ms_signal','ms_echo','ms_step','ms_elf','ms_shade','ms_witch','ms_warden','ms_twin','ms_blade','ms_break','ms_prayer','ms_impact','ms_return','ms_trial'];
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const ringPositions=MOON_RINGS.map(([x,z])=>V(x*4+2,0,z*4+2));
const rotation=[
 ['kneel','return','kneel','return'],
 ['mirror','oath','return','kneel'],
 ['trial','kneel','oath','mirror'],
];
const spells={
 kneel:{wind:1.36,rest:1.42,active:.19,anim:'oathCleave',cue:'ms_blade'},
 return:{wind:1.25,rest:1.4,active:.79,anim:'oathReturn',cue:'ms_return'},
 mirror:{wind:1.56,rest:1.85,active:.51,anim:'oathReturn',cue:'ms_twin'},
 oath:{wind:2.35,rest:1.78,active:.24,anim:'oathChant',cue:'ms_prayer'},
 trial:{wind:1.65,rest:2.68,active:1.36,anim:'oathTrial',cue:'ms_trial'},
};
export const onOathRing=p=>ringPositions.some(at=>Math.hypot(at.x-p.x,at.z-p.z)<=4.5);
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

function inFan(p,origin,dir,r,angle){
 const x=p.x-origin.x,z=p.z-origin.z,d=Math.hypot(x,z);
 return d<=r&&(d<.01||(x*dir.x+z*dir.z)/d>=Math.cos(angle));
}

function hit(e,origin,damage,check,options={}){
 const g=e.game,attack=bossAttack(e,options.kind??'heavy',options.break);
 if(attack)attack.scale=options.scale??1;
 for(const a of [g.player,...g.allies]){
  if(a.alive&&!(a.invuln>0)&&check(a.pos))a.hurt(damage*(a===g.player?1:.65),origin,attack);
 }
}

function lane(e,origin,dir,length,width){
 return {origin,dir,width,length:e.game.level.displacement(origin,origin.clone().addScaledVector(dir,length),.18).distanceTo(origin)};
}
const warn=(e,c,options)=>c.visuals.push(moonTrace(e.game,options));

function lockOath(e,c,lead){
 const g=e.game;
 if(c.kind==='kneel'){
  lockBossRush(e,c,lead);
  c.bootsRisk=inFan(g.player.pos,c.landing??c.origin,c.dir,5.9,BOSS_RUSH_ANGLE*.5);
  warn(e,c,{origin:c.landing??c.origin,dir:c.dir,width:5.9,seconds:lead,mode:2,angle:BOSS_RUSH_ANGLE*.5,color:[1.8,.52,.72]});
 }else if(c.kind==='return'){
  const l=lane(e,c.origin,c.dir,27,3.25);
  const origin=l.origin.clone().addScaledVector(l.dir,l.length);
  c.lanes=[l,{...l,origin,dir:l.dir.clone().negate(),width:4.65}];
  warn(e,c,{...l,seconds:lead,color:frost});
  warn(e,c,{...c.lanes[1],seconds:lead+.53,color:shadow,phase:1});
 }else if(c.kind==='mirror'){
  const target=g.player.pos.clone().setY(0);
  c.lanes=[target.x<80?V(94,0,41):V(66,0,41),target.x<80?V(66,0,66):V(94,0,66)].map(o=>lane(e,o,direction(o,target),30,3.9));
  c.lanes.forEach(l=>{
   warn(e,c,{...l,seconds:lead,color:shadow});
   c.visuals.push(oathPhantom(g,e,l.origin,l.dir,lead+.19));
  });
  lockBossRush(e,c,lead);
  warn(e,c,{origin:c.landing??c.origin,dir:c.dir,width:4.8,seconds:lead+.26,mode:2,angle:1.03,color:frost});
 }
 still(e,c);
}

export function trialLanes(side){
 const groups=side>0?[[60,64],[70,75],[82,89]]:[[65,72],[78,84],[91,100]];
 return groups.map(([x,y])=>({origin:V((x+y)/2,0,36),dir:V(0,0,1),length:36,width:y-x}));
}

function beginOath(e,kind){
 const g=e.game,s=e.moon,spec=spells[kind],goal=g.player.pos;
 const c=s.cast={kind,t:0,windup:spec.wind,origin:e.pos.clone().setY(0),dir:direction(e.pos,goal),
  active:spec.active,rest:spec.rest,visuals:[],events:new Set(),poise:0};
 still(e,c);e.playTimed(spec.anim,spec.wind,{fade:.12});
 e.intent={kneel:'追誓重斩',return:'断月回刃',mirror:'替身换位',oath:'缄名誓阵 · 誓印内安全 / 可打断',trial:'空座终审 · 两拍落刃'}[kind];
 c.audio=bossTell(e,kind,spec.cue,.81);
 if(kind==='oath'){
  c.center=V(80,0,54);
  // Floor mask leaves openings underneath the four inlaid rings.
  c.visuals.push(oathWard(g,c.windup));
  for(const p of ringPositions){
   warn(e,c,{origin:p,width:4.5,seconds:c.windup,mode:1,color:safe});
  }
 }else if(kind==='trial'){
  const side=goal.x<80?-1:1;
  c.lanes=trialLanes(side);c.follow=trialLanes(-side);
  for(const l of c.lanes)warn(e,c,{...l,seconds:c.windup,color:[1.8,.53,.83]});
  for(const l of c.follow)warn(e,c,{...l,seconds:c.windup+1.0,color:shadow,phase:1});
 }else aimBossCast(c,kind==='kneel'?.68:kind==='mirror'?.93:.95,lead=>lockOath(e,c,lead));
}

function oathWard(g,duration){
 const root=new T.Mesh(new T.PlaneGeometry(40,36).rotateX(-Math.PI/2),new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,
  uniforms:{k:{value:0}},
  vertexShader:'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec2 p;uniform float k;void main(){float d=length(abs(p)-vec2(10.,8.));if(d<=4.5)discard;float s=.5+.5*sin((p.x+p.y)*2.9-k*7.);float rim=exp(-(d-4.5)*7.);gl_FragColor=vec4(.25+rim*.35,.096+rim*.16,.45+rim*.2,.105+.1*s*k+.22*rim);}`,
 }));
 root.position.set(80,.078,54);root.renderOrder=4;g.gfx.scene.add(root);let t=0,removed=false;
 const stop=()=>{if(removed)return;removed=true;root.removeFromParent();root.geometry.dispose();root.material.dispose();};
 g.fx.add(dt=>{if(removed)return false;if(g.cinematic)return true;t+=dt;root.material.uniforms.k.value=t/duration;return t<duration;},stop);
 return {stop};
}

function cut(e,c,at,r,angle,damage,guardBreak){
 const g=e.game,turn=Math.atan2(c.dir.x,c.dir.z);
 g.fx.slash(at,turn,{color:frost,r,dur:.39,arc:angle*2,y:.98,tilt:.21});
 g.fx.slash(at,turn,{color:shadow,r:r*1.03,dur:.47,arc:angle*2,y:.62,tilt:.24});
 g.audio.play('ms_impact',at,.85);g.gfx.addShake(.23);g.gfx.flash?.(at,0x879fe9,34,.37);
 hit(e,at,damage,p=>inFan(p,at,c.dir,r,angle)&&canSee(e,at,p),{break:guardBreak,scale:.83});
}

function volley(e,c,lanes,damage,color,scale,guardBreak=false){
 const g=e.game;
 for(const l of lanes)moonSweep(g,l,color);
 const origin=lanes[0].origin;
 g.audio.play(c.events.size>1?'ms_return':'ms_impact',origin,.82);
 hit(e,origin,damage,p=>lanes.some(l=>inLane(p,l)),{scale,break:guardBreak});
}

function oathTick(e,c){
 const g=e.game,elapsed=c.t-c.windup;
 if(elapsed<0)return;
 const event=(key,t,fn)=>{if(elapsed>=t&&!c.events.has(key)){c.events.add(key);fn();}};
 if(c.kind==='kneel')event('cut',0,()=>{
  releaseBossRush(e,c);
  const p=g.player;
  if(c.bootsRisk&&p.has?.('branchboots')&&(p._branchBootAt??0)<=g.time&&!inFan(p.pos,c.origin,c.dir,5.9,BOSS_RUSH_ANGLE*.5)){
   p._branchBootAt=g.time+10;p._branchStepUntil=g.time+9;
  }
  cut(e,c,c.origin,5.9,BOSS_RUSH_ANGLE*.5,191,true);
 });
 if(c.kind==='return'){
  event('out',0,()=>volley(e,c,[c.lanes[0]],112,frost,.48));
  event('back',.53,()=>volley(e,c,[c.lanes[1]],132,shadow,.52));
 }
 if(c.kind==='mirror'){
  event('shades',0,()=>volley(e,c,c.lanes,105,shadow,.40));
  event('cut',.26,()=>{releaseBossRush(e,c);cut(e,c,c.origin,4.8,1.03,167,true);});
 }
 if(c.kind==='oath')event('ward',0,()=>{
  g.fx.shockwave(c.center,{r1:26,dur:.63,strength:.019});
  g.fx.pillar(e.pos,'ice',g.low?25:45,6);g.audio.play('ms_break',c.center,.9);
  g.gfx.flash?.(c.center,0x9864fd,90,.54);g.gfx.addShake(.32);
  hit(e,c.center,210,p=>arena(p)&&!onOathRing(p),{break:true,scale:1});
 });
 if(c.kind==='trial'){
  event('first',0,()=>volley(e,c,c.lanes,157,frost,.67,true));
  event('second',1,()=>volley(e,c,c.follow,165,shadow,.69,true));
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
 if(e.asleep||!arena(p.pos)){e.play('Idle_B');e.state='idle';return;}
 const s=e.moon??={rest:.82,exposed:0,index:0,phase:1};
 if(s.cast){
  const c=s.cast;advanceBossCast(e,c,dt);
  oathTick(e,c);
  if(c.t>=c.windup+c.active){
   s.cast=null;s.rest=c.rest;s.exposed=c.rest;e.intent='';e.state='chase';
   c.visuals.forEach(v=>v.stop());
  }
  return;
 }
 const phase=e.hp/e.maxHp>.70?1:e.hp/e.maxHp>.35?2:3;
 if(phase!==s.phase){
  e.phase=s.phase=phase;s.index=0;s.rest=Math.max(1.1,s.rest);
  g.fx.pillar(e.pos,'ice',g.low?22:42,5);g.fx.shockwave(e.pos,{r1:10,dur:.52,strength:.02});
  g.audio.play('ms_trial',e.pos,.65);
  g.ui.banner(phase===2?'月影夺剑':'罗兰 · 撤回命令',phase===2?'镜像落刀 · 两道刃痕':'空座终审 · 留意两拍落点');
 }
 s.rest=Math.max(0,s.rest-dt);s.exposed=Math.max(0,s.exposed-dt);
 if(s.rest>0){e.play('Idle_B');return;}
 if(dist>19||!canSee(e,e.pos,p.pos)){
  e.state='chase';e._walk(p.pos.x,p.pos.z,dt,e.T.speed);e.locomote('Running_A',e.T.speed);return;
 }
 const set=rotation[phase-1];beginOath(e,set[s.index++%set.length]);
}

function updateTwins(e,dt,dist){
 const g=e.game,p=g.player,twins=g.enemies.filter(a=>a.alive&&a.tag==='moon_twins');
 if(e.asleep){e.play('Idle_B');return;}
 const s=g.level.moonDuel??={rest:1.0,exposed:0,index:0,cast:null};
 if(twins[0]===e){
  s.rest=Math.max(0,s.rest-dt);s.exposed=Math.max(0,s.exposed-dt);
  if(s.cast){
   const c=s.cast;advanceBossCast(c.leader,c,dt);
   if(c.t>=c.windup){
    const {leader,lanes}=c;
    if(lanes?.length)volley(leader,c,lanes,twins.length===1?163:138,frost,.58);
    s.cast=null;s.rest=2.45;s.exposed=1.30;
   }
  }else if(!s.rest){
   const visible=a=>a.pos.distanceTo(p.pos)<19&&canSee(a,a.pos,p.pos);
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

export function moonPoise(e,amount){
 if(e.T.episode!==8||!e.alive||e.asleep)return;
 const isRoland=e.type==='oathroland',s=isRoland?e.moon:e.game.level.moonDuel,c=s?.cast;
 if(!c||(isRoland?c.kind!=='oath':c.leader===e)||c.t>=c.windup)return;
 c.poise+=amount;
 if(c.poise<1)return;
 const g=e.game;
 cancel(s);s.rest=s.exposed=2.55;
 for(const a of isRoland?[e]:g.enemies.filter(a=>a.alive&&a.tag==='moon_twins')){
  stopBossVoice(a);a.intent='破绽';a.play('Hit_A',{once:true,restart:true,fade:.07});
 }
 if(g.player.has?.('oathwrap')&&(g.player._oathWrapAt??0)<=g.time){
  g.player._oathWrapAt=g.time+12;g.player.gainRes(10);
 }
 g.audio.play('ms_break',e.pos,.91);g.fx.pillar(e.pos,'ice',22,3);
 g.ui.toast(isRoland?'誓阵被打断 · 罗兰露出破绽':'双子束线断裂 · 两人失衡');
}

export function moonDamage(e,n,opts,g){
 if(e.T.episode!==8)return n;
 const stage=e.tag==='moon_twins'?g.level.moonDuel:e.moon;
 if(e.T.boss&&!e.asleep)moonPoise(e,Math.min(.62,n/e.maxHp*(opts.ally?6:17)));
 let factor=stage?.exposed>0?1.23:e.T.boss?.92:1;
 const p=g.player;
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
