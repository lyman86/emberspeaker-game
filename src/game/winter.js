import {bossSound,stopBossVoice} from './boss-sounds.js';
import * as T from 'three';
import {advanceBossCast,aimBossCast,bossAttack,bossHasSight,BOSS_RUSH_ANGLE,lockBossRush,releaseBossRush} from './combat.js';
import {inLane,inSector} from './stag.js';
import {harborTelegraph} from './harbor-vfx.js';
import {iceBurst,winterCastFx} from './winter-vfx.js';
const V=(x=0,z=0)=>new T.Vector3(x,0,z),targets=e=>[e.game.player,...e.game.allies??[]].filter(a=>a.alive);
export function winterMitigation(g,a){return(g.story.sixth?.ward?.8:1)*(a.has?.('warmmantle')?.8:1);}
function hit(e,a,damage,kind='heavy',cold=false,guardBreak=false){const g=e.game;if(g.cinematic||!a.alive||a.invuln>0||a.buffs?.divineWings)return;const power=e.type==='winterabbess'?[1.12,1.18,1.24][(e.winter?.cast?.phase??e.winter?.phase??1)-1]:1,scale=power*(cold?winterMitigation(g,a):1),before=a.hp;a.hurt(damage*scale*(a===g.player?1:.6),e.pos,{...bossAttack(e,kind,guardBreak),scale});if(cold&&a===g.player&&a.hp<before){a.chillStacks=Math.min(3,(a.chillUntil>g.time?a.chillStacks??0:0)+1);a.chillUntil=g.time+5;}}
export function winterPoise(e,value){const s=e.winter,c=s?.cast;if(c?.kind!=='requiem'||c.t>=c.windup)return;s.poise=(s.poise??0)+value;if(s.poise<1)return;for(const w of c.warnings)w.stop();c.warningAudio?.stop?.();stopBossVoice(e);s.cast=null;s.reel=.76;s.rest=3.5;s.exposed=3.5;s.poise=0;e.intent='安魂曲中断 · 破绽伤害 +25%';e.play('Hit_A',{once:true,restart:true});iceBurst(e.game,e.pos,4);e.game.audio.play(e.type==='winterabbess'?'wa_interrupt':'w_crack',e.pos,.9);e.game.ui.toast('安魂曲已打断 · 趁机反击');if(e.game.player.has?.('requiemgrip')&&(e.game.player._requiemAt??0)<=e.game.time){e.game.player._requiemAt=e.game.time+8;e.game.player.gainRes(18);}}
export function winterDamage(e,amount,opts,g){if(e.T.episode!==6)return amount;let m=1;const pal=opts.pal??'steel';if(pal==='fire')m*=1.15;if(pal==='ice')m*=.85;const c=e.winter?.cast;if(e.type==='winterabbess'){if(c?.kind==='requiem'&&c.t<c.windup&&!opts.quiet&&!opts.ally)winterPoise(e,amount/(e.maxHp*.012));m*=e.winter?.exposed>0?1.25:.9;}else if(e.winter?.exposed>0)m*=1.25;if(g.player.has?.('thawseal')&&e.winter?.exposed>0)m*=1.12;return Math.max(1,Math.round(amount*m));}
const ABBESS_CAST={cleave:'sanctumCleave',lances:'sanctumLances',requiem:'sanctumRequiem',procession:'sanctumProcession',whiteout:'sanctumWhiteout',mist:'sanctumMist'};
function start(e,kind){
 const g=e.game,s=e.winter,origin=e.pos.clone(),dir=g.player.pos.clone().sub(origin).setY(0).normalize();if(!dir.lengthSq())dir.set(0,0,1);
 const c={kind,origin,dir,t:0,phase:s.phase,windup:{cleave:1.04,lances:1.43,requiem:2.10,procession:1.5,whiteout:2.4,mist:1.52,charge:1.19}[kind],active:{cleave:.3,lances:.45,requiem:3.2,procession:.6,whiteout:5.2,mist:1.03,charge:.5}[kind],recover:kind==='whiteout'?1.24:1.02,warnings:[],hit:new Set(),tick:0,radius:kind==='requiem'?14:kind==='cleave'?6.2:8.5,angle:BOSS_RUSH_ANGLE,inner:4.5,width:kind==='charge'?5:3.4,length:kind==='charge'?16:26};
 const mark=(duration)=>{
  const warn=o=>{if(duration>0)c.warnings.push(harborTelegraph(g,{...o,duration}));};
  if(kind==='cleave'){
   lockBossRush(e,c,duration);
   warn({kind,origin:c.landing,dir,radius:c.radius,angle:c.angle});
  }else if(kind==='mist'){
   c.width=5.6;
   c.mistDepth=3.8;
   const cap=origin.clone().addScaledVector(dir,21);
   c.length=origin.distanceTo(g.level.displacement(origin,cap,.45));
   if(c.length<.1)return;
   warn({kind:'charge',origin,dir,width:c.width,length:c.length});
  }
  else if(kind==='lances'){const side=V(dir.z,-dir.x);c.lanes=[-7,0,7].map(n=>({origin:origin.clone().addScaledVector(side,n),dir:dir.clone(),length:c.length}));for(const l of c.lanes)warn({kind:'charge',...l,width:c.width});}
  else if(kind==='procession'){c.lanes=Array.from({length:6},(_,i)=>{const a=Math.atan2(dir.x,dir.z)+i*Math.PI/3;return {origin,dir:V(Math.sin(a),Math.cos(a)),length:c.length};});for(const l of c.lanes)warn({kind:'charge',...l,width:c.width});}
  else if(kind==='whiteout'){c.safeRadius=5.5;c.refuges=[-10,10].map(x=>{const p=g.level.nearestFree(e.home.x+x,e.home.z+9,1);return p?V(p.x,p.z):origin.clone().add(V(x,9));});warn({kind:'disc',origin,radius:30,holes:c.refuges.map(p=>({x:p.x-origin.x,z:p.z-origin.z,r:c.safeRadius}))});e.intent='白夜葬雪 · 落雪前进入暖金避风圈';}
  else{
   if(kind==='charge'){
    c.end=g.level.displacement(origin,origin.clone().addScaledVector(dir,16),e.radius);
    c.length=origin.distanceTo(c.end);
   }
   if(kind!=='charge'||c.length>.1)warn({kind:kind==='charge'?'charge':'disc',origin,dir,radius:c.radius,width:c.width,length:c.length,holes:kind==='requiem'?[{r:c.inner}]:[]});if(kind==='requiem'&&duration>0)g.fx.glyph(origin,{tex:'magic2',color:[1.3,.9,.4],r:c.inner,dur:c.windup+c.active,spin:0});}
 };
 if(['mist','lances','procession','charge'].includes(kind))mark(0);
 aimBossCast(c,{cleave:.66,lances:.81,requiem:c.windup,procession:.9,whiteout:c.windup,mist:.91,charge:.83}[kind],mark);
 s.cast=c;s.poise=0;e.facing=Math.atan2(dir.x,dir.z);const animation=e.type==='winterabbess'?ABBESS_CAST[kind]:kind==='cleave'||kind==='charge'?'attack':'Spellcast_Raise';
 e.playTimed?.(animation,c.windup,{restart:true});winterCastFx(g,e,c);const warningAudio=bossSound(e,kind,false,kind==='requiem'||kind==='whiteout'?'w_chant':'w_ice');
 if(e.type==='winterabbess')c.warningAudio=warningAudio;
 e.intent={cleave:(e.type==='frostgiant'?'霜足扑击':'追身挥镰')+' · 破盾 · 落点锁定后横闪',lances:'三重冰枪 · 离开红色直线',requiem:'安魂曲 · 近身避外圈 / 控制打断',procession:'六芒送葬 · 站入冰枪之间',whiteout:'白夜葬雪 · 进入暖金避风圈',mist:'黑雾侵袭 · 横移离开雾道',charge:'霜足冲撞 · 横移离开直线'}[kind];
}
function chief(e,dt){
 const g=e.game;if(e.asleep||g.cinematic||!g.player.alive)return true;const s=e.winter??={phase:1,index:0,rest:1.3,exposed:0,poise:0};s.exposed=Math.max(0,s.exposed-dt);const phase=e.type==='winterabbess'?(e.hp/e.maxHp>.65?1:e.hp/e.maxHp>.3?2:3):1;
 if(phase>s.phase){s.phase=phase;g.ui.toast(phase===2?'唱诗厅结霜 · 黑雾开始躁动':'冬死誓约 · 暴雪加剧');s.oathPending=true;iceBurst(g,e.pos,5);const alive=g.enemies.filter(a=>a.alive&&a.tag==='summon').length;for(let i=alive;i<2;i++){const p=g.level.nearestFree(e.home.x+(i?9:-9),e.home.z+8,.8);if(p)g.spawnEnemy('frostthrall',p.x,p.z,{tag:'summon',level:e.level});}}e.phase=s.phase;
 const c=s.cast;if(c){advanceBossCast(e,c,dt);if(c.t<c.windup)return true;const t=c.t-c.windup;if(!c.fired){c.fired=true;releaseBossRush(e,c);c.warningAudio?.stop?.();c.warningAudio=null;c.warnings.forEach(w=>w.stop());bossSound(e,c.kind,true,'w_crack');g.gfx.addShake(.25);if(['cleave','charge'].includes(c.kind))iceBurst(g,c.origin.clone().addScaledVector(c.dir,4),c.radius*.7);}
  if(c.kind==='charge'&&!c.recovering){
   const dest=c.origin.clone().lerp(c.end,Math.min(1,t/c.active));
   e.pos.copy(g.level.displacement(e.pos,dest,e.radius));
  }
  if(c.kind==='mist'&&!c.recovering)advanceMist(e,c,t);
  if(c.kind!=='mist'&&t<=c.active){if(['requiem','whiteout'].includes(c.kind)){c.tick-=dt;if(c.tick<=0){c.tick=.95;for(const a of targets(e)){const d=a.pos.distanceTo(c.origin),inside=c.kind==='requiem'?d>c.inner+a.radius&&d<c.radius+a.radius:d<30&&!c.refuges.some(p=>a.pos.distanceTo(p)<=c.safeRadius);if(inside)hit(e,a,70,'hazard',true);}}}
   else for(const a of targets(e))if(!c.hit.has(a)){const inside=c.kind==='cleave'?inSector(c.origin,c.dir,a.pos,c.radius,c.angle):c.kind==='charge'?inLane(c.origin,c.dir,a.pos,Math.min(1,t/c.active)*c.length+e.radius,c.width):c.lanes.some(l=>inLane(l.origin,l.dir,a.pos,l.length,c.width));if(inside&&bossHasSight(e,c.origin,a.pos)){hit(e,a,e.type==='frostgiant'?130:170,'heavy',true,c.kind==='cleave');c.hit.add(a);}}}
  if(t>=c.active&&!c.recovering){c.recovering=true;s.exposed=Math.max(s.exposed,c.recover);e.intent='寒誓破绽 · 反击伤害 +25%';e.play('Idle_B');}if(t>=c.active+c.recover){s.cast=null;s.rest=s.phase===3?.30:.50;}return true;
 }
 if(s.oathPending){s.oathPending=false;g.audio.play('wa_oath',e.pos,.76);}
 s.rest-=dt;
 if(s.reel>0){s.reel-=dt;return true;}
 const distance=g.player.pos.distanceTo(e.pos);
 if(distance>(s.rest>0?8:e.type==='frostgiant'?15:25)||!bossHasSight(e,e.pos,g.player.pos)){approach(e,dt);return true;}
 if(s.rest>0){e.face(g.player.pos.x,g.player.pos.z);e.play('Idle_B');return true;}
 const rotation=e.type==='frostgiant'?['cleave','charge','cleave']:s.phase===1?['cleave','lances','requiem']:s.phase===2?['procession','requiem','whiteout','mist','lances','cleave']:['whiteout','lances','mist','requiem','procession','cleave'];start(e,rotation[s.index++%rotation.length]);return true;
}
function advanceMist(e,c,t){
 const previous=c.mistFront??0;
 c.mistFront=c.length*Math.min(1,t/c.active);
 const tail=Math.max(0,previous-c.mistDepth);
 const band=c.origin.clone().addScaledVector(c.dir,tail);
 for(const a of targets(e)){
  if(c.hit.has(a)||!inLane(band,c.dir,a.pos,c.mistFront-tail,c.width))continue;
  if(!e.game.level.clear(c.origin.x,c.origin.z,a.pos.x,a.pos.z,.18))continue;
  hit(e,a,154,'projectile');
  c.hit.add(a);
 }
}
function approach(e,dt){
 const {x,z}=e.game.player.pos;
 const beforeX=e.pos.x,beforeZ=e.pos.z;
 e._walk(x,z,dt,e.T.speed);
 if(e.type!=='winterabbess'){e.locomote('Running_A',e.T.speed);return;}
 const speed=Math.hypot(e.pos.x-beforeX,e.pos.z-beforeZ)/dt;
 if(speed>.10)e.locomote('Running_A',speed,{min:.08});
 else e.play('Idle_B',{fade:.18});
}

export function abbessFootfall(e,before){
 const end=e.current.time,half=e.duration('Running_A')/2;
 // Blender plants the right boot at the loop boundary and the left boot at its midpoint.
 if(end>=before && !(before<half && end>=half))return;
 const foot=e.bone(end<before?'footR':'footL');
 const position=foot?.getWorldPosition(V())??e.pos;
 e.game.audio.play('wa_step',position,.63);
}

export function winterUpdate(e,dt,dist){
 if(e.T.episode!==6)return false;const g=e.game;if(e.asleep||g.cinematic||!g.player.alive)return true;if(e.T.boss)return chief(e,dt);
 if(e.frozen>0||e.stagger>0){if(e.winterMinor){e.winterMinor.warning?.stop();e.winterMinor=null;e.winterCd=4;}return false;}
 e.winterCd=(e.winterCd??3)-dt;const c=e.winterMinor;if(c){c.t+=dt;if(c.t<c.windup)return true;c.warning?.stop();e.winterMinor=null;e.state='chase';e.cd=Math.max(e.cd??0,.6);e.play('Idle');e.winterCd=e.type==='frostmonk'?9:7;if(e.type==='snowyeti'){iceBurst(g,c.at,3.8);g.fx.ring(c.at,{color:[.9,1.3,1.6],r0:.4,r1:4.2,dur:.55});g.audio.play('w_snow',c.at,.8);for(const a of targets(e))if(a.pos.distanceTo(c.at)<3.8)hit(e,a,112,'projectile',true);}else if(e.type==='frostmonk'){if(c.ally?.alive){c.ally.hp=Math.min(c.ally.maxHp,c.ally.hp+c.ally.maxHp*.08);g.fx.pillar(c.ally.pos,'ice',8,3);}}else if(e.type==='snowraider'){e.pos.copy(g.level.displacement(e.pos,c.at,e.radius));iceBurst(g,e.pos,2);for(const a of targets(e))if(a.pos.distanceTo(e.pos)<3)hit(e,a,86,'projectile',true);}else{iceBurst(g,c.at,3);for(const a of targets(e))if(a.pos.distanceTo(c.at)<3)hit(e,a,88,'projectile',true);}return true;}
 if(e.state!=='attack'&&e.winterCd<=0&&dist<23&&g.level.clear(e.pos.x,e.pos.z,g.player.pos.x,g.player.pos.z,.2)){
  if(e.type==='snowyeti'&&dist<9){const dir=g.player.pos.clone().sub(e.pos).setY(0).normalize(),at=e.pos.clone().addScaledVector(dir,2.2),windup=1.05;e.winterMinor={at,t:0,windup,warning:harborTelegraph(g,{kind:'disc',origin:at,radius:3.8,duration:windup})};e.face?.(g.player.pos.x,g.player.pos.z);e.playTimed?.('leap',windup,{restart:true});e.intent='裂霜扑地 · 离开前方雪圈';g.audio.play('w_yeti',e.pos,.6);return true;}
  if(e.type==='frostmonk'){const ally=g.enemies.filter(a=>a!==e&&a.alive&&!a.T.boss&&a.hp<a.maxHp*.8&&a.pos.distanceTo(e.pos)<12).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];if(ally){e.winterMinor={ally,t:0,windup:2};e.playTimed?.('Spellcast_Raise',2,{restart:true});g.fx.glyph(e.pos,{tex:'magic2',color:[.3,.8,1.3],r:2,dur:2});e.intent='霜祷治疗 · 控制可中断';return true;}}
  if(e.type==='icemaiden'||e.type==='snowraider'&&dist>4&&dist<12){const at=g.player.pos.clone();if(e.type==='snowraider'){const d=at.clone().sub(e.pos);if(d.length()>7)at.copy(e.pos).addScaledVector(d,7/d.length());}const windup=e.type==='snowraider'?.9:1.2;e.winterMinor={at,t:0,windup,warning:harborTelegraph(g,{kind:'disc',origin:at,radius:3,duration:windup})};e.playTimed?.('attack',windup,{restart:true});return true;}
 }
 return false;
}
export function winterDeath(g,e){e.winter?.cast?.warningAudio?.stop?.();if(e.type!=='frostthrall'||e.tag==='summon')return;const at=e.pos.clone();g.fx.telegraph(at,2.5,1,[1.2,.3,.2]);g.after(1,()=>{iceBurst(g,at,2.5);if(g.player.alive&&!g.cinematic&&g.player.pos.distanceTo(at)<2.5)g.player.hurt(35,at);});}
export function updateWinterWeather(g,dt){
 if(g.level.id!=='frostpass'||g.cinematic||!g.player.alive||g.run?.mode==='boss')return;const s=g.level.winterWeather??={t:0,tick:0,warned:false};s.t=(s.t+dt)%30;if(s.t<18)s.warned=false;if(s.t>=18&&!s.warned){s.warned=true;g.ui.toast('山口暴雪将至 · 靠近已点亮的火盆');}
 const p=g.player,warm=g.level.warmth?.some(f=>f.active&&Math.hypot(f.x-p.pos.x,f.z-p.pos.z)<f.r);if(warm){p.chillUntil=0;p.chillStacks=0;}
 if(s.t>=21&&s.t<25){s.tick-=dt;if(s.tick<=0){s.tick=1;g.audio.play('w_wind',p.pos,.35);if(!warm){const before=p.hp;p.hurt(28*winterMitigation(g,p),p.pos);if(p.hp<before){p.chillStacks=Math.min(3,(p.chillUntil>g.time?p.chillStacks??0:0)+1);p.chillUntil=g.time+5;}}}}else s.tick=0;
}
