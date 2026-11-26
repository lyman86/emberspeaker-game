import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import * as T from 'three';
import { FINALE_CHAPTERS,FINALE_LINES,FINALE_MOVES,finaleMoveCue,wakeFinale } from '../src/game/finale-data.js';
import { FinaleCampaign } from '../src/game/finale-campaign.js';
import { FINALE_SCENES } from '../src/game/finale-maps.js';
import { LEVELS } from '../src/game/maps.js';
import { ENEMY_TYPES } from '../src/game/enemy.js';
import { finaleUpdate,finaleDamage,finalePoise,clearFinaleCast } from '../src/game/finale-combat.js';
import { FINALE_CASTS } from '../src/game/finale-bosses.js';
import { PROFILES } from '../src/game/models.js';
import { challengeSetup,prepareChallengePlayer } from '../src/game/runs.js';
import { CLASSES } from '../src/game/classes.js';
import { CLASS_SKILLS } from '../src/game/skills.js';
import { Player } from '../src/game/player.js';
import { incomingDamage,bossAttack } from '../src/game/combat.js';
import { GameAudio } from '../src/core/audio.js';
import { BASES,LEGENDARIES,rollDrop } from '../src/game/items.js';
import { levelResources } from '../src/game/resources.js';

const noop=()=>{},center=(x,z)=>new T.Vector3(x*4+2,0,z*4+2);
const game={
 run:{mode:'story'},bossReady:true,inside:new Set(),time:0,markNpc:noop,checkpoint:new T.Vector3(),
 player:{pos:new T.Vector3(),gainXp:noop},ui:{setQuest:noop,banner:noop,toast:noop,say:async()=>{}},
 audio:{play:noop,setMood:noop},fx:{pillar:noop},save:noop,
 async loadLevel(id,{point}={}){
  assert(LEVELS[id],id);
  const spec=LEVELS[id](),d=spec.def;
  this.level={id,spec,def:d,center,clear:()=>true,interactions:d.triggers.filter(x=>x.manual).map(q=>({...q,pos:center(q.x,q.z)}))};
  this.npcs=d.npcs.map(q=>({...q,pos:center(q.x,q.z)}));
  this.enemies=d.spawns.filter(q=>!story.skipSpawn(q)).map(e=>({...e,name:e.type,alive:true,pos:center(e.x,e.z)}));
  this.player.pos.copy(center(...(point??[d.start.x,d.start.z])));
  this.inside.clear();
 },
};
const story=game.story=new FinaleCampaign(game);
story.stage='done';story.flags={ep8:{done:true,exitWitness:'west'},tongues:5};

async function finishScene(s,preferLast){
 const level=game.level;
 assert(!story.finaleAvailable(s.next[0]),'exit requires all current objectives');
 while(story.stepGroup(s)){
  const group=story.stepGroup(s);
  assert(story.guidance()?.label,'current objective has a guide point');
  for(const q of group[0].choice?[group[preferLast?group.length-1:0]]:group){
   if(q.enemy){
    const e=game.enemies.find(e=>e.tag===q.id);
    game.player.pos.copy(e.pos).add(new T.Vector3(0,0,7));
    await story.onTrigger(wakeFinale(q.enemy));assert(!e.asleep,q.id+' wakes in story mode');
    e.alive=false;story.onKill(e);
   }else{
    game.player.pos.copy(center(q.x,q.z));
    if(q.guard){
     await story.onTrigger(q.id);
     assert(!story.finale(s.episode).steps[q.id],q.id+' waits for patrol');
     for(const e of game.enemies)if(e.tag===q.guard)e.alive=false;
    }
    await story.onTrigger(q.id);
   }
  }
  story.flags=JSON.parse(JSON.stringify(story.flags));
  assert.equal(game.level,level,'finishing an objective cannot move the hero to a different level');
 }
 assert(story.finaleAvailable(s.next[0]));
}
for(const last of [false,true]){
 story.flags={ep8:{done:true,exitWitness:last?'east':'west'},tongues:5};
 await game.loadLevel('camp');
 assert(!story.finaleAvailable('crown_road'));
 await story.onTrigger('sky_road');
 for(const [id,s] of Object.entries(FINALE_SCENES)){
  assert.equal(game.level.id,id);
  await finishScene(s,last);
  await story.onTrigger(s.next[0]);
 }
 assert.equal(game.level.id,'camp');
 assert.equal(story.finale(12).ending,last?'release':'seal');
 assert.equal(story.flags.tongues,7);
 assert(story.finale(12).done);
}
for(const ch of FINALE_CHAPTERS){
 const bossRun=challengeSetup('boss',ch.id);
 game.run=bossRun;story.flags=bossRun.flags;
 await game.loadLevel(bossRun.map,{point:bossRun.point});
 game.bossReady=false;await story.onTrigger(wakeFinale(ch.boss));
 const e=game.enemies.find(e=>e.type===ch.boss);
 assert(e.asleep);game.bossReady=true;
 await story.onTrigger(wakeFinale(ch.boss));assert(!e.asleep);
 let wins=0;game.finishRun=()=>wins++;story.onKill(e);assert.equal(wins,1);
 assert(!story.finaleAvailable(FINALE_SCENES[bossRun.map].next[0]));
 const models=levelResources(LEVELS[ch.bossMap](),'mage').models;
 assert(models.includes('mx:'+ch.boss));
 for(const other of FINALE_CHAPTERS.filter(c=>c!==ch))assert(!models.includes('mx:'+other.boss));
 const loot=LEGENDARIES.filter(l=>l.episode===ch.id);
 assert(loot.length>=2&&loot.every(l=>BASES[l.base].minLevel===ch.level));
 const rng=Math.random;
 try{Math.random=()=>.49;const drop=rollDrop('mage',ch.bossLevel,2,ch.id,{apexEligible:true});assert(loot.some(l=>l.id===drop.legendary));}
 finally{Math.random=rng;}
}
console.log('Finale story: all 13 maps crossed, both chapter-10 paths and both saved endings, gates, postgame, challenge isolation and loot passed.');

const audioHashes=new Set(),allMoves=new Set();
for(const ch of FINALE_CHAPTERS){
 const a=new GameAudio(),files=[];
 a.ctx={};a.setMood=mood=>{a.mood=mood;};a._applyLoops=noop;
 a.loadOverrides=async()=>{a.manifest??=JSON.parse(fs.readFileSync('public/audio/manifest.json'));a.loops??={};a.pending??=new Map();};
 a._file=async file=>{files.push(file);assert(fs.statSync('public/audio/'+file).size>(file.startsWith('finale/')?20000:0));return {duration:3};};
 await a.prepare('finale_'+ch.id,ch.id,[{type:ch.boss}]);
 const deck=FINALE_MOVES[ch.boss],voiced=Object.keys(FINALE_LINES[ch.boss]);
 assert.equal(deck.length,5);
 assert.equal(voiced.length,2);assert(voiced.includes(deck[4]));
 for(const key of voiced)assert(a.overrides['bv_'+ch.boss+'_'+key]);
 for(const move of deck){
  assert(!allMoves.has(move));allMoves.add(move);
  const key=finaleMoveCue(ch.id,move);
  assert(a.overrides[key]);
  assert(PROFILES[ch.boss].map[FINALE_CASTS[move][4]]);
  const hash=createHash('sha256').update(fs.readFileSync('public/audio/finale/'+key+'.wav')).digest('hex');
  assert(!audioHashes.has(hash));audioHashes.add(hash);
 }
 if(ch.id===12)assert(levelResources(LEVELS.crownheart(),'mage').models.includes('mx:crownknight'));
 await a.prepare('finale_'+ch.id,ch.id,[{type:'minion'}]);
 assert(deck.every(move=>!a.overrides[finaleMoveCue(ch.id,move)]));
 assert(files.some(f=>f.endsWith('finale_'+ch.id+'.wav')));
 assert(files.filter(f=>f.startsWith('finale/bv_')).every(f=>f.includes(ch.boss)));
 await a.prepare('camp',1);assert(!Object.keys(a.overrides).some(k=>k.startsWith('fa_')||k.startsWith('bv_')));
}

for(const cls of Object.keys(CLASSES)){
 const p=Object.assign(Object.create(Player.prototype),{cls,C:CLASSES[cls],skills:CLASS_SKILLS[cls],buffs:{},game:{ui:{refreshStats:noop}},refreshGear:noop});
 prepareChallengePlayer(p,challengeSetup('boss',12));
 const info=bossAttack({type:'ashenking',level:30,T:ENEMY_TYPES.ashenking},'heavy',true);
 info.scale=1.04;
 const hit=incomingDamage(288,p,info);
 assert(hit>p.maxHp*.32&&hit<p.maxHp*.55,cls+' can survive missing one dodge but cannot stand in repeated hits');
}

function combat(ch,{index=0,sinceUltimate=0}={}){
 const hits=[],cues=[],spawns=[],effects=[];
 const spec=LEVELS[ch.bossMap](),axis=spec.arena,room=center(axis,14);
 const level={spec,center,clear:()=>true,isFloor:()=>true,cellOf:v=>Math.floor(v/4),displacement:(_,to)=>to.clone(),nearestFree:(x,z)=>({x,z}),
  move:(p,x,z)=>{p.x+=x;p.z+=z;}};
 const p={alive:true,hp:100000,maxHp:100000,radius:.6,invuln:0,pos:room.clone(),
  hurt(n,_,attack){hits.push([n,attack]);this.hp-=n;}};
 const g={time:0,player:p,allies:[],low:true,audio:{play:key=>cues.push(key),overrides:Object.fromEntries(
  Object.keys(FINALE_LINES[ch.boss]).map(kind=>['bv_'+ch.boss+'_'+kind,{bufs:[{duration:3}]}]))},
  assets:{character:()=>({root:new T.Group(),mats:[],clips:[],release:{},scale:1})},
  spawnEnemy(type,x,z,opts){const unit={type,x,z,opts,alive:true};spawns.push(unit);return unit;},
  level,gfx:{scene:new T.Scene(),addShake:noop},ui:{banner:noop},particles:{emit:noop},smoke:{emit:noop},
  fx:new Proxy({add(update,dispose){effects.push({update,dispose});}}, {get:(o,k)=>o[k]??noop}),
 };
 const type=ch.boss,Td=ENEMY_TYPES[type];
 const e={type,T:Td,game:g,phase:1,pos:room.clone().add(new T.Vector3(0,0,-10)),radius:1.5,scale:1.3,
  level:ch.bossLevel,asleep:false,maxHp:Td.hp,hp:Td.hp,face:noop,play:noop,playTimed:noop,locomote:noop,_walk:noop,
  finale:{index,sinceUltimate,rest:0,exposed:false,guards:[],guardTime:0},
 };
 function tick(seconds=.02,onStep=noop){
  const end=g.time+seconds;
  while(g.time<end-1e-8){
   const dt=Math.min(.02,end-g.time);
   g.time+=dt;onStep();
   finaleUpdate(e,dt,e.pos.distanceTo(p.pos));
   for(let i=effects.length-1;i>=0;i--)if(!effects[i].update(dt)){effects[i].dispose?.();effects.splice(i,1);}
  }
 }
 return {g,p,e,room,spawns,hits,cues,tick};
}

for(const ch of FINALE_CHAPTERS){
 const w=combat(ch),deck=FINALE_MOVES[ch.boss],casts=[];
 let last;
 w.tick(58,()=>{
  // Re-enter range between casts while leaving each telegraph's target intact.
  if(!w.e.finale.cast){
   w.e.pos.copy(w.room).add(new T.Vector3(0,0,-10));
   w.p.pos.copy(w.room);
  }
  const current=w.e.finale.cast;
  if(current&&current!==last)casts.push(current.kind);
  last=current;
 });
 assert.deepEqual(casts.slice(0,5),deck,ch.boss+' uses its entire deck at full health');
 for(const kind of Object.keys(FINALE_LINES[ch.boss]))assert(w.cues.includes('bv_'+ch.boss+'_'+kind),kind+' is spoken');
 for(const kind of deck)assert(w.cues.includes(finaleMoveCue(ch.id,kind)),kind+' releases');
 clearFinaleCast(w.e);
 w.e.asleep=true;w.tick(2);
 assert.equal(w.g.gfx.scene.children.length,0,'cast and lingering effects dispose on reset');
 const phase=combat(ch,{index:2,sinceUltimate:2});
 phase.e.hp=phase.e.maxHp*.31;
 phase.tick(.65);
 assert.equal(phase.e.finale.cast?.kind,deck[4],'a burst damage phase change primes the ultimate');
 phase.tick(10,()=>{if(!phase.e.finale.cast){phase.e.pos.copy(phase.room).add(new T.Vector3(0,0,-10));phase.p.pos.copy(phase.room);}});
 assert(phase.e.finale.index>2,'regular rotation continues through phase changes');
}

const clock=combat(FINALE_CHAPTERS[0]);clock.tick(2.55);
assert.equal(clock.hits.length,1,'the rolling gear hits once while it passes');
const clockDodge=combat(FINALE_CHAPTERS[0]);
clockDodge.tick(.35);clockDodge.p.pos.x+=3.4;clockDodge.tick(2.2);
assert.equal(clockDodge.hits.length,0,'leave the gear track to dodge');

const tether=combat(FINALE_CHAPTERS[1],{index:1});
tether.e.hp*=.9;
tether.tick(.36);tether.p.pos.x+=9.1;tether.tick(1.92);
assert.equal(tether.hits.length,0,'breaking the thread avoids damage and healing');
assert.equal(tether.e.hp,tether.e.maxHp*.9);
const snared=combat(FINALE_CHAPTERS[1],{index:1});snared.e.hp*=.9;snared.tick(2.23);
assert.equal(snared.hits.length,1);
assert(snared.e.hp>snared.e.maxHp*.93);
const mirror=combat(FINALE_CHAPTERS[1],{index:3});mirror.tick(.08);
assert.equal(finaleDamage(mirror.e,100,{}),40);
mirror.p.pos.copy(mirror.e.pos).add(new T.Vector3(0,0,-2.3));
assert.equal(finaleDamage(mirror.e,100,{}),100,'flank bypasses the mirror defense');

const collapse=combat(FINALE_CHAPTERS[2],{sinceUltimate:4});collapse.tick(2.32);
assert.equal(collapse.hits.length,0,'inside the star core is safe on the first strike');
collapse.p.pos.x+=10.5;collapse.tick(1.95);
assert.equal(collapse.hits.length,0,'leave the core before the second strike');
const well=combat(FINALE_CHAPTERS[2],{index:1});well.tick(.1);
well.p.pos.x+=4;const entered=well.p.pos.x;well.tick(.73);
assert(well.p.pos.x<entered-.35,'gravity actually moves a hero inside the well');

const court=combat(FINALE_CHAPTERS[3],{index:2});court.tick(1.7);
assert.equal(court.spawns.length,2);assert(court.spawns.every(v=>v.type==='crownattendant'&&v.opts.tag==='summon'));
assert.equal(finaleDamage(court.e,100,{}),54);
court.spawns.forEach(v=>v.alive=false);
assert.equal(finaleDamage(court.e,100,{}),100,'killing guards removes royal defense');
const decree=combat(FINALE_CHAPTERS[3],{index:3});decree.tick(.06);
assert(decree.e.finale.cast.interruptible);
finalePoise(decree.e,.52);finalePoise(decree.e,.50);
assert(!decree.e.finale.cast&&decree.e.finale.exposed);
assert.equal(finaleDamage(decree.e,100,{}),127);

const king=combat(FINALE_CHAPTERS[3],{sinceUltimate:4});
king.tick(2.5);assert.equal(king.hits.length,0,'hold position for the first king order');
king.p.pos.x+=5.4;king.tick(1.4);assert.equal(king.hits.length,0,'leave the red seal for the second order');
assert(king.e.finale.cast.interruptible);
king.p.pos.copy(king.e.pos).add(new T.Vector3(0,0,6.8));
king.tick(3.02);assert.equal(king.hits.length,0,'enter the safe circle for the final toll');
const still=combat(FINALE_CHAPTERS[3],{sinceUltimate:4});still.tick(6.9);
assert.equal(still.hits.length,2,'remaining on the first mark fails the next two orders');
assert(still.hits.at(-1)[1].guardBreak);
console.log('Twenty finale boss moves, eight voiced casts, sound scope, movement counters, reinforcement defense, phase continuity and three King orders passed.');
