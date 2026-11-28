/**
 * Realistic Mixamo characters and how each one maps the game's animation names onto the shared clip library.
 *
 * A clip spec is either 'clipName' or [clipName, from, to, release]:
 *   from / to  — fraction of the source clip to keep (trims slow wind-ups and recoveries)
 *   release    — fraction of the trimmed clip where the spell / blow lands (used to sync gameplay timing)
 * All clips live in public/assets/mx/anims.glb; characters are public/assets/mx/<file>.glb.
 */
export const MX_ANIM_REF_HIPS = 0.998; // hips height of the rig the library was exported on (Mixamo Y Bot)
export const MX_WORLD_SCALE = 1.45; // the dungeon kit is built oversized (4 m walls), so real-sized people are scaled up to match

const ZOMBIE = {
  Idle: 'z_idle', Idle_B: 'z_idle', Idle_Combat: 'z_idle', Walking_A: 'z_walk', Running_A: 'z_run', Running_B: 'z_run',
  Walking_Backwards: 'walk_back', Hit_A: ['z_hit', 0, 0.55], Hit_B: ['z_hit', 0, 0.55], Death_A: 'z_death', Death_B: 'z_death',
  Skeletons_Awaken_Floor: ['z_standup', 0.05, 0.9], Spawn_Ground: ['z_standup', 0.25, 0.9], Skeletons_Inactive_Floor_Pose: ['z_standup', 0, 0.02],
  Taunt: 'z_scream',
};

export const PROFILES = {
  // ---- playable classes
  pc_mage: {
    file: 'player',
    map: {
      Idle: 'idle', Running_A: 'run', Hit_A: ['hit', 0, 0.6], Death_A: 'death',
      cast_bolt: ['cast1h', 0.28, 0.6, 0.53], cast_ball: ['cast2h', 0.4, 0.78, 0.58], cast_nova: ['area', 0.3, 0.7, 0.5], cast_meteor: ['raise', 0.45, 0.95, 0.54],
    },
  },
  pc_warrior: {
    file: 'warrior_pc',
    map: {
      Idle: 'ax_idle', Running_A: 'run', Hit_A: ['ax_hit', 0, 0.6], Death_A: 'death',
      atk_cleave: ['ax_horiz', 0.15, 0.7, 0.4], atk_slam: ['ax_down', 0.15, 0.75, 0.5], atk_cry: ['ax_cry', 0.05, 0.85, 0.25],
      atk_spin: ['ax_spin', 0.05, 0.7, 0.11], atk_leap: ['ax_leap', 0.15, 0.75, 0.58],
    },
  },
  pc_ranger: {
    file: 'ranger_pc', builtinGear: [3],
    map: {
      Idle: 'bow_idle', Running_A: 'bow_run', Hit_A: ['bow_hit', 0, 0.6], Death_A: 'bow_death',
      bow_shot: ['bow_fire', 0.45, 0.85, 0.38], bow_power: ['bow_draw', 0.3, 1, 0.95], bow_roll: ['bow_dive', 0.05, 0.85],
    },
  },
  pc_paladin: {
    file: 'paladin_pc', scale: 1.08, builtinGear: [0, 2, 3],
    map: {
      Idle: 'idle_shield', Running_A: 'ss_run', Hit_A: ['ss_hit', 0, 0.7], Death_A: 'ss_death',
      atk_slash: ['ss_slash', 0.2, 0.6, 0.5], atk_cast: ['ss_cast', 0.1, 0.75, 0.77], atk_powerup: ['ss_powerup', 0.05, 0.85, 0.3], atk_bash: ['ss_kick', 0.15, 0.7],
    },
  },
  pc_necro: {
    file: 'necro_pc', scale: 0.95,
    map: {
      Idle: 'magic_idle', Running_A: 'run', Hit_A: ['hit', 0, 0.6], Death_A: 'death',
      cast_bolt: ['cast1h', 0.28, 0.6, 0.53], cast_ball: ['cast2h', 0.4, 0.78, 0.58], cast_nova: ['area', 0.3, 0.7, 0.5], cast_meteor: ['summon', 0.15, 0.7, 0.6],
    },
  },
  elin: { file: 'arissa', map: { Idle: 'idle_plain', talk: 'talk' } },
  skeleton: { file: 'minion', scale: 0.92, map: { ...{ Idle: 'z_idle', Running_A: 'z_run', Hit_A: ['z_hit', 0, 0.55], Death_A: 'z_death', Spawn_Ground: ['z_standup', 0.25, 0.9] }, attack: ['z_swipe', 0.1, 0.75, 0.46] } },
  roland: { file: 'roland', scale: 1.15, map: { Idle: 'idle_shield', talk: 'talk' } },
  bram: { file: 'bram', map: { Idle: 'idle_plain', talk: 'talk' } },
  vera: { file: 'vera', map: { Idle: 'idle_plain', talk: 'talk' } },
  minion: { file: 'minion', map: { ...ZOMBIE, attack: ['z_swipe', 0.1, 0.75, 0.46] } },
  warrior: { file: 'warrior', map: { ...ZOMBIE, attack: ['z_punch', 0.15, 0.75, 0.58] } },
  rogue: { file: 'rogue', map: { ...ZOMBIE, attack: ['throw', 0.1, 0.7, 0.42] } },
  mage: { file: 'mage', map: { ...ZOMBIE, Idle: 'magic_idle', Running_A: 'run', Running_B: 'run', Walking_Backwards:'walk_back', attack: ['cast1h', 0.28, 0.6, 0.53] } },
  elite: {
    file: 'elite',
    map: { Idle: 'm_idle', Walking_A: 'm_walk', Running_A: 'm_run', Running_B: 'm_run', Hit_A: ['hit', 0, 0.5], Hit_B: ['hit', 0, 0.5], Death_A: 'm_death', Death_B: 'm_death', Taunt: 'm_roar', attack: ['m_swipe', 0.2, 0.8, 0.63] },
  },
  boss: {
    file: 'boss',
    map: {
      Idle: 'magic_idle', Idle_B: 'magic_idle', Walking_A: 'm_walk', Walking_Backwards: 'walk_back', Hit_A: ['hit', 0, 0.5], Death_A: 'fall_back', Death_B: 'fall_back',
      Spellcast_Shoot: ['cast2h', 0.4, 0.78, 0.58], Spellcast_Raise: ['area', 0.3, 0.7, 0.5], Spellcast_Long: ['blast', 0.3, 0.85, 0.55], Spellcast_Summon: ['summon', 0.15, 0.85, 0.5], attack: ['cast1h', 0.28, 0.6, 0.53],
    },
  },
};

// ponytail: locally available rigs stand in for the six planned Mixamo downloads; replace file names when those assets are imported.
PROFILES.stag={file:'warrior_pc',map:{...ZOMBIE,Idle:'ax_idle',Running_A:'ax_run',attack:['ax_combo',0.1,0.9,0.4],leap:'ax_leap',Spellcast_Raise:'ax_cry'}};

// Human armies share already loaded rigs; each role has its own readable attack timing.
const SOLDIER={Idle:'idle_shield',Idle_B:'idle_shield',Running_A:'ss_run',Running_B:'ss_run',Walking_A:'ss_run',Walking_Backwards:'walk_back',Hit_A:'ss_hit',Hit_B:'ss_hit',Death_A:'ss_death',Death_B:'ss_death',Taunt:'ss_powerup',attack:['ss_slash',.15,.8,.48]};
PROFILES.rebel={file:'bram',map:SOLDIER};
PROFILES.raider={file:'bram',map:{...SOLDIER,Idle:'ax_idle',Running_A:'ax_run',attack:['ax_horiz',.1,.85,.5]}};
PROFILES.berserker={file:'warrior_pc',map:{...SOLDIER,Idle:'ax_idle',Running_A:'ax_run',attack:['ax_combo',.1,.8,.45]}};
PROFILES.arbalist={file:'ranger_pc',builtinGear:[3],map:{...SOLDIER,Idle:'bow_idle',Running_A:'bow_run',attack:['bow_draw',.3,1,.95]}};
PROFILES.assassin={file:'arissa',map:{...SOLDIER,Idle:'idle_plain',Running_A:'run',attack:['ss_power',.1,.8,.45]}};
PROFILES.captain={file:'roland',map:SOLDIER};
PROFILES.blackknight={file:'paladin_pc',builtinGear:[0,2,3],map:SOLDIER};
PROFILES.ironking={file:'paladin_pc',builtinGear:[0,2,3],map:{...SOLDIER,attack:['ss_power',.1,.85,.5]}};

PROFILES.saltqueen={file:'vera',scale:1.15,map:{Idle:'idle_plain',Idle_B:'idle_plain',Running_A:'run',Walking_A:'m_walk',Walking_Backwards:'walk_back',Hit_A:'hit',Death_A:'fall_back',Death_B:'fall_back',attack:['cast2h',.25,.85,.5],Spellcast_Raise:'area',Spellcast_Summon:'summon'}};

PROFILES.drowned={file:'warrior',map:PROFILES.warrior.map};
PROFILES.pirate={file:'arissa',map:{...SOLDIER,Idle:'idle_plain',Running_A:'run'}};
PROFILES.barnacle={file:'elite',map:PROFILES.elite.map};
PROFILES.tidewitch={file:'mage',map:PROFILES.mage.map};
PROFILES.hookcaptain={file:'bram',map:{...SOLDIER,Spellcast_Raise:'ss_powerup'}};
PROFILES.angler={file:'boss',map:PROFILES.boss.map};

PROFILES.frostthrall={file:'warrior',map:PROFILES.warrior.map};
PROFILES.snowraider={file:'bram',map:PROFILES.raider.map};
PROFILES.icemaiden={file:'vera',map:PROFILES.saltqueen.map};
PROFILES.frostmonk={file:'mage',map:{...PROFILES.mage.map,Spellcast_Raise:'summon'}};
const SOVEREIGN_LOCOMOTION={Idle:'Idle',Idle_B:'Idle',Running_A:'Walk',Running_B:'Walk',Walking_A:'Walk',Walking_Backwards:'Walk',Hit_A:'Hit',Hit_B:'Hit',Death_A:'Death',Death_B:'Death'};

const WINTER_CREATURE={Idle:'Idle',Idle_B:'Idle',Running_A:'Walk',Running_B:'Walk',Walking_A:'Walk',Walking_Backwards:'Walk',Hit_A:'HitRecieve',Hit_B:'HitRecieve',Death_A:'Death',Death_B:'Death',attack:['Bite_InPlace',0,1,.55],leap:['Jump',0,1,.8],Spellcast_Raise:['No',0,1,.6]};
PROFILES.snowyeti={file:'snowbeast',animations:'model',lockRoot:['mixamorigHips'],scale:1,map:{Idle:'idle',Idle_B:'idle',Running_A:'Giant Run',Running_B:'Giant Run',Walking_A:'Giant Run',Walking_Backwards:'Giant Run',Hit_A:['Death',0,.14],Hit_B:['Death',0,.14],Death_A:'Death',Death_B:'Death',attack:['Right Punch',.1,.9,.55],leap:['Jump Slam',.265,.55,.83]}};
PROFILES.frostgiant={file:'icegiant',animations:'model',lockRoot:['Body','MonsterArmature'],scale:1.25,map:WINTER_CREATURE};

PROFILES.saltqueen={file:'salt_sovereign',animations:'model',map:{
  ...SOVEREIGN_LOCOMOTION,attack:['Strike',0,1,.58],Spellcast_Raise:['Cast',0,1,.55],Spellcast_Summon:['Cast',0,1,.55],
}};
PROFILES.winterabbess={file:'winter_abbess_mist',animations:'model',map:{
  ...SOVEREIGN_LOCOMOTION,
  attack:['Scythe sweep',0,1,27/35],
  Spellcast_Raise:['Lance command',0,1,37/46],
  Spellcast_Summon:['Send procession',0,1,41/54],
  sanctumCleave:['Scythe sweep',0,1,27/35],
  sanctumLances:['Lance command',0,1,37/46],
  sanctumRequiem:['Sing requiem',0,1,53/72],
  sanctumProcession:['Send procession',0,1,41/54],
  sanctumWhiteout:['Invoke whiteout',0,1,58/83],
  sanctumMist:['Release black mist',0,1,40/57],
}};

const FORGE_LOCOMOTION={Idle:'Idle',Idle_B:'Idle',Running_A:'Walk',Running_B:'Walk',Walking_A:'Walk',
  Hit_A:'Hit',Hit_B:'Hit',Death_A:'Death',Death_B:'Death'};
for(const name of ['forgeminer','slagbeast','boilermonk','slaggeneral']){
  const attack=['Attack',0,1,name==='slagbeast'?20/37:23/34];
  PROFILES[name]={file:name,animations:'model',map:{...FORGE_LOCOMOTION,attack,forgeSkill:attack},...(name==='slagbeast'?{scale:1.4}:{})};
}
PROFILES.lavagolem={file:'lavagolem',animations:'model',map:{...FORGE_LOCOMOTION,attack:['Two blows',0,1,28/53],
  forgeHammer:['Two blows',0,1,28/53],forgeCrush:['Deep strike',0,1,34/55]}};
PROFILES.forgeking={file:'forgeking',animations:'model',map:{...PROFILES.lavagolem.map,
  forgeRails:['Open the rails',0,1,36/63],forgeMolds:['Drop the molds',0,1,40/62],
  forgeFlood:['Furnace backwash',0,1,53/100]}};
PROFILES.forge_mara={file:'forge_mara',animations:'model',map:{Idle:'Idle'}};

const MOON_HUMAN={
 Idle:'idle_plain',Idle_B:'idle_plain',Walking_A:'m_walk',Running_A:'ss_run',Running_B:'ss_run',Walking_Backwards:'walk_back',
 Hit_A:['hit',0,.62],Hit_B:['hit',0,.62],Death_A:'fall_back',Death_B:'ss_death',
 attack:['ss_slash',.18,.82,.44],moonCast:['cast2h',.23,.84,.59],
};
for(const [name,map] of Object.entries({
 moonelf:{},moonshade:{Running_A:'run',attack:['ss_kick',.22,.79,.44]},
 moonwitch:{Idle:'magic_idle',Running_A:'run',attack:MOON_HUMAN.moonCast},
 moonwarden:{Idle:'m_idle',Running_A:'m_walk',Running_B:'m_walk',attack:['m_swipe',.21,.86,.48],Death_A:'m_death',Death_B:'m_death'},
 moontwin_l:{},moontwin_r:{Idle:'magic_idle',Idle_B:'magic_idle',Running_A:'run'},
 atila:{talk:'talk'},moonwitness:{talk:'talk'},
}))PROFILES[name]={file:name,map:{...MOON_HUMAN,...map}};
PROFILES.oathroland={file:'oathroland',animations:'model',map:{...FORGE_LOCOMOTION,
 attack:['Prism thrust',0,1,11/18],oathThrust:['Prism thrust',0,1,11/18],
 oathParry:['Signet guard',0,1,11/18],oathPress:['Seal bind',0,1,11/18],
 oathDraw:['Twin draw',0,1,11/18],oathBackCut:['Reverse draw',0,1,11/18],
 oathVerdict:['Verdict of seals',0,1,11/18],
}};

// Blender-authored armor and props ride the same supported locomotion skeletons.
for(const [name,base]of Object.entries({clockmaster:'bram',camilla:'vera',uriel:'elite',ashenking:'roland'})){
 const model=PROFILES[base];
 PROFILES[name]={...model,file:name,builtinGear:undefined,hide:undefined,map:{...MOON_HUMAN,...model.map,
  finaleSlash:name==='uriel'?['m_swipe',.18,.92,.47]:['ss_slash',.12,.92,.46],
  finaleCast:['cast2h',.10,.97,.61],
  finaleThrow:['throw',.12,.93,.58],finaleCrush:['ax_down',.09,.97,.52],
  finaleRaise:['raise',.07,.97,.73],finaleConjure:['conjure',.08,.96,.63],
  finaleThrust:['ss_power',.12,.90,.49],finaleGrab:['cast1h',.02,.94,.61],
  finaleBrace:['ss_powerup',.05,.91,.63],finaleSummon:['summon',.06,.97,.66]}};
}
for(const name of ['stag','boss','ironking','angler','forgeking','oathroland','moontwin_l','moontwin_r']){
 const model=PROFILES[name];
 if(!model.map)continue;
 model.map.finaleSlash=model.map.attack??model.map.Idle;
 model.map.finaleCast=model.map.oathPress??model.map.Spellcast_Summon??model.map.forgeRails??model.map.attack??model.map.Idle;
}

PROFILES.redwitness={file:'arissa',map:{...MOON_HUMAN,talk:'talk'}};
for(const [name,base]of Object.entries({
 clockdoll:'moonshade',gearfoot:'warrior',copperframe:'moonwarden',clockadept:'moonwitch',
 nosfer:'moonshade',bloodthrall:'moonelf',bloodblade:'moontwin_l',bloodwitch:'moonwitch',
 riftbeast:'moonwarden',riftfiend:'moonshade',riftogre:'moonwarden',riftbinder:'mage',
 crownghost:'moonshade',crownknight:'moontwin_l',bellsworn:'moonwarden',bellsmith:'mage',
}))PROFILES[name]={...PROFILES[base],file:name};
PROFILES.crownknight.map={...PROFILES.crownknight.map,Spawn_Ground:['raise',.25,.88]};
