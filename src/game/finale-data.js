export const FINALE_CHAPTERS=[
 {id:9,title:'天穹钟塔',subtitle:'铁羽高架、两翼工坊与齿轮大厅',start:'skybridge',bossMap:'clockvault',boss:'clockmaster',bossName:'钟表匠 · 科尔兹',level:24,bossLevel:26,point:[27,14],color:'#d8b980',feature:'配重与擒纵 · 第六次反鸣',entry:'sky_road',material:'skyBrass'},
 {id:10,title:'血月之城',subtitle:'薄暮城、血连运河与血连审判所',start:'duskcity',bossMap:'bloodcourt',boss:'camilla',bossName:'血月女爵 · 卡米拉',level:26,bossLevel:28,point:[25,14],color:'#e7949e',feature:'公开审判或暗河取证 · 夺回钟舌',entry:'dusk_road',material:'bloodWax'},
 {id:11,title:'深渊裂口',subtitle:'灰烬荒原、深渊裂隙与王城运钟道',start:'ashwaste',bossMap:'bellroad',boss:'uriel',bossName:'堕陨天使 · 乌列尔',level:28,bossLevel:30,point:[28,14],color:'#ada4ed',feature:'撤离平民 · 切断三处深渊锚',entry:'rift_road',material:'riftGlass'},
 {id:12,title:'灰冠之王',subtitle:'王城外环、灰冠王庭、王座钟楼与钟心',start:'crownwalls',bossMap:'crownheart',boss:'ashenking',bossName:'灰冠之王',level:30,bossLevel:30,point:[26,14],color:'#edcc91',feature:'七道幽影 · 三阶段终战 · 双结局',entry:'crown_road',material:'crownAsh'},
];
export const FINALE_STYLE={
 9:{glow:0x81ddf4,warm:0xd2a269,bg:0x1b2732,light:0xe9c897,floor:'forgeStone',wall:'mineWall',pal:'bolt',trace:[.86,2.35,2.8],sound:'fa_gear'},
 10:{glow:0xea655f,warm:0xa66a7d,bg:0x241421,light:0xf6b3ae,floor:'wetStone',wall:'cryptWall',pal:'blood',trace:[2.8,.56,1.06],sound:'fa_blood'},
 11:{glow:0xb29eff,warm:0x7d6bce,bg:0x16162b,light:0xadaaf2,floor:'mineStone',wall:'saltWall',pal:'dark',trace:[1.72,.76,2.9],sound:'fa_rift'},
 12:{glow:0xffbc72,warm:0xe0a052,bg:0x24212c,light:0xf9dcb1,floor:'slate',wall:'forgeWall',pal:'fire',trace:[3,1.52,.49],sound:'fa_crown'},
};
export const wakeFinale=type=>'finale_wake_'+type;

// The first four moves form a repeating deck. The last move is the ultimate.
export const FINALE_MOVES={
 clockmaster:['rolling_gear','pendulum','clamp','rewind','midnight'],
 camilla:['red_duet','blood_thread','blood_orbs','blood_guard','blood_moon'],
 uriel:['feathers','star_well','rift_scar','rift_anchors','skyfall'],
 ashenking:['royal_step','royal_echoes','royal_guard','royal_decree','seventh_toll'],
};
export const FINALE_LINES={
 clockmaster:{rewind:'你走过的每一步，我都记得。',midnight:'午夜已至。让时间停下！'},
 camilla:{blood_thread:'欠下的血债，休想逃掉。',blood_moon:'血月降临。把这座城淹没！'},
 uriel:{star_well:'连群星也要跪下。',skyfall:'仰望吧，亲眼看着苍穹崩落！'},
 ashenking:{royal_decree:'凡立于王前者，皆须低头！',seventh_toll:'第七响。生者也得服从！'},
};
export const finaleMoveCue=(episode,move)=>'fa_'+episode+'_'+move;
export const FINALE_TIPS={
 clockmaster:'横移躲滚轮与摆锤，夹钳从两端开口撤出。回拨会倒序重击旧脚印，零点停摆时逐次换入扇区空隙。',
 camilla:'拉出血印挣断血契，月镜举起时绕背。血月涨潮两次，第一轮避难的石岛会在第二轮下沉。',
 uriel:'离开引力井，绕过地上的裂缝和锚链。天穹坠落先躲进星核，再撤到外圈。',
 ashenking:'先斩护卫，再打王。王令可绕到背后或打断。第七响依次要求站稳、离开烙印、冲向王身金圈或打断。',
};
