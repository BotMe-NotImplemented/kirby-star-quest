import { enemy } from './enemies.js';
import {
  addBarrier, addCheckpoint, addTrialDoor, arc, cannon, capsule, dream, gear, ledge, pink,
  rect, sign, solid, stageRoom, wind,
} from './terrain.js';

export function stage3(stage) {
  const r = stageRoom(stage, 5310);
  const furnaceRim = solid('furnace-rim', 2038, 584, 330);
  const frostY = furnaceRim.y - 52;
  r.platforms.push(
    solid('brass-entry', 0, 584, 590),
    ledge('entry-catwalk', 325, 471, 190),
    gear('horizontal-gear', 660, 513, 147, { dx: 48, period: 3.2 }),
    solid('gear-service-pad', 861, 624, 114, 170),
    gear('vertical-gear', 1002, 463, 146, { dy: 75, period: 3.6, phase: 0.25 }),
    solid('smithy', 1205, 584, 575),
    ledge('vine-catwalk', 1495, 450, 183),
    ledge('vault-catwalk', 1785, 465, 222),
    solid('cracked-hatch', 1780, 584, 258, 32, { safe: false }),
    solid('vault-bottom', 1760, 704, 310, 84),
    furnaceRim,
    solid('slag-island', 2504, 548, 123, 240),
    ledge('vent-grate', 2750, 510, 143),
    solid('piston-island', 3020, 547, 136, 240),
    ledge('cooling-grate', 3263, 502, 154),
    ledge('first-rafter', 2660, 336, 150),
    ledge('second-rafter', 2990, 242, 156),
    ledge('star-rafter', 3330, 179, 205),
    ledge('rafter-descent', 3575, 331, 166),
    solid('cooling-yard', 3545, 584, 720),
    solid('cannon-tower', 4265, 522, 255, 246),
    ledge('freight-landing', 4650, 425, 215),
    solid('freight-refuge', 4695, 604, 124, 180),
    solid('hangar-door-path', 4940, 584, 370),
  );
  addBarrier(r, 'sword-vines', 'vine', 1580, 475, 46, 109);
  r.puzzles.push(
    rect('vault-rope', 'rope', 1905, 343, 18, 194, { targets: ['drop-weight'] }),
    rect('drop-weight', 'weight', 1882, 385, 66, 59, { targets: ['vault-crack'] }),
    rect('vault-crack', 'crackedFloor', 1780, 584, 258, 32, { platformId: 'cracked-hatch' }),
  );
  r.zones.push(
    rect('smelter', 'magma', 2368, 620, 1177, 139),
    wind('first-steam-vent', 2395, 296, 156, 210, -2830, 310),
    wind('second-steam-vent', 2885, 292, 140, 247, -2700, 160),
  );
  r.cannons.push(cannon('hangar-cannon', 4442, 448, {
    minAngle: -0.29, maxAngle: -0.09, duration: 0.56,
  }));
  r.traps.push(pink('steam-counter-west', 2678, 402), pink('steam-counter-mid', 2940, 327),
    pink('steam-counter-east', 3245, 267));
  r.enemies.push(
    enemy('entry-walker', 'waddle', 448, 471, 42),
    enemy('gear-flier', 'bronto', 935, 387, 124),
    enemy('forge-donor', 'knight', 1380, 584, 89, { repeatable: true }),
    enemy('rope-donor', 'knight', 1700, 584, 53, { repeatable: true }),
    enemy('furnace-donor', 'chilly', 2180, furnaceRim.y, 45, {
      repeatable: true, h: 52, y: frostY, prevY: frostY, homeY: frostY,
    }),
    enemy('slag-flier', 'bronto', 3180, 413, 64),
    enemy('freight-guard', 'ember', 4170, 584, 53),
  );
  r.collectibles.push(
    dream('vault-dream', 1892, 637), dream('rafter-dream', 3445, 110),
    capsule('freight-prize', 4768, 369),
    ...arc('gear-trail', 517, 530, 738, 15, 119),
    ...arc('vine-trail', 1450, 526, 242, 6, 75, -91),
    ...arc('vault-trail', 1810, 427, 195, 5, 27),
    ...arc('steam-trail', 2315, 529, 433, 9, 151, -163),
    ...arc('rafter-trail', 2750, 278, 603, 12, 79, -137),
    ...arc('grate-trail', 2600, 500, 841, 16, 72, -35),
    ...arc('cannon-trail', 4410, 405, 517, 10, 54, -3),
  );
  addCheckpoint(r, 'cooling-tomato', 3660, 584);
  addTrialDoor(r, 3900, 584);
  r.signs.push(
    sign(460, 372, '齿轮平台可载你前进，留意来回节奏'),
    sign(1400, 406, '复制宝剑，砍开藤蔓'),
    sign(1900, 290, '切断吊绳，重锤会砸开地窖'),
    sign(2165, 462, '吸入雪铃绒绒灵，按 ↓ 复制寒冰，冻住熔岩搭冰桥'),
    sign(2390, 358, '借蒸汽上升，踩粉星或在空中按空格反弹'),
    sign(3918, 423, '↑ 隐藏试炼门 · 蒸汽星炮接力试炼'),
    sign(4385, 365, '星光炮瞄向机库时，按空格发射'),
    sign(5185, 448, '首领之门 →'),
  );
  return r;
}
