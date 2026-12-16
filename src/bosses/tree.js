import { beat } from './choreography.js';

const MOUTH_SOLVE_TAGS = new Set(['super_pink_star', 'star', 'flame', 'hammer', 'ice', 'sword']);

export const tree = {
  name: '贪吃巨树长老',
  hp: 20,
  sprites: ['boss_tree_p1', 'boss_tree_p2'],
  size: [174, 198],
  color: '#ffab43',
  breakDamage: 4,
  stunTime: 3.4,
  stunHint: '✨ 破防眩晕中！抓紧全力输出！',

  choreograph(arena, hooks) {
    const { body, ctx, floor, position, column, aim, muzzle, shot, fan, pink, beam, drop } = arena;
    const { mechanisms, shatterShield } = hooks;
    let inhalingPose = false;
    let suctionTick = 0;

    const mouth = {
      id: 'tree-mouth',
      kind: 'mouth',
      x: body.x - 36,
      y: body.y + 78,
      w: 76,
      h: 88,
      active: true,
      gleam: 0.75,
      label: '张嘴弱点',
    };
    mechanisms.push(mouth);

    function syncMouth(dt = 0) {
      const forward = body.facing < 0;
      const reach = inhalingPose ? 42 : 34;
      mouth.x = forward ? body.x - reach : body.x + body.w - (mouth.w - reach);
      mouth.y = body.y + 78;
      mouth.active = Boolean(body.shielded && body.stunned <= 0 && body.hp > 0);
      mouth.gleam = mouth.active ? (inhalingPose ? 1 : 0.72) : 0;
      if (mouth.active && inhalingPose && dt > 0) {
        suctionTick -= dt;
        if (suctionTick <= 0) {
          suctionTick = 0.14;
          const sx = mouth.x + (forward ? -28 : mouth.w + 28);
          ctx.burst?.(sx, mouth.y + mouth.h / 2, '#ffe0a3', 4, 95);
        }
      }
    }

    // Phase 1 Move 1: Dual-Altitude Wind Jump-Rope + 5-Way Orchard Acorn Fan
    function dualWindJumpRope() {
      const dir = aim();
      const from = muzzle(dir);
      const fanOriginX = dir < 0 ? body.x - 8 : body.x + body.w + 8;
      const fanOriginY = body.y + 76;
      const acornFan = fan(fanOriginX, fanOriginY, dir, [-0.46, -0.24, -0.03, 0.16, 0.34], 238, {
        w: 32, h: 32, ttl: 4.2,
      });
      return {
        start() { inhalingPose = false; },
        beats: [
          beat(0.78, [shot(from, floor - 34, dir, 286, { w: 56, h: 28 })], { lead: 0.68 }),
          beat(1.16, [shot(from, floor - 114, dir, 274, { w: 60, h: 36 })], { lead: 0.68 }),
          beat(1.56, [
            ...acornFan,
            pink(from, floor - 72, dir, 246),
          ], {
            lead: 0.72,
            effect: () => ctx.burst?.(fanOriginX, fanOriginY, '#ffb453', 14, 185),
          }),
        ],
        pose(t) {
          body.scaleX = 1.16;
          body.scaleY = 0.96 + 0.04 * Math.sin(t * 17);
        },
        recovery: 1.18,
      };
    }

    // Phase 1 Move 2: Giant Inhale Pose + Spiky Acorn Shake + 2 Slow-Bouncing Pink Sweet-Fruits
    function giantInhaleFeast() {
      const acorns = [0.24, 0.48, 0.70].map(at => drop(position(at), floor - 368, 48, 325));
      return {
        start() {
          inhalingPose = true;
          ctx.shake?.(3, 0.15);
        },
        beats: [
          beat(0.88, acorns, {
            lead: 0.76,
            effect: () => ctx.burst?.(position(0.56), floor - 348, '#ffb453', 18, 195),
          }),
          beat(1.16, [pink(position(0.73), floor - 108, -1, 210, {
            vy: 120, gravity: 510, bounce: true, cueY: floor - 112, cueH: 112,
          })], { lead: 0.76 }),
          beat(1.54, [pink(position(0.65), floor - 122, -1, 232, {
            vy: 112, gravity: 510, bounce: true, cueY: floor - 126, cueH: 126,
          })], { lead: 0.76 }),
        ],
        pose(t) {
          body.scaleX = 1.14 + 0.09 * Math.sin(t * 20);
          body.scaleY = 1.98 - body.scaleX;
        },
        recovery: 1.48,
      };
    }

    // Phase 2 Move 1: Sequential Root Eruption Columns + Curving Autumn Leaf Curtain
    function rootEruptionAndLeafCurtain() {
      const dir = aim();
      const from = muzzle(dir);
      const start = dir < 0 ? from : position(0.36);
      const span = dir < 0 ? start - arena.left : arena.right - start;
      const roots = [0.16, 0.36, 0.56, 0.76].map((a, i) => {
        const mark = column(start + dir * a * span, 94, floor - 72);
        return beat(0.82 + i * 0.28, [beam(mark, '#ff943e', 0.21)], { lead: 0.74 });
      });
      const leafOriginX = dir < 0 ? body.x - 10 : body.x + body.w + 10;
      const leafCurtain = [
        arena.vectorShot(leafOriginX, floor - 196, dir * 235, -38, {
          w: 34, h: 28, gravity: 135, tag: 'flame', ttl: 3.4, preview: 0.55,
        }),
        arena.vectorShot(leafOriginX, floor - 156, dir * 262, -18, {
          w: 34, h: 28, gravity: 135, tag: 'flame', ttl: 3.4, preview: 0.55,
        }),
        arena.vectorShot(leafOriginX, floor - 118, dir * 284, 6, {
          w: 34, h: 28, gravity: 120, tag: 'flame', ttl: 3.4, preview: 0.55,
        }),
        shot(from, floor - 34, dir, 298, { w: 58, h: 26, tag: 'flame' }),
      ];
      return {
        start() { inhalingPose = false; },
        beats: [
          ...roots,
          beat(1.86, [
            ...leafCurtain,
            pink(from, floor - 82, dir, 252),
          ], { lead: 0.76 }),
        ],
        pose(t) {
          body.scaleY = 0.89 + 0.08 * Math.sin(t * 16);
          body.scaleX = 2.04 - body.scaleY;
        },
        recovery: 1.28,
      };
    }

    // Phase 2 Move 2: Autumn Giant Inhale + Canopy Acorn Wave + 2 Bouncing Pink Sweet-Fruits
    function autumnInhaleHarvest() {
      const waveA = [0.22, 0.58].map(at => drop(position(at), floor - 372, 48, 336));
      const waveB = [0.40, 0.74].map(at => drop(position(at), floor - 372, 48, 336));
      return {
        start() {
          inhalingPose = true;
          ctx.shake?.(4, 0.16);
        },
        beats: [
          beat(0.84, waveA, { lead: 0.74 }),
          beat(1.12, waveB, { lead: 0.74 }),
          beat(1.22, [pink(position(0.75), floor - 110, -1, 218, {
            vy: 118, gravity: 515, bounce: true, cueY: floor - 114, cueH: 114,
          })], { lead: 0.76 }),
          beat(1.60, [pink(position(0.64), floor - 126, -1, 240, {
            vy: 108, gravity: 515, bounce: true, cueY: floor - 130, cueH: 130,
          })], { lead: 0.76 }),
        ],
        pose(t) {
          body.scaleX = 1.16 + 0.10 * Math.sin(t * 22);
          body.scaleY = 1.98 - body.scaleX;
        },
        recovery: 1.46,
      };
    }

    return {
      phases: [
        [dualWindJumpRope, giantInhaleFeast],
        [rootEruptionAndLeafCurtain, autumnInhaleHarvest],
      ],
      getHint() {
        return inhalingPose
          ? '趁巨树张嘴深吸气，按 U 吸起亮粉爆裂果、按 J 吐进它大嘴破盾！'
          : '躲避双层风刃与橡果扇幕，按 U 吸亮粉甜果再按 J 喂进巨树大嘴破盾！';
      },
      onShieldRaise() {
        inhalingPose = true;
        if (!mechanisms.includes(mouth)) mechanisms.push(mouth);
        syncMouth();
      },
      onShieldBreak() {
        inhalingPose = false;
        mouth.active = false;
        mouth.gleam = 0;
      },
      onMechanismHit(mech, hit) {
        if (mech.id !== 'tree-mouth' || !body.shielded) return false;
        const tag = hit?.tag ?? 'star';
        if (!MOUTH_SOLVE_TAGS.has(tag)) return false;
        ctx.burst?.(mouth.x + mouth.w / 2, mouth.y + mouth.h / 2, '#ff65b3', 22, 240);
        return shatterShield({ bonusDamage: 4, stun: 3.4, hit, color: '#ff70a6' });
      },
      support(dt) {
        syncMouth(dt);
      },
    };
  },
};
