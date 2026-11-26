import * as T from 'three';
import { FINALE_STYLE } from './finale-data.js';

export function finaleProp(level,prop,x,z){
 const match=/^finale_(9|10|11|12)_(beacon|console)$/.exec(prop.prop);
 if(!match)return;
 const style=FINALE_STYLE[match[1]],beacon=match[2]==='beacon';
 level.torches.push({x,y:beacon?2.36:1.55,z,color:new T.Color(beacon?style.warm:style.glow),
  power:beacon?72:48,seed:(x*.23+z*.19)%13});
}

export function finaleScenery(level){
 const style=FINALE_STYLE[level.spec.episode];
 if(!style)return;
 const g=level.game;
 let time=0;
 level.anim.push(dt=>{
  time+=dt;
  if(time<(g.low?.65:.32)||!g.player||g.cinematic)return true;
  time=0;
  const at=g.player.pos.clone().setY(2.6);
  g.particles.emit({pos:at,count:g.low?1:3,radius:17,speed:[.06,.53],up:.16,life:[1.75,3.8],
   size:[.022,.065],c0:style.trace,c1:[.19,.11,.13],tex:'glint',alpha:.53});
  if(!g.low)g.smoke.emit({pos:at.clone().setY(.24),count:1,radius:15,speed:[.14,.53],up:.08,flat:true,
   life:[3.5,6],size:[2.6,5.8],c0:style.trace.map(n=>n*.16),c1:[.1,.06,.09],alpha:.20});
  return true;
 });
}

export function finaleVerdict(game,sealed){
 const at=game.level.center(game.level.spec.arena,10);
 const color=sealed?[.76,2.4,1.16]:[3,1.62,.64];
 game.audio.play(sealed?'fa_12_sealed':'fa_12_released',at,.95);
 game.fx?.glyph?.(at,{tex:'magic2',color,r:12,dur:2.85,spin:sealed?.56:-.55});
 game.fx?.shockwave?.(at,{r1:30,dur:1.55,strength:.035});
 for(let i=0;i<3;i++){
  game.after?.(i*.25,()=>{
   game.fx.ring(at,{color,r0:3+i*2,r1:21+i*3,dur:1.32,opacity:.82});
   game.particles.emit({pos:at.clone().setY(.8),count:game.low?10:25,radius:10,speed:[1.3,5.6],up:4.7,
    life:[1,2.9],size:[.05,.21],c0:color,c1:[.14,.19,.25],alpha:.86,tex:'glint'});
  });
 }
}
