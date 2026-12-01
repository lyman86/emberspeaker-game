import assert from 'node:assert/strict';
import { bossRetryCell, resumeStoryPosition } from '../src/game/story-position.js';
import { CHAPTERS } from '../src/game/runs.js';
import { LEVELS } from '../src/game/maps.js';

const map = {
  isFloor(x, z) { return x === 16 && z === 22; },
  cellOf(value) { return Math.floor(value / 4); },
  nearestFree(x, z) { return { x, z }; },
};
assert.deepEqual(resumeStoryPosition(map, [67.25, 91.5, 1.75], .6), { x: 67.25, z: 91.5, facing: 1.75 });
assert.equal(resumeStoryPosition(map, [0, 9999, 0], .6), null);
assert.equal(resumeStoryPosition(map, undefined, .6), null);
for (const chapter of CHAPTERS) {
  const enemy = { type: chapter.boss, alive: true, asleep: false };
  const def = LEVELS[chapter.bossMap]().def;
  const retry = bossRetryCell(chapter.bossMap, [enemy], false);
  if (chapter.id === 1) assert.equal(retry, null);
  else {
    const [x, z] = retry;
    assert.notEqual(def.g[z]?.[x], '#');
    assert.ok(def.g[z]?.[x]);
    const boss = def.spawns.find(spawn => spawn.type === chapter.boss);
    assert.ok(Math.hypot(x - boss.x, z - boss.z) <= 13, `chapter ${chapter.id} retry must be near its boss`);
  }
  assert.deepEqual(bossRetryCell(chapter.bossMap, [enemy], true), chapter.point);
  assert.equal(bossRetryCell(chapter.bossMap, [{ ...enemy, asleep: true }], false), null);
}
