export const COPY_COLORS = {
  flame: '#ff8d49', sword: '#ffe184', ice: '#a9edff', hammer: '#ffb3df',
};

export const SWORD_COMBO = [
  { w: 98, h: 48, top: 3, damage: 2, stagger: 1, ttl: 0.10, cooldown: 0.18 },
  { w: 116, h: 90, top: -39, damage: 2, stagger: 2, ttl: 0.12, cooldown: 0.20 },
  { w: 132, h: 72, top: -13, damage: 3, stagger: 3, ttl: 0.15, cooldown: 0.28 },
];

export function frontBox(p, w, h, top, inset) {
  return { x: p.facing > 0 ? p.x + p.w - inset : p.x + inset - w, y: p.y + top, w, h };
}

export function aroundBox(p, padX, padY, shiftY = 0) {
  return { x: p.x - padX, y: p.y - padY + shiftY, w: p.w + padX * 2, h: p.h + padY * 2 };
}

export function attackAirPuff(ctx, p) {
  const close = ctx.spawnHitbox({
    team: 'player', tag: 'neutral', facing: p.facing,
    ...frontBox(p, 38, 34, 9, 10), damage: 1, stagger: 1, ttl: 0.08,
    follow: true, pierce: true, move: 'air_puff',
  });
  const puff = ctx.spawnProjectile({
    team: 'player', tag: 'neutral', facing: p.facing,
    ...frontBox(p, 34, 28, 12, 6), vx: p.facing * 540,
    damage: 1, stagger: 1, ttl: 0.21, canInhale: false, move: 'air_puff',
  });
  puff.hitIds = close.hitIds;
  ctx.burst(p.x + p.w / 2 + p.facing * 26, p.y + p.h / 2, '#dff9ff', 6, 145);
  return 0.15;
}

export function attackWithCopy(ctx, p, opts = 0) {
  const { comboStep = 0, move = 'tap' } = typeof opts === 'number' ? { comboStep: opts } : opts;
  const tag = p.ability;
  const evolved = p.tiers[tag] === 2;
  let hitIds;

  function link(attack) {
    if (hitIds) attack.hitIds = hitIds;
    else hitIds = attack.hitIds;
    return attack;
  }

  function spawn({ w, h, top, speed, inset = 12, ...spec }) {
    const hit = {
      team: 'player', tag, facing: p.facing, ...frontBox(p, w, h, top, inset), ...spec,
    };
    return link(speed
      ? ctx.spawnProjectile({ ...hit, vx: speed * p.facing, canInhale: false })
      : ctx.spawnHitbox({ ...hit, follow: true, pierce: true }));
  }

  function spawnAround(padX, padY, spec, shiftX = 0, shiftY = 0) {
    const box = aroundBox(p, padX, padY, shiftY);
    box.x += shiftX;
    return link(ctx.spawnHitbox({
      team: 'player', tag, facing: p.facing, ...box, follow: true, pierce: true, ...spec,
    }));
  }

  switch (tag) {
    case 'flame': {
      if (move === 'dash') {
        spawnAround(evolved ? 36 : 26, 8, {
          damage: evolved ? 5 : 3, stagger: evolved ? 4 : 3, ttl: 0.22, move: 'flame_dash',
        }, p.facing * 14);
        ctx.burst(p.x + p.w / 2 - p.facing * 14, p.y + p.h / 2, evolved ? '#6ef0ff' : '#ff8642', 14, 240);
        return 0.24;
      }
      if (move === 'stream') {
        const wave = Math.sin((ctx.level?.time ?? 0) * 28) * 38;
        spawn({
          w: evolved ? 72 : 58, h: evolved ? 54 : 46, top: 2,
          damage: evolved ? 2 : 1, stagger: 1, ttl: 0.09, move: 'flamethrower',
        });
        spawn({
          w: evolved ? 46 : 34, h: evolved ? 40 : 30, top: 9,
          speed: evolved ? 760 : 590, vy: wave,
          damage: evolved ? 3 : 2, stagger: 1, pierce: true, ttl: 0.24, move: 'flamethrower',
        });
        ctx.burst(p.x + p.w / 2 + p.facing * 36, p.y + p.h / 2, evolved ? '#6ef0ff' : '#ff9447', 4, 175);
        return 0.09;
      }
      if (evolved) {
        spawn({ w: 84, h: 58, top: -6, speed: 1040, damage: 4, stagger: 4, pierce: true, ttl: 0.66 });
        ctx.burst(p.x + p.w / 2 + p.facing * 42, p.y + p.h - 2, '#6ef0ff', 14, 215);
        return 0.24;
      }
      spawn({ w: 54, h: 48, top: 2, damage: 2, ttl: 0.09 });
      spawn({ w: 32, h: 32, top: 10, speed: 810, damage: 2, ttl: 0.57 });
      return 0.19;
    }

    case 'sword': {
      if (move === 'charge') {
        spawnAround(evolved ? 94 : 74, 18, {
          damage: evolved ? 7 : 5, stagger: evolved ? 6 : 4, ttl: 0.20, move: 'spin_cleave',
        }, 0, -4);
        if (evolved && p.hp >= p.maxHearts) {
          for (const dir of [-1, 1]) {
            link(ctx.spawnProjectile({
              team: 'player', tag, facing: dir,
              x: dir > 0 ? p.x + p.w - 8 : p.x + 8 - 58, y: p.y + 13, w: 58, h: 26,
              vx: dir * 940, damage: 3, stagger: 2, pierce: true, ttl: 0.56, canInhale: false,
            }));
          }
        }
        ctx.shake(5, 0.12);
        ctx.burst(p.x + p.w / 2, p.y + p.h / 2, '#ffe885', 16, 250);
        return 0.22;
      }
      if (move === 'pogo') {
        const pad = evolved ? 26 : 18;
        link(ctx.spawnHitbox({
          team: 'player', tag, facing: p.facing,
          x: p.x - pad, y: p.y + p.h - 14, w: p.w + pad * 2, h: evolved ? 78 : 64,
          damage: evolved ? 4 : 3, stagger: 3, ttl: 0.16,
          follow: true, pierce: true, pogo: true, move: 'pogo_slash',
        }));
        ctx.burst(p.x + p.w / 2, p.y + p.h + 12, '#8affd1', 8, 165);
        return 0.18;
      }
      if (!p.onGround || move === 'air') {
        spawnAround(evolved ? 52 : 38, evolved ? 32 : 22, {
          damage: evolved ? 4 : 3, stagger: evolved ? 3 : 2, ttl: 0.17, move: 'sword_wheel',
        });
        if (evolved && p.hp >= p.maxHearts) {
          spawn({ w: 58, h: 26, top: 13, speed: 940, damage: 3, stagger: 2, pierce: true, ttl: 0.64 });
        }
        return 0.20;
      }
      if (evolved) {
        const step = comboStep % 3;
        const widths = [154, 166, 178];
        const damages = [4, 4, 5];
        spawn({
          w: widths[step], h: 114 + step * 6, top: -48 - step * 3,
          damage: damages[step], stagger: 4 + (step === 2 ? 1 : 0), ttl: 0.16,
        });
        if (p.hp >= p.maxHearts) {
          spawn({ w: 58, h: 26, top: 13, speed: 940, damage: 3, stagger: 2, pierce: true, ttl: 0.64 });
        }
        return 0.24;
      }
      const { cooldown, ...slash } = SWORD_COMBO[comboStep % SWORD_COMBO.length];
      spawn(slash);
      return cooldown;
    }

    case 'ice': {
      if (move === 'dash') {
        spawn({
          w: evolved ? 126 : 102, h: 50, top: 1, inset: 18,
          damage: evolved ? 4 : 3, stagger: 3, ttl: 0.24, move: 'ice_lance',
        });
        ctx.burst(p.x + p.w / 2, p.y + p.h - 4, '#bdf6ff', 12, 210);
        return 0.24;
      }
      if (!p.onGround || move === 'air') {
        spawnAround(evolved ? 50 : 38, evolved ? 34 : 24, {
          damage: evolved ? 4 : 2, stagger: 3, ttl: 0.22, move: 'ice_ring',
        });
        if (evolved) {
          for (const dir of [-1, 1]) {
            link(ctx.spawnProjectile({
              team: 'player', tag, facing: dir,
              x: p.x + p.w / 2 - 14 + dir * 24, y: p.y + 12, w: 28, h: 28,
              vx: dir * 620, damage: 2, stagger: 2, pierce: true, ttl: 0.45, canInhale: false,
            }));
          }
        }
        ctx.burst(p.x + p.w / 2, p.y + p.h / 2, '#c8f8ff', 10, 185);
        return 0.24;
      }
      if (move === 'stream') {
        const wave = Math.sin((ctx.level?.time ?? 0) * 24) * 42;
        spawn({ w: evolved ? 74 : 56, h: 68, top: -3, damage: 2, ttl: 0.11, move: 'frost_breath' });
        spawn({
          w: evolved ? 46 : 34, h: evolved ? 46 : 34, top: 12,
          speed: evolved ? 720 : 580, vy: wave,
          damage: 2, stagger: 2, pierce: true, ttl: 0.42, move: 'frost_breath',
        });
        ctx.burst(p.x + p.w / 2 + p.facing * 34, p.y + p.h / 2, '#d6fbff', 4, 155);
        return 0.11;
      }
      if (evolved) {
        spawn({ w: 76, h: 88, top: -20, speed: 805, damage: 3, stagger: 3, pierce: true, ttl: 0.69 });
        for (const direction of [-1, 1]) {
          spawn({
            w: 23, h: 23, top: 15 + direction * 15, speed: 690, vy: direction * 275,
            damage: 2, stagger: 2, pierce: true, ttl: 0.56,
          });
        }
        return 0.28;
      }
      spawn({ w: 44, h: 68, top: -3, damage: 2, ttl: 0.12 });
      spawn({ w: 36, h: 36, top: 16, speed: 665, damage: 2, ttl: 0.68 });
      return 0.24;
    }

    case 'hammer': {
      if (move === 'charge') {
        ctx.shake(evolved ? 10 : 8, 0.22);
        spawn({
          w: evolved ? 172 : 138, h: evolved ? 168 : 142, top: -(evolved ? 104 : 80), inset: 28,
          damage: evolved ? 10 : 7, stagger: 8, ttl: 0.22, move: 'grand_hammer',
        });
        spawn({
          w: 36, h: 30, top: p.h - 30, speed: evolved ? 650 : 540,
          damage: evolved ? 4 : 3, stagger: 4, pierce: true, ttl: 0.38, spriteKey: 'prop_dream_star',
        });
        if (evolved) {
          link(ctx.spawnProjectile({
            team: 'player', tag, facing: -p.facing,
            x: p.x + p.w / 2 - 15 - p.facing * 24, y: p.y + p.h - 26, w: 30, h: 26,
            vx: -p.facing * 500, damage: 3, stagger: 3, pierce: true, ttl: 0.32,
            canInhale: false, spriteKey: 'prop_dream_star',
          }));
        }
        ctx.burst(p.x + p.w / 2 + p.facing * 46, p.y + p.h - 6, '#ff7d3b', 22, 290);
        return 0.34;
      }
      if (!p.onGround || move === 'air') {
        ctx.shake(evolved ? 5 : 3, 0.09);
        spawnAround(evolved ? 54 : 40, evolved ? 48 : 36, {
          damage: evolved ? 6 : 4, stagger: evolved ? 7 : 4, ttl: 0.22, move: 'hammer_wheel',
        });
        ctx.burst(p.x + p.w / 2, p.y + p.h / 2, '#ffd06b', 10, 200);
        return 0.30;
      }
      ctx.shake(evolved ? 7 : 4, evolved ? 0.16 : 0.1);
      if (evolved) {
        spawn({ w: 143, h: 154, top: -97, damage: 6, stagger: 7, ttl: 0.18 });
        spawn({
          w: 30, h: 25, top: p.h - 25, speed: 565, damage: 3, stagger: 3,
          pierce: true, ttl: 0.31, spriteKey: 'prop_dream_star',
        });
        return 0.38;
      }
      spawn({ w: 95, h: 104, top: -49, damage: 3, stagger: 3, ttl: 0.15 });
      spawn({
        w: 24, h: 20, top: p.h - 20, speed: 455, damage: 2, stagger: 2,
        pierce: false, ttl: 0.22, spriteKey: 'prop_dream_star',
      });
      return 0.33;
    }
  }
}
