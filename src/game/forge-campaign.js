import { WinterCampaign } from './winter-campaign.js';
import { ventForge } from './forge.js';

const routes={mine_road:'ironmine',forge_entry:'smelter',forge_mine_return:'ironmine',mine_camp:'camp',forge_camp:'camp'};
const introduction=[
 ['卡尔沃','换班了。报数。'],
 ['烬语者','乌德，三号井。第一个。后面还有六十二个。'],
 ['卡尔沃','我签的字。我还记得乌德下炉前，把手套留给了他弟弟。'],
 ['薇拉','把钟舌交给我。回风闸已经打开，他们有路出去。'],
 ['卡尔沃','我开过一次门。守夜人当着我的面，把门焊死了。'],
 ['烬语者','今天我在门这边。'],
 ['炉中余响','封门，归炉。'],
 ['卡尔沃','炉前领工。最后一班，报到。'],
];
export class ForgeCampaign extends WinterCampaign {
 get seventh(){return this.flags.ep7??={};}
 skipSpawn(spawn){
  const f=this.seventh;
  return (spawn.tag==='lavagolem'&&f.golem)||(spawn.tag==='forgeking'&&f.bossDead)||super.skipSpawn(spawn);
 }
 async onTalk(id){
  const g=this.g,f=this.seventh;
  if(id==='mara'){
   if(!f.mara){
    await g.ui.say([
     ['玛拉','敲三下，叫人别进工作面。敲两下，报出口。那帮家伙被烧成那样，还会敲三下。'],
     ['烬语者','还有活人吗？'],
     ['玛拉','回风巷里有三个。旧铸井昨夜重新开炉，芬恩下去给他们开闸。他的工牌在那辆推车上。'],
     ['薇拉','先给他们开风路。剩下的名字，我们带出去。'],
    ]);
    f.mara=true;g.save();
   }
   g.ui.openShop('minemerchant');return;
  }
  if(id==='forge_vera')return g.ui.say([['薇拉','看脚边的白箭头。炉台有两条冷却走道，开闸前先认好位置。']]);
  return super.onTalk(id);
 }
 async onTrigger(id,t){
  const g=this.g,u=g.ui,f=this.seventh;
  if(id in routes){
   if(g.run?.mode==='chapter'&&['mine_road','mine_camp','forge_camp'].includes(id))return u.prompt('独立挑战 · 从菜单返回标题');
   if(id==='mine_road'&&!this.sixth.done)return u.prompt('黑铁矿道 · 先取回第一代拾钟人的遗书');
   if(id==='forge_entry'&&!(f.golem&&f.rescued))return u.prompt('先救出矿工并击败熔岩巨像');
   if(id==='forge_camp'&&!f.done)return u.prompt('熔焰之钟仍在响');
   if(this._forgeTravel)return;
   this._forgeTravel=true;
   try {
    if(id==='mine_road'&&!f.started){
     await u.say([
      ['薇拉','遗书只剩一个地点清楚。黑铁矿道，旧铸钟炉。四枚钟舌到了这里，全在发热。'],
      ['烬语者','我听见有人通报换班。地表这块铭牌写着，下面的旧铸井封了三十年。'],
      ['薇拉','那就下去，先找到敲门的人。'],
     ]);
     f.started=true;
    }
    if(id==='forge_entry'&&g.level.forgeLift){
     const previous=g.cinematic,lift=g.level.forgeLift,p=g.player;
     p.stop();p.pending=null;p.queued=null;g.cinematic=true;
     g.audio.play('fg_vent',p.pos,.67);g.audio.play('gate',p.pos,.70);
     let time=0;
     g.level.anim.push(dt=>{time+=dt;const f=Math.min(1,time/.86)**2;lift.position.y=-1.45*f;p.pos.y=lift.position.y;return time<.86;});
     await g.wait(.90);p.pos.y=0;g.cinematic=previous;
    }
    await g.loadLevel(routes[id]);this.quest();g.save(true);
   } finally {this._forgeTravel=false;}
   return;
  }
  if(id==='mine_intro'||id==='forge_intro'){
   if(!f[id]){
    f[id]=true;
    u.banner(id==='mine_intro'?'第七集 · 熔心矿坑':'熔炉大厅',id==='mine_intro'?'看见白汽 · 离开铁栅':'凝渣渡台 · 找回铸钟账册');
    if(id==='mine_intro')g.audio.play('fg_knocks',g.player.pos,.67);
    g.save();
   }
   return;
  }
  if(id==='mine_vent'){
   if(f.vent)return u.prompt('主巷的泄压闸已打开');
   f.vent=true;g.level.openGate('mine_vent_gate');g.audio.play('fg_vent',g.player.pos,.83);
   u.toast('主巷泄压 · 回风巷开放');g.player.gainXp(420);this.quest();g.save();return;
  }
  if(id==='mine_rescue'){
   if(f.rescued)return u.prompt('此处有人获救 · 通往升降井');
   if(!f.vent)return u.prompt('先打开主泄压闸');
   if(g.enemies.some(e=>e.alive&&e.pos.distanceTo(g.player.pos)<9))return u.prompt('先清理栅栏附近的怪物');
   if(this._rescuing)return;
   this._rescuing=true;
   try{
    await u.say([['矿工','里面的热气散了。芬恩下去找旧出风口，快上来之前，别关这道闸。'],['薇拉','三个人，玛拉说的数对。沿冷风走，出去找她。']]);
    f.rescued=true;g.player.gainXp(1120);g.audio.play('fg_signal',g.player.pos,.66);this.quest();g.save();
    if(f.golem)g.level.openGate('mine_lift_gate');
   }finally{this._rescuing=false;}
   return;
  }
  if(id==='mine_bypass'){if(!f.bypass){f.bypass=true;g.level.openGate('mine_cache_gate');g.audio.play('fg_vent',g.player.pos,.5);u.toast('旁路通风 · 救生壁龛开放');g.save();}return;}
  if(id==='mine_tags'){
   if(f.tags)return u.prompt('工牌已经取回');
   if(g.enemies.some(e=>e.alive&&e.pos.distanceTo(g.player.pos)<8))return u.prompt('清理壁龛里的矿工和守卫');
   f.tags=true;g.player.gainXp(400);u.toast('已收好三块矿工工牌');g.save();
   await u.say([['薇拉','芬恩把工牌留在出口边。我们带上，玛拉会知道还有谁在下面。']]);return;
  }
  if(id==='golem_intro'||id==='forgeking_intro'){
   const boss=id==='forgeking_intro';
   if(boss&&g.run?.mode==='boss'&&!g.bossReady)return;
   const enemy=g.enemies.find(e=>e.alive&&e.type===(boss?'forgeking':'lavagolem'));
   if(!enemy?.asleep||this._forgeIntro)return;
   if(boss&&g.run?.mode!=='boss'&&(!f.ledger||g.player.pos.z>=52))return;
   this._forgeIntro=true;
   try{
    if(!boss||!f.heardKing)await u.say(boss?introduction:[
     ['玛拉','让它沿轨撞。尽头那台砧子，比它早来这座山。'],
     ['薇拉','看警戒线，横着让开；撞完了再上去。'],
    ]);
    if(!enemy.alive||g.level.id!==(boss?'smelter':'ironmine'))return;
    enemy.asleep=false;
    if(boss){g.player.pos.z=Math.min(50.9,g.player.pos.z);g.level.closeGate('forge_arena_gate');}
    if(boss){f.heardKing=true;g.audio.setMood('forge_boss');g.audio.play('fg_king',enemy.pos,.88);}
    u.banner(enemy.name,boss?'留意白色冷却走道 · 炉阀响时准备横移':'避开冲线 · 撞砧后攻击背部');
   } finally {this._forgeIntro=false;}
   return;
  }
  if(id==='forge_ledger'){
   if(f.ledger)return u.prompt('已取得铸钟账册');
   if(g.enemies.some(e=>e.alive&&e.pos.distanceTo(g.player.pos)<10))return u.prompt('先肃清炉前广场');
   if(this._readingForge)return;
   this._readingForge=true;
   try{
    await u.say([
     ['烬语者','「领人六十三。交炉六十三。」每页的数字都对得上。'],
     ['薇拉','翻到封蜡那一页。原件上有守夜人的印章，和伊瑟拉那本一样。复抄本把它整栏刮掉了。'],
     ['烬语者','夹页上有一行新墨。「旧册已录副，转存银月废都。」有人比我们早来一步。'],
     ['薇拉','带走这一页。把名字也带走。'],
    ]);
    f.ledger=true;g.player.gainXp(1400);this.quest();g.save();
   }finally{this._readingForge=false;}
   return;
  }
  if(id==='forge_ready'){
   if(!f.ledger)return u.prompt('先找到炉前工作面的铸钟账册');
   if(!f.arena){f.arena=true;g.level.openGate('forge_arena_gate');this.quest();g.save();}
   return;
  }
  if(id==='forge_valve_w'||id==='forge_valve_e')return ventForge(g,t);
  if(id==='forge_counter'){
   if(f.done)return u.prompt('熔焰之钟已经沉寂');
   if(!f.bossDead)return u.prompt('炉王仍握着熔焰钟舌');
   if(this._forgeCounter)return;
   this._forgeCounter=true;
   try{
    g.audio.play('fg_counter',g.player.pos,.94);
    g.level.bellSwing=3.1;
    g.after?.(2,()=>g.audio.play('fg_signal',g.player.pos,.38));
    g.fx.glyph(g.player.pos,{tex:'magic1',color:[1.5,.76,.28],r:4.5,dur:2});
    g.fx.pillar(g.player.pos,'holy',37,5);
    await u.say([
     ['卡尔沃','最后一班……点完了吗？'],
     ['烬语者','还有这一页。我带走了。'],
     ['玛拉','两下。出口通了。芬恩在数人，三个都在。'],
     ['薇拉','四枚旧钟舌，加上这一枚。剩下两口钟还在等。'],
     ['烬语者','先去银月废都。让罗兰看签发页。'],
    ]);
    f.done=true;g.level.bellSwing=0;this.flags.tongues=5;g.player.gainXp(2100);u.banner('第七集 · 熔心矿坑 完','第五次反鸣 · 下一站：月影残林');
    this.quest();g.save(true);if(g.run?.mode==='chapter')g.finishRun();
   }finally{this._forgeCounter=false;}
   return;
  }
  return super.onTrigger(id,t);
 }
 async onKill(e){
  const g=this.g,f=this.seventh;
  if(g.run?.mode==='boss'&&e.type==='forgeking'){g.finishRun();return;}
  if(e.tag==='lavagolem'){
   if(f.golem)return;
   f.golem=true;if(f.rescued)g.level.openGate('mine_lift_gate');
   g.ui.toast('升降井清空 · 铁砧上刻着「交炉六十三」');this.quest();g.save();return;
  }
  if(e.tag==='forgeking'){
   if(f.bossDead)return;
   f.bossDead=true;g.level.openGate('forge_arena_gate');g.audio.setMood('forge_hall');g.ui.toast('到炉前拾取钟舌，敲响反鸣');this.quest();g.save(true);return;
  }
  return super.onKill(e);
 }
 onLevel(id){
  super.onLevel(id);
  const f=this.seventh,g=this.g;
  if(id==='ironmine'){
   if(f.vent)g.level.openGate('mine_vent_gate');
   if(f.bypass)g.level.openGate('mine_cache_gate');
   if(f.golem&&f.rescued)g.level.openGate('mine_lift_gate');
  }
  if(id==='smelter'&&f.done)g.level.bellSwing=0;
  if(id==='smelter'&&f.arena&&g.run?.mode!=='boss')g.level.openGate('forge_arena_gate');
  if(id==='ironmine'||id==='smelter'||this.sixth.done)this.quest();
 }
 guidance(){
  const f=this.seventh,id=this.g.level.id;
  if(id==='camp'&&this.sixth.done)return this.guideTo('mine_road');
  if(id==='ironmine'){
   if(!f.vent)return this.guideTo('mine_vent');
   if(!f.rescued)return this.guideTo('mine_rescue','清理回风巷并救出矿工');
   return f.golem?this.guideTo('forge_entry'):this.guideTo('lavagolem','击败熔岩巨像');
  }
  if(id==='smelter'){
   if(!f.ledger)return this.guideTo('forge_ledger');
   if(!f.arena)return this.guideTo('forge_ready');
   if(!f.bossDead)return this.guideTo('forgeking','击败炉王 · 卡尔沃');
   return this.guideTo(f.done?'forge_camp':'forge_counter');
  }
  return super.guidance();
 }
 quest(){
  const g=this.g,f=this.seventh;
  if(g.run?.mode==='boss')return super.quest();
  if(g.level.id==='ironmine')return g.ui.setQuest('熔心矿坑 · 打开回风巷',!f.vent?'扳下西侧的<b>主泄压闸</b>。白汽升起时离开铁栅。':!f.rescued?'打开<b>回风巷救生栅栏</b>，救出矿工。':!f.golem?'沿铁轨抵达升降井，击败<b>熔岩巨像</b>。':'乘北端升降笼去<b>熔炉大厅</b>。');
  if(g.level.id==='smelter')return g.ui.setQuest('熔心矿坑 · 熔焰之钟',!f.ledger?'调查炉前工作面东侧的<b>铸钟账册</b>。':!f.arena?'打开北侧<b>炉厅闸门</b>。':!f.bossDead?'击败<b>炉王 · 卡尔沃</b>。满炉倒灌时站上白箭头走道。':!f.done?'在北面的<b>熔焰之钟</b>取钟舌并敲响反鸣。':'铸钟账册已保存。可返回营地，下一站是<b>银月废都</b>。');
  if(g.level.id==='camp'&&this.sixth.done)return g.ui.setQuest(f.done?'第七集 完 · 铸钟签发页':'下矿 · 熔心矿坑',f.done?'五枚钟舌已收齐一处。账册的下一站是银月废都。':'从营地西南出发，进入<b>黑铁矿道</b>寻找铸钟账册。');
  return super.quest();
 }
}
