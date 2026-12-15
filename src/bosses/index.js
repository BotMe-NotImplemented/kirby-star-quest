import { ABILITIES } from '../config/constants.js';
import { clamp, countdown, createBody } from '../engine/physics.js';
import { airship } from './airship.js';
import { createArena } from './choreography.js';
import { king } from './king.js';
import { penguin } from './penguin.js';
import { tree } from './tree.js';

const roster = {
  tree_elder: tree,
  clockwork_penguin: penguin,
  steam_airship: airship,
  star_hammer_king: king,
};
const STAGGER_THRESHOLD = 8;
const STUN_TIME = 1.35;
const pink = '#ff59ad';

export function createBossEncounter(bossId, ctx) {
  if (!Object.hasOwn(roster, bossId)) throw new RangeError('Unknown boss ' + bossId);
  const spec = roster[bossId];
  const bounds = ctx.level.arena;
  // The arena's permanent entrance is also the height reference after a floor swap.
  const floor = bounds.spawn ? bounds.spawn.y + 52 : bounds.y + bounds.h - 136;
  const [w, h] = spec.size;
  const x = spec.home ? bounds.x + bounds.w * spec.home - w / 2 : bounds.x + bounds.w - 320;
  const body = createBody({
    id: bossId, name: spec.name, x, y: floor - h - (spec.altitude ?? 0), w, h,
    hp: spec.hp, maxHp: spec.hp, phase: 1, phaseCount: spec.sprites.length, stagger: 0, stunned: 0,
    state: 'recover', spriteKey: spec.sprites[0], anchor: spec.anchor ?? 'bottom-center',
    facing: -1, onGround: !spec.altitude,
    ...spec.art,
  });
  const arena = createArena(ctx, body, bounds, floor);
  const pattern = spec.choreograph(arena);
  const telegraphs = [];
  const attacks = new Map();
  let disposed = false, time = 0, elapsed = 0, delay = 0.54, next = 0, move = null;

  function spawn(projectile, bounce = false) {
    const live = ctx.spawnProjectile({ team: 'hostile', ...projectile });
    if (live && typeof live === 'object') attacks.set(live, bounce);
  }

  function hitbox(spec) {
    const live = ctx.spawnHitbox({ team: 'hostile', canInhale: false, ...spec });
    if (live && typeof live === 'object') attacks.set(live, false);
  }

  function retireAttacks(keepPink = false) {
    for (const attack of attacks.keys()) {
      if (keepPink && attack.isPinkParry) continue;
      attack.dead = true;
      attacks.delete(attack);
    }
  }

  function updateAttacks(dt) {
    for (const [attack, bounce] of attacks) {
      if (attack.dead || attack.ttl <= 0) attacks.delete(attack);
      else if (bounce && attack.y + attack.h + (attack.vy + attack.gravity * dt) * dt >= floor) {
        attack.vy = -226;
      }
    }
  }

  function recover(seconds) {
    telegraphs.length = 0;
    move = null;
    delay = seconds;
    body.state = 'recover';
  }

  function takeHit(hit) {
    if (disposed || body.hp <= 0 || !Number.isFinite(hit.damage) || hit.damage <= 0) return false;
    body.hp = clamp(body.hp - hit.damage, 0, body.maxHp);
    body.hitFlash = 0.13;
    if (body.hp === 0) {
      recover(0);
      retireAttacks();
      body.state = 'defeated';
      body.stunned = body.stagger = 0;
      return true;
    }

    const phase = Math.min(body.phaseCount, 1 + Math.floor((body.maxHp - body.hp) * body.phaseCount / body.maxHp));
    if (phase !== body.phase) {
      body.phase = phase;
      body.spriteKey = spec.sprites[phase - 1];
      next = 0;
      recover(0.72);
      retireAttacks(true);
      ctx.burst(arena.centerX(), body.y + body.h / 2, spec.color, 24, 245);
      ctx.shake(8, 0.26);
      pattern.transition?.(phase);
    }

    if (body.stunned > 0) {
      body.state = 'stunned';
      return true;
    }

    const impact = Number.isFinite(hit.stagger) ? Math.max(0, hit.stagger) : 1;
    // Tier II strikes carry more damage. Honor higher explicit stagger values too.
    const heavy = hit.tag === 'hammer' ? Math.min(4, hit.damage) :
      ABILITIES.includes(hit.tag) && hit.damage >= 3 ? 2 : 0;
    body.stagger += Math.max(impact, heavy);
    if (body.stagger >= STAGGER_THRESHOLD) {
      recover(0.65);
      retireAttacks(true);
      body.stagger = 0;
      body.stunned = STUN_TIME;
      ctx.burst(arena.centerX(), body.y + 18, pink, 19, 210);
      ctx.shake(4, 0.18);
      body.state = 'stunned';
    }
    return true;
  }

  function beginMove() {
    const moves = pattern.phases[body.phase - 1];
    body.facing = arena.aim();
    move = moves[next]();
    next = (next + 1) % moves.length;
    move.beats.sort((a, b) => a.at - b.at);
    move.duration ??= move.beats.at(-1).at + 0.18;
    elapsed = 0;
    body.state = 'warn';
    move.start?.();
  }

  function advanceMove() {
    move.pose?.(elapsed);
    telegraphs.length = 0;
    for (const cue of move.beats) {
      if (cue.fired) continue;
      const until = cue.at - elapsed;
      if (until <= 1e-8) {
        cue.fired = true;
        body.state = 'active';
        for (const { fire } of cue.attacks) fire(spawn, hitbox);
        cue.effect?.();
      } else if (until <= cue.lead + 1e-8) {
        const progress = clamp(1 - until / cue.lead, 0, 1);
        for (const { mark } of cue.attacks) telegraphs.push({ ...mark, progress });
      }
    }
    if (elapsed >= move.duration - 1e-8) recover(move.recovery);
  }

  function update(dt) {
    body.prevX = body.x;
    body.prevY = body.y;
    if (disposed || body.hp === 0 || dt <= 0) return;
    time += dt;
    body.hitFlash = countdown(body.hitFlash, dt);
    body.invulnerable = countdown(body.invulnerable, dt);
    updateAttacks(dt);
    const wobble = Math.sin(time * (body.stunned ? 23 : 5));
    body.scaleX = 1 + wobble * (body.stunned ? 0.14 : 0.025);
    body.scaleY = 2 - body.scaleX;
    pattern.support?.(dt, move);
    if (body.stunned) {
      body.stunned = countdown(body.stunned, dt);
      body.vx = body.vy = 0;
      if (!body.stunned) body.state = 'recover';
      return;
    }

    pattern.motion?.(dt, move);
    if (move) elapsed += dt;
    else {
      delay = countdown(delay, dt);
      if (!delay) beginMove();
    }
    if (move) advanceMove();
    body.vx = (body.x - body.prevX) / dt;
    body.vy = (body.y - body.prevY) / dt;
  }

  function dispose() {
    disposed = true;
    telegraphs.length = 0;
    move = null;
    retireAttacks();
  }

  return { body, telegraphs, update, takeHit, dispose };
}
