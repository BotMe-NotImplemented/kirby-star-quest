import { ABILITIES, RULES } from '../config/constants.js';
import { createBody, countdown, movePlayer } from '../engine/physics.js';
import { attackWithCopy, COPY_COLORS, frontBox, SWORD_COMBO } from './attacks.js';
import { createPose } from './pose.js';

const pink = '#ff9acb';
const dust = '#ffe5cb';
const SLIDE_TIME = 0.24;
const PARRY_TIME = 0.22;

export function createPlayerController(ctx) {
  const p = {};
  const pose = createPose(p);
  let slideHit, trailTime, windPhase, attackPoseTime;
  let comboStep, comboTime, swordBuffer;

  function resetSword() {
    comboStep = comboTime = swordBuffer = 0;
  }

  function reset(spawn, loadout, { ability = 'neutral', mouthfulType = null } = {}) {
    for (const field of Object.keys(p)) delete p[field];
    Object.assign(p, createBody({ ...spawn, w: 46, h: 52 }), loadout, {
      hp: loadout.maxHearts, airPuffsLeft: loadout.maxAirPuffs,
      lastSafeAnchor: { ...spawn }, ability, mouthfulType,
      state: mouthfulType ? 'mouthful' : 'idle', inhaling: false, intake: null, cooldown: 0, slideTime: 0,
      parryWindow: 0, anchor: 'bottom-center',
    });
    slideHit = null;
    trailTime = windPhase = attackPoseTime = 0;
    resetSword();
    pose.deform(1, 1);
    pose.update(0);
  }

  function takeMouthful(type) {
    if (!p.inhaling || p.mouthfulType) return false;
    p.mouthfulType = type;
    p.inhaling = false;
    p.intake = null;
    p.state = 'mouthful';
    p.spriteKey = 'kirby_mouthful';
    pose.deform(1.14, 1.04);
    ctx.play('item');
    return true;
  }

  function changeAbility(ability) {
    p.ability = ability;
    p.cooldown = attackPoseTime = 0;
    resetSword();
  }

  function swallow() {
    const type = p.mouthfulType;
    if (!type || type === 'super_pink_star') return false;
    p.mouthfulType = null;
    if (ABILITIES.includes(type)) {
      changeAbility(type);
      pose.deform(1.23, 0.84);
      ctx.burst(p.x + p.w / 2, p.y + p.h / 2, COPY_COLORS[type], 18, 235);
    }
    ctx.play('item');
    return true;
  }

  function startSlide(held) {
    const direction = Number(!!held.right) - Number(!!held.left);
    p.facing = direction || p.facing;
    p.slideTime = SLIDE_TIME;
    slideHit = ctx.spawnHitbox({
      team: 'player', tag: p.ability, facing: p.facing, damage: 1, ttl: SLIDE_TIME,
      ...frontBox(p, 55, 26, p.h - 26, 18), follow: true, pierce: true,
    });
    pose.deform(1.24, 0.64);
    trailTime = 0;
    resetSword();
    ctx.play('attack');
  }

  function finishSlide() {
    if (slideHit) slideHit.dead = true;
    slideHit = null;
    p.slideTime = 0;
  }

  function motionFeedback(motion) {
    const x = p.x + p.w / 2, feet = p.y + p.h;
    switch (motion) {
      case 'jump':
        pose.deform(0.84, 1.18);
        ctx.play('jump');
        break;
      case 'land':
        pose.deform(1.22, 0.80);
        ctx.burst(x, feet - 2, dust, 9, 115);
        break;
      case 'puff':
        pose.deform(1.16, 1.12);
        ctx.burst(x - p.facing * 12, feet - 9, pink, 7, 125);
        ctx.play('puff');
        break;
    }
  }

  function updateAction(action, pressed) {
    if (action && p.mouthfulType && pressed.action) {
      if (ctx.spit()) pose.deform(1.21, 0.86);
      return;
    }
    if (p.mouthfulType || p.ability === 'neutral' || p.inhaling) {
      resetSword();
      return;
    }
    if (action && p.ability === 'sword' && pressed.action) swordBuffer = 0.12;
    if (p.cooldown || p.slideTime || p.launchTime) return;
    if (!(p.ability === 'sword' ? swordBuffer : action)) return;

    p.cooldown = attackWithCopy(ctx, p, comboStep);
    attackPoseTime = Math.min(p.cooldown, 0.19);
    pose.deform(1.21, 0.89);
    ctx.play('attack');
    if (p.ability === 'sword') {
      if (p.onGround && p.tiers.sword !== 2) {
        comboStep = (comboStep + 1) % SWORD_COMBO.length;
        comboTime = 0.68;
        swordBuffer = 0;
      } else resetSword();
    }
  }

  function updateTrail() {
    if (trailTime) return;
    if (p.slideTime) {
      ctx.burst(p.x + p.w / 2 - p.facing * 21, p.y + p.h - 4, dust, 4, 115);
      trailTime = 0.045;
    } else if (p.inhaling) {
      const x = p.x + p.w / 2 + p.facing * (102 + 43 * Math.cos(windPhase));
      const y = p.y + p.h / 2 + 38 * Math.sin(windPhase);
      ctx.burst(x, y, '#c8f5ff', 5, 96);
      windPhase += 1.8;
      trailTime = 0.06;
    }
  }

  function update(dt, { held, pressed, released }) {
    p.cooldown = countdown(p.cooldown, dt);
    p.slideTime = countdown(p.slideTime, dt);
    if (!p.slideTime && slideHit) finishSlide();
    trailTime = countdown(trailTime, dt);
    attackPoseTime = countdown(attackPoseTime, dt);
    comboTime = countdown(comboTime, dt);
    if (!comboTime) comboStep = 0;
    swordBuffer = countdown(swordBuffer, dt);
    p.parryWindow = pressed.jump && !p.onGround && !p.launchTime
      ? PARRY_TIME : countdown(p.parryWindow, dt);

    if (pressed.drop && p.ability !== 'neutral') {
      changeAbility('neutral');
      ctx.burst(p.x + p.w / 2, p.y + 6, '#ffdb65', 13, 215);
      ctx.play('item');
    }
    const swallowed = pressed.down && swallow();
    if (pressed.slide && !pressed.jump && p.onGround && !p.slideTime && !p.launchTime) {
      startSlide(held);
    }

    const action = !!((held.action || pressed.action) && !swallowed && !p.slideTime && !p.launchTime);
    const wasInhaling = p.inhaling;
    p.inhaling = action && !p.mouthfulType && (p.ability === 'neutral' || !!held.up);
    if (p.inhaling && !wasInhaling) {
      trailTime = windPhase = 0;
      pose.deform(1.17, 0.93);
    }
    // Let go of the button without losing the fall cap during an active puff.
    const moveHeld = p.floatTime > dt && p.vy >= 0 && !held.jump ? { ...held, jump: true } : held;
    const { scaleX, scaleY } = p;
    const motion = movePlayer(p, ctx.level, { held: moveHeld, pressed, released }, dt, {
      speed: p.inhaling ? 175 : RULES.runSpeed, lockVx: p.slideTime ? p.facing * 569 : undefined,
    });
    // The movement helper's baseline scale easing is replaced by the controller spring.
    p.scaleX = scaleX;
    p.scaleY = scaleY;
    if (p.slideTime && !p.onGround) finishSlide();
    if (p.onGround) p.parryWindow = 0;
    if (motion === 'launch') resetSword();
    motionFeedback(motion);
    p.intake = p.inhaling ? frontBox(p, 180, p.h + 66, -33, 26) : null;
    updateTrail();
    updateAction(action, pressed);

    p.state = p.launchTime ? 'launch' : p.slideTime ? 'slide' : p.inhaling ? 'inhale' :
      p.mouthfulType ? 'mouthful' : attackPoseTime ? 'attack' : p.floatTime ? 'puff' :
      !p.onGround ? 'jump' : Math.abs(p.vx) > 8 ? 'run' : 'idle';
    pose.update(dt);
  }
  return { player: p, reset, takeMouthful, update };
}
