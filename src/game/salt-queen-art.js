import { dressBossMotion } from './boss-motion.js';

export function dressSaltQueen(enemy) {
  for (const material of enemy.mats) {
    if (enemy.game.gear?.env) {
      material.envMap = enemy.game.gear.env;
      material.envMapIntensity = .7;
    }
    material.needsUpdate = true;
  }
  return dressBossMotion(enemy);
}
