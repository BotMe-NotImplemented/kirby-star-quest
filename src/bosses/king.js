import { approach, clamp } from '../engine/physics.js';
import {
  beat, checkAerialStomp, createRaftRide, fraction, mix, smooth, stompBouncePlayer,
} from './choreography.js';

export const king = {
  name: '星锤大王·梦魇星冠',
  hp: 27,
  sprites: ['boss_king_p1', 'boss_king_p1', 'boss_king_p3'],
  size: [168, 151],
  color: '#ffcd5a',
  breakDamage: 5,
  stunTime: 3.6,
  stunHint: '✨ 破防眩晕中！抓紧全力输出！',

  choreograph(arena, hooks) {
    const { body, ctx, floor, position, aim, column, shot, vectorShot, fan, ring, pink, beam } = arena;
    const { mechanisms, shatterShield } = hooks;
    const ride = createRaftRide(arena, [-43, -84, -54], '#ffd1fc');
    const ground = floor - body.h;
    let orbClock = 0;

    const sealSpecs = [
      { id: 'seal-1', ratio: 0.28, baseY: floor - 118 },
      { id: 'seal-2', ratio: 0.49, baseY: floor - 170 },
      { id: 'seal-3', ratio: 0.70, baseY: floor - 132 },
    ];
    const orbs = sealSpecs.map((s, i) => ({
      id: s.id,
      kind: 'orb',
      x: position(s.ratio) - 25,
      y: s.baseY,
      w: 50,
      h: 50,
      active: true,
      lit: false,
      gleam: 0.45,
      label: '星辰封印' + (i + 1),
    }));
    mechanisms.push(...orbs);

    function resetOrbs() {
      if (mechanisms.length !== orbs.length) {
        mechanisms.length = 0;
        mechanisms.push(...orbs);
      }
      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i];
        orb.x = position(sealSpecs[i].ratio) - orb.w / 2;
        orb.y = sealSpecs[i].baseY;
        orb.active = true;
        orb.lit = false;
        orb.gleam = 0.48;
      }
    }

    function updateOrbs(dt) {
      if (!body.shielded || body.stunned > 0 || body.hp <= 0) return;
      orbClock += dt;
      for (let i = 0; i < orbs.length; i++) {
        const orb = orbs[i];
        if (!orb.active) continue;
        orb.x = position(sealSpecs[i].ratio) - orb.w / 2;
        orb.y = sealSpecs[i].baseY + Math.sin(orbClock * 3.4 + i * 1.3) * 5;
        orb.gleam = orb.lit ? 1 : 0.42 + 0.16 * Math.sin(orbClock * 5 + i);
        if (checkAerialStomp(ctx.player, orb, ctx)) {
          handleMechanismHit(orb, { team: 'player', tag: 'stomp', damage: 2 });
        }
      }
    }

    function handleMechanismHit(mech, hit) {
      if (!body.shielded || mech.kind !== 'orb' || !mech.active) return false;
      const isStomp = hit?.tag === 'stomp';
      if (isStomp) stompBouncePlayer(ctx.player, 760);
      if (mech.lit) return isStomp;
      mech.lit = true;
      mech.gleam = 1;
      ctx.play?.('item');
      ctx.burst?.(mech.x + mech.w / 2, mech.y + mech.h / 2, '#ffe875', 18, 215);
      if (orbs.every(o => o.lit)) {
        for (const o of orbs) {
          ctx.burst?.(o.x + o.w / 2, o.y + o.h / 2, '#ff8be6', 14, 210);
        }
        return shatterShield({ bonusDamage: 5, stun: 3.6, hit, color: '#ff7be5' });
      }
      return true;
    }

    // Phase 1 Move 1: Dual Ground Shockwave Jump-Rope + Floating Counter Bounce Star
    function dualShockwaveJumpRope() {
      const at = 1.02;
      const x = body.x, cx = x + body.w / 2;
      const target = clamp(cx + aim() * 168, position(0.30), position(0.80));
      const dir = aim(target), from = target + dir * (body.w / 2 + 14);
      const impact = beam(column(target, 152, floor - 220), '#ffd356', 0.22);
      const lowWave = shot(from, floor - 32, dir, 294, { w: 66, h: 28 });
      const highRing = shot(from, floor - 114, dir, 276, { w: 62, h: 36 });
      return {
        beats: [
          beat(at, [impact, lowWave], {
            lead: 0.78,
            effect() {
              body.facing = dir;
              ctx.shake?.(6, 0.22);
              ctx.play?.('attack');
            },
          }),
          beat(1.40, [
            highRing,
            pink(from, floor - 72, dir, 248),
          ], { lead: 0.72 }),
        ],
        pose(t) {
          const arc = fraction(t, 0.36, at - 0.36);
          body.x = mix(x, target - body.w / 2, smooth(arc));
          body.y = ground - Math.sin(arc * Math.PI) * 128;
          body.onGround = arc === 0 || arc === 1;
          body.scaleY = arc === 0 ? 0.82 : 1.12;
          body.scaleX = arc === 0 ? 1.14 : 0.93;
        },
        recovery: 1.34,
      };
    }

    // Phase 1 Move 2: Arcing Star-Shower + Twin Floating Pink Bounce Stars
    function arcingStarShower() {
      const dir = aim();
      const originX = dir < 0 ? body.x + 12 : body.x + body.w - 12;
      const originY = body.y + 38;
      const shower = [
        [170, -124],
        [214, -106],
        [256, -86],
        [296, -64],
      ].map(([sx, sy]) =>
        vectorShot(originX, originY, dir * sx, sy, {
          w: 34, h: 34, gravity: 195, tag: 'star', ttl: 3.6, preview: 0.54,
        }));
      const from = arena.muzzle(dir);
      return {
        beats: [
          beat(0.88, shower, {
            lead: 0.74,
            effect: () => ctx.burst?.(originX, originY, '#ffe27a', 16, 205),
          }),
          beat(1.30, [
            pink(from, floor - 68, dir, 244),
            pink(from, floor - 144, dir, 228),
          ], { lead: 0.74 }),
        ],
        pose(t) {
          body.scaleY = 0.92 + 0.10 * Math.sin(t * 14);
          body.scaleX = 2 - body.scaleY;
        },
        recovery: 1.26,
      };
    }

    function royalHover(t, descent) {
      const rise = smooth(fraction(t, 0.14, 0.60));
      const fall = smooth(fraction(t, descent, 0.56));
      body.y = ground - rise * (1 - fall) * (108 + 11 * Math.sin(t * 7));
      body.onGround = body.y === ground;
      body.scaleY = 1 + rise * (1 - fall) * 0.14;
      body.scaleX = 2 - body.scaleY;
    }

    // Phase 2 Move 1: Counter-Rotating Spiral Starlight Ring Danmaku
    function spiralStarlightRings() {
      const cx = clamp(body.x + body.w / 2, position(0.42), position(0.76));
      const cy = ground - 108 + body.h * 0.42;
      return {
        beats: [
          beat(0.88, ring(cx, cy, 6, 0.16, 226, { w: 30, h: 30, tag: 'star', ttl: 3.8 }), {
            lead: 0.74,
            effect: () => ctx.burst?.(cx, cy, '#ffe999', 16, 200),
          }),
          beat(1.28, [
            ...ring(cx, cy, 6, 0.16 + 0.52, 222, { w: 30, h: 30, tag: 'star', ttl: 3.8 }),
            pink(position(0.84), floor - 146, -1, 238),
          ], { lead: 0.74 }),
          beat(1.68, [
            ...ring(cx, cy, 6, 0.16 + 0.26, 230, { w: 30, h: 30, tag: 'star', ttl: 3.8 }),
            pink(position(0.78), floor - 72, -1, 250),
          ], { lead: 0.74 }),
        ],
        pose: t => royalHover(t, 1.72),
        duration: 2.30,
        recovery: 1.24,
      };
    }

    // Phase 2 Move 2: Telegraphed Celestial Pillars + Starlight Fan
    function celestialPillars() {
      const columns = [0.28, 0.53, 0.77].map(a => beam(column(position(a), 92), '#fff0a7'));
      const dir = aim();
      const cx = clamp(body.x + body.w / 2, position(0.36), position(0.78));
      const cy = ground - 96 + body.h * 0.45;
      return {
        beats: [
          beat(0.92, [columns[0], columns[2]], { lead: 0.78 }),
          beat(1.28, [columns[1]], { lead: 0.76 }),
          beat(1.62, [
            ...fan(cx, cy, dir, [-0.32, 0.0, 0.28], 240, { w: 32, h: 32, tag: 'star', ttl: 3.8 }),
            pink(position(0.82), floor - 89, -1, 254),
          ], { lead: 0.76 }),
        ],
        pose: t => royalHover(t, 1.66),
        duration: 2.24,
        recovery: 1.24,
      };
    }

    // Phase 3 Move 1: Nightmare Meteor Curtain + Floating Pink Bounce Stars
    function nightmareMeteorCurtain() {
      const meteors = [0.83, 0.65, 0.47, 0.30].map((a, i) =>
        beat(0.84 + i * 0.21, [
          vectorShot(position(a), floor - 302 + (i % 2) * 22, -110, 234, {
            w: 36, h: 36, tag: 'star', ttl: 2.2, preview: 0.55,
          }),
        ], { lead: 0.76 }));
      return {
        beats: [
          ...meteors,
          beat(1.32, [pink(position(0.86), floor - 142, -1, 238)], { lead: 0.75 }),
          beat(1.68, [pink(position(0.76), floor - 94, -1, 248)], { lead: 0.74 }),
        ],
        pose(t) {
          body.scaleY = 1.09 + 0.06 * Math.sin(t * 16);
          body.scaleX = 2 - body.scaleY;
        },
        recovery: 1.25,
      };
    }

    // Phase 3 Move 2: Raft Hop + Judgement Star Pillars + Pink Star Ribbon
    function judgementStarPillars() {
      const outer = ride.index === 2 ? 0 : 2;
      const bridge = column(position(outer === 0 ? 0.389 : 0.655), 64, arena.top + 74, floor + 38);
      const pillars = [ride.pillar(outer, 104), bridge, ride.pillar(1, 94)]
        .map(mark => beam(mark, '#ffeaa3', 0.27));
      const target = ride.index === 2 ? 1 : 2;
      const dir = ride.index === 2 ? -1 : 1;
      const from = position(dir < 0 ? 0.87 : 0.13);
      return {
        beats: [
          ride.hop(target, 0.82),
          ...pillars.map((pillar, i) => beat(0.88 + i * 0.27, [pillar], { lead: 0.76 })),
          beat(1.44, [pink(from, floor - 126, dir, 244)], { lead: 0.74 }),
          beat(1.76, [pink(from, floor - 168, dir, 254)], { lead: 0.74 }),
        ],
        pose(t) {
          body.scaleX = 1.08 + 0.09 * Math.sin(t * 14);
          body.scaleY = 2 - body.scaleX;
        },
        recovery: 1.30,
      };
    }

    return {
      phases: [
        [dualShockwaveJumpRope, arcingStarShower],
        [spiralStarlightRings, celestialPillars],
        [nightmareMeteorCurtain, judgementStarPillars],
      ],
      getHint() {
        const litCount = orbs.filter(o => o.lit).length;
        return `闪避星幕弹雨，连踩弹跳或按 U 吸粉星点亮三颗星辰封印球破罩！（${litCount}/3）`;
      },
      transition(phase) {
        if (phase === 3) ride.transform();
      },
      onShieldRaise() {
        resetOrbs();
      },
      onShieldBreak() {
        for (const orb of orbs) {
          orb.active = false;
          orb.lit = false;
          orb.gleam = 0;
        }
      },
      onMechanismHit: handleMechanismHit,
      support(dt, move) {
        if (body.phase === 3) ride.update(dt);
        else if (!move) {
          body.y = approach(body.y, ground, 385 * dt);
          body.onGround = body.y === ground;
        }
        updateOrbs(dt);
      },
    };
  },
};
