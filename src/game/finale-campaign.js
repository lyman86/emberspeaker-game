import { MoonCampaign } from './moon-campaign.js';
import { FINALE_CHAPTERS, FINALE_TIPS, wakeFinale } from './finale-data.js';
import { FINALE_SCENES, FINALE_PREVIOUS as previous } from './finale-maps.js';
import { finaleVerdict } from './finale-scenery.js';

const entries=Object.fromEntries(FINALE_CHAPTERS.map(ch=>[ch.entry,ch]));
const done=(group,state)=>group[0].choice?group.some(q=>state.steps[q.id]):group.every(q=>state.steps[q.id]);

export class FinaleCampaign extends MoonCampaign{
 finale(episode){
  const all=this.flags.finale??={};
  return all[episode]??={steps:{}};
 }
 readyFor(episode){return episode===9?this.eighth.done:this.finale(episode-1).done;}
 stepGroup(scene){const f=this.finale(scene.episode);return scene.groups.find(group=>!done(group,f));}
 finaleAvailable(id){
  const {level,run}=this.g;
  const ch=entries[id];
  if(ch)return run?.mode==='story'&&!!this.readyFor(ch.id);
  const scene=FINALE_SCENES[level?.id];
  if(!scene)return undefined;
  if(run?.mode==='boss')return false;
  if(id===scene.back){
   return run.mode!=='chapter'||FINALE_SCENES[previous[level.id]]?.episode===scene.episode;
  }
  if(id===scene.next[0]){
   const next=FINALE_SCENES[scene.next[1]];
   return !this.stepGroup(scene)&&(run.mode==='story'||next?.episode===scene.episode);
  }
  return undefined;
 }
 skipSpawn(spawn){
  if(spawn.tag){
   for(const ep of FINALE_CHAPTERS)if(this.flags.finale?.[ep.id]?.steps?.[spawn.tag])return true;
  }
  return super.skipSpawn(spawn);
 }
 async arriveFinale(id,point){
  const g=this.g;
  await g.loadLevel(id,{point});
  await this.finaleOpening(id);
  g.save(true);
 }
 async finaleOpening(id){
  const scene=FINALE_SCENES[id];
  if(!scene?.entry||this.finale(scene.episode).started)return;
  const opening=[...scene.entry];
  const witness=this.eighth.exitWitness;
  if(scene.episode===9&&witness)opening.push(witness==='west'
   ?['赛恩','我替罗兰送来了人证。维修员的签名是借来的，先查账。']
   :['阿缇拉','蜡封副本与铜签吻合。把假维护单夹到原件后面，对日期就能查出破绽。']);
  await this.g.ui.say(opening);
  this.finale(scene.episode).started=true;
 }
 async travelFinale(id,scene,levelId){
  const g=this.g,e=entries[id];
  if(!this.finaleAvailable(id))return g.ui.toast(e?'前一集主线尚未完成':'完成本区域的当前目标后再前进');
  if(this.finaleBusy)return;
  this.finaleBusy=true;
  try{
   if(e)return await this.arriveFinale(e.start);
   if(id===scene.next[0])return await this.arriveFinale(scene.next[1]);
   const before=previous[levelId],other=FINALE_SCENES[before];
   const same=other?.episode===scene.episode;
   return await this.arriveFinale(same?before:'camp',same?[other.next[2],other.next[3]+2]:undefined);
  }finally{this.finaleBusy=false;}
 }
 onTalk(id){
  const scene=FINALE_SCENES[this.g.level.id];
  if(scene?.groups.some(group=>group.some(q=>q.npc&&q.id===id)))return this.onTrigger(id);
  return super.onTalk(id);
 }
 async onTrigger(id,t){
  const g=this.g,lv=g.level,scene=FINALE_SCENES[lv?.id],u=g.ui;
  if(entries[id]||scene&&(id===scene.back||id===scene.next[0]))return this.travelFinale(id,scene,lv.id);
  if(!scene)return super.onTrigger(id,t);
  const wake=id.startsWith('finale_wake_');
  if(!wake&&!scene.groups.some(group=>group.some(q=>q.id===id)))return super.onTrigger(id,t);
  if(this.finaleBusy)return;
  const stage=this.stepGroup(scene),bossRun=g.run.mode==='boss';
  if(bossRun){
   if(!wake||!g.bossReady)return;
   const enemy=g.enemies.find(e=>e.alive&&wakeFinale(e.type)===id);
   if(enemy?.asleep)this.awakenFinale(enemy,false);
   return;
  }
  const q=stage?.find(q=>(wake?wakeFinale(q.enemy):q.id)===id);
  if(!q||this.finale(scene.episode).steps[q.id]){
   if(!wake)u.toast('先完成当前任务中的前置目标');
   return;
  }
  if(wake){
   const e=g.enemies.find(e=>e.alive&&e.tag===q.id);
   if(!e?.asleep||e.pos.distanceTo(g.player.pos)>14||!lv.clear(e.pos.x,e.pos.z,g.player.pos.x,g.player.pos.z,.16))return;
   this.finaleBusy=true;
   try{
    if(q.lines.length&&!this.finale(scene.episode).steps['heard_'+q.id]){
     await u.say(q.lines);
     this.finale(scene.episode).steps['heard_'+q.id]=true;
    }
    if(e.alive&&g.level===lv)this.awakenFinale(e,true);
    g.save(true);
   }finally{this.finaleBusy=false;}
   return;
  }
  const remaining=q.guard?g.enemies.filter(e=>e.alive&&e.tag===q.guard).length:0;
  if(remaining)return u.toast('清除附近看守 · 剩余 '+remaining);
  this.finaleBusy=true;
  try{
   let lines=q.lines;
   if(q.finish&&scene.episode===12){
    const proof=this.finale(10).steps.dusk_trial?'薄暮城的露娜送来她愿意签下的证词。':'薄暮城送来交割账的两枚印拓。';
    lines=[...lines,['罗兰',proof+'我把裂隙撤离者的名字刻在下方。'],['阿缇拉',q.id==='last_seal'?'清册第一行留给自愿接任的值夜人。王城的门，从今夜起向外开。':'钟停了。清册刻在两面城门上。下一代人会从门下走过，知道这些人曾经活着。']];
   }
   if(lines.length)await u.say(lines);
   const f=this.finale(scene.episode);
   f.steps[q.id]=true;
   g.player.gainXp(q.finish?2800:840);
   const choice=g.level.interactions.find(t=>t.id===q.id);
   if(choice)choice.name='已完成 · '+q.label;
   g.fx.pillar(choice?.pos??g.player.pos,scene.episode===10?'blood':'holy',q.finish?68:28,q.finish?6:3.5);
   g.audio.play('fa_'+scene.episode+'_break',choice?.pos??g.player.pos,.66);
   if(q.finish){
    f.done=true;
    if(scene.episode===9||scene.episode===10)this.flags.tongues=6;
    if(scene.episode===12){
     f.ending=q.id==='last_seal'?'seal':'release';this.flags.tongues=7;
     finaleVerdict(g,f.ending==='seal');
     u.banner(q.id==='last_seal'?'结局 · 黎明守钟人':'结局 · 无钟之晨','七时之钟 · 主线已完成');
    }else u.banner(FINALE_CHAPTERS[scene.episode-9].title+' · 完成','前方传送门已开启');
   }else if(!this.stepGroup(scene))u.banner('通道已开启',scene.next[4]);
   this.refreshFinaleWakes(scene);
   this.quest();g.save(true);
   if(q.finish&&g.run.mode==='chapter'){
    if(scene.episode===12)await g.wait(2.2);
    g.finishRun();
   }
  }finally{this.finaleBusy=false;}
 }
 awakenFinale(e,checkpoint){
  const g=this.g,s=FINALE_SCENES[g.level.id];
  e.asleep=false;e.state='chase';
  if(checkpoint&&s.arena!=null&&FINALE_TIPS[e.type]){
   g.checkpoint=g.level.center(s.arena,15);
  }
  if(FINALE_TIPS[e.type])g.audio.setMood('finale_'+s.episode+'_boss');
  g.ui.banner(e.name,FINALE_TIPS[e.type]??'离开地面的预警，再抓住收势');
 }
 onLevel(id){
  super.onLevel(id);
  const scene=FINALE_SCENES[id];
  if(!scene)return;
  const f=this.finale(scene.episode),interactions=this.g.level.interactions;
  for(const q of scene.groups.flat()){
   const target=interactions.find(t=>t.id===q.id);
   if(f.steps[q.id]&&target)target.name='已完成 · '+q.label;
  }
 }
 onKill(enemy){
  const {level,run}=this.g;
  const scene=FINALE_SCENES[level.id];
  if(!scene||!scene.groups.flat().some(q=>q.id===enemy.tag&&q.enemy))return super.onKill(enemy);
  if(run.mode==='boss'){this.g.finishRun();return;}
  this.finale(scene.episode).steps[enemy.tag]=true;
  if(FINALE_TIPS[enemy.type])this.g.audio.setMood(level.spec.audio);
  this.refreshFinaleWakes(scene);
  this.quest();this.g.save(true);
 }
 refreshFinaleWakes(scene){
  for(const q of this.stepGroup(scene)??[])if(q.enemy)this.g.inside.delete(wakeFinale(q.enemy));
 }
 guidance(){
  const {level,run}=this.g;
  if(run?.mode==='boss')return super.guidance();
  const scene=FINALE_SCENES[level.id];
  if(level.id==='camp'&&this.eighth.done){
   const next=FINALE_CHAPTERS.find(c=>!this.finale(c.id).done);
   return next?this.guideTo(next.entry):null;
  }
  if(!scene)return super.guidance();
  const group=this.stepGroup(scene);
  if(!group)return this.guideTo(scene.next[0]);
  const f=this.finale(scene.episode),q=group.find(q=>!f.steps[q.id]);
  const guard=q.guard&&this.guideTo(q.guard,'清除目标附近的看守');
  return guard||this.guideTo(q.enemy??q.id,q.label);
 }
 quest(){
  const g=this.g,{level,run}=g,scene=FINALE_SCENES[level.id];
  if(run?.mode==='boss'){
   const ch=FINALE_CHAPTERS.find(c=>c.id===run.chapter);
   return ch?g.ui.setQuest('Boss 挑战 · '+ch.title,FINALE_TIPS[ch.boss]):super.quest();
  }
  if(level.id==='camp'&&this.eighth.done){
   const chapter=FINALE_CHAPTERS.find(ch=>!this.finale(ch.id).done);
   return chapter?g.ui.setQuest(chapter.title,'在营地小地图查看通往<b>'+FINALE_SCENES[chapter.start].name+'</b>的出口。')
    :g.ui.setQuest('七时之钟 · 终幕已完成',this.finale(12).ending==='seal'?'王城仍有钟声。自愿值夜的人开始轮值。':'王城再无献祭的钟声。城门上的清册向所有人开放。');
  }
  if(!scene)return super.quest();
  const group=this.stepGroup(scene),f=this.finale(scene.episode);
  if(!group)return g.ui.setQuest(scene.name+' · 已完成',scene.next[4]);
  const current=group.filter(q=>!f.steps[q.id]);
  return g.ui.setQuest(scene.name+' · '+(group[0].choice?'自行选择':current[0].label),
   group[0].choice?current.map(q=>'<b>'+q.label+'</b>　'+q.description).join('<br>'):
    group.length>1?'<b>进度 '+(group.length-current.length)+' / '+group.length+'</b>。'+current[0].description:current[0].description);
 }
}
