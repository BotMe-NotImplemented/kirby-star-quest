export const VIEW = Object.freeze({ width: 1280, height: 720 });
export const DT = 1 / 60;
export const RULES = Object.freeze({
  gravity: 2060, maxFall: 990, runSpeed: 338, groundAccel: 4800, airAccel: 1950,
  jumpSpeed: 750, jumpCut: 0.46, puffSpeed: 465, floatFall: 205,
  coyote: 0.1, jumpBuffer: 0.13, dropTime: 0.22,
  maxHearts: 5, maxAirPuffs: 3, upgradedAirPuffs: 4,
  cookieDelay: 1.4, cookieRespawn: 3.5, beat: 1.6, beatWarning: 0.4,
  rescueDuration: 1.05, rescueIFrames: 1.5, damageIFrames: 1.2,
  parryIFrames: 0.25, parryStop: 0.045, parrySpeed: 930, stompSpeed: 685,
  cannonSpeed: 1150, cannonDuration: 0.55, crustDuration: 5,
});

export const ABILITIES = Object.freeze(['flame', 'sword', 'ice', 'hammer']);
export const ELEMENTS = Object.freeze(['neutral', 'star', 'super_pink_star', ...ABILITIES]);
export const ABILITY_NAMES = Object.freeze({
  neutral: '星之卡比', flame: '烈焰', sword: '宝剑', ice: '寒冰', hammer: '巨锤',
});
export const EVOLUTIONS = Object.freeze({
  flame: '青焰飞龙', sword: '星光大剑', ice: '暴风雪王冠', hammer: '星陨重锤',
});
export const BOSS_IDS = Object.freeze([
  'tree_elder', 'clockwork_penguin', 'steam_airship', 'star_hammer_king',
]);
export const ENEMY_TAGS = Object.freeze({
  waddle: 'neutral', bronto: 'neutral', ember: 'flame',
  knight: 'sword', chilly: 'ice', bonkers: 'hammer',
});
