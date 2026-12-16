import { DT, RULES } from '../config/constants.js';
import { EMPTY_INPUT } from './input.js';

const EPS = 1e-8;
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
export const approach = (n, target, delta) => n + clamp(target - n, -delta, delta);
export const countdown = (time, dt) => time > dt + EPS ? time - dt : 0;
export const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x &&
  a.y < b.y + b.h && a.y + a.h > b.y;
export const center = a => ({ x: a.x + a.w / 2, y: a.y + a.h / 2 });

// Slab intersection in relative motion. Return the time of impact within this tick.
export function sweep(a, b) {
  let enter = 0, exit = 1;
  for (const [axis, size, prev] of [['x', 'w', 'prevX'], ['y', 'h', 'prevY']]) {
    const a0 = a[prev] ?? a[axis], b0 = b[prev] ?? b[axis];
    const v = a[axis] - a0 - (b[axis] - b0);
    const lo = b0 - (a0 + a[size]), hi = b0 + b[size] - a0;
    if (Math.abs(v) < EPS) {
      if (lo >= 0 || hi <= 0) return Infinity;
    } else {
      const t0 = lo / v, t1 = hi / v;
      enter = Math.max(enter, Math.min(t0, t1));
      exit = Math.min(exit, Math.max(t0, t1));
      if (enter > exit) return Infinity;
    }
  }
  return exit > 0 ? enter : Infinity;
}

// All wall time is in seconds. A hold consumes real time without rounding to whole ticks.
export class FixedStepper {
  constructor() { this.reset(); }
  reset() { this.remainder = 0; this.hold = 0; }
  freeze(seconds) { this.hold = Math.max(this.hold, seconds); }
  advance(seconds, tick) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('Invalid frame duration');
    this.remainder += seconds;
    let steps = 0;
    while (this.remainder > 0) {
      const stopped = Math.min(this.hold, this.remainder);
      this.remainder -= stopped;
      this.hold -= stopped;
      if (this.remainder + EPS < DT) break;
      this.remainder = Math.max(0, this.remainder - DT);
      steps++;
      if (tick(DT) === false) { this.reset(); break; }
    }
    return steps;
  }
}

export function createBody(spec = {}) {
  return {
    x: 0, y: 0, w: 44, h: 52, vx: 0, vy: 0, facing: 1, onGround: false,
    groundId: null, dropId: null, dropTimer: 0, coyote: 0, jumpBuffer: 0,
    launchTime: 0, cannonId: null, floatTime: 0, invulnerable: 0, hitFlash: 0,
    windVx: 0, bounceLock: 0,
    scaleX: 1, scaleY: 1, bubble: null, ...spec,
    prevX: spec.x ?? 0, prevY: spec.y ?? 0,
  };
}

export function beatState(time, color, interval = RULES.beat) {
  if (!Number.isFinite(interval) || interval <= 0) interval = RULES.beat;
  const index = Math.floor((time + EPS) / interval);
  const left = interval * (index + 1) - time;
  const warning = left <= RULES.beatWarning + EPS;
  return {
    active: color === (index % 2 === 0 ? 'red' : 'blue'),
    warning, blink: warning && Math.floor((left + EPS) * 12) % 2 === 0,
  };
}

export const isActive = tile => tile.active !== false && !tile.hidden && !tile.broken;
export const isOneWay = tile => tile.oneWay ?? ['oneWay', 'cookie', 'beat', 'moving'].includes(tile.kind);

// Optional authored grid. Merge horizontal runs so walking over a seam is stable.
export function expandTilemap({ rows, size, x = 0, y = 0 }) {
  if (!Array.isArray(rows) || !Number.isFinite(size) || size <= 0) throw new TypeError('Invalid tilemap');
  const kinds = { '#': 'solid', '=': 'oneWay', '*': 'fragile' };
  const tiles = [];
  for (let row = 0; row < rows.length; row++) {
    const line = rows[row];
    if (typeof line !== 'string' || /[^.#=* ]/.test(line)) throw new TypeError('Invalid tilemap row ' + row);
    for (let col = 0; col < line.length;) {
      const symbol = line[col], start = col++;
      while (line[col] === symbol && symbol !== '*') col++;
      if (!kinds[symbol]) continue;
      tiles.push({
        id: 'grid:' + row + ':' + start, kind: kinds[symbol],
        x: x + start * size, y: y + row * size, w: (col - start) * size, h: size,
      });
    }
  }
  return tiles;
}

export function prepareRoom(room) {
  if (room.tilemap) room.platforms.push(...expandTilemap(room.tilemap));
  updatePlatforms(room, 0);
  for (const t of room.platforms) {
    t.prevX = t.x; t.prevY = t.y;
    t.dx = t.dy = 0;
  }
  return room;
}

export function updatePlatforms(level, dt = DT) {
  level.time = (level.time ?? 0) + dt;
  for (const tile of level.platforms) {
    tile.prevX = tile.x;
    tile.prevY = tile.y;
    if (tile.motion) {
      const m = tile.motion;
      tile.baseX ??= tile.x;
      tile.baseY ??= tile.y;
      const period = Number.isFinite(m.period) && m.period > 0 ? m.period : RULES.beat;
      const wave = Math.sin(2 * Math.PI * (level.time / period + (m.phase ?? 0)));
      tile.x = tile.baseX + (m.dx ?? 0) * wave;
      tile.y = tile.baseY + (m.dy ?? 0) * wave;
    }
    tile.dx = tile.x - tile.prevX;
    tile.dy = tile.y - tile.prevY;
    if (tile.kind === 'beat') Object.assign(tile, beatState(level.time, tile.color, tile.interval));
    if (tile.kind === 'cookie' && tile.state) {
      tile.remaining = countdown(tile.remaining, dt);
      if (!tile.remaining) {
        if (tile.state === 'wobble') {
          tile.active = false;
          tile.state = 'gone';
          tile.remaining = RULES.cookieRespawn;
        } else {
          tile.active = true;
          tile.state = null;
        }
      }
    }
    if (tile.kind === 'iceCrust') {
      tile.remaining = countdown(tile.remaining, dt);
      tile.active = tile.remaining > 0;
    }
  }
  for (const zone of level.zones ?? []) zone.frozenFor = countdown(zone.frozenFor, dt);
  for (const c of level.cannons ?? []) {
    const lo = c.minAngle ?? -1.4, hi = c.maxAngle ?? 0.1;
    c.angle = lo + (hi - lo) * (1 + Math.sin(level.time * (c.rotationSpeed ?? 2.6))) / 2;
    c.cooldown = countdown(c.cooldown, dt);
  }
}

function land(body, floor) {
  body.onGround = true;
  body.groundId = floor.id;
  body.vy = 0;
  if (floor.kind === 'cookie' && !floor.state && !body.isProp) {
    floor.state = 'wobble';
    floor.remaining = RULES.cookieDelay;
  }
}

function canBreak(body, tile) {
  if (tile.kind !== 'fragile' || body.launchTime <= 0) return false;
  tile.broken = true;
  return true;
}

// Axis sweeps use the previous surface for crossing tests and the new surface to snap.
// A rider follows the platform delta exactly once, even while descending.
export function moveBody(body, level, dt = DT, gravity = RULES.gravity) {
  const tiles = level.platforms;
  const ride = body.onGround && tiles.find(t => t.id === body.groundId && isActive(t));
  body.prevX = body.x;
  body.prevY = body.y;
  body.onGround = false;
  body.groundId = null;
  body.blockedX = body.blockedY = false;
  body.dropTimer = countdown(body.dropTimer, dt);
  if (!body.dropTimer) body.dropId = null;
  if (gravity) body.vy = Math.min(RULES.maxFall, body.vy + gravity * dt);
  let x = body.x + body.vx * dt + (ride?.dx ?? 0);
  for (const t of tiles) {
    if (!isActive(t) || isOneWay(t) || t === ride) continue;
    const top = t.prevY ?? t.y;
    if (body.y + body.h <= top + EPS || body.y >= top + t.h - EPS) continue;
    const left = t.prevX ?? t.x;
    if (body.x + body.w <= left + EPS && x + body.w > t.x) {
      if (canBreak(body, t)) continue;
      x = t.x - body.w;
    } else if (body.x >= left + t.w - EPS && x < t.x + t.w) {
      if (canBreak(body, t)) continue;
      x = t.x + t.w;
    } else continue;
    body.blockedX = true;
    body.vx = 0;
  }
  const minX = level.minX ?? 0;
  const maxX = (level.maxX ?? level.width ?? Infinity) - body.w;
  body.x = clamp(x, minX, maxX);
  if (x !== body.x) { body.blockedX = true; body.vx = 0; }
  let y = body.y + body.vy * dt + (ride?.dy ?? 0);
  let floor = null;
  for (const t of tiles) {
    if (!isActive(t) || (body.dropId != null && body.dropId === t.id)) continue;
    if (body.x + body.w <= t.x + EPS || body.x >= t.x + t.w - EPS) continue;
    const top = t.prevY ?? t.y;
    if (body.y + body.h <= top + EPS && y + body.h >= t.y - EPS) {
      if (canBreak(body, t)) continue;
      floor = t;
      y = t.y - body.h;
      body.blockedY = true;
    } else if (!isOneWay(t) && body.y >= top + t.h - EPS && y < t.y + t.h) {
      if (canBreak(body, t)) continue;
      y = t.y + t.h;
      body.vy = 0;
      body.blockedY = true;
    }
  }
  body.y = y;
  if (floor) land(body, floor);
  return floor;
}

export function refillPuffs(p) {
  p.airPuffsLeft = p.maxAirPuffs;
  p.floatTime = 0;
}

export function bounce(p, speed = RULES.stompSpeed) {
  refillPuffs(p);
  p.vy = -speed;
  p.groundId = null;
  p.onGround = false;
  p.coyote = p.jumpBuffer = p.launchTime = 0;
  p.bounceLock = 0.32;
  p.scaleX = 0.86;
  p.scaleY = 1.16;
}

function jump(p) {
  p.vy = -RULES.jumpSpeed;
  p.onGround = false;
  p.groundId = null;
  p.coyote = p.jumpBuffer = p.bounceLock = 0;
  p.scaleX = 0.85;
  p.scaleY = 1.15;
}

function nearLanding(p, level) {
  if (p.vy <= 0) return false;
  const feet = p.y + p.h;
  return level.platforms.some(t => isActive(t) && t.id !== p.dropId &&
    t.x < p.x + p.w && t.x + t.w > p.x &&
    t.y >= feet - EPS && t.y <= feet + Math.min(48, p.vy * RULES.jumpBuffer + 5));
}

function rememberAnchor(p, floor, level) {
  if (floor.kind !== 'solid' || floor.safe === false || floor.motion || isOneWay(floor)) return;
  if (p.x < floor.x || p.x + p.w > floor.x + floor.w) return;
  if (level.zones?.some(z => z.kind !== 'wind' && overlaps(p, z))) return;
  p.lastSafeAnchor = { x: p.x, y: p.y };
}

export function movePlayer(p, level, input = EMPTY_INPUT, dt = DT, opts = {}) {
  const { held = {}, pressed = {}, released = {} } = input;
  let event = null;
  const wasGrounded = p.onGround;
  p.coyote = p.onGround ? RULES.coyote : countdown(p.coyote, dt);
  p.jumpBuffer = pressed.jump ? RULES.jumpBuffer : countdown(p.jumpBuffer, dt);
  p.floatTime = countdown(p.floatTime, dt);
  p.bounceLock = countdown(p.bounceLock, dt);
  p.scaleX = approach(p.scaleX, 1, dt * 1.7);
  p.scaleY = approach(p.scaleY, 1, dt * 1.7);
  if (p.launchTime > 0) {
    const floor = moveBody(p, level, dt, 0);
    p.launchTime = p.blockedX || p.blockedY ? 0 : countdown(p.launchTime, dt);
    if (floor) { refillPuffs(p); rememberAnchor(p, floor, level); }
    return 'launch';
  }
  const dir = Number(!!held.right) - Number(!!held.left);
  if (dir && opts.lockVx == null) p.facing = dir;
  const accel = p.onGround ? RULES.groundAccel : RULES.airAccel;
  const speed = opts.speed ?? RULES.runSpeed;
  const baseVx = p.vx - p.windVx;
  const turning = dir !== 0 && baseVx !== 0 && Math.sign(baseVx) !== dir;
  const stepAccel = p.onGround
    ? (turning ? accel * 2.4 : dir === 0 ? accel * 1.45 : accel)
    : (turning ? accel * 2.2 : dir !== 0 ? accel * 1.45 : accel);
  p.vx = opts.lockVx ?? approach(baseVx, dir * speed, stepAccel * dt);
  const ground = p.onGround && level.platforms.find(t => t.id === p.groundId);
  if (pressed.jump && held.down && ground && isOneWay(ground)) {
    p.dropId = ground.id;
    p.dropTimer = RULES.dropTime;
    p.jumpBuffer = p.coyote = 0;
    p.groundId = null;
    p.onGround = false;
    p.vy = 110;
    event = 'drop';
  } else if (p.jumpBuffer && p.coyote) {
    jump(p);
    event = 'jump';
  } else if (pressed.jump && p.airPuffsLeft > 0 && !nearLanding(p, level) && !p.dropTimer) {
    p.airPuffsLeft--;
    p.vy = -RULES.puffSpeed;
    p.floatTime = 0.62;
    p.jumpBuffer = 0;
    p.scaleX = 1.2;
    p.scaleY = 0.91;
    event = 'puff';
  }
  if (released.jump && p.vy < 0 && !p.floatTime && !p.bounceLock) p.vy *= RULES.jumpCut;
  let wind = 0;
  for (const zone of level.zones ?? []) {
    if (zone.kind !== 'wind' || !overlaps(p, zone)) continue;
    wind += zone.ax ?? 0;
    p.vy = Math.max(-RULES.maxFall, p.vy + (zone.ay ?? 0) * dt);
  }
  p.windVx = wind ? clamp(p.windVx + wind * dt, -450, 450) : approach(p.windVx, 0, 1700 * dt);
  p.vx += p.windVx;
  const gravity = p.floatTime && held.jump ? RULES.gravity * 0.55 : RULES.gravity;
  if (p.floatTime && held.jump) p.vy = Math.min(p.vy, RULES.floatFall - gravity * dt);
  const floor = moveBody(p, level, dt, gravity);
  if (p.blockedX) p.windVx = 0;
  if (floor) {
    refillPuffs(p);
    rememberAnchor(p, floor, level);
    if (!wasGrounded) { p.scaleX = 1.14; p.scaleY = 0.86; event = 'land'; }
    if (p.jumpBuffer) { jump(p); event = 'jump'; }
  }
  return event;
}

export function enterCannon(p, c) {
  if (p.cannonId || p.launchTime || c.cooldown || (c.requiresFuse && !c.lit)) return false;
  p.cannonId = c.id;
  p.x = c.x + (c.w - p.w) / 2;
  p.y = c.y + (c.h - p.h) / 2;
  p.vx = p.vy = p.windVx = p.jumpBuffer = p.coyote = p.floatTime = 0;
  p.slideTime = p.parryWindow = 0;
  p.state = 'cannon';
  p.groundId = null;
  p.onGround = false;
  return true;
}

export function launchCannon(p, c) {
  const speed = c.speed ?? RULES.cannonSpeed;
  p.cannonId = null;
  c.cooldown = 0.65;
  p.vx = speed * Math.cos(c.angle);
  p.vy = speed * Math.sin(c.angle);
  p.facing = Math.sign(p.vx) || 1;
  p.launchTime = c.duration ?? RULES.cannonDuration;
  p.state = 'launch';
}

export function startRescue(p) {
  if (p.bubble) return false;
  p.hp = Math.max(0, p.hp - 1);
  if (!p.hp) return false;
  p.bubble = { from: { x: p.x, y: p.y }, to: { ...p.lastSafeAnchor }, elapsed: 0 };
  p.state = 'rescue'; p.inhaling = false; p.intake = null;
  p.parryWindow = p.slideTime = 0;
  p.onGround = false;
  p.cannonId = p.groundId = null;
  p.vx = p.vy = p.windVx = p.launchTime = p.floatTime = p.jumpBuffer = p.coyote = 0;
  p.invulnerable = RULES.rescueIFrames;
  return true;
}

export function updateRescue(p, dt = DT) {
  const b = p.bubble;
  if (!b) return;
  b.elapsed += dt;
  const t = Math.min(1, (b.elapsed + EPS) / RULES.rescueDuration);
  const ease = t * t * (3 - 2 * t);
  p.prevX = p.x; p.prevY = p.y;
  p.x = b.from.x + (b.to.x - b.from.x) * ease;
  p.y = b.from.y + (b.to.y - b.from.y) * ease - 150 * Math.sin(Math.PI * t);
  if (t === 1) {
    Object.assign(p, b.to);
    p.bubble = null;
    p.state = 'idle';
    p.invulnerable = RULES.rescueIFrames;
    refillPuffs(p);
  }
}
