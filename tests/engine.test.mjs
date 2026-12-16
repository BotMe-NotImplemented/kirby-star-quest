import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createStaticServer } from '../server.mjs';
import { ASSET_MANIFEST } from '../src/config/assetManifest.js';
import { DT, RULES, VIEW, BOSS_IDS, ENEMY_TAGS } from '../src/config/constants.js';
import { AssetLoader } from '../src/engine/assetLoader.js';
import { GAMEPLAY_ACTIONS, Input, KEYMAP_STORAGE_KEY, formatKeyLabel, keyCodeFor } from '../src/engine/input.js';
import { Renderer, formatTime } from '../src/engine/renderer.js';
import {
  FixedStepper, beatState, bounce, createBody, enterCannon, launchCannon,
  moveBody, movePlayer, sweep, updatePlatforms, prepareRoom, expandTilemap,
} from '../src/engine/physics.js';
import { GameWorld } from '../src/game/GameWorld.js';
import { STAGES } from '../src/levels/index.js';
import { CARDS, createProgressionSystem, computeStageRank } from '../src/systems/index.js';

const times = (n, fn) => { for (let i = 0; i < n; i++) fn(i); };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' != ' + b);
const press = name => ({ held: { [name]: true }, pressed: { [name]: true } });
const floor = { id: 'ground', kind: 'solid', x: 0, y: 500, w: 720, h: 200 };
const makeRoom = (...tiles) => ({ width: 1280, height: 720, platforms: tiles, zones: [] });
const walker = (overrides = {}) => createBody({
  x: 80, y: 448, maxAirPuffs: 3, airPuffsLeft: 3, onGround: true, groundId: 'ground', ...overrides,
});

// Core fixtures depend on the room ABI, never on W2's campaign layout or patrol timing.
function fixtureRoom(id) {
  const stage = STAGES.find(s => s.id === id);
  const rect = (id, kind, x, y, w, h, extra = {}) => ({ id, kind, x, y, w, h, ...extra });
  const enemy = (id, kind, x) => createBody({ id, kind, x, y: 536, h: 48, w: 49,
    hp: 1, spriteKey: 'enemy_' + kind, copyTag: ENEMY_TAGS[kind] });
  const r = {
    id, width: 5360, height: 720, pitY: 754, time: 0, bgKey: stage.bgKey,
    spawn: { x: 125, y: 532 },
    arena: { x: 4080, y: 0, w: 1280, h: 720, triggerX: 4080,
      spawn: { x: 4170, y: 532 }, bossId: stage.bossId },
    platforms: [rect('shore', 'solid', 0, 584, 1140, 200),
      rect('bank', 'solid', 1760, 584, 2555, 200),
      rect('arena', 'solid', 4315, 584, 1045, 200, { arenaPart: true })],
    collectibles: ['coin', 'dreamStar', 'capsule', 'tomato'].map((kind, i) =>
      rect(kind, kind, 3360 + i * 80, 520, 42, 42, { spawn: { x: 2060, y: 532 } })),
    portals: [rect('gate', 'trial', 1830, 466, 94, 118, { trialId: 'bonus', returnTo: { x: 1945, y: 532 } })],
    enemies: [enemy('donor', stage.donor, 508), enemy('row', 'waddle', 760), enemy('helper', 'chilly', 2220)],
    signs: [], zones: [], cannons: [], traps: [], puzzles: [],
  };
  if (id === 'stage1') {
    r.cannons.push(rect('barrel', 'cannon', 2590, 520, 64, 64, { requiresFuse: true }));
    r.platforms.push(rect('frost-tile', 'solid', 900, 484, 65, 100), rect('secret-step', 'oneWay', 980, 355, 140, 20, { hidden: true }));
    r.puzzles.push(rect('ice', 'iceWall', 900, 484, 65, 100, { platformId: 'frost-tile' }),
      rect('wick', 'fuse', 2180, 512, 30, 72, { targets: ['barrel'] }),
      rect('fire', 'torch', 845, 510, 30, 74, { targets: ['secret-step'] }));
  } else if (id === 'stage2') {
    r.zones.push(rect('a', 'water', 1140, 585, 230, 130), rect('b', 'magma', 1400, 585, 360, 130));
    r.platforms.push(rect('ice-gate', 'solid', 2504, 480, 40, 104, { gate: true }));
    r.puzzles.push(rect('pad', 'plate', 2395, 572, 104, 12, { targets: ['ice-gate'] }));
  } else if (id === 'stage3') {
    r.platforms.push(rect('shortcut', 'oneWay', 2160, 404, 141, 20, { hidden: true }));
    r.puzzles.push(rect('v', 'vine', 996, 504, 54, 80),
      rect('r', 'rope', 2016, 280, 16, 237, { targets: ['w'] }),
      rect('w', 'weight', 2000, 280, 60, 65, { targets: ['f'] }),
      rect('f', 'crackedFloor', 1980, 558, 126, 26, { targets: ['shortcut'] }));
  } else {
    r.platforms.push(rect('vault', 'solid', 2000, 400, 56, 184, { gate: true }));
    r.puzzles.push(rect('iron', 'crate', 700, 500, 80, 84), rect('pin', 'stake', 1930, 500, 60, 84, { targets: ['vault'] }));
  }
  return r;
}
const fixtureLevels = {
  STAGES, createStage: fixtureRoom, updateLevel() {}, onPuzzleHit() {}, onEnemyDefeated() {},
  createTrialRoom(id, ctx) {
    return { ...fixtureRoom(ctx.stage.id), id, width: 1280, arena: null,
      portals: [{ id: 'exit', kind: 'return', x: 1088, y: 372, w: 94, h: 118 }] };
  },
};
const start = (id = 'stage1') => new GameWorld({
  progression: createProgressionSystem({ storage: null }), levels: fixtureLevels,
}).startStage(id);

test('W2 returns fresh stages with safe starts and four matching W3 encounters', () => {
  assert.deepEqual(STAGES.map(s => s.id), ['stage1', 'stage2', 'stage3', 'stage4']);
  assert.deepEqual(STAGES.map(s => s.bossId), BOSS_IDS);
  for (const stage of STAGES) {
    const g = new GameWorld({ progression: createProgressionSystem({ storage: null }) }).startStage(stage.id);
    const initial = g.level;
    assert.equal(initial.arena.bossId, stage.bossId);
    assert.ok(initial.platforms.length && initial.enemies.length);
    assert.equal(initial.collectibles.filter(i => i.kind === 'dreamStar').length +
      initial.portals.filter(d => d.kind === 'trial').length, 3);
    for (const e of initial.enemies) assert.equal(e.copyTag, ENEMY_TAGS[e.kind]);
    for (const key of ['platforms', 'enemies', 'collectibles', 'zones', 'portals', 'puzzles', 'traps', 'cannons']) {
      assert.equal(new Set(initial[key].map(item => item.id)).size, initial[key].length);
    }
    times(1200, () => g.step());
    assert.equal(g.player.hp, g.player.maxHearts, stage.id + ' should be safe when idle');
    g.retry();
    assert.notEqual(initial.platforms[0], g.level.platforms[0]);
    g.enterBoss();
    assert.equal(g.boss.body.id, stage.bossId);
    let warned = false, sawPink = false;
    times(600, () => {
      g.step();
      if (g.boss.telegraphs.length) warned = true;
      if (g.attacks.some(shot => shot.isPinkParry)) {
        assert.ok(warned, 'first pink star needs an advance cue');
        sawPink = true;
      }
    });
    assert.ok(sawPink, stage.id + ' should offer a pink counter');
  }
});

test('tilemap compacts contiguous floors, preserves breakable cells and initializes beat colors', () => {
  const r = makeRoom({ ...floor, kind: 'beat', color: 'blue' });
  r.tilemap = { rows: ['==..**', '######'], size: 32, y: 100 };
  prepareRoom(r);
  assert.equal(r.platforms[0].active, false);
  assert.equal(r.platforms.length, 5);
  assert.equal(r.platforms[1].kind, 'oneWay');
  assert.equal(r.platforms[1].w, 64);
  assert.equal(r.platforms[2].x, 128);
  assert.equal(r.platforms[3].w, 32);
  assert.equal(r.platforms[4].y, 132);
  assert.equal(r.platforms[4].w, 192);
  assert.throws(() => expandTilemap({ rows: ['#X'], size: 12 }), TypeError);
});

test('1/60 fixed step gives identical world state at 30, 60 and 144 Hz', () => {
  assert.equal(DT, 1 / 60);
  assert.deepEqual(VIEW, { width: 1280, height: 720 });
  const run = hz => {
    const g = start();
    times(2 * hz, i => g.advance(1 / hz, { held: { right: true, jump: true }, pressed: i ? {} : { jump: true } }));
    assert.equal(g.ticks, 120);
    return [g.player, g.stageStats, g.level.enemies, g.level.platforms];
  };
  assert.deepEqual(run(30), run(60));
  assert.deepEqual(run(144), run(60));
});

test('jump, gravity, early release and landing are frame based and deterministic', () => {
  const p = walker(), r = makeRoom({ ...floor });
  assert.equal(movePlayer(p, r, press('jump')), 'jump');
  close(p.vy, -RULES.jumpSpeed + DT * RULES.gravity);
  const before = p.vy;
  movePlayer(p, r, { released: { jump: true } });
  close(p.vy, before * RULES.jumpCut + DT * RULES.gravity);
  times(60, () => movePlayer(p, r));
  assert.equal(p.y, 448);
  assert.equal(p.onGround, true);
  assert.equal(p.vy, 0);
});

test('coyote jump is free until its window expires, buffered jump fires on contact', () => {
  const p = walker(), empty = makeRoom();
  times(4, () => movePlayer(p, empty));
  assert.equal(movePlayer(p, empty, press('jump')), 'jump');
  assert.equal(p.airPuffsLeft, 3);
  const late = walker();
  times(10, () => movePlayer(late, empty));
  assert.equal(movePlayer(late, empty, press('jump')), 'puff');
  const b = walker({ y: 422, vy: 370, onGround: false, groundId: null });
  const r = makeRoom({ ...floor });
  movePlayer(b, r, press('jump'));
  assert.ok(b.jumpBuffer > 0 && b.vy > 0);
  times(4, () => movePlayer(b, r));
  assert.ok(b.vy < -600);
  assert.equal(b.jumpBuffer, 0);
  assert.equal(b.airPuffsLeft, 3);
});

test('three air puffs, a fourth after upgrading, refill on landing and bouncing', () => {
  for (const count of [3, 4]) {
    const p = walker({ y: 260, maxAirPuffs: count, airPuffsLeft: count, onGround: false });
    const r = makeRoom({ ...floor });
    times(count, () => assert.equal(movePlayer(p, r, press('jump')), 'puff'));
    assert.equal(p.airPuffsLeft, 0);
    assert.notEqual(movePlayer(p, r, press('jump')), 'puff');
    times(90, () => movePlayer(p, r));
    assert.equal(p.airPuffsLeft, count);
    p.airPuffsLeft = 0;
    bounce(p);
    assert.equal(p.airPuffsLeft, count);
    assert.ok(p.vy < 0 && !p.onGround);
  }
});

test('one-way surfaces allow ascent, support landing and drop only with Down + Jump', () => {
  const p = walker({ y: 522, vy: -710, onGround: false });
  const r = makeRoom({ ...floor, kind: 'oneWay', h: 23 });
  times(43, () => movePlayer(p, r));
  assert.equal(p.y, 448);
  assert.equal(p.onGround, true);
  assert.equal(movePlayer(p, r, { held: { down: true }, pressed: { jump: true } }), 'drop');
  times(18, () => movePlayer(p, r));
  assert.ok(p.y > 510 && !p.onGround);
});

test('moving platforms carry riders on both axes without drift for 600 steps', () => {
  const t = { ...floor, x: 200, w: 230, kind: 'moving', motion: { dx: 82, dy: 72, period: 2.3 } };
  const r = makeRoom(t), p = walker({ x: 250 });
  times(600, () => {
    updatePlatforms(r); movePlayer(p, r);
    close(p.x - t.x, 50); close(p.y + p.h, t.y);
    assert.equal(p.onGround, true);
    assert.equal(p.lastSafeAnchor, undefined);
  });
});

test('cookie wobbles for 84 ticks and returns after exactly 210 missing ticks', () => {
  const t = { ...floor, kind: 'cookie' };
  const r = makeRoom(t), p = walker();
  movePlayer(p, r);
  times(83, () => updatePlatforms(r));
  assert.equal(t.state, 'wobble');
  updatePlatforms(r); movePlayer(p, r);
  assert.equal(t.active, false);
  assert.equal(p.onGround, false);
  times(209, () => updatePlatforms(r));
  assert.equal(t.state, 'gone');
  updatePlatforms(r);
  assert.equal(t.active, true);
  assert.equal(t.state, null);
});

test('beat blocks blink only for the last 0.4 s of each 1.6 s cycle', () => {
  const red = { ...floor, kind: 'beat', color: 'red' };
  const blue = { ...red, color: 'blue', id: 'blue' };
  const r = makeRoom(red, blue);
  times(71, () => updatePlatforms(r));
  assert.ok(red.active && !red.warning && !blue.active);
  updatePlatforms(r);
  assert.ok(red.warning && blue.warning);
  assert.notEqual(beatState(1.28, 'red').blink, beatState(1.37, 'red').blink);
  times(24, () => updatePlatforms(r));
  assert.ok(blue.active && !red.active && !red.warning);
  times(96, () => updatePlatforms(r));
  assert.ok(red.active && !blue.active);
});

test('wind pushes and lifts, rotating cannons need ignition and break fragile walls', () => {
  const p = walker({ y: 316, onGround: false });
  const wall = { id: 'wall', x: 310, y: 100, w: 12, h: 400, kind: 'fragile' };
  const r = makeRoom(wall);
  r.zones.push({ x: 0, y: 0, w: 400, h: 600, kind: 'wind', ax: 450, ay: -2950 });
  times(15, () => movePlayer(p, r));
  assert.ok(p.vx > 100 && p.vy < -190);
  const c = { id: 'c', x: 151, y: 240, w: 76, h: 76, requiresFuse: true };
  r.cannons = [c];
  updatePlatforms(r);
  const first = c.angle;
  times(6, () => updatePlatforms(r));
  assert.notEqual(first, c.angle);
  assert.equal(enterCannon(p, c), false);
  c.lit = true;
  assert.equal(enterCannon(p, c), true);
  c.angle = 0;
  launchCannon(p, c);
  times(14, () => movePlayer(p, r));
  assert.ok(wall.broken && p.x > wall.x + wall.w);
});

test('swept hits and solid collision catch high-speed bodies at a thin wall', () => {
  const t = { id: 'thin', x: 200, y: 320, w: 2, h: 283, kind: 'solid' };
  const p = walker({ vx: 29000 });
  moveBody(p, makeRoom(t));
  assert.equal(p.x + p.w, t.x);
  assert.equal(p.vx, 0);
  close(sweep({ x: 300, y: 343, prevX: 0, w: 20, h: 10 }, t), 0.6);
});

test('pit bubble costs one heart, returns to stable ground with 1.5 s protection, fatal pit retries', () => {
  const g = start(), p = g.player;
  times(14, () => g.step({ held: { right: true } }));
  const anchor = { ...p.lastSafeAnchor };
  Object.assign(p, { x: 1250, y: 762, onGround: false, airPuffsLeft: 0 });
  g.step();
  assert.ok(p.bubble);
  assert.equal(p.hp, 4);
  times(32, () => g.step());
  assert.ok(p.x < 1250 && p.x > anchor.x && p.y < 762);
  times(31, () => g.step());
  assert.equal(p.bubble, null);
  close(p.x, anchor.x); close(p.y, anchor.y);
  assert.equal(p.invulnerable, 1.5);
  assert.equal(g.damagePlayer(), false);
  Object.assign(p, { x: 1250, y: 765, hp: 1 });
  g.step();
  assert.equal(g.mode, 'defeat');
  assert.equal(g.progressCard, null);
  assert.ok(g.retry());
  assert.equal(g.mode, 'playing');
  assert.equal(p.hp, p.maxHearts);
});

test('a pit rescue cannot sweep a mid-swing melee hitbox across the room', () => {
  const g = start(), p = g.player;
  const target = g.level.enemies.find(e => e.id === 'donor');
  Object.assign(p, { ability: 'hammer', x: 1250, y: 715, vy: 900, onGround: false });
  g.step(press('action'));
  assert.ok(g.attacks.some(a => a.follow));
  assert.equal(p.bubble, null);
  assert.equal(target.hp, 1);
  const projectile = g.spawnProjectile({ team: 'player', tag: 'star', x: 3000, y: 350, w: 30, h: 30 });

  g.step();
  g.step();
  assert.ok(p.bubble);
  assert.deepEqual(g.attacks, [projectile]);
  times(Math.ceil(RULES.rescueDuration / DT), () => g.step());
  assert.equal(p.bubble, null);
  g.step();
  assert.equal(target.hp, 1);
});

test('a pink stomp destroys the shot, bounces, refills and stops exactly 45 ms of wall time', () => {
  const g = start(), p = g.player;
  Object.assign(p, { y: 363, vy: 345, onGround: false, groundId: null, airPuffsLeft: 0 });
  const shot = g.spawnProjectile({ team: 'hostile', isPinkParry: true, x: p.x, y: 418, w: 40, h: 40 });
  g.advance(DT);
  assert.ok(shot.dead && p.vy < -900 && !p.onGround);
  assert.equal(p.airPuffsLeft, 3);
  assert.equal(p.invulnerable, 0.25);
  assert.equal(g.stageStats.pinkParries, 1);
  assert.equal(g.clock.hold, 0.045);
  assert.equal(g.advance(0.045), 0);
  assert.equal(g.advance(DT), 1);
  assert.equal(p.hp, 5);
  const c = new FixedStepper();
  assert.throws(() => c.advance(Infinity, () => {}), RangeError);
});

test('pink inhale is counted once on spit, pierces multiple targets and staggers or unshields a boss', () => {
  const g = start(), p = g.player;
  g.enterBoss();
  g.boss.body.shielded = false;
  for (const m of g.boss.mechanisms ?? []) m.active = false;
  g.spawnProjectile({ team: 'hostile', isPinkParry: true, x: p.x + 90, y: p.y, w: 50, h: 50 });
  g.step(press('inhale'));
  assert.equal(p.mouthfulType, 'super_pink_star');
  assert.equal(g.stageStats.pinkParries, 0);
  g.step();
  g.step(press('attack'));
  const shot = g.attacks.find(a => a.tag === 'super_pink_star');
  assert.ok(shot.pierce && shot.w > p.w && shot.vx >= 1000);
  assert.equal(g.stageStats.pinkParries, 1);
  assert.equal(p.mouthfulType, null);
  for (const [i, e] of g.level.enemies.slice(0, 2).entries()) {
    e.x = e.prevX = p.x + 200 + 100 * i; e.y = e.prevY = p.y;
  }
  times(65, () => g.step());
  assert.ok(g.level.enemies.slice(0, 2).every(e => e.dead));
  assert.equal(g.boss.body.hp, g.boss.body.maxHp - 6);
  assert.equal(g.boss.body.stagger, 6);
  assert.equal(g.stageStats.pinkParries, 1);
});

test('W1 direct inhale auto-transforms, pops out ability stars on swap or drop, and re-inhales to swap back', () => {
  for (const stage of STAGES) {
    const g = start(stage.id), p = g.player;
    p.x = 390;
    g.step(press('inhale'));
    assert.equal(p.ability, stage.element, 'direct inhale auto-transforms without pressing Down');
    assert.equal(p.mouthfulType, null);
    g.step(press('attack'));
    assert.ok(g.attacks.some(a => a.tag === stage.element));

    // Pressing Q (drop) spawns a bouncing abilityStar that can be re-inhaled after grace!
    g.step(press('drop'));
    assert.equal(p.ability, 'neutral');
    assert.equal(g.abilityStars.length, 1);
    assert.equal(g.abilityStars[0].ability, stage.element);
    times(30, () => g.step());
    assert.equal(g.abilityStars[0].grace, 0);
    p.facing = Math.sign(g.abilityStars[0].x - p.x) || 1;
    p.x = g.abilityStars[0].x - p.facing * 65;
    g.step(press('inhale'));
    assert.equal(p.ability, stage.element);
    assert.equal(g.abilityStars.length, 0);

    // Inhaling a new elemental donor while equipped swaps immediately and pops out the old ability star!
    const swapTag = stage.element === 'flame' ? 'ice' : 'flame';
    g.level.enemies.push(createBody({
      id: 'swap-donor', kind: swapTag === 'flame' ? 'ember' : 'chilly',
      x: p.x + p.facing * 72, y: p.y, w: 48, h: 48, hp: 1,
      spriteKey: swapTag === 'flame' ? 'enemy_ember' : 'enemy_chilly', copyTag: swapTag,
    }));
    g.step(press('inhale'));
    assert.equal(p.ability, swapTag);
    assert.equal(g.abilityStars.length, 1);
    assert.equal(g.abilityStars[0].ability, stage.element);

    g.step(press('slide'));
    assert.ok(p.slideTime > 0 && Math.abs(p.vx) > 500 && p.invulnerable >= 0.16);
  }
});

function strike(g, target, tag, custom = {}) {
  return g.spawnHitbox({ tag, team: 'player', x: target.x, y: target.y,
    w: target.w, h: target.h, ttl: DT, pierce: true, ...custom });
}

test('flame solves fuse, torch and ice wall, incorrect tags do not bypass locks', () => {
  const g = start();
  for (const q of g.level.puzzles) strike(g, q, 'hammer');
  g.step();
  assert.ok(g.level.puzzles.every(q => !q.solved));
  for (const q of g.level.puzzles) strike(g, q, 'flame');
  g.step();
  assert.ok(g.level.puzzles.every(q => q.solved));
  assert.ok(g.level.cannons[0].lit);
  assert.equal(g.level.platforms.find(t => t.id === 'secret-step').hidden, false);
  assert.ok(g.level.platforms.find(t => t.id === 'frost-tile').broken);
  assert.throws(() => strike(g, floor, 'unknown'), TypeError);
});

test('sword releases a falling weight onto cracked floor, hammer opens vault and crate', () => {
  const g = start('stage3');
  for (const q of g.level.puzzles) if (['vine', 'rope'].includes(q.kind)) strike(g, q, 'sword');
  times(42, () => g.step());
  assert.ok(g.level.puzzles.every(q => q.solved));
  assert.equal(g.level.platforms.find(t => t.id === 'shortcut').hidden, false);
  g.startStage('stage4');
  for (const q of g.level.puzzles) strike(g, q, 'hammer');
  g.step();
  assert.ok(g.level.puzzles.every(q => q.solved));
  assert.ok(g.level.platforms.find(t => t.id === 'vault').broken);
});

test('ice blocks slide through enemies, park on a pressure plate and open a gate', () => {
  const g = start('stage2');
  const e = g.level.enemies.find(e => e.id === 'helper');
  const other = g.level.enemies[1];
  Object.assign(other, { homeX: 2320, x: 2320, y: 536 });
  strike(g, e, 'ice');
  g.step();
  assert.ok(e.frozen);
  Object.assign(g.player, { x: e.x - 30, y: 532 });
  g.step();
  assert.ok(e.vx > 0);
  times(30, () => g.step());
  assert.ok(other.dead && e.parked && !e.vx);
  assert.ok(g.level.platforms.find(t => t.id === 'ice-gate').broken);
});

test('a projectile crosses the path behind a parked frozen block before hitting the block itself', () => {
  const g = start('stage2');
  const block = g.level.enemies.find(e => e.id === 'helper');
  const startX = 2344;
  Object.assign(block, { x: startX, frozen: true, vx: 575 });
  g.step();
  assert.ok(block.parked);
  assert.equal(block.prevX, startX);
  assert.ok(block.x > startX);

  const shot = g.spawnProjectile({ team: 'player', tag: 'star',
    x: startX + 10, y: block.y + 8, w: 8, h: 8, vx: 600 });
  g.step();
  assert.equal(block.prevX, block.x);
  assert.equal(block.prevY, block.y);
  assert.ok(shot.x + shot.w < block.x);
  assert.ok(!shot.dead && !block.dead);

  times(8, () => { if (!shot.dead) g.step(); });
  assert.ok(shot.dead && block.dead);
  assert.ok(shot.x + shot.w >= block.x);
});

test('ice makes temporary, refreshable water and magma crusts', () => {
  const g = start('stage2');
  for (const z of g.level.zones.filter(z => ['water', 'magma'].includes(z.kind))) strike(g, z, 'ice');
  g.step();
  const crusts = g.level.platforms.filter(t => t.kind === 'iceCrust');
  assert.equal(crusts.length, 2);
  assert.ok(crusts.every(t => t.active && t.oneWay));
  times(300, () => g.step());
  assert.ok(crusts.every(t => !t.active));
  assert.ok(g.level.zones.every(z => !z.frozenFor));
});

test('trial uses a separate room and issues exactly one star and one persistent scroll per run', () => {
  const g = start(), main = g.level;
  Object.assign(g.player, { x: 1845, y: 532 });
  g.step(press('up'));
  assert.notEqual(g.level, main);
  assert.ok(g.trial);
  Object.assign(g.player, { x: 1100, y: 438 });
  g.step(press('up'));
  assert.equal(g.level, main);
  assert.equal(g.stageStats.dreamStars, 1);
  assert.equal(g.progression.state.scrolls, 1);
  assert.equal(g.player.x, 1945);
  g.retry();
  assert.ok(g.level.portals[0].completed);
  assert.equal(g.usePortal(g.level.portals[0]), false);
});

test('portal, boss entry and retry synchronize the carried pose before a tick', () => {
  const g = start(), p = g.player;
  p.ability = 'sword';
  p.mouthfulType = 'super_pink_star';
  const ticks = g.ticks;

  assert.ok(g.usePortal(g.level.portals[0]));
  assert.equal(p.state, 'mouthful');
  assert.equal(p.spriteKey, 'kirby_mouthful');
  assert.ok(g.usePortal(g.level.portals[0]));
  assert.equal(p.state, 'mouthful');
  assert.equal(p.spriteKey, 'kirby_mouthful');
  g.enterBoss();
  assert.equal(p.state, 'mouthful');
  assert.equal(p.spriteKey, 'kirby_mouthful');
  assert.equal(p.mouthfulType, 'super_pink_star');

  assert.ok(g.retry());
  assert.equal(p.mouthfulType, null);
  assert.equal(p.state, 'idle');
  assert.equal(p.spriteKey, 'kirby_sword');
  assert.equal(g.ticks, ticks);
});

test('tomato and all four boss doors restore HP; retry resets arena but preserves inventory and stats', () => {
  for (const stage of STAGES) {
    const g = start(stage.id), p = g.player;
    p.hp = 1;
    for (const kind of ['coin', 'dreamStar', 'capsule', 'tomato']) g.collect(g.level.collectibles.find(i => i.kind === kind));
    assert.equal(g.checkpointMode, 'tomato');
    assert.equal(p.hp, p.maxHearts);
    g.retry();
    assert.equal(p.x, 2060);
    p.x = 4081; p.hp = 1;
    g.step();
    assert.equal(g.checkpointMode, 'boss_door');
    assert.equal(p.hp, p.maxHearts);
    const b = g.boss.body;
    strike(g, b, 'star', { damage: b.hp - 1, bypassShield: true });
    g.step();
    assert.equal(b.phase, b.phaseCount);
    if (b.phase === 3) assert.equal(g.level.platforms.filter(t => t.arenaPart).length, 3);
    g.damagePlayer(p.hp);
    assert.equal(g.mode, 'defeat');
    close(g.progressCard.progress, 1 - 1 / b.maxHp);
    assert.equal(g.progressCard.phase, b.phaseCount);
    const ticks = g.ticks;
    g.retry();
    assert.equal(g.ticks, ticks);
    assert.equal(g.mode, 'playing');
    assert.equal(p.hp, p.maxHearts);
    assert.equal(g.boss.body.hp, b.maxHp);
    assert.equal(g.boss.body.phase, 1);
    assert.equal(g.level.platforms.filter(t => t.arenaPart).length, 1);
    assert.equal(g.attacks.length, 0);
    for (const key of ['coins', 'dreamStars', 'capsules']) assert.equal(g.stageStats[key], 1);
    assert.equal(g.progression.state.coins, 1);
    assert.equal(g.level.collectibles.filter(t => t.taken).length, 4);
    strike(g, g.boss.body, 'super_pink_star', { damage: 30 });
    g.step();
    assert.equal(g.mode, 'clear');
    assert.equal(g.progression.state.best[stage.id].rank, g.result.rank);
  }
});

test('save data round trips; workshop purchases, fifth-draw pity, rank and unavailable storage work', () => {
  const cache = new Map();
  const storage = { getItem: k => cache.get(k), setItem: (k, v) => cache.set(k, v) };
  const ps = createProgressionSystem({ storage, random: () => 0 });
  assert.equal(ps.draw(), null);
  ps.reward({ coins: 20, capsules: 5, scrolls: 1 });
  for (const item of ['hearts', 'puffs', 'ice']) assert.ok(ps.buy(item));
  assert.equal(ps.buy('ice'), false);
  times(4, () => assert.equal(ps.draw().rare, false));
  assert.ok(ps.draw().rare);
  assert.equal(CARDS.length, 8);
  assert.equal(ps.state.pity, 0);
  const restored = createProgressionSystem({ storage });
  assert.deepEqual(ps.state, restored.state);
  const gear = restored.getLoadout();
  assert.equal(gear.maxAirPuffs, 4); assert.equal(gear.maxHearts, 6); assert.equal(gear.tiers.ice, 2);
  assert.ok(createProgressionSystem({ storage: { getItem: () => '{oops' } }).state);
  const stats = { hearts: 5, maxHearts: 5, time: 89, parSeconds: 90, dreamStars: 3, pinkParries: 2 };
  assert.equal(computeStageRank(stats), '闪耀皇冠');
  assert.equal(computeStageRank({ ...stats, hearts: 4 }), 'S');
  assert.equal(computeStageRank({ ...stats, dreamStars: 2 }), 'A');
  assert.equal(computeStageRank({ ...stats, time: 100, dreamStars: 0 }), 'B');
});

test('short taps and simultaneous key sources survive until a fixed tick, pause freezes simulation', () => {
  const input = new Input();
  input.set('Z', 'jump', true); input.set('touch', 'jump', true);
  input.set('Z', 'jump', false);
  assert.ok(input.held.jump);
  input.set('touch', 'jump', false);
  const frame = input.consume();
  assert.ok(frame.pressed.jump && frame.released.jump && !frame.held.jump);
  assert.deepEqual(input.consume().pressed, {});
  const g = start();
  g.advance(DT / 2, press('jump')); g.advance(DT / 2);
  assert.ok(g.player.vy < 0);
  g.pause(); g.advance(5);
  assert.equal(g.ticks, 1);
  g.resume(); g.advance(DT);
  assert.equal(g.ticks, 2);
});

test('key-only keyboards, numpad arrows and modifier changes release the intended action', () => {
  const input = new Input();
  assert.equal(keyCodeFor({ key: 'Enter', code: 'NumpadEnter' }), 'Enter');
  assert.equal(keyCodeFor({ key: 'Escape', code: '' }), 'Escape');
  assert.equal(keyCodeFor({ key: 'p', code: 'Unidentified' }), 'KeyP');
  assert.equal(keyCodeFor({ key: 'ArrowDown', code: 'Numpad2' }), 'ArrowDown');
  assert.equal(keyCodeFor({ key: ' ' }), 'Space');
  const key = { key: 'J', preventDefault() {} };
  input.key(key, true);
  assert.equal(input.consume().pressed.attack, true);
  input.key({ ...key, ctrlKey: true }, false);
  assert.equal(input.consume().released.attack, true);

  // Dual-handed defaults and custom key remapping persistence:
  const inhaleU = { key: 'u', code: 'KeyU', preventDefault() {} };
  const inhaleC = { key: 'c', code: 'KeyC', preventDefault() {} };
  input.key(inhaleU, true);
  assert.equal(input.consume().pressed.inhale, true);
  input.key(inhaleU, false);
  assert.equal(input.consume().released.inhale, true);
  input.key(inhaleC, true);
  assert.equal(input.consume().pressed.inhale, true);
  input.key(inhaleC, false);
  input.consume();

  const store = new Map();
  const storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const custom = new Input({ storage });
  assert.equal(GAMEPLAY_ACTIONS.length, 9);
  assert.equal(custom.bindKey('attack', 'KeyF'), true);
  assert.equal(custom.bindKey('attack', 'Escape'), false);
  assert.equal(formatKeyLabel('KeyF'), 'F');
  assert.equal(formatKeyLabel('Space'), '空格');
  assert.ok(store.has(KEYMAP_STORAGE_KEY));
  const reloaded = new Input({ storage });
  assert.deepEqual(reloaded.keysFor('attack'), ['KeyF']);
  reloaded.key({ key: 'f', code: 'KeyF', preventDefault() {} }, true);
  assert.equal(reloaded.consume().pressed.attack, true);
  reloaded.resetBindings();
  assert.ok(reloaded.keysFor('attack').includes('KeyJ') && reloaded.keysFor('attack').includes('KeyX'));
});

test('boss puzzle-mechanism bus routes player attacks, aerial stomp bounces, overlaps and renders cleanly', () => {
  const g = start('stage1'), p = g.player;
  g.enterBoss();
  const hits = [], overlapsLog = [];
  g.boss.puzzleHint = '踩亮星座球破除护盾！';
  g.boss.body.shielded = true;
  g.boss.body.shieldLabel = '星界护盾';
  g.boss.mechanisms = [
    { id: 'm-orb', kind: 'orb', x: p.x + 80, y: p.y - 10, w: 48, h: 48, active: true, lit: false, label: '星座球' },
    { id: 'm-hat', kind: 'hat', x: p.x + 180, y: p.y + 10, w: 60, h: 44, active: true, gleam: 1 },
    { id: 'm-switch', kind: 'switch', x: p.x + 260, y: p.y, w: 48, h: 48, active: true, lit: true },
    { id: 'm-cannon', kind: 'cannon', x: p.x + 340, y: p.y, w: 62, h: 62, active: true, aimAngle: -1.0, lit: true },
    { id: 'm-mouth', kind: 'mouth', x: p.x + 420, y: p.y, w: 54, h: 54, active: true },
    { id: 'm-hatch', kind: 'hatch', x: p.x + 500, y: p.y, w: 64, h: 52, active: true },
  ];
  g.boss.onMechanismHit = (mech, hit) => {
    hits.push([mech.id, hit.tag]);
    mech.lit = true;
    return true;
  };
  g.boss.onPlayerOverlapMechanism = (mech) => {
    overlapsLog.push(mech.id);
    return mech.kind === 'cannon';
  };

  // 1) Non-piercing player projectile hits active mechanism once and expires:
  const shot = g.spawnProjectile({ team: 'player', tag: 'star', x: p.x + 70, y: p.y, w: 30, h: 30, vx: 400 });
  g.step();
  assert.deepEqual(hits[0], ['m-orb', 'star']);
  assert.equal(shot.dead, true);

  // 2) Aerial stomp onto 'hat' with vy > 0 triggers onMechanismHit('stomp') and bounces Kirby at 760:
  Object.assign(p, { x: g.boss.mechanisms[1].x + 4, y: g.boss.mechanisms[1].y - 30, vy: 280, onGround: false });
  g.step();
  assert.ok(hits.some(([id, tag]) => id === 'm-hat' && tag === 'stomp'));
  assert.ok(p.vy < -700);

  // 3) Render abilityStars + boss shield + puzzleHint + all 6 mechanism kinds cleanly on traceCanvas:
  g.dropAbilityStar('flame', { x: p.x + 30, y: p.y - 20 });
  g.dropAbilityStar('sword', { x: p.x + 60, y: p.y - 20, ttl: 2.1 });
  g.dropAbilityStar('ice', { x: p.x + 90, y: p.y - 20 });
  g.dropAbilityStar('hammer', { x: p.x + 120, y: p.y - 20 });
  const canvas = traceCanvas(), renderer = new Renderer(canvas);
  renderer.render(g);
  assert.equal(canvas.depth(), 0);
});

test('numpad and arrow keys hold independent sources across a NumLock change', () => {
  const input = new Input();
  const arrow = { key: 'ArrowLeft', code: 'ArrowLeft', preventDefault() {} };
  const numpad = { ...arrow, code: 'Numpad4' };

  input.key(numpad, true);
  assert.equal(input.consume().pressed.left, true);
  input.key(arrow, true);
  assert.deepEqual(input.consume().pressed, {});
  input.key(arrow, false);
  const remaining = input.consume();
  assert.equal(remaining.held.left, true);
  assert.deepEqual(remaining.released, {});

  input.key({ ...numpad, key: '4', shiftKey: true }, false);
  const released = input.consume();
  assert.deepEqual(released.held, {});
  assert.equal(released.released.left, true);

  input.key({ key: 'ArrowLeft' }, true);
  assert.equal(input.consume().held.left, true);
  input.key({ key: 'ArrowLeft' }, false);
  assert.equal(input.consume().released.left, true);
});

test('all 37 frozen PNG mappings match exactly, missing images resolve safely in Node', async () => {
  const expected = {};
  ['title_banner', 'stage1_orchard', 'stage2_crystal', 'stage3_mechanica', 'stage4_throne']
    .forEach((name, i) => { expected[i ? 'bg_stage' + i : 'bg_title'] = 'assets/backgrounds/' + name + '.png'; });
  for (const [group, names] of Object.entries({
    card: 'kirby_classic flame_dragon star_sword frost_crown titan_hammer boss_tree boss_penguin boss_king',
    kirby: 'normal puff inhale mouthful flame sword ice hammer',
    enemy: 'waddle bronto ember knight chilly bonkers',
    boss: 'tree_p1 tree_p2 penguin airship king_p1 king_p3',
    prop: 'pink_parry_star dream_star maxim_tomato gacha_capsule',
  })) for (const name of names.split(' ')) {
    const key = group + '_' + name;
    expected[key] = 'assets/' + (group === 'card' ? 'cards/' : 'sprites/') + key + '.png';
  }
  assert.ok(Object.isFrozen(ASSET_MANIFEST));
  assert.equal(Object.keys(expected).length, 37);
  assert.deepEqual(ASSET_MANIFEST, expected);
  const assets = new AssetLoader();
  assert.ok((await assets.loadAll()).every(image => image === null));
  assert.equal(assets.get('missing'), null);
  let requests = 0;
  class FakeImage {
    set src(path) { requests++; this.naturalWidth = 80; this.naturalHeight = 90; this.onload(); }
  }
  const loaded = new AssetLoader(ASSET_MANIFEST, FakeImage);
  await Promise.all([loaded.load('enemy_waddle'), loaded.load('enemy_waddle')]);
  assert.equal(requests, 1);
  assert.ok(loaded.get('enemy_waddle') instanceof FakeImage);
});

test('an airborne jump can counter a lateral pink trap and a normal stomp refills all puffs', () => {
  const g = start(), p = g.player;
  Object.assign(p, { y: 328, vy: -130, airPuffsLeft: 1, onGround: false, groundId: null });
  const trap = { id: 'pink', isPinkParry: true, x: p.x + 12, y: p.y - 12, w: 45, h: 45 };
  g.level.traps.push(trap);
  g.step(press('jump'));
  assert.equal(g.stageStats.pinkParries, 1);
  assert.equal(p.airPuffsLeft, p.maxAirPuffs);
  assert.ok(trap.dead && p.vy < -900);
  const e = g.level.enemies[0];
  Object.assign(p, { x: e.x, y: e.y - p.h - 3, vy: 358, airPuffsLeft: 0 });
  g.step();
  assert.ok(e.dead && p.vy < 0);
  assert.equal(p.airPuffsLeft, p.maxAirPuffs);
  assert.equal(g.stageStats.pinkParries, 1);
});

test('world collision enters a lit cannon, consumes action to launch and breaks fragile terrain', () => {
  const g = start();
  const c = g.level.cannons[0];
  Object.assign(c, { minAngle: 0, maxAngle: 0, lit: true });
  Object.assign(g.player, { x: c.x, y: c.y + 12 });
  const wall = { id: 'barrier', kind: 'fragile', x: 2775, y: 423, w: 30, h: 161 };
  g.level.platforms.push(wall);
  g.step();
  assert.equal(g.player.cannonId, c.id);
  g.step(press('action'));
  assert.equal(g.player.cannonId, null);
  assert.equal(g.player.vx, RULES.cannonSpeed);
  times(12, () => g.step());
  assert.ok(wall.broken);
});

test('a tier-2 attack respects the tag bus and resolves at most once per target per swing', () => {
  const g = start(), p = g.player;
  const e = g.level.enemies[0];
  e.hp = 12;
  Object.assign(p, { x: e.x - 65, ability: 'sword' });
  p.tiers.sword = 2;
  g.step(press('action'));
  const hit = g.attacks.find(a => a.tag === 'sword');
  assert.ok(hit.pierce && hit.damage > 2);
  const hp = e.hp;
  assert.equal(hp, 12 - hit.damage);
  times(15, () => g.step());
  assert.equal(e.hp, hp);
  assert.throws(() => g.damagePlayer(-1), RangeError);
  assert.throws(() => g.spawnProjectile({ team: 'hostile', x: 0, y: 0, w: 10, h: 10, vx: NaN }), TypeError);
});

// Trace real draw calls without a DOM, Canvas package, native binary or image dependency.
function traceCanvas() {
  const commands = [];
  let depth = 0;
  const gradient = () => ({ addColorStop() {} });
  const ctx = new Proxy({
    save() { depth++; },
    restore() { assert.ok(depth > 0); depth--; },
    createLinearGradient: gradient, createRadialGradient: gradient,
    measureText: value => ({ width: value.length * 18 }),
  }, {
    get(target, name) {
      if (name in target) return target[name];
      return (...args) => {
        for (const arg of args) if (typeof arg === 'number') assert.ok(Number.isFinite(arg), name);
        commands.push([name, ...args]);
      };
    },
    set(target, name, value) { commands.push([name, value]); target[name] = value; return true; },
  });
  return { width: 1280, height: 720, commands, getContext: () => ctx, depth: () => depth };
}

test('vector fallback exercises all backgrounds, cards, actors, bubbles and telegraphs without a DOM', () => {
  const canvas = traceCanvas(), renderer = new Renderer(canvas);
  assert.equal(formatTime(125.75), '02:05');
  renderer.title(0.8);
  for (const key of Object.keys(ASSET_MANIFEST)) if (!key.startsWith('bg_')) renderer.portrait(canvas, key);
  for (const stage of STAGES) {
    const g = new GameWorld({ progression: createProgressionSystem({ storage: null }) }).startStage(stage.id);
    renderer.thumbnail(canvas, stage);
    g.step();
    for (const t of g.level.platforms) {
      g.camera.x = g.camera.prevX = Math.max(0, t.x - 50);
      renderer.render(g);
    }
    g.player.bubble = {};
    renderer.render(g);
    g.enterBoss();
    times(45, () => g.step());
    renderer.render(g);
    assert.equal(canvas.depth(), 0);
  }
  assert.ok(canvas.commands.some(([name]) => name === 'bezierCurveTo'));
  assert.ok(!canvas.commands.some(([name]) => name === 'drawImage'));
});

test('loaded sprite uses aspect fit, bottom or center anchor, flip, white flash, and cover parallax', () => {
  const canvas = traceCanvas();
  const image = { naturalWidth: 200, naturalHeight: 100 };
  const renderer = new Renderer(canvas, { get: () => image });
  const rect = { x: 40, y: 30, w: 80, h: 90 };
  renderer.drawSprite(canvas.getContext(), 'enemy_waddle', rect,
    { anchor: 'bottom-center', facing: -1, scaleX: 1.2, scaleY: 0.8, hitFlash: 0.1 });
  const command = name => canvas.commands.find(a => a[0] === name);
  assert.deepEqual(command('translate'), ['translate', 80, 120]);
  assert.deepEqual(command('scale'), ['scale', -1.2, 0.8]);
  assert.equal(command('filter')[1], 'brightness(0) invert(1)');
  assert.deepEqual(command('drawImage'), ['drawImage', image, -40, -40, 80, 40]);
  canvas.commands.length = 0;
  renderer.drawSprite(canvas.getContext(), 'enemy_bronto', rect, { anchor: 'center' });
  assert.deepEqual(command('translate'), ['translate', 80, 75]);
  assert.deepEqual(command('drawImage'), ['drawImage', image, -40, -20, 80, 40]);
  const g = start();
  canvas.commands.length = 0; renderer.render(g);
  const before = command('drawImage');
  assert.ok(before[4] >= 1280 && before[5] >= 720);
  g.camera.x = g.camera.prevX = 920;
  canvas.commands.length = 0; renderer.render(g);
  assert.ok(command('drawImage')[2] < before[2]);
  assert.equal(canvas.depth(), 0);
});

test('loopback static server returns typed files, supports HEAD, denies private paths and closes', async t => {
  const server = createStaticServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    server.close(resolve); server.closeIdleConnections();
  }));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const [url, type] of [['/', 'text/html'], ['/styles/main.css', 'text/css'],
    ['/src/main.js?test=1', 'text/javascript'], ['/server.mjs', 'text/javascript'], ['/package.json', 'application/json']]) {
    const response = await fetch(base + url);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('content-type').startsWith(type));
    assert.equal((await response.arrayBuffer()).byteLength, Number(response.headers.get('content-length')));
  }
  const head = await fetch(base + '/', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  assert.ok(head.headers.has('x-game-assets'));
  for (const [path, status] of [['/.git', 403], ['/data/anything', 403], ['/%2e%2e%5cprivate', 403],
    ['/a%00b', 403], ['/bad%zz', 400], ['/missing.png', 404]]) {
    const result = await fetch(base + path);
    await result.text();
    assert.equal(result.status, status);
  }
  const result = await fetch(base, { method: 'POST' });
  assert.equal(result.status, 405);
  await result.text();
});
