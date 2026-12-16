import { enemy } from './enemies.js';
import {
  addBarrier, addCheckpoint, addTrialDoor, arc, cannon, capsule, cookie, dream,
  ledge, rect, sign, solid, stageRoom, wind,
} from './terrain.js';

export function stage1(stage) {
  const r = stageRoom(stage, 5020);
  r.platforms.push(
    solid('orchard-start', 0, 584, 395),
    solid('rolling-hill', 395, 536, 320, 248),
    solid('apple-bank', 715, 574, 305),
    ledge('low-canopy', 300, 448, 174),
    ledge('apple-canopy', 525, 361, 187),
    ledge('bridge-canopy', 792, 424, 172),
    cookie('first-cookie', 1080, 529, 150),
    cookie('second-cookie', 1283, 500, 145),
    solid('cookie-rest', 1350, 640, 104, 145),
    cookie('third-cookie', 1475, 529, 142),
    solid('frost-bank', 1680, 584, 692),
    solid('frost-roof', 2005, 350, 178, 27),
    solid('frost-back', 2151, 377, 32, 207),
    ledge('frost-overlook', 1900, 463, 138),
    ledge('mill-overlook', 2240, 430, 166),
    solid('barrel-rise', 2372, 564, 218, 220),
    rect('star-wall', 'fragile', 2590, 363, 46, 201, { safe: false }),
    ledge('wall-bypass', 2460, 427, 116),
    solid('barrel-landing', 2636, 584, 641),
    solid('picnic-ground', 3277, 584, 578),
    ledge('mill-blade', 3840, 452, 156),
    ledge('wind-perch', 4050, 332, 165),
    ledge('crown-canopy', 4310, 228, 310),
    ledge('gacha-bough', 4675, 326, 212),
    solid('mill-meadow', 3855, 584, 550),
    solid('orchard-gate-path', 4465, 584, 555),
  );
  addBarrier(r, 'frozen-hollow', 'iceWall', 2005, 377, 42, 207);
  r.puzzles.push(rect('mill-wick', 'fuse', 2317, 509, 39, 75, { targets: ['mill-barrel'] }));
  r.cannons.push(cannon('mill-barrel', 2493, 490, {
    requiresFuse: true, lit: false, minAngle: -0.44, maxAngle: -0.14,
  }));
  r.zones.push(wind('rainbow-mill', 3890, 243, 304, 273, -2720, 360));
  r.enemies.push(
    enemy('apple-walker', 'waddle', 617, 536, 70),
    enemy('canopy-walker', 'waddle', 590, 361, 53),
    enemy('gap-flier', 'bronto', 1260, 412, 98),
    enemy('frost-donor', 'ember', 1780, 584, 62, { repeatable: true }),
    enemy('wick-donor', 'ember', 2285, 584, 52, { repeatable: true }),
    enemy('mill-flier', 'bronto', 4500, 433, 78),
  );
  r.collectibles.push(
    dream('frost-dream', 2069, 514), dream('canopy-dream', 4470, 159),
    capsule('gacha-bough-prize', 4766, 270),
    ...arc('hill-trail', 275, 526, 240, 6, 72, -40),
    ...arc('canopy-trail', 432, 406, 210, 5, 57, -88),
    ...arc('cookie-trail', 957, 529, 759, 15, 132, 5),
    ...arc('hollow-trail', 1880, 526, 102, 3, 18),
    ...arc('wall-trail', 2465, 389, 233, 6, 57, 105),
    ...arc('picnic-trail', 2945, 535, 255, 6, 25),
    ...arc('wind-trail', 3875, 504, 462, 10, 61, -314),
    ...arc('bough-trail', 4540, 191, 233, 6, 38, 102),
  );
  addCheckpoint(r, 'picnic-tomato', 3410, 584);
  addTrialDoor(r, 3516, 584);
  r.signs.push(
    sign(226, 467, '按 U 吸入怪物自动变身！再吸新能力会把旧能力吐成星星道具'),
    sign(560, 298, '按 J 攻击，长按/空中/冲刺按 J 有不同招式！'),
    sign(940, 365, '按 K 或空格跳跃，连按鼓气浮空，L 滑铲闪避'),
    sign(1898, 333, '烈焰可融开冰洞，按 Q 吐出能力星还能随时吸回来'),
    sign(2380, 317, '点燃引线，进炮桶按 K / 空格 / J 发射'),
    sign(3545, 436, '↑ 隐藏试炼门 · 果园饼干云疾走试炼'),
    sign(3890, 378, '跟随彩虹风车气流飞向树梢'),
    sign(4946, 460, '首领之门 →'),
  );
  return r;
}
