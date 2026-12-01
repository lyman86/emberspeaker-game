export class FrameBudget {
  constructor(fps) {
    this.fps = fps;
    this.resetClock();
  }

  resetClock() {
    this.last = null;
    this.next = 0;
    this.resetSamples();
  }

  resetSamples() { this.elapsed = this.frames = this.slowWindows = 0; }

  step(now, fps = this.fps) {
    const period = 1000 / fps;
    const elapsed = this.last === null ? period : now - this.last;
    if (now + 1.2 < this.next || elapsed < period * 0.62) return 0;
    // Keep the refresh phase on 60/90/120 Hz panels without catching up missed frames.
    this.next = this.last === null ? now + period : Math.max(this.next + period, now + period * 0.62);
    this.last = now;
    return elapsed;
  }

  sample(ms) {
    this.elapsed += ms;
    this.frames++;
    if (this.elapsed < 3000) return false;
    const belowTarget = this.frames * 1000 / this.elapsed < this.fps * 0.75;
    this.elapsed = this.frames = 0;
    this.slowWindows = belowTarget ? this.slowWindows + 1 : 0;
    return this.slowWindows >= 2;
  }
}

/** A projectile can enter and leave a small hit radius in one frame. */
export function sweptHit(ax, az, bx, bz, x, z, radius) {
  const dx = bx - ax, dz = bz - az, length = dx * dx + dz * dz;
  const t = length > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
  return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 < radius * radius;
}
