import { bounce, clamp, overlaps } from '../engine/physics.js';

export const smooth = t => t * t * (3 - 2 * t);
export const mix = (a, b, t) => a + (b - a) * t;
export const fraction = (elapsed, start, duration) => clamp((elapsed - start) / duration, 0, 1);

export function expandRect(rect, padX, padY = padX) {
  return {
    x: rect.x - padX,
    y: rect.y - padY,
    w: rect.w + padX * 2,
    h: rect.h + padY * 2,
  };
}

export function stompBouncePlayer(player, speed = 760) {
  if (!player || typeof player !== 'object') return;
  if (Number.isFinite(player.maxAirPuffs) && (player.vy ?? 0) >= 0) {
    bounce(player, speed);
  } else if ((player.vy ?? 0) >= 0) {
    player.vy = -speed;
    player.onGround = false;
    player.groundId = null;
  }
}

// Check if a falling player is stomping a mechanism in standalone rehearsal tests
// (live GameWorld runs updateBossMechanisms natively after player motion).
export function checkAerialStomp(player, mech, ctx = null) {
  if (ctx?.stage) return false;
  if (!player || !mech || !mech.active || player.bubble || player.cannonId || player.launchTime) return false;
  if ((player.vy ?? 0) <= 0 || player.onGround) return false;
  const prevBottom = (player.prevY ?? player.y) + (player.h ?? 52);
  if (prevBottom > mech.y + 22) return false;
  return overlaps(player, mech);
}

export function createArena(ctx, body, bounds, floor) {
  const left = bounds.x, right = left + bounds.w, top = bounds.y;
  const position = ratio => mix(left, right, ratio);
  const column = (cx, w, y = top + 78, bottom = floor, kind = 'column') => ({
    x: clamp(cx - w / 2, left, right - w), y, w, h: bottom - y, kind,
  });
  const centerX = () => body.x + body.w / 2;
  const centerY = () => body.y + body.h / 2;
  const aim = (from = centerX()) => ctx.player.x + ctx.player.w / 2 < from ? -1 : 1;
  const muzzle = (dir, gap = 12) => dir < 0 ? body.x - gap : body.x + body.w + gap;
  const lane = (from, y, h, dir, kind = 'column') => {
    const edge = clamp(from, left, right);
    return { x: dir < 0 ? left : edge, y, w: dir < 0 ? edge - left : right - edge, h, kind };
  };

  function shot(from, y, dir, speed, options = {}) {
    const { w = 36, h = w, pink = false, vy = 0, gravity = 0, tag = 'neutral',
      ttl = 5, bounce: bounces = false, cueY = y, cueH = h, cueTravel = Infinity } = options;
    const edge = clamp(from, left + w, right - w);
    const mark = lane(edge, cueY, cueH, dir, pink ? 'pink' : 'column');
    mark.w = Math.min(mark.w, w + cueTravel);
    if (dir < 0) mark.x = edge - mark.w;
    const fire = spawn => spawn({
      x: dir < 0 ? edge - w : edge, y, w, h, vx: dir * speed, vy, gravity, ttl,
      tag: pink ? 'star' : tag, isPinkParry: pink, canInhale: pink,
    }, bounces);
    return { mark, fire };
  }

  // Directional bullet-hell shot whose telegraph corridor strictly encloses the spawn box.
  function vectorShot(cx, cy, vx, vy, options = {}) {
    const {
      w = 32, h = w, pink = false, gravity = 0, tag = 'neutral',
      ttl = 4.6, bounce: bounces = false, preview = 0.52,
    } = options;
    const sx = clamp(cx - w / 2, left + 4, right - w - 4);
    const sy = clamp(cy - h / 2, top + 24, floor - h - 2);
    const ex = clamp(sx + vx * preview, left + 4, right - w - 4);
    const ey = clamp(sy + vy * preview + 0.5 * gravity * preview * preview, top + 16, floor - h);
    const x0 = Math.min(sx, ex);
    const y0 = Math.min(sy, ey);
    const mark = {
      x: x0,
      y: y0,
      w: Math.max(sx + w, ex + w) - x0,
      h: Math.max(sy + h, ey + h) - y0,
      kind: pink ? 'pink' : 'column',
    };
    const fire = spawn => spawn({
      x: sx, y: sy, w, h, vx, vy, gravity, ttl,
      tag: pink ? 'star' : tag, isPinkParry: pink, canInhale: pink,
    }, bounces);
    return { mark, fire };
  }

  function fan(cx, cy, dir, angles, speed, options = {}) {
    return angles.map(rad => {
      const vx = dir * Math.cos(rad) * speed;
      const vy = Math.sin(rad) * speed;
      return vectorShot(cx, cy, vx, vy, options);
    });
  }

  function ring(cx, cy, count, baseAngle, speed, options = {}) {
    const items = [];
    for (let i = 0; i < count; i++) {
      const theta = baseAngle + (i * Math.PI * 2) / count;
      items.push(vectorShot(cx, cy, Math.cos(theta) * speed, Math.sin(theta) * speed, options));
    }
    return items;
  }

  const pink = (from, y, dir, speed, options) =>
    shot(from, y, dir, speed, { w: 50, ...options, pink: true });

  const beam = (mark, color, ttl = 0.23) => ({
    mark,
    fire(_spawn, hitbox) {
      const { x, y, w, h } = mark;
      hitbox({ x, y, w, h, ttl, pierce: true });
      ctx.burst?.(x + w / 2, y + h - 10, color, 9, 200);
    },
  });

  const drop = (cx, y, size, speed, tag = 'neutral') => {
    const mark = column(cx, size + 14, y);
    return {
      mark,
      fire: spawn => spawn({
        x: mark.x + (mark.w - size) / 2, y,
        w: size, h: size, vy: speed, ttl: Math.max(0.25, (floor - y) / speed), tag, canInhale: false,
      }),
    };
  };

  return {
    ctx, body, floor, left, right, top, position, column, lane, centerX, centerY,
    aim, muzzle, shot, vectorShot, fan, ring, pink, beam, drop,
  };
}

// A beat's markers and release share the same geometry. Later beats can
// raise their cues while the earlier part of a pattern is already active.
export function beat(at, attacks, { lead = at, effect } = {}) {
  return { at, lead, attacks, effect, fired: false };
}

export function createRaftRide(arena, heights, color) {
  const { ctx, body, floor, position, column } = arena;
  const prefix = body.id + '-raft-';
  const leftEdges = [0.20, 0.421, 0.674];
  const width = (arena.right - arena.left) * 0.196;
  let index = 2, flight = null;
  const raft = i => ctx.level?.platforms?.find(t => t.id === prefix + i) ?? null;

  function transform() {
    const time = ctx.level?.time ?? 0;
    const tiles = heights.map((height, i) => {
      const period = [3.6, 4.35, 4.95][i];
      const phase = i / 3 - time / period;
      const motion = { dx: [16, 22, 18][i], dy: [17, 25, 20][i], period, phase };
      const baseX = position(leftEdges[i]);
      const baseY = floor + height;
      const wave = Math.sin(2 * Math.PI * (time / period + phase));
      const x = baseX + wave * motion.dx, y = baseY + wave * motion.dy;
      return {
        id: prefix + i, kind: 'moving', oneWay: true, x, y, w: width, h: 26,
        baseX, baseY, prevX: x, prevY: y, motion,
      };
    });
    const distance = tile => Math.abs(tile.x + tile.w / 2 - arena.centerX());
    const nearby = tiles.reduce((closest, tile) => distance(tile) < distance(closest) ? tile : closest);
    ctx.setArenaPlatforms(tiles);
    leap(tiles.indexOf(nearby), 0.65, 72);
  }

  function leap(target, duration = 0.64, height = 165) {
    flight = { x: body.x, y: body.y, elapsed: 0, duration, height };
    index = target;
  }

  function update(dt) {
    const tile = raft(index);
    if (!tile) return;
    const x = tile.x + (tile.w - body.w) / 2, y = tile.y - body.h;
    if (flight) {
      flight.elapsed += dt;
      const t = fraction(flight.elapsed, 0, flight.duration);
      body.x = mix(flight.x, x, smooth(t));
      body.y = mix(flight.y, y, smooth(t)) - Math.sin(t * Math.PI) * flight.height;
      if (t === 1) {
        flight = null;
        ctx.burst?.(x + body.w / 2, tile.y, color, 8, 115);
      }
    } else {
      body.x = x;
      body.y = y;
    }
    body.onGround = !flight;
    body.groundId = flight ? null : tile.id;
  }

  function pillar(i, w) {
    return column(position(leftEdges[i]) + width / 2, w, arena.top + 74, floor + 38);
  }

  // Mark the landing before the boss takes the high route between rafts.
  function hop(target, at) {
    const tile = raft(target);
    if (!tile || index === target) return beat(at, []);
    const mark = column(
      tile.baseX + tile.w / 2,
      body.w + 2 * tile.motion.dx,
      tile.baseY - tile.motion.dy - body.h,
      tile.baseY + tile.motion.dy,
    );
    return beat(at, [{ mark, fire: () => leap(target) }], { lead: Math.min(at, 0.72) });
  }

  return {
    transform, update, pillar, hop, raft,
    baseCenterX: i => position(leftEdges[i]) + width / 2,
    baseTopY: i => floor + heights[i],
    get index() { return index; },
  };
}
