import {
  arc, beat, cannon, cookie, gear, ledge, pink, rect, room, sign, solid, wind,
} from './terrain.js';

function finish(r, x, floorY) {
  r.portals.push(rect('return-door', 'return', x, floorY - 116, 88, 116));
  r.signs.push(sign(x + 44, floorY - 145, '↑ 返回 · 领取大梦之星与进化卷轴'));
  return r;
}

function orchard() {
  const r = room('trial_stage1', 'bg_stage1', 1880);
  r.platforms.push(
    solid('start', 0, 584, 302),
    cookie('shortbread', 355, 528, 130),
    cookie('jam-cookie', 535, 471, 139),
    cookie('butter-cookie', 730, 511, 139),
    solid('picnic-island', 918, 562, 145),
    cookie('apple-cookie', 1112, 480, 140),
    cookie('swirl-cookie', 1295, 421, 147),
    cookie('last-cookie', 1480, 484, 128),
    solid('finish', 1650, 525, 230),
  );
  r.collectibles.push(...arc('first-sprint', 255, 536, 678, 14, 109, -20),
    ...arc('second-sprint', 1000, 512, 678, 14, 131, -34));
  r.signs.push(sign(350, 353, '果园饼干云疾走试炼 · 云一晃就跳！'));
  return finish(r, 1727, 525);
}

function crystal() {
  const r = room('trial_stage2', 'bg_stage2', 1950);
  r.platforms.push(
    solid('start', 0, 584, 300),
    beat('red-entry', 'red', 345, 521, 135),
    beat('blue-entry', 'blue', 510, 459, 143),
    solid('west-pedestal', 690, 507, 134, 275),
    beat('red-turn', 'red', 857, 424, 132),
    beat('blue-turn', 'blue', 1033, 359, 139),
    solid('east-pedestal', 1207, 409, 135, 370),
    beat('red-stair', 'red', 1380, 333, 124),
    beat('blue-stair', 'blue', 1545, 277, 131),
    solid('finish', 1715, 339, 235, 460),
  );
  r.collectibles.push(...arc('red-blue-start', 254, 531, 465, 10, 92, -66),
    ...arc('red-blue-middle', 774, 463, 475, 10, 94, -104),
    ...arc('red-blue-finish', 1298, 366, 451, 10, 101, -72));
  r.signs.push(sign(360, 354, '双色节拍冰砖试炼 · 换色前会闪烁'));
  return finish(r, 1795, 339);
}

function steam() {
  const r = room('trial_stage3', 'bg_stage3', 2190);
  r.platforms.push(
    solid('start', 0, 584, 369),
    gear('west-ferry', 457, 539, 148, { dx: 39, period: 3.2 }),
    solid('relay-island', 690, 538, 375),
    gear('east-ferry', 1150, 493, 149, { dy: 46, period: 3.3 }),
    gear('upper-ferry', 1370, 438, 160, { dx: 35, period: 3.6 }),
    solid('finish', 1600, 471, 590),
    rect('relay-star-wall', 'fragile', 1278, 272, 43, 194, { safe: false }),
  );
  r.cannons.push(
    cannon('west-relay', 280, 510, { minAngle: -0.32, maxAngle: -0.16, duration: 0.29 }),
    cannon('east-relay', 976, 464, { minAngle: -0.29, maxAngle: -0.12, duration: 0.6 }),
  );
  r.collectibles.push(...arc('first-shot', 326, 465, 505, 11, 41, -46),
    ...arc('second-shot', 1024, 411, 633, 13, 35, -71),
    ...arc('relay-home', 1720, 420, 275, 6, 20));
  r.signs.push(sign(366, 348, '蒸汽星炮接力试炼 · 入炮后按空格'));
  return finish(r, 2015, 471);
}

function crown() {
  const r = room('trial_stage4', 'bg_stage4', 2120);
  r.platforms.push(
    solid('start', 0, 584, 323),
    cookie('moon-crumb', 376, 513, 132),
    gear('first-star-lift', 574, 445, 148, { dy: 49, period: 3.3 }),
    solid('moon-balcony', 789, 426, 187, 96),
    beat('red-starlight', 'red', 1033, 358, 134),
    ledge('star-balcony', 1214, 292, 162),
    gear('second-star-lift', 1437, 270, 155, { dx: 32, dy: 49, period: 3.9 }),
    solid('finish', 1670, 202, 450, 82),
    ledge('low-crescent', 1330, 486, 215),
  );
  r.zones.push(wind('lower-star-current', 642, 297, 125, 257, -2520, 170),
    wind('upper-star-current', 1510, 164, 181, 363, -2650, 280));
  r.traps.push(pink('low-counter', 736, 351), pink('crown-counter', 1380, 236));
  r.collectibles.push(...arc('lower-ascent', 270, 531, 551, 12, 74, -157),
    ...arc('upper-ascent', 916, 371, 341, 8, 58, -119),
    ...arc('crown-ascent', 1309, 246, 433, 10, 69, -91));
  r.signs.push(sign(353, 355, '星冕登天皇冠试炼 · 借星流和粉星向上跳'));
  return finish(r, 1882, 202);
}

const trials = {
  trial_stage1: orchard, trial_stage2: crystal, trial_stage3: steam, trial_stage4: crown,
};

export function createTrialRoom(trialId) {
  if (!Object.hasOwn(trials, trialId)) throw new RangeError('Unknown trial ' + trialId);
  return trials[trialId]();
}
