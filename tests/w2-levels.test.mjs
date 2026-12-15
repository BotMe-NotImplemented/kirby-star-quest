import assert from 'node:assert/strict';
import test from 'node:test';
import { DT, ENEMY_TAGS, RULES } from '../src/config/constants.js';
import {
  createBody, isActive, isOneWay, moveBody, movePlayer, overlaps, prepareRoom, updatePlatforms,
} from '../src/engine/physics.js';
import { GameWorld } from '../src/game/GameWorld.js';
import * as levels from '../src/levels/index.js';
import { enemy } from '../src/levels/enemies.js';
import { createProgressionSystem } from '../src/systems/index.js';

const { STAGES, createStage, createTrialRoom, updateLevel } = levels;
const arrays = ['platforms', 'zones', 'cannons', 'puzzles', 'enemies', 'collectibles', 'portals', 'traps', 'signs'];
const press = action => ({ pressed: { [action]: true }, held: { [action]: true } });
const advance = (world, ticks) => { for (let i = 0; i < ticks; i++) world.step(); };
const start = (id, onEvent) => new GameWorld({
  progression: createProgressionSystem({ storage: null }), onEvent,
}).startStage(id);

function safeFloor(r, point) {
  return r.platforms.find(t => t.kind === 'solid' && t.safe !== false && isActive(t)
    && !isOneWay(t) && !t.motion && !t.arenaPart && point.y + 52 === t.y
    && point.x >= t.x && point.x + 46 <= t.x + t.w);
}

function checkRoom(r, make) {
  assert.equal(r.time, 0);
  const ids = new Set();
  for (const name of arrays) {
    assert.ok(Array.isArray(r[name]), name);
    for (const entity of r[name]) {
      if (name === 'signs') continue;
      assert.match(entity.id, /^(?!grid:|crust:)[^/]+$/);
      assert.ok(!ids.has(entity.id), entity.id);
      ids.add(entity.id);
      assert.ok([entity.x, entity.y, entity.w, entity.h].every(Number.isFinite), entity.id);
    }
  }
  assert.ok(safeFloor(r, r.spawn), r.id + ' spawn');
  for (const q of r.puzzles) {
    if (q.platformId) assert.ok(r.platforms.some(t => t.id === q.platformId), q.id);
    for (const id of q.targets ?? []) {
      assert.ok([...r.platforms, ...r.cannons, ...r.puzzles].some(t => t.id === id), id);
    }
  }
  const fresh = make();
  assert.deepEqual(r, fresh);
  function checkClone(a, b) {
    if (!a || typeof a !== 'object') return;
    assert.notEqual(a, b);
    for (const key of Object.keys(a)) checkClone(a[key], b[key]);
  }
  checkClone(r, fresh);
  r.platforms[0].broken = true;
  r.spawn.x = -1;
  assert.equal(fresh.platforms[0].broken, undefined);
  assert.ok(fresh.spawn.x >= 0);
}

test('stage descriptors, authored room IDs, isolated state, safe spawns and the Dream Star budget', () => {
  assert.deepEqual(STAGES.map(s => [s.id, s.name, s.bgKey, s.bossId, s.parSeconds]), [
    ['stage1', '绿风果园草原', 'bg_stage1', 'tree_elder', 105],
    ['stage2', '冰晶魔术遗迹', 'bg_stage2', 'clockwork_penguin', 120],
    ['stage3', '熔岩蒸汽机械城', 'bg_stage3', 'steam_airship', 130],
    ['stage4', '星空王座回廊', 'bg_stage4', 'star_hammer_king', 145],
  ]);
  for (const stage of STAGES) {
    const main = () => createStage(stage.id);
    const r = main();
    assert.ok(safeFloor(r, r.arena.spawn), r.id + ' boss spawn');
    assert.equal(r.arena.bossId, stage.bossId);
    assert.ok(r.enemies.some(e => e.kind === stage.donor && e.canInhale));
    for (const e of r.enemies) assert.equal(e.copyTag, ENEMY_TAGS[e.kind]);
    const tomatoes = r.collectibles.filter(x => x.kind === 'tomato');
    assert.equal(tomatoes.length, 1);
    assert.ok(safeFloor(r, tomatoes[0].spawn));
    assert.equal(r.collectibles.filter(x => x.kind === 'dreamStar').length, 2);
    assert.ok(r.collectibles.some(x => x.kind === 'capsule'));
    const [door] = r.portals;
    assert.equal(r.portals.length, 1);
    assert.equal(door.kind, 'trial');
    assert.equal(door.trialId, 'trial_' + r.id);
    assert.ok(safeFloor(r, door.returnTo));
    checkRoom(r, main);
    const trial = () => createTrialRoom(door.trialId);
    const t = trial();
    assert.ok(!t.arena);
    assert.deepEqual(t.portals.map(p => p.kind), ['return']);
    assert.ok(t.collectibles.every(x => x.kind !== 'dreamStar' && x.kind !== 'scroll'));
    const exit = t.portals[0];
    assert.ok(safeFloor(t, { x: exit.x + 18, y: exit.y + exit.h - 52 }));
    checkRoom(t, trial);
  }
  assert.throws(() => createStage('stage5'), RangeError);
  assert.throws(() => createTrialRoom('constructor'), RangeError);
});

// Search a small family of human-sized inputs: run up, jump, then float with up
// to three evenly spaced puffs. Once a plan lands, use its exact state for the next leg.
function traversal(r, phase = 0, placement = r.spawn) {
  prepareRoom(r);
  updatePlatforms(r, phase);
  const p = createBody({ ...placement, w: 46, h: 52, maxAirPuffs: 3, airPuffsLeft: 3 });
  moveBody(p, r, 0, 0);
  return { r, p };
}

const platform = (r, id) => r.platforms.find(t => t.id === id);
const tick = ({ r, p }, direction, jump = false, down = false) => {
  updatePlatforms(r, DT);
  movePlayer(p, r, { held: { right: direction > 0, left: direction < 0, jump: true, down },
    pressed: { jump } }, DT);
};

function hop(state, id, maxPuffs = 3) {
  const { r, p } = state;
  assert.ok(p.onGround, r.id + ' before ' + id);
  const from = platform(r, p.groundId);
  const target = platform(r, id);
  if (isOneWay(from) && p.x >= target.x && p.x + p.w <= target.x + target.w && target.y > from.y) {
    const drop = structuredClone(state);
    tick(drop, 0, true, true);
    for (let f = 0; f < 60 && !drop.p.onGround; f++) tick(drop, 0);
    if (drop.p.groundId === id) return drop;
  }
  const direction = Math.sign(target.x + target.w / 2 - p.x - p.w / 2);
  const launchX = direction > 0
    ? Math.min(from.x + from.w - p.w - 12, target.x + target.w / 2 - p.w / 2)
    : Math.max(from.x + 12, target.x + target.w / 2 - p.w / 2);
  for (const wait of [0, 18, 37, 65, 96, 131]) {
    for (const runUp of [12, 46, 84, 145, Infinity]) {
      const launch = structuredClone(state);
      const body = launch.p;
      for (let f = 0; f < wait && body.onGround; f++) tick(launch, 0);
      for (let f = 0; f < 400 && body.onGround && direction * (launchX - body.x) > runUp; f++) {
        tick(launch, direction);
        if (body.groundId === id) return launch;
      }
      if (!body.onGround) continue;
      for (const spacing of [0, 28, 36, 43, 20]) {
        const attempt = structuredClone(launch);
        for (let frame = 0; frame < 245; frame++) {
          const { r: room, p: player } = attempt;
          const t = platform(room, id);
          const dx = t.x + t.w / 2 - player.x - player.w / 2;
          const steer = Math.abs(dx) > 19 ? Math.sign(dx) : 0;
          const puff = spacing > 0 && frame % spacing === 0 && frame / spacing <= maxPuffs;
          tick(attempt, steer, frame === 0 || puff);
          if (player.onGround && player.groundId === id) return attempt;
          if (player.y > room.pitY || (frame > 12 && player.onGround && player.groundId !== from.id)) break;
        }
      }
    }
  }
  assert.fail(r.id + ' could not reach ' + id + ' from ' + from.id + ' at ' + r.time.toFixed(2));
}

const mainRoutes = [
  ['rolling-hill', 'apple-bank', 'first-cookie', 'second-cookie', 'third-cookie', 'frost-bank',
    'frost-overlook', 'frost-roof', 'mill-overlook', 'wall-bypass', 'barrel-landing',
    'picnic-ground', 'mill-meadow', 'orchard-gate-path', 'boss-doorstep'],
  ['plate-court', 'plate-overlook', 'shore-arch', 'west-pool-crystal', 'pool-island', 'east-pool-crystal',
    'pool-east-bank', 'red-low', 'stair-rest', 'chamber-footing', 'crystal-save-bank',
    'crystal-elevator', 'elevator-refuge', 'observatory-bank', 'boss-doorstep'],
  ['horizontal-gear', 'gear-service-pad', 'vertical-gear', 'smithy', 'vine-catwalk',
    'vault-catwalk', 'furnace-rim', 'slag-island', 'vent-grate', 'second-rafter',
    'cooling-grate', 'cooling-yard', 'cannon-tower', 'freight-landing', 'hangar-door-path', 'boss-doorstep'],
  ['hammer-balcony', 'bastion-roof', 'bastion-descent', 'processional', 'moon-cookie', 'red-comet',
    'moon-rest', 'star-ferry', 'stardust-rest', 'zenith-cookie', 'crescent-ledge', 'sanctum-court',
    'sanctum-vine-tile', 'sanctum-gallery', 'sanctum-iron-gate', 'sanctum-approach',
    'trial-court', 'stair-to-stars', 'starlight-elevator',
    'starlight-west', 'starlight-crown', 'starlight-east', 'throne-approach', 'boss-doorstep'],
];
const trialRoutes = [
  ['shortbread', 'jam-cookie', 'butter-cookie', 'picnic-island', 'apple-cookie', 'swirl-cookie', 'last-cookie', 'finish'],
  ['red-entry', 'blue-entry', 'west-pedestal', 'red-turn', 'blue-turn', 'east-pedestal', 'red-stair', 'blue-stair', 'finish'],
  ['west-ferry', 'relay-island', 'east-ferry', 'upper-ferry', 'finish'],
  ['moon-crumb', 'first-star-lift', 'moon-balcony', 'red-starlight', 'star-balcony', 'second-star-lift', 'finish'],
];

test('neutral running, jumping and three air puffs reach every boss threshold and trial exit', () => {
  assert.deepEqual([RULES.runSpeed, RULES.jumpSpeed, RULES.maxAirPuffs], [338, 750, 3]);
  for (const [index, stage] of STAGES.entries()) {
    for (const phase of [0, 0.71]) {
      let main = traversal(createStage(stage.id), phase);
      for (const id of mainRoutes[index]) main = hop(main, id);
      assert.ok(main.p.x >= main.r.arena.triggerX, stage.id);
      assert.ok(main.r.puzzles.every(q => !q.solved));
      assert.ok(main.r.cannons.filter(c => c.requiresFuse).every(c => !c.lit));
      let trial = traversal(createTrialRoom('trial_' + stage.id), phase);
      for (const id of trialRoutes[index]) trial = hop(trial, id);
      const [exit] = trial.r.portals;
      for (let i = 0; i < 100 && !overlaps(trial.p, exit); i++) {
        tick(trial, Math.sign(exit.x + exit.w / 2 - trial.p.x - trial.p.w / 2));
      }
      assert.ok(overlaps(trial.p, exit), trial.r.id);
    }
  }
});

test('all tomato checkpoints have a neutral route after retry or loss of a copy ability', () => {
  const lastLegs = [
    ['picnic-ground', 'mill-meadow', 'orchard-gate-path', 'boss-doorstep'],
    ['crystal-save-bank', 'crystal-elevator', 'elevator-refuge', 'observatory-bank', 'boss-doorstep'],
    ['cannon-tower', 'freight-landing', 'hangar-door-path', 'boss-doorstep'],
    ['trial-court', 'stair-to-stars', 'starlight-elevator', 'starlight-west', 'starlight-crown',
      'starlight-east', 'throne-approach', 'boss-doorstep'],
  ];
  for (const [i, { id }] of STAGES.entries()) {
    const r = createStage(id);
    let state = traversal(r, 0, r.collectibles.find(x => x.kind === 'tomato').spawn);
    for (const target of lastLegs[i]) state = hop(state, target);
    assert.ok(state.p.x >= r.arena.triggerX, id);
  }
});

test('the high orchard, ruins, furnace and starlight treasure routes have reachable landings', () => {
  const highRoutes = [
    [3785, 584, ['mill-blade', 'wind-perch', 'crown-canopy', 'gacha-bough']],
    [4690, 584, ['crystal-elevator', 'elevator-shelf', 'observatory', 'observatory-descent']],
    [2285, 584, ['slag-island', 'first-rafter', 'second-rafter', 'star-rafter', 'rafter-descent']],
    [5110, 584, ['stair-to-stars', 'starlight-elevator', 'starlight-west', 'starlight-crown', 'starlight-east']],
  ];
  for (const [i, { id }] of STAGES.entries()) {
    const [x, floorY, targets] = highRoutes[i];
    let state = traversal(createStage(id), 0, { x, y: floorY - 52 });
    for (const target of targets) state = hop(state, target, 2);
    assert.equal(state.p.groundId, targets.at(-1));
  }
});

test('side routes and refuge platforms reconnect with their neighboring terrain', () => {
  const routes = [
    ['stage1', 201, 584, ['low-canopy', 'apple-canopy', 'bridge-canopy', 'first-cookie', 'second-cookie']],
    ['stage1', 1370, 640, ['third-cookie', 'frost-bank']],
    ['stage2', 170, 584, ['crystal-gallery', 'plate-court']],
    ['stage2', 2480, 584, ['red-low', 'blue-middle', 'red-upper', 'chamber-footing']],
    ['stage3', 234, 584, ['entry-catwalk', 'horizontal-gear']],
    ['stage3', 3050, 547, ['cooling-grate', 'cooling-yard']],
    ['stage3', 4735, 604, ['freight-landing', 'hangar-door-path']],
    ['stage4', 2511, 582, ['crescent-ledge', 'sanctum-court']],
    ['stage4', 5540, 611, ['starlight-west', 'starlight-crown']],
    ['trial_stage4', 1410, 486, ['second-star-lift', 'finish']],
  ];
  for (const [id, x, floorY, targets] of routes) {
    let state = traversal(id.startsWith('trial_') ? createTrialRoom(id) : createStage(id), 0,
      { x, y: floorY - 52 });
    for (const target of targets) state = hop(state, target);
    assert.equal(state.p.groundId, targets.at(-1));
  }
});

test('each live trial suspends the main room and pays its third star and scroll only once', () => {
  for (const { id } of STAGES) {
    const g = start(id);
    const main = g.level;
    const [entrance] = main.portals;
    for (const star of main.collectibles.filter(i => i.kind === 'dreamStar')) assert.ok(g.collect(star));
    g.placePlayer({ x: entrance.x + 10, y: entrance.y + entrance.h - 52 }, 'neutral');
    g.step(press('up'));
    assert.equal(g.level.id, entrance.trialId);
    const mainTime = main.time;
    assert.equal(g.trial.room, main);
    const [exit] = g.level.portals;
    g.placePlayer({ x: exit.x + 10, y: exit.y + exit.h - 52 }, 'neutral');
    g.step(press('up'));
    assert.equal(g.level, main);
    assert.equal(g.level.time, mainTime);
    assert.equal(g.player.x, entrance.returnTo.x);
    assert.equal(g.stageStats.dreamStars, 3);
    assert.equal(g.stageStats.scrolls, 1);
    assert.ok(entrance.completed);
    assert.ok(g.retry());
    assert.equal(g.usePortal(g.level.portals[0]), false);
    assert.equal(g.progression.state.scrolls, 1);
  }
});

function hit(g, target, tag, fields = {}) {
  g.spawnHitbox({ team: 'player', tag, x: target.x + 1, y: target.y + 1, w: 8, h: 8, ...fields });
  g.step();
}

test('the orchard fuse launches through the authored star wall, and flame opens the frost hollow', () => {
  const g = start('stage1');
  const frost = g.level.puzzles.find(q => q.kind === 'iceWall');
  const fuse = g.level.puzzles.find(q => q.kind === 'fuse');
  const [barrel] = g.level.cannons;
  const wall = platform(g.level, 'star-wall');
  hit(g, frost, 'ice');
  assert.ok(!frost.solved);
  hit(g, frost, 'flame');
  assert.ok(frost.solved && platform(g.level, frost.platformId).broken);
  hit(g, fuse, 'flame');
  assert.ok(fuse.solved && barrel.lit);
  g.placePlayer({ x: barrel.x + 12, y: barrel.y + barrel.h - 52 }, 'neutral');
  g.step();
  assert.equal(g.player.cannonId, barrel.id);
  g.step(press('jump'));
  advance(g, 18);
  assert.ok(wall.broken);
  assert.ok(g.player.x > wall.x + wall.w);
});

test('both steam relay barrels reach their landing islands from either aim extreme', () => {
  for (const extreme of ['minAngle', 'maxAngle']) {
    const g = start('stage3');
    assert.ok(g.usePortal(g.level.portals[0]));
    for (const [index, barrel] of g.level.cannons.entries()) {
      const target = index ? 'finish' : 'relay-island';
      const angle = barrel[extreme];
      barrel.minAngle = barrel.maxAngle = angle;
      g.placePlayer({ x: barrel.x + 12, y: barrel.y + barrel.h - 52 }, 'neutral');
      g.step();
      assert.equal(g.player.cannonId, barrel.id);
      g.step(press('jump'));
      for (let i = 0; i < 95 && !g.player.onGround; i++) g.step();
      assert.equal(g.player.groundId, target, barrel.id + ' ' + extreme);
      if (index) assert.ok(platform(g.level, 'relay-star-wall').broken);
    }
  }
});

test('the city finale cannon carries a neutral player into the live boss gate', () => {
  for (const extreme of ['minAngle', 'maxAngle']) {
    const g = start('stage3');
    const [barrel] = g.level.cannons;
    barrel.minAngle = barrel.maxAngle = barrel[extreme];
    g.placePlayer({ x: barrel.x + 12, y: barrel.y + barrel.h - 52 }, 'neutral');
    g.step();
    assert.equal(g.player.cannonId, barrel.id);
    g.step(press('action'));
    for (let i = 0; i < 120 && !g.boss; i++) g.step();
    assert.equal(g.boss?.body.id, 'steam_airship');
    assert.equal(g.checkpointMode, 'boss_door');
  }
});

test('the ruins support a live ice-block plate, five-second pool crust and torch-lit ascent', () => {
  const g = start('stage2');
  const block = g.level.enemies.find(e => e.id === 'plate-block');
  const plate = g.level.puzzles.find(q => q.kind === 'plate');
  hit(g, block, 'ice');
  assert.ok(block.frozen);
  g.placePlayer({ x: block.x - 37, y: 532 }, 'ice');
  g.step();
  assert.ok(block.vx > 0);
  advance(g, 46);
  assert.ok(plate.solved && block.parked && !block.vx && platform(g.level, 'crystal-gate').broken);
  const pool = g.level.zones.find(z => z.kind === 'water');
  g.placePlayer({ x: pool.x - 104, y: 532 }, 'ice');
  g.step(press('action'));
  advance(g, 10);
  const crust = platform(g.level, 'crust:' + pool.id);
  assert.ok(crust.active && crust.oneWay && pool.frozenFor > 4.8);
  advance(g, 300);
  assert.ok(!crust.active && !pool.frozenFor);
  const torch = g.level.puzzles.find(q => q.kind === 'torch');
  hit(g, torch, 'flame');
  assert.ok(torch.solved && torch.targets.every(id => isActive(platform(g.level, id))));
  let route = traversal(g.level, 0, { x: 3630, y: 532 });
  for (const step of torch.targets) route = hop(route, step, 2);
  assert.equal(route.p.groundId, 'dark-spire');
});

test('the city vault opens under the falling weight and the pink trap gives a real aerial counter', () => {
  const g = start('stage3');
  const rope = g.level.puzzles.find(q => q.kind === 'rope');
  const crack = g.level.puzzles.find(q => q.kind === 'crackedFloor');
  hit(g, rope, 'sword');
  advance(g, 35);
  assert.ok(crack.solved && platform(g.level, crack.platformId).broken);
  g.placePlayer({ x: 1901, y: 501 }, 'sword');
  advance(g, 40);
  assert.equal(g.player.groundId, 'vault-bottom');
  assert.equal(g.stageStats.dreamStars, 1);
  const trap = g.level.traps[0];
  g.placePlayer({ x: trap.x + 3, y: trap.y - 59 }, 'neutral');
  g.player.vy = 460;
  g.step();
  assert.ok(trap.dead && g.player.vy <= -RULES.parrySpeed);
  assert.equal(g.player.airPuffsLeft, 3);
  assert.equal(g.stageStats.pinkParries, 1);
});

test('missing the orchard bridge bubbles the player back to the last permanent bank', () => {
  const g = start('stage1');
  g.placePlayer({ x: 972, y: 522 }, 'neutral');
  g.step();
  for (let i = 0; i < 90 && !g.player.bubble; i++) g.step({ held: { right: true } });
  assert.ok(g.player.bubble);
  const anchor = { ...g.player.lastSafeAnchor };
  assert.equal(safeFloor(g.level, anchor).id, 'apple-bank');
  assert.deepEqual(g.player.bubble.to, anchor);
  advance(g, Math.ceil(RULES.rescueDuration / DT));
  assert.equal(g.player.bubble, null);
  assert.equal(g.player.x, anchor.x);
  assert.equal(g.player.hp, g.player.maxHearts - 1);
  assert.equal(g.player.airPuffsLeft, 3);
});

test('the throne vault takes two hammer strikes and the King replaces only the interior floor', () => {
  const g = start('stage4');
  const crate = g.level.puzzles.find(q => q.id === 'bastion-crate');
  const stake = g.level.puzzles.find(q => q.kind === 'stake');
  hit(g, crate, 'hammer');
  assert.ok(crate.solved && !platform(g.level, 'royal-vault-lock').broken);
  hit(g, stake, 'hammer');
  assert.ok(stake.solved && platform(g.level, 'royal-vault-lock').broken);
  const floor = safeFloor(g.level, g.level.arena.spawn);
  g.enterBoss();
  hit(g, g.boss.body, 'star', { damage: g.boss.body.hp - 1 });
  assert.equal(g.boss.body.phase, 3);
  assert.equal(safeFloor(g.level, g.level.arena.spawn), floor);
  assert.ok(g.level.platforms.filter(t => t.arenaPart).every(t => t.kind === 'moving'));
  assert.equal(g.player.groundId, floor.id);
});

function enemyScene(kind, options = {}) {
  const e = enemy('subject', kind, options.homeX ?? 498, options.surfaceY ?? 584, options.range ?? 220,
    { cooldown: 0, ...options.enemy });
  const r = prepareRoom({
    width: 1280, height: 720, pitY: 758, platforms: [
      { id: 'floor', kind: 'solid', x: 350, y: 584, w: options.floorWidth ?? 600, h: 200 },
      ...(options.platforms ?? []),
    ], zones: [], enemies: [e], time: 0,
  });
  const warnings = [];
  const shots = [];
  const ctx = {
    level: r, player: createBody({ x: options.playerX ?? 656, y: 532 }), emit() {},
    burst(...args) { warnings.push(args); },
    spawnProjectile(spec) {
      const shot = { gravity: 0, ...spec };
      shots.push(shot);
      return shot;
    },
    spawnHitbox(spec) { shots.push(spec); },
  };
  const step = () => {
    updatePlatforms(r, DT);
    updateLevel(DT, ctx);
  };
  return { e, ctx, step, warnings, shots };
}

test('the walker turns at walls and ledges and the flyer bobs with swept positions', () => {
  const w = enemyScene('waddle', {
    floorWidth: 224, platforms: [{ id: 'wall', kind: 'solid', x: 552, y: 403, w: 22, h: 181 }],
  });
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < 700; i++) {
    w.step();
    min = Math.min(min, w.e.x);
    max = Math.max(max, w.e.x);
    assert.ok(w.e.onGround && !w.e.dead);
  }
  assert.ok(min > 350 && min < 369);
  assert.ok(max <= 552 - w.e.w && max > 495);
  assert.notEqual(w.e.scaleY, 1);
  const { e, step } = enemyScene('bronto', { surfaceY: 365, range: 100 });
  let x = e.x, y = e.y;
  for (let i = 0; i < 120; i++) {
    step();
    assert.deepEqual([e.prevX, e.prevY], [x, y]);
    x = e.x;
    y = e.y;
  }
  assert.equal(e.anchor, 'center');
  assert.ok(Math.abs(y - e.homeY) > 10);
});

test('ranged enemies telegraph and limit cadence, sight range and shots through cover', () => {
  for (const kind of ['ember', 'chilly']) {
    const { e, ctx, step, warnings, shots } = enemyScene(kind, { playerX: 1220, range: 20 });
    for (let i = 0; i < 250; i++) step();
    assert.equal(shots.length, 0);
    const wall = { id: 'cover', kind: 'solid', x: 603, y: 350, w: 25, h: 234 };
    ctx.level.platforms.push(wall);
    ctx.player.x = 693;
    for (let i = 0; i < 140; i++) step();
    assert.equal(shots.length, 0);
    assert.equal(warnings.length, 0);
    wall.broken = true;
    for (let i = 0; i < 50 && e.state !== 'windup'; i++) step();
    assert.ok(e.state === 'windup' && e.scaleY < 0.85 && warnings.length === 1);
    for (let i = 0; i < 45 && !shots.length; i++) step();
    const [shot] = shots;
    assert.ok(shot.vx > 0 && shot.vx < 320 && shot.ttl <= 1.5);
    assert.equal(shot.tag, ENEMY_TAGS[kind]);
    assert.equal(shot.gravity > 0 && shot.vy < 0, kind === 'ember');
    for (let i = 0; i < 100; i++) step();
    assert.equal(shots.length, 1);
  }
});

test('knight rush and Bonkers slam are telegraphed, and frozen enemies skip W2 movement', () => {
  for (const kind of ['knight', 'bonkers']) {
    const { e, step, warnings, shots } = enemyScene(kind, { playerX: 645 });
    let sawWindup = false, sawAttack = false, maxSpeed = 0, minY = e.y;
    for (let i = 0; i < 85; i++) {
      step();
      if (e.state === 'windup') sawWindup = true;
      if (e.state === 'attack') {
        assert.ok(sawWindup && warnings.length);
        sawAttack = true;
        maxSpeed = Math.max(maxSpeed, Math.abs(e.vx));
        minY = Math.min(minY, e.y);
      }
    }
    assert.ok(sawAttack);
    if (kind === 'knight') assert.ok(maxSpeed >= 230 && shots.length === 0);
    else {
      assert.ok(e.canInhale && e.hp === 3 && minY < e.homeY - 20);
      assert.ok(shots.some(shot => shot.tag === 'hammer' && shot.ttl < 0.2 && shot.w < 70));
    }
    e.frozen = true;
    const frozen = structuredClone(e);
    step();
    assert.deepEqual(e, frozen);
  }
});

test('defeat hook feeds effects and only repeatable ability donors return after the player backs away', () => {
  const events = [];
  const g = start('stage4', event => events.push(event));
  const donor = g.level.enemies.find(e => e.id === 'throne-donor');
  g.placePlayer({ x: donor.x - 105, y: 532 }, 'neutral');
  g.step(press('action'));
  assert.equal(g.player.mouthfulType, 'hammer');
  assert.ok(donor.dead && donor.respawnIn > 0 && g.particles.items.length);
  assert.ok(events.some(e => e.type === 'enemyDefeated' && e.id === donor.id && e.cause === 'inhale'));
  advance(g, 320);
  assert.ok(donor.dead);
  g.placePlayer(g.level.spawn, 'neutral');
  g.step();
  assert.ok(!donor.dead && donor.hp === 3);
});

test('the repeatable furnace donor respawns with its authored collision geometry at the rim', () => {
  const g = start('stage3');
  const donor = g.level.enemies.find(e => e.id === 'furnace-donor');
  const rim = g.level.platforms.find(t => t.id === 'furnace-rim');
  const geometry = ({ w, h, homeX, homeY, y, prevY }) => ({ w, h, homeX, homeY, y, prevY });
  const initial = geometry(donor);
  assert.equal(donor.y + donor.h, rim.y);

  donor.y += 30;
  donor.prevY += 20;
  g.removeEnemy(donor, 'iceBlock');
  advance(g, 300);

  assert.equal(donor.dead, false);
  assert.deepEqual(geometry(donor), initial);
  assert.equal(donor.y + donor.h, rim.y);
});
