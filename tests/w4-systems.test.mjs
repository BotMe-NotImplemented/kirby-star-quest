import assert from 'node:assert/strict';
import test from 'node:test';
import { ASSET_MANIFEST } from '../src/config/assetManifest.js';
import {
  CARDS, LORE, WORKSHOP, computeStageRank, createAudioSystem, createProgressionSystem,
} from '../src/systems/index.js';

const SAVE_KEY = 'dream-star.p1.v1';
const blankSave = () => createProgressionSystem({ storage: null }).state;

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  const writes = [];
  return {
    writes,
    getItem: key => data.get(key) ?? null,
    setItem(key, value) {
      writes.push(key);
      data.set(key, value);
    },
  };
}

test('catalogs match workshop economics, manifest order, rarity and lore keys', () => {
  assert.deepEqual(WORKSHOP.map(({ id, cost, currency, limit }) => [id, cost, currency, limit]), [
    ['puffs', 12, 'coins', 1], ['hearts', 8, 'coins', 2],
    ['flame', 1, 'scrolls', 1], ['sword', 1, 'scrolls', 1], ['ice', 1, 'scrolls', 1], ['hammer', 1, 'scrolls', 1],
  ]);
  assert.deepEqual(WORKSHOP.slice(2).map(item => item.name), ['青焰飞龙', '星光大剑', '暴风雪王冠', '星陨重锤']);
  assert.deepEqual(CARDS.map(card => card.id), Object.keys(ASSET_MANIFEST).filter(key => key.startsWith('card_')));
  assert.deepEqual(CARDS.map(card => card.weight), [28, 13, 13, 13, 13, 9, 7, 4]);
  assert.deepEqual(CARDS.map(card => card.rare), [false, false, false, false, false, true, true, true]);
  assert.deepEqual(CARDS.map(card => card.name), [
    '噗噗星之卡比·乘星出发', '青焰飞龙·烈火冲锋', '星光大剑·虹光勇者', '暴风雪王冠·极光冰晶',
    '星陨重锤·满贯一击', '贪吃巨树长老·果园守卫', '发条魔术企鹅·冰晶礼帽', '星锤大王·梦魇星冠',
  ]);
  assert.deepEqual(LORE.map(entry => entry.spriteKey), [
    'enemy_waddle', 'enemy_bronto', 'enemy_ember', 'enemy_knight', 'enemy_chilly', 'enemy_bonkers',
    'boss_tree_p1', 'boss_penguin', 'boss_airship', 'boss_king_p1',
  ]);
  assert.ok(LORE.every(entry => ASSET_MANIFEST[entry.spriteKey] && entry.name && entry.text));
});

test('missing, malformed and partially corrupt legacy saves recover with bounded known fields', () => {
  for (const raw of [undefined, 'null', '{oops', '[]', '42', '"hello"']) {
    const storage = memoryStorage(raw === undefined ? {} : { [SAVE_KEY]: raw });
    assert.deepEqual(createProgressionSystem({ storage }).state, blankSave());
    assert.deepEqual(storage.writes, []);
  }

  const legacy = {
    coins: 17, capsules: -4, scrolls: '5', pity: 78,
    upgrades: { puffs: 7, hearts: 20, flame: 1, sword: 0.5, ice: -1, bogus: 99 },
    cards: { [CARDS[0].id]: 4, [CARDS[1].id]: Number.MAX_SAFE_INTEGER + 1, unknown: 42 },
    best: {
      stage1: { rank: 'A', time: 36.25, dreamStars: 8 },
      stage2: { rank: 'S', time: -1, dreamStars: 2 },
      stage3: { rank: 'bad', time: 3, dreamStars: 2 },
      stage4: { rank: 'B', time: '10' },
      stage5: { rank: 'B', time: 0, dreamStars: 1 },
    },
    muted: true, bgm: 'false',
  };
  const storage = memoryStorage({ [SAVE_KEY]: JSON.stringify(legacy) });
  const progress = createProgressionSystem({ storage });
  const expected = blankSave();
  expected.coins = 17;
  expected.pity = 4;
  expected.upgrades.puffs = 1;
  expected.upgrades.hearts = 2;
  expected.upgrades.flame = 1;
  expected.cards[CARDS[0].id] = 4;
  expected.best.stage1 = { rank: 'A', time: 36.25, dreamStars: 3 };
  expected.muted = true;
  assert.deepEqual(progress.state, expected);
  progress.setAudio({ bgm: false });
  assert.deepEqual(storage.writes, [SAVE_KEY]);
  assert.deepEqual(createProgressionSystem({ storage }).state, progress.state);
});

test('default and custom save keys round-trip, with memory fallback for denied or full storage', t => {
  const storage = memoryStorage();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, get() { throw new Error('Access denied'); },
  });
  const denied = createProgressionSystem();
  denied.reward({ coins: 12 });
  assert.equal(denied.buy('puffs'), true);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  createProgressionSystem().reward({ coins: 8 });
  assert.equal(createProgressionSystem().state.coins, 8);
  assert.deepEqual(storage.writes, [SAVE_KEY]);

  const custom = createProgressionSystem({ storage, key: 'test-slot' });
  custom.reward({ scrolls: 1 });
  custom.setAudio({ muted: true, bgm: false });
  assert.deepEqual(createProgressionSystem({ storage, key: 'test-slot' }).state, custom.state);
  assert.equal(createProgressionSystem().state.scrolls, 0);

  const quota = {
    getItem: () => '{"coins":8,"capsules":1}',
    setItem() { throw new Error('Quota exceeded'); },
  };
  const progress = createProgressionSystem({ storage: quota, random: () => 0 });
  const state = progress.state;
  assert.equal(progress.buy('hearts'), true);
  assert.equal(progress.draw(), CARDS[0]);
  progress.setAudio({ muted: true });
  assert.equal(progress.state, state);
  assert.equal(state.coins, 0);
  assert.equal(state.upgrades.hearts, 1);
  assert.equal(state.cards[CARDS[0].id], 1);
  assert.equal(state.muted, true);
});

test('workshop charges exact funds, rejects invalid purchases atomically and returns a fresh loadout', () => {
  const storage = memoryStorage();
  const progress = createProgressionSystem({ storage });
  const state = progress.state;
  const defaultLoadout = { maxHearts: 5, maxAirPuffs: 3, tiers: { flame: 1, sword: 1, ice: 1, hammer: 1 } };
  const loadout = progress.getLoadout();
  assert.deepEqual(loadout, defaultLoadout);
  loadout.tiers.flame = 2;

  progress.reward({ coins: 11, scrolls: 0.5, capsules: -1 });
  assert.equal(state.coins, 11);
  assert.equal(state.scrolls, 0);
  assert.equal(state.capsules, 0);
  const before = structuredClone(state);
  for (const id of ['puffs', 'ice', 'constructor', 'unknown']) assert.equal(progress.buy(id), false);
  assert.deepEqual(state, before);
  assert.equal(storage.writes.length, 1);
  assert.deepEqual(progress.getLoadout(), defaultLoadout);

  progress.reward({ coins: 17, scrolls: 4 });
  for (const id of ['puffs', 'hearts', 'hearts', 'flame', 'sword', 'ice', 'hammer']) {
    assert.equal(progress.buy(id), true);
  }
  assert.equal(state.coins, 0);
  assert.equal(state.scrolls, 0);
  assert.deepEqual(progress.getLoadout(), {
    maxHearts: 7, maxAirPuffs: 4, tiers: { flame: 2, sword: 2, ice: 2, hammer: 2 },
  });
  progress.reward({ coins: 30, scrolls: 10 });
  const writes = storage.writes.length;
  for (const { id } of WORKSHOP) assert.equal(progress.buy(id), false);
  assert.equal(storage.writes.length, writes);
  assert.equal(state.coins, 30);
  assert.equal(state.scrolls, 10);
  assert.equal(state, progress.state);
  assert.deepEqual(createProgressionSystem({ storage }).state, state);
});

test('gacha uses one capsule and one RNG roll per draw, and carries fifth-draw pity across reload', () => {
  const storage = memoryStorage();
  const rolls = [0, 0, 0, 0, 0.5, 0, 0.99, 0];
  let calls = 0;
  const random = () => rolls[calls++];
  let progress = createProgressionSystem({ storage, random });
  assert.equal(progress.draw(), null);
  assert.equal(calls, 0);
  assert.deepEqual(storage.writes, []);
  progress.reward({ capsules: rolls.length });
  for (let pity = 1; pity <= 4; pity++) {
    assert.equal(progress.draw(), CARDS[0]);
    assert.equal(progress.state.pity, pity);
  }
  progress = createProgressionSystem({ storage, random });
  assert.equal(progress.state.pity, 4);
  assert.equal(progress.draw(), CARDS[6]);
  assert.equal(progress.state.pity, 0);
  assert.equal(progress.draw(), CARDS[0]);
  assert.equal(progress.state.pity, 1);
  assert.equal(progress.draw(), CARDS[7]);
  assert.equal(progress.state.pity, 0);
  assert.equal(progress.draw(), CARDS[0]);
  assert.equal(progress.state.cards[CARDS[0].id], 6);
  assert.equal(progress.state.capsules, 0);
  assert.equal(progress.draw(), null);
  assert.equal(calls, rolls.length);
});

test('1,000 seeded draws follow card weights with the fifth-draw pity adjustment', () => {
  let seed = 0x12345678;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const progress = createProgressionSystem({ storage: null, random });
  progress.reward({ capsules: 1000 });

  for (let i = 0; i < 1000; i++) {
    const pity = progress.state.pity;
    const card = progress.draw();
    if (pity === 4) assert.equal(card.rare, true);
    assert.equal(progress.state.pity, card.rare ? 0 : pity + 1);
  }

  // A pity cycle reaches the forced pool with four consecutive ordinary draws.
  const forcedFraction = 0.8 ** 4 / (1 + 0.8 + 0.8 ** 2 + 0.8 ** 3 + 0.8 ** 4);
  for (const { id, weight, rare } of CARDS) {
    const p = (1 - forcedFraction) * weight / 100 + (rare ? forcedFraction * weight / 20 : 0);
    const observed = progress.state.cards[id];
    const tolerance = 3 * Math.sqrt(1000 * p * (1 - p));
    assert.ok(Math.abs(observed - 1000 * p) < tolerance, id + ' count: ' + observed);
  }
  assert.equal(Object.values(progress.state.cards).reduce((sum, count) => sum + count, 0), 1000);
  assert.equal(progress.state.capsules, 0);
});

test('rank thresholds include par time, full upgraded hearts and exact counter requirements', () => {
  const base = { time: 90, parSeconds: 90, hearts: 7, maxHearts: 7, dreamStars: 3, pinkParries: 2 };
  const cases = [
    [{}, '闪耀皇冠'],
    [{ time: 89.99, pinkParries: 4 }, '闪耀皇冠'],
    [{ hearts: 6 }, 'S'],
    [{ time: 90.01 }, 'S'],
    [{ pinkParries: 1 }, 'S'],
    [{ time: 90.01, hearts: 6 }, 'A'],
    [{ pinkParries: 0 }, 'A'],
    [{ dreamStars: 2, time: 90.01, hearts: 1, pinkParries: 0 }, 'A'],
    [{ dreamStars: 1, hearts: 3, pinkParries: 0 }, 'A'],
    [{ dreamStars: 0, hearts: 2 }, 'B'],
    [{ dreamStars: 1, time: 90.01 }, 'B'],
  ];
  for (const [change, rank] of cases) assert.equal(computeStageRank(Object.freeze({ ...base, ...change })), rank);
});

test('recordClear independently retains best rank, fastest time and most stars for each stage', () => {
  const storage = memoryStorage();
  const progress = createProgressionSystem({ storage });
  const state = progress.state;
  progress.recordClear('stage1', { rank: 'A', time: 59, dreamStars: 2 });
  progress.recordClear('stage1', { rank: 'B', time: 54, dreamStars: 1 });
  progress.recordClear('stage1', { rank: 'A', time: 120, dreamStars: 3 });
  assert.deepEqual(state.best.stage1, { rank: 'A', time: 54, dreamStars: 3 });
  progress.recordClear('stage1', { rank: '闪耀皇冠', time: 80, dreamStars: 3 });
  progress.recordClear('stage1', { rank: 'S', time: 75, dreamStars: 3 });
  progress.recordClear('stage2', { rank: 'B', time: 100, dreamStars: 0 });
  progress.recordClear('stage2', { rank: 'A', time: Infinity, dreamStars: 2 });
  progress.recordClear('stage3', { rank: 'unknown', time: 0, dreamStars: 0 });
  assert.equal(progress.state, state);
  assert.deepEqual(state.best, {
    stage1: { rank: '闪耀皇冠', time: 54, dreamStars: 3 },
    stage2: { rank: 'B', time: 100, dreamStars: 0 },
  });
  assert.deepEqual(createProgressionSystem({ storage }).state.best, state.best);
});

function replaceGlobal(t, name, value) {
  const original = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, name, original);
    else delete globalThis[name];
  });
}

function mockAudio(t, name = 'AudioContext') {
  const contexts = [];
  const parameter = () => {
    const events = [];
    return {
      events, value: 1,
      setValueAtTime: (value, time) => events.push(['set', value, time]),
      exponentialRampToValueAtTime: (value, time) => events.push(['ramp', value, time]),
      setTargetAtTime: (value, time) => events.push(['target', value, time]),
      cancelScheduledValues: time => events.push(['cancel', 0, time]),
    };
  };

  class MockAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.sampleRate = 48000;
      this.destination = {};
      this.sources = [];
      this.resumes = 0;
      this.closes = 0;
      contexts.push(this);
    }

    createGain() {
      return { gain: parameter(), connect(out) { this.out = out; }, disconnect() { this.out = null; } };
    }

    createSource(kind) {
      const source = {
        kind, startAt: null, stops: [],
        connect(out) { this.out = out; },
        disconnect() { this.out = null; },
        start(time) { this.startAt = time; },
        stop(time) { this.stops.push(time); },
      };
      this.sources.push(source);
      return source;
    }

    createOscillator() { return Object.assign(this.createSource('oscillator'), { frequency: parameter() }); }
    createBufferSource() { return this.createSource('noise'); }
    createBuffer(channels, length) {
      assert.equal(channels, 1);
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    }

    resume() {
      this.resumes++;
      if (this.rejectResume) return Promise.reject(new Error('Autoplay'));
      this.state = 'running';
      return Promise.resolve();
    }

    close() {
      this.closes++;
      this.state = 'closed';
      return Promise.resolve();
    }
  }

  replaceGlobal(t, 'AudioContext', name === 'AudioContext' ? MockAudioContext : undefined);
  replaceGlobal(t, 'webkitAudioContext', name === 'webkitAudioContext' ? MockAudioContext : undefined);
  return contexts;
}

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' ≈ ' + expected);

test('audio stays silent in headless environments and recovers after a failing constructor', t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'AudioContext', original);
    else delete globalThis.AudioContext;
  });
  replaceGlobal(t, 'webkitAudioContext', undefined);
  delete globalThis.AudioContext;
  const audio = createAudioSystem();
  audio.configure({ muted: false, bgm: true });
  audio.scene('boss');
  audio.unlock();
  audio.update();
  audio.play('jump');
  audio.dispose();

  let attempts = 0;
  globalThis.AudioContext = class { constructor() { attempts++; throw new Error('Unavailable'); } };
  audio.unlock();
  audio.update();
  audio.play('clear');
  audio.dispose();
  audio.unlock();
  assert.equal(attempts, 2);
});

test('three music scenes schedule distinct voices, rhythms and tempos on the audio clock', t => {
  const contexts = mockAudio(t);
  const audio = createAudioSystem();
  audio.update();
  audio.play('coin');
  assert.equal(contexts.length, 0);
  audio.unlock();
  audio.unlock();
  assert.equal(contexts.length, 1);
  const [ctx] = contexts;
  assert.equal(ctx.resumes, 1);

  for (const [index, scene, bpm, swing, lead, downbeatVoices, offbeatVoices] of [
    [0, 'map', 96, 0.5, 'sine', 4, 0],
    [1, 'stage', 144, 0.5, 'square', 3, 1],
    [2, 'boss', 166, 0.66, 'sawtooth', 3, 2],
  ]) {
    ctx.currentTime = index * 5;
    audio.scene(scene);
    const first = ctx.sources.length;
    audio.update();
    const downbeat = ctx.currentTime + 0.015;
    const chord = ctx.sources.slice(first);
    assert.equal(chord.length, downbeatVoices);
    assert.equal(chord[0].type, lead);
    assert.equal(chord.at(-2).type, 'triangle');
    assert.equal(chord.at(-1).frequency.events[0][1], 95);
    for (const source of chord) near(source.startAt, downbeat);
    audio.update();
    audio.scene(scene);
    audio.update();
    assert.equal(ctx.sources.length, first + chord.length);

    const beat = 60 / bpm;
    const offbeat = downbeat + beat * swing;
    ctx.currentTime = offbeat - 0.08;
    audio.update();
    const subdivision = ctx.sources.slice(first + chord.length);
    assert.equal(subdivision.length, offbeatVoices);
    for (const source of subdivision) near(source.startAt, offbeat);
    const before = ctx.sources.length;
    // A late update skips the elapsed phrase and finds a downbeat on the existing grid.
    ctx.currentTime = downbeat + beat * 11 - 0.06;
    audio.update();
    const scheduled = ctx.sources.slice(before);
    assert.ok(scheduled.length >= 3);
    for (const source of scheduled) near(source.startAt, downbeat + beat * 11);
    assert.ok(scheduled.some(source => source.kind === 'noise'));
  }
  audio.dispose();
});

test('pause, BGM and mute cancel queued voices and resume music while keeping separate SFX control', t => {
  const contexts = mockAudio(t);
  const audio = createAudioSystem();
  audio.unlock();
  const [ctx] = contexts;
  audio.update();
  ctx.currentTime = 0.53;
  audio.update();
  const queued = ctx.sources.filter(source => source.startAt > ctx.currentTime);
  assert.ok(queued.length > 0);
  const nextPitch = queued[0].frequency.events[0][1];
  audio.scene('paused');
  assert.ok(queued.every(source => source.stops.at(-1) === 0.53));
  let count = ctx.sources.length;
  ctx.currentTime = 4;
  audio.update();
  assert.equal(ctx.sources.length, count);
  audio.play('click');
  assert.equal(ctx.sources.length, ++count);

  audio.scene('map');
  audio.update();
  assert.ok(ctx.sources.length > count);
  near(ctx.sources[count].frequency.events[0][1], nextPitch);
  const clearStart = ctx.sources.length;
  audio.play('clear');
  const fanfare = ctx.sources.slice(clearStart);
  assert.equal(fanfare.length, 5);
  assert.ok(fanfare.every((note, i) => i === 0 || note.startAt > fanfare[i - 1].startAt));
  audio.configure({ bgm: false });
  assert.ok(fanfare.every(note => note.stops.length === 1));
  count = ctx.sources.length;
  audio.update();
  assert.equal(ctx.sources.length, count);
  audio.play('parry');
  const parry = ctx.sources.slice(count);
  assert.ok(parry[0].frequency.events[0][1] < 120);
  assert.ok(parry[0].frequency.events[1][1] < parry[0].frequency.events[0][1]);
  assert.ok(parry.slice(1).filter(note => note.startAt === ctx.currentTime).length >= 3);
  audio.configure({ muted: true });
  assert.ok([...fanfare, ...parry].every(note => note.stops.at(-1) === ctx.currentTime));
  count = ctx.sources.length;
  audio.configure({ bgm: true });
  audio.update();
  audio.play('coin');
  assert.equal(ctx.sources.length, count);
  audio.configure({ muted: false });
  audio.update();
  assert.ok(ctx.sources.length > count);
  audio.dispose();
});

test('prefixed contexts resume on a later gesture and all SFX IDs work across dispose and unlock', async t => {
  const contexts = mockAudio(t, 'webkitAudioContext');
  const audio = createAudioSystem();
  audio.configure({ muted: true, bgm: false });
  audio.unlock();
  const [ctx] = contexts;
  audio.update();
  audio.play('click');
  assert.deepEqual(ctx.sources, []);

  audio.configure({ muted: false });
  ctx.state = 'suspended';
  ctx.rejectResume = true;
  audio.unlock();
  await Promise.resolve();
  audio.play('click');
  assert.deepEqual(ctx.sources, []);
  ctx.rejectResume = false;
  audio.unlock();
  assert.equal(ctx.resumes, 3);

  for (const id of ['jump', 'puff', 'coin', 'parry', 'hurt', 'attack', 'clear', 'item', 'launch', 'click',
    'inhale', 'swallow', 'freeze', 'bossPhase', 'gacha']) {
    const count = ctx.sources.length;
    audio.play(id);
    assert.ok(ctx.sources.length > count, id);
  }
  const count = ctx.sources.length;
  audio.play('unknown');
  audio.play('constructor');
  audio.update();
  assert.equal(ctx.sources.length, count);

  audio.dispose();
  audio.dispose();
  assert.equal(ctx.closes, 1);
  audio.play('coin');
  assert.equal(ctx.sources.length, count);
  audio.unlock();
  const fresh = contexts[1];
  audio.update();
  assert.deepEqual(fresh.sources, []);
  audio.play('coin');
  assert.equal(fresh.sources.length, 2);
  audio.dispose();
});
