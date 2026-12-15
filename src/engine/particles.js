import { countdown } from './physics.js';

export class Particles {
  constructor() { this.items = []; }

  burst(x, y, color = '#ffce56', count = 9, speed = 185) {
    for (let i = 0; i < Math.min(40, count); i++) {
      const angle = i * 2.39996 + 1.5;
      const v = speed * (0.55 + (i * 7 % 10) / 12);
      const ttl = 0.38 + (i % 5) * 0.07;
      this.items.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 90,
        size: 3 + i % 6, color, star: i % 3 === 0, ttl, life: ttl,
      });
    }
    if (this.items.length > 260) this.items.splice(0, this.items.length - 260);
  }

  update(dt) {
    for (const particle of this.items) {
      particle.ttl = countdown(particle.ttl, dt);
      particle.vy += 435 * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
    this.items = this.items.filter(p => p.ttl > 0);
  }
}
