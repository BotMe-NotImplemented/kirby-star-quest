export const KEY_MAP = Object.freeze({
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyZ: 'jump', KeyJ: 'action', KeyX: 'action',
  KeyK: 'slide', KeyC: 'slide', KeyQ: 'drop',
});

const empty = Object.freeze({});
export const EMPTY_INPUT = Object.freeze({ held: empty, pressed: empty, released: empty });

// Some virtual keyboards only report key. Arrow keys can also arrive with a numpad code.
export function keyCodeFor({ code, key }) {
  if (key === ' ' || key === 'Spacebar') return 'Space';
  if (key === 'Enter' || key === 'Escape' || key?.startsWith('Arrow')) return key;
  if (code && code !== 'Unidentified' && code !== 'Process') return code;
  if (key === '?' || key === '/') return 'Slash';
  return /^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : key;
}

// Retain transitions between render frames. A short tap can have both edges in one tick.
export class Input {
  constructor() { this.reset(); }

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
    const action = down ? KEY_MAP[code] : this.sources.get(source);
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
