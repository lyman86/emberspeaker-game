import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import { LEVELS } from '../src/game/maps.js';
import { MoonCampaign } from '../src/game/moon-campaign.js';
import { MOON_RINGS, OATH_GATES, WITNESS_GATES } from '../src/game/moon-maps.js';
import { clearMoonCast, moonDamage, moonUpdate } from '../src/game/moon.js';
import { Level } from '../src/game/level.js';
import { levelResources } from '../src/game/resources.js';
import { incomingDamage,bossAttack } from '../src/game/combat.js';
import { Enemy, ENEMY_TYPES } from '../src/game/enemy.js';
import { Player } from '../src/game/player.js';
import { CLASSES } from '../src/game/classes.js';
import { CHAPTERS,challengeSetup,prepareChallengePlayer } from '../src/game/runs.js';
import { CLASS_SKILLS } from '../src/game/skills.js';
import { XP_TABLE } from '../src/game/progression.js';

const noop=()=>{};
const mapIds=['moonwood','silvercity','oathhall'];
const center=(x,z)=>new T.Vector3(x*4+2,0,z*4+2);
const maps=mapIds.map(id=>LEVELS[id]());
const floor=({g})=>g.flat().filter(ch=>ch!=='#').length;
assert(maps.reduce((n,s)=>n+floor(s.def),0)>2*(floor(LEVELS.ironmine().def)+floor(LEVELS.smelter().def)));
for(const map of maps){
 for(const {x,z} of [...map.def.triggers,...map.def.spawns,...map.def.npcs])assert.notEqual(map.def.g[z][Math.floor(x)],'#',map.id+' entity lies within floor');
}
const packs=Object.fromEntries(maps.map(m=>[m.id,levelResources(m,'mage')]));
assert(!packs.moonwood.models.includes('mx:oathroland'));
assert(!packs.silvercity.models.includes('mx:moontwin_l'));
assert(!packs.oathhall.models.includes('mx:atila'));
for(const file of ['oathwrap','branchboots','witnessband','silvermantle'])assert(fs.existsSync(`public/assets/gear/${file}.png`));

const hall=maps[2].def;
const floorLevel=Object.assign(Object.create(Level.prototype),{w:hall.w,h:hall.h,
 solidGrid:Uint8Array.from(hall.g.flat(),cell=>cell==='#'?1:0)});
let worst=0;
for(let x=60;x<100;x+=.5)for(let z=36;z<72;z+=.5){
 if(floorLevel.blocked(x,z,.65))continue;
 worst=Math.max(worst,Math.min(...MOON_RINGS.map(cell=>Math.hypot(center(...cell).x-x,center(...cell).z-z)-2.6)));
}
assert(worst<(.48+2.13-.20-.45)*6.6,'the nearest seal is reachable while evading the opening cut: '+worst);
// Use the same reference loadouts every run so rare affixes cannot move the damage window.
const random = Math.random;
let gearSeed = 615;
try {
 Math.random = () => (gearSeed = (Math.imul(gearSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
 for(const cls of Object.keys(CLASSES)){
  const setup=challengeSetup('boss',8),p=Object.assign(Object.create(Player.prototype),{cls,C:CLASSES[cls],skills:CLASS_SKILLS[cls],buffs:{},game:{time:0,ui:{refreshStats:noop}},refreshGear:noop});
  prepareChallengePlayer(p,setup);assert.equal(p.xp,XP_TABLE[23]);assert.equal(setup.flags.tongues,5);
  const attack=bossAttack({type:'oathroland',T:ENEMY_TYPES.oathroland,level:24},'heavy',true);attack.scale=.77;
  const damage=incomingDamage(195,p,attack);
  assert(damage>p.maxHp*.21&&damage<p.maxHp*.46,cls+' can survive a missed sidestep');
 }
} finally {
 Math.random = random;
}
function rolandFight(phase,index){
 const Tpl=ENEMY_TYPES.oathroland,hits=[],voices=[],fx=new Proxy({}, {get:()=>noop});
 const player={pos:new T.Vector3(82,0,57),alive:true,hurt(damage){hits.push(damage);}};
 const audio={overrides:{bv_oathroland_edict:{bufs:[{}]},bv_oathroland_verdict:{bufs:[{}]}},play(name){if(name.startsWith('bv_'))voices.push(name);}};
 const game={player,allies:[],enemies:[],fx,audio,level:floorLevel,time:0,low:true,gfx:{scene:new T.Scene(),addShake:noop},
  particles:{emit:noop},smoke:{emit:noop},ui:{banner:noop,toast:noop}};
 const e={type:'oathroland',T:Tpl,hp:Tpl.hp*[0,1,.65,.3][phase],maxHp:Tpl.hp,level:24,radius:1,pos:new T.Vector3(80,0,46),alive:true,game,
  moon:{rest:0,exposed:0,index,phase},play:noop,playTimed:noop,_walk:noop,locomote:noop};
 function tick(seconds){
  while(seconds>1e-7){const dt=Math.min(.025,seconds);game.time+=dt;moonUpdate(e,dt,e.pos.distanceTo(player.pos));seconds-=dt;}
 }
 tick(.01);
 return {game,e,player,hits,voices,tick,cast:e.moon.cast};
}
{
 const {game,e,hits,voices,tick,cast}=rolandFight(1,0);
 assert.equal(cast.kind,'edict');assert.deepEqual(voices,['bv_oathroland_edict']);
 tick(.15);moonDamage(e,100,{ally:true},game);moonDamage(e,100,{quiet:true},game);
 assert(!cast.provoked);
 moonDamage(e,100,{},game);assert(cast.provoked);
 tick(.26);assert.equal(hits.length,0,'the counter waits for the same visible warning as the opening cut');
 tick(.20);assert.equal(hits.length,1);
 const standing=rolandFight(1,0);standing.tick(.60);
 assert.equal(standing.hits.length,1,'the opening cut can hit even if the player never attacks');
 assert(hits[0]>standing.hits[0],'landing a hit during the guard makes the cut stronger');
 for(const provoke of [false,true]){
  const dodge=rolandFight(1,0),[l]=dodge.cast.slash.lanes;
  if(provoke)moonDamage(dodge.e,100,{},dodge.game);
  dodge.tick(.15);
  dodge.player.pos.x+=2.2*l.dir.z;dodge.player.pos.z-=2.2*l.dir.x;
  dodge.tick(.45);assert.equal(dodge.hits.length,0,'a sidestep avoids either strike');
 }
}
{
 const {cast,e,hits,tick}=rolandFight(1,1);assert.equal(cast.kind,'refraction');
 assert.notEqual(cast.lanes[0].dir.dot(cast.lanes[1].dir),1);
 tick(.47);assert.equal(hits.length,0);assert(e.pos.equals(cast.origin));
 tick(.47);assert(!e.pos.equals(cast.origin),'Roland steps along the opening thrust');
 assert.equal(hits.length,1,'a stationary target is exposed to the reflected path once');
 const dodge=rolandFight(1,1);dodge.tick(.10);dodge.player.pos.set(97,0,67);dodge.tick(.9);assert.equal(dodge.hits.length,0);
}
{
 const {cast,e,hits,player,tick}=rolandFight(1,2);assert.equal(cast.kind,'seizure');
 player.pos.copy(cast.seal);tick(.1);assert(cast.sealProgress>0);
 player.pos.x+=4;tick(.05);assert.equal(cast.sealProgress,0);
 player.pos.copy(cast.seal);tick(.21);assert.equal(e.moon.cast,null);assert(e.moon.exposed>2);assert.equal(hits.length,0);
 const missed=rolandFight(1,2);missed.tick(.52);assert.equal(missed.hits.length,1,'the first cut lands before the seal window ends');
 missed.tick(2.13);assert.equal(missed.hits.length,2,'standing still also takes the delayed seal strike');
 const moved=rolandFight(1,2);moved.tick(2.18);
 moved.player.pos.x+=4;moved.tick(.52);assert.equal(moved.hits.length,1,'the small seal can be sidestepped');
}
{
 const {cast,game,e,hits,player,tick}=rolandFight(2,0);assert.equal(cast.kind,'curtain');
 assert.equal(game.gfx.scene.children.length,5,'one wall consists of two panels, two gap edges and a floor trace');
 player.pos.x=98.4;tick(2.65);assert.equal(hits.length,2,'each moving wall hits at most once');
 // Test the live curtain cleanup before the cast has expired.
 clearMoonCast(e);assert.equal(game.gfx.scene.children.length,0,'leaving the fight removes every curtain');
 const passed=rolandFight(2,0);
 const moveToGap=wall=>passed.player.pos.x=(wall.gap[0]+wall.gap[1])/2;
 moveToGap(passed.cast.walls[0]);passed.tick(1.16);assert.equal(passed.hits.length,0);
 moveToGap(passed.cast.walls[1]);passed.tick(1.49);assert.equal(passed.hits.length,0);
}
{
 const {cast,e,hits,voices,tick}=rolandFight(3,0);assert.equal(cast.kind,'verdict');
 assert.deepEqual(voices,['bv_oathroland_verdict']);
 tick(.57);assert.equal(hits.length,0);
 tick(1.62);assert.equal(hits.length,3,'each fast cut resolves once even where the final lanes overlap');
 tick(.27);assert(e.moon.exposed>.9);
 const moved=rolandFight(3,0);
 const sidestep=(dx,dz)=>moved.player.pos.add(new T.Vector3(dx,0,dz));
 sidestep(3.8,1.0);moved.tick(.79);assert.equal(moved.hits.length,0);
 const { lanes:[l] }=moved.cast.slash;
 sidestep(l.dir.z*3.8,-l.dir.x*3.8);moved.tick(.8);assert.equal(moved.hits.length,0);
 const [a,b]=moved.cast.slash.lanes;
 const exit=a.dir.clone().add(b.dir).normalize().multiplyScalar(3.55);
 sidestep(exit.z,-exit.x);moved.tick(.63);assert.equal(moved.hits.length,0);
}
{
 const expected=[[.90,1.30,1.50],[1.10,1.60,1.90],[1.30,1.90,2.30],[1.50,2.20,2.70],[1.70,2.50,3.10]];
 const skill=CLASS_SKILLS.warrior[2];
 for(const [i,durations] of expected.entries()){
  const stunned=[],{game}=rolandFight(1,0);
  const kinds=[{}, {tough:true}, {tough:true,boss:true}, {}];
  game.enemiesNear=()=>kinds.map((type,n)=>({T:type,pos:new T.Vector3(n+1,0,0),warcryStun:d=>stunned.push(d)}));
  game.level={clear:(x,z,bx)=>bx!==4};
  const player={pos:new T.Vector3(),rank:()=>i+1,has:()=>false,buff:noop,gainRes:noop};
  skill.fire(game,player,player.pos);
  assert.deepEqual(stunned,durations,'each rank distinguishes normal, elite and boss and never stuns through a wall');
 }
}
{
 const {game,e,cast,hits,tick}=rolandFight(1,0);
 const visual=e.mixer={timeScale:1};
 e.updateVisual=noop;
 game.ui.markStunned=enemy=>assert.equal(enemy,e);
 Enemy.prototype.warcryStun.call(e,3.10);
 assert.equal(e.moon.cast,null);
 assert.equal(e.moon.index,1,'interrupting keeps the rotation index');
 assert(cast.visuals.length&&game.gfx.scene.children.length===0,'cancelled strike removes its warning');
 for(let i=0;i<154;i++){game.time+=.02;Enemy.prototype.update.call(e,.02);}
 assert.equal(hits.length,0);
 assert.equal(visual.timeScale,1);
 tick(.45);assert.equal(e.moon.cast.kind,'refraction','Roland resumes his rotation after the stun');
}
const g={run:{mode:'story'},npcs:[],enemies:[],bossReady:true,
 ui:{setQuest:noop,prompt:noop,toast:noop,banner:noop,say:async()=>{}},save:noop,
 audio:{play:noop,setMood:noop},player:{pos:center(19,11),gainXp:noop,addItem:()=>false},};
g.level={id:'oathhall',center,opened:new Set(),openGate(id){this.opened.add(id);}};
const s=g.story=new MoonCampaign(g);
s.stage='done';s.flags={tongues:5,ep7:{done:true},ep8:{route:'west',wheel:'west',bossDead:true,reward:{rarity:'legendary',uid:938}}};
assert(s.moonAvailable('moon_road'));
assert(!s.moonAvailable('oath_camp'));
assert(s.skipSpawn({tag:'oathroland'}));
s.reopenOath();
assert.deepEqual([...g.level.opened],[...OATH_GATES,...WITNESS_GATES]);
await s.onTrigger('oath_testimony');assert(s.eighth.testified);assert(!s.eighth.done);assert(s.eighth.reward);
s.flags=JSON.parse(JSON.stringify(s.flags));
const delivered=[];g.player.addItem=it=>delivered.push(it);
await s.onTrigger('oath_testimony');
await s.onTrigger('oath_testimony');
assert.equal(delivered.length,1);
assert(s.moonAvailable('oath_camp'));
assert.equal(s.eighth.exitWitness,'west');assert.equal(s.flags.tongues,5);
console.log('Episode eight: five new Roland moves, both voiced warnings, escape paths, boss cleanup, opened gates and save-safe legendary payout passed.');

for(const route of ['west','east']){
 const twins=['moontwin_l','moontwin_r'].map(type=>({type,tag:'moon_twins',alive:true,asleep:true}));
 const prompts=[],started=[];
 const game={time:5,run:{mode:'story'},level:{id:'moonwood'},inside:new Set(['moontwins_intro']),enemies:twins,
  player:{gainXp:noop,pos:center(26,16)},markNpc:noop,save:noop,audio:{play:noop,setMood:noop},
  ui:{toast:text=>prompts.push(text),setQuest:noop,say:async lines=>started.push(lines),banner:noop}};
 const story=game.story=new MoonCampaign(game);
 story.flags={ep8:JSON.parse(JSON.stringify(route==='west'?{route,escort:2}:{route,prismSouth:true,prismEast:true}))};
 story.moonSupplies=noop;
 await story.onTrigger('moontwins_intro');
 await story.onTrigger('moontwins_intro');
 assert(twins.every(e=>e.asleep),'early arrival stays sealed');
 assert.equal(prompts.length,1,'repeated attacks do not fill the screen with warnings');
 assert(prompts[0].includes(route==='west'?'赛恩':'蜡封原件'));
 if(route==='west'){
  assert(story.skipSpawn({tag:'wood_west_high'}),'resumed escort keeps already cleared path');
  await story.onTalk('moon_witness');
 }else{
  assert(story.skipSpawn({tag:'wood_east'}),'resumed prism keeps already cleared bridge');
  await story.onTrigger('moon_wax');
 }
 assert(story.eighth[route]);
 assert(!game.inside.has('moontwins_intro'),'entering too soon does not consume the later trigger');
 await Promise.all([story.onTrigger('moontwins_intro'),story.onTrigger('moontwins_intro')]);
 assert(twins.every(e=>!e.asleep),'both twins wake when evidence is ready');
 assert.equal(started.length,2,'evidence and encounter each have one dialogue');
}
console.log('Silvermoon twins: early arrival, guidance, saved wing completion and retriggering both guards passed.');

{
 const feedback=[],xp=[];
 const cabinet={id:'moon_wax',name:'',trigger:{label:'取出押解令蜡封原件'}};
 const game={level:{id:'moonwood',center,interactions:[cabinet]},inside:new Set(),enemies:[{tag:'wood_east',alive:true}],
  player:{gainXp:n=>xp.push(n),pos:center(39,24)},markNpc:noop,save:noop,
  audio:{play:noop},fx:{pillar:noop},
  ui:{toast:text=>feedback.push(text),setQuest:noop,say:async()=>{}}};
 const story=new MoonCampaign(game);
 story.flags={ep8:{route:'east'}};
 story.moonSupplies=noop;
 story.quest();
 assert.equal(cabinet.name,'查看上锁的印柜');
 await story.onTrigger('moon_wax');
 assert.match(feedback.at(-1),/还剩 1 名守卫/);
 game.enemies[0].alive=false;
 await story.onTrigger('moon_wax');
 assert.match(feedback.at(-1),/南棱镜/);
 await story.onTrigger('moon_prism_s');
 await story.onTrigger('moon_wax');
 assert.match(feedback.at(-1),/东棱镜/);
 assert(!story.eighth.east);
 await story.onTrigger('moon_prism_e');
 assert.equal(cabinet.name,'取出押解令蜡封原件');
 await story.onTrigger('moon_wax');
 await story.onTrigger('moon_wax');
 assert(story.eighth.east);
 assert.equal(cabinet.name,'查看印柜 · 原件已取回');
 assert.match(feedback.at(-1),/已取回/);
 assert.deepEqual(xp,[450,450,950]);
}
console.log('Silvermoon archive: visible lock reasons, ordered switches and one-time evidence payout passed.');

for(const route of ['west','east']){
 const lit=[],prompts=[],saved=[];
 let actions;
 const labels={west:'点亮西灯',east:'点亮东灯'};
 const lamps=Object.entries(labels).map(([side,label])=>({id:'moon_'+side,name:label,pos:center(side==='west'?22:30,30)}));
 const game={level:{id:'moonwood',interactions:lamps},player:{pos:center(26,16)},markNpc:noop,
  audio:{play:noop},fx:{pillar:pos=>lit.push(pos)},ui:{setQuest:(_,__,choices)=>{actions=choices;},toast:t=>prompts.push(t)},
  save:()=>saved.push(JSON.parse(JSON.stringify(story.flags)))};
 const story=new MoonCampaign(game);
 story.quest();
 assert.match(story.twinsLockHint(),/任务栏/);
 assert.deepEqual(actions.map(action=>action.id),['moon_west','moon_east']);
 const chosen=actions.find(action=>action.route===route);
 await story.onTrigger(chosen.id);
 assert.equal(saved.at(-1).ep8.route,route);
 assert.deepEqual(actions,[]);
 assert.equal(lit[0],lamps.find(lamp=>lamp.id===chosen.id).pos);
 assert.match(lamps.find(lamp=>lamp.id===chosen.id).name,/已点亮/);
 await story.onTrigger('moon_'+(route==='west'?'east':'west'));
 assert.equal(story.eighth.route,route);
 assert.match(prompts.at(-1),/先完成这条路线/);
 story.flags=saved.at(-1);
 story.quest();
 assert.deepEqual(actions,[]);
 assert.match(story.twinsLockHint(),route==='west'?/赛恩/:/蜡封原件/);
}
console.log('Silvermoon route choice: both lamps, the task panel fallback, explicit feedback and save restoration passed.');

{
 const game={player:{pos:center(26,42)}};
 const story=new MoonCampaign(game);
 const visit=id=>{
  const def=LEVELS[id]().def;
  game.level={id,def,center,interactions:def.props.filter(p=>p.interaction).map(p=>({id:p.interaction,pos:center(p.x,p.z).add(new T.Vector3(p.ox??0,0,p.oz??0))}))};
  game.npcs=def.npcs.map(n=>({...n,pos:center(n.x,n.z)}));
  game.enemies=def.spawns.map(e=>({...e,alive:!story.skipSpawn(e),pos:center(e.x,e.z)}));
 };
 for(const chapter of CHAPTERS.filter(c=>c.id<=8)){
  for(const mode of ['chapter','boss']){
   const setup=challengeSetup(mode,chapter.id);
   story.flags=setup.flags;story.stage=setup.stage;game.run=setup;
   visit(setup.map);
   const guide=story.guidance();
   assert(guide?.label,`episode ${chapter.id} ${mode} starts with a waypoint`);
   if(mode==='boss')assert.equal(guide.label,chapter.bossName);
  }
 }
 game.run={mode:'story'};
 story.flags={ep8:{route:'east'}};
 visit('moonwood');
 const points=['moon_prism_s','moon_prism_e','moon_wax'];
 const progress=['prismSouth','prismEast','east'];
 for(const [i,id] of points.entries()){
  const {pos}=game.level.interactions.find(p=>p.id===id);
  const {x,z}=story.guidance();
  assert.deepEqual([x,z],[pos.x,pos.z],`guide follows the visible prop for ${id}`);
  story.eighth[progress[i]]=true;
 }
 assert.match(story.guidance().label,/双子/);
 story.flags={ep8:{route:'west',escort:2}};
 const witness=game.npcs.find(n=>n.id==='moon_witness');
 witness.pos.copy(center(11,18));
 assert.deepEqual(story.guidance(),{x:witness.pos.x,z:witness.pos.z,label:'与赛恩核对印戒证词'});
 visit('silvercity');
 for(const [flag,label] of [['city_names',/西翼/],['city_order',/东翼/],['city_echo',/残响/],['verified',/档案台/]]){
  assert.match(story.guidance().label,label);
  story.eighth[flag]=true;
 }
 assert.match(story.guidance().label,/沉月誓厅/);
}
console.log('Quest guide: all chapter and boss starts, prop-bound eastern objectives, moving witness and Silvermoon evidence order passed.');
