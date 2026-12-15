// W2 replacement boundary. Four short, shared-layout integration courses.
import { BOSS_IDS, ENEMY_TAGS, VIEW } from '../config/constants.js';
import { createBody, moveBody, countdown } from '../engine/physics.js';

export const STAGES = [
  ['绿风果园草原', '风车与饼干云', 'ember', 'flame'],
  ['冰晶魔术遗迹', '水晶与翻转砖', 'chilly', 'ice'],
  ['熔岩蒸汽机械城', '齿轮与星光炮', 'knight', 'sword'],
  ['星空王座回廊', '浮岛与星之门', 'bonkers', 'hammer'],
].map(([name, subtitle, donor, element], i) => ({
  id: 'stage' + (i + 1), number: i + 1, name, subtitle, donor, element,
  bgKey: 'bg_stage' + (i + 1), bossId: BOSS_IDS[i], parSeconds: 95 + 15 * i,
}));

const tile = (id, kind, x, y, w, h = 30, extra = {}) => ({ id, kind, x, y, w, h, ...extra });
const item = (id, kind, x, y, size = 42) => tile(id, kind, x, y, size, size);
const coins = (prefix, x, y, count) => Array.from({ length: count }, (_, i) =>
  item(prefix + i, 'coin', x + 57 * i, y - Math.sin(i * Math.PI / (count - 1)) * 27, 29));
function enemy(id, kind, x, y, range = 88) {
  return createBody({ id, kind, x, y, w: 49, h: 48, homeX: x, homeY: y, range,
    hp: 1, copyTag: ENEMY_TAGS[kind], facing: -1, spriteKey: 'enemy_' + kind,
    anchor: kind === 'bronto' ? 'center' : 'bottom-center', cooldown: 1.8 });
}
function room(id, stage, width) {
  return {
    id, bgKey: stage.bgKey, width, height: VIEW.height, pitY: 754,
    spawn: { x: 125, y: 532 }, time: 0, platforms: [], zones: [], cannons: [],
    enemies: [], puzzles: [], collectibles: [], portals: [], traps: [], signs: [],
  };
}

export function createStage(stageId, ctx) {
  const stage = STAGES.find(s => s.id === stageId);
  if (!stage) throw new RangeError('Unknown stage ' + stageId);
  const r = room(stageId, stage, 5360);
  const n = stage.number;
  r.arena = { x: 4080, y: 0, w: 1280, h: 720, triggerX: 4080,
    spawn: { x: 4170, y: 532 }, bossId: stage.bossId };
  r.platforms.push(
    tile('meadow', 'solid', 0, 584, 1140, 200),
    tile('step', 'oneWay', 286, 458, 210),
    tile('lookout', 'oneWay', 573, 337, 226),
    tile('snack', 'cookie', 845, 442, 157),
    tile('crumb', 'cookie', 1190, 526, 150),
    tile('ferry', 'moving', 1404, 444, 176, 33, { motion: { dx: 60, dy: 52, period: 3.6 } }),
    tile('red', 'beat', 1630, 510, 125, 35, { color: 'red' }),
    tile('camp', 'solid', 1780, 584, 900, 200),
    tile('upper', 'oneWay', 2000, 388, 210),
    tile('blue', 'beat', 2680, 512, 134, 35, { color: 'blue' }),
    tile('wall', 'fragile', 2845, 298, 62, 328),
    tile('lift', 'moving', 2966, 469, 160, 32, { motion: { dy: 90, period: 3.8 } }),
    tile('last', 'solid', 3160, 584, 920, 200),
    tile('ridge', 'oneWay', 3190, 397, 210),
    tile('doorstep', 'solid', 4080, 584, 235, 200),
    tile('arena-floor', 'solid', 4315, 584, 1045, 200, { arenaPart: true, safe: false }),
  );
  r.zones.push(tile('wind', 'wind', 1320, 270, 205, 445, { ax: 370, ay: -2890 }),
    tile('spikes', 'spikes', 3615, 550, 106, 34));
  r.cannons.push(tile('barrel', 'cannon', 2550, 505, 86, 79,
    { minAngle: -0.82, maxAngle: -0.07, requiresFuse: n === 1, lit: false }));
  r.collectibles.push(...coins('a', 190, 519, 4), ...coins('b', 370, 392, 4),
    ...coins('c', 1190, 395, 4), ...coins('d', 2150, 515, 4), ...coins('e', 3410, 458, 5),
    item('dream1', 'dreamStar', 654, 258, 66), item('dream2', 'dreamStar', 3060, 271, 66),
    item('ball1', 'capsule', 895, 376, 52), item('ball2', 'capsule', 3264, 328, 52),
    { ...item('save', 'tomato', 2055, 526, 56), spawn: { x: 2060, y: 532 } });
  r.enemies.push(enemy('donor', stage.donor, 508, 536, 70),
    enemy('walker', 'waddle', 761, 536), enemy('buzz', 'bronto', 1578, 296, 102),
    enemy('helper', stage.donor, 2220, 536, 60), enemy('guard', 'knight', 3410, 536, 87),
    enemy('keeper', 'bonkers', 3860, 536, 65));
  r.traps.push(
    item('pink1', 'pink', 1042, 442, 55), item('pink2', 'pink', 3510, 401, 55));
  for (const trap of r.traps) trap.isPinkParry = true;
  r.portals.push(tile('secret', 'trial', 1830, 466, 94, 118,
    { trialId: stageId + '-trial', returnTo: { x: 1945, y: 532 } }));
  r.signs.push({ x: 294, y: 310, text: '按住 J 吸入 · ↓ 变身' },
    { x: 1050, y: 354, text: '踩粉星 或 吸入再吐出' },
    { x: 2580, y: 315, text: n === 1 ? '火焰点火 · 空格发射' : '入炮桶 · 空格发射' },
    { x: 3990, y: 397, text: '首领之门  →' });

  // Solids are separate from the receivers so combat can address both by stable id.
  const barrier = (id, kind, x, h, targets = []) => {
    const solid = tile(id + '-tile', 'solid', x, 584 - h, 65, h, { safe: false, material: kind });
    r.platforms.push(solid);
    r.puzzles.push({ ...solid, id, kind, platformId: solid.id, targets });
  };
  if (n === 1) {
    barrier('frost', 'iceWall', 917, 116);
    r.puzzles.push(tile('wick', 'fuse', 2420, 511, 45, 73, { targets: ['barrel'] }),
      tile('light', 'torch', 804, 501, 38, 83, { targets: ['secret-step'] }));
    r.platforms.push(tile('secret-step', 'oneWay', 1040, 322, 180, 28, { hidden: true }));
  } else if (n === 2) {
    r.zones.push(tile('pool', 'water', 1140, 582, 640, 151),
      tile('lava', 'magma', 2680, 581, 480, 142));
    r.puzzles.push(tile('pad', 'plate', 2395, 572, 104, 12, { targets: ['ice-gate'] }));
    r.platforms.push(tile('ice-gate', 'solid', 2504, 482, 33, 102, { gate: true, safe: false }));
  } else if (n === 3) {
    barrier('thorns', 'vine', 908, 115);
    r.puzzles.push(tile('cord', 'rope', 2414, 284, 20, 233, { targets: ['weight'] }),
      tile('weight', 'weight', 2390, 286, 70, 65, { targets: ['cracks'] }),
      tile('cracks', 'crackedFloor', 2320, 558, 202, 26, { platformId: 'cracked-tile', targets: ['shortcut'] }));
    r.platforms.push(tile('cracked-tile', 'solid', 2320, 558, 202, 26, { safe: false }),
      tile('shortcut', 'oneWay', 2530, 398, 214, 25, { hidden: true }));
  } else {
    barrier('armor', 'crate', 908, 90);
    barrier('lock', 'stake', 2340, 88, ['vault']);
    r.platforms.push(tile('vault', 'solid', 2470, 434, 42, 150, { gate: true, safe: false }));
  }
  return r;
}

export function createTrialRoom(trialId, ctx) {
  const r = room(trialId, ctx.stage, VIEW.width);
  r.platforms.push(tile('start', 'solid', 0, 584, 318, 200),
    tile('cookie', 'cookie', 393, 477, 174),
    tile('raft', 'moving', 682, 405, 165, 35, { motion: { dy: 55, period: 3.2 } }),
    tile('end', 'solid', 960, 490, 320, 260));
  r.traps.push({ ...item('spring', 'pink', 594, 413, 57), isPinkParry: true });
  r.collectibles.push(...coins('trial', 405, 324, 6));
  r.portals.push(tile('exit', 'return', 1088, 372, 94, 118));
  r.signs.push({ x: 604, y: 198, text: '跨过浮岛，抵达星门领取卷轴！' });
  return r;
}

export function updateLevel(dt, ctx) {
  const { level, player } = ctx;
  for (const e of level.enemies) {
    if (e.dead || e.frozen) continue;
    if (e.kind === 'bronto') {
      e.prevX = e.x; e.prevY = e.y;
      e.x = e.homeX + e.range * Math.sin(level.time * 1.6);
      e.y = e.homeY + 67 * Math.cos(level.time * 2.5);
      e.facing = e.x >= e.prevX ? 1 : -1;
      continue;
    }
    const distance = player.x - e.x;
    // Ranged patrols cannot reach either safe starting point while the player reads the controls.
    const alert = Math.abs(distance) < (e.id === 'donor' ? 270 : e.id === 'helper' ? 80 : 345);
    if (e.kind === 'knight' && alert) e.facing = Math.sign(distance) || 1;
    if (Math.abs(e.x - e.homeX) >= e.range || e.blockedX) e.facing = e.x > e.homeX ? -1 : 1;
    e.vx = e.facing * (e.kind === 'knight' && alert ? 142 : e.kind === 'bonkers' ? 38 : 63);
    e.cooldown = countdown(e.cooldown, dt);
    if (!e.cooldown && alert) {
      if (e.kind === 'bonkers' && e.onGround) e.vy = -490;
      if (['ember', 'chilly'].includes(e.kind)) ctx.spawnProjectile({
        team: 'hostile', tag: e.copyTag, x: e.x + 10, y: e.y, w: 28, h: 28,
        vx: Math.sign(distance) * 228, vy: e.kind === 'chilly' ? -40 : 0, ttl: 1.5,
      });
      e.cooldown = 2.45;
    }
    moveBody(e, level, dt);
    if (e.y > level.pitY) e.dead = true;
  }
}

export function onPuzzleHit(puzzle, hit, ctx) {
  if (puzzle.solved) ctx.burst(puzzle.x + puzzle.w / 2, puzzle.y, '#fff2a1', 12);
}

export function onEnemyDefeated(enemy, cause, ctx) {
  ctx.burst(enemy.x + enemy.w / 2, enemy.y + 12, '#ffca72', 9);
}
