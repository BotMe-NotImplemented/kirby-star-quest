export const COPY_COLORS = {
  flame: '#ff8d49', sword: '#ffe184', ice: '#a9edff', hammer: '#ffb3df',
};

export const SWORD_COMBO = [
  { w: 96, h: 46, top: 4, damage: 2, stagger: 1, ttl: 0.10, cooldown: 0.18 },
  { w: 114, h: 89, top: -39, damage: 2, stagger: 2, ttl: 0.12, cooldown: 0.21 },
  { w: 129, h: 70, top: -13, damage: 3, stagger: 3, ttl: 0.15, cooldown: 0.31 },
];

export function frontBox(p, w, h, top, inset) {
  return { x: p.facing > 0 ? p.x + p.w - inset : p.x + inset - w, y: p.y + top, w, h };
}

export function attackWithCopy(ctx, p, comboStep) {
  const tag = p.ability;
  const evolved = p.tiers[tag] === 2;
  let hitIds;
  // Each component uses the core resolver with one contact history per action.
  function spawn({ w, h, top, speed, inset = 12, ...spec }) {
    const hit = {
      team: 'player', tag, facing: p.facing, ...frontBox(p, w, h, top, inset), ...spec,
    };
    const attack = speed
      ? ctx.spawnProjectile({ ...hit, vx: speed * p.facing, canInhale: false })
      : ctx.spawnHitbox({ ...hit, follow: true, pierce: true });
    if (hitIds) attack.hitIds = hitIds;
    else hitIds = attack.hitIds;
  }

  switch (tag) {
    case 'flame':
      if (evolved) {
        spawn({ w: 84, h: 58, top: -6, speed: 1040, damage: 4, stagger: 4, pierce: true, ttl: 0.66 });
        ctx.burst(p.x + p.w / 2 + p.facing * 42, p.y + p.h - 2, '#6ef0ff', 14, 215);
        return 0.27;
      }
      spawn({ w: 54, h: 48, top: 2, damage: 2, ttl: 0.09 });
      spawn({ w: 32, h: 32, top: 10, speed: 810, damage: 2, ttl: 0.57 });
      return 0.19;
    case 'sword': {
      if (evolved) {
        spawn({
          w: 154, h: 114, top: p.onGround ? -48 : 0, damage: 4, stagger: 4, ttl: 0.16,
        });
        if (p.hp >= p.maxHearts) {
          spawn({ w: 58, h: 26, top: 13, speed: 940, damage: 3, stagger: 2, pierce: true, ttl: 0.64 });
        }
        return 0.32;
      }
      if (!p.onGround) {
        spawn({ w: 96, h: 79, top: 12, damage: 2, stagger: 2, ttl: 0.13 });
        return 0.22;
      }
      const { cooldown, ...slash } = SWORD_COMBO[comboStep];
      spawn(slash);
      return cooldown;
    }
    case 'ice':
      if (evolved) {
        spawn({ w: 76, h: 88, top: -20, speed: 805, damage: 3, stagger: 3, pierce: true, ttl: 0.69 });
        for (const direction of [-1, 1]) {
          spawn({
            w: 23, h: 23, top: 15 + direction * 15, speed: 690, vy: direction * 275,
            damage: 2, stagger: 2, pierce: true, ttl: 0.56,
          });
        }
        return 0.36;
      }
      spawn({ w: 44, h: 68, top: -3, damage: 2, ttl: 0.12 });
      spawn({ w: 36, h: 36, top: 16, speed: 665, damage: 2, ttl: 0.68 });
      return 0.29;
    case 'hammer':
      ctx.shake(evolved ? 7 : 4, evolved ? 0.16 : 0.1);
      if (evolved) {
        spawn({ w: 143, h: 154, top: -97, damage: 6, stagger: 7, ttl: 0.18 });
        if (p.onGround) {
          spawn({
            w: 30, h: 25, top: p.h - 25, speed: 565, damage: 3, stagger: 3,
            pierce: true, ttl: 0.31, spriteKey: 'prop_dream_star',
          });
        }
        return 0.56;
      }
      spawn({ w: 95, h: 104, top: -49, damage: 3, stagger: 3, ttl: 0.15 });
      return 0.47;
  }
}
