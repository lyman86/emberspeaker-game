/** Readable, avoidable boss attacks remain relevant as gear improves. Armour and
 * overlevelling still help; ordinary monsters retain their authored damage. */
export function incomingDamage(damage,p,attack){
 if(!attack?.kind)return damage*(1-p.dr);
 const {fraction,armour}={heavy:{fraction:.35,armour:.65},hazard:{fraction:.085,armour:.8},projectile:{fraction:.085,armour:1}}[attack.kind];
 const level=Math.max(.35,Math.min(1,((attack.level??p.level)+3)/(p.level+3)));
 const erosion=attack.erosion&&p.saltExposureUntil>p.game.time?1+.18*(p.saltExposure??0):1;
 const hazard=attack.kind==='hazard'?1-Math.min(18,p.stats?.hazardResist??0)/100:1;
 return hazard*Math.max(damage,p.maxHp*fraction*level*(attack.scale??1))*(attack.power??1)*(1-p.dr*armour)*erosion;
}
const BOSS_POWER={stag:1.20,ironking:1.18,saltqueen:1.16,angler:1.09,winterabbess:1.13,forgeking:1.17,oathroland:1.14,moontwin_l:1,moontwin_r:1,clockmaster:1.15,camilla:1.17,uriel:1.20,ashenking:1.27};
export function bossAttack(e,kind='heavy',guardBreak=false){
 if(!e.T.boss)return;
 if(!(e.T.episode>=2))return {kind,level:e.level};
 return {kind,level:e.level,power:(BOSS_POWER[e.type]??1.12)*(guardBreak?1.18:1),guardBreak};
}

// Lead-in follows the hero. Once the ground warning appears, its footprint stays fixed.
export function aimBossCast(c,warning,lock){
 c.lockAt=Math.max(0,c.windup-warning);
 if(c.lockAt===0)lock(c.windup);
 else c.lock=lock;
}

export function advanceBossCast(e,c,dt){
 c.t+=dt;
 if(!c.lock)return;
 const p=e.game.player.pos;
 const x=p.x-c.origin.x,z=p.z-c.origin.z;
 if(x*x+z*z>.01)c.dir.set(x,0,z).normalize();
 e.facing=Math.atan2(c.dir.x,c.dir.z);
 if(c.t<c.lockAt)return;
 const lock=c.lock;
 c.lock=null;
 lock(Math.max(.01,c.windup-c.t+dt));
}

export const BOSS_RUSH_ANGLE=Math.PI*.60;
const RUSH_TINTS={2:[1.75,2.4,.54],3:[2.45,1.74,1.08],5:[.50,2.32,2.7],6:[.94,1.8,2.65],7:[2.8,1.1,.4],8:[.63,1.39,2.55],9:[.86,2.35,2.8],10:[2.8,.56,1.06],11:[1.72,.76,2.9],12:[3,1.52,.49]};
export function lockBossRush(e,c,duration){
 const {player,level,fx}=e.game;
 const target=player.pos.clone().setY(0);
 const gap=Math.max(2.8,e.radius+player.radius+.45);
 const travel=Math.max(0,target.distanceTo(c.origin)-gap);
 c.landing=travel>.25?level.displacement(c.origin,c.origin.clone().addScaledVector(c.dir,travel),e.radius):c.origin.clone();
 if(c.origin.distanceToSquared(c.landing)>.06){
  const color=RUSH_TINTS[e.T.episode];
  fx.ring?.(c.landing,{color,r0:e.radius*1.27,r1:e.radius*1.30,dur:duration,opacity:.82});
 }
}

export function releaseBossRush(e,c){
 if(!c.landing)return;
 const {fx,audio}=e.game;
 if(c.origin.distanceToSquared(c.landing)>.06){
  const color=RUSH_TINTS[e.T.episode];
  c.rushed=true;
  fx.bolt?.(c.origin.clone().setY(1.15),c.landing.clone().setY(1.15),{color,dur:.16,width:.16,branches:1});
  fx.ring?.(c.landing,{color,r0:.4,r1:e.radius*1.7,dur:.26,opacity:.9});
  audio.play('e_blink',c.landing,.63);
  e.pos.copy(c.landing);
  c.origin.copy(c.landing);
  if(e.root)e.root.rotation.y=e.facing=Math.atan2(c.dir.x,c.dir.z);
 }
}

export const bossHasSight=(e,from,to)=>e.game.level.clear?.(from.x,from.z,to.x,to.z,.18)??true;
export const damageGrowth=raw=>raw<=8?raw:8+6*Math.log1p((raw-8)/6);
export const POTION_COOLDOWN=10;

export const recoveryFactor=p=>Math.min(p.chillUntil>p.game.time?1-.1*(p.chillStacks??0):1,p.drenchedUntil>p.game.time?1-.12*(p.drenched??0):1,p.plagueUntil>p.game.time?1-.12*(p.plagueStacks??0):1,p.woundUntil>p.game.time?.65:1,p.saltExposureUntil>p.game.time?1-.18*(p.saltExposure??0):1,p.guardBreakUntil>p.game.time?.45:1);
