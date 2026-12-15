import { ENEMY_TAGS } from '../config/constants.js';
import { approach, center, countdown, createBody, isActive, isOneWay, moveBody, overlaps, sweep } from '../engine/physics.js';

const profiles = {
  waddle: { speed: 70, grip: 1300 },
  bronto: { speed: 0, grip: 0 },
  ember: { speed: 57, grip: 950, sight: 420, windup: 0.46, recovery: 1.9, color: '#ff9a56' },
  knight: { speed: 82, grip: 1400, sight: 245, windup: 0.38, recovery: 1.1, color: '#f9e28e' },
  chilly: { speed: 63, grip: 305, sight: 375, windup: 0.42, recovery: 1.85, color: '#a7f4ff' },
  bonkers: { speed: 44, grip: 1050, sight: 185, windup: 0.52, recovery: 1.35, color: '#ffd283' },
};

export function enemy(id, kind, x, feet, range = 86, fields = {}) {
  const w = kind === 'bonkers' ? 59 : 48;
  const h = kind === 'bonkers' ? 62 : 48;
  const homeY = feet - h;
  return {
    ...createBody({ id, kind, x, y: homeY, w, h, facing: -1, range, homeX: x, homeY,
      hp: kind === 'bonkers' ? 3 : 1, canInhale: true, copyTag: ENEMY_TAGS[kind],
      spriteKey: 'enemy_' + kind, anchor: kind === 'bronto' ? 'center' : 'bottom-center',
      artW: kind === 'bonkers' ? 82 : 65, artH: kind === 'bonkers' ? 82 : 65,
      state: 'patrol', cooldown: 0.8, timer: 0, hopTimer: 0.35, age: 0, respawnIn: 0 }),
    ...fields,
  };
}

function supportedAhead(e, level, direction, speed, dt) {
  const toe = e.x + (direction > 0 ? e.w : 0) + direction * (Math.abs(speed) * dt + 5);
  const feet = e.y + e.h;
  return level.platforms.some(t => isActive(t) && toe >= t.x && toe <= t.x + t.w
    && t.y >= feet - 8 && t.y <= feet + 14);
}

function canAdvance(e, level, direction, speed, dt) {
  const next = e.x + direction * Math.abs(speed) * dt;
  const withinPatrol = Math.abs(next - e.homeX) <= e.range
    || Math.abs(next - e.homeX) < Math.abs(e.x - e.homeX);
  return withinPatrol && (!e.onGround || supportedAhead(e, level, direction, speed, dt));
}

function canSee(e, player, level, sight) {
  const from = center(e);
  const to = center(player);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) < 38 || Math.hypot(dx, dy) > sight || Math.abs(dy) > 68) return false;
  const ray = { x: to.x, y: to.y, prevX: from.x, prevY: from.y, w: 1, h: 1 };
  return !level.platforms.some(t => isActive(t) && !isOneWay(t) && sweep(ray, t) !== Infinity);
}

function fire(e, ctx, spec) {
  e.shot = ctx.spawnProjectile({
    team: 'hostile', tag: e.copyTag, w: 26, h: 26, damage: 1, canInhale: true,
    x: e.facing > 0 ? e.x + e.w : e.x - 26, y: e.y + 11, ...spec,
  });
}

function stopShotAtWall(e, level, dt) {
  const shot = e.shot;
  if (!shot || shot.dead || !shot.ttl) return;
  const next = {
    ...shot, prevX: shot.x, prevY: shot.y, x: shot.x + shot.vx * dt,
    y: shot.y + (shot.vy + shot.gravity * dt) * dt,
  };
  if (level.platforms.some(t => isActive(t) && !isOneWay(t) && sweep(next, t) !== Infinity)) shot.dead = true;
}

function recover(e, profile) {
  e.state = 'recover';
  e.timer = 0.34;
  e.cooldown = profile.recovery;
}

function commit(e, profile, ctx) {
  if (e.kind === 'ember') {
    fire(e, ctx, { vx: e.facing * 276, vy: -160, gravity: 385, ttl: 1.5 });
  } else if (e.kind === 'chilly') {
    fire(e, ctx, { vx: e.facing * 305, vy: 0, ttl: 1.3 });
  } else {
    e.state = 'attack';
    e.timer = e.kind === 'knight' ? 0.32 : 0.8;
    if (e.kind === 'bonkers') {
      e.lunge = supportedAhead(e, ctx.level, e.facing, 106, 0.4);
      e.vy = -388;
    }
    return;
  }
  recover(e, profile);
}

function slam(e, ctx) {
  const x = e.facing > 0 ? e.x + e.w - 5 : e.x - 57;
  ctx.spawnHitbox({ team: 'hostile', tag: 'hammer', x, y: e.y + e.h - 34,
    w: 62, h: 34, ttl: 0.12, facing: e.facing, canInhale: false });
  ctx.burst(x + 30, e.y + e.h - 5, '#ffd283', 12, 145);
}

function pose(e) {
  if (e.state === 'windup') {
    e.scaleY = 0.72 + Math.sin(e.age * 36) * 0.045;
  } else if (e.state === 'attack') {
    e.scaleY = 1.16;
  } else if (!e.onGround) {
    e.scaleY = e.vy < 0 ? 1.09 : 0.93;
  } else {
    e.scaleY = 1 + Math.sin(e.age * 11) * 0.08;
  }
  e.scaleX = 2 - e.scaleY;
}

function groundAI(e, dt, ctx) {
  const { level, player } = ctx;
  const profile = profiles[e.kind];
  e.cooldown = countdown(e.cooldown, dt);
  e.timer = countdown(e.timer, dt);
  e.hopTimer = countdown(e.hopTimer, dt);
  if (e.state === 'recover' && !e.timer) e.state = 'patrol';
  if (e.state === 'patrol' && profile.sight && !e.cooldown && e.onGround
      && canSee(e, player, level, profile.sight)) {
    e.facing = center(player).x > center(e).x ? 1 : -1;
    e.state = 'windup';
    e.timer = profile.windup;
    ctx.burst(center(e).x, e.y + 4, profile.color, 7, 96);
  }
  if (e.state === 'windup' && !e.timer) {
    const playerInFront = Math.sign(center(player).x - center(e).x) === e.facing;
    if (playerInFront && canSee(e, player, level, profile.sight)) commit(e, profile, ctx);
    else recover(e, profile);
  }

  const attacking = e.state === 'attack';
  const speed = attacking ? (e.kind === 'knight' ? 268 : e.lunge ? 106 : 0) : profile.speed;
  const canMove = canAdvance(e, level, e.facing, speed, dt) && !e.blockedX;
  if (e.state === 'patrol' && !canMove) e.facing *= -1;
  if (attacking && (!e.timer || (!canMove && e.kind === 'knight'))) recover(e, profile);
  const active = e.state === 'patrol' || e.state === 'attack';
  const target = active && canAdvance(e, level, e.facing, speed, dt) ? e.facing * speed : 0;
  e.vx = approach(e.vx, target, profile.grip * dt);
  if (e.vx && !canAdvance(e, level, Math.sign(e.vx), e.vx, dt)) e.vx = 0;
  if (e.kind === 'ember' && e.state === 'patrol' && e.onGround && !e.hopTimer
      && supportedAhead(e, level, e.facing, profile.speed, 0.23)) {
    e.vy = -216;
    e.hopTimer = 0.79;
  }
  moveBody(e, level, dt);
  if (e.kind === 'bonkers' && e.state === 'attack' && e.onGround) {
    slam(e, ctx);
    recover(e, profile);
  }
  pose(e);
  if (e.y > level.pitY) {
    e.dead = true;
    onEnemyDefeated(e, 'pit', ctx);
    ctx.emit('enemyDefeated', { id: e.id, cause: 'pit' });
  }
}

export function updateEnemies(dt, ctx) {
  const { level, player } = ctx;
  for (const e of level.enemies) {
    stopShotAtWall(e, level, dt);
    if (e.dead) {
      if (!e.repeatable) continue;
      e.respawnIn = countdown(e.respawnIn, dt);
      if (e.respawnIn || Math.abs(player.x - e.homeX) < 250) continue;
      Object.assign(e, enemy(e.id, e.kind, e.homeX, e.homeY + e.h, e.range, {
        w: e.w, h: e.h, homeY: e.homeY, y: e.homeY, prevY: e.homeY,
        repeatable: true, dead: false, frozen: false, parked: false, shot: null,
      }));
    }
    if (e.frozen) continue;
    e.age += dt;
    if (e.kind === 'bronto') {
      e.prevX = e.x;
      e.prevY = e.y;
      e.x = e.homeX + e.range * Math.sin(e.age * 1.55);
      e.y = e.homeY - 38 * Math.sin(e.age * 2.7);
      e.facing = e.x < e.prevX ? -1 : 1;
      e.scaleX = 1 + Math.sin(e.age * 15) * 0.11;
      e.scaleY = 2 - e.scaleX;
    } else {
      groundAI(e, dt, ctx);
    }
  }
}

export function onEnemyDefeated(e, cause, ctx) {
  e.respawnIn = 5;
  ctx.burst(center(e).x, e.y + 12, cause === 'iceBlock' ? '#a7f4ff' : '#ffca72', 9);
}
