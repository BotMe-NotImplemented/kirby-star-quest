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

function starPuff(c, pose, time, kind) {
  const line = '#3a1424';
  const stride = pose === 'run' ? Math.sin(time * 21) * 4 : 0;
  const lifted = ['jump', 'puff', 'launch'].includes(pose);
  const puff = pose === 'puff', inhale = pose === 'inhale';
  const rx = pose === 'mouthful' ? 40 : puff ? 38 : 34;
  const skin = c.createRadialGradient(37, 35, 2, 40, 42, 51);
  skin.addColorStop(0, '#ffd0e4');
  skin.addColorStop(0.66, '#ff94be');
  skin.addColorStop(0.92, '#e65c92');
  skin.addColorStop(1, '#ffb5d2');

  for (const side of [-1, 1]) {
    local(c, 50 + side * (puff ? 15 : 21 + stride), lifted ? 85 : 89,
      puff ? 0.8 : 1, side * (lifted ? 0.55 : -0.22));
    oval(c, 0, 0, 17, 9.5, gradient(c, -10, 20, '#ff5363', '#e81c38', '#9e0b22'), line, 1.7);
    oval(c, side * 7, -5, 4, 1.6, '#ff8293');
    c.restore();
  }
  const handY = lifted ? 42 : 54;
  const hand = y => gradient(c, y - 9, 19, '#ffd0e4', '#ff94be', '#e65c92');
  oval(c, 83, handY, 12, 8, hand(handY), line, 1.7, -0.7);
  oval(c, 50, 54, rx, puff ? 38 : 34, skin, line, 1.8);
  kirbyGear(c, kind);
  local(c, 17, handY, 1, lifted ? 0.85 : 0.32);
  c.beginPath();
  c.moveTo(9, -8);
  c.bezierCurveTo(-19, -16, -19, 16, 9, 8);
  paint(c, hand(0), line, 1.7);
  c.restore();

  const eyeY = inhale ? 42 : 49;
  const blue = gradient(c, eyeY + 2, 6, '#1238b8', '#2e86ff', '#70c4ff');
  for (const x of [54, 68]) {
    const r = x === 54 ? 4 : 3.1;
    oval(c, x, eyeY, r, 9.3, '#140b1a');
    oval(c, x, eyeY + 4.8, r * 0.74, 3.3, blue);
    oval(c, x, eyeY - 4, r * 0.56, 3.8, '#fff');
  }
  oval(c, 45, eyeY + 9, 5.5, 2.6, '#ff4a82');
  oval(c, 75, eyeY + 8, 4.1, 2.4, '#ff4a82');
  if (inhale) {
    oval(c, 65, 66, 13, 14, '#74102e', line, 1.5);
    oval(c, 65, 75, 8, 3.5, '#ff6d96');
  } else if (puff || pose === 'mouthful') {
    path(c, null, line, 1.5, [56, 61], [58, 65, 61, 61], [64, 65, 66, 61]);
  } else {
    path(c, '#74102e', line, 1.2, [55, 61], [61, 63, 67, 61], [65, 74, 57, 74, 55, 61]);
    oval(c, 61, 67.5, 3.5, 2, '#ff86a2');
  }
}

function heldItem(c, kind, x, y, turn, scale = 1) {
  local(c, x, y, scale, turn);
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

function kirbyGear(c, kind) {
  const line = '#3a1424';
  if (kind === 'hammer') {
    path(c, '#fff', line, 1.6, [19, 38], [42, 14, 75, 29], [80, 38], [50, 24, 17, 46]);
    for (let x = 28; x < 76; x += 10) {
      const y = 26 + (x - 55) ** 2 / 100;
      path(c, null, '#2475da', 4, [x, y], [x + 4, y + 5]);
    }
    heldItem(c, kind, 21, 52, -0.32, 0.88);
    return;
  }
  if (kind === 'sword') {
    path(c, '#12ac61', line, 1.8, [4, 35], [7, 3, 52, -4, 72, 27], [23, 38], [17, 24, 4, 35]);
    heldItem(c, kind, 87, 63, 0.34, 0.9);
  } else if (kind === 'flame') {
    local(c, 0, 9);
    accessory(c, kind);
    c.restore();
  } else if (kind === 'ice') {
    for (let i = -2; i <= 2; i++) {
      local(c, 50 + i * 10, 26 + i * i, 1, i * 0.23);
      path(c, gradient(c, -25, 25, '#fff', '#46eaff', '#3680f8'), ink, 1.5,
        [-5, 1], [-6, -14], [0, -29 + i * i * 2], [6, -14], [5, 1]);
      c.restore();
    }
  } else return;
  path(c, gold, line, 1.6, [20, 33], [43, 12, 74, 26], [79, 35], [49, 22, 17, 43]);
  if (kind === 'flame') oval(c, 58, 26, 5, 6, '#f32944', line, 1.5);
}

function accessory(c, kind) {
  const color = tint[kind];
  if (!color || kind === 'neutral') return;
  if (kind === 'sword' || kind === 'hammer') heldItem(c, kind, 80, 64, 0.49);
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
  label(c, '星 之 卡 比 ·', 0, -58, 26, '#fffbee', 'center', '#cc3964', 3);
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

function titleArt(renderer, t) {
  const { c, assets } = renderer;
  const banner = assets.get('bg_title');
  if (banner) cover(c, banner, 0.5);
  else {
    scenery(c, 0, t, 0, true);
    appleTree(c, 10, 626, 0.88);
  }

  const cast = [
    ['kirby_flame', 155, 374, 136, -0.16, 1],
    ['kirby_sword', 583, 346, 144, 0.13, -1],
    ['kirby_ice', 178, 535, 130, -0.09, 1],
    ['kirby_hammer', 552, 535, 144, 0.15, -1],
    ['kirby_normal', 364, 456, 292, -0.075, 1],
  ];
  for (const [i, [key, x, y, size, tilt, facing]] of cast.entries()) {
    const beat = t * 2.6 + i;
    local(c, x, y + Math.sin(beat) * 9, 1, tilt + Math.cos(beat) * 0.025);
    renderer.drawSprite(c, key, { x: -size / 2, y: -size / 2, w: size, h: size },
      { anchor: 'center', state: 'jump', time: t, facing });
    c.restore();
  }

  for (const [i, [x, y, size]] of [[84, 454, 13], [239, 315, 12], [469, 331, 16],
    [641, 430, 16], [258, 572, 14], [472, 592, 12], [617, 605, 9]].entries()) {
    sparkle(c, x, y + Math.sin(t * 2 + i) * 6, size + Math.cos(t * 3 + i) * 3);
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
      const x = 17 + (i * 86 % Math.max(1, z.w - 34)), y = (z.h - (i * 73 + t * 172) % z.h);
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
  if (loaded) label(c, 'K / 空格 / J 发射', x + w / 2, y - 65, 21, ink, 'center', cream, 6);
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
    const hint = world.boss.puzzleHint;
    if (typeof hint === 'string' && hint.trim()) {
      const text = hint.trim().startsWith('💡') ? hint.trim() : '💡 ' + hint.trim();
      c.font = '900 19px ' + font;
      const bw = clamp(c.measureText(text).width + 46, 340, 1020);
      const bx = (W - bw) / 2;
      box(c, bx, 569, bw, 42, 21, '#49365938');
      box(c, bx, 565, bw, 42, 21, '#fff7d6f7', '#7b4366', 3);
      box(c, bx + 5, 570, bw - 10, 32, 16, null, '#ffd863', 1.8);
      label(c, text, W / 2, 586, 19, '#553358');
    }
    panel(202, 619, 876, 80, 24);
    label(c, b.name, 233, 645, 23, ink, 'left');
    const statusText = b.stunned ? '晕眩！' : b.shielded
      ? (b.shieldLabel || '护盾守护 · 破解机关') : '阶段 ' + b.phase + ' / ' + b.phaseCount;
    label(c, statusText, 1047, 646, 20, b.shielded ? '#2979b8' : '#c4396a', 'right');
    box(c, 232, 666, 816, 17, 9, '#dccddd');
    if (b.hp > 0) {
      const barColors = b.shielded ? ['#8ee8ff', '#45a5eb'] : ['#ff9092', '#fe4178'];
      box(c, 232, 666, 816 * b.hp / b.maxHp, 17, 9, gradient(c, 666, 17, ...barColors));
    }
    for (let i = 1; i < b.phaseCount; i++) box(c, 230 + 816 * i / b.phaseCount, 664, 5, 21, 2, ink);
    box(c, 606, 640, 148, 9, 4, '#ecdbe0');
    if (b.stagger) box(c, 606, 640, 148 * clamp(b.stagger / 8, 0, 1), 9, 4, '#f9b04e');
    label(c, '破防', 590, 645, 17, ink, 'right');
  }
}

const STAR_PALETTE = {
  flame: { core: '#ff6433', glow: '#ff8a477a', badge: '烈焰' },
  sword: { core: '#27cf95', glow: '#4ce8b47a', badge: '宝剑' },
  ice: { core: '#3ec4ff', glow: '#6adeff7a', badge: '寒冰' },
  hammer: { core: '#ffa426', glow: '#ffc2477a', badge: '巨锤' },
};

function drawAbilityStar(c, item, time, alpha) {
  const x = item.x + ((item.prevX ?? item.x) - item.x) * (1 - alpha);
  const y = item.y + ((item.prevY ?? item.y) - item.y) * (1 - alpha);
  const cx = x + item.w / 2;
  const cy = y + item.h / 2 + Math.sin(time * 6 + item.x * 0.03) * 2.5;
  const pal = STAR_PALETTE[item.ability] ?? STAR_PALETTE.flame;
  const pulse = 1 + 0.08 * Math.sin(time * 7);
  c.save();
  if (item.ttl < 3 && Math.floor(time * 10) % 2 === 0) c.globalAlpha = 0.42;
  oval(c, cx, cy, 28 * pulse, 28 * pulse, pal.glow);
  oval(c, cx, cy, 22 * pulse, 22 * pulse, '#fff9e2cf', '#f0a934', 2.6);
  star(c, cx, cy, 19 * pulse, '#ffe570', '#cf7328', 2, time * 1.6);
  oval(c, cx, cy, 12.5, 12.5, pal.core, '#fffef4', 2);
  if (item.ability === 'flame') {
    path(c, '#fff48f', null, 0, [cx - 5, cy + 5], [cx - 2, cy - 7], [cx + 1, cy - 1], [cx + 4, cy - 8], [cx + 6, cy + 5]);
  } else if (item.ability === 'sword') {
    path(c, '#ffffff', ink, 1.3, [cx - 2.4, cy + 3], [cx - 2.4, cy - 6], [cx, cy - 9], [cx + 2.4, cy - 6], [cx + 2.4, cy + 3]);
    box(c, cx - 6, cy + 2, 12, 3, 1.5, gold, ink, 1.1);
  } else if (item.ability === 'ice') {
    star(c, cx, cy, 7.5, '#ffffff', '#2677b8', 1.2, time * 0.8, 4);
  } else {
    box(c, cx - 1.6, cy - 1, 3.2, 9, 1, '#fff3cf', ink, 1.1);
    box(c, cx - 7, cy - 7, 14, 7.2, 2, '#ffe885', ink, 1.3);
  }
  oval(c, cx - 9, cy - 11, 5.4, 2.5, '#ffffffd8', null, 0, -0.55);
  sparkle(c, cx + Math.cos(time * 3) * 23, cy + Math.sin(time * 3) * 23, 5.5);
  label(c, pal.badge, cx, cy - 30, 14, ink, 'center', cream, 4);
  c.restore();
}

function drawBossShield(c, b, time, alpha) {
  if (!b?.shielded) return;
  const x = b.x + ((b.prevX ?? b.x) - b.x) * (1 - alpha);
  const y = b.y + ((b.prevY ?? b.y) - b.y) * (1 - alpha);
  const cx = x + b.w / 2, cy = y + b.h / 2;
  const rx = Math.max(70, b.w * 0.72) + Math.sin(time * 5) * 4;
  const ry = Math.max(70, b.h * 0.68) + Math.cos(time * 5) * 4;
  c.save();
  const g = c.createRadialGradient(cx, cy, Math.min(rx, ry) * 0.25, cx, cy, Math.max(rx, ry));
  g.addColorStop(0, '#ffffff08');
  g.addColorStop(0.68, '#7ae7ff3b');
  g.addColorStop(1, '#ff7AD975');
  oval(c, cx, cy, rx, ry, g, '#8cf0ff', 4);
  c.setLineDash([12, 9]);
  oval(c, cx, cy, rx + 7, ry + 7, null, '#ffe77a', 2.6);
  c.setLineDash([]);
  for (let i = 0; i < 4; i++) {
    const a = time * 1.9 + i * PI / 2;
    sparkle(c, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 8, '#fff9d6');
  }
  if (b.shieldLabel) label(c, b.shieldLabel, cx, cy - ry - 16, 17, '#27689e', 'center', cream, 5);
  c.restore();
}

function drawBossMechanism(c, mech, time, loaded = false) {
  if (!mech || (mech.active === false && !mech.lit)) return;
  const { x, y, w, h, kind } = mech;
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return;
  const cx = x + w / 2, cy = y + h / 2;
  const pulse = 1 + 0.1 * Math.sin(time * 7);
  c.save();
  if (kind === 'mouth') {
    const r = Math.min(w, h) * 0.48 * pulse;
    oval(c, cx, cy, r * 1.25, r * 1.25, '#ff4da238', '#ffd94a', 3.5);
    oval(c, cx, cy, r * 0.88, r * 0.88, '#ff2e9326', '#ff4da2', 3);
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2 + Math.sin(time * 3) * 0.12;
      const dist = r * (1.28 - (time * 1.9 % 0.45));
      local(c, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 1, a + PI);
      path(c, gold, ink, 1.8, [8, 0], [-5, -6], [-2, 0], [-5, 6]);
      c.restore();
    }
  } else if (kind === 'hat') {
    const gleam = Number.isFinite(mech.gleam) ? mech.gleam : 0;
    if (gleam > 0) oval(c, cx, cy, w * 0.68 * pulse, h * 0.68 * pulse, '#ffe87566');
    box(c, x - w * 0.12, y + h * 0.72, w * 1.24, h * 0.24, 8, '#372a5c', ink, 3);
    box(c, x + w * 0.08, y + h * 0.12, w * 0.84, h * 0.66, [12, 12, 4, 4], '#4b3b78', ink, 3);
    box(c, x + w * 0.09, y + h * 0.54, w * 0.82, h * 0.16, 4, '#eb4c89', ink, 2);
    star(c, cx, y + h * 0.62, Math.min(w, h) * 0.14, gold, ink, 1.6);
    if (gleam > 0) {
      local(c, cx, y + 4, 1, Math.sin(time * 9) * 0.22);
      box(c, -3, -16, 6, 18, 2, gold, ink, 2);
      oval(c, -8, -20, 7, 5, null, gold, 3);
      oval(c, 8, -20, 7, 5, null, gold, 3);
      c.restore();
      sparkle(c, cx - w * 0.36, y + 6, 9, '#fff7b2');
      sparkle(c, cx + w * 0.38, y + 12, 11, '#ffe45e');
    }
  } else if (kind === 'switch') {
    const lit = !!mech.lit;
    if (lit) {
      path(c, gradient(c, y - 190, 190 + h, '#ffe97505', '#ffe46b88'), null, 0,
        [cx - w * 0.95, y - 190], [cx + w * 0.95, y - 190], [cx + w * 0.38, y + h * 0.5], [cx - w * 0.38, y + h * 0.5]);
    }
    box(c, x + w * 0.14, y + h * 0.68, w * 0.72, h * 0.28, 7, '#6b5a8e', ink, 2.6);
    const r = Math.min(w, h) * 0.36 * (lit ? pulse : 1);
    oval(c, cx, cy - 2, r * 1.35, r * 1.35, lit ? '#ffe66d66' : '#73e5ff38');
    oval(c, cx, cy - 2, r, r, lit ? '#ffd94a' : '#74e6ff', ink, 2.8);
    star(c, cx, cy - 2, r * 0.58, '#fffef0', lit ? '#d47a2a' : '#2f7ab8', 1.5, time * (lit ? 3 : 0.7));
  } else if (kind === 'cannon') {
    const angle = Number.isFinite(mech.aimAngle) ? mech.aimAngle : -PI / 3;
    const aimColor = mech.lit ? '#72f5b4' : '#ffe46b';
    local(c, cx, cy);
    if (mech.lit) oval(c, 0, 0, w * 0.72 * pulse, h * 0.72 * pulse, '#72f5b445');
    oval(c, 0, h * 0.3, w * 0.46, h * 0.2, '#8b4e5e', ink, 3.5);
    c.save();
    c.rotate(angle);
    c.setLineDash([8, 11]);
    path(c, null, aimColor, 4.5, [42, 0], [215, 0]);
    c.setLineDash([]);
    path(c, mech.lit ? '#72f5b4' : gold, ink, 2.4, [198, -12], [228, 0], [198, 12], [204, 0]);
    box(c, -30, -24, 72, 48, 15, '#d68938', ink, 3.5);
    box(c, -22, -18, 54, 8, 4, '#ffd778');
    box(c, 26, -30, 18, 60, 6, gold, ink, 3.2);
    star(c, -2, 0, 17, loaded ? pink : '#fff4b8', ink, 2.2);
    c.restore();
    oval(c, 0, h * 0.22, 16, 16, '#ffb84d', ink, 3);
    c.restore();
  } else if (kind === 'hatch') {
    const r = Math.min(w, h) * 0.46 * pulse;
    oval(c, cx, cy, r * 1.22, r * 1.22, '#ff4d8838', '#ffd94a', 3);
    c.setLineDash([7, 6]);
    oval(c, cx, cy, r * 0.85, r * 0.85, null, '#ff5995', 2.6);
    c.setLineDash([]);
    path(c, null, '#fff8dc', 2.4, [cx - r * 1.3, cy], [cx - r * 0.45, cy]);
    path(c, null, '#fff8dc', 2.4, [cx + r * 0.45, cy], [cx + r * 1.3, cy]);
    path(c, null, '#fff8dc', 2.4, [cx, cy - r * 1.3], [cx, cy - r * 0.45]);
    path(c, null, '#fff8dc', 2.4, [cx, cy + r * 0.45], [cx, cy + r * 1.3]);
    oval(c, cx, cy, r * 0.36, r * 0.36, '#ff4b8b', '#fff6cf', 2);
  } else if (kind === 'orb') {
    const lit = !!mech.lit;
    const r = Math.min(w, h) * 0.42 * (lit ? pulse : 1);
    oval(c, cx, cy, r * 1.45, r * 1.45, lit ? '#ffe66b75' : '#8c63eb42');
    oval(c, cx, cy, r, r, lit ? '#ffd94a' : '#6544b0', lit ? '#fff8d4' : '#cbb5ff', 3);
    star(c, cx, cy, r * 0.68, lit ? '#fffdf0' : '#c7b0ff', ink, 1.8, time * (lit ? 3.4 : -0.9));
    if (lit) {
      for (let i = 0; i < 4; i++) {
        const a = time * 2.6 + i * PI / 2;
        sparkle(c, cx + Math.cos(a) * r * 1.28, cy + Math.sin(a) * r * 1.28, 6.5, '#fff9cc');
      }
    }
  }
  if (mech.label) label(c, mech.label, cx, y - 16, 17, ink, 'center', cream, 5);
  c.restore();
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

  title(time) { titleArt(this, time); }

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
    // Leave room for fallback hats and carried gear.
    const full = this.assets.get(spriteKey);
    const scale = full ? 1 : spriteKey.startsWith('kirby_') || spriteKey.startsWith('enemy_') ? 0.75 : 0.91;
    const offset = (1 - scale) / 2;
    this.drawSprite(c, spriteKey, {
      x: width * offset, y: height * offset,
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
      let footPad = 0;
      if (grounded && image.naturalWidth === image.naturalHeight) {
        if (image.naturalHeight === 384 && key?.startsWith('boss_')) footPad = 14 * fit;
        if (image.naturalHeight === 256 && (key?.startsWith('kirby_') || key?.startsWith('enemy_'))) {
          footPad = 12 * fit;
        }
      }
      c.drawImage(image, -iw / 2, grounded ? footPad - ih : -ih / 2, iw, ih);
    } else {
      const size = Math.min(w, h);
      c.scale(size / 100, size / 100);
      c.translate(-50, grounded ? -100 : -50);
      if (key?.startsWith('kirby_')) {
        starPuff(c, options.state ?? key.slice(6), time, key.slice(6));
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
    const cx = x + w / 2, cy = y + h / 2;
    const color = tint[a.tag] ?? pink;
    if (a.isPinkParry || a.tag === 'super_pink_star') halo(c, cx, cy, w / 2, time);
    if (a.isPinkParry || a.spriteKey || a.tag === 'super_pink_star') {
      this.drawSprite(c, a.spriteKey ?? 'prop_pink_parry_star', { x, y, w, h }, { ...a, anchor: 'center', time });
    } else if (a.move === 'air_puff') {
      oval(c, cx, cy, w * 0.46, h * 0.44, '#e6fbffd8', '#62b8e8', 2.8);
      oval(c, cx - w * 0.1, cy - h * 0.12, w * 0.18, h * 0.14, '#ffffff');
    } else if (a.move === 'sword_wheel' || a.move === 'spin_cleave') {
      local(c, cx, cy, 1, time * 16);
      oval(c, 0, 0, w * 0.47, h * 0.43, '#66e2ae38', '#fff8c2', 4.5);
      oval(c, 0, 0, w * 0.39, h * 0.34, null, '#46d89c', 3.5);
      sparkle(c, w * 0.42, 0, 9, '#fff9c7');
      sparkle(c, -w * 0.42, 0, 9, '#fff9c7');
      c.restore();
    } else if (a.move === 'pogo_slash') {
      local(c, cx, cy);
      path(c, '#66e2aec4', '#fffef0', 3.8, [-w * 0.46, -h * 0.35],
        [-w * 0.35, h * 0.55, w * 0.35, h * 0.55, w * 0.46, -h * 0.35],
        [w * 0.2, h * 0.15, -w * 0.2, h * 0.15, -w * 0.46, -h * 0.35]);
      c.restore();
    } else if (a.move === 'ice_ring') {
      oval(c, cx, cy, w * 0.46, h * 0.45, '#8ceeff38', '#d9fbff', 3.5);
      for (let i = 0; i < 6; i++) {
        const ang = time * 6 + i * TAU / 6;
        star(c, cx + Math.cos(ang) * w * 0.4, cy + Math.sin(ang) * h * 0.38, 8, '#ffffff', '#3ca4e8', 1.5, ang, 4);
      }
    } else if (a.move === 'ice_lance') {
      local(c, cx, cy); c.scale(a.facing ?? 1, 1);
      path(c, '#8ceeffd9', '#ffffff', 3.2, [-w * 0.46, -h * 0.24], [w * 0.15, -h * 0.36],
        [w * 0.5, 0], [w * 0.15, h * 0.36], [-w * 0.46, h * 0.24]);
      c.restore();
    } else if (a.move === 'flame_dash' || a.move === 'flamethrower') {
      const dragon = w >= 45 && a.move === 'flamethrower' || w >= 110;
      oval(c, cx, cy, w * 0.48, h * 0.44, dragon ? '#5eeeffb8' : '#ff7b36c4', '#fff5b5', 3);
      oval(c, cx, cy, w * 0.28, h * 0.24, '#fff799');
    } else if (a.move === 'hammer_wheel' || a.move === 'grand_hammer') {
      const grand = a.move === 'grand_hammer';
      local(c, cx, cy, 1, grand ? 0 : time * 14);
      oval(c, 0, 0, w * 0.47, h * 0.45, grand ? '#ff6a3358' : '#ffb93845', '#fff2a6', 5);
      star(c, 0, 0, Math.min(w, h) * 0.28, grand ? '#ff7938' : gold, '#fff8dc', 2.4, time * 8);
      c.restore();
    } else if (a.kind === 'melee' && a.team === 'hostile') {
      box(c, x, y, w, h, 17, gradient(c, y, h, '#ff528d6e', '#ff8338', '#ffda44'), '#fff1b7', 6);
      for (let i = 0; i < 5; i++) sparkle(c, cx, y + h * (i + 0.5) / 5, 23);
    } else if (a.kind === 'melee') {
      local(c, cx, cy); c.scale(a.facing ?? 1, 1);
      path(c, color + 'b3', '#fffef2', 4, [-w / 2, -h / 2], [w * 0.87, -h * 0.41, w * 0.82, h / 2, -w / 2, h / 2],
        [w * 0.36, h / 3, w * 0.34, -h / 3, -w / 2, -h / 2]);
      c.restore();
    } else {
      local(c, cx, cy, 1, time * 5);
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
    for (const s of world.abilityStars ?? []) if (!s.dead && visible(s)) drawAbilityStar(c, s, time, alpha);
    for (const a of r.traps) if (!a.dead && visible(a)) this.attack(c, a, time, alpha);
    for (const e of r.enemies) if (!e.dead && visible(e)) this.actor(c, e, time, alpha, 65);
    for (const cannon of r.cannons) if (visible(cannon)) drawCannon(c, cannon, world.player.cannonId === cannon.id);
    if (world.boss) {
      for (const m of world.boss.telegraphs) telegraph(c, m);
      this.actor(c, world.boss.body, time, alpha, 226);
      drawBossShield(c, world.boss.body, time, alpha);
      for (const mech of world.boss.mechanisms ?? []) {
        drawBossMechanism(c, mech, time, world.player.cannonId === mech.id);
      }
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
