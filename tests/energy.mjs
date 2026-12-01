import assert from 'node:assert/strict';
import { Scene } from 'three';
import { GameAudio } from '../src/core/audio.js';
import { FrameBudget, sweptHit } from '../src/core/frame-budget.js';
import { Particles } from '../src/core/particles.js';
import { Level } from '../src/game/level.js';

for (const hz of [60, 90, 120, 144]) {
  const budget = new FrameBudget(30);
  let frames = 0;
  for (let i = 0; i < hz * 3; i++) {
    const ms = budget.step(i * 1000 / hz);
    if(ms) { frames++; assert.equal(budget.sample(ms), false); assert(ms >= 22 && ms <= 44); }
  }
  assert.equal(frames, 90);
  budget.resetClock();
  assert.equal(budget.step(15000), 1000 / 30, 'resuming a hidden tab cannot jump the simulation clock');
}
{
  const budget = new FrameBudget(30);
  for (let i = 0; i < 59; i++) assert.equal(budget.sample(50), false, 'one slow window does not prompt');
  budget.resetSamples();
  for (let i = 0; i < 119; i++) assert.equal(budget.sample(50), false);
  assert.equal(budget.sample(50), true, 'six continuous seconds at 20 FPS warrant a prompt');
  assert.equal(budget.fps, 30, 'sampling cannot change the selected tier');
  budget.resetSamples();
  for (let i = 0; i < 240; i++) assert.equal(budget.sample(33), false);
  assert(sweptHit(0,0,4,0,2,.25,.5), 'fast projectiles hit a target between frames');
  assert(!sweptHit(0,0,4,0,2,1,.5));
}
{
  const ps = new Particles(new Scene(), 5000);
  const spawn = (x, life, color) => ps.emit({pos:{x,y:1,z:0},life:[life,life],size:[1,1],c0:color,c1:color});
  spawn(5,.1,[1,0,0]); spawn(12,2,[0,1,0]); spawn(24,2,[0,0,1]);
  ps.update(.2, 600, 33);
  assert.equal(ps.active, 2);
  assert.deepEqual(Array.from(ps.pos.slice(0,6)), [24,1,0,12,1,0]);
  assert.equal(ps.col[2], 1, 'all state travels with the surviving particle');
  assert.equal(ps.geo.drawRange.count, 2);
  assert.deepEqual(ps.geo.attributes.position.updateRanges, [{start:0,count:6}]);
  ps.clear(); const version = ps.geo.attributes.position.version;
  ps.update(.2, 600, 33);
  assert.equal(ps.geo.drawRange.count, 0);
  assert.equal(ps.points.visible, false);
  assert.equal(ps.geo.attributes.position.version, version);
  spawn(2,1,[1,0,0]); ps.update(.1,600,33);
  assert.equal(ps.geo.drawRange.count, 1);
}
{
  const level = Object.assign(Object.create(Level.prototype), {
    w:6, h:6, solidGrid:new Uint8Array(36), colliderCells:new Array(36), boxes:[]
  });
  const circles = [{x:8.31,z:7.78,r:.9},{x:14,z:16,r:1.4}];
  for (const c of circles) level.addCircle(c.x,c.z,c.r);
  level.addBox(12.7,10.1,4.2,.33,.79);
  level.addBox(7.8,16.4,1.2,2.75,1.92);
  for (const r of [0,.15,.6,1.8,2.8]) for (let x=1; x<23; x+=.27) for (let z=1; z<23; z+=.39) {
    const expected = level.wallBlocked(x,z,r) || circles.some(c=>Math.hypot(x-c.x,z-c.z)<c.r+r-.001)
      || level.boxes.some(b=>{
        const dx=x-b.x,dz=z-b.z,lx=Math.abs(dx*b.cos-dz*b.sin),lz=Math.abs(dx*b.sin+dz*b.cos);
        return Math.max(0,lx-b.hx)**2+Math.max(0,lz-b.hz)**2<r*r-.001 || r===0&&lx<b.hx&&lz<b.hz;
      });
    assert.equal(level.blocked(x,z,r),expected);
  }
}
{
  const audio = new GameAudio(), calls = [];
  audio.ctx = {suspend:async()=>calls.push('suspend'), resume:async()=>calls.push('resume')};
  audio.setInactive(true); audio.setInactive(true); audio.setInactive(false);
  assert.deepEqual(calls,['suspend','resume']);
}
console.log('30 FPS cadence, sustained slowdown detection, projectile sweeps, compact GPU uploads, collider parity and audio sleep passed.');
