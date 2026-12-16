import {
  beat, checkAerialStomp, createRaftRide, fraction, mix, smooth, stompBouncePlayer,
} from './choreography.js';

export const penguin = {
  name: '发条魔术企鹅',
  hp: 22,
  sprites: ['boss_penguin', 'boss_penguin'],
  size: [132, 113],
  art: { artW: 156, artH: 162 },
  color: '#88efff',
  breakDamage: 4,
  stunTime: 3.4,
  stunHint: '✨ 破防眩晕中！抓紧全力输出！',

  choreograph(arena, hooks) {
    const { body, ctx, floor, position, aim, muzzle, shot, vectorShot, fan, pink, beam } = arena;
    const { mechanisms, shatterShield, queueBeat } = hooks;
    const ride = createRaftRide(arena, [-33, -68, -46], '#9beaff');

    const hatSlots = [0.27, 0.46, 0.65].map(r => position(r) - 37);
    const hats = [0, 1, 2].map(i => ({
      id: 'hat-' + i,
      kind: 'hat',
      x: hatSlots[i],
      y: floor - 68,
      w: 74,
      h: 68,
      active: false,
      lit: false,
      gleam: 0,
      label: '魔术礼帽',
    }));

    const switches = [
      {
        id: 'switch-left',
        kind: 'switch',
        x: ride.baseCenterX(0) - 26,
        y: ride.baseTopY(0) - 96,
        w: 52,
        h: 52,
        active: false,
        lit: false,
        gleam: 0.35,
        label: '左聚光星钮',
      },
      {
        id: 'switch-right',
        kind: 'switch',
        x: ride.baseCenterX(2) - 26,
        y: ride.baseTopY(2) - 96,
        w: 52,
        h: 52,
        active: false,
        lit: false,
        gleam: 0.35,
        label: '右聚光星钮',
      },
    ];

    let shuffleRound = 0;
    let trueHatId = 'hat-1';
    let shuffleElapsed = 0;
    const shuffleDuration = 1.2;
    let shuffleFrom = [...hatSlots];
    let shuffleTo = [...hatSlots];

    function populateMechanisms() {
      mechanisms.length = 0;
      if (body.phase === 1) mechanisms.push(...hats);
      else mechanisms.push(...switches);
    }

    function startHatShuffle() {
      const trueIndex = (1 + shuffleRound) % 3;
      trueHatId = 'hat-' + trueIndex;
      const perm = shuffleRound % 2 === 0 ? [2, 0, 1] : [1, 2, 0];
      shuffleRound++;
      shuffleElapsed = 0;
      shuffleFrom = [0, 1, 2].map(i => hatSlots[i]);
      shuffleTo = [0, 1, 2].map(i => hatSlots[perm[i]]);
      for (let i = 0; i < 3; i++) {
        const hat = hats[i];
        const isTrue = hat.id === trueHatId;
        hat.x = shuffleFrom[i];
        hat.y = floor - hat.h;
        hat.active = true;
        hat.lit = isTrue;
        hat.gleam = isTrue ? 1 : 0;
        hat.label = isTrue ? '发条真身' : '魔术礼帽';
      }
    }

    function startSpotlightSwitches() {
      for (const [idx, raftIdx] of [[0, 0], [1, 2]]) {
        const sw = switches[idx];
        const tile = ride.raft(raftIdx);
        const cx = tile ? tile.x + tile.w / 2 : ride.baseCenterX(raftIdx);
        const topY = tile ? tile.y : ride.baseTopY(raftIdx);
        sw.x = cx - sw.w / 2;
        sw.y = topY - 96;
        sw.active = true;
        sw.lit = false;
        sw.gleam = 0.4;
      }
    }

    function updateMechanisms(dt) {
      if (!body.shielded || body.stunned > 0 || body.hp <= 0) return;
      if (body.phase === 1) {
        if (shuffleElapsed < shuffleDuration) {
          shuffleElapsed = Math.min(shuffleDuration, shuffleElapsed + dt);
          const t = shuffleElapsed / shuffleDuration;
          const eased = smooth(t);
          for (let i = 0; i < 3; i++) {
            const hat = hats[i];
            if (!hat.active) continue;
            hat.x = mix(shuffleFrom[i], shuffleTo[i], eased);
            const hopLift = hat.id === trueHatId ? 16 : 9;
            hat.y = floor - hat.h - Math.sin(t * Math.PI) * hopLift;
          }
        } else {
          for (let i = 0; i < 3; i++) {
            const hat = hats[i];
            if (!hat.active) continue;
            hat.x = shuffleTo[i];
            hat.y = floor - hat.h;
          }
        }
        for (const hat of hats) {
          if (hat.active && checkAerialStomp(ctx.player, hat, ctx)) {
            handleMechanismHit(hat, { team: 'player', tag: 'stomp', damage: 2 });
            break;
          }
        }
      } else {
        for (const [idx, raftIdx] of [[0, 0], [1, 2]]) {
          const sw = switches[idx];
          const tile = ride.raft(raftIdx);
          const cx = tile ? tile.x + tile.w / 2 : ride.baseCenterX(raftIdx);
          const topY = tile ? tile.y : ride.baseTopY(raftIdx);
          sw.x = cx - sw.w / 2;
          sw.y = topY - 96;
          if (sw.active && checkAerialStomp(ctx.player, sw, ctx)) {
            handleMechanismHit(sw, { team: 'player', tag: 'stomp', damage: 2 });
          }
        }
      }
    }

    function popDecoyHat(hat, hit) {
      hat.active = false;
      hat.gleam = 0;
      hat.lit = false;
      if (hit?.tag === 'stomp' && ctx.player) {
        ctx.player.invulnerable = Math.max(ctx.player.invulnerable ?? 0, 0.34);
      }
      const cx = hat.x + hat.w / 2;
      const cy = floor - 44;
      ctx.play?.('click');
      ctx.burst?.(cx, hat.y + 18, '#b8f5ff', 14, 175);
      queueBeat({
        delay: 0.58,
        lead: 0.58,
        attacks: [
          vectorShot(cx - 10, cy, -210, 0, { w: 30, h: 22, tag: 'ice', ttl: 3.2, preview: 0.45 }),
          vectorShot(cx + 10, cy, 210, 0, { w: 30, h: 22, tag: 'ice', ttl: 3.2, preview: 0.45 }),
        ],
        effect: () => ctx.burst?.(cx, cy, '#9beaff', 10, 150),
      });
      return true;
    }

    function handleMechanismHit(mech, hit) {
      if (!body.shielded || !mech.active) return false;
      const isStomp = hit?.tag === 'stomp';
      if (mech.kind === 'hat') {
        if (isStomp) stompBouncePlayer(ctx.player, 760);
        if (mech.id === trueHatId || mech.gleam >= 0.5) {
          ctx.burst?.(mech.x + mech.w / 2, mech.y + 16, '#ffe066', 24, 240);
          return shatterShield({ bonusDamage: 4, stun: 3.4, hit, color: '#ffd954' });
        }
        return popDecoyHat(mech, hit);
      }

      if (mech.kind === 'switch') {
        if (isStomp) stompBouncePlayer(ctx.player, 760);
        if (mech.lit) return isStomp;
        mech.lit = true;
        mech.gleam = 1;
        ctx.play?.('item');
        ctx.burst?.(mech.x + mech.w / 2, mech.y + mech.h / 2, '#ffea75', 18, 205);
        if (switches.every(sw => sw.lit)) {
          ctx.burst?.(arena.centerX(), body.y + 20, '#fff6a8', 28, 275);
          return shatterShield({ bonusDamage: 4, stun: 3.4, hit, color: '#9cf6ff' });
        }
        return true;
      }
      return false;
    }

    // Phase 1 Move 1: Criss-Cross Poker Ice-Card Fans + Pink Star Card
    function crissCrossPokerFan() {
      const dir = aim(), from = muzzle(dir);
      const originX = dir < 0 ? body.x - 8 : body.x + body.w + 8;
      const originY = floor - 96;
      const waveA = fan(originX, originY, dir, [-0.42, -0.18, 0.05, 0.25], 254, {
        w: 36, h: 26, tag: 'ice', ttl: 4.1,
      });
      const waveB = fan(originX, originY - 12, dir, [-0.30, -0.07, 0.14, 0.32], 244, {
        w: 36, h: 26, tag: 'ice', ttl: 4.1,
      });
      return {
        beats: [
          beat(0.84, waveA, { lead: 0.72 }),
          beat(1.34, [
            ...waveB,
            pink(from, floor - 68, dir, 255),
          ], { lead: 0.72 }),
        ],
        pose(t) {
          body.scaleY = mix(0.86, 1.14, fraction(t, 0, 0.9));
          body.scaleX = 2 - body.scaleY;
        },
        recovery: 1.2,
      };
    }

    // Phase 1 Move 2: Skating Ice-Wave Jump Ring + Signature Coat-Tail Pink Star
    function skatingIceRing() {
      const x = body.x;
      const target = x > position(0.5) ? position(0.15) : position(0.85) - body.w;
      const dir = Math.sign(target - x) || -1;
      const brake = 1.68;
      const mark = {
        x: Math.min(x, target), y: floor - body.h,
        w: Math.abs(x - target) + body.w, h: body.h, kind: 'column',
      };
      // The brake pops the pink counter star safely out of the back of his coat.
      const backFrom = dir < 0 ? target + body.w - 15 : target + 15;
      const frontFrom = dir < 0 ? target - 12 : target + body.w + 12;
      return {
        start: () => { body.facing = dir; },
        beats: [
          beat(0.85, [{ mark, fire: () => ctx.play?.('launch') }], { lead: 0.72 }),
          beat(brake, [
            shot(frontFrom, floor - 34, dir, 265, { w: 42, h: 26, tag: 'ice' }),
            shot(frontFrom, floor - 126, dir, 248, { w: 40, h: 26, vy: -18, tag: 'ice' }),
            pink(backFrom, floor - 87, -dir, 265),
          ], {
            lead: 0.68,
            effect() {
              ctx.burst?.(target + body.w / 2, floor - 14, '#ccf6ff', 19, 210);
              body.facing = -dir;
            },
          }),
        ],
        pose(t) {
          const progress = fraction(t, 0.85, brake - 0.85);
          body.x = mix(x, target, Math.sin((progress * Math.PI) / 2));
          body.scaleY = progress === 0 ? 0.84 : 0.91;
          body.scaleX = 1.13;
        },
        recovery: 1.32,
      };
    }

    // Phase 2 Move 1: Aurora Column Curtains + Gliding Pink Clockwork Bird
    function auroraColumnCurtain() {
      const away = ride.index === 2 ? 1 : 2;
      const columns = [0, away].map(i => beam(ride.pillar(i, 105), '#b2f7ff', 0.28));
      const dir = aim();
      const originX = muzzle(dir);
      return {
        beats: [
          beat(0.90, columns, { lead: 0.78 }),
          beat(1.36, [
            vectorShot(originX, floor - 168, dir * 246, -24, { w: 36, h: 26, tag: 'ice', ttl: 4.0 }),
            vectorShot(originX, floor - 62, dir * 252, 16, { w: 36, h: 26, tag: 'ice', ttl: 4.0 }),
            pink(originX, floor - 108, dir, 248),
          ], { lead: 0.76 }),
        ],
        pose() {
          body.scaleY = 1.15;
          body.scaleX = 0.93;
        },
        recovery: 1.24,
      };
    }

    // Phase 2 Move 2: Raft Hop + Drifting Frost-Card Diagonal Rain + Twin Pink Clockwork Birds
    function frostCardDiagonalRain() {
      const target = ride.index === 2 ? 1 : 2;
      const rain = [0.80, 0.57, 0.34].map((ratio, i) =>
        beat(0.92 + i * 0.23, [
          vectorShot(position(ratio), floor - 286 + i * 20, -108, 224, {
            w: 36, h: 28, tag: 'ice', ttl: 2.3, preview: 0.56,
          }),
        ], { lead: 0.76 }));
      return {
        beats: [
          ride.hop(target, 0.76),
          ...rain,
          beat(1.42, [pink(position(0.88), floor - 124, -1, 240)], { lead: 0.75 }),
          beat(1.78, [pink(position(0.24), floor - 86, 1, 254)], { lead: 0.75 }),
        ],
        pose(t) {
          body.scaleX = 1.08 + 0.07 * Math.sin(t * 13);
          body.scaleY = 1 - 0.055 * Math.sin(t * 13);
        },
        recovery: 1.26,
      };
    }

    return {
      phases: [
        [crissCrossPokerFan, skatingIceRing],
        [auroraColumnCurtain, frostCardDiagonalRain],
      ],
      getHint() {
        if (body.phase === 1) {
          return '盯紧闪金光发条的真魔术帽，踩踏或按 U 吸粉星吐击真身破盾！';
        }
        const litCount = switches.filter(sw => sw.lit).length;
        return `跃上浮空齿轮台，踩亮或射亮左右两盏聚光星钮破盾！（${litCount}/2）`;
      },
      transition(phase) {
        if (phase === 2) ride.transform();
      },
      onShieldRaise() {
        populateMechanisms();
        if (body.phase === 1) startHatShuffle();
        else startSpotlightSwitches();
      },
      onShieldBreak() {
        for (const m of mechanisms) {
          m.active = false;
          m.lit = false;
          m.gleam = 0;
        }
      },
      onMechanismHit: handleMechanismHit,
      support(dt) {
        if (body.phase === 2) ride.update(dt);
        updateMechanisms(dt);
      },
    };
  },
};
