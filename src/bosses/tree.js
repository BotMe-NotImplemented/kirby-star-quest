import { beat } from './choreography.js';

export const tree = {
  name: '贪吃巨树长老',
  hp: 16,
  sprites: ['boss_tree_p1', 'boss_tree_p2'],
  size: [174, 198],
  color: '#ffab43',

  choreograph(arena) {
    const { body, ctx, floor, position, column, aim, muzzle, shot, pink, beam, drop } = arena;

    function puffBreeze() {
      const dir = aim();
      const from = muzzle(dir);
      return {
        beats: [
          beat(0.84, [shot(from, floor - 33, dir, 390, { w: 58, h: 28 })]),
          beat(1.23, [shot(from, floor - 97, dir, 360, { w: 62, h: 31 })], { lead: 0.65 }),
          beat(1.62, [pink(from, floor - 67, dir, 275)], { lead: 0.73 }),
        ],
        pose(t) {
          body.scaleX = 1.2;
          body.scaleY = 0.97 + 0.035 * Math.sin(t * 18);
        },
        recovery: 1.23,
      };
    }

    function canopyShake() {
      const acorns = [0.24, 0.49, 0.75].map(at => drop(position(at), floor - 372, 54, 480));
      const from = position(0.72);
      return {
        start: () => ctx.shake(3, 0.15),
        beats: [
          beat(0.95, acorns, { effect: () => ctx.burst(position(0.58), floor - 352, '#ffb453', 20) }),
          beat(1.42, [pink(from, floor - 104, -1, 208, {
            vy: 135, gravity: 540, bounce: true, cueY: floor - 104, cueH: 104,
          })], { lead: 0.8 }),
        ],
        pose(t) {
          body.scaleX = 1 + 0.11 * Math.sin(t * 25);
          body.scaleY = 2 - body.scaleX;
        },
        recovery: 1.22,
      };
    }

    function autumnRoots() {
      const dir = aim();
      const from = muzzle(dir);
      const start = dir < 0 ? from : position(0.37);
      const span = dir < 0 ? start - arena.left : arena.right - start;
      const roots = [0.16, 0.36, 0.56, 0.76].map((a, i) => {
        const mark = column(start + dir * a * span, 102, floor - 61);
        return beat(0.86 + i * 0.29, [beam(mark, '#ff943e', 0.2)], { lead: 0.76 });
      });
      return {
        beats: [...roots, beat(2.08, [
          shot(from, floor - 32, dir, 400, { w: 64, h: 28, tag: 'flame' }),
          pink(from, floor - 88, dir, 285),
        ], { lead: 0.8 })],
        pose(t) {
          body.scaleY = 0.89 + 0.08 * Math.sin(t * 16);
          body.scaleX = 2.05 - body.scaleY;
        },
        recovery: 1.38,
      };
    }

    return { phases: [[puffBreeze, canopyShake], [autumnRoots]] };
  },
};
