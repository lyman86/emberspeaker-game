import { FINALE_CHAPTERS, FINALE_STYLE, FINALE_TIPS, wakeFinale } from './finale-data.js';

const visit=(id,x,z,label,description,lines=[],more={})=>({id,x,z,label,description,lines,...more});
const duel=(id,type,x,z,label,description,lines=[])=>visit(id,x,z,label,description,lines,{enemy:type});
const speech=(...lines)=>lines;
const ward='灰冠之王';
const c=(line)=>['烬语者',line];
const v=(line)=>['薇拉',line];
const r=(line)=>['罗兰',line];
const district=(x,z,rooms)=>[
 [x-4,z+23,x+4,z+28],[x-2,z+19,x+2,z+23],[x-8,z+11,x+8,z+19],
 [x-3,z+5,x+3,z+11],[x-7,z,x+7,z+5],...rooms,
];
const arena=(x)=>[
 [x-6,9,x+6,19,':'],[x-2,19,x+2,25],[x-12,25,x+12,31],
 [x-2,31,x+2,36],[x-7,36,x+7,42],
 [x-14,24,x-9,38],[x+9,24,x+14,38],[x-9,36,x+9,38],
 [x-3,6,x+3,9],
];

export const FINALE_SCENES={
 skybridge:{episode:9,name:'铁羽高架',start:[28,45],layout:district(28,17,[
  [8,32,21,43],[21,35,27,37],[35,30,49,41],[29,33,35,35],[12,23,15,33],[40,21,43,32],[13,22,26,25],[30,22,41,25],
 ]),back:'sky_camp',next:['sky_lift','clockworks',28,18,'乘铁羽升降台去工坊'],
 groups:[
  [visit('sky_west',13,37,'卸下西侧吊索配重','清除木偶兵，再拨开掣轮。',speech(['赛恩','这趟货我看过。死者的工号写在名册上，维护签名写的是个活人。']),{guard:'sky_west'}),
   visit('sky_east',44,35,'锁住东侧平衡轮','沿东面高架，清除看守并锁住配重。',speech([ '铁羽维修员','我们能看守第六响，却不能叫它彻底停下。擒纵在楼上。']),{guard:'sky_east'})],
 ],patrols:[[26,41],[31,36],[18,37,'sky_west'],[12,39,'sky_west'],[40,35,'sky_east'],[46,39,'sky_east'],[14,27],[42,26],[24,23],[31,19]],
 entry:speech(v('月井听到的第六声仍然空着。手里这枚铜签，是他们把活人写进运单时钤的印。'),r('我认得钤印的人。今天我跟着你，认人也认路。'))},
 clockworks:{episode:9,name:'铁羽两翼工坊',start:[27,46],layout:district(27,18,[
  [7,30,20,43],[19,34,25,36],[34,30,48,44],[29,34,35,36],[11,22,14,31],[40,22,43,32],[13,22,25,24],[29,22,42,25],
 ]),back:'works_return',next:['works_upper','clockvault',27,18,'乘内梯直达齿轮大厅'],
 groups:[
  [visit('gear_ledger',10,34,'核查西翼转运账','取到原始运单，记下收货方的红印。',speech(c('薄暮城，血连审判所。每一车都用同一枚签名，还有一条没填的活人额度。')),{guard:'gear_ledger'}),
   visit('gear_escapement',44,34,'校验东翼擒纵样本','用断掉的轮齿比对维护单。',speech(v('维修日期早了一年。有人用一份假维护单教机器重放开封的响声。')),{guard:'gear_escapement'})],
  [duel('gear_guard','copperblade',27,24,'击败红铜执刃者','挡板亮线后向两侧走，等它停摆时反击。',speech(['红铜执刃者','第六响只许迟到，不许缺席。']))],
 ],patrols:[[25,43],[30,39],[12,37,'gear_ledger'],[16,33,'gear_ledger'],[40,36,'gear_escapement'],[46,38,'gear_escapement'],[12,25],[42,26],[24,27],[32,27]]},
 clockvault:{episode:9,name:'齿轮大厅',start:[27,41],arena:27,layout:arena(27),back:'vault_return',next:['clock_to_dusk','duskcity',27,6,'沿盗钟舌的商路前往薄暮城'],
 groups:[
  [duel('gear_boss','clockmaster',27,11,'击败钟表匠科尔兹',FINALE_TIPS.clockmaster,speech(['科尔兹','我每推迟一刻，那些死者就多活一刻。谁告诉你停钟就是救命？'],v('你推着走的是响声，不是人。看看运单上的押解人数。'),['科尔兹','把那张纸放下。我的齿轮不认名字。']))],
  [visit('gear_counter',26,7,'用齿轮钟舌敲响第六次反鸣','带着五枚钟舌靠近反鸣台，解除擒纵。',speech(c('六声到此为止。把齿轮停在这一刻。'),v('铜廊有人。刚才擦肩过去的红袍拿走了齿轮钟舌！看门上的红印，他们向薄暮城去了。')),{finish:true})],
 ],patrols:[[22,36],[32,39],[17,31],[36,33],[24,27],[31,27]]},

 duskcity:{episode:10,name:'薄暮城',start:[25,46],layout:district(25,18,[
  [6,30,17,43],[17,33,24,36],[32,31,46,44],[26,34,33,36],[8,22,12,31],[38,22,42,34],[11,22,23,25],[26,22,39,25],
 ]),back:'dusk_camp',next:['dusk_sluice','bloodcanal',25,19,'穿过宵禁门进入血连运河'],
 groups:[
  [visit('dusk_trial',11,35,'公开听取债户证词','保护在广场等候出庭的债户。',speech(['债户露娜','她说我能赎回父亲。然后账页把父亲的名字换成了我弟弟。'],v('你的名字会出现在抄本上。你愿意签，我们才写。')),{choice:true,guard:'dusk_trial',npc:'redwitness'}),
   visit('dusk_books',42,35,'走暗渠查封交割账','夺取宵禁巡队背后的交割账册。',speech(c('齿轮钟舌用来替旧债担保。下一笔转运不走海路，去深渊裂隙。'),v('把正反两次盖印都抄下来。城里至少有人能证明账是改过的。')),{choice:true,guard:'dusk_books'})],
 ],patrols:[[24,41],[29,36],[12,38,'dusk_trial'],[9,32,'dusk_trial'],[39,39,'dusk_books'],[44,33,'dusk_books'],[11,26],[40,26],[25,25],[31,22]],
 entry:speech(['薄暮城告示','血连法庭暂停提审。债户可递上一条活契，换取亲属的旧契。'],v('先带走愿意作证的人，或拿到他们的钱从哪儿来的账本。两样都能进审判所。'))},
 bloodcanal:{episode:10,name:'血连运河',start:[26,47],layout:district(26,19,[
  [7,37,22,44],[12,27,16,38],[16,28,23,31],[30,37,46,44],[39,27,43,38],[29,28,41,31],[9,23,19,28],[36,22,47,28],[19,23,24,25],[29,23,37,25],
 ]),back:'canal_return',next:['canal_court','bloodcourt',26,19,'沿放水后的北廊进入审判所'],
 groups:[
  [visit('canal_west',12,25,'关闭西岸血渠闸','清理西岸控制室，关掉血水。',speech(['城中守闸人','这股水不是为了挡不死族。水闸下面就是他们关证人的地方。']),{guard:'canal_west'}),
   visit('canal_east',43,25,'打开东岸泄洪闸','清理东闸后把水引到废渠。',speech(v('他们走得掉了。下一次要开的是法庭的门。')),{guard:'canal_east'})],
 ],patrols:[[21,42],[31,41],[13,34],[41,33],[11,27,'canal_west'],[16,25,'canal_west'],[39,26,'canal_east'],[45,27,'canal_east'],[23,31],[26,23]]},
 bloodcourt:{episode:10,name:'血连审判所',start:[25,41],arena:25,layout:arena(25),back:'court_return',next:['court_to_rift','ashwaste',25,6,'循运单进入灰烬荒原'],
 groups:[
  [duel('blood_guard','bloodduke',25,28,'击败血剑公爵','躲开冲锋锁线，别被逼进边廊。',speech(['血剑公爵','法庭不审恩情。它只要一份等价的血。']))],
  [duel('blood_boss','camilla',25,11,'击败血月女爵卡米拉',FINALE_TIPS.camilla,speech(['卡米拉','我求了十八年。只有这口钟还记得我女儿换给了谁。'],c('名字我会记。钟舌必须还回来，拿别人抵过去的债也必须停。'),['卡米拉','那就让血月看看，你会为陌生人偿几次。']))],
  [visit('recover_gear',24,7,'取回齿轮钟舌与运单','在判决台解除血契并取走钟舌。',speech(v('钟舌在。债契原签还连着最后一口钟。它已经被运去裂隙。'),c('贴副本在外墙，把旧契交给债户。由他们决定怎么留下证词。')),{finish:true})],
 ],patrols:[[20,37],[30,38],[14,33],[37,33],[20,28],[30,28]]},

 ashwaste:{episode:11,name:'灰烬荒原',start:[28,46],layout:district(28,18,[
  [7,29,20,43],[19,34,25,36],[35,31,48,46],[31,34,36,37],[12,22,16,30],[41,22,45,32],[14,22,26,25],[31,23,43,26],
 ]),back:'waste_camp',next:['waste_rift','riftdeep',28,18,'从信号塔下的坡道进入深渊裂隙'],
 groups:[
  [visit('ash_route',12,35,'拉开西部避难索','清除畸变兽，保住避难所的去路。',speech(['避难所领队','上一次是号角让我们藏起来。今晚让我们听铃声出来。']),{guard:'ash_route'}),
   visit('ash_signal',43,36,'接续东段撤离信号','点亮信标，引导被隔在断面的平民。',speech(r('放灯的人先走。我知道命令怎么念，这次我自己断后。')),{guard:'ash_signal'})],
 ],patrols:[[24,42],[31,36],[11,38,'ash_route'],[16,32,'ash_route'],[39,39,'ash_signal'],[45,33,'ash_signal'],[14,25],[43,28],[23,24],[33,24]],
 entry:speech(v('乌列尔想切断整条运钟道。下方还有搬运工和孩子，路断了他们回不来。'),c('先让人活着上来。末钟的事我们来解决。'))},
 riftdeep:{episode:11,name:'深渊裂隙',start:[27,47],layout:district(27,19,[
  [8,34,21,45],[21,35,26,37],[32,35,48,46],[27,36,33,39],[9,22,17,35],[39,22,47,35],[16,22,25,25],[29,24,40,27],
 ]),back:'rift_return',next:['rift_roadway','bellroad',27,19,'沿露出的旧运钟道进入王城边界'],
 groups:[
  [visit('rift_west',12,26,'截断西侧维系锚','让西岩壁的牵引力离开桥面。',speech(c('第一处锚松了，石阶还立得住。')),{guard:'rift_west'}),
   visit('rift_east',44,27,'截断东侧维系锚','先清掉附在晶体背面的深渊魔。',speech(v('拉索里有被献祭的人留下的声音。他们还在喊自己的名字。')),{guard:'rift_east'}),
   visit('rift_spine',27,34,'截断中轴回流锚','汇合到中轴，关掉坠落的回流。',speech(c('撤离道接通了。等人通过，再去见设锚的人。')),{guard:'rift_spine'})],
  [duel('rift_guard','voidjudge',27,24,'击败空虚审判者','穿过他留下的窄线间隙，在收招时还击。',speech(['空虚审判者','你救得了眼前一人，救不了还未响起的那一声。']))],
 ],patrols:[[23,44],[30,41],[12,30,'rift_west'],[16,25,'rift_west'],[44,32,'rift_east'],[43,25,'rift_east'],[26,35,'rift_spine'],[29,33,'rift_spine'],[22,24],[31,26]]},
 bellroad:{episode:11,name:'王城运钟道',start:[28,41],arena:28,layout:arena(28),back:'road_return',next:['road_to_crown','crownwalls',28,6,'沿车辙进入王城外环'],
 groups:[
  [duel('rift_boss','uriel',28,11,'击败乌列尔',FINALE_TIPS.uriel,speech(['乌列尔','末钟一响，人人都仰头等死。我宁愿把路和自己一并烧掉。'],r('我也拿这句话签过命令。你下去看，下面坚持活下来的人会告诉你还有第三条路。'),['乌列尔','你们去王座前当面问他，那些被牺牲的人能不能自己选。']))],
  [visit('ash_manifest',27,7,'取走末钟运单与反鸣刻页','从翻倒的运钟架取走两份刻文。',speech(v('重封还能听见他们的名字。销毁王魂，连钟里的声音也会一起离开。'),c('不替他们先下判断。我们把两道办法都带到王座前。')),{finish:true})],
 ],patrols:[[23,37],[33,40],[17,31],[39,33],[23,27],[34,28]]},

 crownwalls:{episode:12,name:'王城外环',start:[26,48],layout:district(26,20,[
  [5,30,18,45],[17,34,25,37],[33,30,47,46],[28,34,35,37],[9,23,14,31],[39,23,44,32],[12,23,24,25],[30,23,42,25],
 ]),back:'walls_camp',next:['walls_palace','crownpalace',26,20,'走撤离门进入灰冠王庭'],
 groups:[
  [visit('crown_watch',10,36,'夺取西兵站火种','压制灰冠骑士后把火种留给撤离者。',speech(r('我带最后一批人出去。你去王庭，别再等一道从上面来的命令。')),{guard:'crown_watch'}),
   visit('crown_roll',43,36,'点亮东门清册台','夺回王庭要焚掉的城门清册。',speech(v('这是没抹去名字的那一份。即使钟不在，我们还有东西可以作证。')),{guard:'crown_roll'})],
 ],patrols:[[24,44],[30,40],[13,36,'crown_watch'],[8,33,'crown_watch'],[40,37,'crown_roll'],[45,33,'crown_roll'],[12,27],[42,27],[25,26],[31,23]],
 entry:speech([ward,'你的脚步声到了我的坟里。你以为从我手里夺走六样东西，剩下的一样就归你？'],c('我们带来了声音以外的东西。还有活着能认出它们的人。'))},
 crownpalace:{episode:12,name:'灰冠王庭',start:[26,48],layout:district(26,20,[
  [6,34,19,45],[19,33,25,37],[32,34,46,45],[28,33,33,37],[9,23,14,35],[40,22,45,35],[13,23,23,25],[29,23,41,26],
 ]),back:'palace_return',next:['palace_tower','crownbelfry',26,20,'穿过王庭内门登上钟楼'],
 groups:[
  [duel('echo_warden','echo_warden',12,38,'击破莫尔丹幽影','避开幽影脚下的葬钟圈。',speech(['莫尔丹的幽影','我记得第一声。我本来只负责守门。'])),
   duel('echo_stag','echo_stag',12,32,'击破鹿王幽影','追击前先看脚边，毒波会停在你刚站的位置。'),
   duel('echo_iron','echo_iron',11,26,'击破叛王幽影','横移离开锁线。')],
  [duel('echo_tide','echo_tide',41,39,'击破铃鱼幽影','潮纹之间有可走的空道。',speech(v('这些是钟声剥下来的形状。看见旧伤，别照旧路走。'))),
   duel('echo_forge','echo_forge',42,32,'击破炉王幽影','锁定后侧闪，避开熔流。'),
   duel('echo_clock','echo_clock',37,25,'击破科尔兹幽影','齿线静止时穿过缺口。')],
  [duel('echo_unknown','echo_unknown',26,25,'面对第七道幽影','击倒无名铸钟者，解除门上的最后一道钟鸣。',speech(['无名铸钟者','他们数了六口钟，却忘了数我们。我把孩子的名字刻在最后的钟心。'],c('告诉我刻在哪儿。我带着它们过去。')))],
 ],patrols:[[24,43],[28,39],[12,42],[41,44],[13,29],[39,28],[23,31],[29,31]]},
 crownbelfry:{episode:12,name:'王座钟楼',start:[26,47],layout:district(26,19,[
  [8,30,18,43],[17,33,25,36],[32,30,46,43],[28,33,34,36],[10,24,14,31],[39,24,43,32],[13,22,23,25],[30,22,41,25],
 ]),back:'tower_return',next:['tower_heart','crownheart',26,19,'从钟楼中央进入钟心'],
 groups:[
  [visit('last_tongues',12,35,'校准西侧六枚钟舌','清理悬钟长廊，再对齐六枚钟舌。',speech(v('六枚都对齐了。我的血只敲一下，余下的声音得由你决定。')),{guard:'last_tongues'}),
   visit('last_clapper',42,36,'解除东侧末钟锁链','截断王庭的牵引链，保住最后一次选择。',speech(c('锁链松了。我们可以重封，也可以毁掉王魂。没有哪一种需要把活人送进钟里。')),{guard:'last_clapper'})],
  [visit('last_record',26,24,'查读钟楼刻下的姓名','靠近中央碑，见证祭品的原名。',speech(r('守夜人记录称这是一项必要开支。今天我把必要两个字划掉。'),v('等我们出城，你自己念一遍这些名字。')))],
 ],patrols:[[24,42],[30,38],[12,39,'last_tongues'],[10,33,'last_tongues'],[39,37,'last_clapper'],[44,34,'last_clapper'],[12,26],[41,26],[23,26],[30,25]]},
 crownheart:{episode:12,name:'钟心 · 第七响',start:[26,15],arena:26,layout:[[20,7,32,20,':'],[23,5,29,7]],back:null,
 next:['crown_peace','camp',26,5,'返回留下清册的霜暮营地'],
 groups:[
  [duel('crown_boss','ashenking',26,11,'击败灰冠之王',FINALE_TIPS.ashenking,speech([ward,'我的王座下每一个名字，我都能叫给你听。那些活人出了门，还会记得几个？'],v('你记住了他们的名字，却一直替他们决定去处。末钟的这一响，得让他们自己走。'),[ward,'把这一刻还给我。就这一刻，足够一个死人戴回王冠。'],c('一刻也不给。')))],
  [visit('last_seal',23,7,'敲响反鸣 · 永久重封','保留钟里的回声，由自愿留下的人共同守封。',speech(v('我会留下第一班值夜的时间。以后由愿意听的人来，每个人都能走。'),c('把听到的名字写在钟外。任何守封人都不必为此留下性命。')),{finish:true,choice:true}),
   visit('last_free',29,7,'敲响反鸣 · 销毁王魂','敲碎王座的束约，让钟里的声音永远离开。',speech([ward,'声音会消失。等它们真的消失，你们靠什么记得？'],v('靠活人的口与手。我们会把清册带出去，也会在城外说出你做过的事。')),{finish:true,choice:true})],
 ],patrols:[]},
};

export const FINALE_PREVIOUS=Object.fromEntries(Object.entries(FINALE_SCENES).map(([id,s])=>[s.next[1],id]));
export const FINALE_PORTALS={...Object.fromEntries(FINALE_CHAPTERS.map(ch=>[ch.entry,FINALE_SCENES[ch.start].name]))};
for(const [id,scene] of Object.entries(FINALE_SCENES)){
 FINALE_PORTALS[scene.next[0]]=FINALE_SCENES[scene.next[1]]?.name??'霜暮营地';
 if(scene.back){
  const before=FINALE_PREVIOUS[id],same=FINALE_SCENES[before]?.episode===scene.episode;
  FINALE_PORTALS[scene.back]=same?FINALE_SCENES[before].name:'霜暮营地';
 }
}

const enemyFamilies={
 9:['clockdoll','gearfoot','copperframe','clockadept'],
 10:['bloodthrall','nosfer','bloodblade','bloodwitch'],
 11:['riftfiend','riftbeast','riftogre','riftbinder'],
 12:['crownknight','crownghost','bellsmith','bellsworn'],
};

function buildScene(carve,id,s){
 const {episode,layout,groups,start,next,back,arena:axis}=s,style=FINALE_STYLE[episode];
 const d=carve(57,52);
 for(const room of layout)d.room(...room);
 d.start={x:start[0],z:start[1]};
 const used=new Set([start.join(',')]),floor=(x,z)=>d.g[z]?.[x]!==undefined&&d.g[z][x]!=='#';
 const deco=(x,z,kind,props)=>d.deco(x,z,'finale_'+episode+'_'+kind,props);
 for(const group of groups){
  for(const step of group){
   const {x,z}=step;used.add([x,z].join(','));
   if(step.enemy){
    d.spawn(step.enemy,x,z,{tag:step.id,asleep:true,level:episode===9?25:episode===10?27:30,face:0});
    d.trigger(wakeFinale(step.enemy),x,z,{r:12});
   }else if(step.npc){
    d.npc(step.id,x,z,{model:step.npc,name:'债户 · 露娜',face:0});
   }else{
    d.trigger(step.id,x,z,{manual:true,label:step.label});
    deco(x,z,'console',{interaction:step.id});
   }
  }
 }
 const [exit,,ex,ez,label]=next;
 d.trigger(exit,ex,ez,{r:2.2,label});used.add([ex,ez].join(','));
 if(back){d.trigger(back,start[0]-3,start[1],{r:2.5,label:'返回上一地区'});used.add([start[0]-3,start[1]].join(','));}
 for(const [i,[x,z,guard]] of s.patrols.entries()){
  for(const [j,[dx,dz]] of [[0,0],[-1,1],[1,1],[0,-1]].entries()){
   const xx=x+dx,zz=z+dz,key=[xx,zz].join(',');
   if(!floor(xx,zz)||used.has(key))continue;
   used.add(key);d.spawn(enemyFamilies[episode][(i+j)%4],xx,zz,{tag:guard,level:episode===9?24:episode===10?26:episode===11?28:30});
  }
 }
 if(axis!=null){
  for(const dx of [-3,3])for(const z of [12,17])deco(axis+dx,z,'seal',{collision:false});
  if(id==='crownheart'){
   for(const side of [-1,1])for(const z of [8,11,15,19])deco(axis+side*6,z,'beacon',{ox:side*.62,collision:false});
  }
  deco(axis,6,'monument',{oz:-1.65,collision:false});
 }
 for(const [i,room] of layout.entries()){
  const [a,b,c,e]=room;
  if(a===c||e-b<3||axis!=null&&b<23)continue;
  for(const [x,z] of [[a,b],[c,b],[a,e],[c,e]]){
   const key=[x,z].join(',');
   if(used.has(key))continue;
   used.add(key);deco(x,z,i%3===0?'monument':'beacon',{rot:i*Math.PI/2});
  }
 }
 for(const [dx,dz] of [[-2,-1],[2,1]]){
  const x=start[0]+dx,z=start[1]+dz,key=[x,z].join(',');
  if(axis==null&&floor(x,z)&&!used.has(key))d.chest(x,z,{gold:episode*65,potions:['hp','mp'],golden:true});
 }
 return {id,episode,name:s.name,sub:FINALE_CHAPTERS[episode-9].title,floor:'tile',audio:'finale_'+episode,arena:axis,def:d,
  surfaces:{floor:style.floor,wall:style.wall,top:'rockTop'},
  mood:{bg:style.bg,fog:axis!=null?.008:.012,hemi:[style.glow,0x55484d,1.82],key:[style.light,2.15],exposure:1.27,playerLight:34}};
}

export const finaleMaps=Object.fromEntries(Object.entries(FINALE_SCENES).map(([id,s])=>[id,carve=>buildScene(carve,id,s)]));
