import { clamp } from '../engine/physics.js';

const restingScale = {
  slide: [1.19, 0.68], inhale: [1.13, 0.95], mouthful: [1.14, 1.04], puff: [1.12, 1.08],
};

// Critically damped recovery keeps rapid changes of pose smooth and frame-rate independent.
function spring(scale, velocity, target, dt) {
  const stiffness = 18;
  const decay = Math.exp(-stiffness * dt);
  const offset = scale - target;
  const momentum = velocity + stiffness * offset;
  return [target + (offset + momentum * dt) * decay, (velocity - stiffness * momentum * dt) * decay];
}

export function createPose(p) {
  let vx = 0, vy = 0;

  function deform(x, y) {
    p.scaleX = x;
    p.scaleY = y;
    vx = vy = 0;
  }

  function update(dt) {
    const target = restingScale[p.state];
    const [x, y] = target ?? [1, 1];
    [p.scaleX, vx] = spring(p.scaleX, vx, x, dt);
    [p.scaleY, vy] = spring(p.scaleY, vy, y, dt);
    p.scaleX = clamp(p.scaleX, 0.78, 1.28);
    p.scaleY = clamp(p.scaleY, 0.62, 1.22);
    const sprite = target && p.state !== 'slide' ? p.state : p.ability;
    p.spriteKey = 'kirby_' + (sprite === 'neutral' ? 'normal' : sprite);
  }

  return { deform, update };
}
