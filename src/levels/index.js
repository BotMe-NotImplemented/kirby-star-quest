import { BOSS_IDS } from '../config/constants.js';
import { updateEnemies } from './enemies.js';
import { stage1 } from './stage1.js';
import { stage2 } from './stage2.js';
import { stage3 } from './stage3.js';
import { stage4 } from './stage4.js';

export { onEnemyDefeated } from './enemies.js';
export { createTrialRoom } from './trials.js';

export const STAGES = [
  ['绿风果园草原', '风车与饼干云', 'ember', 'flame', 105],
  ['冰晶魔术遗迹', '水晶与翻转砖', 'chilly', 'ice', 120],
  ['熔岩蒸汽机械城', '齿轮与星光炮', 'knight', 'sword', 130],
  ['星空王座回廊', '浮岛与星之门', 'bonkers', 'hammer', 145],
].map(([name, subtitle, donor, element, parSeconds], index) => ({
  id: 'stage' + (index + 1), number: index + 1, name, subtitle, donor, element,
  bgKey: 'bg_stage' + (index + 1), bossId: BOSS_IDS[index], parSeconds,
}));

const stages = [stage1, stage2, stage3, stage4];

export function createStage(stageId) {
  const stage = STAGES.find(candidate => candidate.id === stageId);
  if (!stage) throw new RangeError('Unknown stage ' + stageId);
  return stages[stage.number - 1](stage);
}

export function updateLevel(dt, ctx) {
  updateEnemies(dt, ctx);
}

export function onPuzzleHit(puzzle, hit, ctx) {
  if (!puzzle.solved) return;
  ctx.burst(puzzle.x + puzzle.w / 2, puzzle.y, '#fff2a1', 12);
}
