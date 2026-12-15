// W1 replacement boundary. All input is sampled once per simulation tick.
import { ABILITIES, RULES } from '../config/constants.js';
import { createBody, countdown, movePlayer } from '../engine/physics.js';

export function createPlayerController(ctx) {
  const player = {};
  const p = player;

  function reset(spawn, loadout) {
    for (const field of Object.keys(p)) delete p[field];
    Object.assign(p, createBody({ ...spawn, w: 46, h: 52 }), loadout, {
      hp: loadout.maxHearts, airPuffsLeft: loadout.maxAirPuffs,
      lastSafeAnchor: { ...spawn }, ability: 'neutral', mouthfulType: null,
      state: 'idle', inhaling: false, intake: null, cooldown: 0, slideTime: 0,
      parryWindow: 0, spriteKey: 'kirby_normal', anchor: 'bottom-center',
    });
  }

  function takeMouthful(type) {
    if (!p.inhaling || p.mouthfulType) return false;
    p.mouthfulType = type;
    p.inhaling = false; p.intake = null;
    p.state = 'mouthful'; p.spriteKey = 'kirby_mouthful';
    ctx.play('item');
    return true;
  }

  function useAbility() {
    const tag = p.ability, evolved = p.tiers[tag] === 2;
    const ranged = tag === 'flame' || tag === 'ice';
    const w = (ranged ? 40 : tag === 'hammer' ? 94 : 110) + (evolved ? 26 : 0);
    const h = ranged ? (evolved ? 55 : 36) : (tag === 'hammer' ? 98 : 66);
    const hit = {
      team: 'player', tag, w, h, x: p.facing > 0 ? p.x + p.w - 12 : p.x - w + 12,
      y: p.y + (p.h - h) / 2, damage: (tag === 'hammer' ? 3 : 2) + Number(evolved),
      ttl: ranged ? 0.72 : 0.13, facing: p.facing, pierce: evolved || !ranged,
    };
    if (ranged) ctx.spawnProjectile({ ...hit, vx: p.facing * 685 });
    else ctx.spawnHitbox({ ...hit, follow: true });
    p.cooldown = tag === 'hammer' ? 0.52 : 0.29;
    p.scaleX = 1.22; p.scaleY = 0.91;
    ctx.play('attack');
  }

  function update(dt, { held, pressed, released }) {
    p.cooldown = countdown(p.cooldown, dt);
    p.slideTime = countdown(p.slideTime, dt);
    p.parryWindow = pressed.jump && !p.onGround ? 0.14 : countdown(p.parryWindow, dt);
    if (pressed.drop) { p.ability = 'neutral'; p.mouthfulType = null; }
    if (pressed.down && p.mouthfulType && p.mouthfulType !== 'super_pink_star') {
      if (ABILITIES.includes(p.mouthfulType)) p.ability = p.mouthfulType;
      p.mouthfulType = null;
      ctx.play('item');
    }
    if (pressed.slide && p.onGround && !p.slideTime) {
      p.slideTime = 0.24;
      p.scaleY = 0.62;
      ctx.spawnHitbox({ team: 'player', tag: 'neutral', damage: 1, ttl: 0.24,
        x: p.x - 6, y: p.y + 20, w: p.w + 12, h: 32, follow: true, pierce: true });
    }
    const action = (held.action || pressed.action) && !p.slideTime && !p.launchTime;
    p.inhaling = !!(action && !p.mouthfulType && (p.ability === 'neutral' || held.up));
    const motion = movePlayer(p, ctx.level, { held, pressed, released }, dt, {
      speed: p.inhaling ? 175 : RULES.runSpeed, lockVx: p.slideTime ? p.facing * 569 : undefined,
    });
    if (motion === 'jump' || motion === 'puff') ctx.play(motion);
    p.intake = p.inhaling ? {
      x: p.facing > 0 ? p.x : p.x + p.w - 190, y: p.y - 34, w: 190, h: p.h + 68,
    } : null;
    if (action && p.mouthfulType && pressed.action) ctx.spit();
    else if (action && !p.inhaling && !p.mouthfulType && !p.cooldown) useAbility();

    p.state = p.launchTime ? 'launch' : p.slideTime ? 'slide' : p.inhaling ? 'inhale' :
      p.mouthfulType ? 'mouthful' : p.floatTime ? 'puff' : !p.onGround ? 'jump' :
      p.cooldown ? 'attack' : Math.abs(p.vx) > 8 ? 'run' : 'idle';
    const pose = ['inhale', 'mouthful', 'puff'].includes(p.state) ? p.state :
      p.ability === 'neutral' ? 'normal' : p.ability;
    p.spriteKey = 'kirby_' + pose;
  }
  return { player, reset, takeMouthful, update };
}
