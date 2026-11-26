const WOOD=[
 [22,39,30,44,';'],[25,32,27,39,';'],[20,26,32,33,';'],
 [8,24,17,31,';'],[17,27,21,29,';'],[35,23,44,31,';'],[31,27,36,29,';'],
 [10,19,12,25,';'],[37,18,39,24,';'],[11,17,23,19,';'],[28,17,39,19,';'],
 [22,13,29,21,'~'],[24,10,27,14,'~'],[8,15,12,19,';'],[38,17,45,20,';'],
];
const CITY=[
 [25,43,31,48],[27,38,29,44],[22,33,35,40],[8,26,17,34],[17,32,23,34],[38,26,47,35],[33,32,39,34],
 [12,19,14,27],[42,19,44,26],[13,18,26,20],[31,18,43,20],[24,15,32,24],[27,11,29,16],
 [25,8,31,12],[13,22,24,23],[32,22,43,23],
];
const HALL=[[15,26,23,31],[18,23,20,26],[15,20,23,24],[9,19,15,22],[23,19,29,22],[10,14,12,19],[26,14,28,19],
 [12,14,15,15],[23,14,26,15],[15,9,24,17],[18,6,21,9]];
export const MOON_RINGS=[[17,11],[22,11],[17,15],[22,15]];
export const OATH_GATES=['oath_w1','oath_w2','oath_e1','oath_e2'];
export const WITNESS_GATES=['witness_18','witness_19','witness_20','witness_21'];
const actor=['moonelf','moonshade','moonwitch','moonwarden'];

function atlas(d,regions,start,props){
 for(const r of regions)d.room(...r);
 d.start={x:start[0],z:start[1]};
 for(const [name,spots] of Object.entries(props))for(const [x,z,props] of spots)d.deco(x,z,'moon_'+name,props);
 return d;
}

function packs(d,rows,level){
 for(const [group,spots] of rows)for(const [x,z,k] of spots)d.spawn(actor[k],x,z,{tag:group,level});
}

export function moonwood(carve){
 const d=atlas(carve(52,48),WOOD,[26,42],{
  alder:[[22,41],[30,42],[24,36],[28,36],[20,33],[32,33],[9,28],[13,24],[8,23],[17,25],[10,21],[12,20],[34,26],[42,24],[45,29],[37,22],[39,22],[23,16],[29,16],[22,13]],
  arch:[[26,37],[11,21,{s:.89,oy:.04}],[39,26,{rot:Math.PI/2}]],
  gate:[[26,11]],lamp:[[30,30,{interaction:'moon_east'}],[40,27],[38,19],[29,13]],
  lamp_warm:[[22,30,{interaction:'moon_west'}],[14,26],[9,18],[23,19]],
  archive:[[39,24,{oz:-1.24,interaction:'moon_wax'}]],
  prism:[[39,29,{ox:1.25,interaction:'moon_prism_s'}],[43,26,{oz:-1.25,interaction:'moon_prism_e'}]],
 });
 d.trigger('moon_camp',24,43,{label:'回到霜暮营地'}).trigger('moon_city',26,10,{label:'进入银月废都',r:2.25});
 d.trigger('moon_fork',26,32,{bounds:[24,30,28,33]});
 d.trigger('moon_west',22,30,{manual:true,label:'点亮西灯 · 先救证人'})
  .trigger('moon_east',30,30,{manual:true,label:'点亮东灯 · 先夺原件'})
  .trigger('moon_prism_s',39,29,{manual:true,label:'南棱镜 · 将光转向北廊'})
  .trigger('moon_prism_e',43,26,{manual:true,label:'东棱镜 · 将光转向印柜'})
  .trigger('moon_wax',39,24,{manual:true,label:'取出押解令蜡封原件'})
  .trigger('moontwins_intro',26,17,{bounds:[22,10,29,21]});
 d.npc('atila',26,30,{model:'atila',name:'誓厅记录员 · 阿缇拉',face:.15});
 d.npc('moon_witness',12,28,{model:'moonwitness',name:'撤离证人 · 赛恩',face:1.2,collision:false});
 d.npc('moon_vera',28,41,{model:'vera',name:'拾钟人 · 薇拉',face:-.4});
 packs(d,[
  ['wood_road',[[25,37,0],[27,37,1],[26,35,1],[25,34,0],[27,33,2]]],
  ['wood_west_low',[[17,29,1],[15,27,0],[15,29,0],[9,26,1],[15,25,2]]],
  ['wood_west_high',[[11,24,3],[11,23,0],[10,20,1],[12,19,1],[13,18,2],[9,17,0]]],
  ['wood_east',[[35,28,3],[37,28,0],[39,27,1],[41,25,2],[43,23,2],[44,29,0],[41,30,1]]],
  ['wood_north',[[37,20,3],[36,18,1],[32,18,2],[23,18,0],[27,20,1],[25,15,0]]],
 ],22);
 d.spawn('moontwin_l',25,14,{level:23,tag:'moon_twins',asleep:true,face:.15});
 d.spawn('moontwin_r',28,14,{level:23,tag:'moon_twins',asleep:true,face:-.15});
 d.chest(9,16,{gold:420,potions:['hp','mp']}).chest(44,19,{gold:420,potions:['hp','mp']});
 return {id:'moonwood',episode:8,name:'月影残林',sub:'西灯护送活人 · 东灯取回铁证',floor:'dirt',audio:'moonwood',def:d,
  surfaces:{wall:'mineWall',top:'rockTop'},mood:{bg:0x101f2b,fog:.012,hemi:[0xb0cee9,0x475c55,2],key:[0xaacaed,2.15],exposure:1.19,playerLight:30}};
}

export function silvercity(carve){
 const d=atlas(carve(56,52),CITY,[28,46],{
  arch:[[28,44],[27,38,{rot:.09}],[21,33,{rot:Math.PI/2}],[36,33,{rot:Math.PI/2}],[28,19],[28,12]],
  column:[[23,39],[33,39],[24,34],[34,34],[12,27],[45,28],[42,23],[14,20],[26,16],[30,16]],
  lamp:[[26,44],[29,39],[25,34],[12,30],[44,31],[41,26],[24,19],[32,23],[26,11],[31,10]],
  lamp_warm:[[10,31],[15,27],[42,33],[47,31],[28,16]],
  archive:[[11,29,{oz:-1.2}],[10,32,{rot:Math.PI/2}],[45,29,{oz:-1.2}],[45,27,{rot:Math.PI/2}],[42,28,{rot:Math.PI/2}],[33,34]],
  prism:[[27,19,{s:.74}],[27,10,{ox:-1.15}]],well:[[28,8]],
 });
 d.room(28,24,28,33).gate('moon_bridge',28,27);
 d.trigger('moon_wood_return',26,46,{label:'返回月影残林'}).trigger('moon_hall',28,9,{label:'下沉月誓厅',r:2.2});
 d.trigger('city_checkpoint',28,36,{bounds:[25,34,31,39]});
 d.trigger('city_names',12,30,{manual:true,label:'查阅西翼避难名册'})
  .trigger('city_order',44,29,{manual:true,label:'查阅东翼押解令'})
  .trigger('city_bridge',28,20,{manual:true,label:'放下中轴断桥'})
  .trigger('city_echo',27,10,{manual:true,label:'听取月井残响'})
  .trigger('city_wrong',29,16,{manual:true,label:'核对：罗兰签发了三百年前的底册'})
  .trigger('city_match',27,16,{manual:true,label:'核对：古代底册与近代押解令是两份文书'})
  .trigger('city_crest',10,27,{manual:true,label:'调查薇拉母亲的护送牌'})
  .trigger('city_manifest',46,27,{manual:true,label:'调查铁羽钟塔转运单'});
 d.npc('city_atila',30,36,{model:'atila',name:'记录员 · 阿缇拉',face:-.3})
  .npc('city_vera',26,17,{model:'vera',name:'拾钟人 · 薇拉',face:.85});
 packs(d,[
  ['city_entry',[[27,41,0],[29,41,1],[26,37,0],[31,38,2],[32,36,3],[23,37,1]]],
  ['city_west',[[17,33,1],[16,31,3],[10,33,2],[11,30,0],[13,28,1],[13,25,3],[14,22,2]]],
  ['city_east',[[39,33,3],[41,35,0],[42,32,1],[46,32,2],[46,28,0],[42,27,2],[43,24,1],[41,22,3]]],
  ['city_well',[[25,22,0],[30,21,1],[29,17,2],[28,14,3],[27,13,2]]],
 ],23);
 d.chest(9,33,{gold:580,potions:['hp','hp','mp'],golden:true}).chest(46,34,{gold:580,potions:['hp','hp','mp'],golden:true});
 return {id:'silvercity',episode:8,name:'银月废都',sub:'核对两份文书 · 寻找第五道钟声',floor:'tile',audio:'silvercity',def:d,
  surfaces:{floor:'iceStone',wall:'mineWall',top:'rockTop'},mood:{bg:0x172331,fog:.009,hemi:[0xbbd3ec,0x514559,1.86],key:[0xb8cddd,2.10],exposure:1.22,playerLight:30}};
}

export function oathhall(carve){
 const d=atlas(carve(40,36),HALL,[19,29],{
  arch:[[19,27],[19,24],[19.5,9]],column:[[16,28],[22,28],[15,21],[23,21],[18,22],[20,22],[15,9],[24,9],[15,17],[24,17]],
  lamp:[[16,29],[22,29],[10,21],[28,21],[16,10],[23,10],[18,7],[21,7]],
  lamp_warm:[[15,23],[23,23]],seal:MOON_RINGS,mosaic:[[19.5,13]],tribunal:[[19.5,10,{oz:-2.2}]],well:[[19.5,7,{s:.59,oz:-1.17}]],
  prism:[[12,21,{oz:-1.15}],[27,21,{oz:-1.15}],[19.5,8,{s:.72,oz:-1.1}]],
 });
 for(const [i,[x,z]] of [[15,14],[15,15],[24,14],[24,15]].entries()){
  d.gate(OATH_GATES[i],x,z);d.gates.at(-1).rot=Math.PI/2;
 }
 for(const [i,gate] of WITNESS_GATES.entries()){d.gate(gate,18+i,8);d.gates.at(-1).rot=0;}
 d.trigger('moon_city_return',16,29,{label:'返回银月废都'})
  .trigger('oath_memory',19,26,{bounds:[18,24,20,27]})
  .trigger('oath_wheel_w',12,21,{manual:true,label:'转开西侧撤离门手轮'})
  .trigger('oath_wheel_e',27,21,{manual:true,label:'卸下东侧誓门锁链'})
  .trigger('oathroland_intro',19,15,{bounds:[15,9,24,17]})
  .trigger('oath_testimony',19,8,{manual:true,label:'在印座前确认罗兰的证词'})
  .trigger('oath_camp',20,6,{label:'返回霜暮营地',r:2.4});
 d.npc('oath_vera',21,29,{model:'vera',name:'拾钟人 · 薇拉',face:-.3});
 packs(d,[['oath_approach',[[16,21,0],[22,21,0],[13,20,1],[25,20,1],[11,17,3],[27,17,2]]]],24);
 d.spawn('oathroland',19.5,11,{tag:'oathroland',level:24,face:0,asleep:true});
 return {id:'oathhall',episode:8,name:'沉月誓厅',sub:'四枚誓印 · 守夜人的撤令',floor:'tile',audio:'oathhall',def:d,
  surfaces:{floor:'slate',wall:'cryptWall',top:'rockTop'},mood:{bg:0x131c29,fog:.009,hemi:[0xafc7df,0x443451,1.7],key:[0xbfdbf8,2.15],exposure:1.23,playerLight:34}};
}

export const moonMaps={moonwood,silvercity,oathhall};
