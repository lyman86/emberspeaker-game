import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Level} from '../src/game/level.js';
import {lootLanding} from '../src/game/loot-placement.js';
import {LEVELS} from '../src/game/maps.js';
import {MoonCampaign} from '../src/game/moon-campaign.js';
const root='public/assets/';
function bounds(name){let file=name.startsWith('ph:')?'ph/'+name.slice(3)+'.glb':'props/'+name+'.glb';assert(fs.existsSync(root+file),'missing collision asset '+file);const b=fs.readFileSync(root+file);const j=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12))),box=new T.Box3();const walk=(i,parent)=>{const n=j.nodes[i],m=n.matrix?new T.Matrix4().fromArray(n.matrix):new T.Matrix4().compose(new T.Vector3(...(n.translation??[0,0,0])),new T.Quaternion(...(n.rotation??[0,0,0,1])),new T.Vector3(...(n.scale??[1,1,1])));m.premultiply(parent);if(n.mesh!=null)for(const p of j.meshes[n.mesh].primitives){const a=j.accessors[p.attributes.POSITION];if(a.min&&a.max)box.union(new T.Box3(new T.Vector3(...a.min),new T.Vector3(...a.max)).applyMatrix4(m));}for(const c of n.children??[])walk(c,m);};for(const n of j.scenes[j.scene??0].nodes)walk(n,new T.Matrix4());return box;}
const cache=new Map(),mat=new T.MeshStandardMaterial();const A={parts:()=>[],prop:()=>new T.Group(),bounds(name){if(!cache.has(name))cache.set(name,bounds(name));return cache.get(name);},gltf:{values:()=>[],has:n=>fs.existsSync(root+'props/'+n+'.glb')}};
for(const [id,f]of Object.entries(LEVELS)){
 const g={assets:A,materials:{cache:{shared:mat},get:()=>mat,tex:{rock_surface:{nor:null}}},low:true,player:{pos:new T.Vector3()},gfx:{addShake(){}},audio:{play(){}}};
 const warn=console.warn;console.warn=()=>{};
 const lv=new Level(g,f()),d=lv.def;g.level=lv;
 for(const gate of Object.values(lv.gates)){const from=lv.center(gate.x,gate.z+1),to=lv.center(gate.x,gate.z-1);if(!lv.blocked(from.x,from.z,.6)&&!lv.blocked(to.x,to.z,.6)){assert(!lv.clear(from.x,from.z,to.x,to.z,.6),'closed gate must block sweep');const landing=lv.displacement(from,to,.6);assert(landing.distanceTo(to)>4,'displacement crossed gate');}lv.solidGrid[gate.z*lv.w+gate.x]=0;gate.open=true;}
 for(const n of d.npcs)if(n.collision!==false)lv.addCircle(n.x*4+2,n.z*4+2,.9);
 for(const c of d.chests)lv.addModelCollider('ph:treasure_chest',c.x*4+2,c.z*4+2,c.golden?1.9:1.6,(c.rot??0)+Math.PI,'chest');
 console.warn=warn;
 const start=lv.center(d.start.x,d.start.z),bad=[],overlap=[];
 if(id==='moonwood'){
  const marker={position:new T.Vector3()},noop=()=>{};
  const {x,z}=d.npcs.find(n=>n.id==='moon_witness'),pos=lv.center(x,z);
  const witness={id:'moon_witness',pos,marker,actor:{pos:pos.clone(),locomote:noop,face:noop,play:noop}};
  const story=new MoonCampaign({level:lv,npcs:[witness]});
  story.quest=story.rewardMoon=noop;
  assert(!lv.interactions.some(t=>t.id.startsWith('moon_witness_')),'escort has a single interaction target');
  for(const step of [1,2]){
   story.escort(step);
   const walk=lv.anim.pop();
   for(let frame=0;frame<500&&story.eighth.escort!==step;frame++){
    walk(.05);
    assert(!lv.blocked(pos.x,pos.z,.7),'witness escort path and stop must clear lamps and other scenery');
   }
   assert.equal(story.eighth.escort,step,'witness arrives at the escort stop');
   const approach=lv.findPath(start.x,start.z,pos.x,pos.z).at(-1);
   assert(approach&&Math.hypot(approach.x-pos.x,approach.z-pos.z)<3.4,'the witness can be reached at the stop');
  }
 }
 for(const p of d.props.filter(prop=>prop.interaction)){
  const target=lv.interactions.find(t=>t.id===p.interaction);
  const at=lv.center(p.x,p.z).add(new T.Vector3(p.ox??0,0,p.oz??0));
  assert(target.propBound&&target.pos.equals(at),'mechanism follows the actual prop offset');
  assert(lv.blocked(at.x,at.z,.6),'interacting with a prop preserves its collider');
  const end=lv.findPath(start.x,start.z,at.x,at.z).at(-1);
  assert(end&&Math.hypot(end.x-at.x,end.z-at.z)<3.4,p.interaction+' has a legal approach within interaction range');
 }
 for(const t of [...d.npcs,...d.chests,...d.triggers]){const x=t.x*4+2,z=t.z*4+2,path=lv.findPath(start.x,start.z,x,z);if(!path.length)bad.push(t.id??['chest',t.x,t.z]);else if(d.chests.includes(t))assert(Math.hypot(path.at(-1).x-x,path.at(-1).z-z)<3.4,id+' chest approach outside interaction range');}
 for(const s of d.spawns){const x=s.x*4+2,z=s.z*4+2,r=({elite:1,boss:.9,butcher:1.1,stag:1.2,werewolf:.6})[s.type]??.6;if(lv.blocked(x,z,r))overlap.push({type:s.type,x:s.x,z:s.z,free:lv.nearestFree(x,z,r)});}
 for(const c of d.chests)for(let i=0;i<12;i++){
  const at=lv.center(c.x,c.z),a=i*Math.PI/6,target=at.clone().add(new T.Vector3(Math.cos(a)*1.2,0,Math.sin(a)*1.2)),landing=lootLanding(lv,at,target,{pos:start});
  assert(!lv.blocked(landing.x,landing.z,.75),id+' loot inside chest/wall');const path=lv.findPath(start.x,start.z,landing.x,landing.z);assert(path.length,id+' loot unreachable');assert(Math.hypot(path.at(-1).x-landing.x,path.at(-1).z-landing.z)<.01);
 }
 assert(!lv.blocked(start.x,start.z,.6),id+' blocked entry');assert.deepEqual(bad,[],id+' unreachable objective');assert.deepEqual(overlap,[],id+' spawn overlap');
 for(const b of lv.boxes.filter(b=>b.prop==='cabinet')){
  assert(lv.blocked(b.x,b.z,.6),id+' cabinet missing collision');
  for(const radius of [.6,1.2])for(let i=0;i<24;i++){
   const angle=i*Math.PI/12,dist=Math.hypot(b.hx,b.hz)+radius+1,from=new T.Vector3(b.x+Math.sin(angle)*dist,0,b.z+Math.cos(angle)*dist);
   if(lv.blocked(from.x,from.z,radius))continue;
   const target=new T.Vector3(b.x-Math.sin(angle)*dist,0,b.z-Math.cos(angle)*dist),landing=lv.displacement(from,target,radius);
   assert(!lv.blocked(landing.x,landing.z,radius));assert(lv.clear(from.x,from.z,landing.x,landing.z,radius));assert(landing.distanceTo(target)>radius,'displacement tunneled through cabinet');
   const p=from.clone();for(let frame=0;frame<30;frame++){lv.move(p,(target.x-p.x)*.25,(target.z-p.z)*.25,radius);assert(!lv.blocked(p.x,p.z,radius),'actor entered cabinet/wall');}
  }
  const legacy=new T.Vector3(b.x,0,b.z);lv.move(legacy,0,0,.6);assert(!lv.blocked(legacy.x,legacy.z,.6),'legacy overlap recovery');
 }
 lv.dispose();
}

console.log('Actual model footprints, cabinet sweeps, player/monster movement, legacy recovery and all-map objective paths passed.');
