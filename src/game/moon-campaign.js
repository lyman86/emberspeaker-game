import { ForgeCampaign } from './forge-campaign.js';
import { OATH_GATES,WITNESS_GATES } from './moon-maps.js';
import { CHAPTERS } from './runs.js';

const routes={
 moon_road:['moonwood'],moon_camp:['camp'],moon_city:['silvercity'],
 moon_wood_return:['moonwood',[26,12]],moon_hall:['oathhall'],
 moon_city_return:['silvercity',[28,12]],oath_camp:['camp'],
};
const locks={
 moon_road:s=>s.seventh.done,moon_city:s=>s.eighth.twins,
 moon_hall:s=>s.eighth.verified,oath_camp:s=>s.eighth.done,
};
const destinations={0:[12,28],1:[11,22],2:[11,18]};
const witnessSteps=['moon_witness_start','moon_witness_stop','moon_witness_finish'];
const routeChoices=[
 {id:'moon_west',route:'west',label:'西线 · 救证人'},
 {id:'moon_east',route:'east',label:'东线 · 取原件'},
];
const intro=[
 ['井中余声','兑现誓言。把活人的名字补齐。'],
 ['罗兰','你答应放他们走。'],
 ['井中余声','你已经给过他们一次去处。再写一次。'],
 ['罗兰','开西门。让他们都出去。'],
 ['薇拉','门在往下落。你抓住印台，我把钟舌带出井。'],
 ['罗兰','等我收剑再靠近。它知道我教过你哪一步。'],
];

export class MoonCampaign extends ForgeCampaign {
 get eighth(){return this.flags.ep8??={};}
 moonAvailable(id){
  if(!(id in routes))return undefined;
  if(this.g.run?.mode==='chapter'&&['moon_road','moon_camp','oath_camp'].includes(id))return false;
  return !locks[id]||!!locks[id](this);
 }
 spawnPoint(id){
  if(id==='moonwood'&&this.eighth.twins)return [26,16];
  if(id==='silvercity'&&this.eighth.city)return [28,36];
  if(id==='oathhall'&&this.eighth.bossDead)return [19,11];
  if(id==='oathhall'&&this.eighth.wheel)return [19,23];
 }
 skipSpawn(spawn){
  const f=this.eighth;
  if(spawn.tag==='wood_west_low'&&(f.west||f.escort>=1))return true;
  if(spawn.tag==='wood_west_high'&&(f.west||f.escort>=2))return true;
  if(spawn.tag==='wood_east'&&(f.east||f.prismSouth))return true;
  return (spawn.tag==='oathroland'&&f.bossDead)||(spawn.tag==='moon_twins'&&f.twins)||super.skipSpawn(spawn);
 }
 async travelMoon(id){
  const g=this.g,f=this.eighth;
  if(!this.moonAvailable(id))return g.ui.prompt({
   moon_road:'先完成熔焰之钟的反鸣',moon_city:'完成一翼的调查，再击败影之双子',
   moon_hall:'在中轴档案台核对三份证据',oath_camp:'先让誓厅记录罗兰的证词',
  }[id]??'独立挑战 · 从菜单返回标题');
  if(this._moonBusy)return;
  this._moonBusy=true;
  try{
   if(id==='moon_road'&&!f.started){
    await g.ui.say([
     ['薇拉','这页写着「领人六十三」。印在那里，人的去处却空着。'],
     ['罗兰','废都西墙还留着见证席。银月人认蜡上的缺口，也认执印人的手。'],
     ['布拉姆','阿缇拉来信说，近十七年仍有人打着同一枚印，把活人送过林子。'],
     ['烬语者','那就把新旧两份放一起看。'],
    ]);
    f.started=true;
   }
   const [map,point]=routes[id];
   await g.loadLevel(map,{point});
   g.save(true);
  }finally{this._moonBusy=false;}
 }
 onTalk(id){
  const g=this.g,f=this.eighth;
  if(id==='atila'){
   if(f.fork&&!f.route)return g.ui.toast('在任务栏选择路线，或点亮阿缇拉两侧的任务灯');
   return this.onTrigger('moon_fork');
  }
  if(id==='moon_witness'&&!f.west)return this.onTrigger(witnessSteps[f.escort??0]);
  const lines={
   moon_vera:['薇拉','阿缇拉在两盏路灯中间。西面是活人的证词，东面是盖印的文书。'],
   city_atila:['阿缇拉','旧底册在西，押解令在东。井里还记着钟响。回来把它们放在一起核对。'],
   city_vera:['薇拉','我认得护送牌上的名字。等查完了，我们再让罗兰解释他的那一份。'],
   oath_vera:['薇拉',f.done?'原本的五枚钟舌都在。我们去找铁羽钟塔。':'用侧面的手轮撤开誓门。场内有四枚刻印，开战前先认位置。'],
   moon_witness:['赛恩','我记得印戒右下角的缺口。我还记得他们换岗时吹的三声哨。'],
  };
  if(id==='roland'&&f.done)return g.ui.say([['罗兰','我把押解日期又抄了一遍。要找失踪者的家人，从这页开始。']]);
  if(id in lines)return g.ui.say([lines[id]]);
  return super.onTalk(id);
 }
 rewardMoon(xp,message){
  const g=this.g;
  if(xp)g.player.gainXp(xp);
  g.audio.play('ms_signal',g.player.pos,.66);
  if(message)g.ui.toast(message);
  this.quest();g.save(true);
 }
 twinsLockHint(){
  const f=this.eighth;
  if(f.west||f.east)return '';
  if(f.route==='west')return '封印中 · 回西侧与赛恩交谈，取得印戒证词';
  if(f.route==='east')return '封印中 · 在东侧断月桥取回蜡封原件';
  return '封印中 · 请在任务栏选择西线或东线';
 }
 completeMoonRoute(route,message){
  this.eighth[route]=true;
  // Touching the arena before collecting the evidence must not consume its entrance trigger.
  this.g.inside.delete('moontwins_intro');
  this.rewardMoon(950,message);
  this.moonSupplies();
 }
 escort(progress){
  const g=this.g,f=this.eighth,lv=g.level;
  const npc=g.npcs.find(n=>n.id==='moon_witness');
  if(!npc?.actor)return;
  const path=(progress===1?[[12,26],[11,25],[11,22]]:[[11,20],[11,18]]).map(([x,z])=>lv.center(x,z));
  const a=npc.actor;
  // The witness walks the cleared route at a visible pace and stops at cover.
  a.locomote('Walking_A',4.2);npc.walking=true;
  f.escortMoving=true;
  this.quest();
  lv.anim.push(dt=>{
   if(g.cinematic)return true;
   const end=path[0],dx=end.x-a.pos.x,dz=end.z-a.pos.z,len=Math.hypot(dx,dz);
   if(len>.12){
    const move=Math.min(len,4.2*dt);
    a.pos.x+=dx/len*move;a.pos.z+=dz/len*move;
    a.face(end.x,end.z);npc.pos.copy(a.pos);
    return true;
   }
   path.shift();
   if(path.length)return true;
   npc.pos.copy(end);a.pos.copy(end);npc.marker.position.set(end.x,3.6,end.z);a.play('Idle');
   npc.walking=false;f.escortMoving=false;f.escort=progress;this.rewardMoon(450,progress===1?'证人到达第一处掩体':'证人已越过北侧石拱');
   return false;
  });
 }
 async onTrigger(id,t){
  if(id in routes)return this.travelMoon(id);
  const g=this.g,u=g.ui,f=this.eighth,lv=g.level;
  if(id==='city_checkpoint'){
   if(!f.city){f.city=true;g.checkpoint=lv.center(28,36);g.save(true);}
   return;
  }
  if(id==='moon_fork'){
   if(f.fork||this._moonBusy)return;
   this._moonBusy=true;
   try{
    await u.say([
     ['阿缇拉','西边有三个活人，能说出他们从哪儿来。东边那份蜡封，能证明是谁下的令。'],
     ['罗兰','先带活人出林。纸上的事我来解释。'],
     ['阿缇拉','你解释过一次。他们的名字就少了一行。'],
     ['烬语者',f.route?'先把选中的那一翼查清楚。另一边，城门开了还能回来。':'点亮一盏灯，或在任务栏选路。另一边，城门开了还能回来。'],
    ]);
    f.fork=true;this.rewardMoon(450);
   }finally{this._moonBusy=false;}
   return;
  }
  const choice=routeChoices.find(route=>route.id===id);
  if(choice&&lv.id==='moonwood'){
   const selected=routeChoices.find(route=>route.route===f.route);
   if(selected)return u.toast(f.twins?'两翼均可探索':`已选择${selected.label}，先完成这条路线`);
   f.route=choice.route;
   const lamp=lv.interactions?.find(t=>t.id===id);
   if(lamp)g.fx.pillar(lamp.pos,choice.route==='west'?'holy':'ice',24,2.4);
   this.rewardMoon(0,choice.route==='west'?'西灯已亮 · 去见证人驿站找赛恩':'东灯已亮 · 前往断月桥转动南棱镜');
   return;
  }
  if(witnessSteps.includes(id)){
   if(!this.canInvestigate('west'))return u.prompt('在岔路点亮西灯');
   if(f.west||this._moonBusy)return;
   if(f.escortMoving)return u.prompt('赛恩正在前往下一处掩体');
   const step=witnessSteps.indexOf(id);
   if(step!==(f.escort??0))return u.prompt('先走完证人的上一段路');
   const pack=step===0?'wood_west_low':'wood_west_high';
   const remaining=g.enemies.filter(e=>e.alive&&e.tag===pack).length;
   if(remaining)return u.toast(`赛恩在等你清路 · 附近还有 ${remaining} 名敌人`);
   if(step<2)return this.escort(step+1);
   if(this._moonBusy)return;
   this._moonBusy=true;
   try{
    await u.say([['赛恩','是那个缺口。具名的牌子入门前就换成了工号，我父亲拿到的是十九。'],['阿缇拉','把十九也写下。让以后查的人找得到他。']]);
    this.completeMoonRoute('west','已取得印戒证词 · 到北侧双子石门开战');
   }finally{this._moonBusy=false;}
   return;
  }
  if(id==='moon_prism_s'||id==='moon_prism_e'||id==='moon_wax'){
   if(!this.canInvestigate('east'))return u.toast('先在岔路点亮东灯');
   if(f.east)return u.toast('押解令蜡封原件已取回');
   const remaining=g.enemies.filter(e=>e.alive&&e.tag==='wood_east').length;
   if(remaining)return u.toast(`先清理断月桥 · 还剩 ${remaining} 名守卫`);
   if(id==='moon_prism_s'){
    if(f.prismSouth)return u.toast('南棱镜已转动 · 接下来转动桥东侧的棱镜');
    f.prismSouth=true;g.fx.pillar(lv.center(39,29),'ice',20,2);this.rewardMoon(450,'南棱镜已转动 · 接下来转动桥东侧的棱镜');
    return;
   }
   if(!f.prismSouth)return u.toast('印柜还没解锁 · 先转动石拱南侧的南棱镜');
   if(id==='moon_prism_e'){
    if(f.prismEast)return u.toast('东棱镜已转动 · 到石拱北侧的印柜取原件');
    f.prismEast=true;g.fx.pillar(lv.center(43,26),'ice',20,2);this.rewardMoon(450,'两枚棱镜已对准 · 到石拱北侧的印柜取原件');
    return;
   }
   if(!f.prismEast)return u.toast('印柜还没解锁 · 再转动断月桥东侧的东棱镜');
   if(this._moonBusy)return;
   this._moonBusy=true;
   try{
    await u.say([['烬语者','蜡印右下有缺口。日期在十七年前，押送目的地是银月废都的月井。'],['薇拉','把封蜡留着。得让罗兰看他自己按过的印。']]);
    this.completeMoonRoute('east','已取回蜡封原件 · 到北侧双子石门开战');
   }finally{this._moonBusy=false;}
   return;
  }
  if(id==='moontwins_intro'){
   if(lv.id!=='moonwood'||f.twins||this._moonBusy)return;
   const locked=this.twinsLockHint();
   if(locked){
    if(g.time>=(this._twinsHintAt??0)){
     this._twinsHintAt=g.time+4;
     u.toast(locked);
    }
    return;
   }
   const twins=g.enemies.filter(e=>e.alive&&e.tag==='moon_twins');
   if(!twins.some(e=>e.asleep))return;
   this._moonBusy=true;
   try{
    if(!f.heardTwins)await u.say([
     ['影之双子 · 洛恩','我守的是门。'],
     ['影之双子 · 希尔','我守的是门后的人。你把他们带进来了。'],
     ['阿缇拉','一位落刀，另一位会露出锁结。命中随即能撕开束线。'],
    ]);
    f.heardTwins=true;
    for(const e of twins)e.asleep=false;
    g.audio.setMood('moon_twins');
    u.banner('影之双子','一人落刀 · 一人显露束结');
    g.save(true);
   }finally{this._moonBusy=false;}
   return;
  }
  if(['city_names','city_order','city_echo','city_crest','city_manifest'].includes(id)){
   if(f[id]||this._moonBusy)return;
   if(g.enemies.some(e=>e.alive&&e.pos.distanceTo(g.player.pos)<9))return u.prompt('先清理证据附近的伏兵');
   const evidence={
    city_names:[['三百年前的底册','七户。每名都要记。七口钟铸毕，封了去处。']],
    city_order:[['十七年前的押解令','签发人罗兰。印记右下断损。仍按七户补足，押送月井。']],
    city_echo:[['月井残响','封门。……仍按七户补足。'],['薇拉','五次开封钟声都留下了回音。第六道空着，运输铅签指向铁羽钟塔。']],
    city_crest:[['护送牌','持牌人为拾钟人厄莱，携幼女薇拉从西门出城。'],['薇拉','母亲把我的名字写全了，连日期和门牌都在。']],
    city_manifest:[['转运清单','铁羽钟塔补交三箱。担保：赤月印。铅签随同齿轮之钟。'],['烬语者','带上抄本。有人替运钟的队伍付过账。']],
   };
   this._moonBusy=true;
   try{
    if(id==='city_echo')g.audio.play('ms_echo',g.player.pos,.8);
    await u.say(evidence[id]);
    f[id]=true;this.rewardMoon(id==='city_echo'?1150:650,'证据已收入记录');
   }finally{this._moonBusy=false;}
   return;
  }
  if(id==='city_bridge'){
   if(!f.bridge){f.bridge=true;lv.openGate('moon_bridge');this.rewardMoon(0,'中轴断桥已放下 · 可直接回到广场');}
   return;
  }
  if(id==='city_match'||id==='city_wrong'){
   if(f.verified||this._moonBusy)return;
   if(!f.city_names||!f.city_order||!f.city_echo)return u.prompt('先带回西翼底册、东翼押解令和月井残响');
   if(id==='city_wrong')return u.prompt('底册距今三百年。签名和印戒缺口来自十七年前的押解令');
   this._moonBusy=true;
   try{
    await u.say([
     ['罗兰','三百年前那份是底册。十七年前这份，是我亲手签的。他们说那些人会活着补上封印。'],
     ['阿缇拉','我父亲也在那一车。过城门工号换了，名字就没进账。'],
     ['罗兰','后来我看过没刮掉的那一份。我早就知道上面少了什么。'],
     ['薇拉','血脉那一栏是我的母亲。'],
     ['阿缇拉','你母亲留过这个手印。她家有王的血。最后一次反鸣需要它。'],
     ['薇拉','那我的血，等我自己说了算。'],
    ]);
    f.verified=true;this.rewardMoon(2450,'文书核对完成 · 月井入口已开启');
   }finally{this._moonBusy=false;}
   return;
  }
  if(id==='oath_memory'){
   if(f.memory||this._moonBusy||g.run?.mode==='boss')return;
   this._moonBusy=true;
   try{ await u.say(intro);f.memory=true;this.rewardMoon(0); }finally{this._moonBusy=false;}
   return;
  }
  if(id==='oath_wheel_w'||id==='oath_wheel_e'){
   if(f.wheel)return;
   if(g.enemies.some(e=>e.alive&&e.pos.distanceTo(g.player.pos)<8))return u.prompt('清理手轮旁的守卫');
   f.wheel=id.endsWith('_w')?'west':'east';
   for(const gate of OATH_GATES)lv.openGate(gate);
   g.checkpoint=lv.center(19,23);
   this.rewardMoon(750,f.route==='west'?'幸存者点亮了西侧撤离灯':'蜡封原件已解除誓厅内锁');
   return;
  }
  if(id==='oathroland_intro'){
   if(lv.id!=='oathhall'||f.bossDead||!g.bossReady||this._moonBusy)return;
   const e=g.enemies.find(e=>e.alive&&e.type==='oathroland');
   const p=g.player.pos;
   if(!e?.asleep||p.x<60||p.x>=100||p.z<36||p.z>=72||!f.wheel&&g.run.mode!=='boss')return;
   this._moonBusy=true;
   try{
    if(!f.heardRoland&&g.run.mode!=='boss')await u.say([
     ['薇拉','五枚钟舌都在我这里。罗兰，把印戒放开。'],
     ['罗兰','那条命令是我签的。等我把它撤掉。'],
     ['井中余声','不得撤令。'],
    ]);
    if(!e.alive||g.level!==lv)return;
    f.heardRoland=true;e.asleep=false;
    if(f.route){
     e.pos.x=f.route==='west'?76:84;
     e.face(p.x,p.z);
    }
    if(g.run.mode!=='boss'){
     // Enter through either arch without leaving the player inside a closing collision tile.
     p.x=Math.max(64.9,Math.min(95.1,p.x));
     for(const gate of OATH_GATES)lv.closeGate(gate);
    }
    g.audio.setMood('moon_duel');u.banner(e.name,'剑路亮起就侧移 · 踩亮印可破招');
   }finally{this._moonBusy=false;}
   return;
  }
  if(id==='oath_testimony'){
   if(!f.bossDead)return u.prompt('罗兰还没能放下剑');
   if(this._moonBusy||f.done)return;
   this._moonBusy=true;
   try{
    if(!f.testified){
     await u.say([
      ['罗兰','我叫罗兰。十七年前的押解令，是我签的。有人给过我时间问清楚，是我没问。'],
      ['阿缇拉','把日期也说一遍。以后谁来查这页，就知道去哪里找名字。'],
      ['薇拉','五枚钟舌都在。齿轮塔还没落下第六响，我们赶得上。'],
      ['烬语者','把手抬起来。离开井边的时候，别再替别人下命令。'],
     ]);
     f.testified=true;g.save(true);
    }
    if(f.reward&&!g.player.addItem(f.reward))return u.prompt('背包已满 · 腾出一格后回来领取罗兰的战利品');
    delete f.reward;
    f.done=true;f.exitWitness=f.route??'east';this.flags.tongues=5;
    this.rewardMoon(3900,'证词已封存 · 获得铁羽钟塔铜签');
    u.banner('第八集 · 月影残林 完','第五道余响 · 下一站：天穹钟塔');
    if(g.run?.mode==='chapter')g.finishRun();
   }finally{this._moonBusy=false;}
   return;
  }
  return super.onTrigger(id,t);
 }
 canInvestigate(route){return this.eighth.route===route||this.eighth.twins;}
 moonSupplies(){
  const g=this.g;
  g.player.potions.hp+=2;g.player.potions.mp+=2;
  g.dropItem(g.rollMoonReward(),g.player.pos);
  g.save(true);
 }
 onKill(e){
  const g=this.g,f=this.eighth;
  if(e.tag==='moon_twins'){
   if(g.enemies.some(other=>other!==e&&other.alive&&other.tag==='moon_twins'))return;
   f.twins=true;g.audio.setMood('moonwood');g.checkpoint=g.level.center(26,16);
   this.rewardMoon(3100,'双子束线已断 · 城门开启，可探索另一翼');
   return;
  }
  if(e.type==='oathroland'){
   if(g.run.mode==='boss'){g.finishRun();return;}
   f.bossDead=true;
   for(const gate of [...OATH_GATES,...WITNESS_GATES])g.level.openGate(gate);
   g.checkpoint=g.level.center(19,12);
   g.audio.setMood('oathhall');this.quest();g.save(true);
   g.ui.toast('去井边的印座，让罗兰亲口撤令');
   return;
  }
  return super.onKill(e);
 }
 onLevel(id){
  const g=this.g,f=this.eighth;
  super.onLevel(id);
  if(id==='moonwood'){
   const npc=g.npcs.find(n=>n.id==='moon_witness');
   if(npc&&f.escort){
    const at=g.level.center(...destinations[f.escort]);
    npc.pos.copy(at);npc.actor.pos.copy(at);npc.marker.position.set(at.x,3.6,at.z);
   }
   f.escortMoving=false;
  }
  if(id==='silvercity'&&f.bridge)g.level.openGate('moon_bridge',{instant:true});
  if(id==='oathhall')this.reopenOath();
  this.quest();
 }
 reopenOath(){
  const g=this.g;
  if(g.level.id==='oathhall'&&g.run?.mode!=='boss'&&(this.eighth.wheel||this.eighth.bossDead)){
   for(const id of OATH_GATES)g.level.openGate(id,{instant:true});
   if(this.eighth.bossDead)for(const id of WITNESS_GATES)g.level.openGate(id,{instant:true});
   else g.checkpoint=g.level.center(19,23);
  }
 }
 guidance(){
  const {level,run}=this.g,f=this.eighth;
  if(run?.mode==='boss'){
   const chapter=CHAPTERS[run.chapter-1];
   return this.guideTo(chapter.boss,chapter.bossName);
  }
  if(level.id==='camp'&&this.seventh.done)return f.done?null:this.guideTo('moon_road');
  if(level.id==='moonwood'){
   if(f.twins)return this.guideTo('moon_city');
   if(f.west||f.east)return this.guideTo('moontwins_intro','双子石门 · 击败影之双子');
   if(f.route==='east'){
    if(!f.prismSouth)return this.guideTo('moon_prism_s','断月桥石拱南侧 · 南棱镜');
    if(!f.prismEast)return this.guideTo('moon_prism_e','断月桥东侧 · 东棱镜');
    return this.guideTo('moon_wax','石拱北侧 · 取出蜡封原件');
   }
   if(f.route==='west'){
    const step=f.escort??0;
    if(!f.escortMoving&&step<2){
     const guard=this.guideTo(step===0?'wood_west_low':'wood_west_high',step===0?'清理见证人驿站的守卫':'清理北面石拱的守卫');
     if(guard)return guard;
    }
    return this.guideTo('moon_witness',f.escortMoving?'跟随赛恩前往掩体':step===2?'与赛恩核对印戒证词':'与赛恩交谈 · 继续护送');
   }
   return this.guideTo('moon_fork','岔路 · 选择东线或西线');
  }
  if(level.id==='silvercity'){
   if(f.verified)return this.guideTo('moon_hall','从月井进入沉月誓厅');
   if(!f.city_names)return this.guideTo('city_names','西翼 · 查阅古代底册');
   if(!f.city_order)return this.guideTo('city_order','东翼 · 查阅押解令');
   if(!f.city_echo)return this.guideTo('city_echo','北侧月井 · 听取残响');
   return this.guideTo('city_match','中轴档案台 · 核对两份文书');
  }
  if(level.id==='oathhall'){
   if(!f.wheel)return this.guideTo(f.route==='east'?'oath_wheel_e':'oath_wheel_w');
   if(!f.bossDead)return this.guideTo('oathroland','誓印厅 · 击败堕誓者罗兰');
   return this.guideTo(f.done?'oath_camp':'oath_testimony');
  }
  return super.guidance();
 }
 quest(){
  const g=this.g,f=this.eighth,id=g.level.id;
  if(g.run?.mode==='boss')return super.quest();
  if(id==='camp'&&this.seventh.done)return g.ui.setQuest(f.done?'第八集 完 · 齿轮塔铜签':'月影残林 · 两份押解令',f.done?'五枚钟舌与罗兰的证词已保存。下一站是<b>铁羽钟塔</b>。':'从营地南面的<b>银月林道</b>前往废都。');
  if(id==='moonwood'){
   g.markNpc('moon_witness',f.route==='west'&&!f.west&&!f.escortMoving);
   for(const choice of routeChoices){
    const lamp=g.level.interactions?.find(t=>t.id===choice.id);
    if(lamp&&f.route===choice.route)lamp.name=choice.route==='west'?'西灯 · 已点亮':'东灯 · 已点亮';
   }
   const cabinet=g.level.interactions?.find(t=>t.id==='moon_wax');
   if(cabinet)cabinet.name=f.east?'查看印柜 · 原件已取回':f.prismEast?cabinet.trigger.label:'查看上锁的印柜';
   const west=f.escortMoving?'等<b>赛恩</b>走到掩体，再和他交谈。':[
    '清理西侧<b>见证人驿站</b>附近的怪物，然后和<b>赛恩</b>交谈。',
    '清理第一处掩体以北的<b>石拱一带</b>，回掩体和<b>赛恩</b>交谈。',
    '在<b>北侧服务道</b>和<b>赛恩</b>交谈，拿到印戒证词。',
   ][f.escort??0];
   const east=f.prismEast?'点击石拱北侧的<b>印柜</b>，取出蜡封原件。':f.prismSouth?'转动断月桥东侧的<b>东棱镜</b>，照亮印柜。':'清理<b>东侧断月桥</b>，先转动石拱南侧的<b>南棱镜</b>。';
   const choosing=!f.route&&!f.west&&!f.east&&!f.twins;
   return g.ui.setQuest('月影残林 · 找到银月废都',f.twins?'北面<b>双子石门</b>已通，可进城或回头调查另一翼。':f.west||f.east?'前往北面<b>双子石门</b>，击败守门的影之双子。':f.route==='west'?west:f.route==='east'?east:'选择一条路线，取得线索后双子才会解封。',choosing?routeChoices:[]);
  }
  if(id==='silvercity'){
   const count=['city_names','city_order','city_echo'].filter(key=>f[key]).length;
   const hint=f.verified?'通过<b>北面的月井</b>进入沉月誓厅。':count===3?'在月井南侧的<b>中轴档案台</b>核对两份文书。':`已取得线索 ${count}/3。清理附近伏兵后，查阅西翼<b>古代底册</b>、东翼<b>押解令</b>，并听取北面<b>月井残响</b>。`;
   return g.ui.setQuest('银月废都 · 核对原件',hint);
  }
  if(id==='oathhall')return g.ui.setQuest('沉月誓厅 · 撤回命令',f.done?'已留下罗兰的证词。印座后的传送门通往营地。':f.bossDead?'前往北端<b>印座</b>，让罗兰留下证词。':f.wheel?'进入<b>誓印厅</b>，击败堕誓者 · 罗兰。':'转动<b>西侧或东侧手轮</b>，开启誓门。');
  return super.quest();
 }
}
