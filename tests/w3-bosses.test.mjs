import test from 'node:test';
import assert from 'node:assert/strict';
import { createBossEncounter } from '../src/bosses/index.js';
import { DT, RULES } from '../src/config/constants.js';
import { updatePlatforms } from '../src/engine/physics.js';
import { GameWorld } from '../src/game/GameWorld.js';
import { createProgressionSystem } from '../src/systems/index.js';

const roster = [
  ['tree_elder', 16, ['boss_tree_p1', 'boss_tree_p2'], [8]],
  ['clockwork_penguin', 18, ['boss_penguin', 'boss_penguin'], [9]],
  ['steam_airship', 18, ['boss_airship', 'boss_airship'], [9]],
  ['star_hammer_king', 24, ['boss_king_p1', 'boss_king_p1', 'boss_king_p3'], [16, 8]],
];
const arena = { x: 4080, y: 0, w: 1280, h: 720, spawn: { x: 4170, y: 532 } };
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
const hit = (damage, stagger = 0) => ({ damage, stagger, tag: 'star' });

function rehearsal(id) {
  const releases = [], effects = [];
  const level = { arena, platforms: [], time: 0 };
  const encounter = createBossEncounter(id, {
    level, player: { ...arena.spawn, w: 46, h: 52 },
    spawnProjectile(spec) { return register(spec, 'projectile'); },
    spawnHitbox(spec) { return register(spec, 'melee'); },
    setArenaPlatforms(tiles) { level.platforms = tiles; },
    burst(...args) { effects.push(['burst', ...args]); },
    shake(...args) { effects.push(['shake', ...args]); },
    play() {},
  });
  function register(spec, kind) {
    const attack = { ...spec, kind };
    releases.push(attack);
    return attack;
  }
  return {
    ...encounter, releases, effects, level,
    step() {
      const { x, y } = encounter.body;
      updatePlatforms(level, DT);
      encounter.update(DT);
      assert.equal(encounter.body.prevX, x);
      assert.equal(encounter.body.prevY, y);
    },
  };
}

function until(step, condition, seconds = 6.5) {
  for (let i = 0; i < Math.ceil(seconds / DT) && !condition(); i++) step();
  assert.ok(condition(), `condition was not met within ${seconds}s`);
}

function inside(a, m) {
  return a.x >= m.x - 1e-8 && a.y >= m.y - 1e-8 &&
    a.x + a.w <= m.x + m.w + 1e-8 && a.y + a.h <= m.y + m.h + 1e-8;
}

function stageWorld(stageNumber, onEvent) {
  const world = new GameWorld({
    progression: createProgressionSystem({ storage: null }), onEvent,
  }).startStage('stage' + stageNumber);
  world.player.x = world.level.arena.triggerX + 1;
  world.step();
  assert.equal(world.checkpointMode, 'boss_door');
  return world;
}

function worldHit(world, damage) {
  const { x, y, w, h } = world.boss.body;
  world.spawnHitbox({ team: 'player', tag: 'star', damage, stagger: 0, x, y, w, h });
  world.step();
}

function arenaFloor(level) {
  return level.platforms.filter(tile => tile.arenaPart).map(({ id, kind, x, y, w, h }) =>
    ({ id, kind, x, y, w, h }));
}

for (const [index, [id, hp, sprites, thresholds]] of roster.entries()) {
  test(`${id} warns each release, recovers and offers recurring pink counters in every phase`, () => {
    const encounter = rehearsal(id);
    const { body, telegraphs, releases } = encounter;
    assert.equal(body.hp, hp);
    assert.equal(body.maxHp, hp);
    assert.equal(body.phaseCount, sprites.length);
    assert.equal(body.anchor, id === 'steam_airship' ? 'center' : 'bottom-center');
    for (let phase = 1; phase <= sprites.length; phase++) {
      const start = encounter.level.time;
      let lastPink = start, pinks = 0, squash = false, recovered = false, sawActive = false;
      const states = new Set();
      for (let tick = 0; tick < 14 / DT; tick++) {
        const previous = telegraphs.slice(), count = releases.length;
        encounter.step();
        states.add(body.state);
        if (telegraphs.length) squash ||= Math.abs(body.scaleX - 1) > 0.07 || Math.abs(body.scaleY - 1) > 0.07;
        if (body.state === 'active') sawActive = true;
        if (sawActive && body.state === 'recover' && !telegraphs.length) recovered = true;
        for (const marker of telegraphs) {
          const { x, y, w, h, kind, progress } = marker;
          assert.ok([x, y, w, h, progress].every(Number.isFinite));
          assert.ok(w > 0 && h > 0 && progress >= 0 && progress <= 1);
          assert.ok(kind === 'pink' || kind === 'column');
          const prior = previous.find(m => m.x === x && m.y === y && m.w === w && m.h === h && m.kind === kind);
          if (prior) assert.ok(progress >= prior.progress);
        }
        for (const attack of releases.slice(count)) {
          assert.ok(previous.some(m => m.kind === (attack.isPinkParry ? 'pink' : 'column') &&
            inside(attack, m) && m.progress >= 0.95), `${id} phase ${phase} released outside its warning`);
          if (!attack.isPinkParry) continue;
          assert.equal(attack.kind, 'projectile');
          assert.equal(attack.team, 'hostile');
          assert.equal(attack.tag, 'star');
          assert.equal(attack.canInhale, true);
          assert.ok(encounter.level.time - lastPink <= 6.5);
          lastPink = encounter.level.time;
          pinks++;
        }
      }
      assert.ok(pinks >= 2);
      assert.ok(squash && recovered && states.has('warn') && states.has('active'));
      assert.equal(body.phase, phase);
      assert.equal(body.spriteKey, sprites[phase - 1]);
      if (thresholds[phase - 1]) encounter.takeHit(hit(body.hp - thresholds[phase - 1]));
    }
  });

  test(`${id} turns stagger 8 into a 1.35s punish window and cancels the warning`, () => {
    const encounter = rehearsal(id);
    const { body, telegraphs, releases, effects } = encounter;
    until(encounter.step, () => telegraphs.length > 0);
    assert.equal(encounter.takeHit({ ...hit(6, 6), tag: 'super_pink_star' }), true);
    assert.equal(body.stagger, 6);
    assert.equal(body.state, 'warn');
    assert.equal(encounter.takeHit(hit(1, 2)), true);
    assert.equal(body.state, 'stunned');
    assert.equal(body.stunned, 1.35);
    assert.equal(body.stagger, 0);
    assert.equal(telegraphs.length, 0);
    assert.ok(effects.some(([kind]) => kind === 'burst'));
    const pose = body.scaleX;
    const count = releases.length;
    encounter.step();
    assert.notEqual(body.scaleX, pose);
    for (let i = 1; i < 80; i++) encounter.step();
    assert.equal(body.state, 'stunned');
    encounter.step();
    assert.equal(body.state, 'recover');
    assert.equal(body.stunned, 0);
    assert.equal(releases.length, count);
    until(encounter.step, () => telegraphs.length > 0);
    encounter.dispose();
    assert.equal(telegraphs.length, 0);
    assert.equal(encounter.takeHit(hit(1)), false);
    for (let i = 0; i < 120; i++) encounter.step();
    assert.equal(releases.length, count);
  });

  test(`${id} changes phase at its exact HP thresholds, retries synchronously, and clears once`, () => {
    const events = [];
    const world = stageWorld(index + 1, event => events.push(event));
    const old = world.boss, level = world.level, { body } = old;
    const arena = world.level.arena;
    const initialFloor = arenaFloor(level);
    const entrance = level.platforms.find(t => t.kind === 'solid' && !t.arenaPart &&
      t.x <= arena.spawn.x && t.x + t.w >= arena.spawn.x + world.player.w && t.y === 584);
    assert.ok(entrance);
    for (const [i, threshold] of thresholds.entries()) {
      worldHit(world, body.hp - threshold - 1);
      assert.equal(body.phase, i + 1);
      worldHit(world, 1);
      assert.equal(body.hp, threshold);
      assert.equal(body.phase, i + 2);
      assert.equal(body.spriteKey, sprites[i + 1]);
    }
    assert.deepEqual(events.filter(e => e.type === 'bossPhase').map(e => e.phase),
      thresholds.map((_, i) => i + 2));

    const transforms = id === 'clockwork_penguin' || id === 'star_hammer_king';
    const platforms = level.platforms.filter(p => p.arenaPart);
    assert.ok(level.platforms.includes(entrance));
    assert.equal(events.filter(e => e.type === 'arenaChange').length, Number(transforms));
    if (transforms) assertRafts(world, platforms, entrance);
    else assert.deepEqual(arenaFloor(level), initialFloor);

    until(() => world.step(), () => old.telegraphs.length > 0 && world.attacks.length > 0);
    world.player.mouthfulType = 'super_pink_star';
    world.player.invulnerable = 0;
    world.damagePlayer(world.player.hp, 'test');
    assert.equal(world.mode, 'defeat');
    assert.equal(world.progressCard.phase, sprites.length);
    close(world.progressCard.progress, 1 - body.hp / hp);
    const ticks = world.ticks, time = world.stageStats.time;
    assert.equal(world.retry(), true);
    assert.equal(world.mode, 'playing');
    assert.equal(world.ticks, ticks);
    assert.equal(world.stageStats.time, time);
    assert.equal(world.stageStats.retries, 1);
    assert.equal(world.level.time, 0);
    assert.notEqual(world.level, level);
    assert.notEqual(world.boss, old);
    assert.equal(old.telegraphs.length, 0);
    assert.deepEqual(arenaFloor(world.level), initialFloor);
    assert.equal(world.boss.telegraphs.length, 0);
    assert.equal(world.boss.body.hp, hp);
    assert.equal(world.boss.body.phase, 1);
    assert.equal(world.boss.body.spriteKey, sprites[0]);
    assert.equal(world.boss.body.stagger, 0);
    assert.equal(world.boss.body.stunned, 0);
    assert.equal(world.player.hp, world.player.maxHearts);
    assert.equal(world.player.mouthfulType, null);
    assert.equal(world.attacks.length, 0);

    worldHit(world, hp + 20);
    assert.equal(world.boss.body.hp, 0);
    assert.equal(world.boss.body.state, 'defeated');
    assert.equal(world.boss.takeHit(hit(1)), false);
    assert.equal(world.mode, 'clear');
    assert.equal(world.progression.state.best[world.stage.id].rank, world.result.rank);
    world.step();
    assert.equal(events.filter(e => e.type === 'clear').length, 1);
  });

  test(`${id} supplies a real inhale and Super Pink Star to a neutral player`, () => {
    const world = stageWorld(index + 1);
    const p = world.player;
    assert.equal(p.ability, 'neutral');
    const inhale = { held: { action: true } };
    until(() => world.step(inhale), () => p.mouthfulType === 'super_pink_star');
    if (id === 'steam_airship') {
      world.step({ held: { jump: true }, pressed: { jump: true } });
      for (let i = 0; i < 11; i++) world.step({ held: { jump: true } });
    }
    world.step({ ...inhale, pressed: { action: true } });
    const star = world.attacks.find(a => a.team === 'player' && a.tag === 'super_pink_star');
    assert.ok(star);
    assert.equal(star.damage, 6);
    assert.equal(star.stagger, 6);
    assert.equal(world.stageStats.pinkParries, 1);
    until(() => world.step(), () => world.boss.body.hp === hp - 6, star.ttl);
    assert.equal(world.boss.body.stagger, 6);
  });
}

function assertRafts(world, platforms, entrance) {
  const arena = world.level.arena;
  assert.equal(new Set(platforms.map(t => t.id)).size, 3);
  const maxJump = RULES.jumpSpeed ** 2 / (2 * RULES.gravity);
  for (const [i, tile] of platforms.entries()) {
    assert.equal(tile.kind, 'moving');
    assert.ok(tile.id && tile.w > 0 && tile.h > 0);
    const { dx, dy, period, phase } = tile.motion;
    assert.ok([dx, dy, period, phase].every(Number.isFinite) && period > 0);
    assert.ok(tile.baseX - Math.abs(dx) > entrance.x + entrance.w);
    assert.ok(tile.baseX + tile.w + Math.abs(dx) <= arena.x + arena.w - 140);
    const prior = platforms[i - 1] ?? entrance;
    const gap = tile.baseX + Math.abs(dx) -
      ((prior.baseX ?? prior.x) + prior.w - Math.abs(prior.motion?.dx ?? 0));
    const rise = (prior.baseY ?? prior.y) + Math.abs(prior.motion?.dy ?? 0) - tile.baseY + Math.abs(dy);
    assert.ok(gap <= 145 && rise < maxJump);
  }
  const before = platforms.map(t => [t.x, t.y]);
  for (let i = 0; i < 16; i++) world.step();
  assert.ok(platforms.every((p, i) => p.x !== before[i][0] && p.y !== before[i][1]));
}

test('a stunned boss takes Super Pink Star damage without extending stun or banking stagger', () => {
  const encounter = rehearsal('star_hammer_king');
  const { body } = encounter;
  encounter.takeHit(hit(1, 8));
  encounter.step();
  const remaining = body.stunned;
  for (let i = 0; i < 2; i++) {
    assert.ok(encounter.takeHit({ ...hit(6, 6), tag: 'super_pink_star' }));
    assert.equal(body.stunned, remaining);
    assert.equal(body.stagger, 0);
    assert.equal(body.state, 'stunned');
  }
  assert.equal(body.hp, 11);
  assert.equal(body.phase, 2);
  until(encounter.step, () => body.state === 'recover');
  encounter.takeHit(hit(1, 6));
  assert.equal(body.stagger, 6);
});

for (const [id, phase, phaseDamage] of [['clockwork_penguin', 2, 9], ['star_hammer_king', 3, 16]]) {
  test(`${id} completes raft placement and rides the raft through stun recovery`, () => {
    const encounter = rehearsal(id);
    const { body, level, telegraphs, releases } = encounter;
    encounter.takeHit(hit(phaseDamage, 8));
    assert.equal(body.phase, phase);
    assert.equal(body.state, 'stunned');
    assert.equal(level.platforms.length, 3);
    until(encounter.step, () => body.groundId !== null, 0.7);
    assert.ok(body.stunned > 0);
    assert.ok(body.onGround);
    const raft = level.platforms.find(tile => tile.id === body.groundId);

    function checkSupport() {
      assert.equal(body.groundId, raft.id);
      close(body.x + body.w / 2, raft.x + raft.w / 2);
      close(body.y + body.h, raft.y);
      assert.equal(telegraphs.length, 0);
      assert.equal(releases.length, 0);
      assert.equal(body.stagger, 0);
    }

    checkSupport();
    const { x, y } = body;
    encounter.takeHit(hit(1, 8));
    until(() => {
      encounter.step();
      checkSupport();
    }, () => body.stunned === 0, 1.35);
    assert.notEqual(body.x, x);
    assert.notEqual(body.y, y);
    assert.equal(body.state, 'recover');
    encounter.step();
    checkSupport();
  });
}

test('a falling player can stomp an airship star and bounce toward the hull', () => {
  const world = stageWorld(3);
  until(() => world.step(), () => world.attacks.some(a => a.isPinkParry));
  const star = world.attacks.find(a => a.isPinkParry);
  const p = world.player;
  Object.assign(p, { x: star.x, y: star.y - p.h - 2, vy: 240, onGround: false, groundId: null });
  world.step();
  assert.ok(star.dead);
  assert.equal(world.stageStats.pinkParries, 1);
  assert.equal(p.vy, -RULES.parrySpeed);
  assert.equal(p.airPuffsLeft, p.maxAirPuffs);
});

test('the penguin offers a safe back stomp on the brake star', () => {
  const world = stageWorld(2);
  const { body } = world.boss;
  const initialX = body.x;
  until(() => world.step(), () => body.x < initialX && world.attacks.some(a => a.isPinkParry && a.vx > 0));
  const star = world.attacks.find(a => a.isPinkParry && a.vx > 0);
  assert.ok(star.x < body.x + body.w, 'the star starts on the back of the coat');
  const p = world.player;
  const hearts = p.hp;
  Object.assign(p, { x: star.x + 2, y: star.y - p.h - 2, vy: 240, onGround: false, groundId: null });
  world.step();
  assert.ok(star.dead);
  assert.equal(world.stageStats.pinkParries, 1);
  assert.equal(p.hp, hearts);
  assert.equal(p.vy, -RULES.parrySpeed);
});
