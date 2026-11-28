import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Assets} from '../src/core/assets.js';
import {Actor} from '../src/game/actor.js';
import {PROFILES} from '../src/game/models.js';
import {dressWinterEnemy} from '../src/game/winter-enemies-art.js';
import {dressSaltQueen} from '../src/game/salt-queen-art.js';
import {levelResources,MENU_RESOURCES} from '../src/game/resources.js';
import {LEVELS} from '../src/game/maps.js';
import {abbessFootfall} from '../src/game/winter.js';
// Use shipped skin weights, meshes and animations; only browser image decoding is stubbed.
const loader=new GLTFLoader().register(p=>{const get=p.getDependency.bind(p);p.getDependency=(t,i)=>t==='texture'?Promise.resolve(new T.Texture()):get(t,i);return {name:'TEST_TEXTURE'};});
const assets=new Assets(),env=new T.Texture();let borrowedDisposed=0;env.addEventListener('dispose',()=>borrowedDisposed++);
for(const key of ['snowyeti','winterabbess','saltqueen']){
 const file=PROFILES[key].file,b=fs.readFileSync('public/assets/mx/'+file+'.glb'),g=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');assets.gltf.set('mx:'+file,g);
 assert.equal(PROFILES[key].animations,'model');assert(b.length<3*1024*1024,'bounded chapter download');
 const actor=new Actor({assets,gear:{env}},key);if(key==='saltqueen')for(const m of actor.mats){assert(!m.transparent&&m.depthWrite,'body and hair must depth-test without per-mesh blend sorting');}let skins=0,draws=0,tris=0;actor.model.traverse(o=>{if(o.isMesh){draws++;tris+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;if(o.isSkinnedMesh){skins++;assert(o.skeleton.bones.length>=10);}}});assert(skins>0);assert(draws<16);assert(tris<90000);
 for(const name of Object.keys(PROFILES[key].map)){
  const clip=actor.clips[name];assert(clip?.tracks.length,key+' '+name+' has native tracks');actor.mixer.stopAllAction();const action=actor.mixer.clipAction(clip);action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();
  for(const f of [.001,.25,.5,.75,.995]){actor.mixer.setTime(clip.duration*f);actor.model.updateMatrixWorld(true);actor.model.traverse(o=>{assert(o.matrixWorld.elements.every(Number.isFinite));o.skeleton?.update();});const box=new T.Box3().setFromObject(actor.model,true),size=box.getSize(new T.Vector3());assert(size.toArray().every(v=>Number.isFinite(v)&&v>0&&v<20),key+' '+name+' skin remains bounded');}
 }
 actor.mixer.stopAllAction();actor.mixer.clipAction(actor.clips.Idle).play();actor.mixer.setTime(.01);actor.model.updateMatrixWorld(true);actor.model.traverse(o=>o.skeleton?.update());const box=new T.Box3().setFromObject(actor.model,true);assert(Math.abs(box.min.y)<.03);assert(box.max.y/actor.model.scale.y>2&&box.max.y/actor.model.scale.y<2.3,key+' feet and scale match actor origin');
 if(key==='winterabbess'){
  const walk=actor.clips.Running_A, speed=assets.groundSpeed(key);
  actor.mixer.stopAllAction();actor.mixer.clipAction(walk).play();
  const boot=actor.bone('footR'),tip=actor.bone('ScytheTip'),grip=actor.bone('handR');
  assert(boot&&tip&&grip);
  const sample=at=>{
   actor.mixer.setTime(at*walk.duration);actor.model.updateMatrixWorld(true);
   return boot.getWorldPosition(new T.Vector3());
  };
  const a=sample(.08),b=sample(.45),swing=sample(.8);
  assert(b.z<a.z-.45&&Math.abs(b.y-a.y)<.025,'planted boot moves back at constant height');
  assert(swing.y>a.y+.10,'lifted foot clears the ground');
  assert(Math.abs((a.z-b.z)/(.37*walk.duration)-speed)<.11,'walk playback matches the exported stride');
  const cues=[];
  const e={...actor,bone:actor.bone.bind(actor),duration:()=>walk.duration,game:{audio:{play:(name,pos)=>cues.push([name,pos.x])}}};
  e.current={time:.42*walk.duration};abbessFootfall(e,.38*walk.duration);
  e.current.time=.55*walk.duration;abbessFootfall(e,.49*walk.duration);
  e.current.time=.02*walk.duration;abbessFootfall(e,.97*walk.duration);
  assert.deepEqual(cues.map(c=>c[0]),['wa_step','wa_step']);
  assert(cues[0][1]>cues[1][1],'footstep location alternates left and right');
  const leeway=tip.getWorldPosition(new T.Vector3()).distanceTo(grip.getWorldPosition(new T.Vector3()));
  actor.playTimed('sanctumCleave',1.15);
  actor.updateVisual(1.15);
  actor.model.updateMatrixWorld(true);
  assert(Math.abs(tip.getWorldPosition(new T.Vector3()).distanceTo(grip.getWorldPosition(new T.Vector3()))-leeway)<.001,'blade stays rigidly bound to grip during swing');
 }
 actor.type=key;if(key==='saltqueen'){
  const dispose=dressSaltQueen(actor);
  assert(actor.mats.every(m=>m.envMap===env&&m.envMapIntensity===.7));
  dispose();dispose();
 }else{dressWinterEnemy(actor);actor.winterArtUpdate(.1);if(key==='winterabbess'){
  const mist=actor.root.getObjectByName('Abbess back mist');
  assert(mist&&mist.visible&&mist.count<=24);
  assert(mist.instanceMatrix.array.every(Number.isFinite));
  let released=0;mist.geometry.addEventListener('dispose',()=>released++);
  actor.winterArtDispose();actor.winterArtDispose();
  assert.equal(released,1);assert.equal(mist.parent,null);
 }else{actor.winterArtDispose();actor.winterArtDispose();}}
 assert.equal(borrowedDisposed,0,'costumes do not destroy shared environment textures');
 for(const m of actor.mats)m.dispose();
 assert(!MENU_RESOURCES.models.includes('mx:'+file));
}
for(const [map,expected] of [['camp',[]],['frostpass',['snowbeast']],['monastery',['winter_abbess_mist']],['salttomb',['salt_sovereign']]]){const spec=LEVELS[map]?.();assert(spec,map+' factory');const models=levelResources(spec,'mage').models;for(const file of ['snowbeast','winter_abbess_mist','salt_sovereign'])assert.equal(models.includes('mx:'+file),expected.includes(file),map+' only loads its own replacement characters');}
console.log('Complete replacement characters: actual skinned poses, native clips, draw/download bounds, feet alignment, shared texture ownership and chapter-only loading passed.');

{
 const data=fs.readFileSync('public/assets/mx/oathroland.glb');
 assert(data.length<3*1024*1024,'Roland stays within the chapter model budget');
 assets.gltf.set('mx:oathroland',await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),''));
 const actor=new Actor({assets},'oathroland'),tip=actor.bone('RolandEdgeTip'),heel=actor.bone('RolandEdgeHeel');
 const backFoot=actor.bone('mixamorigLeftFoot');
 assert(tip&&heel&&backFoot);
 const moves=[['oathParry',.42],['oathThrust',.48],['oathPress',.60],['oathDraw',.52],['oathVerdict',.58],['oathBackCut',.46]];
 const axis=()=>tip.getWorldPosition(new T.Vector3()).sub(heel.getWorldPosition(new T.Vector3()));
 const directions=[];
 for(const [name,wind] of moves){
  assert(actor.duration(name)<.8,name+' finishes within 0.8 seconds at the authored rate');
  actor.mixer.stopAllAction();actor.current=null;
  actor.playTimed(name,wind);
  actor.updateVisual(0);
  const boot=backFoot.getWorldPosition(new T.Vector3());
  for(let f=0;f<60;f++){
   actor.updateVisual(wind/60);
   assert(Math.abs(axis().length()-1.01*actor.model.scale.x)<.005,'blade ribbon markers stay on the steel');
   const delta=backFoot.getWorldPosition(new T.Vector3()).sub(boot);
   assert(Math.hypot(delta.x,delta.z)<.13,name+' keeps the rear boot planted: '+delta.toArray());
  }
  assert(Math.abs(actor.current.time-actor.duration(name)*actor.releaseAt(name))<.003,name+' reaches its authored contact frame on the gameplay beat');
  const strike=axis().normalize();
  directions.push(strike);
 }
 assert(directions[1].z>.93,'the prism strike is a forward thrust');
 assert(directions[2].y<-.92,'the binding drives the blade towards the floor');
 assert(directions[3].x<-.8&&directions[4].y<-.42&&directions[5].x>.83,'the forward and reverse cuts sweep in opposite directions around the descending verdict');
 actor.dispose();
 console.log('Roland: six brief native sword actions, planted rear foot, rigid trail anchors and synchronized release beats passed.');
}
