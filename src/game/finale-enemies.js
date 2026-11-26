import { FINALE_STYLE } from './finale-data.js';

function fighter(episode,model,name,hp,dmg,speed,extra={}){
 return {episode,model,name,hp,dmg,speed,range:2.9,cd:1.7,atkSpeed:1.43,
  xp:350+(episode-9)*75,gold:[95+(episode-9)*12,130+(episode-9)*14],voice:FINALE_STYLE[episode].sound,...extra};
}
const ranged=(proj)=>({ranged:true,proj,range:22,keep:13,cd:2.8});
const boss=(episode,model,name,hp,dmg,speed,extra={})=>fighter(episode,model,name,hp,dmg,speed,{
 boss:true,tough:true,scale:1.34,radius:1.16,range:26,cd:2.05,
 xp:5200+(episode-9)*450,gold:[1475,1900],...extra,
});

export const FINALE_ENEMIES={
 clockdoll:fighter(9,'clockdoll','发条人偶',2950,[95,117],6.2,{art:'blade'}),
 gearfoot:fighter(9,'gearfoot','木偶兵',3430,[99,131],4.5,{art:'ward'}),
 copperframe:fighter(9,'copperframe','铜甲构装',5780,[139,169],3.9,{art:'crush',tough:true,scale:1.14,radius:.94}),
 clockadept:fighter(9,'clockadept','元匠学徒',3350,[100,125],4.7,{art:'ranged',...ranged('bolt')}),
 copperblade:boss(9,'moontwin_l','红铜执刃者',65400,[161,205],5.3,{scale:1.2,radius:1.02,xp:2500}),
 clockmaster:boss(9,'clockmaster','钟表匠 · 科尔兹',213000,[195,235],4.8),

 bloodthrall:fighter(10,'bloodthrall','血仆',4180,[112,133],4.8,{art:'ward'}),
 nosfer:fighter(10,'nosfer','吸血鬼诺索',3610,[122,153],6.9,{art:'blade'}),
 bloodblade:fighter(10,'bloodblade','双刃审判官',6390,[152,175],4.45,{art:'crush',tough:true,scale:1.09,radius:.94}),
 bloodwitch:fighter(10,'bloodwitch','血巫',4050,[112,142],4.2,{art:'ranged',...ranged('dark')}),
 bloodduke:boss(10,'moontwin_l','血剑公爵',76300,[170,215],5.5,{scale:1.21,radius:1.02,xp:2700}),
 camilla:boss(10,'camilla','血月女爵 · 卡米拉',229000,[204,249],5.2,{scale:1.45}),

 riftfiend:fighter(11,'riftfiend','深渊魔',4740,[126,158],5.2,{art:'ward'}),
 riftbeast:fighter(11,'riftbeast','畸变兽',4390,[134,168],6.5,{art:'blade'}),
 riftogre:fighter(11,'riftogre','洞穴巨魔',7600,[163,194],3.85,{art:'crush',scale:1.07,radius:1.35,tough:true}),
 riftbinder:fighter(11,'riftbinder','虏身者',4660,[122,153],4.15,{art:'ranged',...ranged('dark')}),
 voidjudge:boss(11,'moontwin_r','空虚审判者',89000,[182,218],5.1,{scale:1.26,xp:3000}),
 uriel:boss(11,'uriel','堕陨天使 · 乌列尔',256000,[217,258],5.25,{scale:1.47,radius:1.45}),

 crownknight:fighter(12,'crownknight','灰冠骑士',6760,[156,184],4.9,{art:'ward',tough:true,scale:1.05,radius:.78}),
 crownattendant:fighter(12,'crownknight','灰烬近卫',12400,[131,153],5.0,{art:'ward',scale:1.05,radius:.78}),
 crownghost:fighter(12,'crownghost','王庭幽魂',4920,[149,180],6.5,{art:'blade'}),
 bellsmith:fighter(12,'bellsmith','铸钟人亡灵',5250,[139,169],4.3,{art:'ranged',...ranged('bolt')}),
 bellsworn:fighter(12,'bellsworn','钟鸣守卫',8200,[166,201],4.3,{art:'crush',scale:1.15,radius:1.07,tough:true}),
 echo_warden:boss(12,'boss','莫尔丹的幽影',38500,[130,180],4.45,{echo:true,scale:1.06,radius:1,xp:950}),
 echo_stag:boss(12,'stag','鹿王的幽影',40800,[134,184],5.05,{echo:true,scale:1.12,radius:1,xp:950}),
 echo_iron:boss(12,'ironking','叛王的幽影',43200,[139,186],4.9,{echo:true,scale:1.1,radius:1,xp:1100}),
 echo_tide:boss(12,'angler','铃鱼的幽影',45800,[140,188],3.8,{echo:true,scale:.64,radius:1.7,xp:1100}),
 echo_forge:boss(12,'forgeking','炉王的幽影',48400,[144,193],4.55,{echo:true,scale:1.06,radius:1,xp:1100}),
 echo_clock:boss(12,'clockmaster','科尔兹的幽影',52100,[145,193],5.0,{echo:true,scale:1.15,radius:1,xp:1350}),
 echo_unknown:boss(12,'oathroland','无名铸钟者的幽影',92200,[175,219],5.5,{echo:true,scale:1.20,radius:1.18,xp:2300}),
 ashenking:boss(12,'ashenking','灰冠之王',291000,[235,280],5.6,{scale:1.64,radius:1.5,xp:8500,gold:[2380,3020]}),
};
