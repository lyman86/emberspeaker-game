import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Assets } from '../src/core/assets.js';
import { GameAudio } from '../src/core/audio.js';
import { Actor } from '../src/game/actor.js';
import { Level } from '../src/game/level.js';
import { LEVELS } from '../src/game/maps.js';
import { ENEMY_TYPES } from '../src/game/enemy.js';
import { ForgeCampaign } from '../src/game/forge-campaign.js';
import { FORGE_ARENA,forgeDamage,forgeUpdate,ventForge,onCooling,clearForgeCast } from '../src/game/forge.js';
import { Fx } from '../src/game/fx.js';
import { challengeSetup,prepareChallengePlayer } from '../src/game/runs.js';
import { Player } from '../src/game/player.js';
import { CLASSES } from '../src/game/classes.js';
import { CLASS_SKILLS } from '../src/game/skills.js';
import { levelResources,MENU_RESOURCES } from '../src/game/resources.js';
const noop=()=>{},V=(x=0,z=0)=>new T.Vector3(x,0,z);
const ui={toast:noop,banner:noop,prompt:noop,setQuest:noop,say:async()=>{}};

{
 let saves=0,finished=0,xp=0;
 const gates=[],visits=[];
 const g={run:{mode:'story'},audio:{play:noop,setMood:noop},fx:{glyph:noop,pillar:noop},ui,enemies:[],
  level:{id:'camp',def:{triggers:[]},openGate:id=>gates.push(id),closeGate:noop},
  player:{pos:V(),gainXp:n=>xp+=n,level:20},save:()=>saves++,finishRun:()=>finished++,
  loadLevel:async id=>{g.level.id=id;visits.push(id);}};
 g.story=new ForgeCampaign(g);
 await g.story.onTrigger('mine_road');assert.equal(visits.length,0);
 g.story.sixth.done=true;g.story.flags.tongues=4;
 await g.story.onTrigger('mine_road');assert.equal(g.level.id,'ironmine');
 await g.story.onTrigger('mine_rescue');assert(!g.story.seventh.rescued);
 for(const event of ['mine_vent','mine_vent','mine_rescue','mine_rescue','mine_bypass','mine_tags'])await g.story.onTrigger(event);
 assert.deepEqual(gates,['mine_vent_gate','mine_cache_gate']);
 await g.story.onTrigger('forge_entry');assert.equal(g.level.id,'ironmine');
 await g.story.onKill({tag:'lavagolem'});assert(gates.includes('mine_lift_gate'));
 await g.story.onTrigger('forge_entry');assert.equal(g.level.id,'smelter');
 await g.story.onTrigger('forge_ready');assert(!g.story.seventh.arena);
 await g.story.onTrigger('forge_ledger');await g.story.onTrigger('forge_ready');assert(g.story.seventh.arena);
 await g.story.onTrigger('forge_counter');assert.equal(g.story.flags.tongues,4);
 const e={alive:true,type:'forgeking',tag:'forgeking',asleep:true,pos:V()};
 g.enemies=[e];g.run={mode:'boss'};g.bossReady=false;await g.story.onTrigger('forgeking_intro');assert(e.asleep);
 g.bossReady=true;await g.story.onTrigger('forgeking_intro');assert(!e.asleep);
 g.run={mode:'chapter',chapter:7};
 await g.story.onKill(e);assert(g.story.skipSpawn(e));
 await g.story.onTrigger('forge_counter');const total=xp;await g.story.onTrigger('forge_counter');
 assert(saves>0&&g.story.seventh.done);assert.equal(xp,total);assert.equal(g.story.flags.tongues,5);assert.equal(finished,1);
}

const loader=new GLTFLoader().register(p=>{
 const get=p.getDependency.bind(p);
 p.getDependency=(type,i)=>type==='texture'?Promise.resolve(new T.Texture()):get(type,i);
 return {name:'TEST_TEXTURE'};
}),assets=new Assets();
async function load(name,folder){
 const b=fs.readFileSync('public/assets/'+folder+'/'+name+'.glb');
 const gltf=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 assets.gltf.set(folder==='mx'?'mx:'+name:name,gltf);
 return gltf;
}
for(const type of ['forgeking','lavagolem','forge_mara','slagbeast','forgeminer','boilermonk','slaggeneral']){
 const gltf=await load(type,'mx');
 const actor=new Actor({assets},type);
 assert(actor.clips.Idle.tracks.length>3);
 assert(!MENU_RESOURCES.models.includes('mx:'+type));
 if(type!=='forge_mara'){
  const root=actor.model;
  const feet=[];
  root.traverse(o=>{if(o.isBone&&/(Right|Left)Foot$/.test(o.name))feet.push(o);});
  assert(feet.length>=2,type+' has usable ground contacts');
  actor.play('Running_A');
  const stride=feet.map(()=>[]);
  for(let f=0;f<48;f++){
   actor.mixer.setTime(f*actor.duration('Running_A')/48);root.updateMatrixWorld(true);
   feet.forEach((foot,i)=>stride[i].push(foot.getWorldPosition(V())));
  }
  assert(stride.some(path=>path.some((a,i)=>path.slice(i+3,i+12).some(b=>b.z<a.z-.13&&Math.abs(a.y-b.y)<.095))),type+' has a planted forward stride');
 }
 actor.mixer.stopAllAction();actor.current=null;
 actor.play('Idle');actor.mixer.setTime(.32);actor.model.updateMatrixWorld(true);
 let bottom=Infinity;
 const point=V();
 actor.model.traverse(o=>{if(o.isSkinnedMesh)for(let i=0;i<o.geometry.attributes.position.count;i++){
  o.getVertexPosition(i,point);bottom=Math.min(bottom,point.applyMatrix4(o.matrixWorld).y);
 }});
 assert(bottom>=-.10&&bottom<=.09,`${type} stands on the floor (${bottom.toFixed(3)} m)`);
 if(type==='forgeking'){
  for(const n of ['forgeHammer','forgeRails','forgeMolds','forgeCrush','forgeFlood'])assert(actor.releaseAt(n)>.45&&actor.clips[n].tracks.length>10);
  gltf.scene.traverse(o=>{if(o.isSkinnedMesh)assert(o.skeleton.bones.length>=16);});
  for(const bone of ['HammerFace','HammerPeen','HammerGrip','Hem-1','Hem1'])assert(actor.bone(bone),bone);
  actor.play('forgeHammer',{once:true});
  const height=frame=>{
   actor.mixer.setTime(frame/53*actor.duration('forgeHammer'));actor.model.updateMatrixWorld(true);
   return actor.bone('HammerFace').getWorldPosition(V()).y;
  };
  assert(height(32)-height(36)>.45,'the second hammer stroke travels down to the impact');
  let hasNormal=false;
  gltf.scene.traverse(o=>{if(o.material?.normalMap)hasNormal=true;});
  assert(hasNormal,'the forged armour retains its baked normal texture');
 }
}
for(const name of new Set(['ironmine','smelter'].flatMap(id=>levelResources(LEVELS[id](),'mage').models.filter(n=>n.startsWith('forge_')))))await load(name,'props');
const m=new T.MeshStandardMaterial();
const base={game:null,assets,materials:{cache:{m},get:()=>m,tex:{}},low:true,ui,
 player:{pos:V(),alive:true},audio:{play:noop},gfx:{addShake:noop,scene:new T.Scene()},smoke:{emit:noop}};
const originalProp=assets.prop.bind(assets);
assets.prop=name=>assets.gltf.has(name)?originalProp(name):new T.Group();
function map(g,id){const level=new Level(g,LEVELS[id]());g.level=level;return level;}
for(const id of ['ironmine','smelter']){
 const g={...base},lv=map(g,id);
 const goal=(from,id)=>{
  const t=lv.def.triggers.find(t=>t.id===id),c=lv.center(t.x,t.z);
  if(from.distanceTo(c)<t.r)return;
  const pt=lv.findPath(from.x,from.z,c.x,c.z).at(-1);
  assert(pt&&Math.hypot(pt.x-c.x,pt.z-c.z)<t.r,id+' is reachable with Blender prop footprints');
 };
 const move=(route)=>{for(const a of route)lv.openGate(a);lv.update(1.7);};
 const start=lv.center(lv.def.start.x,lv.def.start.z);
 if(id==='ironmine'){
  goal(start,'mine_vent');move(['mine_vent_gate']);goal(start,'mine_rescue');goal(start,'golem_intro');
  move(['mine_cache_gate','mine_lift_gate']);goal(start,'mine_tags');goal(start,'forge_entry');
 }else{
  goal(start,'forge_ledger');goal(start,'forge_ready');move(['forge_arena_gate']);
  goal(start,'forge_counter');goal(start,'forge_valve_w');goal(start,'forge_valve_e');
  const A=FORGE_ARENA;
  for(let z=A.front+1;z<=A.back-1;z+=1.7)for(let x=A.left+1;x<=A.right-1;x+=1.25){
   if(lv.blocked(x,z,.73))continue;
   const dest=A.cooling.map(t=>V(t,z)).filter(t=>!lv.blocked(t.x,t.z,.73));
   assert(dest.some(t=>{if(lv.clear(x,z,t.x,t.z,.73))return true;const path=lv.findPath(x,z,t.x,t.z);let d=0,from=V(x,z);for(const p of path){const v=V(p.x,p.z);d+=v.distanceTo(from);from=v;}return from.distanceTo(t)<1&&d<6.6*1.9;}),'walkable escape from '+x+', '+z);
  }
 }
 lv.dispose();
}

function encounter(phase,index,type='forgeking'){
 const hits=[],timers=[],played=[];
 const p={pos:V(70,44),hp:1000,maxHp:1000,alive:true,invuln:0,radius:.65,buffs:{},has:()=>false,hurt(d,a,attack){hits.push({d,attack});this.hp-=d;}};
 const g={...base,player:p,level:{id:type==='forgeking'?'smelter':'ironmine',clear:()=>true,displacement:(_,to)=>to.clone(),center:(x,z)=>V(x*4+2,z*4+2)},
  time:0,after:(n,fn)=>timers.push({when:g.time+n,fn}),allies:[],audio:{play:n=>{played.push(n);}},
  gfx:{scene:new T.Scene(),distortScene:new T.Scene(),addShake:noop,flash:noop},
  particles:{emit:noop},flames:{emit:noop},puffs:{emit:noop},blasts:{emit:noop}};
 g.fx=new Fx(g);for(const name of ['ring','lightdisc','slash','shock','fire'])g.fx.tex[name]=new T.Texture();
 const e={game:g,type,T:ENEMY_TYPES[type],pos:V(70,38),alive:true,maxHp:1000,hp:phase===1?1000:phase===2?580:300,level:22,phase,radius:1.55,
  forge:{index,rest:0,exposed:0},play:noop,playTimed:noop,face:noop,locomote:noop,_walk:noop};
 g.enemies=[e];
 return {p,e,hits,g,played,step(t){
  for(let a=0;a<t-1e-6;a+=.025){
   g.time+=.025;
   for(let i=timers.length-1;i>=0;i--)if(timers[i].when<=g.time)timers.splice(i,1)[0].fn();
   forgeUpdate(e,.025,g.player.pos.distanceTo(e.pos));g.fx.update(.025);
  }
 },clear(){g.fx.clear();assert.equal(g.gfx.scene.children.length,0);}};
}

{
 const fight=encounter(1,0,'slagbeast');
 fight.e.forge.cd=0;fight.step(.925);
 assert(fight.e.pos.z>38.25&&fight.e.pos.z<43.9,'the slag beast traverses the jump in the warning window');
 assert.equal(fight.hits.length,0);
 fight.step(.225);
 assert(fight.e.forge.follow>0&&fight.played.includes('fg_beast_hit'),'the bite leaves time for the landing pose');
 assert.equal(fight.hits.length,1);
 fight.clear();
}
for(const [phase,index,kind] of [[1,0,'hammer'],[1,1,'rails'],[2,0,'molds'],[2,1,'crush'],[3,0,'flood']]){
 for(const dodge of [false,true]){
  const f=encounter(phase,index);
  f.step(.025);const c=f.e.forge.cast;assert.equal(c.kind,kind);
  f.step(c.windup-.075);assert.equal(f.hits.length,0);
  if(dodge)f.p.pos.copy(kind==='molds'?V(70,52):kind==='flood'||kind==='rails'?V(64,44):V(76,38));
  else if(kind==='rails')f.p.pos.x=c.lanes[0].origin.x;
  f.step(c.active+.14);
  assert.equal(f.hits.length,dodge?0:kind==='flood'?3:1,kind+' balance and danger area');
  assert(f.e.forge.exposed>0);
 assert(f.played.includes('fg_'+kind+'_tell')&&f.played.includes('fg_'+kind+'_hit'));
  f.clear();
 }
}
{
 const f=encounter(3,0);f.p.pos.set(66,0,42);f.step(.025);
 ventForge(f.g,{x:16,z:10,r:3.6});f.step(.4);
 assert(f.e.forge.cast.vented);assert(f.e.forge.cast.recover>3.5);
 f.p.pos.set(70,0,44);f.step(4);assert.equal(f.hits.length,2);f.clear();
}
{
 const f=encounter(1,0,'lavagolem');f.e.pos.set(70,0,30);f.p.pos.set(70,0,43);
 f.g.level.displacement=()=>V(70,44.8);f.step(.025);f.p.pos.x=74;f.step(2.1);
 assert(f.e.forge.exposed>2.8&&f.played.includes('fg_anvil'));assert.equal(f.hits.length,0);
 assert.equal(forgeDamage(f.e,100,{},f.g),120);clearForgeCast(f.e);f.clear();
}

for(const cls of Object.keys(CLASSES)){
 const f=encounter(3,0),g=f.g;
 const p=Object.assign(Object.create(Player.prototype),{game:g,cls,C:CLASSES[cls],skills:CLASS_SKILLS[cls],buffs:{},refreshGear:noop,pos:V(70,44),alive:true,radius:.68});
 g.ui={...ui,refreshStats:noop,number:noop,hurtFlash:noop};g.save=noop;g.onPlayerDeath=noop;
 prepareChallengePlayer(p,challengeSetup('boss',7));g.player=p;
 const initial=p.hp;
 f.step(.025);
 f.step(.30);
 for(let t=0;t<1.8;t+=.025){
  p.pos.x=Math.max(64,p.pos.x-p.speed*.025);
  f.step(.025);
 }
 assert(onCooling(p.pos),cls+' can step into a cooling track before release');
 f.step(2.22);
 assert(p.hp===initial&&p.alive,cls+' survives the full blast on a cooling track without gear perks');
 f.clear();
}

const manifest=JSON.parse(fs.readFileSync('public/audio/manifest.json'));
const a=new GameAudio(),files=[];
a.ctx={};a.setMood=m=>a.mood=m;a.loadMood=async()=>{};
a.loadOverrides=async()=>{a.manifest=manifest;a.pending??=new Map();};a._file=async f=>{files.push(f);return {};};
await a.prepare('forge_mine',7);assert(a.overrides.fg_ram_tell);assert(!a.overrides.fg_flood_tell);
await a.prepare('forge_hall',7);assert(!a.overrides.fg_ram_tell);assert(a.overrides.fg_flood_tell);
await a.prepare('camp',1);assert(!Object.keys(a.overrides).some(k=>k.startsWith('fg_')));
console.log('Episode seven: story and modes, authored rigs, safe paths, five synchronized attacks, five-class movement, valve, anvil and scoped audio passed.');
