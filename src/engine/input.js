export const KEYMAP_STORAGE_KEY = 'dream-star.keymap.v2';

export const GAMEPLAY_ACTIONS = Object.freeze([
  Object.freeze({ id: 'left', label: '左移', defaults: Object.freeze(['KeyA', 'ArrowLeft']) }),
  Object.freeze({ id: 'right', label: '右移', defaults: Object.freeze(['KeyD', 'ArrowRight']) }),
  Object.freeze({ id: 'up', label: '上/进门', defaults: Object.freeze(['KeyW', 'ArrowUp']) }),
  Object.freeze({ id: 'down', label: '下蹲', defaults: Object.freeze(['KeyS', 'ArrowDown']) }),
  Object.freeze({ id: 'jump', label: '跳跃/浮空', defaults: Object.freeze(['KeyK', 'Space', 'KeyZ']) }),
  Object.freeze({ id: 'attack', label: '攻击', defaults: Object.freeze(['KeyJ', 'KeyX']) }),
  Object.freeze({ id: 'inhale', label: '吸入', defaults: Object.freeze(['KeyU', 'KeyI', 'KeyC']) }),
  Object.freeze({ id: 'slide', label: '滑铲闪避', defaults: Object.freeze(['KeyL', 'ShiftLeft', 'ShiftRight', 'KeyV']) }),
  Object.freeze({ id: 'drop', label: '吐出能力', defaults: Object.freeze(['KeyQ']) }),
]);

const ACTION_IDS = new Set(GAMEPLAY_ACTIONS.map(a => a.id));
const RESERVED_CODES = new Set(['Escape', 'Enter', 'Tab']);

function defaultBindings() {
  return Object.fromEntries(GAMEPLAY_ACTIONS.map(a => [a.id, [...a.defaults]]));
}

function buildKeyMap(bindings) {
  const map = {};
  for (const { id } of GAMEPLAY_ACTIONS) {
    for (const code of bindings[id] ?? []) {
      if (typeof code === 'string' && code && !RESERVED_CODES.has(code)) map[code] = id;
    }
  }
  return map;
}

export const DEFAULT_KEY_MAP = Object.freeze(buildKeyMap(defaultBindings()));
export const KEY_MAP = DEFAULT_KEY_MAP;

const KEY_LABELS = Object.freeze({
  Space: '空格',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ShiftLeft: '左Shift',
  ShiftRight: '右Shift',
  Backspace: '退格',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
});

export function formatKeyLabel(code) {
  if (!code) return '未绑定';
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad/.test(code)) return '小键盘' + code.slice(6);
  return code;
}

const empty = Object.freeze({});
export const EMPTY_INPUT = Object.freeze({ held: empty, pressed: empty, released: empty });

// Some virtual keyboards only report key. Arrow keys can also arrive with a numpad code.
export function keyCodeFor({ code, key }) {
  if (key === ' ' || key === 'Spacebar') return 'Space';
  if (key === 'Enter' || key === 'Escape' || key?.startsWith('Arrow')) return key;
  if (code && code !== 'Unidentified' && code !== 'Process') return code;
  if (key === 'Shift') return 'ShiftLeft';
  if (key === '?' || key === '/') return 'Slash';
  return /^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : key;
}

function sanitizeBindings(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const base = defaultBindings();
  const used = new Set();
  const next = {};
  for (const { id, defaults } of GAMEPLAY_ACTIONS) {
    const list = Array.isArray(raw[id]) ? raw[id] : defaults;
    const clean = [];
    for (const code of list) {
      if (typeof code === 'string' && code && !RESERVED_CODES.has(code) && !used.has(code)) {
        used.add(code);
        clean.push(code);
      }
    }
    next[id] = clean;
  }
  for (const { id } of GAMEPLAY_ACTIONS) {
    if (!next[id].length) {
      const fallback = base[id].find(code => !used.has(code));
      if (fallback) {
        used.add(fallback);
        next[id].push(fallback);
      }
    }
  }
  return next;
}

// Retain transitions between render frames. A short tap can have both edges in one tick.
export class Input {
  constructor({ storage = null, key = KEYMAP_STORAGE_KEY } = {}) {
    this.storage = storage;
    this.storageKey = key;
    this.bindings = defaultBindings();
    if (storage) this.loadBindings(storage);
    this.keyMap = buildKeyMap(this.bindings);
    this.reset();
  }

  loadBindings(storage = this.storage) {
    try {
      const raw = storage?.getItem?.(this.storageKey);
      const parsed = raw ? sanitizeBindings(JSON.parse(raw)) : null;
      if (parsed) {
        this.bindings = parsed;
        this.keyMap = buildKeyMap(this.bindings);
      }
    } catch {
      this.bindings = defaultBindings();
      this.keyMap = buildKeyMap(this.bindings);
    }
    return this.getBindings();
  }

  saveBindings() {
    try {
      this.storage?.setItem?.(this.storageKey, JSON.stringify(this.bindings));
    } catch {
      // Ignore denied or full storage so remapping still works in memory.
    }
  }

  getBindings() {
    return Object.fromEntries(GAMEPLAY_ACTIONS.map(a => [a.id, [...(this.bindings[a.id] ?? [])]]));
  }

  keysFor(action) {
    return [...(this.bindings[action] ?? [])];
  }

  bindKey(action, code) {
    if (!ACTION_IDS.has(action) || typeof code !== 'string' || !code || RESERVED_CODES.has(code)) return false;
    const previousPrimary = this.bindings[action]?.[0];
    for (const { id } of GAMEPLAY_ACTIONS) {
      if (id === action) continue;
      const filtered = this.bindings[id].filter(k => k !== code);
      if (!filtered.length && previousPrimary && previousPrimary !== code) filtered.push(previousPrimary);
      this.bindings[id] = filtered;
    }
    this.bindings[action] = [code];
    this.keyMap = buildKeyMap(this.bindings);
    this.reset();
    this.saveBindings();
    return true;
  }

  resetBindings() {
    this.bindings = defaultBindings();
    this.keyMap = buildKeyMap(this.bindings);
    this.reset();
    this.saveBindings();
    return this.getBindings();
  }

  reset() {
    this.sources = new Map();
    this.held = {};
    this.pressed = {};
    this.released = {};
  }

  set(source, action, down) {
    if (down && action && !this.sources.has(source)) {
      this.sources.set(source, action);
      if (!this.held[action]) this.pressed[action] = true;
      this.held[action] = true;
    } else if (!down && this.sources.has(source)) {
      const name = this.sources.get(source);
      this.sources.delete(source);
      if ([...this.sources.values()].includes(name)) return;
      delete this.held[name];
      this.released[name] = true;
    }
  }

  key(event, down, preventDefault = true) {
    const code = keyCodeFor(event);
    const physical = event.code;
    const source = physical && physical !== 'Unidentified' && physical !== 'Process' ? physical : code;
    if (down && (event.ctrlKey || event.altKey || event.metaKey)) return false;
    const action = down ? this.keyMap[code] : this.sources.get(source);
    if (!action) return false;
    if (preventDefault) event.preventDefault?.();
    if (!down || !event.repeat) this.set(source, action, down);
    return true;
  }

  consume() {
    const frame = { held: { ...this.held }, pressed: this.pressed, released: this.released };
    this.pressed = {};
    this.released = {};
    return frame;
  }
}
