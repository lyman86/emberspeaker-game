import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {dressBossMotion} from '../src/game/boss-motion.js';
import {GameAudio} from '../src/core/audio.js';
import {SALT_BOSS_SOUNDS,ABBESS_SOUNDS,ABBESS_FOLEY,BOSS_LINES,bossVoiceKeys,bossTell,stopBossVoice} from '../src/game/boss-sounds.js';
import {ENEMY_TYPES} from '../src/game/enemy.js';
import {CHAPTERS} from '../src/game/runs.js';
const root=new T.Group(),bone=new T.Bone();bone.name='HairL1';root.add(bone);const e={model:root,pos:new T.Vector3(),facing:0,alive:true};const dispose=dressBossMotion(e);let peak=0;
for(let i=0;i<3600;i++){e.pos.x+=.04;e.facing=Math.sin(i*.03)*Math.PI;e.resetSecondaryMotion();e.secondaryMotion(i%100===0?2:1/60);peak=Math.max(peak,bone.quaternion.angleTo(new T.Quaternion()));assert(bone.quaternion.toArray().every(Number.isFinite));assert(Math.abs(bone.quaternion.length()-1)<1e-6);}
assert(peak>.01&&peak<.16,'secondary motion responds and stays constrained');e.resetSecondaryMotion();assert(bone.quaternion.angleTo(new T.Quaternion())<1e-6,'no accumulated rotation');dispose();dispose();assert.equal(e.secondaryMotion,null);
const manifest=JSON.parse(fs.readFileSync('public/audio/manifest.json'));const hashes=new Set();for(const name of [...SALT_BOSS_SOUNDS,...ABBESS_SOUNDS]){const path=manifest.sfx[name].files[0],b=fs.readFileSync('public/audio/'+path);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WAVE');assert(b.length>22050);hashes.add(b.subarray(44,1044).toString('base64'));}assert.equal(hashes.size,SALT_BOSS_SOUNDS.length+ABBESS_SOUNDS.length,'unique warning and impact waveforms');
const a=new GameAudio(),calls=[];a.ctx={};a.setMood=m=>a.mood=m;a.loadMood=async()=>{};a.loadOverrides=async()=>{a.manifest=manifest;a.pending??=new Map();};a._file=async f=>{calls.push(f);return {};};
await a.prepare('salt_boss',4);assert(SALT_BOSS_SOUNDS.every(n=>a.overrides[n]));assert(!calls.some(f=>f.startsWith('episode6/')));calls.length=0;await a.prepare('winter_boss',6);assert(SALT_BOSS_SOUNDS.every(n=>!a.overrides[n]));assert([...ABBESS_SOUNDS,...ABBESS_FOLEY].every(n=>a.overrides[n]));assert(!calls.some(f=>f.startsWith('episode4/')));await a.prepare('camp',1);assert([...ABBESS_SOUNDS,...ABBESS_FOLEY].every(n=>!a.overrides[n]));
console.log('Boss secondary motion: stable constrained response and disposal; distinct audio waves, chapter preload/release isolation and real release-frame cues passed.');

const bosses=Object.entries(ENEMY_TYPES).filter(([,t])=>t.boss&&t.episode>=3&&t.episode<=8).map(([type])=>({type}));
assert.deepEqual(new Set(bosses.map(e=>e.type)),new Set(Object.keys(BOSS_LINES).filter(type=>ENEMY_TYPES[type].episode<=8)));
assert.equal(bossVoiceKeys([{type:'boss'},{type:'stag'}]).size,0);
assert(!Object.keys(manifest.sfx).some(name=>name.startsWith('bv_stag_')));
for(const {id,boss,bossName} of CHAPTERS.filter(chapter=>chapter.id>=3)){
 const spoken=Object.entries(BOSS_LINES[boss]??{}).filter(([,line])=>line.trim());
 assert(new Set(spoken.map(([,line])=>line)).size>=2,`第 ${id} 集 ${bossName} 至少需要两条不同的战斗台词`);
 const files=new Set(spoken.map(([cast])=>manifest.sfx[`bv_${boss}_${cast}`]?.files[0]).filter(Boolean));
 assert(files.size===spoken.length,`第 ${id} 集 ${bossName} 的每条台词都需要独立的语音文件`);
}
for(const key of bossVoiceKeys(bosses)){
 const path=manifest.sfx[key].files[0];
 assert(path.startsWith('boss-cues/')&&path.endsWith('_room.wav'));
 const data=fs.readFileSync('public/audio/'+path);
 assert.equal(data.toString('ascii',0,4),'RIFF');
 assert(data.length>144000&&data.length<240000,'each recording includes its room decay');
}
await a.prepare('forge_hall',7,[{type:'forgeking'}]);
assert(a.overrides.bv_forgeking_hammer);
assert(!a.overrides.bv_lavagolem_ram,'preload only voices of actors present in this map');
await a.prepare('plague_boss',2,[{type:'stag'}]);
assert.equal(a.bossVoices.size,0);
assert(a.overrides.e_witch&&a.overrides.e_wolf,'鹿王继续加载原版吟唱和低吼');
await a.prepare('boss',1,[{type:'boss'}]);assert(!a.overrides.bv_forgeking_hammer);
const spoken=[],clip={bufs:[{duration:4.33}]};
const actor={type:'ironking',pos:new T.Vector3(),game:{time:3,audio:{overrides:{bv_ironking_volley:clip,bv_ironking_verdict:clip},play(key){spoken.push(key);return {stop(){spoken.push('stop');}};}}}};
bossTell(actor,'volley','swing',.65);
assert.deepEqual(spoken,['bv_ironking_volley'],'the voiced windup replaces its base sound');
assert.equal(actor.battleLine.text,BOSS_LINES.ironking.volley);
assert.equal(actor.battleLine.until,actor.game.time+2,'echo does not extend the subtitles');
stopBossVoice(actor);stopBossVoice(actor);
assert.equal(spoken.filter(key=>key==='stop').length,1);
assert.equal(actor.battleLine.until,actor.game.time);
bossTell(actor,'verdict','swing',.65);
assert.equal(spoken.at(-1),'swing','consecutive casts keep their ordinary warning while speech is on cooldown');
actor.game.time+=10;bossTell(actor,'volley','swing',.65);
assert.equal(spoken.at(-1),'swing','the last voice waits longer so another line can play');
bossTell(actor,'verdict','swing',.65);assert.equal(spoken.at(-1),'bv_ironking_verdict');
delete actor.game.audio.overrides.bv_ironking_volley;
actor.game.time+=10;bossTell(actor,'volley','swing',.65);assert.equal(spoken.at(-1),'swing','missing voice file keeps the warning');
console.log('Boss voice cues: original Stag audio, map-scoped preload, embedded warnings, interruptions and chatter cooldown passed.');

const moonVoices=[];
const roland={type:'oathroland',T:{episode:8},pos:new T.Vector3(),game:{time:10,audio:{
 overrides:{bv_oathroland_kneel:clip,bv_oathroland_return:clip},
 play(key,_,__,options){moonVoices.push([key,options?.voice]);return {stop(){}};},
}}};
bossTell(roland,'kneel','ms_blade',.81);
roland.game.time+=2.97;
bossTell(roland,'return','ms_return',.81);
assert.deepEqual(moonVoices,[['bv_oathroland_kneel',true],['bv_oathroland_return',true]]);
await a.prepare('moonwood',8,[{type:'moontwin_l'},{type:'moontwin_r'}]);
assert(a.overrides.bv_moontwin_l_blade&&a.overrides.bv_moontwin_r_binding);
assert(!a.overrides.bv_oathroland_kneel);
await a.prepare('oathhall',8,[{type:'oathroland'}]);
assert(a.overrides.bv_oathroland_kneel&&a.overrides.bv_oathroland_return);
assert(!a.overrides.bv_moontwin_l_blade&&!a.overrides.bv_moontwin_r_binding);

const mixed=new GameAudio(),gains=[],beds=[];
mixed.overrides.voice={bufs:[{}],pitch:0,gain:1,wet:0};
mixed.ctx={currentTime:1,createBufferSource:()=>({playbackRate:{},connect(){},start(){}})};
mixed.speechDuck={gain:{value:1,cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(v){beds.push(v);},setTargetAtTime(v){beds.push(v);}}};
mixed._out=(vol,pan,wet,rel)=>gains.push({vol,pan,rel});
mixed.play('voice',new T.Vector3(19,0,0),1);
mixed.ctx.currentTime+=1;
mixed.play('voice',new T.Vector3(19,0,0),1,{voice:true});
assert(gains[0].vol<.51&&gains[1].vol>=.675);
assert.equal(gains[1].rel,null);
assert.deepEqual(beds,[.44,1]);
console.log('Silvermoon voices: both first-phase Roland lines, two twin speakers, distance balance and temporary music ducking passed.');
