import { VIEW } from '../config/constants.js';

export const rect = (id, kind, x, y, w, h, fields = {}) => ({ id, kind, x, y, w, h, ...fields });
export const solid = (id, x, y, w, h = 200, fields) => rect(id, 'solid', x, y, w, h, fields);
export const ledge = (id, x, y, w, fields) => rect(id, 'oneWay', x, y, w, 26, fields);
export const cookie = (id, x, y, w) => rect(id, 'cookie', x, y, w, 30, { safe: false });
export const gear = (id, x, y, w, motion) => rect(id, 'moving', x, y, w, 30, { motion, safe: false });
export const beat = (id, color, x, y, w) => rect(id, 'beat', x, y, w, 30, { color, safe: false });
export const wind = (id, x, y, w, h, ay, ax = 0) => rect(id, 'wind', x, y, w, h, { ax, ay });
export const cannon = (id, x, y, fields) => rect(id, 'cannon', x, y, 78, 74, fields);
export const pickup = (id, kind, x, y, size) => rect(id, kind, x, y, size, size);
export const dream = (id, x, y) => pickup(id, 'dreamStar', x, y, 62);
export const capsule = (id, x, y) => pickup(id, 'capsule', x, y, 49);
export const pink = (id, x, y) => rect(id, 'pink', x, y, 52, 52, {
  isPinkParry: true, spriteKey: 'prop_pink_parry_star',
});

// Endpoints and rise describe the feet-to-feet line a coin trail illustrates.
export function arc(id, x, y, length, count, rise, deltaY = 0) {
  return Array.from({ length: count }, (_, i) => {
    const t = count <= 1 ? 0 : i / (count - 1);
    return pickup(id + '-' + i, 'coin', x + t * length, y + t * deltaY - rise * Math.sin(Math.PI * t), 26);
  });
}

export const sign = (x, y, text) => ({ x, y, text });

export function room(id, bgKey, width, floorY = 584) {
  return {
    id, bgKey, width, height: VIEW.height, pitY: 758, time: 0,
    spawn: { x: 104, y: floorY - 52 },
    platforms: [], zones: [], cannons: [], puzzles: [], enemies: [],
    collectibles: [], portals: [], traps: [], signs: [],
  };
}

export function stageRoom(stage, triggerX) {
  const r = room(stage.id, stage.bgKey, triggerX + VIEW.width);
  r.arena = {
    x: triggerX, y: 0, w: VIEW.width, h: VIEW.height, triggerX,
    spawn: { x: triggerX + 90, y: 532 }, bossId: stage.bossId,
  };
  r.platforms.push(solid('boss-doorstep', triggerX, 584, 234),
    solid('arena-floor', triggerX + 234, 584, VIEW.width - 234, 200, { arenaPart: true, safe: false }));
  return r;
}

export function addCheckpoint(r, id, x, floorY) {
  r.collectibles.push({ ...pickup(id, 'tomato', x, floorY - 55, 55),
    spawn: { x: x + 4, y: floorY - 52 } });
}

export function addTrialDoor(r, x, floorY) {
  r.portals.push(rect('secret-door', 'trial', x, floorY - 116, 88, 116, {
    trialId: 'trial_' + r.id, returnTo: { x: x + 102, y: floorY - 52 },
  }));
}

export function addBarrier(r, id, kind, x, y, w, h, targets = []) {
  const tile = solid(id + '-tile', x, y, w, h, { safe: false, material: kind });
  r.platforms.push(tile);
  r.puzzles.push(rect(id, kind, x, y, w, h, { platformId: tile.id, targets }));
}
