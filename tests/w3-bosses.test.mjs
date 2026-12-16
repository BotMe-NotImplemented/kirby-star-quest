import test from 'node:test';
import assert from 'node:assert/strict';
import { createBossEncounter } from '../src/bosses/index.js';
import { DT, RULES } from '../src/config/constants.js';
import { updatePlatforms } from '../src/engine/physics.js';
import { GameWorld } from '../src/game/GameWorld.js';
import { createProgressionSystem } from '../src/systems/index.js';

const roster = [
  ['tree_elder', 20, ['boss_tree_p1', 'boss_tree_p2'], [10], 4, 3.4],
  ['clockwork_penguin', 22, ['boss_penguin', 'boss_penguin'], [11], 4, 3.4],
  ['steam_airship', 22, ['boss_airship', 'boss_airship'], [11], 5, 3.5],
  ['star_hammer_king', 27, ['boss_king_p1', 'boss_king_p1', 'boss_king_p3'], [18, 9], 5, 3.6],
];

const arena = { x: 4080, y: 0, w: 1280, h: 720, spawn: { x: 4170, y: 532 } };
const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);
const hit = (damage, stagger = 0, extra = {}) => ({ team: 'player', damage, stagger, tag: 'star', ...extra });

function rehearsal(id) {
  const releases = [], effects = [];
  const level = { arena, platforms: [], time: 0 };
  const player = {
    ...arena.spawn, prevX: arena.spawn.x, prevY: arena.spawn.y,
    w: 46, h: 52, vx: 0, vy: 0, onGround: true, groundId: 'floor',
    maxAirPuffs: 3, airPuffsLeft: 3, invulnerable: 0, launchTime: 0,
  };
  const encounter = createBossEncounter(id, {
    level,
    player,
    spawnProjectile(spec) { return register(spec, 'projectile'); },
    spawnHitbox(spec) { return register(spec, 'melee'); },
    setArenaPlatforms(tiles) { level.platforms = tiles; },
    burst(...args) { effects.push(['burst', ...args]); },
    shake(...args) { effects.push(['shake', ...args]); },
    hitStop(...args) { effects.push(['hitStop', ...args]); },
    play(sfx) { effects.push(['play', sfx]); },
    emit(type, details) { effects.push(['emit', type, details]); },
  });
  function register(spec, kind) {
    const attack = { ...spec, kind };
    releases.push(attack);
    return attack;
  }
  return {
    encounter,
    get body() { return encounter.body; },
    get telegraphs() { return encounter.telegraphs; },
    get mechanisms() { return encounter.mechanisms; },
    get puzzleHint() { return encounter.puzzleHint; },
    releases,
    effects,
    level,
    player,
    takeHit: h => encounter.takeHit(h),
    onMechanismHit: (m, h) => encounter.onMechanismHit(m, h),
    onPlayerOverlapMechanism: (m, p, i) => encounter.onPlayerOverlapMechanism(m, p, i),
    dispose: () => encounter.dispose(),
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
  return a.x >= m.x - 1e-6 && a.y >= m.y - 1e-6 &&
    a.x + a.w <= m.x + m.w + 1e-6 && a.y + a.h <= m.y + m.h + 1e-6;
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

function worldOverrideHit(world, damage) {
  const { x, y, w, h } = world.boss.body;
  world.spawnHitbox({ team: 'player', tag: 'star', bypassShield: true, damage, stagger: 0, x, y, w, h });
  world.step();
}

function arenaFloor(level) {
  return level.platforms.filter(tile => tile.arenaPart).map(({ id, kind, x, y, w, h }) =>
    ({ id, kind, x, y, w, h }));
}

for (const [index, [id, hp, sprites, thresholds, breakDamage, stunTime]] of roster.entries()) {
  test(`${id} starts shielded with puzzle mechanisms & hint, telegraphs danmaku, and spawns pink parry <= 6.0s`, () => {
    const sim = rehearsal(id);
    const { body, telegraphs, mechanisms, releases } = sim;
    assert.equal(body.hp, hp);
    assert.equal(body.maxHp, hp);
    assert.equal(body.shielded, true);
    assert.equal(body.phaseCount, sprites.length);
    assert.equal(body.anchor, id === 'steam_airship' ? 'center' : 'bottom-center');
    assert.ok(typeof sim.puzzleHint === 'string' && sim.puzzleHint.length >= 8);
    assert.ok(mechanisms.length >= 1 && mechanisms.some(m => m.active));

    for (let phase = 1; phase <= sprites.length; phase++) {
      const start = sim.level.time;
      let firstPinkAt = null, lastPink = start, pinks = 0;
      let squash = false, recovered = false, sawActive = false;
      const states = new Set();

      assert.equal(body.shielded, true);
      assert.ok(mechanisms.some(m => m.active), `${id} phase ${phase} must expose active mechanisms`);

      for (let tick = 0; tick < Math.ceil(13.5 / DT); tick++) {
        const previous = telegraphs.slice(), count = releases.length;
        sim.step();
        states.add(body.state);
        if (telegraphs.length) squash ||= Math.abs(body.scaleX - 1) > 0.06 || Math.abs(body.scaleY - 1) > 0.06;
        if (body.state === 'active') sawActive = true;
        if (sawActive && body.state === 'recover' && !telegraphs.length) recovered = true;

        for (const marker of telegraphs) {
          const { x, y, w, h, kind, progress } = marker;
          assert.ok([x, y, w, h, progress].every(Number.isFinite));
          assert.ok(w > 0 && h > 0 && progress >= 0 && progress <= 1);
          assert.ok(kind === 'pink' || kind === 'column');
          const prior = previous.find(m => m.x === x && m.y === y && m.w === w && m.h === h && m.kind === kind);
          if (prior) assert.ok(progress >= prior.progress - 1e-8);
        }

        for (const attack of releases.slice(count)) {
          assert.ok(
            previous.some(m => m.kind === (attack.isPinkParry ? 'pink' : 'column') &&
              inside(attack, m) && m.progress >= 0.94),
            `${id} phase ${phase} released attack outside its telegraph warning`,
          );
          if (attack.kind === 'projectile') {
            const speed = Math.hypot(attack.vx ?? 0, attack.vy ?? 0);
            assert.ok(speed >= 150 && speed <= 375, `${id} bullet speed ${speed} out of fair dodging band`);
          }
          if (!attack.isPinkParry) continue;
          assert.equal(attack.kind, 'projectile');
          assert.equal(attack.team, 'hostile');
          assert.equal(attack.tag, 'star');
          assert.equal(attack.canInhale, true);
          firstPinkAt ??= sim.level.time - start;
          assert.ok(sim.level.time - lastPink <= 6.0, `${id} phase ${phase} pink gap exceeded 6.0s`);
          lastPink = sim.level.time;
          pinks++;
        }
      }

      assert.ok(firstPinkAt !== null && firstPinkAt <= 6.0, `${id} phase ${phase} first pink took ${firstPinkAt}s`);
      assert.ok(pinks >= 2, `${id} phase ${phase} spawned ${pinks} pink stars`);
      assert.ok(squash && recovered && states.has('warn') && states.has('active'));
      assert.equal(body.phase, phase);
      assert.equal(body.spriteKey, sprites[phase - 1]);

      if (thresholds[phase - 1]) {
        sim.takeHit(hit(body.hp - thresholds[phase - 1], 0, { bypassShield: true }));
      }
    }

    assert.ok(breakDamage >= 4 && stunTime >= 3.4);
  });

  test(`${id} caps mindless brute-force mashing to 1 chip damage and 0 stagger while shielded, and cleans up on dispose`, () => {
    const sim = rehearsal(id);
    const { body, telegraphs, mechanisms, releases } = sim;
    until(sim.step, () => telegraphs.length > 0);

    // Mindless heavy hits (Hammer / Sword / Flame / direct Super Star to shielded body) cap at 1 chip & 0 stagger
    assert.equal(sim.takeHit(hit(6, 7, { tag: 'hammer' })), true);
    assert.equal(body.hp, hp - 1);
    assert.equal(body.stagger, 0);
    assert.equal(body.shielded, true);
    assert.equal(body.stunned, 0);

    assert.equal(sim.takeHit(hit(8, 8, { tag: 'sword' })), true);
    assert.equal(body.hp, hp - 2);
    assert.equal(body.stagger, 0);
    assert.equal(body.shielded, true);
    assert.equal(body.state, 'warn');

    const count = releases.length;
    sim.dispose();
    assert.equal(telegraphs.length, 0);
    assert.equal(mechanisms.length, 0);
    assert.equal(sim.puzzleHint, '');
    assert.equal(sim.takeHit(hit(4)), false);
    for (let i = 0; i < 90; i++) sim.step();
    assert.equal(releases.length, count);
  });

  test(`${id} transitions phases at exact thresholds, retries synchronously resetting shields & mechanisms, and clears once`, () => {
    const events = [];
    const world = stageWorld(index + 1, event => events.push(event));
    const old = world.boss, level = world.level, { body } = old;
    const roomArena = world.level.arena;
    const initialFloor = arenaFloor(level);
    const entrance = level.platforms.find(t => t.kind === 'solid' && !t.arenaPart &&
      t.x <= roomArena.spawn.x && t.x + t.w >= roomArena.spawn.x + world.player.w && t.y === 584);
    assert.ok(entrance);
    assert.equal(body.shielded, true);

    for (const [i, threshold] of thresholds.entries()) {
      worldOverrideHit(world, body.hp - threshold - 1);
      assert.equal(body.phase, i + 1);
      worldOverrideHit(world, 1);
      assert.equal(body.hp, threshold);
      assert.equal(body.phase, i + 2);
      assert.equal(body.spriteKey, sprites[i + 1]);
      assert.equal(body.shielded, true);
      assert.ok(old.mechanisms.some(m => m.active));
    }
    assert.deepEqual(
      events.filter(e => e.type === 'bossPhase').map(e => e.phase),
      thresholds.map((_, i) => i + 2),
    );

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
    assert.equal(old.mechanisms.length, 0);
    assert.deepEqual(arenaFloor(world.level), initialFloor);
    assert.equal(world.boss.telegraphs.length, 0);
    assert.equal(world.boss.body.hp, hp);
    assert.equal(world.boss.body.phase, 1);
    assert.equal(world.boss.body.shielded, true);
    assert.ok(world.boss.mechanisms.some(m => m.active));
    assert.equal(world.boss.body.spriteKey, sprites[0]);
    assert.equal(world.boss.body.stagger, 0);
    assert.equal(world.boss.body.stunned, 0);
    assert.equal(world.player.hp, world.player.maxHearts);
    assert.equal(world.player.mouthfulType, null);
    assert.equal(world.attacks.length, 0);

    worldOverrideHit(world, hp + 20);
    assert.equal(world.boss.body.hp, 0);
    assert.equal(world.boss.body.state, 'defeated');
    assert.equal(world.boss.body.shielded, false);
    assert.equal(world.boss.takeHit(hit(1)), false);
    assert.equal(world.mode, 'clear');
    assert.equal(world.progression.state.best[world.stage.id].rank, world.result.rank);
    world.step();
    assert.equal(events.filter(e => e.type === 'clear').length, 1);
  });
}

function assertRafts(world, platforms, entrance) {
  const roomArena = world.level.arena;
  assert.equal(new Set(platforms.map(t => t.id)).size, 3);
  const maxJump = RULES.jumpSpeed ** 2 / (2 * RULES.gravity);
  for (const [i, tile] of platforms.entries()) {
    assert.equal(tile.kind, 'moving');
    assert.ok(tile.id && tile.w > 0 && tile.h > 0);
    const { dx, dy, period, phase } = tile.motion;
    assert.ok([dx, dy, period, phase].every(Number.isFinite) && period > 0);
    assert.ok(tile.baseX - Math.abs(dx) > entrance.x + entrance.w);
    assert.ok(tile.baseX + tile.w + Math.abs(dx) <= roomArena.x + roomArena.w - 140);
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

test('Boss 1 (tree_elder): Neutral Kirby inhales a Pink Sweet-Fruit and spits it into tree-mouth to shatter shield & punish', () => {
  const world = stageWorld(1);
  const p = world.player;
  const boss = world.boss;
  const { body } = boss;
  assert.equal(p.ability, 'neutral');
  assert.equal(body.shielded, true);
  assert.ok(boss.mechanisms.some(m => m.id === 'tree-mouth' && m.kind === 'mouth' && m.active));

  // Neutral Kirby holds Inhale (U) until capturing an incoming Pink Sweet-Fruit
  until(
    () => world.step({ held: { inhale: true }, pressed: { inhale: true } }),
    () => p.mouthfulType === 'super_pink_star',
    6.0,
  );
  world.step(); // release inhale cleanly
  p.facing = 1;
  world.step({ held: { attack: true }, pressed: { attack: true } });
  const star = world.attacks.find(a => a.team === 'player' && a.tag === 'super_pink_star');
  assert.ok(star, 'Neutral Kirby fired Super Pink Star');
  assert.equal(world.stageStats.pinkParries, 1);

  until(() => world.step(), () => !body.shielded, 1.5);
  assert.equal(body.shielded, false);
  assert.equal(body.hp, 16, '4 puzzle-break bonus damage applied cleanly without double-pierce');
  assert.ok(body.stunned >= 3.2, `expected >= 3.2s stun, got ${body.stunned}`);
  assert.match(boss.puzzleHint, /破防|眩晕/);
  assert.equal(boss.telegraphs.length, 0);

  // During stun punish window, full 100% damage applies without chip cap!
  const stunnedLeft = body.stunned;
  assert.equal(boss.takeHit(hit(4, 3, { tag: 'flame' })), true);
  assert.equal(body.hp, 12);
  close(body.stunned, stunnedLeft);

  // Once stun finishes, bark shield and mouth puzzle re-raise for the next cycle
  until(() => world.step(), () => body.stunned === 0, 4.0);
  assert.equal(body.shielded, true);
  assert.ok(boss.mechanisms.some(m => m.id === 'tree-mouth' && m.active));
});

test('Boss 2 (clockwork_penguin): Neutral Kirby solves Phase 1 True Hat shuffle and Phase 2 Dual Spotlight Switches on rafts', () => {
  const world = stageWorld(2);
  const p = world.player;
  const boss = world.boss;
  const { body } = boss;
  assert.equal(p.ability, 'neutral');
  assert.equal(body.shielded, true);

  const hats = boss.mechanisms.filter(m => m.kind === 'hat');
  assert.equal(hats.length, 3);
  const initialXs = hats.map(h => h.x);
  for (let i = 0; i < 30; i++) world.step();
  assert.ok(hats.some((h, i) => Math.abs(h.x - initialXs[i]) > 12), 'hats smoothly shuffle across arena floor');

  const trueHat = hats.find(h => h.gleam >= 0.5 && h.label === '发条真身');
  const decoyHat = hats.find(h => h !== trueHat);
  assert.ok(trueHat && decoyHat);

  // Stomping a decoy hat deactivates only that decoy, bounces Kirby safely without hurting him, and keeps shield up
  const hpBeforeDecoy = p.hp;
  Object.assign(p, {
    x: decoyHat.x + 12, y: decoyHat.y - p.h - 2,
    prevX: decoyHat.x + 12, prevY: decoyHat.y - p.h - 8,
    vy: 260, onGround: false, groundId: null,
  });
  world.step();
  assert.equal(decoyHat.active, false);
  assert.equal(body.shielded, true);
  assert.equal(p.hp, hpBeforeDecoy);
  assert.ok(p.vy <= -700);

  // Neutral Kirby stomps the glinting True Hat -> shatters shield for 4 bonus damage & 3.4s stun!
  until(() => world.step(), () => hats.every(h => !h.active || h.y === 584 - h.h), 1.5);
  Object.assign(p, {
    x: trueHat.x + 12, y: trueHat.y - p.h - 2,
    prevX: trueHat.x + 12, prevY: trueHat.y - p.h - 8,
    vy: 280, onGround: false, groundId: null,
  });
  world.step();
  assert.equal(body.shielded, false);
  assert.equal(body.hp, 18);
  assert.ok(body.stunned >= 3.2);

  // Advance into Phase 2 (hp <= 11): floor shatters into 3 moving rafts & 2 Spotlight Switches spawn
  worldOverrideHit(world, 7);
  assert.equal(body.hp, 11);
  assert.equal(body.phase, 2);
  assert.equal(body.shielded, true);
  const switches = boss.mechanisms.filter(m => m.kind === 'switch' && m.active);
  assert.equal(switches.length, 2);

  // Neutral Kirby aerial-bounces across both Spotlight Switches
  for (const sw of switches) {
    Object.assign(p, {
      x: sw.x + 4, y: sw.y - p.h + 4,
      prevX: sw.x + 4, prevY: sw.y - p.h - 6,
      vy: 240, onGround: false, groundId: null,
    });
    world.step();
    assert.ok(p.vy <= -700, 'Kirby bounces 760 px/s off spotlight switch');
  }
  assert.equal(body.shielded, false);
  assert.equal(body.hp, 7);
  assert.ok(body.stunned >= 3.2);

  // Verify Penguin finishes landing on his moving crystal-gear raft and rides it smoothly through stun recovery!
  until(() => world.step(), () => body.groundId !== null, 0.8);
  const raft = world.level.platforms.find(t => t.id === body.groundId);
  assert.ok(raft);
  const startPos = { x: body.x, y: body.y };
  until(() => {
    world.step();
    assert.equal(body.groundId, raft.id);
    close(body.x + body.w / 2, raft.x + raft.w / 2);
    close(body.y + body.h, raft.y);
  }, () => body.stunned === 0, 3.6);
  assert.notEqual(body.x, startPos.x);
  assert.equal(body.shielded, true);
});

test('Boss 3 (steam_airship): Neutral Kirby breaches armor via Deck Anti-Air Star Cannon AND via Super Pink Star Core Hatch snipe', () => {
  // Route 1: Human Cannonball via aa-cannon
  const world = stageWorld(3);
  const p = world.player;
  const boss = world.boss;
  const { body } = boss;
  assert.equal(p.ability, 'neutral');
  assert.equal(body.shielded, true);

  const cannon = boss.mechanisms.find(m => m.id === 'aa-cannon' && m.kind === 'cannon');
  const hatch = boss.mechanisms.find(m => m.id === 'core-hatch' && m.kind === 'hatch');
  assert.ok(cannon && hatch && cannon.active && hatch.active);

  // Wait until rotating cannon locks onto the cruising Airship
  until(() => world.step(), () => cannon.lit === true, 2.5);
  const cruiseY = body.y;
  Object.assign(p, { x: cannon.x + 8, y: cannon.y + cannon.h - p.h, onGround: true });
  world.step({ held: { jump: true }, pressed: { jump: true } });
  assert.ok(p.launchTime > 0 && p.invulnerable >= 0.75, 'Kirby launched with high speed and invulnerability');
  assert.ok(Math.hypot(p.vx, p.vy) >= 1000);

  until(() => world.step(), () => !body.shielded, 0.8);
  assert.equal(body.shielded, false);
  assert.equal(body.hp, 17, '5 puzzle-break bonus damage applied on cannonball breach');
  assert.ok(body.stunned >= 3.3);
  for (let i = 0; i < 18; i++) world.step();
  assert.ok(body.y > cruiseY + 45, 'stunned Airship drops low to deck height for easy melee/star punish');

  // Route 2: Retry synchronously, inhale a floating Pink Star-Mine, and snipe core-hatch!
  assert.equal(world.retry(), true);
  const boss2 = world.boss;
  assert.equal(boss2.body.shielded, true);
  assert.equal(boss2.body.hp, 22);
  until(
    () => world.step({ held: { inhale: true }, pressed: { inhale: true } }),
    () => world.player.mouthfulType === 'super_pink_star',
    6.0,
  );
  const hatch2 = boss2.mechanisms.find(m => m.id === 'core-hatch');
  Object.assign(world.player, {
    x: hatch2.x - 160,
    y: hatch2.y + hatch2.h / 2 - world.player.h / 2,
    vy: 0,
    facing: 1,
    onGround: false,
  });
  world.step({ held: { attack: true }, pressed: { attack: true } });
  until(() => world.step(), () => !boss2.body.shielded, 0.6);
  assert.equal(boss2.body.shielded, false);
  assert.equal(boss2.body.hp, 17);
  assert.ok(boss2.body.stunned >= 3.3);
});

test('Boss 4 (star_hammer_king): Neutral Kirby lights all 3 Constellation Orbs in Phase 1 & Phase 3 rafts to shatter Nightmare Shield', () => {
  const world = stageWorld(4);
  const p = world.player;
  const boss = world.boss;
  const { body } = boss;
  assert.equal(p.ability, 'neutral');
  assert.equal(body.hp, 27);
  assert.equal(body.shielded, true);

  const orbs = boss.mechanisms.filter(m => m.kind === 'orb');
  assert.equal(orbs.length, 3);

  // Neutral Kirby stomp-bounces across seal-1 -> seal-2 -> seal-3
  for (const [i, orb] of orbs.entries()) {
    Object.assign(p, {
      x: orb.x + 2, y: orb.y - p.h + 4,
      prevX: orb.x + 2, prevY: orb.y - p.h - 6,
      vy: 260, onGround: false, groundId: null,
    });
    world.step();
    assert.ok(p.vy <= -700, `Kirby bounced off seal-${i + 1}`);
    if (i < 2) {
      assert.equal(orb.lit, true);
      assert.equal(body.shielded, true);
    }
  }
  assert.equal(body.shielded, false);
  assert.equal(body.hp, 22, '5 bonus damage from Constellation Resonance');
  assert.ok(body.stunned >= 3.4);

  // Jump to Phase 3 (hp = 9, 3 cosmic moving star-rafts) and verify Constellation Triad + raft riding during stun!
  worldOverrideHit(world, 13);
  assert.equal(body.hp, 9);
  assert.equal(body.phase, 3);
  assert.equal(body.spriteKey, 'boss_king_p3');
  assert.equal(body.shielded, true);
  const phase3Orbs = boss.mechanisms.filter(m => m.kind === 'orb' && m.active);
  assert.equal(phase3Orbs.length, 3);
  assert.ok(phase3Orbs.every(o => !o.lit));

  for (const orb of phase3Orbs) {
    assert.equal(boss.onMechanismHit(orb, { team: 'player', tag: 'star', damage: 2 }), true);
  }
  assert.equal(body.shielded, false);
  assert.equal(body.hp, 4);
  assert.ok(body.stunned >= 3.4);

  until(() => world.step(), () => body.groundId !== null, 0.8);
  const raft = world.level.platforms.find(t => t.id === body.groundId);
  assert.ok(raft);
  const posBefore = { x: body.x, y: body.y };
  until(() => {
    world.step();
    assert.equal(body.groundId, raft.id);
    close(body.x + body.w / 2, raft.x + raft.w / 2);
    close(body.y + body.h, raft.y);
  }, () => body.stunned === 0, 3.8);
  assert.notEqual(body.x, posBefore.x);
  assert.equal(body.shielded, true);
});

test('a falling player can stomp an airship pink star-mine and bounce toward the hull', () => {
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

test('the penguin offers a safe back stomp on the coat-tail brake star', () => {
  const world = stageWorld(2);
  const { body } = world.boss;
  const initialX = body.x;
  until(() => world.step(), () => body.x < initialX && world.attacks.some(a => a.isPinkParry && a.vx > 0), 8.0);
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
