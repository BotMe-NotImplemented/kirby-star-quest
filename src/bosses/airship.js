import { approach, overlaps } from '../engine/physics.js';
import { beat, expandRect, mix, stompBouncePlayer } from './choreography.js';

const HATCH_SOLVE_TAGS = new Set(['super_pink_star', 'star', 'flame', 'hammer', 'sword', 'ice']);

function wantsCannonFire(input) {
  if (!input || typeof input !== 'object') return false;
  const p = input.pressed ?? input;
  const h = input.held ?? {};
  return Boolean(
    p.jump || p.action || p.attack || p.inhale || p.up ||
    h.action || h.attack || h.inhale,
  );
}

export const airship = {
  name: '蒸汽齿轮飞艇舰长',
  hp: 22,
  sprites: ['boss_airship', 'boss_airship'],
  size: [182, 130],
  anchor: 'center',
  home: 0.68,
  altitude: 95,
  color: '#ffc073',
  breakDamage: 5,
  stunTime: 3.5,
  stunHint: '✨ 破防眩晕中！抓紧全力输出！',

  choreograph(arena, hooks) {
    const { body, ctx, floor, position, aim, column, shot, vectorShot, pink, beam } = arena;
    const { mechanisms, shatterShield } = hooks;
    let angle = 0;
    let cannonClock = 0;
    let cannonCooldown = 0;
    let cannonFlight = null;

    const speed = () => (body.phase === 1 ? 1.72 : 2.85);
    const hoverX = theta => position(0.68) - body.w / 2 + Math.sin(theta) * 96;
    const hoverY = theta => floor - body.h - 95 + Math.sin(2 * theta) * 28;
    const downedY = floor - body.h - 14;

    const cannon = {
      id: 'aa-cannon',
      kind: 'cannon',
      x: arena.left + 420,
      y: floor - 64,
      w: 62,
      h: 64,
      active: true,
      lit: false,
      gleam: 0.45,
      aimAngle: -0.34,
      label: '防空星炮',
    };

    const hatch = {
      id: 'core-hatch',
      kind: 'hatch',
      x: body.x + (body.w - 88) / 2,
      y: body.y + body.h - 44,
      w: 88,
      h: 52,
      active: true,
      lit: false,
      gleam: 0.92,
      label: '核心舱口',
    };

    mechanisms.push(cannon, hatch);

    function angleToShip() {
      const mx = cannon.x + cannon.w / 2;
      const my = cannon.y + 18;
      return Math.atan2(body.y + body.h / 2 - my, body.x + body.w / 2 - mx);
    }

    function isCannonAimedAtShip() {
      return Math.abs(cannon.aimAngle - angleToShip()) <= 0.36;
    }

    function syncMechanisms(dt = 0) {
      cannonCooldown = Math.max(0, cannonCooldown - dt);
      const active = Boolean(body.shielded && body.stunned <= 0 && body.hp > 0);
      cannon.active = active;
      hatch.active = active;
      hatch.x = body.x + (body.w - hatch.w) / 2;
      hatch.y = body.y + body.h - 44;
      if (active) {
        if (dt > 0) {
          cannonClock += dt * 2.15;
          cannon.aimAngle = mix(-0.84, -0.14, (1 + Math.sin(cannonClock)) / 2);
        }
        const locked = isCannonAimedAtShip();
        cannon.lit = locked;
        cannon.gleam = locked ? 1 : 0.42;
        hatch.gleam = 0.88 + 0.12 * Math.sin(cannonClock * 2);
      } else {
        cannon.lit = false;
        cannon.gleam = 0;
        hatch.gleam = 0;
      }
    }

    function crashIntoHull(player) {
      cannonFlight = null;
      if (player && typeof player === 'object') {
        player.launchTime = 0;
        stompBouncePlayer(player, 520);
        player.vx = -135;
        player.invulnerable = Math.max(player.invulnerable ?? 0, 0.78);
      }
      ctx.burst?.(arena.centerX(), body.y + body.h / 2, '#ffd86b', 28, 285);
      shatterShield({ bonusDamage: 5, stun: 3.5, color: '#ffcf5c' });
    }

    function updateCannonFlight(dt) {
      if (!cannonFlight) return;
      if (!body.shielded || body.stunned > 0 || body.hp <= 0) {
        cannonFlight = null;
        return;
      }
      const p = cannonFlight.player;
      cannonFlight.elapsed += dt;
      cannonFlight.remaining -= dt;

      // In standalone rehearsal tests where movePlayer does not run, advance the launched body.
      if (p && cannonFlight.elapsed > dt * 1.4 && p.x === cannonFlight.lastX && p.y === cannonFlight.lastY) {
        p.prevX = p.x;
        p.prevY = p.y;
        p.x += (p.vx ?? 0) * dt;
        p.y += (p.vy ?? 0) * dt;
      }
      if (p) {
        cannonFlight.lastX = p.x;
        cannonFlight.lastY = p.y;
      }

      if ((p && overlaps(expandRect(body, 30, 28), p)) || (cannonFlight.aimed && cannonFlight.elapsed >= 0.25)) {
        crashIntoHull(p);
        return;
      }
      if (cannonFlight.remaining <= 0) cannonFlight = null;
    }

    // Phase 1 Move 1: Cross-Grid Brass Gear Curtain + Drifting Pink Star-Mine
    function crossGridGearCurtain() {
      const atA = 0.88;
      const thetaA = angle + atA * speed();
      const xA = hoverX(thetaA), yA = hoverY(thetaA);
      const bowX = xA + 22, sternX = xA + body.w - 22, portY = yA + body.h - 24;

      const atB = 1.32;
      const thetaB = angle + atB * speed();
      const xB = hoverX(thetaB), yB = hoverY(thetaB);
      const dir = aim(xB + body.w / 2);
      const pinkFrom = dir < 0 ? xB - 12 : xB + body.w + 12;

      return {
        beats: [
          beat(atA, [
            vectorShot(bowX, portY, -238, 108, { w: 34, h: 34, ttl: 3.6 }),
            vectorShot(sternX, portY, -148, 192, { w: 34, h: 34, ttl: 3.4 }),
            vectorShot(bowX, portY - 18, -264, 42, { w: 34, h: 34, ttl: 3.8 }),
          ], {
            lead: 0.74,
            effect: () => ctx.burst?.(bowX, portY, '#ffbf6b', 14, 200),
          }),
          beat(atB, [
            vectorShot(xB + 26, yB + body.h - 22, -212, 146, { w: 34, h: 34, ttl: 3.5 }),
            vectorShot(xB + body.w - 26, yB + body.h - 22, -268, 76, { w: 34, h: 34, ttl: 3.6 }),
            pink(pinkFrom, floor - 82, dir, 228),
          ], { lead: 0.74 }),
        ],
        pose() {
          body.scaleX = 1.12;
          body.scaleY = 0.91;
        },
        recovery: 1.24,
      };
    }

    // Phase 1 Move 2: Timed Cross Steam-Mines (Vertical Columns + Horizontal Burst) + Pink Star-Mine
    function timedCrossSteamMines() {
      const vents = [0.27, 0.66].map(a => beam(column(position(a), 94), '#f1d5a8', 0.28));
      return {
        beats: [
          beat(0.96, vents, {
            lead: 0.78,
            effect: () => ctx.shake?.(3, 0.18),
          }),
          beat(1.38, [
            shot(position(0.84), floor - 124, -1, 262, { w: 48, h: 32, tag: 'flame' }),
            pink(position(0.82), floor - 72, -1, 226),
          ], { lead: 0.76 }),
        ],
        pose(t) {
          body.scaleY = 0.89 + 0.07 * Math.sin(t * 18);
          body.scaleX = 2 - body.scaleY;
        },
        recovery: 1.18,
      };
    }

    // Phase 2 Move 1: Sweeping Thermal Vents + Twin Drifting Pink Star-Mines
    function sweepingThermalVents() {
      const vents = [0.78, 0.61, 0.44, 0.26].map((a, i) =>
        beat(0.82 + i * 0.26, [beam(column(position(a), 88), '#ffcf96', 0.24)], { lead: 0.74 }));
      return {
        beats: [
          ...vents,
          beat(1.38, [pink(position(0.83), floor - 68, -1, 236)], { lead: 0.75 }),
          beat(1.80, [pink(position(0.83), floor - 152, -1, 246)], { lead: 0.75 }),
        ],
        pose(t) {
          body.scaleY = 1 + 0.09 * Math.sin(t * 16);
          body.scaleX = 2 - body.scaleY;
        },
        recovery: 1.24,
      };
    }

    // Phase 2 Move 2: Radial Brass Star-Bolt Ring + Floating Pink Star-Mine
    function radialStarBoltRing() {
      const atA = 0.90;
      const thetaA = angle + atA * speed();
      const cxA = hoverX(thetaA) + body.w / 2, cyA = hoverY(thetaA) + body.h - 26;
      const ringA = [1.18, 1.54, 1.92, 2.32, 2.72].map(rad =>
        vectorShot(cxA, cyA, Math.cos(rad) * 244, Math.sin(rad) * 244, {
          w: 32, h: 32, tag: 'flame', ttl: 3.6,
        }));

      const atB = 1.38;
      const thetaB = angle + atB * speed();
      const cxB = hoverX(thetaB) + body.w / 2, cyB = hoverY(thetaB) + body.h - 26;
      const ringB = [1.36, 1.73, 2.12, 2.52].map(rad =>
        vectorShot(cxB, cyB, Math.cos(rad) * 236, Math.sin(rad) * 236, {
          w: 32, h: 32, tag: 'flame', ttl: 3.6,
        }));

      return {
        beats: [
          beat(atA, ringA, {
            lead: 0.76,
            effect: () => ctx.burst?.(cxA, cyA, '#ffd27d', 16, 210),
          }),
          beat(atB, [
            ...ringB,
            pink(position(0.82), floor - 94, -1, 238),
          ], { lead: 0.76 }),
        ],
        pose(t) {
          body.scaleX = 1.09 + 0.06 * Math.sin(t * 15);
          body.scaleY = 2 - body.scaleX;
        },
        recovery: 1.26,
      };
    }

    return {
      phases: [
        [crossGridGearCurtain, timedCrossSteamMines],
        [sweepingThermalVents, radialStarBoltRing],
      ],
      getHint() {
        return cannon.lit
          ? '🎯 防空星炮已锁定飞艇！触碰星炮按空格/J发射撞碎重甲，或用超级粉星轰舱口！'
          : '触碰甲板防空星炮瞄准飞艇按空格/J发射撞破重甲，或吸粉星轰击核心舱口！';
      },
      transition() {
        ctx.play?.('launch');
      },
      onShieldRaise() {
        cannonFlight = null;
        if (!mechanisms.includes(cannon)) mechanisms.push(cannon);
        if (!mechanisms.includes(hatch)) mechanisms.push(hatch);
        syncMechanisms(0);
      },
      onShieldBreak() {
        cannonFlight = null;
        cannon.active = false;
        cannon.lit = false;
        cannon.gleam = 0;
        hatch.active = false;
        hatch.gleam = 0;
      },
      onMechanismHit(mech, hit) {
        if (!body.shielded || mech.id !== 'core-hatch') return false;
        const tag = hit?.tag ?? 'star';
        if (!HATCH_SOLVE_TAGS.has(tag)) return false;
        ctx.burst?.(hatch.x + hatch.w / 2, hatch.y + hatch.h / 2, '#ff7bc4', 24, 255);
        return shatterShield({ bonusDamage: 5, stun: 3.5, hit, color: '#ff85c0' });
      },
      onPlayerOverlapMechanism(mech, player, input) {
        if (!body.shielded || mech.id !== 'aa-cannon' || cannonCooldown > 0) return false;
        if (!wantsCannonFire(input)) return false;
        const p = player ?? ctx.player;
        if (!p) return false;
        cannonCooldown = 0.52;
        const aimed = isCannonAimedAtShip();
        const launchAngle = cannon.aimAngle;
        p.x = cannon.x + (cannon.w - (p.w ?? 46)) / 2;
        p.y = cannon.y - 6;
        p.vx = Math.cos(launchAngle) * 1080;
        p.vy = Math.sin(launchAngle) * 1080;
        p.facing = p.vx >= 0 ? 1 : -1;
        p.onGround = false;
        p.groundId = null;
        p.inhaling = false;
        p.intake = null;
        p.launchTime = Math.max(p.launchTime ?? 0, 0.52);
        p.invulnerable = Math.max(p.invulnerable ?? 0, 0.85);
        cannonFlight = {
          player: p,
          aimed,
          elapsed: 0,
          remaining: 0.56,
          lastX: p.x,
          lastY: p.y,
        };
        ctx.play?.('launch');
        ctx.shake?.(4, 0.14);
        ctx.burst?.(cannon.x + cannon.w / 2, cannon.y + 8, '#ffe27a', 18, 225);
        return true;
      },
      support(dt) {
        if (body.stunned > 0) {
          body.y = approach(body.y, downedY, 540 * dt);
        }
        updateCannonFlight(dt);
        syncMechanisms(dt);
      },
      motion(dt) {
        angle += dt * speed();
        body.x = hoverX(angle);
        const targetY = hoverY(angle);
        body.y = Math.abs(body.y - targetY) > 6 ? approach(body.y, targetY, 480 * dt) : targetY;
        syncMechanisms(0);
      },
    };
  },
};
