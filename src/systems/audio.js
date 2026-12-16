// Each bar lists eighth-note positions for lead, counter-melody, bass and percussion.
// A dash is a rest. Percussion uses k (kick), t (brush) and b (both).
const arrangements = {
  map: {
    bpm: 96, swing: 0.5,
    lead: ['sine', 0.17, 0.39], harmony: ['sine', 0.086, 0.26], bass: ['triangle', 0.14, 0.39],
    bars: [
      ['F#5 - A5 B5 A5 -', 'D5 - - F#5 - E5', 'D3 - A3 - F#3 -', 'k - t - t -'],
      ['E5 - F#5 A5 F#5 -', 'C#5 - - E5 - C#5', 'C#3 - A3 - E3 -', 'k - t - t -'],
      ['D5 F#5 B5 - A5 F#5', 'B4 - D5 - - D5', 'B2 - F#3 - D3 -', 'k - t - t -'],
      ['G5 - E5 - D5 -', 'B4 - - B4 - A4', 'G2 - D3 - B2 -', 'k - t - t -'],
      ['B5 - A5 F#5 E5 -', 'D5 - F#5 - - A4', 'F#3 - D3 - A3 -', 'k - t - t -'],
      ['G5 A5 B5 - D6 -', 'E5 - G5 - - G5', 'E3 - B3 - G3 -', 'k - t - t -'],
      ['C#6 - A5 G5 E5 C#5', 'E5 - G5 - - A4', 'A2 - E3 - G3 -', 'k - t - t -'],
      ['D5 - F#5 - D5 -', 'A4 - - A4 F#4 -', 'D3 - A2 - D3 -', 'k - t - - -'],
    ],
  },
  stage: {
    bpm: 144, swing: 0.5,
    lead: ['square', 0.072, 0.17], harmony: ['sine', 0.10, 0.18], bass: ['triangle', 0.22, 0.16],
    bars: [
      ['G5 - D5 E5 G5 A5 B5 -', '- B4 - G4 - E5 D5 -', 'G2 - D3 G3 - G2 D3 -', 'k - t - b t t -'],
      ['A5 F#5 D5 - E5 F#5 A5 -', 'F#4 - A4 - - D5 - C5', 'F#2 - D3 - A2 D3 F#3 -', 'k - t t b - t -'],
      ['B5 - G5 A5 B5 D6 G5 -', 'D5 - E5 - G5 - D5 -', 'E3 - B2 E3 G3 - B2 -', 'k - t - b t t -'],
      ['E5 G5 C6 - B5 A5 G5 -', 'C5 - - E5 - C5 - E5', 'C3 - G2 C3 E3 - G2 -', 'k - t t b - t t'],
      ['G5 A5 B5 D6 - D6 E6 -', '- D5 E5 - G5 - B5 -', 'G2 - D3 G3 - D3 G2 -', 'k - t - b t t -'],
      ['E6 C6 A5 - G5 E5 C5 -', 'G5 - E5 - - C5 - G4', 'A2 - E3 A3 - G3 E3 -', 'k - t t b - t -'],
      ['D5 F#5 A5 C6 B5 A5 F#5 D5', '- A4 - E5 D5 - A4 -', 'D3 - A2 D3 F#3 - A2 -', 'k t t - b t t t'],
      ['G5 - B5 - G5 - D5 E5', 'B4 - D5 - G4 - - G4', 'G2 - D3 - G3 - D3 -', 'k - t - k - t t'],
    ],
  },
  boss: {
    bpm: 166, swing: 0.66,
    lead: ['sawtooth', 0.075, 0.13], harmony: ['square', 0.049, 0.10], bass: ['triangle', 0.23, 0.22],
    bars: [
      ['Bb4 - D5 Eb5 E5 F5 - Ab5', '- F4 - Ab4 - D5 - F4', 'Bb2 - D3 - F3 - Ab3 -', 'k t t - b t t -'],
      ['G5 F5 Eb5 - Db5 Bb4 - Db5', '- G4 - Bb4 - G4 - Bb4', 'Eb3 - G2 - Bb2 - Db3 -', 'k - t t b - t t'],
      ['D5 - F5 Ab5 Bb5 - Ab5 F5', '- Bb4 - D5 - F5 - D5', 'Bb2 - D3 - F3 - G3 -', 'k t t - b t t -'],
      ['E5 G5 Bb5 - C#6 Bb5 G5 -', '- Bb4 - Db5 - E5 - Db5', 'G2 - B2 - F3 - Db3 -', 'k - t t b t t -'],
      ['C6 - G5 Eb5 D5 Eb5 G5 -', 'Eb5 - - Bb4 - C5 - Eb5', 'C3 - Eb3 - G3 - A3 -', 'b - t t k - t t'],
      ['A5 C6 Eb6 - C6 A5 F5 -', 'C5 - Eb5 - Gb5 - Eb5 -', 'F2 - A2 - C3 - Eb3 -', 'k t t - b - t t'],
      ['Bb5 Ab5 F5 D5 Bb4 - D5 F5', 'D5 - - Bb4 - Ab4 - Bb4', 'Bb2 - F3 - E3 - Eb3 -', 'b t t - b t t -'],
      ['G5 F5 Eb5 - C5 A4 C5 F5', 'Bb4 - - Gb4 - Eb4 - Eb4', 'C3 - Eb3 - F2 - F3 -', 'k - t t b t t t'],
    ],
  },
};

const semitone = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const frequency = midi => 440 * 2 ** ((midi - 69) / 12);
function pitch(symbol) {
  const [, letter, accidental, octave] = /^([A-G])([#b]?)(\d)$/.exec(symbol);
  return frequency(12 * (Number(octave) + 1) + semitone[letter] + (accidental === '#' ? 1 : accidental === 'b' ? -1 : 0));
}

function prepareScore({ bpm, swing, lead, harmony, bass, bars }) {
  const steps = bars.flatMap(bar => {
    const [melody, counter, low, rhythm] = bar.map(line => line.split(' '));
    return melody.map((note, i) => {
      const voices = [[note, lead], [counter[i], harmony], [low[i], bass]]
        .filter(([symbol]) => symbol !== '-')
        .map(([symbol, [type, level, length]]) => ({ hz: pitch(symbol), type, level, length }));
      return { voices, rhythm: rhythm[i] };
    });
  });
  return { beat: 60 / bpm, swing, steps };
}

const scores = new Map(Object.entries(arrangements).map(([name, score]) => [name, prepareScore(score)]));

function cue(delay, note, length, type, level, end = note) {
  return { delay, hz: pitch(note), endHz: pitch(end), length, type, level };
}

const effects = new Map(Object.entries({
  jump: [cue(0, 'C5', 0.15, 'triangle', 0.25, 'G5')],
  puff: [cue(0, 'D5', 0.17, 'sine', 0.22, 'A5'), cue(0.025, 'D6', 0.09, 'sine', 0.09, 'F#6')],
  coin: [cue(0, 'B5', 0.10, 'square', 0.12), cue(0.055, 'E6', 0.21, 'triangle', 0.21)],
  parry: [
    cue(0, 'G2', 0.16, 'sine', 0.44, 'C1'),
    cue(0, 'A5', 0.32, 'triangle', 0.26),
    cue(0, 'A6', 0.23, 'sine', 0.18),
    cue(0, 'E7', 0.16, 'sine', 0.14),
    cue(0.085, 'D7', 0.19, 'sine', 0.13),
  ],
  hurt: [cue(0, 'G4', 0.19, 'sawtooth', 0.16, 'Ab2'), cue(0.02, 'D4', 0.14, 'triangle', 0.19, 'B2')],
  attack: [cue(0, 'A5', 0.095, 'sawtooth', 0.16, 'E3'), cue(0.018, 'A3', 0.11, 'triangle', 0.14, 'D3')],
  clear: [
    cue(0, 'D5', 0.16, 'triangle', 0.27), cue(0.10, 'F#5', 0.16, 'triangle', 0.27),
    cue(0.20, 'A5', 0.16, 'triangle', 0.27), cue(0.33, 'B5', 0.17, 'triangle', 0.27),
    cue(0.48, 'D6', 0.59, 'triangle', 0.33),
  ],
  item: [cue(0, 'E5', 0.13, 'triangle', 0.20), cue(0.067, 'G#5', 0.14, 'triangle', 0.20),
    cue(0.134, 'B5', 0.25, 'sine', 0.28)],
  launch: [cue(0, 'C3', 0.26, 'triangle', 0.33, 'C6'), cue(0.09, 'E4', 0.20, 'sine', 0.13, 'G6')],
  click: [cue(0, 'G5', 0.055, 'sine', 0.17, 'C6')],
  inhale: [cue(0, 'G5', 0.19, 'triangle', 0.16, 'D4')],
  swallow: [cue(0, 'D4', 0.14, 'sine', 0.27, 'A5'), cue(0.09, 'D6', 0.13, 'sine', 0.11)],
  freeze: [cue(0, 'A6', 0.22, 'sine', 0.15), cue(0.035, 'E7', 0.21, 'sine', 0.13),
    cue(0.085, 'B6', 0.28, 'triangle', 0.096)],
  bossPhase: [cue(0, 'D3', 0.26, 'sawtooth', 0.19, 'G3'), cue(0.12, 'D4', 0.29, 'triangle', 0.27, 'G4')],
  gacha: [cue(0, 'G5', 0.13, 'sine', 0.18), cue(0.075, 'B5', 0.14, 'sine', 0.21),
    cue(0.155, 'D6', 0.15, 'triangle', 0.20), cue(0.23, 'G6', 0.34, 'triangle', 0.22)],
}));

const LOOKAHEAD = 0.14;
const LEAD_IN = 0.015;
const QUIET = 0.0001;

// Step times share a beat grid. Swing moves each offbeat without drifting the downbeats.
const offsetAt = (score, step) => (Math.floor(step / 2) + (step % 2) * score.swing) * score.beat;
function nextStepAt(score, elapsed) {
  if (elapsed <= 0) return 0;
  const beat = elapsed / score.beat;
  const downbeat = Math.floor(beat);
  const fraction = beat - downbeat;
  if (fraction < 1e-8) return downbeat * 2;
  return downbeat * 2 + (fraction <= score.swing + 1e-8 ? 1 : 2);
}

function makeNoise(ctx) {
  if (!ctx.createBuffer || !ctx.createBufferSource) return null;
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.09), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 17;
  let last = 0;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2 ** 31 - 1;
    samples[i] = (white - last) * 0.5;
    last = white;
  }
  return buffer;
}

function makeBus(ctx, destination, level) {
  const node = ctx.createGain();
  node.gain.value = level;
  node.connect(destination);
  return { node, voices: new Set() };
}

function voice(ctx, bus, source, when, length, level, attack = 0.008) {
  const envelope = ctx.createGain();
  const end = when + length;
  const gain = envelope.gain;
  gain.setValueAtTime(QUIET, when);
  gain.exponentialRampToValueAtTime(level, when + attack);
  gain.exponentialRampToValueAtTime(QUIET, end);
  source.connect(envelope);
  envelope.connect(bus.node);

  const active = { source, gain, when, end };
  bus.voices.add(active);
  source.onended = () => {
    bus.voices.delete(active);
    source.disconnect();
    envelope.disconnect();
  };
  source.start(when);
  source.stop(end);
}

function oscillator(ctx, bus, note, when) {
  const { hz, endHz = hz, type, length, level } = note;
  const source = ctx.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(hz, when);
  if (endHz !== hz) source.frequency.exponentialRampToValueAtTime(endHz, when + length * 0.85);
  voice(ctx, bus, source, when, length, level);
}

function hush(bus, now) {
  for (const active of bus.voices) {
    const { source, gain, when, end } = active;
    if (end <= now) continue;
    if (when >= now) {
      source.stop(now);
    } else {
      if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
      else gain.cancelScheduledValues(now);
      gain.setTargetAtTime(QUIET, now, 0.002);
      source.stop(Math.min(end, now + 0.012));
    }
  }
  bus.voices.clear();
}

export function createAudioSystem() {
  let ctx, music, sfx, noise;
  let scene = 'map', track = 'map', muted = false, bgm = true;
  let origin = null, next = 0;

  function stopMusic() {
    if (origin !== null) next = nextStepAt(scores.get(track), ctx.currentTime - origin);
    origin = null;
    if (music) hush(music, ctx.currentTime);
  }

  function configure({ muted: nextMuted = muted, bgm: nextBgm = bgm }) {
    const wasMuted = muted;
    const wasPlaying = !muted && bgm;
    muted = nextMuted;
    bgm = nextBgm;
    if (wasPlaying && (muted || !bgm)) stopMusic();
    if (!wasMuted && muted && sfx) hush(sfx, ctx.currentTime);
  }

  function unlock() {
    try {
      if (!ctx) {
        const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (!AudioContext) return;
        ctx = new AudioContext();
        const master = ctx.createGain();
        master.gain.value = 0.70;
        master.connect(ctx.destination);
        music = makeBus(ctx, master, 0.56);
        sfx = makeBus(ctx, master, 1);
        noise = makeNoise(ctx);
      }
    } catch {
      dispose();
      return;
    }
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      try { ctx.resume()?.catch(() => {}); } catch { /* A later gesture can retry. */ }
    }
  }

  function changeScene(name) {
    if (name === scene || (name !== 'paused' && !scores.has(name))) return;
    stopMusic();
    scene = name;
    if (name !== 'paused' && name !== track) {
      track = name;
      next = 0;
    }
  }

  function percussion(pattern, when) {
    if (pattern === 'k' || pattern === 'b') {
      oscillator(ctx, music, { hz: 95, endHz: 39, type: 'sine', length: 0.12,
        level: track === 'map' ? 0.075 : 0.23 }, when);
    }
    if (noise && (pattern === 't' || pattern === 'b')) {
      const brush = ctx.createBufferSource();
      brush.buffer = noise;
      voice(ctx, music, brush, when, 0.07, track === 'map' ? 0.045 : 0.115, 0.003);
    }
  }

  function running() {
    return ctx?.state === 'running';
  }

  function update() {
    if (!running() || muted || !bgm || scene === 'paused') return;
    const score = scores.get(track);
    const now = ctx.currentTime;
    if (origin === null) origin = now + LEAD_IN - offsetAt(score, next);
    // After a late frame, skip elapsed notes and keep the remaining notes on the beat grid.
    next = Math.max(next, nextStepAt(score, now - origin));
    for (let when = origin + offsetAt(score, next); when <= now + LOOKAHEAD + 1e-8;
      when = origin + offsetAt(score, ++next)) {
      const step = score.steps[next % score.steps.length];
      for (const note of step.voices) oscillator(ctx, music, note, when);
      percussion(step.rhythm, when);
    }
  }

  function play(id) {
    if (!running() || muted) return;
    const effect = effects.get(id);
    if (!effect) return;
    const start = ctx.currentTime;
    for (const note of effect) oscillator(ctx, sfx, note, start + note.delay);
  }

  function dispose() {
    if (!ctx) return;
    stopMusic();
    if (sfx) hush(sfx, ctx.currentTime);
    try { ctx.close()?.catch(() => {}); } catch { /* Already unavailable. */ }
    ctx = music = sfx = noise = null;
    next = 0;
  }

  return { configure, unlock, scene: changeScene, update, play, dispose };
}
