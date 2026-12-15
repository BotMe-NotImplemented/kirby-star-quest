// W4 replacement boundary. Small, fully local reference implementation.
import { ABILITIES, EVOLUTIONS, RULES } from '../config/constants.js';

export const WORKSHOP = [
  { id: 'puffs', name: '第四口噗噗气', cost: 12, currency: 'coins', limit: 1 },
  { id: 'hearts', name: '心心上限 +1', cost: 8, currency: 'coins', limit: 2 },
  ...ABILITIES.map(id => ({ id, name: EVOLUTIONS[id], cost: 1, currency: 'scrolls', limit: 1 })),
];
export const CARDS = [
  ['card_kirby_classic', '星邮小狐', 28], ['card_flame_dragon', '青焰飞龙', 13],
  ['card_star_sword', '星光大剑', 13], ['card_frost_crown', '暴风雪王冠', 13],
  ['card_titan_hammer', '星陨重锤', 13], ['card_boss_tree', '巨树长老', 9],
  ['card_boss_penguin', '发条魔术企鹅', 7], ['card_boss_king', '星锤大王', 4],
].map(([id, name, weight]) => ({ id, name, weight, rare: weight < 10 }));
export const LORE = [
  ['enemy_waddle', '果园小栗', '爱沿着草坡散步，跳到它的头顶就能借力弹跳。'],
  ['enemy_bronto', '嗡嗡蜂', '循着花香上下飞，普通星弹能把它赶跑。'],
  ['enemy_ember', '烛火团', '吞下它的火种，就能点燃火炬、融化冰墙。'],
  ['enemy_knight', '叶剑士', '剑叶的边缘十分锋利，能一刀割断吊绳。'],
  ['enemy_chilly', '雪铃灵', '它的冷气能冻结熔岩，也能把怪物变成冰块。'],
  ['enemy_bonkers', '坚果匠', '它手里的小锤能砸开重甲箱，敲平大木桩。'],
  ['boss_tree_p1', '贪吃巨树长老', '果子成熟时，树冠里会落下闪亮的粉星。'],
  ['boss_penguin', '发条魔术企鹅', '留意表盘闪光，别站在下一道光柱里。'],
  ['boss_airship', '蒸汽齿轮飞艇舰长', '巡航时会从空中抛下反制星。'],
  ['boss_king_p1', '星锤大王', '王冠亮起后，留心脚下的浮台。'],
].map(([spriteKey, name, text]) => ({ spriteKey, name, text }));

const ranks = ['B', 'A', 'S', '闪耀皇冠'];
export function computeStageRank({ time, parSeconds, hearts, maxHearts, dreamStars, pinkParries }) {
  const quick = time <= parSeconds;
  if (dreamStars === 3 && quick && hearts === maxHearts && pinkParries >= 2) return ranks[3];
  if (dreamStars === 3 && (quick || hearts === maxHearts) && pinkParries) return 'S';
  return dreamStars >= 2 || (quick && hearts >= 3) ? 'A' : 'B';
}

const natural = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
export function createProgressionSystem({ storage, key = 'dream-star.p1.v1', random = Math.random } = {}) {
  let raw;
  try {
    if (storage === undefined) storage = globalThis.window?.localStorage;
    raw = JSON.parse(storage?.getItem(key) || '{}');
  } catch { raw = {}; }
  const state = {
    coins: natural(raw?.coins), capsules: natural(raw?.capsules), scrolls: natural(raw?.scrolls),
    upgrades: {}, cards: {}, pity: Math.min(4, natural(raw?.pity)), best: {},
    muted: raw?.muted === true, bgm: raw?.bgm !== false,
  };
  for (const { id, limit } of WORKSHOP) state.upgrades[id] = Math.min(limit, natural(raw?.upgrades?.[id]));
  for (const { id } of CARDS) state.cards[id] = natural(raw?.cards?.[id]);
  for (const [id, best] of Object.entries(raw?.best ?? {})) {
    if (/^stage[1-4]$/.test(id) && ranks.includes(best?.rank) && Number.isFinite(best.time)) {
      state.best[id] = { rank: best.rank, time: best.time, dreamStars: Math.min(3, natural(best.dreamStars)) };
    }
  }
  function save() {
    try { storage?.setItem(key, JSON.stringify(state)); } catch { /* Continue in memory. */ }
  }
  return {
    state,
    getLoadout() {
      return {
        maxHearts: RULES.maxHearts + state.upgrades.hearts,
        maxAirPuffs: state.upgrades.puffs ? RULES.upgradedAirPuffs : RULES.maxAirPuffs,
        tiers: Object.fromEntries(ABILITIES.map(id => [id, state.upgrades[id] + 1])),
      };
    },
    reward(delta) {
      for (const id of ['coins', 'capsules', 'scrolls']) state[id] += natural(delta[id]);
      save();
    },
    buy(id) {
      const item = WORKSHOP.find(i => i.id === id);
      if (!item || state.upgrades[id] >= item.limit || state[item.currency] < item.cost) return false;
      state[item.currency] -= item.cost;
      state.upgrades[id]++;
      save();
      return true;
    },
    draw() {
      if (!state.capsules) return null;
      const pool = CARDS.filter(c => state.pity < 4 || c.rare);
      let roll = random() * pool.reduce((sum, c) => sum + c.weight, 0);
      const card = pool.find(c => (roll -= c.weight) < 0) ?? pool.at(-1);
      state.capsules--;
      state.cards[card.id]++;
      state.pity = card.rare ? 0 : state.pity + 1;
      save();
      return card;
    },
    recordClear(id, result) {
      const old = state.best[id];
      state.best[id] = {
        rank: ranks[Math.max(ranks.indexOf(result.rank), ranks.indexOf(old?.rank))],
        time: Math.min(result.time, old?.time ?? Infinity),
        dreamStars: Math.max(result.dreamStars, old?.dreamStars ?? 0),
      };
      save();
    },
    setAudio({ muted = state.muted, bgm = state.bgm }) {
      state.muted = muted; state.bgm = bgm; save();
    },
  };
}

const tones = {
  jump: [350, 680], puff: [500, 790], coin: [930, 1390], parry: [660, 1320, 1760],
  hurt: [280, 155], attack: [480, 260], clear: [523, 659, 784, 1046],
  item: [784, 988, 1175], launch: [260, 520, 1040], click: [680, 830],
};
export function createAudioSystem() {
  let audio, master, music, scene = 'map', next = 0, beat = 0, muted = false, bgm = true;
  function configure(options) {
    ({ muted, bgm } = options);
    if (master) { master.gain.value = muted ? 0 : 0.17; music.gain.value = bgm ? 0.44 : 0; }
  }
  function note(out, hz, when, length, type = 'sine') {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.001, when);
    gain.gain.exponentialRampToValueAtTime(0.48, when + 0.013);
    gain.gain.exponentialRampToValueAtTime(0.001, when + length);
    osc.connect(gain).connect(out);
    osc.start(when); osc.stop(when + length + 0.01);
  }
  return {
    configure,
    unlock() {
      if (!globalThis.AudioContext) return;
      if (!audio) {
        audio = new AudioContext();
        master = audio.createGain(); master.connect(audio.destination);
        music = audio.createGain(); music.connect(master);
        configure({ muted, bgm });
      }
      if (audio.state === 'suspended') audio.resume().catch(() => {});
    },
    scene(name) { scene = name; next = beat = 0; },
    update() {
      if (!audio || muted || !bgm || scene === 'paused' || audio.currentTime < next) return;
      const boss = scene === 'boss';
      const melody = boss ? [0, 7, 3, 7, 5, 8, 10, 7] : [0, 4, 7, 12, 9, 7, 4, 2, 5, 9, 12, 16, 14, 9, 7, 2];
      const base = boss ? 164.81 : scene === 'map' ? 293.66 : 329.63;
      const freq = base * 2 ** (melody[beat % melody.length] / 12);
      note(music, freq, audio.currentTime, 0.42, 'triangle');
      if (beat % 4 === 0) note(music, freq / 2, audio.currentTime, 0.82);
      next = audio.currentTime + (boss ? 0.23 : 0.34);
      beat++;
    },
    play(id) {
      if (!audio || muted) return;
      tones[id]?.forEach((hz, i) => note(master, hz, audio.currentTime + i * 0.065, 0.19));
    },
    dispose() { audio?.close().catch(() => {}); audio = master = music = null; },
  };
}
