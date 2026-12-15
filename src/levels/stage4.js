import { enemy } from './enemies.js';
import {
  addBarrier, addCheckpoint, addTrialDoor, arc, beat, capsule, cookie, dream, gear,
  ledge, pink, rect, sign, solid, stageRoom, wind,
} from './terrain.js';

export function stage4(stage) {
  const r = stageRoom(stage, 6580);
  const throne = r.platforms[1];
  throne.w = 355;
  r.platforms.push(
    solid('throne-center', throne.x + throne.w, 584, 355, 200, { arenaPart: true, safe: false }),
    solid('throne-east', throne.x + 710, 584, 336, 200, { arenaPart: true, safe: false }),
    solid('processional', 0, 584, 1550),
    ledge('hammer-balcony', 690, 446, 188),
    solid('bastion-roof', 845, 357, 387, 30),
    solid('bastion-back', 1192, 387, 40, 197),
    solid('royal-vault-lock', 1063, 387, 33, 197, { gate: true, safe: false }),
    ledge('bastion-descent', 1270, 454, 144),
    cookie('moon-cookie', 1590, 520, 145),
    beat('red-comet', 'red', 1775, 454, 137),
    solid('moon-rest', 1851, 615, 118, 170),
    gear('star-ferry', 2005, 466, 151, { dx: 53, dy: 37, period: 4 }),
    beat('blue-comet', 'blue', 2230, 407, 130),
    ledge('stardust-rest', 2240, 546, 148),
    cookie('zenith-cookie', 2410, 338, 142),
    solid('zenith-rest', 2480, 582, 112, 180),
    ledge('crescent-ledge', 2645, 424, 147),
    solid('sanctum-court', 2810, 584, 870),
    solid('sanctum-gallery', 3680, 584, 730),
    solid('sanctum-approach', 4410, 584, 510),
    ledge('sanctum-lantern-step', 3260, 405, 158, { hidden: true }),
    ledge('sanctum-balcony', 3450, 294, 232),
    ledge('sanctum-ribbon', 3730, 391, 152, { hidden: true }),
    ledge('sanctum-keepsake', 3950, 288, 185),
    ledge('sanctum-loft', 4290, 391, 186, { hidden: true }),
    solid('sanctum-iron-gate', 4480, 485, 39, 99, { gate: true, safe: false }),
    solid('trial-court', 4920, 584, 323),
    ledge('stair-to-stars', 5165, 455, 168),
    gear('starlight-elevator', 5395, 392, 170, { dy: 69, period: 3.8 }),
    solid('starlight-refuge', 5505, 611, 144, 177),
    ledge('starlight-west', 5650, 312, 195),
    ledge('starlight-crown', 5895, 219, 253),
    ledge('starlight-east', 6200, 326, 182),
    solid('throne-approach', 5865, 584, 715),
  );
  addBarrier(r, 'bastion-crate', 'crate', 845, 387, 49, 197);
  addBarrier(r, 'royal-stake', 'stake', 973, 467, 54, 117, ['royal-vault-lock']);
  addBarrier(r, 'sanctum-vine', 'vine', 3680, 479, 40, 105, ['sanctum-ribbon']);
  addBarrier(r, 'sanctum-crate', 'crate', 4410, 499, 47, 85, ['sanctum-iron-gate']);
  r.puzzles.push(
    rect('sanctum-lantern', 'torch', 3205, 506, 37, 78, { targets: ['sanctum-lantern-step'] }),
    rect('sanctum-plate', 'plate', 4214, 571, 91, 13, { targets: ['sanctum-loft'] }),
  );
  r.zones.push(
    wind('comet-current', 2180, 308, 232, 323, -2610, 235),
    wind('starlight-current', 5500, 205, 238, 406, -2510, 240),
  );
  r.traps.push(pink('moon-counter', 1885, 365), pink('comet-counter', 2338, 320),
    pink('zenith-counter', 2585, 269));
  r.enemies.push(
    enemy('throne-donor', 'bonkers', 575, 584, 100, { repeatable: true }),
    enemy('bastion-walker', 'waddle', 1320, 584, 65),
    enemy('moon-flier', 'bronto', 2110, 312, 76),
    enemy('sanctum-ember', 'ember', 3030, 584, 62, { repeatable: true }),
    enemy('sanctum-knight', 'knight', 3500, 584, 85, { repeatable: true }),
    enemy('sanctum-chilly', 'chilly', 3860, 584, 66, { repeatable: true }),
    enemy('sanctum-block', 'waddle', 4040, 584, 46, { repeatable: true }),
    enemy('sanctum-bonkers', 'bonkers', 4324, 584, 41, { repeatable: true }),
    enemy('throne-flier', 'bronto', 6305, 409, 80),
  );
  r.collectibles.push(
    dream('bastion-dream', 1122, 514), dream('crown-dream', 6005, 151),
    capsule('keepsake-prize', 4030, 231), capsule('star-west-prize', 5755, 257),
    capsule('star-east-prize', 6302, 267),
    ...arc('bastion-trail', 690, 409, 493, 10, 53, -90),
    ...arc('moon-trail', 1480, 532, 433, 9, 106, -118),
    ...arc('comet-trail', 1940, 376, 601, 12, 53, -72),
    ...arc('crescent-trail', 2600, 363, 331, 7, 21, 168),
    ...arc('sanctum-trail', 3150, 530, 474, 10, 75),
    ...arc('reliquary-trail', 3690, 350, 380, 8, 84, -96),
    ...arc('throne-trail', 5130, 525, 868, 17, 92, -339),
    ...arc('starlight-descent', 6200, 282, 288, 7, 34, 250),
  );
  addCheckpoint(r, 'star-tomato', 4765, 584);
  addTrialDoor(r, 4995, 584);
  r.signs.push(
    sign(555, 407, '复制巨锤，砸碎重甲金属砖，再打下巨型木桩'),
    sign(1500, 387, '云会碎、砖会翻，及时跳向星台'),
    sign(2250, 222, '乘星流上升，空中反制粉星'),
    sign(3100, 379, '圣堂：烈焰点灯，宝剑开路'),
    sign(4105, 424, '寒冰推块压踏板，巨锤开启近路'),
    sign(5000, 398, '↑ 隐藏试炼门 · 星冕登天皇冠试炼'),
    sign(5560, 221, '乘星光升梯，收集桥上的宝藏'),
    sign(6450, 437, '王座之门 →'),
  );
  return r;
}
