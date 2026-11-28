import { FINALE_LINES } from './finale-data.js';

/** Each attack has an audible warning and one release cue at its real impact frame. */
export const BOSS_SOUNDS={
 saltqueen:{fan:['sq_blades_draw','sq_blades_release'],fault:['sq_fault_charge','sq_fault_break'],storm:['sq_storm_rise','sq_storm_roar'],crown:['sq_crown_chime','sq_crown_seal'],prism:['sq_prism_tune','sq_prism_fire']},
 winterabbess:{cleave:['wa_scythe_draw','wa_scythe_cut'],lances:['wa_lances_form','wa_lances_launch'],requiem:['wa_requiem_breath','wa_requiem_bell'],procession:['wa_procession_steps','wa_procession_march'],whiteout:['wa_whiteout_hush','wa_whiteout_burst'],mist:['wa_mist_draw','wa_mist_wave']}
};
export const SALT_BOSS_SOUNDS=Object.values(BOSS_SOUNDS.saltqueen).flat();
export const ABBESS_SOUNDS=Object.values(BOSS_SOUNDS.winterabbess).flat();
export const ABBESS_FOLEY=['wa_step','wa_interrupt','wa_oath','wa_fall'];

// Starting with chapter 3, every chapter boss needs voiced cues on at least two different casts.
export const BOSS_LINES = {
  ...FINALE_LINES,
  blackknight:{guard:'结盾！'},
  ironking:{volley:'放箭！',verdict:'进军！',lunge:'冲锋！'},
  saltpriest:{fault:''},
  saltqueen:{storm:'风暴！',prism:'腐化！',fan:'咒缚！'},
  hookcaptain:{hook:'冲锋！'},
  angler:{lure:'我看见你了。',maelstrom:'你无处可逃。'},
  frostgiant:{charge:''},
  winterabbess:{requiem:'冻结。',whiteout:'暴雪。',mist:'诅咒。',lances:'寒冰！'},
  lavagolem:{ram:''},
  moontwin_l:{blade:'这里不欢迎你。'},
  moontwin_r:{binding:'颤抖吧。'},
  oathroland:{edict:'肃静！',verdict:'时辰到了！'},
  forgeking:{hammer:'死吧！',flood:'去死吧，人类渣滓！',rails:'就这点本事？'}
};

const lineKey = (type, kind) => `bv_${type}_${kind}`;
export function bossVoiceKeys(spawns) {
  return new Set(spawns.flatMap(({type})=>Object.keys(BOSS_LINES[type]??{}).map(kind=>lineKey(type,kind))));
}

export function bossTell(enemy, kind, cue, volume) {
  const text = BOSS_LINES[enemy.type]?.[kind], { time, audio } = enemy.game;
  const key = lineKey(enemy.type, kind);
  const clip = audio.overrides?.[key]?.bufs?.[0];
  const previous = enemy.battleLine;
  const ultimate = enemy.type==='oathroland' && kind==='verdict' && previous?.kind==='edict';
  const waiting = previous && !ultimate && (previous.readyAt > time || (previous.kind === kind && previous.repeatAt > time));
  if (text === undefined || !clip || waiting) return cue ? audio.play(cue, enemy.pos, volume) : undefined;
  if (ultimate) stopBossVoice(enemy);
  // Voiced recordings already include the cast's warning sound.
  const voice = enemy.T?.episode >= 8;
  const source = audio.play(key, enemy.pos, volume, {voice});
  enemy.battleLine = { kind, text, source, until: time + 2, readyAt: time + (voice?2.65:9), repeatAt: time + 18 };
}

export function stopBossVoice(enemy) {
  const line = enemy.battleLine;
  if (!line) return;
  line.source?.stop?.();
  line.source = null;
  line.until = enemy.game.time;
}

export function bossSound(e,kind,release=false,fallback='w_ice'){
 const cue=BOSS_SOUNDS[e.type]?.[kind]?.[release?1:0]??fallback;
 return release?e.game.audio.play(cue,e.pos,.8):bossTell(e,kind,cue,.62);
}
