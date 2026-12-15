import { beat } from './choreography.js';

export const airship = {
  name: '蒸汽齿轮飞艇舰长',
  hp: 18,
  sprites: ['boss_airship', 'boss_airship'],
  size: [182, 130],
  anchor: 'center',
  home: 0.68,
  altitude: 95,
  color: '#ffc073',

  choreograph(arena) {
    const { body, ctx, floor, position, aim, column, shot, pink, beam, drop } = arena;
    let angle = 0;
    const speed = () => body.phase === 1 ? 1.78 : 3.15;
    const hoverX = theta => position(0.68) - body.w / 2 + Math.sin(theta) * 104;
    const hoverY = theta => floor - body.h - 95 + Math.sin(2 * theta) * 33;

    function broadside() {
      const at = 0.96;
      const theta = angle + at * speed();
      const x = hoverX(theta);
      const dir = aim(x + body.w / 2);
      const from = dir < 0 ? x - 12 : x + body.w + 12;
      const y = hoverY(theta) + body.h - 48;
      return {
        beats: [beat(at, [
          shot(from, y, dir, 382, { w: 48, vy: 92, gravity: 165, ttl: 1.27,
            cueH: floor - y, cueTravel: 486 }),
          pink(from, floor - 65, dir, 233),
        ], { effect: () => ctx.burst(from, y + 20, '#ffbf6b', 16, 220) })],
        pose() {
          body.scaleX = 1.13;
          body.scaleY = 0.91;
        },
        recovery: 1.3,
      };
    }

    function thermalColumns() {
      const vents = [0.30, 0.55, 0.79].map(a => beam(column(position(a), 100), '#f1d5a8', 0.3));
      return {
        beats: [
          beat(1.04, vents, { effect: () => ctx.shake(3, 0.19) }),
          beat(1.59, [pink(position(0.8), floor - 76, -1, 228)], { lead: 0.78 }),
        ],
        pose(t) {
          body.scaleY = 0.88 + 0.07 * Math.sin(t * 19);
          body.scaleX = 2 - body.scaleY;
        },
        recovery: 1.18,
      };
    }

    function skySweeper() {
      const bays = [0.78, 0.60, 0.42, 0.24].map((a, i) =>
        beat(0.83 + i * 0.29, [drop(position(a), arena.top + 73, 58, 520, 'flame')], { lead: 0.78 }));
      return {
        beats: [
          ...bays,
          beat(1.46, [pink(position(0.82), floor - 64, -1, 247)], { lead: 0.75 }),
          beat(1.98, [pink(position(0.82), floor - 163, -1, 258)], { lead: 0.75 }),
        ],
        pose(t) {
          body.scaleY = 1 + 0.1 * Math.sin(t * 16);
          body.scaleX = 2 - body.scaleY;
        },
        recovery: 1.28,
      };
    }

    return {
      phases: [[broadside, thermalColumns], [skySweeper]],
      transition() { ctx.play('launch'); },
      motion(dt) {
        angle += dt * speed();
        body.x = hoverX(angle);
        body.y = hoverY(angle);
      },
    };
  },
};
