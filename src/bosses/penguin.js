import { beat, createRaftRide, fraction, mix } from './choreography.js';

export const penguin = {
  name: '发条魔术企鹅',
  hp: 18,
  sprites: ['boss_penguin', 'boss_penguin'],
  size: [132, 113],
  art: { artW: 156, artH: 162 },
  color: '#88efff',

  choreograph(arena) {
    const { body, ctx, floor, position, aim, muzzle, shot, pink, beam } = arena;
    const ride = createRaftRide(arena, [-33, -68, -46], '#9beaff');

    function cardFan() {
      const dir = aim(), from = muzzle(dir);
      const cards = [
        shot(from, floor - 178, dir, 334, { w: 39, h: 32, vy: -48, tag: 'ice' }),
        shot(from, floor - 116, dir, 350, { w: 42, h: 29, vy: -13, tag: 'ice' }),
        pink(from, floor - 65, dir, 277),
      ];
      return {
        beats: [beat(0.92, cards)],
        pose(t) {
          body.scaleY = mix(0.85, 1.15, fraction(t, 0, 0.92));
          body.scaleX = 2 - body.scaleY;
        },
        recovery: 1.22,
      };
    }

    function skatingGlide() {
      const x = body.x;
      const target = x > position(0.5) ? position(0.15) : position(0.85) - body.w;
      const dir = Math.sign(target - x);
      const brake = 1.73;
      const mark = { x: Math.min(x, target), y: floor - body.h,
        w: Math.abs(x - target) + body.w, h: body.h, kind: 'column' };
      // The brake pops the counter star out of the back of his coat.
      const from = dir < 0 ? target + body.w - 15 : target + 15;
      return {
        start: () => { body.facing = dir; },
        beats: [
          beat(0.87, [{ mark, fire: () => ctx.play('launch') }]),
          beat(brake, [pink(from, floor - 87, -dir, 273)], {
            lead: 0.67,
            effect() {
              ctx.burst(target + body.w / 2, floor - 14, '#ccf6ff', 19, 210);
              body.facing = -dir;
            },
          }),
        ],
        pose(t) {
          const progress = fraction(t, 0.87, brake - 0.87);
          body.x = mix(x, target, Math.sin(progress * Math.PI / 2));
          body.scaleY = progress === 0 ? 0.84 : 0.91;
          body.scaleX = 1.13;
        },
        recovery: 1.38,
      };
    }

    function auroraCurtain() {
      const away = ride.index === 2 ? 1 : 2;
      const columns = [0, away].map(i => beam(ride.pillar(i, 107), '#b2f7ff', 0.29));
      const dir = aim();
      return {
        beats: [
          beat(0.91, columns),
          beat(1.36, [pink(muzzle(dir), floor - 105, dir, 258)], { lead: 0.77 }),
        ],
        pose() {
          body.scaleY = 1.15;
          body.scaleX = 0.93;
        },
        recovery: 1.25,
      };
    }

    function clockworkBird() {
      const target = ride.index === 2 ? 1 : 2;
      return {
        beats: [
          ride.hop(target, 0.78),
          beat(1.57, [pink(position(0.89), floor - 121, -1, 245)], { lead: 0.78 }),
          beat(1.91, [pink(position(0.25), floor - 83, 1, 267)], { lead: 0.75 }),
        ],
        pose(t) {
          body.scaleX = 1.08 + 0.07 * Math.sin(t * 13);
          body.scaleY = 1 - 0.055 * Math.sin(t * 13);
        },
        recovery: 1.28,
      };
    }

    return {
      phases: [[cardFan, skatingGlide], [auroraCurtain, clockworkBird]],
      transition: ride.transform,
      support(dt) { if (body.phase === 2) ride.update(dt); },
    };
  },
};
