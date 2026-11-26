import * as T from 'three';
import { aimBossCast, advanceBossCast, bossHasSight, bossAttack, lockBossRush, releaseBossRush } from './combat.js';
import { bossTell, stopBossVoice } from './boss-sounds.js';
import { moonTrace, moonSweep } from './moon-vfx.js';
import { FINALE_MOVES, FINALE_STYLE } from './finale-data.js';
import { FINALE_CASTS, planFinaleBoss, tickFinaleBossCast } from './finale-bosses.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const wardColor=[.72,2.65,1.36];
const specs={
 rush:[1.34,.76,1.38,'追身重斩 · 锁定后横移'],
 bars:[1.53,1.37,1.30,'错列断线 · 留在未发光的窄道'],
 burst:[1.55,1.13,1.32,'三处回响 · 离开锁定圆圈'],
};
const schedules={
 copperblade:[['rush','bars']],
 bloodduke:[['rush','burst']],
 voidjudge:[['bars','burst','rush']],
 echo_warden:[['burst']],echo_stag:[['rush','burst']],echo_iron:[['rush','bars']],
 echo_tide:[['bars','burst']],echo_forge:[['rush','burst']],echo_clock:[['bars','rush']],echo_unknown:[['burst','rush','bars']],
};
const shell=([windup,warning,recover,label])=>({windup,warning,recover,label,t:0,poise:0,markers:[]});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const pointOn=(p,origin,dir)=> (p.x-origin.x)*dir.x+(p.z-origin.z)*dir.z;
export const finaleInLane=(p,l)=>{
 const down=pointOn(p,l.origin,l.dir),across=(p.x-l.origin.x)*l.dir.z-(p.z-l.origin.z)*l.dir.x;
 return down>=0&&down<=l.length&&Math.abs(across)<=l.width*.5;
};
const rushAngle=Math.PI*.49;
function inFan(p,origin,dir,r,angle){
 const d=distance(p,origin);
 return d<=r&&(d<.05||pointOn(p,origin,dir)>=Math.cos(angle)*d);
}
function finaleLanes(lv,axis,side){
 return [-20,-10,0,10,20].map(x=>({origin:lv.center(axis+(x+side)/4,8),dir:V(0,0,1),length:48,width:4.35}));
}

function style(e){return FINALE_STYLE[e.T.episode];}
function warn(e,c,shape,seconds,phase=0){
 c.markers.push(moonTrace(e.game,{...shape,seconds,color:shape.color??style(e).trace,phase}));
}
function tell(e,kind){
 const g=e.game,key='fa_'+e.T.episode+'_notice';
 g.audio.play(key,e.pos,.56);
 if(e.T.boss)bossTell(e,kind,null,.84);
}

function lock(e,c,seconds){
 const {game:g}=e,p=g.player,lv=g.level;
 if(c.kind==='rush'){
  lockBossRush(e,c,seconds);
  warn(e,c,{origin:c.landing,dir:c.dir,width:c.r,mode:2,angle:rushAngle},seconds);
 }else if(c.kind==='bars'){
  const axis=lv.spec.arena;
  const lanes=axis==null?
   [-4.8,0,4.8].map(offset=>({origin:e.pos.clone().addScaledVector(V(c.dir.z,0,-c.dir.x),offset),dir:c.dir,length:22,width:2.65})):
   finaleLanes(lv,axis,c.side);
  c.lanes=lanes;
  for(const lane of lanes)warn(e,c,lane,seconds);
 }else if(c.kind==='burst'){
  const at=p.pos.clone().setY(0),perp=V(c.dir.z,0,-c.dir.x);
  c.circles=[at,at.clone().addScaledVector(perp,-6.6),at.clone().addScaledVector(perp,6.6)]
    .filter(pos=>lv.isFloor(lv.cellOf(pos.x),lv.cellOf(pos.z)));
  for(const origin of c.circles)warn(e,c,{origin,width:3.4,mode:1},seconds);
 }
}

function begin(e,kind,state){
 const g=e.game,p=g.player,c=shell(specs[kind]);
 c.kind=kind;c.origin=e.pos.clone().setY(0);c.side=state.index%2?0:4.8;
 c.dir=p.pos.clone().sub(c.origin).setY(0).normalize();
 if(!c.dir.lengthSq())c.dir.set(0,0,1);
 c.r=e.T.echo?4.7:5.45;
 state.cast=c;e.intent=c.label;e.poise=0;e.state='attack';
 e.face(p.pos.x,p.pos.z);
 e.playTimed(kind==='rush'?'finaleSlash':'finaleCast',c.windup);
 tell(e,kind);
 aimBossCast(c,c.warning,seconds=>lock(e,c,seconds));
}

function beginKeeper(e,kind,state){
 const {game:g}=e,[windup,extra,recover,label,clip]=FINALE_CASTS[kind];
 const origin=e.pos.clone().setY(0),dir=g.player.pos.clone().sub(origin).setY(0).normalize();
 if(!dir.lengthSq())dir.set(0,0,1);
 const c={kind,windup,recover,origin,dir,t:0,poise:0,markers:[],events:[],motions:[],end:windup+extra};
 state.cast=c;e.intent=label;e.poise=0;e.state='attack';
 e.face(g.player.pos.x,g.player.pos.z);
 e.playTimed(clip,windup);
 tell(e,kind);
 const amount=(e.T.dmg[0]+e.T.dmg[1])*.5;
 planFinaleBoss(e,c,(at,power,shape,heavy,breaks)=>impact(e,at,amount*power,shape,heavy,breaks,power));
 c.events.sort((a,b)=>a.seconds-b.seconds);
}

function impact(e,at,amount,shape,heavy,breaks=false,power=1){
 const {game:g}=e;
 const attack=e.T.boss?bossAttack(e,heavy?'heavy':'hazard',breaks):undefined;
 if(attack)attack.scale=(e.T.echo?.66:e.type==='ashenking'?1.04:.88)*power;
 if(g.cinematic)return;
 for(const target of [g.player,...(g.allies??[])]){
  if(target.alive&&shape(target.pos,target))target.hurt(amount*(g.player===target?1:.58),at,attack);
 }
}

function flare(g,at,s,r,accent=.9){
 g.fx.explode(at,r,s.pal,accent);
 g.fx.ring(at,{color:s.trace,r0:.3,r1:r*1.20,dur:.58,opacity:.84});
 g.particles.emit({pos:at,count:g.low?9:30,radius:r*.5,speed:[2.0,9],up:3.7,life:[.28,.76],
  size:[.065,.24],c0:s.trace,c1:[.22,.15,.24],tex:'glint',gravity:8});
}

function resolve(e,c){
 const {game:g}=e,s=style(e),at=e.pos.clone(),amount=(e.T.dmg[0]+e.T.dmg[1])*.5;
 g.audio.play('fa_'+e.T.episode+'_release',at,.72);
 g.gfx.addShake(.32);
 if(c.kind==='rush'){
  releaseBossRush(e,c);
  flare(g,e.pos,s,c.r,.8);
  impact(e,e.pos,amount,p=>inFan(p,c.origin,c.dir,c.r,rushAngle)&&bossHasSight(e,c.origin,p),true,!e.T.echo);
 }else if(c.kind==='bars'){
  for(const lane of c.lanes)moonSweep(g,lane,s.trace,.38);
  impact(e,at,amount*.80,p=>c.lanes.some(l=>finaleInLane(p,l)),true);
 }else if(c.kind==='burst'){
  for(const origin of c.circles)flare(g,origin,s,3.4,.7);
  impact(e,at,amount*.95,p=>c.circles.some(q=>distance(p,q)<=3.4),true);
 }
}

function stopMarkers(c){for(const marker of c?.markers??[])marker?.stop();}
function dismissGuards(guards){for(const guard of guards??[])if(guard.alive){guard.alive=false;guard.t=9;}}

export function clearFinaleCast(e){
 stopMarkers(e.finale?.cast);
 dismissGuards(e.finale?.guards);
 stopBossVoice(e);
 e.finale=null;e.intent='';e.poise=0;
}
export function finalePoise(e,amount){
 const state=e.finale,c=state?.cast;
 if(!c?.interruptible)return;
 c.poise+=amount;e.poise=Math.min(1,c.poise);
 if(c.poise<1)return;
 stopMarkers(c);
 stopBossVoice(e);
 state.cast=null;state.rest=2.55;state.exposed=true;
 e.intent='已打断 · 趁破绽攻击';e.poise=0;
 e.play('Hit_A',{once:true,restart:true});
 e.game.audio.play('fa_'+e.T.episode+'_break',e.pos,.85);
 e.game.fx.ring(e.pos,{color:wardColor,r1:6,dur:.48});
}
export function finaleDamage(e,damage,opts){
 if((e.T.episode??0)<9)return damage;
 if(e.T.art==='ward'&&opts.from&&inFan(opts.from,e.pos,V(Math.sin(e.facing),0,Math.cos(e.facing)),99,Math.PI*.34)){
  return Math.round(damage*(opts.stun?1:.74));
 }
 if(!e.T.boss)return damage;
 const s=e.finale,guard=s?.cast?.guard;
 const attacker=opts.ally?opts.from:e.game.player.pos;
 if(guard&&attacker&&inFan(attacker,guard.origin,guard.dir,Infinity,guard.angle))damage*=.40;
 if(s?.guards?.some(guard=>guard.alive))damage*=.54;
 if(!opts.ally)finalePoise(e,Math.min(.36,damage/(e.maxHp*.028)));
 return Math.round(damage*(e.finale?.exposed?1.27:1));
}

function updateBoss(e,dt,dist){
 if(e.asleep)return true;
 const g=e.game,p=g.player;
 const s=e.finale??={index:0,sinceUltimate:0,rest:.64,exposed:false,guards:[],guardTime:0};
 if(s.guards.length){
  s.guardTime-=dt;
  if(s.guardTime<=0)dismissGuards(s.guards);
  s.guards=s.guards.filter(guard=>guard.alive);
 }
 const c=s.cast;
 if(c){
  if(c.events){
   c.t+=dt;tickFinaleBossCast(c,dt);
  }else{
   advanceBossCast(e,c,dt);
   if(!c.fired&&c.t>=c.windup){c.fired=true;resolve(e,c);}
  }
  if(c.t>=(c.end??c.windup)+.12){
   stopMarkers(c);s.cast=null;s.rest=c.recover;s.exposed=true;e.poise=0;e.intent='收势 · 反击窗口';e.play('Idle_B');
  }
  return true;
 }
 s.rest-=dt;
 const old=e.phase,deck=FINALE_MOVES[e.type];
 e.phase=!deck?1:e.hp/e.maxHp<=.35?3:e.hp/e.maxHp<=.70?2:1;
 if(old!==e.phase){
  s.rest=Math.max(.52,s.rest);g.fx.glyph(e.pos,{tex:'magic2',color:style(e).trace,r:6,dur:1.4,spin:.8});
  if(e.phase>old&&e.type==='ashenking')g.ui.banner(e.phase===2?'王庭近卫':'第七响','大招施放间隔缩短 · 注意王令');
 }
 if(s.rest<=0)s.exposed=false;
 if(s.rest<=0&&dist<29&&bossHasSight(e,e.pos,p.pos)){
  if(deck){
   if(s.sinceUltimate>=5-e.phase){
    s.sinceUltimate=0;beginKeeper(e,deck[4],s);
   }else{
    const kind=deck[s.index++%4];s.sinceUltimate++;
    if(kind==='royal_guard'){dismissGuards(s.guards);s.guards=[];s.guardTime=16;}
    beginKeeper(e,kind,s);
   }
  }else{
   const cycle=schedules[e.type][0];
   begin(e,cycle[s.index++%cycle.length],s);
  }
 }else if(!s.exposed&&dist>5.2){
  e.state='chase';e.intent='';e._walk(p.pos.x,p.pos.z,dt,e.T.speed);
  e.locomote('Running_A',e.T.speed);
 }else e.face(p.pos.x,p.pos.z);
 if(e.type==='ashenking'){
  s.ash=(s.ash??0)+dt;
  if(s.ash>(g.low?.48:.23)){
   s.ash=0;g.smoke.emit({pos:e.pos.clone().setY(2.7),count:g.low?1:3,radius:1.2,speed:[.35,.9],up:.6,life:[.58,1.35],size:[1,2.35],
    c0:[.24,.15,.20],c1:[.06,.035,.09],alpha:.44,tex:'smoke'});
  }
 }
 return true;
}

export function finaleUpdate(e,dt,dist){
 if((e.T.episode??0)<9)return false;
 if(e.T.boss)return updateBoss(e,dt,dist);
 const art=e.T.art;
 if((art!=='blade'&&art!=='crush')||dt<=0)return false;
 const {game:g}=e,p=g.player,styleDef=style(e);
 const s=e.finale??={rest:1.65};
 const c=s.cast;
 if(c){
  if(e.stagger>0){clearFinaleCast(e);e.state='chase';return false;}
  c.t+=dt;
  if(!c.fired&&c.t>=c.windup){
   c.fired=true;
   g.audio.play('fa_'+e.T.episode+'_release',c.origin,.38);
   if(art==='blade')e.pos.copy(g.level.displacement(e.pos,c.origin.clone().addScaledVector(c.dir,c.length*.70),e.radius));
   flare(g,e.pos,styleDef,art==='blade'?2.1:c.r,.28);
   impact(e,e.pos,e.T.dmg[0],q=>(art==='blade'?finaleInLane(q,c):distance(q,c.origin)<=c.r)&&bossHasSight(e,c.origin,q),false);
  }
  if(c.t>=c.windup+.45){s.cast=null;s.rest=4.6;e.state='chase';}
  return true;
 }
 s.rest-=dt;
 if(s.rest>0||dist>(art==='blade'?10:5.5)||e.stagger>0||!bossHasSight(e,e.pos,p.pos))return false;
 const origin=e.pos.clone(),dir=p.pos.clone().sub(origin).setY(0).normalize();
 s.cast={origin,dir,t:0,windup:.77,r:4.7,width:2.3,length:Math.min(11,dist+2),markers:[]};
 const a=s.cast;
 warn(e,a,art==='blade'?a:{origin,width:a.r,mode:1},a.windup);
 e.face(p.pos.x,p.pos.z);e.playTimed('attack',a.windup);e.state='attack';
 g.audio.play('fa_'+e.T.episode+'_notice',e.pos,.42);
 return true;
}
