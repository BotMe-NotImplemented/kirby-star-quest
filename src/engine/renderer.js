import { ABILITY_NAMES, EVOLUTIONS, VIEW, DT } from '../config/constants.js';
import { clamp, isActive } from './physics.js';
import { AssetLoader } from './assetLoader.js';

const { width: W, height: H } = VIEW;
const PI = Math.PI, TAU = PI * 2;
const ink = '#483a65', cream = '#fff9da', pink = '#ff4989', gold = '#ffd94a';
const font = '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
const tint = { neutral: '#af83ed', star: '#ffd441', super_pink_star: '#ff4297',
  flame: '#ff7138', sword: '#66e2ae', ice: '#71dcff', hammer: '#ffb238' };
const themes = [
  { sky: '#51c5fa', horizon: '#fff6cd', far: '#86d7c3', near: '#55bd94', grass: '#97df54', edge: '#3d995f', dirt: '#ce8152', rock: '#efa96a' },
  { sky: '#7395ef', horizon: '#e6fbff', far: '#aacdf7', near: '#8babe3', grass: '#e7ffff', edge: '#429fce', dirt: '#5179bf', rock: '#89d9f7' },
  { sky: '#f98472', horizon: '#ffe4a4', far: '#eaa278', near: '#bf7773', grass: '#ffca62', edge: '#9f4951', dirt: '#84495b', rock: '#d57854' },
  { sky: '#443596', horizon: '#f9a1ca', far: '#a17ad2', near: '#745eaf', grass: '#b6b1ff', edge: '#614992', dirt: '#483b82', rock: '#8361bd' },
];

function gradient(c, y, h, ...colors) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function paint(c, fill, stroke, width = 2) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
function oval(c, x, y, rx, ry, fill, stroke, width, angle = 0) {
  c.beginPath(); c.ellipse(x, y, rx, ry, angle, 0, TAU); paint(c, fill, stroke, width);
}
function box(c, x, y, w, h, radius, fill, stroke, width) {
  c.beginPath(); c.roundRect(x, y, w, h, radius); paint(c, fill, stroke, width);
}
// A two-coordinate segment is a line, four a quadratic, six a cubic Bézier.
function path(c, fill, stroke, width, start, ...segments) {
  c.beginPath(); c.moveTo(...start);
  for (const seg of segments) {
    if (seg.length === 2) c.lineTo(...seg);
    else if (seg.length === 4) c.quadraticCurveTo(...seg);
    else c.bezierCurveTo(...seg);
  }
  if (fill) c.closePath();
  paint(c, fill, stroke, width);
}
function star(c, x, y, r, fill = gold, stroke, width = 2, turn = 0, points = 5) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn + i * PI / points - PI / 2;
    const radius = i % 2 ? r * (points === 4 ? 0.3 : 0.55) : r;
    const px = x + Math.cos(a) * radius, py = y + Math.sin(a) * radius;
    if (i) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.closePath(); paint(c, fill, stroke, width);
}
function sparkle(c, x, y, size, fill = '#fffee0') {
  star(c, x, y, size, fill, fill, size * 0.16, 0, 4);
}
function label(c, text, x, y, size, color = ink, align = 'center', outline, width = 4) {
  c.font = '900 ' + size + 'px ' + font;
  c.textAlign = align; c.textBaseline = 'middle';
  if (outline) { c.strokeStyle = outline; c.lineWidth = width; c.strokeText(text, x, y); }
  c.fillStyle = color; c.fillText(text, x, y);
}
function local(c, x, y, scale = 1, turn = 0) {
  c.save(); c.translate(x, y); c.rotate(turn); c.scale(scale, scale);
}
function eyes(c, x, y, spacing, scale = 1, unhappy = false) {
  local(c, x, y, scale);
  for (const side of [-1, 1]) {
    const dx = side * spacing;
    oval(c, dx, 0, 3.6, 6.5, '#352841');
    oval(c, dx, 2.7, 2.1, 2.3, '#4761a2');
    oval(c, dx - 1, -2.7, 1.6, 1.9, '#fff');
    if (unhappy) path(c, null, ink, 2.6, [dx - side * 5, -6], [dx + side * 5, -10]);
  }
  c.restore();
}
function flower(c, x, y, s, color = '#fffde3') {
  local(c, x, y, s);
  for (let i = 0; i < 5; i++) {
    c.rotate(TAU / 5); oval(c, 0, -7, 4.4, 6, color);
  }
  oval(c, 0, 0, 4.5, 4.5, '#ffae3c'); c.restore();
}

// Original courier fox. All fallback characters use a 100 × 100 drawing space.
function fox(c, pose, time, hero = false) {
  const line = '#723849', fur = '#ff9948', white = '#fff6da', sea = '#22c7d5';
  const leap = hero || ['jump', 'puff', 'launch'].includes(pose);
  const gait = pose === 'run' ? Math.sin(time * 21) : 0;
  const tail = Math.sin(time * 3.3) * 0.08;
  local(c, 42, 81, 1, tail);
  path(c, gradient(c, -48, 67, '#ffc34d', '#ff762e'), line, 2.4,
    [6, -1], [-9, -17, -24, -42, -58, -39], [-51, -34, -55, -21, -66, -16],
    [-55, -13, -64, 7, -34, 10], [-22, 14, -4, 12, 6, -1]);
  path(c, white, line, 1.7, [-58, -39], [-51, -34, -55, -21, -66, -16],
    [-56, -13, -63, 5, -34, 10], [-40, 0, -35, -2, -30, -8], [-39, -6],
    [-31, -19], [-42, -17], [-34, -28], [-43, -38, -58, -39]);
  path(c, null, '#ffd46b', 2.2, [-29, -24], [-19, -19, -14, -11]);
  c.restore();
  // Scarf ends, satchel, feet and belly.
  path(c, '#149ec7', line, 2, [47, 59], [24, 62, 14, 40, -4, 52], [3, 55], [-1, 64],
    [16, 56, 22, 76, 43, 68]);
  path(c, sea, line, 2, [40, 62], [24, 66, 14, 53, 1, 64], [10, 66], [10, 74], [24, 67, 32, 81, 45, 68]);
  box(c, 21, 65, 23, 22, 5, '#b1553a', line, 2.4);
  box(c, 20, 64, 24, 12, 4, '#e68142', line, 1.7);
  box(c, 26, 72, 5, 6, 1.4, gold, line, 1);
  oval(c, 41 - gait * 7, leap ? 86 : 92, 12, 6.8, '#df642d', line, 2.3, leap ? 0.63 : 0);
  oval(c, 55, 73, 21, 20.5, fur, line, 2.2, -0.27);
  oval(c, 60, 75, 13.8, 15.6, white, null, 0, -0.4);
  oval(c, 71 + gait * 8, leap ? 86 : 92, 12, 7, '#ff9137', line, 2.3, leap ? -0.86 : 0);
  oval(c, leap ? 76 : 77 + gait * 8, leap ? 82 : 92, 5.8, 5.4, white);
  path(c, '#da6c34', line, 1.1, [68, 62], [74, 66], [44, 88], [38, 84]);
  oval(c, 31 - 6 * gait, 71, 11, 6.6, fur, line, 2, leap ? -0.45 : -0.94);
  oval(c, 24 - 6 * gait, 74, 4.8, 5.4, white);
  local(c, 77 + gait * 4, 69, 1, leap ? -0.92 : 0.83);
  oval(c, 1, 0, 13, 7.6, fur, line, 2.2);
  oval(c, 9, 0, 7.4, 7.7, white, line, 1.6);
  if (leap) {
    oval(c, 10, 1, 3, 2.6, '#f99686');
    for (const i of [-1, 0, 1]) oval(c, 12 - i * i * 2, -3 + i * 0.3, 0.85, 1.2, '#f99686');
  }
  c.restore();
  path(c, sea, line, 2.1, [31, 54], [52, 50, 74, 52], [84, 64, 52, 72], [35, 72, 31, 54]);
  path(c, null, '#86f6e4', 2.3, [45, 67], [55, 69, 65, 65]);
  star(c, 60, 68, 7.4, gold, line, 1.4, 0.14);
  // Split ears, tuft and wide white cheek mask.
  local(c, 54, 39, 1, hero ? -0.065 : 0);
  path(c, gradient(c, -38, 59, '#ffbb57', '#ff8d35'), line, 2.3,
    [-29, -6], [-37, -20, -39, -33, -36, -39], [-27, -38, -15, -32, -9, -25],
    [-3, -30, 9, -29, 17, -25], [28, -39, 39, -41, 40, -39],
    [44, -29, 40, -15, 35, -5], [38, 2, 37, 5, 42, 9], [39, 10],
    [42, 14], [33, 23, 19, 25, 5, 25], [-11, 28, -30, 21, -36, 12],
    [-32, 11], [-37, 7], [-30, 4, -32, -1, -29, -6]);
  path(c, '#fe8876', line, 1.8, [-32, -32], [-23, -29, -16, -22], [-23, -18, -27, -12], [-32, -21, -32, -32]);
  path(c, '#fe8876', line, 1.8, [35, -33], [28, -29, 23, -22], [30, -18, 32, -12], [36, -25, 35, -33]);
  path(c, '#ffb951', line, 1.9, [-9, -23], [-13, -26, -13, -33], [-8, -29, -3, -29],
    [-5, -34], [8, -35, 13, -25]);
  path(c, white, null, 0, [-32, 7], [-20, 4, -13, 11, -1, 6], [6, -1, 10, 0, 16, 5],
    [23, 10, 30, 4, 37, 8], [34, 11], [38, 13], [28, 22, 15, 23, 6, 23],
    [-9, 26, -25, 19, -32, 13], [-28, 11]);
  path(c, null, white, 2.8, [-14, -13], [-10, -16, -7, -14]);
  path(c, null, white, 2.8, [19, -15], [23, -17, 25, -14]);
  eyes(c, 6.5, -2.4, 14.6, 1.07);
  for (const x of [-16, 28]) {
    oval(c, x, 6.5, 5.3, 2.8, '#ff9581');
    path(c, null, '#ffe1aa', 0.8, [x - 2, 7], [x - 1, 5.5]);
    path(c, null, '#ffe1aa', 0.8, [x + 0.5, 7], [x + 1.5, 5.5]);
  }
  oval(c, 7.5, 4, 3.2, 2.1, '#582745');
  oval(c, 6.7, 3.1, 1.05, 0.45, white);
  if (pose === 'inhale') oval(c, 11, 14, 9, 7, '#682341', line, 1.4);
  else if (pose === 'mouthful') {
    oval(c, 14, 13, 12, 8, '#fff2c8', line, 1);
    star(c, 16, 13, 6, '#ffa13b');
  } else {
    path(c, '#88304a', line, 1.4, [0, 9], [6, 11, 15, 8], [15, 20, 4, 21, 0, 9]);
    path(c, '#ff8c94', null, 0, [3, 13], [7, 11, 13, 13], [8, 20, 3, 13]);
    path(c, null, line, 1.7, [-1, 9], [4, 12, 8, 7], [13, 10, 16, 7]);
  }
  c.restore();
  if (pose === 'puff') {
    oval(c, 48, 102, 24, 5, '#e7fbff');
    oval(c, 38, 100, 9, 6, '#fff');
  }
}

function accessory(c, kind) {
  const color = tint[kind];
  if (!color || kind === 'neutral') return;
  if (kind === 'sword' || kind === 'hammer') {
    local(c, 80, 64, 1, 0.49);
    box(c, -3, -22, 6, 39, 2, '#b15b46', ink, 2);
    if (kind === 'sword') {
      path(c, '#d7fafa', ink, 2.5, [-7, -10], [-7, -43], [0, -55], [7, -43], [7, -10]);
      path(c, '#7bcee1', null, 0, [0, -51], [5, -42], [5, -10], [0, -10]);
      box(c, -13, -12, 26, 6, 3, gold, ink, 2);
    } else {
      box(c, -23, -42, 46, 29, 5, '#d07b36', ink, 2.7);
      for (const x of [-19, 12]) box(c, x, -44, 7, 33, 2, gold, ink, 1.5);
      star(c, 0, -26, 8, gold);
    }
    c.restore();
  }
  if (kind === 'flame') {
    path(c, '#ff5d32', ink, 2, [36, 20], [21, 3, 48, -4, 47, -20],
      [58, -14, 59, -6, 59, 1], [70, -4], [74, 10, 65, 20]);
    path(c, '#fff065', null, 0, [41, 18], [53, -8], [61, 18]);
  } else {
    path(c, color, ink, 2, [28, 3], [42, 12], [51, -6], [61, 12], [77, 4], [69, 23], [35, 23]);
    star(c, 52, 14, 8, gold, '#b46540', 1.2);
  }
}

function creature(c, key, t) {
  const kind = key.slice(6);
  const bee = kind === 'bronto';
  const color = { waddle: '#c97643', bronto: '#ffd050', ember: '#ff8252',
    knight: '#64d7b2', chilly: '#9ee8fb', bonkers: '#e79b53' }[kind] ?? '#9b84db';
  if (bee) for (const x of [24, 74]) oval(c, x, 30, 15, 27, '#effdff', ink, 3, (x - 50) * 0.03 + Math.sin(t * 28) * 0.3);
  else for (const x of [30, 70]) oval(c, x, 90, 14, 8, '#8a4d54', ink, 3);
  oval(c, 49, 56, 40, 36, color, ink, 3.5);
  oval(c, 54, 65, 31, 23, '#fff2c2');
  if (kind === 'waddle') {
    path(c, '#955141', ink, 3, [7, 41], [8, 22, 26, 11, 48, 13], [76, 12, 91, 24, 91, 41],
      [66, 31, 52, 45], [26, 33, 7, 41]);
    path(c, '#93da54', ink, 3, [48, 13], [61, -8, 83, 4], [69, 21, 48, 13]);
  }
  if (bee) path(c, null, ink, 6, [25, 32], [14, 53, 27, 76]);
  eyes(c, 55, 56, 12, 1.15, true);
  path(c, null, ink, 2, [50, 72], [54, 68, 60, 72]);
  if (!bee && kind !== 'waddle') accessory(c, { ember: 'flame', chilly: 'ice', knight: 'sword', bonkers: 'hammer' }[kind]);
}

function bossArt(c, key, t) {
  const tree = key.includes('tree'), ship = key.includes('airship');
  const final = key.endsWith('p3') || key.endsWith('p2');
  if (tree) {
    path(c, '#c37a49', ink, 2, [12, 98], [25, 83, 25, 58, 22, 35],
      [77, 35], [73, 75, 74, 83, 91, 97], [69, 95], [55, 99], [38, 94]);
    for (let i = 0; i < 5; i++) {
      const x = 17 + i * 16, y = 33 - Math.sin(PI * i / 4) * 14;
      oval(c, x, y, 20, 19, final ? '#f75649' : '#61be5b', ink, 1.6);
      oval(c, x, y - 6, 13, 9, final ? '#ff9944' : '#9dd950');
      oval(c, x - 5, y + 10, 4, 4, '#fb5153', ink, 1);
    }
  } else if (ship) {
    oval(c, 50, 31, 47, 25, '#e75f46', ink, 2.3);
    oval(c, 50, 30, 26, 24, '#ffb442', ink, 1.3);
    oval(c, 50, 30, 10, 23, '#ffedba');
    box(c, 15, 48, 70, 41, 16, '#ae6671', ink, 2);
    for (const x of [15, 85]) {
      local(c, x, 69, 1, t * 14);
      oval(c, 0, 0, 5, 15, '#b0e6e5', ink, 1.5); c.restore();
    }
  } else {
    const penguin = key.includes('penguin');
    for (const x of [29, 69]) oval(c, x, 91, 18, 7, '#ffa22f', ink, 2);
    oval(c, 51, 56, 40, 38, penguin ? '#3a599b' : final ? '#762969' : '#7653b0', ink, 2);
    oval(c, 52, 63, 30, 29, penguin ? '#fffcdf' : '#ffd5a7');
    if (penguin) {
      box(c, 28, 3, 45, 26, 4, '#423668', ink, 2);
      box(c, 19, 23, 62, 7, 3, '#e6508c', ink, 2);
    } else {
      accessory(c, 'hammer');
      path(c, final ? '#fa6185' : gold, ink, 2, [20, 11], [38, 19], [50, 1],
        [61, 18], [82, 9], [72, 32], [29, 32]);
      star(c, 50, 20, 8, cream, '#e3934d', 1);
    }
  }
  eyes(c, 49, tree ? 61 : 58, 10, 1.26, true);
  oval(c, 50, 76, 9, 6, '#723343', ink, 1.5);
  oval(c, 50, 79, 5, 2, '#f5878c');
}

function prop(c, key) {
  if (key === 'prop_gacha_capsule') {
    oval(c, 50, 50, 41, 41, '#c3eeff', ink, 4);
    star(c, 52, 43, 24, gold, '#f69729', 3, 0.24);
    path(c, '#ff6d9b', ink, 4, [9, 50], [9, 105, 92, 105, 91, 50]);
    box(c, 6, 46, 88, 12, 5, '#fff7f2', ink, 3);
    oval(c, 27, 28, 10, 5, '#fff', null, 0, -0.7);
  } else if (key === 'prop_maxim_tomato') {
    oval(c, 50, 55, 42, 37, '#ff5148', ink, 3.5);
    path(c, '#85d64d', ink, 3, [11, 28], [40, 17], [36, 4], [51, 11],
      [64, 3], [61, 18], [87, 26], [58, 29], [48, 39], [38, 28]);
    path(c, cream, null, 0, [50, 78], [5, 49, 37, 36, 50, 49], [65, 35, 94, 50, 50, 78]);
  } else if (key === 'coin') {
    oval(c, 50, 50, 38, 45, '#ffc239', '#b2662c', 5);
    oval(c, 50, 50, 29, 35, '#ffdc4a', '#fff18d', 5);
    star(c, 50, 49, 26, '#fb9731', '#ffe880', 2);
    sparkle(c, 26, 21, 10);
  } else {
    const isPink = key === 'prop_pink_parry_star';
    star(c, 50, 51, 44, isPink ? '#ff429e' : gold, isPink ? '#a22a89' : '#c47230', 8, 0.08);
    star(c, 50, 51, 41, isPink ? '#ff55a9' : gold, '#fff4ba', 4, 0.08);
    eyes(c, 50, 50, 9, 0.93);
    oval(c, 67, 57, 4, 2.5, isPink ? '#ffbad6' : '#ff923d');
    oval(c, 33, 57, 4, 2.5, isPink ? '#ffbad6' : '#ff923d');
    sparkle(c, 46, 28, 6, '#fff');
  }
}

function cloud(c, x, y, s, color = '#fffdf1') {
  local(c, x, y, s);
  path(c, color, null, 0, [-100, 8], [-100, -13, -86, -27, -62, -24],
    [-58, -59, -11, -72, 11, -43], [34, -53, 63, -41, 65, -14],
    [84, -16, 103, -7, 106, 8], [58, 18, -44, 16, -100, 8]);
  c.restore();
}
function mill(c, x, y, s, t) {
  local(c, x, y, s);
  path(c, '#ffe2a0', '#9b6160', 4, [-37, 0], [-21, -132], [21, -132], [37, 0]);
  path(c, '#fff1cb', null, 0, [-37, 0], [-20, -133], [3, -125], [-4, 0]);
  box(c, -12, -43, 24, 45, 11, '#a86142', '#955040', 3);
  for (const side of [-1, 1]) box(c, side * 13 - 5, -85, 10, 15, 6, '#589fc1', '#995057', 2);
  path(c, '#f8645d', '#9b5160', 4, [-35, -112], [-22, -141, 1, -156], [24, -140, 35, -112]);
  local(c, 0, -119, 1, t * 0.31 + 0.66);
  for (let i = 0; i < 4; i++) {
    c.rotate(PI / 2);
    path(c, '#fffbe5', '#a56a53', 3.2, [-2, -16], [-18, -24], [-21, -93], [-2, -93]);
    path(c, '#ff9067', null, 0, [-4, -71], [-18, -71], [-19, -89], [-4, -89]);
    path(c, null, '#b47b52', 4, [0, 0], [0, -93]);
  }
  oval(c, 0, 0, 12, 12, '#ffbc54', '#965d46', 3.5); c.restore(); c.restore();
}
function balloon(c, x, y, s, color) {
  local(c, x, y, s);
  path(c, null, '#a55e51', 2.7, [-18, 32], [-10, 59], [10, 59], [18, 32]);
  path(c, color, '#aa606d', 2.3, [-13, 43], [-71, -22, -29, -52, 0, -52],
    [29, -52, 71, -22, 13, 43]);
  path(c, '#fff1b1', null, 0, [-6, 41], [-32, -14, -17, -49, 0, -51], [17, -49, 32, -14, 6, 41]);
  box(c, -12, 54, 24, 16, 4, '#ea904b', '#a46649', 2.5);
  star(c, 0, 2, 14, gold, '#ef8b3a', 2); c.restore();
}
function crystal(c, x, y, s, turn = 0) {
  local(c, x, y, s, turn);
  path(c, '#71d6fa', '#6d8ecf', 3, [-35, 0], [-34, -123], [0, -177], [34, -120], [37, 0]);
  path(c, '#a2f8ff', null, 0, [-33, -121], [0, -175], [-10, -104], [-7, 0], [-31, 0]);
  path(c, '#d6ffff', null, 0, [-32, -121], [0, -173], [32, -120], [-9, -102]);
  path(c, '#8989df', null, 0, [32, -119], [35, 0], [-5, 0]);
  sparkle(c, -11, -106, 14); c.restore();
}
function gear(c, x, y, s, t) {
  local(c, x, y, s, t);
  for (let i = 0; i < 12; i++) {
    c.rotate(PI / 6);
    box(c, -10, -88, 20, 27, 3, '#af5360', '#884759', 2);
  }
  oval(c, 0, 0, 70, 70, '#d8764b', '#84495c', 5);
  oval(c, 0, 0, 49, 49, '#ffc966', '#9e5156', 6);
  for (let i = 0; i < 6; i++) {
    c.rotate(PI / 3);
    box(c, -5, -49, 10, 42, 1, '#ab5861');
  }
  oval(c, 0, 0, 19, 19, '#e58446', '#a35354', 5); c.restore();
}
function palace(c, x, y, s) {
  local(c, x, y, s);
  for (const i of [-2, 2, -1, 1, 0]) {
    const h = [218, 173, 110][Math.abs(i)], dx = i * 47;
    box(c, dx - 28, -h, 56, h, 4, '#e7c6fa', '#7f60bf', 4);
    path(c, '#9162df', '#6543a1', 4, [dx - 35, -h], [dx, -h - 89], [dx + 35, -h]);
    star(c, dx, -h - 87, i === 0 ? 20 : 12, gold, '#fff4b0', 3);
    for (let j = 0; j < (i ? 2 : 3); j++) box(c, dx - 8, -h + 16 + j * 36, 16, 25, 8, '#fff6AE', '#ae76c7', 3);
  }
  box(c, -24, -67, 48, 79, 24, '#543d93', '#fff5c7', 4); c.restore();
}
function landmark(c, theme, x, y, s, t) {
  if (theme === 0) mill(c, x, y, s, t);
  if (theme === 1) {
    crystal(c, x - 39 * s, y, 0.8 * s, -0.24);
    crystal(c, x, y, 1.33 * s, 0.09);
    crystal(c, x + 40 * s, y, 0.7 * s, 0.39);
  }
  if (theme === 2) {
    local(c, x, y, s);
    for (let i = 0; i < 3; i++) {
      const h = 137 + (i * 53 % 97), dx = (i - 1) * 61;
      cloud(c, dx + 6, -h - 15, 0.3 + i * 0.05, '#fff1c6bc');
      box(c, dx - 22, -h, 44, h, 6, '#ac5162', '#874557', 3);
      for (let j = 0; j < 3; j++) box(c, dx - 25, -h + j * 41, 50, 13, 3, '#ffac55', '#a55453', 3);
    }
    gear(c, -22, -66, 0.91, t * 0.2);
    gear(c, 74, -26, 0.65, -t * 0.24);
    c.restore();
  }
  if (theme === 3) palace(c, x, y, s * 0.81);
}

function cover(c, img, scroll = 0) {
  const ratio = Math.max(W / img.naturalWidth, H / img.naturalHeight) * 1.075;
  const w = ratio * img.naturalWidth, h = ratio * img.naturalHeight;
  c.drawImage(img, (W - w) * clamp(scroll, 0, 1), (H - h) / 2, w, h);
}

function scenery(c, index, time, scroll = 0, title = false, thumb = false) {
  const th = themes[index];
  const night = index === 3;
  c.fillStyle = gradient(c, 0, H * 0.79, th.sky, th.horizon);
  c.fillRect(0, 0, W, H);
  const sunX = title ? 562 : 975;
  const glow = c.createRadialGradient(sunX, 210, 3, sunX, 210, 314);
  glow.addColorStop(0, night ? '#eae2ffb3' : '#fffbdab0');
  glow.addColorStop(1, '#ffffff00');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  if (!title) {
    oval(c, sunX, 205, 78, 78, night ? '#fff8cf' : '#fff8d0bc');
    if (night) oval(c, sunX + 35, 181, 72, 72, '#9277c6');
  }
  for (let i = 0; i < (night ? 85 : 21); i++) {
    const x = (i * 137.5 + 35) % W, y = (i * i * 33 + 36) % 394;
    sparkle(c, x, y, (night ? 2 : 4) + i % 5 + Math.sin(i * 13 + time * 2), '#fffdebd4');
  }
  const cloudColor = night ? '#e9c7ffc2' : '#fffdf1e3';
  for (let i = 0; i < 12; i++) {
    const x = (i * 249 + 1520 + (time * 6 % 1560) - scroll * 0.12) % 1560 - 140;
    const y = 100 + i * 73 % 250;
    cloud(c, x, y, 0.46 + (i % 5) * 0.19, cloudColor);
  }
  if (index === 0 && title) {
    // The rainbow tucks behind the cloud bank.
    for (const [i, color] of ['#ff8da9', '#ffbb65', '#ffed83', '#85dfb2', '#78cffe', '#b5adf7'].entries()) {
      c.beginPath();
      c.arc(279, 548, 365 - i * 14, PI, TAU);
      c.strokeStyle = color + 'a6'; c.lineWidth = 15; c.stroke();
    }
  }
  for (let i = 0; i < 12; i++) {
    const x = i * 163 - (scroll * 0.19 % 326) - 40;
    cloud(c, x, 421 + (i * 43 % 4) * 25, 1.9, night ? '#f0b7d6' : '#fffde5');
  }
  for (let i = 0; i < 13; i++) {
    const x = i * 162 - (scroll * 0.22 % 486) - 71;
    const h = 190 + i % 3 * 68;
    oval(c, x, 664, 130, h, th.far);
    oval(c, x - 25, 706 - h, 12, 26, '#ffffff42', null, 0, 0.49);
  }
  if (thumb) {
    landmark(c, index, 635, 660, 2.7, time);
  } else if (title) {
    landmark(c, index, 636, 536, 0.96, time);
    balloon(c, 80, 305 + 6 * Math.sin(time), 0.73, '#ff7f82');
    balloon(c, 690, 266 + 5 * Math.sin(time + 1.5), 0.43, '#7adcc8');
  } else {
    for (let i = 0; i < 3; i++) {
      const x = i * 827 + 250 - ((scroll * 0.32) % 1654);
      landmark(c, index, x, 525, i % 2 ? 1.28 : 0.8, time);
    }
  }
  const hillY = thumb ? 640 : 534;
  for (let i = 0; i < 9; i++) {
    const x = i * 300 - (scroll * 0.4 % 600);
    oval(c, x, hillY + 217, 316, 242 - i % 2 * 36, th.near);
    for (let j = 0; j < 6; j++) oval(c, x + j * 31 - 72, hillY + 28 + (j * 13 % 3) * 13, 6, 11, '#ffffff46', null, 0, -0.3);
  }
  if (index === 0 && !thumb) {
    path(c, '#7edee8', null, 0, [0, 639], [342, 560, 816, 639, W, 583], [W, H], [0, H]);
    for (let i = 0; i < 12; i++) box(c, (i * 227 + 60) % W, 618 + i * 13 % 77, 57, 5, 2, '#fffde2aa');
  }
}

function appleTree(c, x, y, s) {
  local(c, x, y, s);
  path(c, '#9e5e43', '#775053', 4, [-21, 0], [-7, -43, -15, -150], [13, -162],
    [19, -121], [54, -139], [57, -125], [19, -89], [21, -24, 32, 0]);
  path(c, null, '#d38e54', 6, [1, -94], [7, -60, 1, -20]);
  for (const [dx, dy, r] of [[-56, -146, 62], [45, -143, 59], [4, -206, 67]]) {
    oval(c, dx, dy, r, r * 0.9, '#52a857', '#3f8057', 4);
    oval(c, dx - 4, dy - 13, r * 0.93, r * 0.68, '#90d95c');
    oval(c, dx - 16, dy - 32, 23, 10, '#c7ed64', null, 0, -0.53);
    for (const a of [-1, 1]) {
      const px = dx + a * 29, py = dy - a * 10;
      path(c, null, '#8b5946', 3, [px, py], [px - 2, py - 20]);
      oval(c, px + 6, py - 14, 10, 4, '#247e56', null, 0, -0.32);
      oval(c, px, py, 14, 15, '#fb5254', '#ba4641', 2);
      oval(c, px - 5, py - 5, 3.7, 4.5, '#ffdd99');
    }
  }
  c.restore();
}

function mail(c, x, y, s, t) {
  local(c, x, y, s, -0.18 + Math.sin(t * 2.2) * 0.06);
  for (const side of [-1, 1]) {
    local(c, side * 26, -3, 1, side * Math.sin(t * 8) * 0.24);
    c.scale(side, 1);
    path(c, '#fffefa', '#796190', 2.5, [0, -9], [10, -10, 21, -27, 28, -23],
      [35, -20, 29, -9, 19, -5], [31, -4, 22, 11, 11, 6], [16, 18, 5, 16, 0, 13]);
    c.restore();
  }
  box(c, -29, -19, 58, 40, 5, '#fff6b7', ink, 3);
  path(c, '#fffcea', ink, 2, [-26, -16], [0, 4], [26, -16]);
  star(c, 0, 4, 11, '#ff775e', '#b3464a', 2, 0.15);
  c.restore();
}

function gameLogo(c) {
  local(c, 368, 140, 1, -0.043);
  for (const side of [-1, 1]) {
    c.save(); c.scale(side, 1);
    path(c, '#e24673', '#734665', 4, [87, -70], [165, -74], [148, -52], [163, -26], [83, -27]);
    path(c, '#b43b60', '#734665', 3, [115, -35], [91, -26], [88, -46]);
    c.restore();
  }
  box(c, -116, -87, 232, 54, 19, '#ff6081', '#773e68', 4);
  box(c, -109, -81, 218, 6, 3, '#ff9b9e');
  label(c, '星 邮 小 狐', 0, -58, 27, '#fffbee', 'center', '#cc3964', 3);
  for (const x of [-90, 90]) star(c, x, -59, 10, '#ffe269', '#ffe269');
  const letters = [...'梦星大冒险'];
  // Draw the outline as one sticker before painting the individual letters.
  for (let pass = 0; pass < 4; pass++) {
    letters.forEach((char, i) => {
      local(c, (i - 2) * 114, 41 + Math.abs(i - 2) * 7, 1, [-0.12, -0.06, 0, 0.045, 0.12][i]);
      c.font = '1000 117px ' + font;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = [35, 29, 17, 3][pass];
      const fill = i < 2 ? gradient(c, -52, 110, '#fff8a0', '#ffdc39', '#ffa323')
        : gradient(c, -52, 110, '#fffef2', '#fffaf0', '#ffbfcb');
      c.strokeStyle = ['#554376', '#fffdeb', i < 2 ? '#9e5045' : '#c03966', fill][pass];
      c.strokeText(char, 0, pass === 0 ? 8 : 0);
      if (pass === 3) { c.fillStyle = fill; c.fillText(char, 0, 0); }
      c.restore();
    });
  }
  star(c, -281, -30, 32, gold, '#fffdf4', 11, -0.26);
  star(c, -281, -30, 32, gold, '#af623d', 4, -0.26);
  sparkle(c, -285, -36, 8);
  sparkle(c, 260, -37, 21, '#ffec65');
  sparkle(c, 285, -60, 10, '#fff');
  c.restore();
}

function titleArt(c, t, assets) {
  const banner = assets.get('bg_title');
  if (banner) cover(c, banner, 0.5);
  else scenery(c, 0, t, 0, true);
  appleTree(c, 10, 626, 0.88);
  path(c, '#70c450', '#3f9566', 5, [-10, 635], [149, 574, 343, 590],
    [578, 614, 679, 546, 939, 625], [1290, 552], [1290, 737], [-10, 737]);
  path(c, gradient(c, 593, 112, '#d2f466', '#81d950'), null, 0,
    [-5, 642], [230, 561, 474, 624], [614, 644, 680, 565, 888, 605],
    [1286, 584], [1286, 725], [-5, 725]);
  for (let i = 0; i < 46; i++) {
    const x = (i * 137 + 14) % 843, y = 636 + i * i * 7 % 92;
    oval(c, x, y, 12 + i % 12, 3, i % 2 ? '#5dbb56b0' : '#fffe94b0', null, 0, i % 7 * 0.1);
    if (i % 3 === 0 || x < 80) flower(c, x, y, 0.64 + (i % 5) * 0.18, i % 2 ? '#ff8ba2' : '#fffad7');
  }
  for (const x of [0, 658, 737]) {
    for (let i = 0; i < 7; i++) {
      const angle = i * 0.41;
      oval(c, x + Math.cos(angle) * 53, 730 - Math.sin(angle) * 45, 20, 43,
        i % 2 ? '#44b678' : '#299479', '#278365', 2, PI / 2 - angle);
    }
    flower(c, x + 5, 671, 1.72, '#fff4d7');
    flower(c, x + 46, 695, 1.31, '#ff7e93');
  }
  oval(c, 345, 625, 127 + Math.sin(t * 2.6) * 7, 16, '#599c4e65');
  c.save(); c.setLineDash([7, 14]);
  path(c, null, '#fffde7', 5, [50, 497], [155, 535, 222, 358, 117, 417], [61, 478, 250, 537, 305, 437]);
  c.restore();
  const float = Math.sin(t * 2.6) * 7;
  local(c, 361, 448 + float, 2.72, -0.072);
  c.translate(-50, -50);
  fox(c, 'jump', t, true);
  c.restore();
  mail(c, 566, 344 + Math.sin(t * 3) * 10, 1.03, t);
  for (const [x, y, s, turn] of [[142, 355, 0.61, -0.3], [551, 516, 0.7, 0.27], [211, 574, 0.4, -0.15]]) {
    local(c, x, y + Math.sin(t * 2 + x) * 7, s, turn);
    c.translate(-50, -50); prop(c, 'prop_dream_star'); c.restore();
  }
  for (let i = 0; i < 14; i++) {
    const x = i * 223 % 654 + 56, y = 267 + i * 127 % 328;
    if (x < 230 || x > 502) sparkle(c, x, y, 7 + 5 * Math.sin(i + t * 2));
  }
  gameLogo(c);
}

function drawTile(c, t, th, time, alpha) {
  if (t.hidden || t.broken || (!isActive(t) && t.kind !== 'beat')) return;
  const { w, h, kind } = t;
  const x = t.x - (t.dx ?? 0) * (1 - alpha);
  const y = t.y - (t.dy ?? 0) * (1 - alpha);
  const wobble = t.state === 'wobble' ? Math.sin(time * 53) * 0.034 : 0;
  local(c, x + w / 2, y + h / 2, 1, wobble); c.translate(-w / 2, -h / 2);
  if (kind === 'beat') {
    const color = t.color === 'red' ? '#fc5a6f' : '#428ef4';
    if (!t.active) { c.globalAlpha = 0.64; c.setLineDash([8, 6]); }
    box(c, 0, 0, w, h, 9, t.active ? color : '#ffffff77', t.blink ? '#fff' : ink, 3);
    c.setLineDash([]);
    if (t.blink) box(c, 0, 0, w, h, 9, '#ffffffe0', gold, 3);
    label(c, t.warning ? '♪  !  ♪' : '♪  ♫  ♪', w / 2, h / 2, 21, t.active && !t.blink ? '#fff' : color);
  } else if (kind === 'cookie') {
    box(c, 0, 0, w, h, 14, '#d78b43', '#914f46', 3);
    box(c, 3, 2, w - 6, h - 10, 10, '#ffd17d');
    for (let i = 12; i < w - 5; i += 18) oval(c, i, h / 2 - (i % 7), 4.4, 3.7, '#9e5543');
    if (t.state) {
      box(c, 4, h - 6, (w - 8) * t.remaining / 1.4, 4, 2, '#fffedc');
      path(c, null, '#7e3d4d', 3, [w / 2, 0], [w / 2 + 9, h / 3], [w / 2 - 2, h * 0.6], [w / 2, h]);
    }
  } else if (kind === 'oneWay') {
    box(c, 0, 0, w, h, 16, '#b4e7f5', '#428bb0', 3);
    box(c, 2, 1, w - 4, h - 11, 10, '#fffef0');
    for (let i = 22; i < w - 10; i += 27) oval(c, i, 10, 18, 14, '#fffef0');
    path(c, null, '#67b5ce', 2, [10, h - 8], [23, h, 41, h - 8]);
    for (const i of [-1, 1]) oval(c, w / 2 + i * 8, 9, 2.4, 3.8, ink);
    path(c, null, ink, 1.6, [w / 2 - 4, 13], [w / 2, 17, w / 2 + 4, 13]);
  } else if (kind === 'moving') {
    box(c, 0, 0, w, h, 9, '#9472cf', ink, 3);
    box(c, 2, 1, w - 4, 10, 5, '#ebc2f6');
    for (let i = 17; i < w - 10; i += 33) star(c, i, h * 0.6, 9, '#ffdc6e');
    label(c, t.motion.dx && !t.motion.dy ? '↔' : '↕', w / 2, h / 2, 25, '#fff', 'center', ink, 4);
  } else if (kind === 'iceCrust' || t.material === 'iceWall') {
    if (t.remaining != null && t.remaining < 1 && Math.floor(time * 10) % 2) c.globalAlpha = 0.52;
    box(c, 0, 0, w, h, 8, '#84e3f9', '#4569b4', 3);
    box(c, 4, 3, w - 8, h - 6, 6, null, '#d3fbff', 3);
    for (let x = 20; x < w; x += 70) sparkle(c, x, h * 0.43, Math.min(h * 0.38, 16));
  } else if (kind === 'fragile' || t.material === 'crate' || t.gate) {
    const rows = Math.max(1, Math.round(h / 66));
    for (let i = 0; i < rows; i++) {
      const top = i * h / rows;
      box(c, 0, top, w, h / rows, 8, kind === 'fragile' ? '#ffb540' : '#8298bf', ink, 3);
      box(c, 5, top + 5, w - 10, h / rows - 10, 5, null, '#fff8cb', 2);
      star(c, w / 2, top + h / rows / 2, Math.min(w, h / rows) * 0.33, cream, '#c0754c', 2);
    }
  } else if (t.material === 'vine') {
    for (let y = h - 10; y > 0; y -= 23) {
      path(c, '#65b449', '#29705b', 3, [0, y], [16, y - 25], [33, y - 11], [58, y - 24], [w, y]);
      oval(c, w / 2, y, w * 0.42, 11, '#84cc45', '#398059', 3, y % 2 ? 0.3 : -0.3);
    }
  } else if (t.material === 'stake') {
    box(c, 4, 0, w - 8, h, 7, '#cf7848', '#793f49', 4);
    oval(c, w / 2, 3, w / 2, 9, '#ffe29a', '#945642', 3);
    label(c, '↓', w / 2, h / 2, 38, cream);
  } else {
    box(c, 0, 0, w, h, 12, gradient(c, 0, h, th.rock, th.dirt), '#734453', 3);
    for (let dx = 32; dx < w - 21; dx += 64) {
      for (let dy = 60; dy < Math.min(h, 200) - 12; dy += 58) {
        const offset = (dy + 1) % 4 ? 0 : 26;
        local(c, dx + offset, dy, 1, PI / 4);
        box(c, -16, -16, 32, 32, 6, '#773e5724');
        box(c, -12, -13, 19, 20, 6, '#ffe59d30');
        c.restore();
      }
    }
    if (h >= 37) {
      for (let i = 18; i < w - 8; i += 36) oval(c, i, 23, 19, 15 + (i % 5), th.edge);
      box(c, -1, 0, w + 2, 31, 12, th.edge);
      box(c, -1, 0, w + 2, 23, 12, th.grass);
      box(c, 5, 1, w - 10, 6, 4, '#fff4a7a8');
      for (let i = 20; i < w - 12; i += 37) {
        oval(c, i, 15, 8, 2.8, '#ffffff5c', null, 0, -0.26);
        if (i % 6 === 1) {
          oval(c, i - 5, -4, 9, 4, th.edge, null, 0, 0.43);
          flower(c, i + 4, -9, 0.66, i % 12 === 1 ? '#fffadb' : '#ff8f96');
        }
      }
    }
  }
  c.restore();
}

function drawZone(c, z, t) {
  local(c, z.x, z.y);
  if (z.kind === 'wind') {
    box(c, 0, 0, z.w, z.h, 29, gradient(c, 0, z.h, '#ffffff00', '#7afaf466', '#43ebf28a'));
    for (let i = 0; i < 9; i++) {
      const x = 17 + (i * 86 % (z.w - 34)), y = (z.h - (i * 73 + t * 172) % z.h);
      path(c, null, '#eeffffbc', 5, [x - 10, y], [x, y - 12], [x + 10, y]);
      path(c, null, '#eeffff8c', 3, [x, y], [x, y + 25]);
    }
    local(c, z.w / 2, z.h - 45, 1, t * 4);
    for (const color of ['#fc7389', gold, '#99eb6a', '#7cefff', '#b58ade']) {
      c.rotate(TAU / 5);
      path(c, color, '#fff', 2, [0, 0], [-32, -31, -12, -58], [23, -28, 0, 0]);
    }
    oval(c, 0, 0, 11, 11, '#fff', ink, 3); c.restore();
  } else if (z.kind === 'spikes') {
    const n = Math.max(1, Math.round(z.w / 27));
    for (let i = 0; i < n; i++) {
      const x = i * z.w / n;
      path(c, '#ff6270', ink, 3, [x, z.h], [x + z.w / n / 2, 0], [x + z.w / n, z.h]);
      path(c, null, '#fff3e3', 3, [x + 8, z.h - 8], [x + z.w / n / 2, 12]);
    }
  } else {
    const lava = z.kind === 'magma';
    box(c, 0, 0, z.w, z.h, 0, gradient(c, 0, z.h, ...(lava ? ['#ffb23a', '#f2403e'] : ['#55d9fc', '#3576da'])));
    if (!z.frozenFor) for (let i = 0; i < z.w; i += 30) {
      oval(c, i + 14, Math.sin(t * 4 + i) * 4, 17, 7, lava ? '#ffed78' : '#ccf8ff');
    }
  }
  c.restore();
}

function puzzleArt(c, q, t) {
  if (!['fuse', 'torch', 'plate', 'rope', 'weight', 'crackedFloor'].includes(q.kind)) return;
  local(c, q.x, q.y);
  if (q.kind === 'torch' || q.kind === 'fuse') {
    box(c, q.w * 0.36, 29, 11, q.h - 29, 3, '#be794d', ink, 2);
    box(c, 0, 21, q.w, 19, 9, '#79658c', ink, 3);
    if (q.solved) {
      path(c, '#ff7841', '#c7464d', 3, [5, 19], [1, -10, 18, 0, 17, -26 - Math.sin(t * 7) * 6],
        [32, -8, 39, 11, 28, 19]);
      oval(c, 19, 10, 8, 13, '#ffef6b');
    } else label(c, '火', q.w / 2, 8, 20, '#ff753e', 'center', '#fff', 4);
  } else if (q.kind === 'plate') {
    box(c, 0, q.solved ? 6 : 0, q.w, q.solved ? 6 : q.h, 4, q.solved ? '#7cdb5b' : gold, ink, 3);
  } else if (q.kind === 'rope' && !q.solved) {
    path(c, null, '#7c4541', 9, [q.w / 2, -q.y], [q.w / 2, q.h]);
    c.setLineDash([7, 8]); path(c, null, '#ffc574', 5, [q.w / 2, -q.y], [q.w / 2, q.h]);
  } else if (q.kind === 'weight' && !q.solved) {
    box(c, 0, 0, q.w, q.h, 12, '#6d6085', ink, 4); label(c, '重', q.w / 2, q.h / 2, 27, cream);
  } else if (q.kind === 'crackedFloor' && !q.solved) {
    path(c, null, ink, 4, [68, 0], [83, 11], [72, 17], [96, 25]);
  }
  c.restore();
}

function drawCannon(c, cannon, loaded) {
  const { x, y, w, h, angle } = cannon;
  local(c, x + w / 2, y + h / 2);
  oval(c, 0, 23, 47, 19, '#ad5f65', ink, 4);
  c.rotate(angle);
  if (loaded) {
    c.setLineDash([8, 16]);
    path(c, null, '#fff', 7, [52, 0], [230, 0]);
    c.setLineDash([]);
    path(c, gold, ink, 3, [210, -18], [249, 0], [210, 18], [217, 0]);
  }
  box(c, -37, -34, 83, 68, 21, '#7460ae', ink, 4);
  box(c, -28, -28, 66, 10, 5, '#c4a0ed');
  box(c, 27, -42, 21, 84, 7, gold, ink, 4);
  star(c, -4, 0, 24, loaded ? pink : gold, cream, 3);
  c.restore();
  if (loaded) label(c, '空格 / J 发射', x + w / 2, y - 65, 21, ink, 'center', cream, 6);
}

function drawPortal(c, door, time) {
  local(c, door.x, door.y);
  if (door.completed) c.globalAlpha = 0.6;
  box(c, 0, 0, door.w, door.h + 14, [45, 45, 8, 8], gold, ink, 4);
  box(c, 9, 9, door.w - 18, door.h + 8, [37, 37, 6, 6], gradient(c, 5, door.h, '#6045bd', '#d391ff'), ink, 3);
  star(c, door.w / 2, 40, 23, gold, cream, 3, Math.sin(time * 3) * 0.16);
  label(c, door.completed ? '✓' : '↑ W', door.w / 2, 86, 23, '#fff');
  label(c, door.kind === 'trial' ? '隐藏试炼门' : '带着奖励返回', door.w / 2, -25, 20, ink, 'center', cream, 6);
  c.restore();
}
function halo(c, x, y, radius, t) {
  const pulse = (1 + Math.sin(t * 7)) / 2;
  const r = radius * (1.3 + 0.19 * pulse);
  const g = c.createRadialGradient(x, y, r * 0.2, x, y, r * 1.6);
  g.addColorStop(0, '#fff9ee'); g.addColorStop(0.5, '#ff3ea3bf'); g.addColorStop(1, '#ff279100');
  oval(c, x, y, r * 1.6, r * 1.6, g);
  oval(c, x, y, r, r, null, '#ff2793', 5);
  oval(c, x, y, r + 3, r + 3, null, '#ffefec', 2);
  for (let i = 0; i < 3; i++) {
    const angle = t * 1.85 + i * TAU / 3;
    sparkle(c, x + Math.cos(angle) * r, y + Math.sin(angle) * r, 7);
  }
}
function telegraph(c, marker) {
  const { x, y, w, h, progress, kind } = marker;
  const col = kind === 'pink' ? '#ff2699' : '#ff4949';
  box(c, x, y, w, h, 12, col + '38');
  c.save(); c.setLineDash([10, 9]);
  box(c, x, y, w, h, 12, null, col, 4); c.restore();
  box(c, x, y + h - 9, w * progress, 9, 4, col);
  if (kind === 'pink') star(c, x + w / 2, y + h / 2, 23, col, '#fff', 3);
  else label(c, '!', x + w / 2, y + 46, 60, col, 'center', '#fff', 7);
}

export function formatTime(seconds) {
  const n = Math.max(0, Math.floor(seconds));
  return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
}
function heart(c, x, y, size, filled) {
  local(c, x, y, size / 32);
  path(c, filled ? '#ff5581' : '#e4d9dd', filled ? '#c53363' : '#beb2c5', 2,
    [0, 14], [-8, 9, -17, 2, -15, -7], [-14, -15, -5, -17, 0, -10],
    [6, -17, 14, -14, 15, -7], [18, 2, 7, 10, 0, 14]);
  if (filled) oval(c, -8, -8, 3.7, 2.1, '#ffdfdf', null, 0, -0.6);
  c.restore();
}
function hud(c, world) {
  const p = world.player, stats = world.stageStats;
  function panel(x, y, w, h, r = 22) {
    box(c, x, y + 4, w, h, r, '#49365938');
    box(c, x, y, w, h, r, '#fffbebf7', '#633d6d', 3);
  }
  panel(23, 22, 285, 90, 26);
  for (let i = 0; i < p.maxHearts; i++) heart(c, 55 + i * 36, 50, 31, i < p.hp);
  label(c, '噗噗气', 43, 87, 19, '#605581', 'left');
  for (let i = 0; i < p.maxAirPuffs; i++) {
    const x = 127 + i * 32;
    oval(c, x, 87, 11, 11, i < p.airPuffsLeft ? '#6ddeff' : '#edeaf4', '#5186bf', 2);
    oval(c, x - 3, 82, 3, 2, '#fff', null, 0, -0.44);
  }
  panel(323, 22, 207, 61, 25);
  const type = p.ability, evolved = p.tiers[type] === 2;
  const name = p.mouthfulType ? (p.mouthfulType === 'super_pink_star' ? '超级粉星' : '含住啦！') :
    evolved ? EVOLUTIONS[type] : ABILITY_NAMES[type];
  star(c, 355, 52, 19, tint[p.mouthfulType ?? type] ?? gold, '#97547d', 2.6);
  label(c, name, 382, 52, 21, ink, 'left');
  if (type !== 'neutral' && !p.mouthfulType) {
    box(c, 486, 61, 45, 26, 12, pink, '#fff', 2);
    label(c, evolved ? 'Ⅱ' : 'Ⅰ', 509, 74, 17, '#fff');
  }
  panel(545, 22, 144, 61, 25);
  for (let i = 0; i < 3; i++) star(c, 576 + i * 41, 52, 19,
    i < stats.dreamStars ? gold : '#ece3db', i < stats.dreamStars ? '#d47c2f' : '#bcadbf', 2.5);
  panel(706, 22, 238, 61, 25);
  for (const [x, key, n] of [[720, 'coin', stats.coins], [833, 'prop_gacha_capsule', stats.capsules]]) {
    local(c, x, 34, 0.38); prop(c, key); c.restore();
    label(c, '× ' + n, x + 43, 53, 21, ink, 'left');
  }
  panel(960, 22, 179, 61, 25);
  oval(c, 996, 54, 16, 16, '#b9eaff', '#45749e', 3);
  box(c, 990, 31, 12, 6, 2, '#45749e');
  path(c, null, '#45749e', 3, [996, 44], [996, 54], [1003, 57]);
  label(c, formatTime(stats.time), 1024, 53, 26, ink, 'left');
  if (world.trial) {
    panel(460, 642, 360, 53);
    label(c, '隐藏试炼  ·  大梦之星 + 进化卷轴', 640, 669, 20);
  }
  if (world.boss) {
    const b = world.boss.body;
    panel(202, 619, 876, 80, 24);
    label(c, b.name, 233, 645, 23, ink, 'left');
    label(c, b.stunned ? '晕眩！' : '阶段 ' + b.phase + ' / ' + b.phaseCount, 1047, 646, 20, '#c4396a', 'right');
    box(c, 232, 666, 816, 17, 9, '#dccddd');
    if (b.hp > 0) box(c, 232, 666, 816 * b.hp / b.maxHp, 17, 9, gradient(c, 666, 17, '#ff9092', '#fe4178'));
    for (let i = 1; i < b.phaseCount; i++) box(c, 230 + 816 * i / b.phaseCount, 664, 5, 21, 2, ink);
    box(c, 606, 640, 148, 9, 4, '#ecdbe0');
    if (b.stagger) box(c, 606, 640, 148 * clamp(b.stagger / 8, 0, 1), 9, 4, '#f9b04e');
    label(c, '破防', 590, 645, 17, ink, 'right');
  }
}

function prep(canvas) {
  const c = canvas.getContext('2d');
  c.lineJoin = c.lineCap = 'round';
  return c;
}
const cardKeys = {
  card_kirby_classic: 'kirby_normal', card_flame_dragon: 'kirby_flame',
  card_star_sword: 'kirby_sword', card_frost_crown: 'kirby_ice', card_titan_hammer: 'kirby_hammer',
  card_boss_tree: 'boss_tree_p1', card_boss_penguin: 'boss_penguin', card_boss_king: 'boss_king_p3',
};

export class Renderer {
  constructor(canvas, assets = new AssetLoader()) {
    this.canvas = canvas;
    this.c = prep(canvas);
    this.assets = assets;
  }

  title(time) { titleArt(this.c, time, this.assets); }

  thumbnail(canvas, stage) {
    const c = prep(canvas);
    c.save(); c.scale(canvas.width / W, canvas.height / H);
    const image = this.assets.get(stage.bgKey);
    if (image) cover(c, image, 0.5);
    else scenery(c, stage.number - 1, 0, 0, false, true);
    c.restore();
  }

  portrait(canvas, key) {
    const c = prep(canvas), { width, height } = canvas;
    c.clearRect(0, 0, width, height);
    const spriteKey = this.assets.get(key) ? key : (cardKeys[key] ?? key);
    // Vector tails, ears and carried gear extend beyond the normalized actor frame.
    const full = this.assets.get(spriteKey);
    const foxArt = spriteKey.startsWith('kirby_');
    const scale = full ? 1 : foxArt ? 0.69 : spriteKey.startsWith('enemy_') ? 0.75 : 0.91;
    const offset = (1 - scale) / 2;
    this.drawSprite(c, spriteKey, {
      x: width * (offset + (!full && foxArt ? 0.042 : 0)), y: height * (1 - scale) * 0.63,
      w: width * scale, h: height * scale,
    }, { anchor: 'center' });
  }

  // The visual box can exceed the collision box. Its anchor stays attached during squash.
  drawSprite(c, key, rect, options = {}) {
    const { x, y, w, h } = rect;
    const { time = 0, facing = 1, scaleX = 1, scaleY = 1, hitFlash = 0 } = options;
    const grounded = options.anchor === 'bottom-center';
    c.save();
    c.translate(x + w / 2, y + (grounded ? h : h / 2));
    c.scale((facing < 0 ? -1 : 1) * scaleX, scaleY);
    if (hitFlash > 0) c.filter = 'brightness(0) invert(1)';
    const image = this.assets.get(key);
    if (image) {
      const fit = Math.min(w / image.naturalWidth, h / image.naturalHeight);
      const iw = image.naturalWidth * fit, ih = image.naturalHeight * fit;
      c.drawImage(image, -iw / 2, grounded ? -ih : -ih / 2, iw, ih);
    } else {
      const size = Math.min(w, h);
      c.scale(size / 100, size / 100);
      c.translate(-50, grounded ? -100 : -50);
      if (key?.startsWith('kirby_')) {
        fox(c, options.state ?? key.slice(6), time);
        accessory(c, options.ability ?? key.slice(6));
      } else if (key?.startsWith('enemy_')) creature(c, key, time);
      else if (key?.startsWith('boss_')) bossArt(c, key, time);
      else prop(c, key);
    }
    c.restore();
  }

  actor(c, a, time, alpha, size) {
    const x = a.x + ((a.prevX ?? a.x) - a.x) * (1 - alpha);
    const y = a.y + ((a.prevY ?? a.y) - a.y) * (1 - alpha);
    const cx = x + a.w / 2, cy = y + a.h / 2, foot = y + a.h;
    const w = a.artW ?? size, h = a.artH ?? size;
    if (a.onGround && !a.bubble) oval(c, cx, foot + 2, a.w * 0.62, 5, '#552d5840');
    c.save();
    if (a.invulnerable && !a.bubble && !a.hitFlash && Math.floor(time * 15) % 2) c.globalAlpha = 0.61;
    if (a.inhaling && a.intake) {
      for (let i = 0; i < 11; i++) {
        const distance = ((i * 0.47 + 1 - time * 2.9 % 1) % 1);
        const sx = cx + a.facing * (distance * 155 + 20);
        const sy = cy + Math.sin(i * 9) * 56 * distance;
        path(c, null, '#fffdeecc', 4, [sx, sy], [sx + a.facing * 24, sy + Math.sin(i * 9) * 7]);
      }
    }
    if (a.mouthfulType === 'super_pink_star') halo(c, cx, cy, 35, time);
    this.drawSprite(c, a.spriteKey, { x: cx - w / 2, y: a.anchor === 'center' ? cy - h / 2 : foot - h, w, h },
      { anchor: 'bottom-center', ...a, time });
    if (a.frozen) {
      box(c, x - 7, y - 10, a.w + 14, a.h + 10, 11, '#8de9ffe0', '#428abc', 3);
      box(c, x - 3, y - 6, a.w + 6, a.h + 2, 8, null, '#d9faff', 2);
      sparkle(c, cx - 7, cy - 8, 11);
    }
    if (a.bubble) {
      oval(c, cx, cy - 9, 53, 55, '#ff93c844', '#f65ba4', 5);
      oval(c, cx, cy - 9, 49, 51, null, '#fff1fa', 2);
      oval(c, cx - 24, cy - 44, 14, 6, '#fff', null, 0, -0.51);
      sparkle(c, cx + 34, cy + 17, 9);
    }
    if (a.stunned) for (let i = 0; i < 3; i++) {
      star(c, cx + Math.sin(time * 5 + i * 2) * 59, y - 27 + Math.cos(time * 5 + i * 2) * 10, 15, gold, ink);
    }
    c.restore();
  }

  attack(c, a, time, alpha) {
    const x = a.x + ((a.prevX ?? a.x) - a.x) * (1 - alpha);
    const y = a.y + ((a.prevY ?? a.y) - a.y) * (1 - alpha);
    const { w, h } = a;
    const color = tint[a.tag] ?? pink;
    if (a.isPinkParry || a.tag === 'super_pink_star') halo(c, x + w / 2, y + h / 2, w / 2, time);
    if (a.isPinkParry || a.spriteKey || a.tag === 'super_pink_star') {
      this.drawSprite(c, a.spriteKey ?? 'prop_pink_parry_star', { x, y, w, h }, { ...a, anchor: 'center', time });
    } else if (a.kind === 'melee' && a.team === 'hostile') {
      box(c, x, y, w, h, 17, gradient(c, y, h, '#ff528d6e', '#ff8338', '#ffda44'), '#fff1b7', 6);
      for (let i = 0; i < 5; i++) sparkle(c, x + w / 2, y + h * (i + 0.5) / 5, 23);
    } else if (a.kind === 'melee') {
      local(c, x + w / 2, y + h / 2); c.scale(a.facing ?? 1, 1);
      path(c, color + 'b3', '#fffef2', 4, [-w / 2, -h / 2], [w * 0.87, -h * 0.41, w * 0.82, h / 2, -w / 2, h / 2],
        [w * 0.36, h / 3, w * 0.34, -h / 3, -w / 2, -h / 2]);
      c.restore();
    } else {
      local(c, x + w / 2, y + h / 2, 1, time * 5);
      star(c, 0, 0, w / 2, color, a.team === 'hostile' ? ink : '#fffce8', 3, 0, 7);
      oval(c, 0, 0, w / 5, h / 5, '#fff7c6'); c.restore();
    }
  }

  render(world) {
    const c = this.c, r = world.level;
    if (!r) return;
    const { time } = world.stageStats;
    const alpha = world.clock.hold || world.mode !== 'playing' ? 1 : clamp(world.clock.remainder / DT, 0, 1);
    const camera = world.camera.sample(alpha);
    const image = this.assets.get(r.bgKey);
    const theme = world.stage.number - 1;
    if (image) cover(c, image, camera.x / Math.max(1, r.width - W));
    else scenery(c, theme, time, camera.x);
    c.save();
    c.translate(-camera.x, -camera.y);
    const visible = b => b.x + (b.w ?? 0) > camera.x - 190 && b.x < camera.x + W + 190;
    for (const z of r.zones) if (visible(z)) drawZone(c, z, time);
    for (const t of r.platforms) if (visible(t)) drawTile(c, t, themes[theme], time, alpha);
    for (const door of r.portals) if (visible(door)) drawPortal(c, door, time);
    for (const q of r.puzzles) if (visible(q)) puzzleArt(c, q, time);
    for (const sign of r.signs) if (visible(sign) && !world.boss) {
      c.font = '900 19px ' + font;
      const w = c.measureText(sign.text).width + 34;
      box(c, sign.x - w / 2, sign.y - 20, w, 40, 19, '#fff9def2', '#aa6d62', 2.3);
      label(c, sign.text, sign.x, sign.y, 19);
    }
    const props = { coin: 'coin', dreamStar: 'prop_dream_star', capsule: 'prop_gacha_capsule', tomato: 'prop_maxim_tomato' };
    for (const item of r.collectibles) if (!item.taken && visible(item)) {
      const y = item.y + 4 * Math.sin(time * 3.2 + item.x * 0.01);
      if (item.kind === 'dreamStar') {
        const x = item.x + item.w / 2, cy = y + item.h / 2;
        oval(c, x, cy, 43, 43, '#ffec9285', '#fffbd8', 2);
        sparkle(c, x - 37, cy - 18, 7); sparkle(c, x + 37, cy + 10, 9);
      }
      this.drawSprite(c, item.spriteKey ?? props[item.kind], { ...item, y }, {
        scaleX: item.kind === 'coin' ? 0.8 + 0.2 * Math.sin(time * 4 + item.x) : 1,
      });
    }
    for (const a of r.traps) if (!a.dead && visible(a)) this.attack(c, a, time, alpha);
    for (const e of r.enemies) if (!e.dead && visible(e)) this.actor(c, e, time, alpha, 65);
    for (const cannon of r.cannons) if (visible(cannon)) drawCannon(c, cannon, world.player.cannonId === cannon.id);
    if (world.boss) {
      for (const m of world.boss.telegraphs) telegraph(c, m);
      this.actor(c, world.boss.body, time, alpha, 226);
    }
    if (!world.player.cannonId) this.actor(c, world.player, time, alpha, 79);
    for (const a of world.attacks) if (!a.dead && visible(a)) this.attack(c, a, time, alpha);
    for (const p of world.particles.items) {
      c.globalAlpha = p.ttl / p.life;
      if (p.star) star(c, p.x, p.y, p.size * 1.8, p.color, '#fff', 1.2, time * 7);
      else oval(c, p.x, p.y, p.size, p.size, p.color);
    }
    c.restore();
    hud(c, world);
  }
}
