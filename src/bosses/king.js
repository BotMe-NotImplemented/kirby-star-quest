import { approach, clamp } from '../engine/physics.js';
import { beat, createRaftRide, fraction, mix, smooth } from './choreography.js';

export const king = {
  name: '星锤大王',
  hp: 24,
  sprites: ['boss_king_p1', 'boss_king_p1', 'boss_king_p3'],
  size: [168, 151],
  color: '#ffcd5a',

  choreograph(arena) {
    const { body, ctx, floor, position, aim, column, shot, pink, beam } = arena;
    const ride = createRaftRide(arena, [-43, -84, -54], '#ffd1fc');
    const ground = floor - body.h;

    function hammerSlam() {
      const at = 1.13;
      const x = body.x, cx = x + body.w / 2;
      const target = clamp(cx + aim() * 174, position(0.28), position(0.8));
      const dir = aim(target), from = target + dir * (body.w / 2 + 14);
      const impact = beam(column(target, 160, floor - 225), '#ffd356', 0.22);
      const wave = shot(from, floor - 32, dir, 421, { w: 72, h: 30 });
      return {
        beats: [beat(at, [impact, wave, pink(from, floor - 76, dir, 277)], {
          effect() {
            body.facing = dir;
            ctx.shake(6, 0.22);
            ctx.play('attack');
          },
        })],
        pose(t) {
          const arc = fraction(t, 0.41, at - 0.41);
          body.x = mix(x, target - body.w / 2, smooth(arc));
          body.y = ground - Math.sin(arc * Math.PI) * 134;
          body.onGround = arc === 0 || arc === 1;
          body.scaleY = arc === 0 ? 0.82 : 1.12;
          body.scaleX = arc === 0 ? 1.14 : 0.93;
        },
        recovery: 1.46,
      };
    }

    function royalHover(t, descent) {
      const rise = smooth(fraction(t, 0.15, 0.64));
      const fall = smooth(fraction(t, descent, 0.58));
      body.y = ground - rise * (1 - fall) * (105 + 13 * Math.sin(t * 7));
      body.onGround = body.y === ground;
      body.scaleY = 1 + rise * (1 - fall) * 0.15;
      body.scaleX = 2 - body.scaleY;
    }

    function astralPillars() {
      const columns = [0.29, 0.54, 0.77].map(a => beam(column(position(a), 94), '#fff0a7'));
      return {
        beats: [
          beat(0.95, [columns[0], columns[2]]),
          beat(1.32, [columns[1]], { lead: 0.77 }),
          beat(1.64, [pink(position(0.82), floor - 89, -1, 275)], { lead: 0.78 }),
        ],
        pose: t => royalHover(t, 1.66),
        duration: 2.24,
        recovery: 1.25,
      };
    }

    function diagonalRain() {
      const rain = [0.81, 0.58, 0.35].map((a, i) => {
        const y = floor - 305 + i * 30;
        return beat(0.85 + i * 0.22, [
          shot(position(a), y, -1, 110, { w: 42, vy: 255, tag: 'star',
            cueH: floor - y, ttl: 1.26, cueTravel: 139 }),
        ], { lead: 0.8 });
      });
      return {
        beats: [
          ...rain,
          beat(1.29, [pink(position(0.84), floor - 155, -1, 249, {
            vy: 24, cueH: 104, ttl: 2.7,
          })], { lead: 0.79 }),
          beat(1.62, [pink(position(0.72), floor - 66, -1, 269)], { lead: 0.74 }),
        ],
        pose: t => royalHover(t, 1.64),
        duration: 2.22,
        recovery: 1.27,
      };
    }

    function judgementPillars() {
      // The narrow pillar between rafts never covers the unmarked outer raft.
      const outer = ride.index === 2 ? 0 : 2;
      const bridge = column(position(outer === 0 ? 0.389 : 0.655), 65, arena.top + 74, floor + 38);
      const pillars = [ride.pillar(outer, 106), bridge, ride.pillar(1, 96)]
        .map(mark => beam(mark, '#ffeaa3', 0.28));
      return {
        beats: [
          ...pillars.map((pillar, i) => beat(0.86 + i * 0.27, [pillar], { lead: 0.78 })),
          beat(1.47, [pink(position(0.85), floor - 123, -1, 246)], { lead: 0.74 }),
        ],
        pose(t) {
          body.scaleY = 1.11 + 0.05 * Math.sin(t * 17);
          body.scaleX = 2 - body.scaleY;
        },
        recovery: 1.24,
      };
    }

    function pinkRibbon() {
      const target = ride.index === 2 ? 1 : 2;
      const dir = ride.index === 2 ? -1 : 1;
      const from = position(dir < 0 ? 0.88 : 0.12);
      const ribbon = [134, 178, 112].map((height, i) =>
        beat(0.88 + i * 0.32, [pink(from, floor - height, dir, 253 + i * 11)], { lead: 0.75 }));
      return {
        beats: [ride.hop(target, 0.95), ...ribbon],
        pose(t) {
          body.scaleX = 1.08 + 0.1 * Math.sin(t * 13);
          body.scaleY = 2 - body.scaleX;
        },
        recovery: 1.35,
      };
    }

    return {
      phases: [[hammerSlam], [astralPillars, diagonalRain], [judgementPillars, pinkRibbon]],
      transition(phase) { if (phase === 3) ride.transform(); },
      support(dt, move) {
        if (body.phase === 3) ride.update(dt);
        else if (!move) {
          body.y = approach(body.y, ground, 375 * dt);
          body.onGround = body.y === ground;
        }
      },
    };
  },
};
