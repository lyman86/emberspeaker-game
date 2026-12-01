import { CHAPTERS } from './runs.js';

const retryCells = {
  swamp: [23, 16], fortress: [21, 20], salttomb: [21, 20], wreck: [21, 21],
  monastery: [19, 22], smelter: [17, 14], oathhall: [19, 23],
  clockvault: [27, 15], bloodcourt: [25, 15], bellroad: [28, 15], crownheart: [26, 15],
};

export function readStoryPosition(value) {
  return Array.isArray(value) && value.length === 3 && value.every(Number.isFinite) ? value : null;
}

export function resumeStoryPosition(level, value, radius) {
  const position = readStoryPosition(value);
  if (!position) return null;
  const [x, z, facing] = position;
  if (!level.isFloor(level.cellOf(x), level.cellOf(z))) return null;
  const spot = level.nearestFree(x, z, radius, 2);
  return spot && { ...spot, facing };
}

export function bossRetryCell(levelId, enemies, bossChallenge) {
  const chapter = CHAPTERS.find(c => c.bossMap === levelId);
  if (!chapter || !enemies.some(e => e.type === chapter.boss && e.alive && !e.asleep)) return null;
  return bossChallenge ? chapter.point : retryCells[levelId] ?? null;
}
