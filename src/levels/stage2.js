import { enemy } from './enemies.js';
import {
  addCheckpoint, addTrialDoor, arc, beat, capsule, dream, gear, ledge, rect, sign, solid, stageRoom,
} from './terrain.js';

export function stage2(stage) {
  const r = stageRoom(stage, 5930);
  r.platforms.push(
    solid('crystal-entry', 0, 584, 575),
    ledge('crystal-gallery', 350, 472, 176),
    solid('plate-court', 575, 584, 1135),
    ledge('plate-overlook', 1260, 434, 220),
    solid('crystal-gate', 1420, 440, 46, 144, { gate: true, safe: false }),
    ledge('shore-arch', 1520, 444, 200),
    ledge('west-pool-crystal', 1800, 507, 132),
    solid('pool-island', 2010, 548, 110, 220),
    ledge('east-pool-crystal', 2195, 500, 130),
    solid('pool-east-bank', 2400, 584, 190),
    beat('red-low', 'red', 2580, 524, 146),
    beat('blue-middle', 'blue', 2755, 454, 140),
    beat('red-upper', 'red', 2945, 385, 140),
    ledge('stair-rest', 2780, 562, 130),
    solid('chamber-footing', 3020, 584, 1410),
    solid('dark-chamber-roof', 3505, 64, 800, 48),
    solid('dark-chamber-west', 3505, 112, 45, 138),
    solid('dark-chamber-east', 4260, 112, 45, 154),
    ledge('dark-step', 3670, 448, 140, { hidden: true }),
    ledge('dark-shelf', 3850, 322, 150, { hidden: true }),
    ledge('dark-spire', 4080, 202, 180, { hidden: true }),
    solid('crystal-save-bank', 4430, 584, 325),
    gear('crystal-elevator', 4815, 463, 147, { dy: 108, period: 4.2 }),
    ledge('elevator-shelf', 5040, 337, 172),
    ledge('observatory', 5260, 245, 240),
    solid('elevator-refuge', 5055, 606, 133, 175),
    solid('observatory-bank', 5350, 584, 580),
    ledge('observatory-descent', 5530, 402, 158),
  );
  r.zones.push(rect('mirror-pool', 'water', 1710, 584, 690, 165));
  r.puzzles.push(
    rect('pressure-plate', 'plate', 1300, 572, 90, 12, { targets: ['crystal-gate'] }),
    rect('chamber-torch', 'torch', 3575, 511, 36, 73, { targets: ['dark-step', 'dark-shelf', 'dark-spire'] }),
  );
  r.enemies.push(
    enemy('gallery-walker', 'waddle', 440, 472, 44),
    enemy('pool-donor', 'chilly', 745, 584, 54, { repeatable: true }),
    enemy('plate-block', 'waddle', 1020, 584, 51, { repeatable: true }),
    enemy('pool-flier', 'bronto', 2150, 401, 55),
    enemy('torch-donor', 'ember', 3330, 584, 65, { repeatable: true }),
    enemy('observatory-flier', 'bronto', 5550, 290, 70),
  );
  r.collectibles.push(
    capsule('under-crystal-prize', 2254, 531),
    dream('torch-dream', 4160, 133), dream('observatory-dream', 5370, 173),
    ...arc('gallery-trail', 330, 523, 258, 6, 92),
    ...arc('plate-trail', 1048, 541, 246, 6, 9),
    ...arc('pool-trail', 1665, 534, 715, 14, 110, 7),
    ...arc('red-trail', 2490, 535, 238, 5, 79, -47),
    ...arc('blue-trail', 2740, 470, 298, 6, 94, -118),
    ...arc('dark-trail', 3715, 412, 438, 9, 41, -244),
    ...arc('lift-trail', 4700, 536, 408, 9, 92, -232),
    ...arc('descent-trail', 5508, 364, 283, 6, 28, 172),
  );
  addCheckpoint(r, 'crystal-tomato', 4340, 584);
  addTrialDoor(r, 4530, 584);
  r.signs.push(
    sign(763, 425, '复制寒冰，冻住前面的步行怪'),
    sign(1125, 470, '从左往右推冰块，压下重力踏板'),
    sign(1630, 353, '向水面吐冻气，冰桥可维持五秒'),
    sign(2567, 397, '红蓝砖轮流出现，闪烁时准备跳'),
    sign(3440, 392, '用烈焰点亮火把，显出暗室阶梯'),
    sign(4480, 416, '↑ 隐藏试炼门 · 双色节拍冰砖试炼'),
    sign(4890, 242, '搭乘升降水晶，靠近高台再跳'),
    sign(5820, 450, '首领之门 →'),
  );
  return r;
}
