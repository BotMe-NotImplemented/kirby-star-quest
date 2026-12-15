// W3 replacement boundary. A compact warn → attack → recover cycle for each arena.
import { clamp, countdown, createBody } from '../engine/physics.js';

const roster = {
  tree_elder: ['贪吃巨树长老', 12, 2, 'boss_tree_p1', 'boss_tree_p2'],
  clockwork_penguin: ['发条魔术企鹅', 14, 2, 'boss_penguin', 'boss_penguin'],
  steam_airship: ['蒸汽齿轮飞艇舰长', 12, 2, 'boss_airship', 'boss_airship'],
  star_hammer_king: ['星锤大王', 21, 3, 'boss_king_p1', 'boss_king_p3'],
};

export function createBossEncounter(bossId, ctx) {
  if (!Object.hasOwn(roster, bossId)) throw new RangeError('Unknown boss ' + bossId);
  const [name, hp, phaseCount, first, last] = roster[bossId];
  const { x: left, w } = ctx.level.arena;
  const flying = bossId === 'steam_airship';
  const body = createBody({
    id: bossId, name, hp, maxHp: hp, phase: 1, phaseCount, facing: -1,
    x: left + w - 320, y: flying ? 299 : 386, w: 174, h: 198, spriteKey: first,
    anchor: flying ? 'center' : 'bottom-center', stagger: 0, state: 'recover', stunned: 0,
  });
  const telegraphs = [];
  let time = 0, delay = 0.55, attack = 0, warning = 0;

  function takeHit(hit) {
    if (body.hp <= 0) return false;
    body.hp = Math.max(0, body.hp - hit.damage);
    body.hitFlash = 0.13;
    body.stagger += hit.stagger ?? 1;
    if (body.stagger >= 8) {
      body.stagger = 0; body.stunned = 1.25;
      body.state = 'stunned'; telegraphs.length = 0;
    }
    const phase = Math.min(phaseCount, 1 + Math.floor((hp - body.hp) * phaseCount / hp));
    if (phase !== body.phase && body.hp) {
      body.phase = phase;
      body.spriteKey = phase === phaseCount ? last : first;
      ctx.shake(8, 0.26);
      if (bossId === 'star_hammer_king' && phase === 3) {
        ctx.setArenaPlatforms([0, 1, 2].map(i => ({
          id: 'raft-' + i, kind: 'moving', oneWay: true, w: 270, h: 43,
          x: left + 275 + i * 341, y: 545,
          motion: { dx: 24, dy: 38, period: 3.2 + i / 2 },
        })));
      }
    }
    return true;
  }

  function warn() {
    body.state = 'warn';
    warning = delay = 1 - body.phase * 0.085;
    const pink = attack % 2 === 0;
    const line = clamp(ctx.player.x - 43, left, left + w - 145);
    if (pink) {
      const right = body.facing > 0;
      telegraphs.push({ kind: 'pink', x: right ? body.x + body.w : left,
        y: 472, w: right ? left + w - body.x - body.w : body.x - left, h: 57, progress: 0 });
    } else {
      const count = bossId === 'clockwork_penguin' || body.phase === 3 ? 3 : 1;
      for (let i = 0; i < count; i++) telegraphs.push({
        kind: 'column', x: clamp(line + [0, 256, -256][i], left, left + w - 124),
        y: 155, w: 124, h: 429, progress: 0,
      });
    }
  }

  function fire() {
    for (const t of telegraphs) {
      if (t.kind === 'pink') {
        const dir = t.x === left ? -1 : 1;
        ctx.spawnProjectile({ team: 'hostile', tag: 'star', isPinkParry: true,
          x: dir < 0 ? t.x + t.w - 56 : t.x, y: t.y, w: 57, h: 57,
          vx: dir * (238 + body.phase * 26), ttl: 5 });
      } else ctx.spawnHitbox({ team: 'hostile', tag: 'neutral', damage: 1,
        x: t.x, y: t.y, w: t.w, h: t.h, ttl: 0.25, pierce: true });
    }
    telegraphs.length = 0;
    attack++;
    body.state = 'recover';
    delay = 1.2 - 0.12 * body.phase;
  }

  function update(dt) {
    time += dt;
    body.prevX = body.x; body.prevY = body.y;
    body.hitFlash = countdown(body.hitFlash, dt);
    if (bossId === 'star_hammer_king' && body.phase === 3) {
      const raft = ctx.level.platforms.find(t => t.id === 'raft-2');
      if (raft) { body.x = raft.x + (raft.w - body.w) / 2; body.y = raft.y - body.h; }
    }
    if (body.stunned) {
      body.stunned = countdown(body.stunned, dt);
      if (!body.stunned) { body.state = 'recover'; delay = 0.4; }
      return;
    }
    if (body.state !== 'warn') body.facing = ctx.player.x < body.x ? -1 : 1;
    if (flying) body.y = 303 + Math.sin(time * 1.9) * 65;
    if (bossId === 'clockwork_penguin') body.x = left + 855 + Math.sin(time * 1.3) * 178;
    body.scaleX = 1 + Math.sin(time * 4) * 0.023;
    body.scaleY = 2 - body.scaleX;
    delay = countdown(delay, dt);
    for (const t of telegraphs) t.progress = 1 - delay / warning;
    if (delay === 0) {
      if (body.state === 'warn') fire();
      else warn();
    }
  }
  return { body, telegraphs, update, takeHit, dispose() { telegraphs.length = 0; } };
}
