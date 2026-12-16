import { ABILITIES, RULES } from '../config/constants.js';
import { createBody, countdown, movePlayer } from '../engine/physics.js';
import { attackAirPuff, attackWithCopy, COPY_COLORS, frontBox, SWORD_COMBO } from './attacks.js';
import { createPose } from './pose.js';

const pink = '#ff9acb';
const dust = '#ffe5cb';
const SLIDE_TIME = 0.24;
const SLIDE_IFRAMES = 0.18;
const PARRY_TIME = 0.22;

export function createPlayerController(ctx) {
  const p = {};
  const pose = createPose(p);
  let slideHit, trailTime, windPhase, attackPoseTime;
  let comboStep, comboTime, swordBuffer;
  let holdTime, chargeAbility, chargeTime, dashTime, dashSpeed;

  function resetCombatState() {
    comboStep = comboTime = swordBuffer = 0;
    holdTime = chargeTime = dashTime = dashSpeed = 0;
    chargeAbility = null;
  }

  function reset(spawn, loadout, { ability = 'neutral', mouthfulType = null } = {}) {
    for (const field of Object.keys(p)) delete p[field];
    Object.assign(p, createBody({ ...spawn, w: 46, h: 52 }), loadout, {
      hp: loadout.maxHearts, airPuffsLeft: loadout.maxAirPuffs,
      lastSafeAnchor: { ...spawn }, ability, mouthfulType,
      state: mouthfulType ? 'mouthful' : 'idle', inhaling: false, directInhale: false,
      intake: null, cooldown: 0, slideTime: 0, parryWindow: 0, anchor: 'bottom-center',
    });
    slideHit = null;
    trailTime = windPhase = attackPoseTime = 0;
    resetCombatState();
    pose.deform(1, 1);
    pose.update(0);
  }

  function takeMouthful(type) {
    if (!p.inhaling || p.mouthfulType) return false;
    p.mouthfulType = type;
    p.inhaling = false;
    p.directInhale = false;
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
    resetCombatState();
  }

  function equipAbility(ability) {
    changeAbility(ability);
    p.mouthfulType = null;
    p.inhaling = false;
    p.directInhale = false;
    p.intake = null;
    pose.deform(1.24, 0.84);
    if (ABILITIES.includes(ability)) {
      ctx.burst(p.x + p.w / 2, p.y + p.h / 2, COPY_COLORS[ability], 18, 235);
    }
    ctx.play('item');
    pose.update(0);
    return true;
  }

  function swallow() {
    const type = p.mouthfulType;
    if (!type || type === 'super_pink_star') return false;
    const old = p.ability;
    p.mouthfulType = null;
    if (ABILITIES.includes(type)) {
      if (old !== 'neutral' && old !== type) {
        ctx.dropAbilityStar?.(old, {
          x: p.x + (p.w - 40) / 2 - p.facing * 14, y: p.y - 8,
          vx: -p.facing * 145, vy: -330, grace: 0.42,
        });
      }
      changeAbility(type);
      pose.deform(1.23, 0.84);
      ctx.burst(p.x + p.w / 2, p.y + p.h / 2, COPY_COLORS[type], 18, 235);
      ctx.emit?.('abilitySwap', { ability: type, previous: old });
    }
    ctx.play('item');
    return true;
  }

  function cancelAttackRecovery() {
    p.cooldown = attackPoseTime = 0;
    holdTime = chargeTime = dashTime = 0;
    chargeAbility = null;
    swordBuffer = 0;
  }

  function startSlide(held) {
    cancelAttackRecovery();
    p.inhaling = false;
    p.directInhale = false;
    p.intake = null;
    const direction = Number(!!held.right) - Number(!!held.left);
    p.facing = direction || p.facing;
    p.slideTime = SLIDE_TIME;
    p.invulnerable = Math.max(p.invulnerable, SLIDE_IFRAMES);
    slideHit = ctx.spawnHitbox({
      team: 'player', tag: p.ability, facing: p.facing, damage: 1, ttl: SLIDE_TIME,
      ...frontBox(p, 55, 26, p.h - 26, 18), follow: true, pierce: true,
    });
    pose.deform(1.24, 0.64);
    trailTime = 0;
    comboStep = comboTime = 0;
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

  function exhaleForAttack() {
    if (p.floatTime > 0) {
      p.floatTime = 0;
      ctx.burst(p.x + p.w / 2 - p.facing * 14, p.y + p.h / 2, '#dff8ff', 5, 110);
    }
  }

  function startDashBurst() {
    finishSlide();
    dashTime = p.ability === 'ice' ? 0.24 : 0.22;
    dashSpeed = p.tiers[p.ability] === 2 ? 635 : 560;
    p.invulnerable = Math.max(p.invulnerable, 0.24);
    p.vx = p.facing * dashSpeed;
  }

  function fireCopyMove(move) {
    exhaleForAttack();
    p.cooldown = attackWithCopy(ctx, p, { comboStep, move });
    attackPoseTime = Math.min(p.cooldown, 0.19);
    pose.deform(move === 'pogo' ? 0.88 : 1.21, move === 'pogo' ? 1.18 : 0.89);
    ctx.play('attack');
  }

  function updateCombat(dt, { held, attackPressed, attackHeld, attackReleased, explicitAttack, wasSliding }) {
    if (p.mouthfulType) {
      resetCombatState();
      if (attackPressed && ctx.spit()) pose.deform(1.21, 0.86);
      return;
    }
    if (p.inhaling || p.launchTime) {
      resetCombatState();
      return;
    }

    // Neutral explicit Attack fires a snappy Air Puff Pop without interfering with legacy Action inhale.
    if (p.ability === 'neutral') {
      resetCombatState();
      if (explicitAttack && !p.cooldown && !p.slideTime) {
        exhaleForAttack();
        p.cooldown = attackAirPuff(ctx, p);
        attackPoseTime = 0.14;
        pose.deform(1.18, 0.88);
        ctx.play('puff');
      }
      return;
    }

    // Track charge timers for Sword Spin Cleave (>=0.28s) and Hammer Blazing Grand Flip (>=0.32s).
    if (p.ability === 'sword' || p.ability === 'hammer') {
      if (attackPressed) {
        chargeAbility = p.ability;
        chargeTime = 0;
      } else if (attackHeld && chargeAbility === p.ability) {
        chargeTime += dt;
      }
      const threshold = p.ability === 'sword' ? 0.28 : 0.32;
      if (attackReleased && chargeAbility === p.ability && chargeTime >= threshold) {
        chargeAbility = null;
        chargeTime = 0;
        swordBuffer = 0;
        if (p.slideTime) finishSlide();
        fireCopyMove('charge');
        comboStep = comboTime = 0;
        return;
      }
      if (!attackHeld && !attackPressed) {
        chargeAbility = null;
        chargeTime = 0;
      }
    } else {
      chargeAbility = null;
      chargeTime = 0;
    }

    // Track continuous hold time for Flame Flamethrower (>=0.16s) & Ice Frost Breath (>=0.18s).
    if (attackHeld && !attackPressed) holdTime += dt;
    else if (attackPressed) holdTime = 0;
    else holdTime = 0;

    // Dash/Slide + Attack derivations for Flame Dash & Ice Skate Lance!
    const forwardHeld = (p.facing > 0 && held.right) || (p.facing < 0 && held.left);
    const rushTrigger = wasSliding || p.slideTime > 0 ||
      (p.onGround && forwardHeld && Math.abs(p.vx) >= RULES.runSpeed * 0.88 && p.cooldown > 0 && !dashTime);
    if (attackPressed && rushTrigger && (p.ability === 'flame' || p.ability === 'ice')) {
      startDashBurst();
      fireCopyMove('dash');
      return;
    }

    // Cancel slide into Sword / Hammer attack with zero stiffness when Attack is pressed mid-slide.
    if (attackPressed && p.slideTime > 0) finishSlide();

    if (attackPressed && p.ability === 'sword') swordBuffer = 0.14;
    if (p.cooldown || p.slideTime || dashTime) return;

    if (p.ability === 'sword') {
      if (!swordBuffer) return;
      swordBuffer = 0;
      if (!p.onGround) {
        fireCopyMove(held.down ? 'pogo' : 'air');
        comboStep = comboTime = 0;
      } else {
        fireCopyMove('tap');
        comboStep = (comboStep + 1) % SWORD_COMBO.length;
        comboTime = 0.68;
      }
      return;
    }

    if (p.ability === 'hammer') {
      if (!attackPressed) return;
      fireCopyMove(p.onGround ? 'tap' : 'air');
      return;
    }

    // Flame and Ice support tap, air variants, and continuous hold stream.
    if (p.ability === 'flame') {
      if (attackPressed) fireCopyMove('tap');
      else if (attackHeld && holdTime >= 0.16) fireCopyMove('stream');
      return;
    }

    if (p.ability === 'ice') {
      if (attackPressed) fireCopyMove(p.onGround ? 'tap' : 'air');
      else if (attackHeld && holdTime >= 0.18) fireCopyMove(p.onGround ? 'stream' : 'air');
    }
  }

  function updateTrail() {
    if (trailTime) return;
    if (dashTime) {
      const color = p.ability === 'ice' ? '#bff7ff' : (p.tiers.flame === 2 ? '#6ef0ff' : '#ff8c42');
      ctx.burst(p.x + p.w / 2 - p.facing * 20, p.y + p.h / 2, color, 6, 165);
      trailTime = 0.04;
    } else if (p.slideTime) {
      ctx.burst(p.x + p.w / 2 - p.facing * 21, p.y + p.h - 4, dust, 4, 115);
      trailTime = 0.045;
    } else if (p.inhaling) {
      const x = p.x + p.w / 2 + p.facing * (102 + 43 * Math.cos(windPhase));
      const y = p.y + p.h / 2 + 38 * Math.sin(windPhase);
      ctx.burst(x, y, '#c8f5ff', 5, 96);
      windPhase += 1.8;
      trailTime = 0.06;
    } else if (chargeAbility && chargeTime >= (chargeAbility === 'sword' ? 0.28 : 0.32)) {
      const color = chargeAbility === 'sword' ? '#ffe875' : '#ff8547';
      ctx.burst(p.x + p.w / 2, p.y + p.h / 2, color, 5, 140);
      trailTime = 0.07;
    }
  }

  function update(dt, { held = {}, pressed = {}, released = {} }) {
    p.cooldown = countdown(p.cooldown, dt);
    p.slideTime = countdown(p.slideTime, dt);
    if (!p.slideTime && slideHit) finishSlide();
    dashTime = countdown(dashTime, dt);
    trailTime = countdown(trailTime, dt);
    attackPoseTime = countdown(attackPoseTime, dt);
    comboTime = countdown(comboTime, dt);
    if (!comboTime) comboStep = 0;
    swordBuffer = countdown(swordBuffer, dt);
    p.parryWindow = pressed.jump && !p.onGround && !p.launchTime
      ? PARRY_TIME : countdown(p.parryWindow, dt);

    if (pressed.drop && p.ability !== 'neutral') {
      const old = p.ability;
      changeAbility('neutral');
      ctx.dropAbilityStar?.(old, {
        x: p.x + (p.w - 40) / 2 + p.facing * 14, y: p.y - 8,
        vx: p.facing * 155, vy: -300, grace: 0.42,
      });
      ctx.burst(p.x + p.w / 2, p.y + 6, '#ffdb65', 13, 215);
      ctx.play('item');
    }

    const swallowed = pressed.down && swallow();

    // 0-Frame Jump Cancel: immediately frees attack recovery, charge, dash, inhale, and allows Slide -> Jump!
    if (pressed.jump && !p.launchTime) {
      cancelAttackRecovery();
      p.inhaling = false;
      p.directInhale = false;
      p.intake = null;
      if (p.slideTime > 0) {
        finishSlide();
        p.vx = p.facing * 435;
      }
    }

    const wasSliding = p.slideTime > 0;
    // 0-Frame Slide Cancel: immediately cancels attack cooldown, charge, or active inhale on the ground!
    if (pressed.slide && !pressed.jump && p.onGround && !p.slideTime && !p.launchTime) {
      startSlide(held);
    }

    // Decoupled Inhale vs Attack with seamless legacy 'action' compatibility:
    const explicitInhale = !!(held.inhale || pressed.inhale);
    const explicitAttack = !!pressed.attack;
    const legacyAction = !explicitInhale && !held.attack && !pressed.attack && !!(held.action || pressed.action);
    const legacyInhale = legacyAction && !p.mouthfulType && (p.ability === 'neutral' || !!held.up);

    const wantInhale = (explicitInhale || legacyInhale) && !swallowed && !p.mouthfulType && !p.slideTime && !p.launchTime;
    if (wantInhale && (pressed.inhale || pressed.action)) cancelAttackRecovery();

    const wasInhaling = p.inhaling;
    p.inhaling = wantInhale;
    p.directInhale = wantInhale && explicitInhale;
    if (p.inhaling && !wasInhaling) {
      p.floatTime = 0;
      trailTime = windPhase = 0;
      pose.deform(1.17, 0.93);
    }

    const attackPressed = !swallowed && !!(pressed.attack || (!legacyInhale && pressed.action));
    const attackHeld = !swallowed && !!(held.attack || (!legacyInhale && held.action));
    const attackReleased = !!(released.attack || (!held.attack && released.action));

    const dir = Number(!!held.right) - Number(!!held.left);
    if (dir && !p.slideTime && !dashTime && !p.launchTime) p.facing = dir;

    // Let go of the button without losing the fall cap during an active puff.
    const moveHeld = p.floatTime > dt && p.vy >= 0 && !held.jump ? { ...held, jump: true } : held;
    const { scaleX, scaleY } = p;
    const lockVx = dashTime ? p.facing * dashSpeed : (p.slideTime ? p.facing * 569 : undefined);
    const motion = movePlayer(p, ctx.level, { held: moveHeld, pressed, released }, dt, {
      speed: p.inhaling ? 190 : RULES.runSpeed, lockVx,
    });
    if (dashTime && p.blockedX) dashTime = 0;
    // The movement helper's baseline scale easing is replaced by the controller spring.
    p.scaleX = scaleX;
    p.scaleY = scaleY;
    if (p.slideTime && !p.onGround) finishSlide();
    if (p.onGround) p.parryWindow = 0;
    if (motion === 'launch') resetCombatState();
    motionFeedback(motion);

    p.intake = p.inhaling ? frontBox(p, 185, p.h + 66, -33, 26) : null;
    updateTrail();
    updateCombat(dt, {
      held, attackPressed, attackHeld, attackReleased,
      explicitAttack: !swallowed && explicitAttack, wasSliding,
    });

    p.state = p.launchTime ? 'launch' : (p.slideTime || dashTime) ? 'slide' : p.inhaling ? 'inhale' :
      p.mouthfulType ? 'mouthful' : attackPoseTime ? 'attack' : p.floatTime ? 'puff' :
      !p.onGround ? 'jump' : Math.abs(p.vx) > 8 ? 'run' : 'idle';
    pose.update(dt);
  }

  return { player: p, reset, takeMouthful, equipAbility, update };
}
