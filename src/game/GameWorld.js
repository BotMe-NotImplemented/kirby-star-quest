import { ABILITIES, DT, ELEMENTS, RULES } from '../config/constants.js';
import { Camera } from '../engine/camera.js';
import { EMPTY_INPUT } from '../engine/input.js';
import { Particles } from '../engine/particles.js';
import {
  FixedStepper, bounce, center, clamp, countdown, enterCannon, isActive, isOneWay,
  launchCannon, moveBody, overlaps, prepareRoom, startRescue, sweep, updatePlatforms, updateRescue,
} from '../engine/physics.js';
import { createPlayerController } from '../player/index.js';
import * as defaultLevels from '../levels/index.js';
import { createBossEncounter } from '../bosses/index.js';
import { createProgressionSystem, createAudioSystem, computeStageRank } from '../systems/index.js';

const elements = {
  fuse: 'flame', torch: 'flame', iceWall: 'flame', rope: 'sword',
  vine: 'sword', stake: 'hammer', crate: 'hammer',
};
const normalize = input => ({ ...EMPTY_INPUT, ...input });
const touched = (a, b) => overlaps(a, b) || sweep(a, b) !== Infinity;
const stamp = (room, id) => room.id + '/' + id;
const pink = '#ff55b2';

// Live getters let a slice retain ctx across room changes without stale room references.
function createContext(world) {
  return Object.freeze({
    get stage() { return world.stage; },
    get level() { return world.level; },
    get player() { return world.player; },
    get boss() { return world.boss?.body ?? null; },
    get stageStats() { return world.stageStats; },
    get progression() { return world.progression.state; },
    get checkpointMode() { return world.checkpointMode; },
    spawnProjectile: spec => world.spawnProjectile(spec),
    spawnHitbox: spec => world.spawnHitbox(spec),
    dropAbilityStar: (ability, opts) => world.dropAbilityStar(ability, opts),
    spit: () => world.spit(),
    damagePlayer: (amount, source) => world.damagePlayer(amount, source),
    collect: item => world.collect(item),
    solvePuzzle: puzzle => world.solve(puzzle),
    setArenaPlatforms: tiles => world.setArenaPlatforms(tiles),
    play: id => world.audio.play(id),
    burst: (...args) => world.particles.burst(...args),
    shake: (...args) => world.camera.shake(...args),
    hitStop: seconds => world.clock.freeze(seconds),
    emit: (type, details) => world.emit(type, details),
  });
}

export class GameWorld {
  constructor({ progression = createProgressionSystem(), audio = createAudioSystem(),
    onEvent = () => {}, levels = defaultLevels } = {}) {
    this.progression = progression;
    this.audio = audio;
    this.levels = levels;
    this.onEvent = onEvent;
    this.mode = 'map';
    this.camera = new Camera();
    this.particles = new Particles();
    this.clock = new FixedStepper();
    this.boss = this.stage = this.level = this.trial = null;
    this.ctx = createContext(this);
    this.controller = createPlayerController(this.ctx);
    this.player = this.controller.player;
    this.attacks = [];
    this.abilityStars = [];
    this.serial = 0;
  }

  emit(type, details = {}) { this.onEvent({ ...details, type }); }

  startStage(stageId) {
    const stage = this.levels.STAGES.find(s => s.id === stageId);
    if (!stage) throw new RangeError('Unknown stage ' + stageId);
    this.disposeEncounter();
    this.stage = stage;
    this.stageStats = {
      time: 0, coins: 0, dreamStars: 0, capsules: 0, scrolls: 0,
      pinkParries: 0, retries: 0, hits: 0,
    };
    this.ticks = 0;
    this.collected = new Set();
    this.checkpointMode = 'start';
    this.checkpoint = null;
    this.loadCheckpoint();
    this.emit('start', { stageId });
    return this;
  }

  disposeEncounter() {
    this.boss?.dispose();
    this.boss = null;
    this.trial = null;
    this.attacks.length = this.abilityStars.length = this.particles.items.length = 0;
    this.clock.reset();
    this.pending = EMPTY_INPUT;
  }

  loadCheckpoint() {
    this.result = this.progressCard = null;
    this.abilityStars.length = 0;
    this.level = null;
    this.level = prepareRoom(this.levels.createStage(this.stage.id, this.ctx));
    this.restoreCollected();
    this.checkpoint ??= { spawn: { ...this.level.spawn }, ability: 'neutral' };
    this.mode = 'playing';
    if (this.checkpointMode === 'boss_door') this.enterBoss(true);
    else {
      this.placePlayer(this.checkpoint.spawn, this.checkpoint.ability);
      this.audio.scene('stage');
    }
  }

  restoreCollected() {
    for (const item of this.level.collectibles) item.taken = this.collected.has(stamp(this.level, item.id));
    for (const door of this.level.portals) door.completed = this.collected.has(stamp(this.level, door.id));
  }

  placePlayer(spawn, ability, hp, mouthful = null) {
    this.controller.reset(spawn, this.progression.getLoadout(), { ability, mouthfulType: mouthful });
    const p = this.player;
    p.hp = hp ?? p.maxHearts;
    moveBody(p, this.level, 0, 0);
    this.camera.follow(p, this.level, 0, true);
  }

  retry() {
    if (!['playing', 'paused', 'defeat'].includes(this.mode)) return false;
    this.disposeEncounter();
    this.stageStats.retries++;
    this.loadCheckpoint();
    this.emit('retry', { checkpointMode: this.checkpointMode });
    return true;
  }

  pause() {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.pending = EMPTY_INPUT;
    this.audio.scene('paused');
    this.emit('pause');
  }

  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.audio.scene(this.boss ? 'boss' : 'stage');
    this.emit('resume');
  }

  toMap() {
    this.disposeEncounter();
    this.stage = this.level = null;
    this.mode = 'map';
    this.audio.scene('map');
    this.emit('map');
  }

  enterBoss(retrying = false) {
    const { arena } = this.level;
    if (this.boss || !arena || this.trial) return;
    this.checkpointMode = 'boss_door';
    if (!retrying) this.checkpoint = { spawn: { ...arena.spawn }, ability: this.player.ability };
    this.level.minX = arena.x;
    this.level.maxX = arena.x + arena.w;
    this.attacks.length = this.abilityStars.length = 0;
    this.placePlayer(arena.spawn, this.checkpoint.ability, undefined, retrying ? null : this.player.mouthfulType);
    this.boss = createBossEncounter(arena.bossId, this.ctx);
    this.audio.scene('boss');
    this.emit('boss', { bossId: arena.bossId });
  }

  setArenaPlatforms(tiles) {
    const level = this.level;
    if (!level.arena || this.checkpointMode !== 'boss_door') throw new Error('No active arena');
    const underfoot = level.platforms.some(t => t.arenaPart && t.id === this.player.groundId);
    level.platforms = level.platforms.filter(t => !t.arenaPart);
    level.platforms.push(...tiles.map(t => ({ ...t, arenaPart: true, safe: false })));
    if (underfoot) bounce(this.player);
    this.emit('arenaChange');
  }

  usePortal(portal) {
    const p = this.player;
    if (portal.kind === 'trial' && !this.trial && !portal.completed) {
      this.trial = {
        room: this.level, portal, returnTo: portal.returnTo ?? { ...p.lastSafeAnchor },
      };
      this.level = prepareRoom(this.levels.createTrialRoom(portal.trialId, this.ctx));
      this.restoreCollected();
      this.placePlayer(this.level.spawn, p.ability, p.hp, p.mouthfulType);
      this.emit('trialStart', { trialId: portal.trialId });
    } else if (portal.kind === 'return' && this.trial) {
      const { room, portal: entrance, returnTo } = this.trial;
      this.trial = null;
      this.level = room;
      this.placePlayer(returnTo, p.ability, p.hp, p.mouthfulType);
      entrance.completed = true;
      this.collect({ id: entrance.id, kind: 'trialReward', ...returnTo });
      this.emit('trialClear', { trialId: entrance.trialId });
    } else return false;
    this.attacks.length = this.abilityStars.length = this.particles.items.length = 0;
    return true;
  }

  dropAbilityStar(ability, { x, y, vx = 0, vy = -315, ttl = 18, grace = 0.42 } = {}) {
    if (!ABILITIES.includes(ability) || !this.level) return null;
    const minX = this.level.minX ?? 0;
    const maxX = Math.max(minX, (this.level.maxX ?? this.level.width ?? Infinity) - 40);
    const sx = clamp(x ?? this.player.x, minX, maxX);
    const sy = Math.max(0, y ?? (this.player.y - 8));
    const star = {
      id: 'astar_' + (++this.serial), ability,
      x: sx, y: sy, w: 40, h: 40, prevX: sx, prevY: sy,
      vx, vy, ttl, grace, isProp: true,
      onGround: false, groundId: null, dropId: null, dropTimer: 0, launchTime: 0,
    };
    this.abilityStars.push(star);
    return star;
  }

  updateAbilityStars(dt = DT) {
    const r = this.level;
    if (!r || !this.abilityStars.length) return;
    for (const s of this.abilityStars) {
      if (s.dead) continue;
      s.ttl = countdown(s.ttl, dt);
      s.grace = countdown(s.grace, dt);
      if (!s.ttl) { s.dead = true; continue; }
      const preVx = s.vx, preVy = s.vy;
      const floor = moveBody(s, r, dt, 1350);
      if (s.y > r.pitY) { s.dead = true; continue; }
      if (s.blockedX) s.vx = -preVx * 0.65;
      if (floor) {
        const impactVy = preVy + 1350 * dt;
        s.vx = Math.abs(preVx * 0.82) < 6 ? 0 : preVx * 0.82;
        if (impactVy > 95) {
          s.vy = -Math.abs(impactVy) * 0.52;
          s.onGround = false;
          s.groundId = null;
        } else {
          s.vy = 0;
        }
      }
    }
    this.abilityStars = this.abilityStars.filter(s => !s.dead && s.ttl > 0);
  }

  collect(item) {
    const key = stamp(this.level, item.id);
    if (item.taken || this.collected.has(key)) return false;
    const p = this.player, stats = this.stageStats;
    switch (item.kind) {
      case 'coin': stats.coins++; this.progression.reward({ coins: 1 }); break;
      case 'capsule': stats.capsules++; this.progression.reward({ capsules: 1 }); break;
      case 'tomato':
        p.hp = p.maxHearts;
        if (!this.trial && !this.boss) {
          this.checkpointMode = 'tomato';
          this.checkpoint = { spawn: { ...(item.spawn ?? p.lastSafeAnchor) }, ability: p.ability };
          this.emit('checkpoint');
        }
        break;
      case 'trialReward':
      case 'scroll':
        stats.scrolls++;
        this.progression.reward({ scrolls: 1 });
        if (item.kind === 'trialReward') stats.dreamStars = Math.min(3, stats.dreamStars + 1);
        break;
      case 'dreamStar': stats.dreamStars = Math.min(3, stats.dreamStars + 1); break;
      default: return false;
    }
    this.collected.add(key);
    item.taken = true;
    this.audio.play(item.kind === 'coin' ? 'coin' : 'item');
    this.particles.burst(item.x + (item.w ?? 0) / 2, item.y, '#ffcd48', item.kind === 'coin' ? 5 : 15);
    this.emit('collect', { kind: item.kind, id: item.id });
    return true;
  }

  damagePlayer(amount = 1, source = 'contact') {
    if (!Number.isFinite(amount) || amount <= 0) throw new RangeError('Invalid damage');
    const p = this.player;
    if (this.mode !== 'playing' || p.invulnerable || p.bubble || p.cannonId || p.launchTime) return false;
    p.hp = Math.max(0, p.hp - amount);
    this.stageStats.hits++;
    p.invulnerable = RULES.damageIFrames;
    p.hitFlash = 0.14;
    this.camera.shake();
    this.audio.play('hurt');
    this.emit('hurt', { source, hp: p.hp });
    if (!p.hp) this.defeat();
    return true;
  }

  defeat() {
    const b = this.boss?.body;
    this.progressCard = b ? {
      name: b.name, phase: b.phase, phaseCount: b.phaseCount, progress: 1 - b.hp / b.maxHp,
    } : null;
    this.mode = 'defeat';
    this.audio.scene('paused');
    this.emit('defeat', { card: this.progressCard });
  }

  clear() {
    if (this.mode !== 'playing') return;
    this.result = {
      ...this.stageStats, hearts: this.player.hp, maxHearts: this.player.maxHearts,
      parSeconds: this.stage.parSeconds,
    };
    this.result.rank = computeStageRank(this.result);
    this.progression.recordClear(this.stage.id, this.result);
    this.mode = 'clear';
    this.audio.scene('map');
    this.audio.play('clear');
    this.emit('clear', { result: this.result });
  }

  spawnProjectile(spec) { return this.makeAttack('projectile', spec); }
  spawnHitbox(spec) { return this.makeAttack('melee', spec); }

  makeAttack(kind, spec) {
    const superStar = spec.tag === 'super_pink_star';
    const attack = {
      vx: 0, vy: 0, gravity: 0, damage: superStar ? 6 : 1, tag: 'neutral', pierce: superStar,
      stagger: superStar ? 6 : 1,
      ttl: kind === 'projectile' ? 3 : 0.12, canInhale: kind === 'projectile',
      ...spec, id: ++this.serial, kind, prevX: spec.x, prevY: spec.y, hitIds: new Set(),
    };
    if (!ELEMENTS.includes(attack.tag) || !['player', 'hostile'].includes(attack.team) ||
      ![attack.x, attack.y, attack.w, attack.h, attack.ttl, attack.vx, attack.vy,
        attack.damage, attack.gravity, attack.stagger].every(Number.isFinite) ||
      attack.w <= 0 || attack.h <= 0 || attack.ttl <= 0 || attack.damage <= 0 ||
      (attack.follow && attack.team !== 'player')) throw new TypeError('Invalid attack');
    if (attack.follow) {
      attack.offsetX = attack.x - this.player.x;
      attack.offsetY = attack.y - this.player.y;
    }
    if (attack.isPinkParry) attack.spriteKey = 'prop_pink_parry_star';
    this.attacks.push(attack);
    return attack;
  }

  spit() {
    const p = this.player;
    if (!p.mouthfulType) return false;
    const superStar = p.mouthfulType === 'super_pink_star';
    p.mouthfulType = null;
    const size = superStar ? 99 : 48;
    this.spawnProjectile({
      team: 'player', tag: superStar ? 'super_pink_star' : 'star', w: size, h: size,
      x: p.x + (p.w - size) / 2 + p.facing * p.w / 2, y: p.y + (p.h - size) / 2,
      damage: superStar ? 6 : 2, stagger: superStar ? 6 : 1,
      vx: p.facing * (superStar ? 1050 : 710), pierce: superStar, ttl: 1.65,
      spriteKey: superStar ? 'prop_pink_parry_star' : 'prop_dream_star',
    });
    if (superStar) {
      this.stageStats.pinkParries++;
      this.emit('parry', { method: 'spit' });
      this.camera.shake(4);
    }
    this.audio.play(superStar ? 'parry' : 'attack');
    return true;
  }

  removeEnemy(e, cause) {
    if (e.dead) return;
    e.dead = true;
    this.levels.onEnemyDefeated(e, cause, this.ctx);
    this.emit('enemyDefeated', { id: e.id, cause });
  }

  tryInhale() {
    const p = this.player;
    if (!p.inhaling || !p.intake) return;
    const stars = this.abilityStars.filter(s => !s.dead && s.grace <= 0);
    const candidates = [
      ...this.level.traps.filter(t => t.isPinkParry || t.canInhale),
      ...this.attacks.filter(a => a.team === 'hostile'),
      ...stars,
      ...this.level.enemies,
    ].filter(t => !t.dead && !t.frozen && t.canInhale !== false);

    const targets = candidates.filter(t => touched(t, p.intake));
    targets.sort((a, b) => Number(!!b.isPinkParry) - Number(!!a.isPinkParry)
      || Math.abs(center(a).x - center(p).x) - Math.abs(center(b).x - center(p).x));
    const t = targets[0];
    if (!t) {
      const cone = {
        x: p.facing > 0 ? p.x + p.w - 16 : p.x + 16 - 260,
        y: p.y - 48, w: 260, h: p.h + 96,
      };
      const mouthX = p.x + p.w / 2 + p.facing * 18;
      const mouthY = p.y + p.h / 2;
      for (const item of candidates) {
        if (!overlaps(item, cone)) continue;
        const c = center(item);
        const dx = mouthX - c.x, dy = mouthY - c.y;
        const dist = Math.hypot(dx, dy) || 1;
        item.x += (dx / dist) * Math.min(Math.abs(dx), 390 * DT);
        if (item.isPinkParry || item.ability) {
          item.y += (dy / dist) * Math.min(Math.abs(dy), 250 * DT);
        }
        if (item.ability) {
          item.vx = (dx / dist) * 260;
          item.vy = Math.min(item.vy, (dy / dist) * 180);
        }
      }
      return;
    }

    if (t.ability) {
      const old = p.ability, next = t.ability;
      t.dead = true;
      this.abilityStars = this.abilityStars.filter(s => !s.dead);
      this.controller.equipAbility(next);
      if (old !== 'neutral') {
        this.dropAbilityStar(old, {
          x: p.x - p.facing * 14, y: p.y - 8,
          vx: -p.facing * 145, vy: -330, grace: 0.42,
        });
      }
      this.emit('abilitySwap', { ability: next, previous: old });
      return;
    }

    const tag = t.isPinkParry ? 'super_pink_star' : (t.copyTag ?? 'neutral');
    if (p.directInhale && ABILITIES.includes(tag)) {
      const old = p.ability;
      if (this.level.enemies.includes(t)) this.removeEnemy(t, 'inhale');
      else t.dead = true;
      this.controller.equipAbility(tag);
      if (old !== 'neutral') {
        this.dropAbilityStar(old, {
          x: p.x - p.facing * 14, y: p.y - 8,
          vx: -p.facing * 145, vy: -330, grace: 0.42,
        });
      }
      this.emit('abilitySwap', { ability: tag, previous: old });
      return;
    }

    if (!this.controller.takeMouthful(tag)) return;
    if (this.level.enemies.includes(t)) this.removeEnemy(t, 'inhale');
    else t.dead = true;
    this.emit('inhale', { mouthfulType: p.mouthfulType });
  }

  triggerPinkBounce(t) {
    const p = this.player;
    t.dead = true;
    p.parryWindow = 0;
    bounce(p, RULES.parrySpeed);
    p.invulnerable = Math.max(p.invulnerable, RULES.parryIFrames);
    this.stageStats.pinkParries++;
    this.clock.freeze(RULES.parryStop);
    this.particles.burst(t.x + t.w / 2, t.y, pink, 19, 270);
    this.camera.shake(4);
    this.audio.play('parry');
    this.emit('parry', { method: 'stomp' });
    return true;
  }

  parry(t) {
    const p = this.player;
    const falling = p.vy >= 0 && p.prevY + p.h <= (t.prevY ?? t.y) + 15;
    if (!t.isPinkParry || (!falling && !(p.parryWindow && !p.onGround))) return false;
    return this.triggerPinkBounce(t);
  }

  solve(q) {
    if (q.solved) return;
    q.solved = true;
    const r = this.level;
    const solid = r.platforms.find(t => t.id === q.platformId);
    if (solid) solid.broken = true;
    for (const id of q.targets ?? []) {
      const tile = r.platforms.find(t => t.id === id);
      if (tile?.gate) tile.broken = true;
      else if (tile) tile.hidden = false;
      const cannon = r.cannons.find(c => c.id === id);
      if (cannon) cannon.lit = true;
      const weight = r.puzzles.find(t => t.id === id && t.kind === 'weight');
      if (weight) { weight.falling = true; weight.vy = 0; }
    }
    this.audio.play('item');
    this.emit('puzzle', { id: q.id, kind: q.kind });
  }

  freezeZone(z) {
    z.frozenFor = RULES.crustDuration;
    const id = 'crust:' + z.id;
    let t = this.level.platforms.find(tile => tile.id === id);
    if (!t) {
      t = { id, kind: 'iceCrust', x: z.x, y: z.y, w: z.w, h: 22, oneWay: true };
      this.level.platforms.push(t);
    }
    t.remaining = z.frozenFor; t.active = true;
    this.emit('freeze', { id: z.id });
  }

  tryPogoBounce(hit) {
    if (hit.pogo && !hit.pogoBounced && !this.player.onGround) {
      hit.pogoBounced = true;
      bounce(this.player, 720);
      this.player.invulnerable = Math.max(this.player.invulnerable, 0.16);
    }
  }

  hitTarget(hit, kind, target) {
    if (kind === 'puzzle') {
      if (elements[target.kind] === hit.tag) this.solve(target);
      this.levels.onPuzzleHit(target, hit, this.ctx);
      const hitSolid = target.solved || !!target.platformId;
      if (hitSolid) this.tryPogoBounce(hit);
      return hitSolid;
    }
    if (kind === 'liquid') { this.freezeZone(target); return false; }
    if (kind === 'wall') return true;
    if (kind === 'boss') {
      const phase = target.phase;
      const applied = this.boss.takeHit(hit);
      this.tryPogoBounce(hit);
      if (target.phase !== phase) this.emit('bossPhase', { phase: target.phase });
      if (target.hp <= 0) this.clear();
      return applied;
    }
    if (hit.tag === 'ice') {
      Object.assign(target, { frozen: true, vx: 0, vy: 0, anchor: 'bottom-center' });
    } else {
      target.hp -= hit.damage;
      target.hitFlash = 0.1;
      if (target.hp <= 0) this.removeEnemy(target, hit.tag);
    }
    this.tryPogoBounce(hit);
    return true;
  }

  resolveMechanismAttack(hit) {
    if (hit.bypassShield || hit.damage >= 15) return;
    const mechs = this.boss?.mechanisms;
    if (!mechs?.length) return;
    for (const mech of mechs) {
      if (hit.dead || this.mode !== 'playing') return;
      const key = 'mech:' + mech.id;
      if (!mech.active || hit.hitIds.has(key) || !touched(hit, mech)) continue;
      const phase = this.boss.body.phase;
      if (this.boss.onMechanismHit?.(mech, hit)) {
        hit.hitIds.add(key);
        this.tryPogoBounce(hit);
        if (this.boss.body.phase !== phase) this.emit('bossPhase', { phase: this.boss.body.phase });
        if (this.boss.body.hp <= 0) this.clear();
        if (!hit.pierce) hit.dead = true;
      }
    }
  }

  resolveAttack(hit) {
    const r = this.level;
    if (hit.pogo && !hit.pogoBounced && !this.player.onGround) {
      for (const t of [...r.traps, ...this.attacks]) {
        if (!t.dead && t.team !== 'player' && t.isPinkParry && touched(hit, t)) {
          hit.pogoBounced = true;
          this.triggerPinkBounce(t);
          break;
        }
      }
    }
    const targets = [];
    function add(kind, target, bounds = target) {
      const key = kind + ':' + target.id;
      if (hit.hitIds.has(key) || target.dead || target.solved) return;
      const time = sweep(hit, bounds);
      if (time !== Infinity) targets.push({ time, key, kind, target });
    }
    for (const q of r.puzzles) add('puzzle', q);
    if (hit.tag === 'ice') for (const z of r.zones) {
      if (z.kind === 'water' || z.kind === 'magma') add('liquid', z, { ...z, y: z.y - 24, h: z.h + 24 });
    }
    for (const e of r.enemies) add('enemy', e);
    if (this.boss) {
      const b = this.boss.body;
      const incomingToEmbeddedMech = b.shielded && hit.pierce && hit.vx !== 0 &&
        this.boss.mechanisms?.some(m => m.active && overlaps(m, b) &&
          hit.y < m.y + m.h && hit.y + hit.h > m.y &&
          (hit.vx > 0 ? hit.x < m.x + m.w : hit.x + hit.w > m.x));
      if (!incomingToEmbeddedMech) add('boss', b);
    }
    if (!hit.pierce && hit.kind === 'projectile') {
      for (const tile of r.platforms) if (isActive(tile) && !isOneWay(tile)) add('wall', tile);
    }
    targets.sort((a, b) => a.time - b.time);
    for (const { key, kind, target } of targets) {
      if (hit.dead || this.mode !== 'playing') return;
      hit.hitIds.add(key);
      if (this.hitTarget(hit, kind, target) && !hit.pierce) hit.dead = true;
    }
  }

  updateBossMechanisms(frame) {
    const mechs = this.boss?.mechanisms;
    if (!mechs?.length || this.mode !== 'playing') return;
    const p = this.player;
    for (const mech of mechs) {
      if (!mech.active || !touched(p, mech)) continue;
      const phase = this.boss.body.phase;
      const handled = this.boss.onPlayerOverlapMechanism?.(mech, p, frame);
      if (!handled && (mech.kind === 'orb' || mech.kind === 'switch' || (mech.kind === 'hat' && p.vy > 0))) {
        if (this.boss.onMechanismHit?.(mech, { team: 'player', tag: 'stomp', damage: 2, stagger: 2 })) {
          bounce(p, 760);
          p.invulnerable = Math.max(p.invulnerable, 0.22);
          this.audio.play('jump');
        }
      }
      if (this.boss.body.phase !== phase) this.emit('bossPhase', { phase: this.boss.body.phase });
      if (this.boss.body.hp <= 0) { this.clear(); return; }
      if (p.cannonId) return;
    }
  }

  updatePuzzles() {
    const r = this.level;
    for (const q of r.puzzles) {
      if (!q.falling || q.solved) continue;
      q.vy += RULES.gravity * DT;
      q.y += q.vy * DT;
      for (const floor of r.puzzles) {
        if (floor.kind === 'crackedFloor' && q.targets?.includes(floor.id) && overlaps(floor, q)) {
          this.solve(floor);
          this.solve(q);
          this.camera.shake(6);
        }
      }
    }
    for (const e of r.enemies) {
      e.hitFlash = countdown(e.hitFlash, DT);
      if (e.dead || !e.frozen) continue;
      if (e.parked) {
        e.prevX = e.x;
        e.prevY = e.y;
        continue;
      }
      if (this.boss && e.x < r.minX) continue;
      moveBody(e, r, DT);
      if (e.y > r.pitY) { this.removeEnemy(e, 'pit'); continue; }
      if (e.vx) for (const other of r.enemies) {
        if (e !== other && !other.dead && touched(e, other)) this.removeEnemy(other, 'iceBlock');
      }
      for (const plate of r.puzzles) {
        if (plate.kind !== 'plate' || plate.solved || !e.onGround || !overlaps(e, plate)) continue;
        e.vx = 0; e.parked = true;
        e.x = plate.x + (plate.w - e.w) / 2;
        this.solve(plate);
      }
    }
  }

  updateAttacks() {
    for (const a of this.attacks) {
      a.prevX = a.x; a.prevY = a.y;
      if (a.follow) {
        a.x = this.player.x + a.offsetX;
        a.y = this.player.y + a.offsetY;
      } else {
        a.vy += a.gravity * DT;
        a.x += a.vx * DT; a.y += a.vy * DT;
      }
    }
    this.tryInhale();
    for (const a of this.attacks) {
      if (a.dead || a.team !== 'player') continue;
      this.resolveMechanismAttack(a);
      if (!a.dead && this.mode === 'playing') this.resolveAttack(a);
    }
    for (const t of [...this.level.traps, ...this.attacks]) {
      if (t.dead || t.team === 'player' || this.mode !== 'playing' || !touched(t, this.player)) continue;
      if (!this.parry(t) && this.damagePlayer(t.damage ?? 1, t.id) && !t.pierce) t.dead = true;
    }
    this.attacks = this.attacks.filter(a => !a.dead && (a.ttl = countdown(a.ttl, DT)) > 0);
  }

  contacts() {
    const p = this.player, r = this.level;
    for (const e of r.enemies) {
      if (this.mode !== 'playing') return;
      if (e.dead || !touched(p, e)) continue;
      if (e.frozen) {
        if (!e.parked && !e.vx) e.vx = center(p).x <= center(e).x ? 575 : -575;
      } else if (p.launchTime) this.removeEnemy(e, 'launch');
      else if (p.vy >= 0 && p.prevY + p.h <= (e.prevY ?? e.y) + 12) {
        this.removeEnemy(e, 'stomp');
        bounce(p);
        this.audio.play('jump');
      } else this.damagePlayer(1, e.id);
    }
    for (const z of r.zones) {
      if (!z.frozenFor && ['spikes', 'water', 'magma'].includes(z.kind) && overlaps(p, z)) {
        if (this.damagePlayer(1, z.kind) && p.hp) bounce(p, 600);
      }
    }
    if (this.boss && !this.boss.body.stunned && overlaps(p, this.boss.body)) this.damagePlayer(1, 'boss');
  }

  // advance accepts either an InputFrame or a lazy sampler. No edge is lost on a 0-tick frame.
  advance(seconds, input = EMPTY_INPUT) {
    if (this.mode !== 'playing') return 0;
    const sample = typeof input === 'function';
    if (!sample) this.pending = {
      held: input.held ?? {}, pressed: { ...this.pending.pressed, ...input.pressed },
      released: { ...this.pending.released, ...input.released },
    };
    return this.clock.advance(seconds, () => {
      this.step(sample ? input() : this.pending);
      this.pending = { ...EMPTY_INPUT, held: this.pending.held };
      return this.mode === 'playing';
    });
  }

  step(input = EMPTY_INPUT) {
    if (this.mode !== 'playing') return;
    const frame = normalize(input);
    const p = this.player, r = this.level;
    this.stageStats.time = ++this.ticks * DT;
    this.particles.update(DT);
    p.hitFlash = countdown(p.hitFlash, DT);
    p.invulnerable = countdown(p.invulnerable, DT);
    if (p.bubble) {
      updateRescue(p, DT);
      this.camera.follow(p, r, DT);
      return;
    }
    updatePlatforms(r, DT);
    if (this.boss) this.boss.update(DT);
    else this.levels.updateLevel(DT, this.ctx);
    if (this.mode !== 'playing') return;
    this.updatePuzzles();
    this.updateAbilityStars(DT);
    const fireCannon = frame.pressed.jump || frame.pressed.attack || frame.pressed.inhale || frame.pressed.action;
    if (p.cannonId) {
      const c = r.cannons.find(c => c.id === p.cannonId);
      if (c) {
        if (fireCannon) {
          launchCannon(p, c);
          this.audio.play('launch');
          this.camera.shake(5);
        }
      } else {
        const mech = this.boss?.mechanisms?.find(m => m.id === p.cannonId && m.active);
        if (!mech) p.cannonId = null;
        else {
          const handled = this.boss.onPlayerOverlapMechanism?.(mech, p, frame);
          if (!handled && fireCannon) {
            launchCannon(p, { ...mech, angle: mech.aimAngle ?? mech.angle ?? -Math.PI / 3 });
            this.audio.play('launch');
            this.camera.shake(5);
          }
        }
      }
    } else {
      this.controller.update(DT, frame);
      if (p.y < 0) { p.y = 0; p.vy = Math.max(0, p.vy); }
      if (p.y > r.pitY) {
        this.stageStats.hits++;
        this.audio.play('hurt');
        if (!startRescue(p)) this.defeat();
        else {
          this.attacks = this.attacks.filter(a => !a.follow);
          this.emit('rescue');
        }
        return;
      }
      for (const c of r.cannons) {
        if (overlaps(c, p) && enterCannon(p, c)) {
          p.inhaling = false; p.intake = null;
          this.emit('cannon');
        }
      }
      for (const item of r.collectibles) if (!item.taken && touched(p, item)) this.collect(item);
      if (frame.pressed.up) {
        const door = r.portals.find(t => overlaps(p, t));
        if (door && this.usePortal(door)) return;
      }
      if (r.arena && !this.boss && p.x >= r.arena.triggerX) { this.enterBoss(); return; }
      if (this.boss && !p.cannonId) this.updateBossMechanisms(frame);
    }
    this.updateAttacks();
    if (this.mode === 'playing' && !p.cannonId) this.contacts();
    this.camera.follow(p, r, DT);
  }
}
