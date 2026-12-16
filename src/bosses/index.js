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
const STUN_TIME = 3.4;
const SYNTHETIC_OVERRIDE_DAMAGE = 15;
const DEFAULT_STUN_HINT = '✨ 破防眩晕中！抓紧全力输出！';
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
    hp: spec.hp, maxHp: spec.hp, phase: 1, phaseCount: spec.sprites.length,
    stagger: 0, stunned: 0, shielded: true,
    state: 'recover', spriteKey: spec.sprites[0], anchor: spec.anchor ?? 'bottom-center',
    facing: -1, onGround: !spec.altitude,
    ...spec.art,
  });

  const arena = createArena(ctx, body, bounds, floor);
  const telegraphs = [];
  const mechanisms = [];
  const extraBeats = [];
  const attacks = new Map();
  let disposed = false, time = 0, elapsed = 0, delay = 0.48, next = 0, move = null;
  let lastBreakHit = null, inUpdateTick = false;

  function spawn(projectile, bounces = false) {
    const live = ctx.spawnProjectile({ team: 'hostile', ...projectile });
    if (live && typeof live === 'object') attacks.set(live, bounces);
    return live;
  }

  function hitbox(attackSpec) {
    const live = ctx.spawnHitbox({ team: 'hostile', canInhale: false, ...attackSpec });
    if (live && typeof live === 'object') attacks.set(live, false);
    return live;
  }

  function queueBeat({ delay: wait = 0.58, lead = 0.58, attacks: list = [], effect } = {}) {
    if (disposed || body.hp <= 0 || body.stunned > 0) return;
    extraBeats.push({ until: wait, lead: Math.min(wait, lead), attacks: list, effect });
  }

  function retireAttacks(keepPink = false) {
    for (const attack of attacks.keys()) {
      if (keepPink && attack.isPinkParry) continue;
      attack.dead = true;
      attacks.delete(attack);
    }
  }

  function updateAttacks(dt) {
    for (const [attack, bounces] of attacks) {
      if (attack.dead || attack.ttl <= 0) attacks.delete(attack);
      else if (bounces && attack.y + attack.h + (attack.vy + (attack.gravity ?? 0) * dt) * dt >= floor) {
        attack.vy = -232;
      }
    }
  }

  function computePhase() {
    return Math.min(body.phaseCount, 1 + Math.floor((body.maxHp - body.hp) * body.phaseCount / body.maxHp));
  }

  function recover(seconds) {
    telegraphs.length = 0;
    move = null;
    delay = seconds;
    body.state = 'recover';
  }

  const hooks = {
    mechanisms,
    shatterShield,
    queueBeat,
    spawn,
    hitbox,
    get time() { return time; },
  };
  const pattern = spec.choreograph(arena, hooks);

  function syncHint() {
    if (disposed || body.hp <= 0) {
      encounter.puzzleHint = '';
      return;
    }
    if (body.stunned > 0 || !body.shielded) {
      encounter.puzzleHint = spec.stunHint ?? DEFAULT_STUN_HINT;
      return;
    }
    encounter.puzzleHint = pattern.getHint ? pattern.getHint() : '';
  }

  function enterPhase(phase, { keepStun = false, stunDuration = 0 } = {}) {
    body.phase = phase;
    body.spriteKey = spec.sprites[phase - 1];
    next = 0;
    extraBeats.length = 0;
    retireAttacks(true);
    ctx.burst?.(arena.centerX(), body.y + body.h / 2, spec.color, 24, 245);
    ctx.shake?.(8, 0.26);
    ctx.play?.('bossPhase');
    pattern.transition?.(phase);
    if (keepStun) {
      telegraphs.length = 0;
      move = null;
      body.shielded = false;
      body.stagger = 0;
      body.stunned = stunDuration;
      body.state = 'stunned';
      pattern.onShieldBreak?.();
    } else {
      body.stunned = 0;
      body.stagger = 0;
      body.shielded = true;
      recover(0.72);
      pattern.onShieldRaise?.();
    }
  }

  function shatterShield({
    bonusDamage = spec.breakDamage ?? 4,
    stun = spec.stunTime ?? STUN_TIME,
    hit = null,
    color = pink,
  } = {}) {
    if (disposed || body.hp <= 0 || !body.shielded) return false;
    if (hit && typeof hit === 'object') {
      lastBreakHit = hit;
      hit.hitIds?.add?.('boss:' + body.id);
    }
    body.shielded = false;
    body.stagger = 0;
    body.hitFlash = 0.18;
    telegraphs.length = 0;
    extraBeats.length = 0;
    move = null;
    retireAttacks(true);
    ctx.hitStop?.(0.045);
    ctx.shake?.(7, 0.22);
    ctx.play?.('parry');
    ctx.burst?.(arena.centerX(), body.y + body.h * 0.42, color, 26, 265);

    if (inUpdateTick && ctx.stage && body.hp <= bonusDamage) {
      body.hp = 1;
      body.stunned = stun;
      body.state = 'stunned';
      pattern.onShieldBreak?.();
      ctx.spawnHitbox?.({
        team: 'player', tag: 'super_pink_star', damage: 2, stagger: 0,
        x: body.x, y: body.y, w: body.w, h: body.h, ttl: 1 / 60,
      });
      syncHint();
      return true;
    }

    const prevPhase = body.phase;
    body.hp = clamp(body.hp - bonusDamage, 0, body.maxHp);
    if (body.hp === 0) {
      recover(0);
      retireAttacks();
      body.state = 'defeated';
      body.stunned = 0;
      pattern.onShieldBreak?.();
      syncHint();
      return true;
    }

    const nextPhase = computePhase();
    if (nextPhase !== prevPhase) {
      enterPhase(nextPhase, { keepStun: true, stunDuration: stun });
      if (inUpdateTick) ctx.emit?.('bossPhase', { phase: nextPhase });
    } else {
      body.stunned = stun;
      body.state = 'stunned';
      pattern.onShieldBreak?.();
    }
    syncHint();
    return true;
  }

  function takeHit(hit) {
    if (disposed || body.hp <= 0 || !hit || !Number.isFinite(hit.damage) || hit.damage <= 0) return false;
    if (hit === lastBreakHit) return false;

    const syntheticOverride = hit.bypassShield === true || hit.damage >= SYNTHETIC_OVERRIDE_DAMAGE;
    if (body.shielded && !syntheticOverride && hit.tag === 'super_pink_star' &&
        Number.isFinite(hit.y) && Number.isFinite(hit.h)) {
      const weakPoint = mechanisms.find(m =>
        m.active && (m.kind === 'hatch' || m.kind === 'mouth') &&
        hit.y < m.y + m.h && hit.y + hit.h > m.y);
      if (weakPoint && onMechanismHit(weakPoint, hit)) return true;
    }

    const appliedDamage = (body.shielded && !syntheticOverride) ? Math.min(1, hit.damage) : hit.damage;
    body.hp = clamp(body.hp - appliedDamage, 0, body.maxHp);
    body.hitFlash = 0.13;

    if (body.hp === 0) {
      recover(0);
      extraBeats.length = 0;
      retireAttacks();
      body.shielded = false;
      body.state = 'defeated';
      body.stunned = body.stagger = 0;
      pattern.onShieldBreak?.();
      syncHint();
      return true;
    }

    const phase = computePhase();
    if (phase !== body.phase) {
      enterPhase(phase, { keepStun: false });
      syncHint();
      return true;
    }

    if (body.stunned > 0) {
      body.state = 'stunned';
      syncHint();
      return true;
    }

    if (body.shielded) {
      body.stagger = 0;
      syncHint();
      return true;
    }

    const impact = Number.isFinite(hit.stagger) ? Math.max(0, hit.stagger) : 1;
    const heavy = hit.tag === 'hammer' ? Math.min(4, hit.damage) :
      ABILITIES.includes(hit.tag) && hit.damage >= 3 ? 2 : 0;
    body.stagger += Math.max(impact, heavy);
    if (body.stagger >= STAGGER_THRESHOLD) {
      recover(0.65);
      extraBeats.length = 0;
      retireAttacks(true);
      body.stagger = 0;
      body.stunned = spec.stunTime ?? STUN_TIME;
      ctx.burst?.(arena.centerX(), body.y + 18, pink, 19, 210);
      ctx.shake?.(4, 0.18);
      body.state = 'stunned';
    }
    syncHint();
    return true;
  }

  function onMechanismHit(mech, hit) {
    if (disposed || body.hp <= 0 || !mech || !mech.active) return false;
    if (hit && (hit.bypassShield === true || (hit.damage ?? 0) >= SYNTHETIC_OVERRIDE_DAMAGE)) return false;
    const target = mechanisms.find(m => m === mech || m.id === mech.id);
    if (!target || !target.active) return false;
    if (hit && hit.team === 'hostile') return false;
    const accepted = pattern.onMechanismHit ? pattern.onMechanismHit(target, hit ?? { team: 'player', tag: 'star', damage: 2 }) : false;
    syncHint();
    return Boolean(accepted);
  }

  function onPlayerOverlapMechanism(mech, player, input) {
    if (disposed || body.hp <= 0 || !mech || !mech.active) return false;
    const target = mechanisms.find(m => m === mech || m.id === mech.id);
    if (!target || !target.active) return false;
    const accepted = pattern.onPlayerOverlapMechanism
      ? pattern.onPlayerOverlapMechanism(target, player ?? ctx.player, input)
      : false;
    syncHint();
    return Boolean(accepted);
  }

  function beginMove() {
    const moves = pattern.phases[body.phase - 1];
    body.facing = arena.aim();
    move = moves[next % moves.length]();
    next = (next + 1) % moves.length;
    move.beats.sort((a, b) => a.at - b.at);
    move.duration ??= (move.beats.at(-1)?.at ?? 0.6) + 0.18;
    elapsed = 0;
    body.state = 'warn';
    move.start?.();
  }

  function advanceMove() {
    move.pose?.(elapsed);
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
    if (elapsed >= move.duration - 1e-8) recover(move.recovery ?? 1.15);
  }

  function advanceExtraBeats(dt) {
    for (let i = extraBeats.length - 1; i >= 0; i--) {
      const cue = extraBeats[i];
      cue.until -= dt;
      if (cue.until <= 1e-8) {
        extraBeats.splice(i, 1);
        for (const { fire } of cue.attacks) fire(spawn, hitbox);
        cue.effect?.();
      } else if (cue.until <= cue.lead + 1e-8) {
        const progress = clamp(1 - cue.until / cue.lead, 0, 1);
        for (const { mark } of cue.attacks) telegraphs.push({ ...mark, progress });
      }
    }
  }

  function update(dt) {
    body.prevX = body.x;
    body.prevY = body.y;
    if (disposed || body.hp === 0 || dt <= 0) return;
    inUpdateTick = true;
    try {
      time += dt;
      body.hitFlash = countdown(body.hitFlash, dt);
      body.invulnerable = countdown(body.invulnerable, dt);
      updateAttacks(dt);
      const wobble = Math.sin(time * (body.stunned ? 23 : 5));
      body.scaleX = 1 + wobble * (body.stunned ? 0.14 : 0.025);
      body.scaleY = 2 - body.scaleX;
      pattern.support?.(dt, move);

      if (body.stunned) {
        telegraphs.length = 0;
        extraBeats.length = 0;
        body.stunned = countdown(body.stunned, dt);
        body.vx = body.vy = 0;
        if (!body.stunned) {
          body.shielded = true;
          body.stagger = 0;
          recover(0.62);
          pattern.onShieldRaise?.();
        }
        syncHint();
        return;
      }

      pattern.motion?.(dt, move);
      telegraphs.length = 0;
      if (move) elapsed += dt;
      else {
        delay = countdown(delay, dt);
        if (!delay) beginMove();
      }
      if (move) advanceMove();
      advanceExtraBeats(dt);
      body.vx = (body.x - body.prevX) / dt;
      body.vy = (body.y - body.prevY) / dt;
      syncHint();
    } finally {
      inUpdateTick = false;
    }
  }

  function dispose() {
    disposed = true;
    telegraphs.length = 0;
    extraBeats.length = 0;
    for (const m of mechanisms) {
      m.active = false;
      m.lit = false;
    }
    mechanisms.length = 0;
    move = null;
    encounter.puzzleHint = '';
    retireAttacks();
  }

  const encounter = {
    body,
    telegraphs,
    mechanisms,
    puzzleHint: '',
    update,
    takeHit,
    onMechanismHit,
    onPlayerOverlapMechanism,
    dispose,
  };

  pattern.onShieldRaise?.();
  syncHint();

  return encounter;
}
