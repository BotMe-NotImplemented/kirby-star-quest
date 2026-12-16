import { ABILITIES, RULES } from '../config/constants.js';
import { CARDS, WORKSHOP } from './catalog.js';

const SAVE_KEY = 'dream-star.p1.v1';
const PITY_LIMIT = 4;
const ranks = ['B', 'A', 'S', '闪耀皇冠'];
const currencies = ['coins', 'capsules', 'scrolls'];
const stageIds = ['stage1', 'stage2', 'stage3', 'stage4'];

export function computeStageRank({ time, parSeconds, hearts, maxHearts, dreamStars, pinkParries }) {
  const quick = time <= parSeconds;
  const full = hearts === maxHearts;
  if (dreamStars === 3 && quick && full && pinkParries >= 2) return '闪耀皇冠';
  if (dreamStars === 3 && (quick || full) && pinkParries >= 1) return 'S';
  return dreamStars >= 2 || (quick && hearts >= 3) ? 'A' : 'B';
}

const natural = count => Number.isSafeInteger(count) && count >= 0 ? count : 0;
const addCount = (count, delta) => Math.min(count + natural(delta), Number.MAX_SAFE_INTEGER);
const validRecord = record => ranks.includes(record?.rank) && Number.isFinite(record.time) && record.time >= 0;
const starCount = count => Math.min(3, natural(count));

function restoreState(raw) {
  const state = {
    coins: natural(raw?.coins), capsules: natural(raw?.capsules), scrolls: natural(raw?.scrolls),
    upgrades: {}, cards: {}, pity: Math.min(PITY_LIMIT, natural(raw?.pity)), best: {},
    muted: raw?.muted === true, bgm: raw?.bgm !== false,
  };
  for (const { id, limit } of WORKSHOP) {
    state.upgrades[id] = Math.min(limit, natural(raw?.upgrades?.[id]));
  }
  for (const { id } of CARDS) state.cards[id] = natural(raw?.cards?.[id]);
  for (const id of stageIds) {
    const best = raw?.best?.[id];
    if (validRecord(best)) {
      state.best[id] = { rank: best.rank, time: best.time, dreamStars: starCount(best.dreamStars) };
    }
  }
  return state;
}

function weightedPool(cards) {
  let total = 0;
  const entries = cards.map(card => {
    total += card.weight;
    return { card, end: total };
  });
  return { entries, total };
}

const allCards = weightedPool(CARDS);
const rareCards = weightedPool(CARDS.filter(card => card.rare));

export function createProgressionSystem({ storage, key = SAVE_KEY, random = Math.random } = {}) {
  let raw;
  try {
    if (storage === undefined) storage = globalThis.localStorage ?? globalThis.window?.localStorage;
    raw = JSON.parse(storage?.getItem(key) ?? 'null');
  } catch {
    // Storage can throw on access, or contain a malformed save.
  }
  const state = restoreState(raw);

  function save() {
    try {
      storage?.setItem(key, JSON.stringify(state));
    } catch {
      // The live state remains usable even when storage is denied or full.
    }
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
      for (const id of currencies) state[id] = addCount(state[id], delta?.[id]);
      save();
    },
    buy(id) {
      const item = WORKSHOP.find(upgrade => upgrade.id === id);
      if (!item || state.upgrades[id] >= item.limit || state[item.currency] < item.cost) return false;
      state[item.currency] -= item.cost;
      state.upgrades[id]++;
      save();
      return true;
    },
    draw() {
      if (state.capsules === 0) return null;
      const { entries, total } = state.pity >= PITY_LIMIT ? rareCards : allCards;
      const roll = random() * total;
      const card = (entries.find(entry => roll < entry.end) ?? entries.at(-1)).card;
      state.capsules--;
      state.cards[card.id] = addCount(state.cards[card.id], 1);
      state.pity = card.rare ? 0 : state.pity + 1;
      save();
      return card;
    },
    recordClear(id, result) {
      if (!stageIds.includes(id) || !validRecord(result)) return;
      const old = state.best[id];
      state.best[id] = {
        rank: ranks[Math.max(ranks.indexOf(result.rank), ranks.indexOf(old?.rank))],
        time: Math.min(result.time, old?.time ?? Infinity),
        dreamStars: Math.max(starCount(result.dreamStars), old?.dreamStars ?? 0),
      };
      save();
    },
    setAudio({ muted = state.muted, bgm = state.bgm }) {
      state.muted = muted === true;
      state.bgm = bgm !== false;
      save();
    },
  };
}
