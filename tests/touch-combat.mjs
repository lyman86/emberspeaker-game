import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { bindTouchAction, TouchControls } from '../src/game/touch.js';
import { Player } from '../src/game/player.js';
import { CLASSES } from '../src/game/classes.js';
import { SKILL } from '../src/game/skills.js';

{
  const button = Object.assign(new EventTarget(), {tagName:'BUTTON'});
  let uses = 0;
  bindTouchAction(button, () => uses++);
  const secondFinger = Object.assign(new Event('pointerdown', {cancelable:true}), {button:0, pointerId:4, isPrimary:false, pointerType:'touch'});
  button.dispatchEvent(secondFinger);
  assert(secondFinger.defaultPrevented);
  assert.equal(uses, 1, 'second finger activates without waiting for a click');
  button.dispatchEvent(Object.assign(new Event('click'), {detail:1, pointerType:'touch'}));
  assert.equal(uses, 1, 'the compatibility click cannot consume another potion');
  button.dispatchEvent(Object.assign(new Event('click'), {detail:0}));
  assert.equal(uses, 2, 'keyboard activation is preserved');
}

const noop = () => {};
const g = {
  time:0, enemies:[], allies:[], saves:0, save(){this.saves++;},
  fx:{pillar:noop,add(){}}, audio:{play:noop}, ui:{flashSkill:noop,number:noop,toast:noop},
  level:{move(pos,dx,dz){pos.x+=dx;pos.z+=dz;return true;},displacement:(_,to)=>to.clone()},
};
const p = Object.assign(Object.create(Player.prototype), {
  C:CLASSES.ranger, game:g, pos:new Vector3(), facing:0, cls:'ranger', alive:true, level:12,
  hp:50, maxHp:100, mp:70, maxMp:100, potions:{hp:2,mp:2}, invuln:0, lock:0, buffs:{},
  speed:6, atkSpeed:1, stepT:1, path:[], cds:{}, skillRanks:{test:1},
  stats:{regen:0,resRegen:0,cdr:0}, play:noop, playTimed:noop, locomote:noop, updateVisual:noop,
});
const aim = new Vector3(9,0,0);
let castAt;
const skill = {id:'test',slot:2,unlock:1,cost:15,cd:4,windup:.2,lock:.5,fire:(_,actor)=>{castAt=actor.pos.clone();}};
p.manualMove={x:0,z:1,strength:1};
assert(p.cast(skill, aim));
p.update(.1);
assert(p.pos.lengthSq()===0 && p.pending, 'a cast plants the hero during the windup');
assert.equal(p.facing, Math.PI/2, 'movement does not turn the cast away from its locked aim');
p.manualMove={x:-1,z:0,strength:1};
p.usePotion('hp');
assert.equal(p.hp,90);assert.equal(p.potions.hp,1);
p.update(.12);
assert(castAt?.lengthSq()===0 && p.pos.lengthSq()===0,'the cast fires from its planted point even after the joystick turns');
assert(p.lock>0);
p.usePotion('mp');assert.equal(p.potions.mp,2,'movement does not bypass the shared potion cooldown');
p.update(.31);p.update(.08);
assert(p.pos.x<0,'the existing joystick direction resumes after the skill animation lock');

SKILL.roll.fire(g,p,new Vector3(-8,0,0));
const duringRoll=p.pos.clone();
p.update(.1);
assert(p.pos.equals(duringRoll),'the roll controls its own trajectory while its animation runs');

p.lock=0;p.manualMove=null;p.cds.test=0;
assert(p.cast(skill,aim));
p.path=[{x:9,z:0}];
const at=p.pos.clone();p.update(.1);
assert(p.pos.equals(at),'desktop path movement retains the ordinary casting lock');

const distant={alive:true,pos:new Vector3(10,0,0),radius:1};
const touch=Object.assign(Object.create(TouchControls.prototype),{g:{player:{pos:new Vector3(),skills:[{melee:3.4}]}},stick:{x:0,z:1},enemy:()=>distant});
assert.equal(touch.aim(0).enemy,null,'a distant melee target cannot take over the held joystick');
touch.stick=null;
assert.equal(touch.aim(0).enemy,distant,'stationary melee can still run to its target');
console.log('Secondary pointer actions, duplicate click suppression, planted casting, automatic steering recovery, potions and dodge paths passed.');

{
  const skill=SKILL.heal, heals=[],timers=[];
  const game={...g,time:0,fx:{pillar:noop,column:noop,ground:noop},enemiesNear:()=>[],
    after(t,fn){timers.push({t,fn});}};
  const paladin=Object.assign(Object.create(Player.prototype),p,{
    game,C:CLASSES.paladin,pos:new Vector3(),level:30,mp:100,manualMove:null,path:[],pending:null,lock:0,cds:{},
    skills:[null,null,null,skill],skillRanks:{heal:5},stats:{...p.stats,cdr:20},heal:n=>heals.push(n),
  });
  const step=()=>{
    const dt=.05;
    game.time+=dt;
    for(let i=timers.length-1;i>=0;i--)if((timers[i].t-=dt)<=0)timers.splice(i,1)[0].fn();
    paladin.update(dt);
  };
  assert(paladin.castSlot(3,aim));
  assert.equal(paladin.cds.heal,paladin.skillCooldown(skill),'the first input starts the cooldown');
  for(let i=0;i<20;i++){
    assert.equal(paladin.castSlot(3,aim),false);
    step();
  }
  assert.equal(heals.length,1,'rapid inputs cannot cause or schedule a second rank-five release during cooldown');
  assert.equal(heals[0],paladin.maxHp*.35*1.75);
  while(paladin.cds.heal>0)step();
  assert.equal(heals.length,1,'a key pressed during cooldown is not buffered');
  assert(paladin.castSlot(3,aim),'a new press after cooldown can cast again');
  for(let i=0;i<20;i++)step();
  assert.equal(heals.length,2);
}
console.log('Rank-five skill releases once under rapid inputs and accepts a new cast only after cooldown.');
