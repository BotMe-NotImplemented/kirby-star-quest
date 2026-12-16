import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITIES, DT, RULES } from '../src/config/constants.js';
import { EMPTY_INPUT } from '../src/engine/input.js';
import { createBody } from '../src/engine/physics.js';
import { GameWorld } from '../src/game/GameWorld.js';
import { createPlayerController } from '../src/player/index.js';
import { createProgressionSystem } from '../src/systems/index.js';

const press = (name, held = {}) => ({ held: { ...held, [name]: true }, pressed: { [name]: true }, released: {} });
const hold = (...names) => ({ ...EMPTY_INPUT, held: Object.fromEntries(names.map(name => [name, true])) });
const ticks = (count, step) => { for (let i = 0; i < count; i++) step(); };
const rect = (id, kind, x, y, w, h) => ({ id, kind, x, y, w, h });

function makeRoom() {
  return {
    id: 'w1-fixture', width: 2000, height: 750, pitY: 770, time: 0,
    spawn: { x: 200, y: 448 }, arena: null,
    platforms: [rect('floor', 'solid', 0, 500, 2000, 200)],
    zones: [], cannons: [], puzzles: [], enemies: [], collectibles: [], portals: [], traps: [], signs: [],
  };
}

function unit({ ability = 'neutral', tier = 1 } = {}) {
  const level = makeRoom(), attacks = [], bursts = [], sounds = [], shakes = [];
  function register(kind, spec) {
    const hit = { kind, ...spec, hitIds: new Set() };
    attacks.push(hit);
    return hit;
  }
  const controller = createPlayerController({
    level,
    spawnHitbox: spec => register('melee', spec),
    spawnProjectile: spec => register('projectile', spec),
    burst: (...args) => bursts.push(args),
    play: id => sounds.push(id),
    shake: (...args) => shakes.push(args),
  });
  const p = controller.player;
  const loadout = {
    maxHearts: 5, maxAirPuffs: 3, tiers: Object.fromEntries(ABILITIES.map(tag => [tag, tag === ability ? tier : 1])),
  };
  controller.reset(level.spawn, loadout);
  p.ability = ability;
  const step = (input = EMPTY_INPUT) => controller.update(DT, input);
  step();
  bursts.length = 0;
  return { p, controller, loadout, level, step, attacks, bursts, sounds, shakes };
}

function world(ability = 'neutral', tier = 1) {
  const progression = createProgressionSystem({ storage: null });
  if (tier === 2) {
    progression.reward({ scrolls: 1 });
    assert.equal(progression.buy(ability), true);
  }
  const g = new GameWorld({
    progression,
    audio: { play() {}, scene() {} },
    levels: {
      STAGES: [{ id: 'stage1', bossId: 'tree_elder', parSeconds: 90 }],
      createStage: makeRoom, updateLevel() {}, onPuzzleHit() {}, onEnemyDefeated() {},
    },
  }).startStage('stage1');
  g.player.ability = ability;
  return g;
}

function enemy(id, x, y, extra = {}) {
  return createBody({ id, x, y, w: 30, h: 38, hp: 20, ...extra });
}

test('flame breath and fireball give way to a faster piercing dragon surge and ember burst', () => {
  const basic = unit({ ability: 'flame' });
  basic.step(press('action'));
  const [breath, fireball] = basic.attacks;
  assert.equal(breath.kind, 'melee');
  assert.equal(fireball.kind, 'projectile');
  assert.equal(breath.hitIds, fireball.hitIds);
  assert.equal(basic.p.spriteKey, 'kirby_flame');
  assert.equal(basic.sounds.at(-1), 'attack');
  ticks(12, () => basic.step(hold('action')));
  assert.equal(basic.attacks.length, 4, 'holding Flame repeats as soon as the rapid cooldown ends');

  const evolved = unit({ ability: 'flame', tier: 2 });
  evolved.step(press('action'));
  const [surge] = evolved.attacks;
  assert.equal(evolved.attacks.length, 1);
  assert.equal(surge.tag, 'flame');
  assert.ok(surge.pierce && surge.w > fireball.w && surge.vx > fireball.vx);
  assert.ok(surge.damage > fireball.damage && surge.stagger > 1);
  assert.ok(evolved.bursts.some(([, y, , count]) => y >= evolved.p.y + 45 && count >= 10));
});

test('sword chains three distinct presses, accepts one buffered press and resets after a pause', () => {
  const { attacks, p, step } = unit({ ability: 'sword' });
  step(press('action'));
  const [slash] = attacks;
  assert.equal(p.spriteKey, 'kirby_sword');
  ticks(7, () => step(hold('action')));
  step(press('action'));
  assert.equal(attacks.length, 1, 'a buffered press waits for recovery');
  ticks(4, step);
  const [, rise] = attacks;
  assert.ok(rise.y < slash.y && rise.h > slash.h && rise.w > slash.w);
  ticks(15, step);
  step(press('action'));
  const [, , cleave] = attacks;
  assert.ok(cleave.w > rise.w && cleave.damage > rise.damage);
  ticks(44, () => step(hold('action')));
  assert.equal(attacks.length, 3, 'a held sword button does not advance the combo');
  step(press('action'));
  assert.equal(attacks[3].w, slash.w);
  ticks(15, step);
  step(press('jump'));
  step(press('action', { left: true }));
  const air = attacks.at(-1);
  assert.ok(air.x < p.x && air.x + air.w > p.x + p.w);
  assert.ok(air.y < p.y && air.y + air.h > p.y + p.h);
  assert.equal(air.move, 'sword_wheel');
  assert.equal(air.facing, -1);
  assert.equal(air.tag, 'sword');
});

test('the expanded Starlight arc fires a piercing beam only at full HP', () => {
  const full = unit({ ability: 'sword', tier: 2 });
  full.step(press('action', { left: true }));
  const [arc, beam] = full.attacks;
  assert.equal(arc.kind, 'melee');
  assert.ok(arc.pierce && arc.w > 129 && arc.damage > 3);
  assert.equal(beam.kind, 'projectile');
  assert.ok(beam.tag === 'sword' && beam.pierce && beam.vx < 0);
  assert.equal(arc.hitIds, beam.hitIds);

  const injured = unit({ ability: 'sword', tier: 2 });
  injured.p.hp--;
  injured.step(press('action'));
  assert.equal(injured.attacks.length, 1);
  assert.equal(injured.attacks[0].damage, arc.damage);
});

test('ice has a short chill aura and evolves into a wide wave with high and low shards', () => {
  const basic = unit({ ability: 'ice' });
  basic.step(press('action'));
  const [aura, crystal] = basic.attacks;
  assert.equal(aura.kind, 'melee');
  assert.ok(aura.follow && aura.y + aura.h > basic.p.y + basic.p.h);
  assert.equal(crystal.kind, 'projectile');
  assert.equal(crystal.tag, 'ice');
  assert.equal(basic.p.spriteKey, 'kirby_ice');

  const evolved = unit({ ability: 'ice', tier: 2 });
  evolved.step(press('action'));
  const [wave, high, low] = evolved.attacks;
  assert.equal(evolved.attacks.length, 3);
  assert.ok(evolved.attacks.every(hit => hit.tag === 'ice' && hit.pierce && hit.hitIds === wave.hitIds));
  assert.ok(wave.w > crystal.w && wave.h > crystal.h);
  assert.ok(high.y < low.y && high.vy < 0 && low.vy > 0 && high.vx > 0 && low.vx > 0);
});

test('hammer goes from a close slam to a heavier overhead smash and ground spark', () => {
  const basic = unit({ ability: 'hammer' });
  basic.step(press('action'));
  const [slam] = basic.attacks;
  assert.equal(slam.kind, 'melee');
  assert.equal(slam.damage, 3);
  assert.deepEqual(basic.shakes, [[4, 0.1]]);
  assert.equal(basic.p.spriteKey, 'kirby_hammer');

  const evolved = unit({ ability: 'hammer', tier: 2 });
  evolved.step(press('action'));
  const [smash, spark] = evolved.attacks;
  assert.ok(smash.pierce && smash.damage > slam.damage && smash.stagger > slam.stagger);
  assert.ok(smash.y < slam.y && smash.w > slam.w);
  assert.equal(spark.spriteKey, 'prop_dream_star');
  assert.ok(spark.vx > 0 && spark.y + spark.h === evolved.p.y + evolved.p.h);
  assert.equal(spark.hitIds, smash.hitIds);
});

for (const tier of [1, 2]) {
  test('matching attacks solve the elemental puzzle receivers at tier ' + tier, () => {
    const receivers = { flame: ['fuse', 'torch', 'iceWall'], sword: ['rope', 'vine'], hammer: ['stake', 'crate'] };
    for (const [tag, kinds] of Object.entries(receivers)) {
      const g = world(tag, tier), p = g.player;
      g.level.puzzles = kinds.map((kind, i) => rect(kind, kind, p.x + 54 + 29 * i, p.y + 15, 16, 37));
      g.level.puzzles.push(rect('wrong', tag === 'flame' ? 'rope' : 'torch', p.x + 57, p.y + 15, 16, 37));
      g.step(press('action'));
      assert.ok(g.attacks.length && g.attacks.every(a => a.tag === tag));
      ticks(15, () => g.step());
      assert.ok(g.level.puzzles.slice(0, -1).every(q => q.solved), tag);
      assert.ok(!g.level.puzzles.at(-1).solved);
      assert.equal(p.hp, p.maxHearts);
    }
  });

  test('ice freezes enemies and water/magma, and a frozen enemy remains kickable at tier ' + tier, () => {
    const g = world('ice', tier), p = g.player;
    const block = enemy('donor', p.x + 65, p.y + 14);
    g.level.enemies.push(block);
    g.level.zones = ['water', 'magma'].map((kind, i) => rect(kind, kind, p.x + 100 + 105 * i, 500, 54, 60));
    g.step(press('action'));
    assert.ok(block.frozen);
    ticks(20, () => g.step());
    assert.ok(g.level.zones.every(z => z.frozenFor > 0));
    assert.deepEqual(g.level.platforms.filter(t => t.kind === 'iceCrust').map(t => t.id), ['crust:water', 'crust:magma']);
    const target = enemy('target', block.x + 52, block.y);
    g.level.enemies.push(target);
    p.x = block.x - 20;
    g.step();
    assert.ok(block.vx > 0);
    ticks(5, () => g.step());
    assert.equal(target.dead, true);
  });
}

test('one tier-2 sword press hits a near target once and carries the beam to a distant target', () => {
  const g = world('sword', 2), p = g.player;
  const close = enemy('close', p.x + 62, p.y + 10);
  const distant = enemy('distant', p.x + 290, p.y + 10);
  g.level.enemies.push(close, distant);
  g.step(press('action'));
  assert.equal(close.hp, 16);
  ticks(24, () => g.step());
  assert.equal(close.hp, 16);
  assert.equal(distant.hp, 17);
});

test('the meteor hammer respects boss shield and applies full damage and stagger once unshielded', () => {
  const g = world('hammer', 2);
  g.level.arena = { x: 500, w: 1150, triggerX: 500, spawn: { x: 530, y: 448 }, bossId: 'tree_elder' };
  g.enterBoss();
  assert.equal(g.player.tiers.hammer, 2);
  const b = g.boss.body;
  b.shielded = false;
  for (const m of g.boss.mechanisms ?? []) m.active = false;
  g.player.x = b.x - 75;
  g.step(press('attack'));
  assert.equal(b.hp, b.maxHp - 6);
  assert.equal(b.stagger, 7);
  ticks(20, () => g.step());
  assert.equal(b.hp, b.maxHp - 6);
  assert.equal(b.stagger, 7);
});

test('the inhale box follows movement and facing, and dedicated Inhale works directly even while equipped', () => {
  const { controller, p, step, bursts, sounds, attacks } = unit();
  assert.equal(controller.takeMouthful('flame'), false);
  step(hold('inhale', 'right'));
  assert.equal(p.spriteKey, 'kirby_inhale');
  assert.ok(Math.abs(p.intake.x + p.intake.w - p.x - p.w - 159) < 1e-7);
  const right = p.intake;
  step(hold('inhale', 'left'));
  assert.equal(p.facing, -1);
  assert.ok(Math.abs(p.x - p.intake.x - 159) < 1e-7);
  assert.ok(p.intake.x < right.x && p.intake.y < p.y);
  ticks(8, () => step(hold('inhale')));
  assert.ok(bursts.length >= 3 && new Set(bursts.map(([, y]) => y)).size > 1);

  assert.equal(controller.takeMouthful('flame'), true);
  assert.equal(controller.takeMouthful('ice'), false);
  assert.equal(p.intake, null);
  assert.equal(p.spriteKey, 'kirby_mouthful');
  assert.ok(p.scaleX >= 1.13);
  step(press('down'));
  assert.equal(p.ability, 'flame');
  assert.equal(p.mouthfulType, null);
  assert.equal(sounds.at(-1), 'item');
  assert.ok(bursts.at(-1)[3] > 10);

  step(press('attack'));
  assert.equal(p.inhaling, false);
  assert.ok(attacks.every(a => a.tag === 'flame'));
  // Dedicated inhale works directly without holding Up even while wearing Flame!
  step(hold('inhale'));
  assert.equal(p.inhaling, true);
  assert.equal(p.directInhale, true);
  assert.equal(controller.takeMouthful('neutral'), true);
  assert.equal(p.ability, 'flame');
  step(press('down'));
  assert.equal(p.ability, 'flame');
  assert.equal(p.mouthfulType, null);
  step(press('drop'));
  assert.equal(p.ability, 'neutral');
  assert.ok(bursts.at(-1)[3] > 10);
});

test('world inhale accepts one donor, holding Action keeps it, and a new Action edge delegates spit', () => {
  const g = world(), p = g.player;
  const near = enemy('near', p.x + 85, p.y + 10, { copyTag: 'hammer' });
  const far = enemy('far', p.x + 175, p.y + 10, { copyTag: 'sword' });
  g.level.enemies.push(near, far);
  g.step(press('action'));
  assert.equal(p.mouthfulType, 'hammer');
  assert.ok(near.dead && !far.dead);
  ticks(4, () => g.step(hold('action')));
  assert.equal(p.mouthfulType, 'hammer');
  assert.equal(g.attacks.length, 0);
  g.step(press('action'));
  assert.equal(p.mouthfulType, null);
  assert.equal(g.attacks[0].tag, 'star');
});

test('each donor equips its copy and can attack in the air with all puffs spent', () => {
  for (const ability of ABILITIES) {
    const g = world(), p = g.player;
    const donor = enemy('donor', p.x + 110, p.y, { copyTag: ability });
    g.level.enemies.push(donor);
    g.step(press('action'));
    assert.equal(p.mouthfulType, ability);
    g.step(press('down'));
    assert.equal(p.ability, ability);
    assert.equal(p.mouthfulType, null);
    g.step(press('jump'));
    p.airPuffsLeft = 0;
    g.step(press('action'));
    assert.ok(!p.onGround && g.attacks.some(a => a.tag === ability));
    assert.equal(p.airPuffsLeft, 0);
  }
});

test('a captured pink star survives both Down and discarding the equipped copy', () => {
  const g = world('flame'), p = g.player;
  g.level.enemies.push(enemy('closer', p.x + 68, p.y, { copyTag: 'sword' }));
  const pink = g.spawnProjectile({
    team: 'hostile', isPinkParry: true, x: p.x + 145, y: p.y, w: 32, h: 32,
  });
  g.step(press('action', { up: true }));
  assert.ok(pink.dead);
  assert.equal(p.mouthfulType, 'super_pink_star');
  assert.equal(g.stageStats.pinkParries, 0);
  g.step(press('down'));
  g.step(press('drop'));
  assert.equal(p.ability, 'neutral');
  assert.equal(p.mouthfulType, 'super_pink_star');
  g.step(press('action'));
  assert.equal(p.mouthfulType, null);
  assert.equal(g.attacks[0].tag, 'super_pink_star');
  assert.equal(g.stageStats.pinkParries, 1);
});

test('slide locks facing, leaves dust, and carries a low forward hitbox with the equipped tag', () => {
  const { p, step, attacks, bursts } = unit({ ability: 'sword' });
  const x = p.x;
  step(press('slide', { left: true }));
  const [hit] = attacks;
  assert.equal(p.state, 'slide');
  assert.ok(p.vx < -500 && p.scaleY < 0.74);
  assert.ok(hit.follow && hit.x < x && hit.y >= p.y + p.h / 2);
  assert.equal(hit.y + hit.h, p.y + p.h);
  assert.equal(hit.tag, 'sword');
  ticks(4, () => step(hold('right')));
  assert.equal(p.facing, -1);
  assert.ok(bursts.length >= 2);
  step(press('jump'));
  assert.ok(!p.slideTime && hit.dead && p.state === 'jump');

  const g = world();
  const target = enemy('target', g.player.x + 78, g.player.y + 14);
  g.level.enemies.push(target);
  const before = g.player.x;
  g.step(press('slide'));
  const [neutral] = g.attacks;
  assert.equal(neutral.tag, 'neutral');
  assert.equal(neutral.x - neutral.prevX, g.player.x - before);
  assert.equal(target.hp, 19);
  ticks(20, () => g.step());
  assert.equal(target.hp, 19);
  assert.equal(g.attacks.length, 0);
});

test('three fresh air puffs expand the body and preserve a fixed-step fall cap without a held button', () => {
  const { p, step, sounds } = unit();
  Object.assign(p, { onGround: false, groundId: null, coyote: 0, y: 310 });
  for (const left of [2, 1, 0]) {
    step(press('jump'));
    assert.equal(p.airPuffsLeft, left);
    assert.equal(p.spriteKey, 'kirby_puff');
    assert.ok(p.scaleX > 1.12 && p.scaleY > 1.08);
    assert.ok(p.vy < -400);
    step({ ...EMPTY_INPUT, released: { jump: true } });
  }
  step(press('jump'));
  assert.equal(p.airPuffsLeft, 0);
  assert.equal(sounds.filter(sound => sound === 'puff').length, 3);
  p.vy = RULES.floatFall + 100;
  const y = p.y;
  step();
  assert.ok(Math.abs(p.vy - RULES.floatFall) < 1e-7);
  assert.ok(Math.abs(p.y - y - RULES.floatFall * DT) < 1e-7);
  ticks(55, step);
  assert.ok(p.onGround);
  assert.equal(p.airPuffsLeft, p.maxAirPuffs);
});

test('the airborne Jump-edge parry still works late in the window, and the window expires', () => {
  const g = world(), p = g.player;
  Object.assign(p, { y: 270, vy: -190, onGround: false, groundId: null, airPuffsLeft: 0 });
  g.step(press('jump'));
  assert.ok(p.parryWindow >= 0.21 && p.parryWindow <= 0.23);
  ticks(10, () => g.step(hold('jump')));
  const trap = rect('counter', 'pink', p.x + 15, p.y + 3, 30, 30);
  trap.isPinkParry = true;
  g.level.traps.push(trap);
  g.step(hold('jump'));
  assert.ok(trap.dead && p.vy < -900 && p.parryWindow === 0);
  assert.equal(p.airPuffsLeft, p.maxAirPuffs);
  assert.equal(g.stageStats.pinkParries, 1);

  const u = unit();
  u.p.y = 230;
  u.p.onGround = false;
  u.step(press('jump'));
  ticks(14, () => u.step(hold('jump')));
  assert.equal(u.p.parryWindow, 0);
});

test('jump and landing spring back to scale one without changing the collision body or reset identity', () => {
  const { controller, loadout, level, p, step, sounds, bursts } = unit();
  step(press('jump'));
  assert.ok(p.scaleX <= 0.87 && p.scaleY >= 1.15 && p.onGround === false);
  assert.equal(sounds.at(-1), 'jump');
  step({ ...EMPTY_INPUT, released: { jump: true } });
  assert.ok(p.vy > -RULES.jumpSpeed / 2);
  for (let i = 0; !p.onGround && i < 60; i++) {
    step();
    assert.ok(p.scaleX >= 0.78 && p.scaleX <= 1.28);
    assert.ok(p.scaleY >= 0.62 && p.scaleY <= 1.22);
    assert.deepEqual([p.w, p.h], [46, 52]);
  }
  assert.ok(p.onGround && p.scaleX >= 1.18 && p.scaleY <= 0.83);
  assert.ok(bursts.some(([, y]) => y >= p.y + p.h - 3));
  ticks(50, step);
  assert.ok(Math.abs(p.scaleX - 1) < 0.001 && Math.abs(p.scaleY - 1) < 0.001);
  controller.reset(level.spawn, { ...loadout, maxHearts: 6, maxAirPuffs: 4 });
  assert.equal(controller.player, p);
  assert.deepEqual([p.hp, p.airPuffsLeft, p.scaleX, p.scaleY], [6, 4, 1, 1]);
  assert.deepEqual(p.lastSafeAnchor, level.spawn);
  assert.equal(p.anchor, 'bottom-center');
});

test('V2 multi-move derivations: neutral air puff, flame stream/dash, sword pogo/spin, ice ring/lance, hammer wheel/flip & zero-frame cancels', () => {
  // 1) Neutral explicit Attack fires short-range Air Puff Pop (~113px, damage 1):
  const n = unit({ ability: 'neutral' });
  n.step(press('attack'));
  assert.equal(n.attacks.length, 2);
  assert.ok(n.attacks.every(a => a.move === 'air_puff' && a.damage === 1));

  // 2) Flame: Slide + Attack triggers Flame Dash with contact protection; Puff + Attack instant-cancels float:
  const f = unit({ ability: 'flame' });
  f.step(press('slide'));
  assert.ok(f.p.slideTime > 0 && f.p.invulnerable >= 0.16);
  f.step(press('attack'));
  assert.equal(f.attacks.at(-1).move, 'flame_dash');
  assert.ok(f.p.vx > 500 && f.p.invulnerable >= 0.22);
  // 0-frame Jump cancel out of Flame Dash / recovery:
  f.step(press('jump'));
  assert.equal(f.p.cooldown, 0);
  assert.ok(f.p.vy < -700);
  // Puff -> Attack instant exhale on same tick:
  f.step(press('jump'));
  assert.ok(f.p.floatTime > 0);
  f.step(press('attack'));
  assert.equal(f.p.floatTime, 0);

  // 3) Sword: Charged Spin Cleave (>=0.28s hold & release) + Down + Air Pogo Slash bounce:
  const s = unit({ ability: 'sword' });
  s.step(press('attack'));
  ticks(20, () => s.step(hold('attack')));
  s.step({ ...EMPTY_INPUT, released: { attack: true } });
  const spin = s.attacks.at(-1);
  assert.equal(spin.move, 'spin_cleave');
  assert.ok(spin.x < s.p.x && spin.x + spin.w > s.p.x + s.p.w && spin.damage >= 5);

  const gw = world('sword', 1);
  const foe = enemy('pogo-foe', gw.player.x + 6, 462, { hp: 8 });
  gw.level.enemies.push(foe);
  Object.assign(gw.player, { y: 395, vy: 180, onGround: false, groundId: null });
  gw.step(press('attack', { down: true }));
  assert.ok(gw.attacks.some(a => a.move === 'pogo_slash' && a.pogo));
  assert.ok(foe.hp < 8 && gw.player.vy < -700, 'downward pogo slash bounces Kirby upward');

  // 4) Ice: Air 360° Crystal Ice Ring + Slide -> Ice Skate Lance:
  const ice = unit({ ability: 'ice' });
  ice.step(press('jump'));
  ice.step(press('attack'));
  assert.equal(ice.attacks.at(-1).move, 'ice_ring');
  for (let i = 0; !ice.p.onGround && i < 60; i++) ice.step();
  ice.step(press('slide'));
  ice.step(press('attack'));
  assert.equal(ice.attacks.at(-1).move, 'ice_lance');

  // 5) Hammer: Air 360° Giant Hammer Wheel + Charged Blazing Grand Hammer Flip (>=0.32s hold & release) + 0-frame Slide cancel:
  const h = unit({ ability: 'hammer' });
  h.step(press('jump'));
  h.step(press('attack'));
  assert.equal(h.attacks.at(-1).move, 'hammer_wheel');
  for (let i = 0; !h.p.onGround && i < 60; i++) h.step();
  h.step(press('attack'));
  assert.ok(h.p.cooldown > 0);
  // 0-frame Slide cancel immediately overrides Hammer recovery cooldown!
  h.step(press('slide'));
  assert.equal(h.p.cooldown, 0);
  assert.ok(h.p.slideTime > 0);
  ticks(16, () => h.step());
  h.step(press('attack'));
  ticks(22, () => h.step(hold('attack')));
  h.step({ ...EMPTY_INPUT, released: { attack: true } });
  assert.ok(h.attacks.some(a => a.move === 'grand_hammer' && a.damage >= 7));

  // 6) Neutral enemy inhaled while wearing an ability keeps ability hat and spits Star Bullet:
  const keepHat = world('sword', 1);
  keepHat.level.enemies.push(enemy('waddle-1', keepHat.player.x + 70, keepHat.player.y, { copyTag: 'neutral', hp: 1 }));
  keepHat.step(press('inhale'));
  assert.equal(keepHat.player.mouthfulType, 'neutral');
  assert.equal(keepHat.player.ability, 'sword');
  keepHat.step(press('attack'));
  assert.equal(keepHat.player.mouthfulType, null);
  assert.equal(keepHat.player.ability, 'sword');
  assert.ok(keepHat.attacks.some(a => a.tag === 'star'));
});
