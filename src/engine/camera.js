import { VIEW } from '../config/constants.js';
import { clamp, countdown } from './physics.js';

export class Camera {
  constructor() {
    this.x = this.y = this.prevX = this.prevY = 0;
    this.shakeTime = this.amplitude = 0;
  }

  follow(p, room, dt, snap = false) {
    const left = room.minX ?? 0;
    const right = Math.max(left, (room.maxX ?? room.width) - VIEW.width);
    const bottom = Math.max(0, room.height - VIEW.height);
    const ahead = clamp(p.vx * 0.2, -95, 95);
    const x = clamp(p.x + p.w / 2 - VIEW.width * 0.4 + ahead, left, right);
    const y = clamp(p.y - VIEW.height * 0.58, 0, bottom);
    this.prevX = this.x;
    this.prevY = this.y;
    const rate = snap ? 1 : 1 - Math.exp(-8 * dt);
    this.x = clamp(this.x + (x - this.x) * rate, left, right);
    this.y += (y - this.y) * rate;
    if (snap) {
      this.prevX = this.x; this.prevY = this.y;
      this.shakeTime = 0;
    }
    this.shakeTime = countdown(this.shakeTime, dt);
  }

  shake(amount = 5, duration = 0.18) {
    this.amplitude = amount;
    this.shakeTime = duration;
    this.shakeDuration = duration;
  }

  sample(alpha = 1) {
    const t = this.shakeTime;
    const r = t ? this.amplitude * t / this.shakeDuration : 0;
    return {
      x: this.prevX + (this.x - this.prevX) * alpha + Math.cos(t * 121) * r,
      y: this.prevY + (this.y - this.prevY) * alpha + Math.sin(t * 168) * r,
    };
  }
}
