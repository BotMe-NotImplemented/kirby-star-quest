import { ABILITY_NAMES } from './config/constants.js';
import { AssetLoader } from './engine/assetLoader.js';
import { GAMEPLAY_ACTIONS, Input, formatKeyLabel, keyCodeFor } from './engine/input.js';
import { Renderer, formatTime } from './engine/renderer.js';
import { GameWorld } from './game/GameWorld.js';
import { STAGES } from './levels/index.js';
import { createProgressionSystem, createAudioSystem, WORKSHOP, CARDS, LORE } from './systems/index.js';

function safeStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

const $ = selector => document.querySelector(selector);
const shell = $('#game'), map = $('#map'), stages = $('#stages');
const dialog = $('#dialog'), dialogBody = $('#dialog-body'), notice = $('#notice');
const touchControls = document.querySelectorAll('[data-control]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const assets = new AssetLoader();
const renderer = new Renderer($('#scene'), assets);
const input = new Input({ storage: safeStorage() });
const progress = createProgressionSystem();
const audio = createAudioSystem();
const world = new GameWorld({ progression: progress, audio, onEvent: handleEvent });
const state = progress.state;
let selected = 0, panel = null, rebindingAction = null, noticeUntil = 0, lastFrame = 0, lastMap = -Infinity;
const icon = (name, cls = '') => '<svg aria-hidden="true" class="icon ' + cls + '"><use href="#i-' + name + '"/></svg>';
const button = (action, name, style = 'secondary') =>
  '<button type="button" data-action="' + action + '" class="' + style + '">' + name + '</button>';
const heading = (title, symbol) => '<h2 id="dialog-heading">' + (symbol ? icon(symbol) : '') + title + '</h2>';
const actions = (...buttons) => '<div class="actions">' + buttons.join('') + '</div>';
const mapButton = () => button('home', '返回关卡地图', 'quiet');
const stash = () => '<div class="stash"><span>' + icon('coin') + state.coins + ' 星星币</span><span>'
  + icon('scroll') + state.scrolls + ' 进化卷轴</span></div>';
const mapKeys = [['← →', '选择关卡'], ['Enter', '开始冒险'], ['Tab', '切换按钮']];

function shortKeys(action, max = 2) {
  const keys = input.keysFor(action).slice(0, max).map(formatKeyLabel);
  return keys.length ? keys.join(' / ') : '未绑定';
}

function getPlayKeys() {
  const left = formatKeyLabel(input.keysFor('left')[0]);
  const right = formatKeyLabel(input.keysFor('right')[0]);
  return [
    [left + ' ' + right, '移动'],
    [shortKeys('jump', 2), '跳跃 / 浮空'],
    [shortKeys('attack', 2), '攻击'],
    [shortKeys('inhale', 2), '吸入'],
    [shortKeys('slide', 2), '滑铲闪避'],
    [shortKeys('drop', 1), '吐出能力'],
    ['Esc', '暂停'],
  ];
}

function refreshGuide() {
  const inStage = shell.classList.contains('in-stage');
  $('#guide').innerHTML = (inStage ? getPlayKeys() : mapKeys)
    .map(([key, text]) => '<span><kbd>' + key + '</kbd>' + text + '</span>').join('');
}

function updateToolbar() {
  $('#coin-total').textContent = state.coins;
  $('#capsule-total').textContent = state.capsules;
  $('#sound').setAttribute('aria-pressed', String(state.muted));
  $('#sound').innerHTML = icon(state.muted ? 'mute' : 'sound');
  $('#bgm').setAttribute('aria-pressed', String(state.bgm));
  audio.configure(state);
}

function drawPreviews() {
  stages.querySelectorAll('canvas').forEach((canvas, i) => renderer.thumbnail(canvas, STAGES[i]));
  dialogBody.querySelectorAll('[data-portrait]').forEach(canvas => renderer.portrait(canvas, canvas.dataset.portrait));
}

function selectStage(i, focus = false) {
  selected = (i + STAGES.length) % STAGES.length;
  [...stages.children].forEach((node, index) => {
    const active = index === selected;
    node.setAttribute('aria-pressed', String(active));
    node.querySelector('.marker').innerHTML = icon(active ? 'check' : 'next');
    if (active && focus) node.focus({ preventScroll: true });
  });
}

function buildMap() {
  $('#completion').textContent = '已通关 ' + Object.keys(state.best).length + ' / ' + STAGES.length;
  stages.innerHTML = STAGES.map((stage, i) => {
    const best = state.best[stage.id];
    const stars = [0, 1, 2].map(n => icon('star', n < (best?.dreamStars ?? 0) ? 'earned' : '')).join('');
    const record = best ? '<span class="record">' + best.rank + ' · ' + formatTime(best.time) + '</span>' : '';
    return '<button type="button" class="stage" data-action="select" data-index="' + i + '" title="' + stage.subtitle + '">'
      + '<span class="thumb"><canvas width="280" height="162" aria-hidden="true"></canvas>'
      + '<span class="stage-no">0' + stage.number + '</span></span><span class="stage-info">'
      + '<span class="stage-name">' + stage.name + '</span><span class="stars">' + stars + record
      + '</span></span><span class="marker"></span></button>';
  }).join('');
  selectStage(selected);
  drawPreviews();
}

function switchScreen(inStage) {
  closePanel();
  document.activeElement?.blur();
  shell.classList.toggle('in-stage', inStage);
  map.hidden = inStage;
  $('.pause').hidden = $('.touch').hidden = !inStage;
  refreshGuide();
  updateToolbar();
  notice.hidden = true;
  lastMap = -Infinity;
  if (inStage) $('#scene').focus({ preventScroll: true });
  else {
    buildMap();
    assets.loadAvailable().then(() => { drawPreviews(); lastMap = -Infinity; });
  }
}

function say(message, ms = 1550) {
  notice.textContent = message;
  notice.hidden = false;
  noticeUntil = performance.now() + ms;
}

function handleEvent(event) {
  switch (event.type) {
    case 'map': switchScreen(false); break;
    case 'start':
      switchScreen(true);
      say('0' + world.stage.number + '  ·  ' + world.stage.name, 1250);
      break;
    case 'resume': closePanel(); $('#scene').focus({ preventScroll: true }); break;
    case 'retry': switchScreen(true); break;
    case 'pause': showPanel('pause'); break;
    case 'defeat': showPanel('defeat'); break;
    case 'clear': showPanel('clear'); break;
    case 'collect':
      updateToolbar();
      if (event.kind === 'dreamStar') say('大梦之星  ' + world.stageStats.dreamStars + ' / 3');
      if (event.kind === 'capsule') say('神秘扭蛋球 +1');
      break;
    case 'boss': say(world.boss.body.name + '  ·  心心已回满'); break;
    case 'checkpoint': say('元气番茄！已记录进度，心心回满'); break;
    case 'trialStart': say('隐藏试炼  ·  通过浮岛，前往星门'); break;
    case 'trialClear': say('试炼成功！大梦之星 +1  ·  进化卷轴 +1'); break;
    case 'parry': say(event.method === 'spit' ? '贯通粉星！' : '反制成功！噗噗气回满', 850); break;
    case 'abilitySwap': {
      const name = ABILITY_NAMES[event.ability] ?? event.ability;
      const dropped = event.previous && event.previous !== 'neutral';
      say('变身「' + name + '」！' + (dropped ? '旧能力已吐成星星道具' : '按 ' + shortKeys('attack', 1) + ' 施展多变招式'), 1500);
      break;
    }
    case 'inhale': {
      const atkKey = shortKeys('attack', 1);
      say(event.mouthfulType === 'super_pink_star'
        ? '再按 ' + atkKey + '，发射超级粉星！'
        : '按 ' + atkKey + ' 吐出星弹！', 1450);
      break;
    }
    case 'rescue': say('救生泡泡来了！心心 −1', 1100); break;
    case 'arenaChange': say('脚下的地板变成了浮台！'); break;
    case 'puzzle': if (event.kind === 'fuse') say('导火索点燃啦！'); break;
  }
}

function helpContent() {
  const atk = shortKeys('attack', 2);
  const inh = shortKeys('inhale', 2);
  const jmp = shortKeys('jump', 2);
  const sld = shortKeys('slide', 2);
  const drp = shortKeys('drop', 1);
  const tips = [
    ['零僵直跑跳与滑铲闪避', '默认支持 WASD 与方向键双套手感！按 <kbd>' + jmp + '</kbd> 跳跃，按 <kbd>' + sld + '</kbd> 滑铲闪避（带无敌帧，还能滑铲接跳取消硬直）。'],
    ['三口噗噗气与空中取消', '空中连按 <kbd>' + jmp + '</kbd> 鼓气浮空。浮空时随时按 <kbd>' + atk + '</kbd> 可零帧吐气立刻出招！<kbd>↓</kbd> + 跳跃穿过云台。'],
    ['独立吸入与能力星互换', '按 <kbd>' + inh + '</kbd> 吸入元素怪物立即自动变身！已装备能力时吸新能力，旧能力会吐成弹跳能力星，按 <kbd>' + drp + '</kbd> 也能随时吐出并吸回。'],
    ['单键多招式派生', '按 <kbd>' + atk + '</kbd> 攻击：点按连招、长按喷火/蓄力大回旋斩/爆炎满贯锤、空中 360° 旋风招式、宝剑空中 <kbd>↓</kbd>+攻击还能下劈弹跳！'],
    ['亮粉反制星与不丢帽吐星', '变身状态下也能按 <kbd>' + inh + '</kbd> 吸入普通怪或亮粉反制星，再按 <kbd>' + atk + '</kbd> 吐出贯通超级粉星，头上的能力帽依然保留！'],
    ['首领护盾与解谜机关', '首领开启护盾时，留意画面提示横幅（💡）：对树嘴吐星、踩企鹅闪光礼帽与聚光灯、坐甲板防空炮、点亮星座封印球即可破防！'],
    ['风车、炮桶和隐藏试炼', '进入炮桶后按跳跃或攻击发射。靠近星门按 <kbd>↑ / W</kbd> 进入隐藏试炼，通关可赢取大梦之星与进化卷轴。'],
    ['自定义键位与闪耀皇冠', '点击顶部或暂停菜单的「键位设置」可自由改键并自动保存。收齐三颗大梦之星、满心限时通关且反制两次即可摘取闪耀皇冠！'],
  ];
  return heading('操作说明', 'help') + '<div class="guide-grid">' + tips.map(([title, text]) =>
    '<article><h3>' + title + '</h3><p>' + text + '</p></article>').join('') + '</div>'
    + actions(button('keys', '⌨️ 键位设置'), button('back', '知道啦', 'primary'));
}

function keysContent(message) {
  const rows = GAMEPLAY_ACTIONS.map(item => {
    const active = rebindingAction === item.id;
    const chips = active
      ? '<span class="waiting-tip">请按下新按键… (Esc 取消)</span>'
      : '<span class="key-chips">' + input.keysFor(item.id).map(code => '<kbd>' + formatKeyLabel(code) + '</kbd>').join('') + '</span>';
    return '<button type="button" class="key-row' + (active ? ' listening' : '')
      + '" data-action="rebind" data-id="' + item.id + '"><span class="key-label">'
      + item.label + '</span>' + chips + '</button>';
  }).join('');
  const status = message || (rebindingAction
    ? '正在等待按键输入… 按 Esc 可取消修改。'
    : '点击任意动作即可绑定新按键（默认同时支持 WASD + J/K/U/L 与 方向键 + Z/X/C/V）。');
  return heading('键位设置', 'key')
    + '<p role="status"><span class="feedback">' + status + '</span></p>'
    + '<div class="keymap-grid">' + rows + '</div>'
    + actions(button('reset-keys', '恢复默认键位'), button('back', '完成返回', 'primary'));
}

function workshopContent(message) {
  const shop = WORKSHOP.map(item => {
    const level = state.upgrades[item.id], full = level >= item.limit;
    const desc = item.id === 'hearts' ? '当前上限 ' + progress.getLoadout().maxHearts + ' 颗心' :
      item.id === 'puffs' ? '空中漂浮次数 +1' : '复制能力进化至 Ⅱ 级';
    return '<article><div><h3>' + item.name + '</h3><p>' + desc + '</p></div><button class="buy" data-action="buy" data-id="'
      + item.id + '" ' + (full || state[item.currency] < item.cost ? 'disabled' : '') + '>'
      + (full ? '已升满' : icon(item.currency === 'coins' ? 'coin' : 'scroll') + item.cost) + '</button></article>';
  }).join('');
  return heading('噗噗噗营地工坊', 'tent') + stash() + '<div class="shop">' + shop + '</div>'
    + '<p role="status">' + (message || '沿路拾取星星币，通过隐藏试炼收集进化卷轴。') + '</p>'
    + actions(button('back', '返回', 'primary'), button('gallery', '扭蛋纪念图鉴'));
}

const portrait = (key, width = 180, height = width) => '<canvas width="' + width + '" height="' + height
  + '" data-portrait="' + key + '" aria-hidden="true"></canvas>';
function galleryContent(drawn) {
  const owned = CARDS.filter(card => state.cards[card.id]).length;
  const collection = CARDS.map(card => {
    const n = state.cards[card.id];
    return '<article class="card ' + (!n ? 'locked' : card.rare ? 'rare' : '') + (drawn?.id === card.id ? ' drawn' : '') + '">'
      + portrait(card.id, 512, 640) + '<b>' + (n ? card.name : '待收集') + '</b><small>' + (n ? '×' + n : '?') + '</small></article>';
  }).join('');
  const message = drawn ? '获得' + (drawn.rare ? '稀有卡' : '纪念卡') + '「' + drawn.name + '」' :
    '连续 4 次未获得稀有卡，下次必出稀有卡。';
  return heading('扭蛋纪念图鉴', 'book') + '<p>已收集 ' + owned + ' / 8　·　' + icon('ball') + ' ' + state.capsules
    + ' 颗扭蛋球　·　保底进度 ' + state.pity + ' / 4</p><div class="collection">' + collection + '</div>'
    + '<p role="status"><span class="feedback">' + message + '</span></p>'
    + actions('<button class="primary" data-action="draw" ' + (!state.capsules ? 'disabled' : '') + '>'
      + (state.capsules ? '抽一枚扭蛋' : '去关卡收集扭蛋球') + '</button>', button('lore', '怪物图鉴'), button('back', '返回'));
}

function defeatContent() {
  const card = world.progressCard;
  const percent = card ? Math.round(card.progress * 100) : 0;
  const markers = Array.from({ length: (card?.phaseCount ?? 1) - 1 }, (_, i) =>
    '<i class="milestone" style="left:' + (i + 1) / card.phaseCount * 100 + '%">' + icon('star') + '</i>').join('');
  const record = card ? '<p>' + card.name + '　·　第 ' + card.phase + ' / ' + card.phaseCount
    + ' 阶段</p><div class="boss-race"><div class="progress" role="progressbar" aria-label="首领已损失体力" aria-valuenow="'
    + percent + '"><b style="width:' + percent + '%"></b>' + markers
    + '<span class="runner" style="left:' + percent + '%">' + portrait('kirby_normal') + '</span></div>'
    + portrait(world.boss.body.spriteKey) + '</div><strong>已削减 ' + percent + '% 体力</strong>' : '';
  return heading(card ? '就差一点点！' : '稍作休息，再出发！', 'flag') + record
    + '<p>星星币、大梦之星与扭蛋球都已保留。<br>满心返回' + (card ? '首领门' : '存档点') + '，不用等待。</p>'
    + actions(button('retry', card ? '立即重战 Boss (R / Space)' : '立即重试 (R / Space)', 'primary big'), mapButton());
}

function victoryContent() {
  const r = world.result;
  const score = [['通关时间', formatTime(r.time)], ['剩余心心', r.hearts + ' / ' + r.maxHearts],
    ['亮粉反制', r.pinkParries + ' 次'], ['大梦之星', r.dreamStars + ' / 3'], ['星星币', r.coins], ['扭蛋球', r.capsules]];
  return heading('关卡完成！', 'flag') + '<p>' + world.stage.name + '  ·  目标 ' + formatTime(r.parSeconds) + '</p>'
    + '<div class="rank">' + icon('star') + r.rank + icon('star') + '</div>'
    + '<div class="score">' + score.map(([key, value]) => '<span>' + key + '<b>' + value + '</b></span>').join('') + '</div>'
    + actions(button('next', selected === STAGES.length - 1 ? '新旅程 · 第一关' : '下一关', 'primary'),
      button('workshop', '营地升级'), button('gallery', '抽扭蛋'), button('start', '再挑战刷闪耀皇冠'), mapButton());
}

function syncTouchControls() {
  for (const node of touchControls) node.classList.toggle('down', !!input.held[node.dataset.control]);
}

function resetControls() {
  input.reset();
  syncTouchControls();
}
function closePanel() {
  panel = null;
  rebindingAction = null;
  if (dialog.open) dialog.close();
  resetControls();
  lastFrame = performance.now();
}

function showPanel(name, extra) {
  if (world.mode === 'playing') world.pause();
  resetControls();
  if (name !== 'keys') rebindingAction = null;
  panel = name;
  dialog.classList.toggle('wide', ['help', 'workshop', 'gallery', 'lore', 'keys'].includes(name));
  const content = {
    help: helpContent,
    keys: () => keysContent(extra),
    workshop: () => workshopContent(extra),
    gallery: () => galleryContent(extra),
    lore: () => heading('怪物图鉴', 'book') + '<div class="lore">' + LORE.map(entry =>
      '<article>' + portrait(entry.spriteKey) + '<div><h3>' + entry.name + '</h3><p>' + entry.text + '</p></div></article>'
    ).join('') + '</div>' + actions(button('gallery', '返回扭蛋图鉴', 'primary')),
    defeat: defeatContent, clear: victoryContent,
    pause: () => heading('冒险暂停', 'pause') + '<p>' + world.stage.name + '　·　目标 ' + formatTime(world.stage.parSeconds) + '</p>'
      + actions(button('resume', '继续冒险', 'primary big'), button('retry', world.boss ? '立即重战 Boss' : '回到存档点'),
        button('keys', '键位设置'), button('workshop', '营地升级'), button('help', '操作说明'), mapButton()),
  };
  dialogBody.innerHTML = content[name]();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  drawPreviews();
  const target = rebindingAction
    ? dialogBody.querySelector('.key-row.listening')
    : (dialogBody.querySelector('.primary:enabled') ?? dialogBody.querySelector('button:enabled'));
  target?.focus({ preventScroll: true });
}

function back() {
  rebindingAction = null;
  if (panel === 'lore') showPanel('gallery');
  else if (panel === 'pause') world.resume();
  else if (panel === 'defeat' || panel === 'clear') world.toMap();
  else if (world.mode === 'paused') showPanel('pause');
  else if (world.mode === 'clear') showPanel('clear');
  else if (world.mode === 'defeat') showPanel('defeat');
  else closePanel();
}
function start() { world.startStage(STAGES[selected].id); }
function toggleSound(which) {
  progress.setAudio(which === 'bgm' ? { bgm: !state.bgm } : { muted: !state.muted });
  updateToolbar();
}
function purchase(id) {
  if (!progress.buy(id)) return;
  const p = world.player, loadout = progress.getLoadout();
  if (world.mode === 'paused') {
    p.hp += loadout.maxHearts - p.maxHearts;
    p.airPuffsLeft += loadout.maxAirPuffs - p.maxAirPuffs;
    Object.assign(p, loadout);
  }
  audio.play('item');
  updateToolbar();
  showPanel('workshop', '升级成功！' + WORKSHOP.find(i => i.id === id).name);
}
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await shell.requestFullscreen();
  } catch { say('此窗口暂不支持全屏'); }
}

shell.addEventListener('click', event => {
  const target = event.target.closest('button[data-action]');
  if (!target || target.disabled) return;
  const { action, index, id } = target.dataset;
  audio.play('click');
  switch (action) {
    case 'select': selectStage(Number(index)); break;
    case 'start': start(); break;
    case 'next': selectStage(selected + 1); start(); break;
    case 'home': world.toMap(); break;
    case 'help': case 'workshop': case 'gallery': case 'lore': case 'keys': showPanel(action); break;
    case 'rebind':
      rebindingAction = rebindingAction === id ? null : id;
      showPanel('keys');
      break;
    case 'reset-keys':
      rebindingAction = null;
      input.resetBindings();
      refreshGuide();
      audio.play('item');
      showPanel('keys', '已恢复默认双套键位（WASD + 方向键同时生效）！');
      break;
    case 'buy': purchase(id); break;
    case 'draw': {
      const card = progress.draw();
      if (card) { audio.play('item'); updateToolbar(); showPanel('gallery', card); }
      break;
    }
    case 'back': back(); break;
    case 'pause': world.pause(); break;
    case 'resume': world.resume(); break;
    case 'retry': world.retry(); break;
    case 'sound': case 'bgm': toggleSound(action); target.blur(); break;
    case 'fullscreen': toggleFullscreen(); target.blur(); break;
  }
});
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  if (panel === 'keys' && rebindingAction) {
    rebindingAction = null;
    showPanel('keys', '已取消按键修改。');
    return;
  }
  back();
});
dialog.addEventListener('click', event => { if (event.target === dialog) back(); });
document.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
const spaceButton = (event, code) => code === 'Space' ? event.target.closest?.('button:not([data-control])') : null;
window.addEventListener('keydown', event => {
  if (dialog.open && panel === 'keys' && rebindingAction) {
    event.preventDefault();
    if (event.repeat || event.altKey || event.metaKey || event.ctrlKey) return;
    const code = keyCodeFor(event);
    if (code === 'Escape') {
      rebindingAction = null;
      showPanel('keys', '已取消按键修改。');
      return;
    }
    if (['Enter', 'Tab'].includes(code)) {
      showPanel('keys', 'Enter 与 Tab 为菜单导航保留键，请换一个按键。');
      return;
    }
    const meta = GAMEPLAY_ACTIONS.find(a => a.id === rebindingAction);
    const targetAction = rebindingAction;
    rebindingAction = null;
    if (input.bindKey(targetAction, code)) {
      audio.play('item');
      refreshGuide();
      showPanel('keys', '已将「' + (meta?.label ?? targetAction) + '」绑定为 ' + formatKeyLabel(code));
    } else {
      showPanel('keys', '无法绑定该按键，请换一个按键。');
    }
    return;
  }
  if (dialog.open && event.repeat && (event.code === 'Enter' || event.key === 'Enter')) {
    event.preventDefault();
    return;
  }
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  const code = keyCodeFor(event);
  if (!event.repeat) audio.unlock();
  if (code === 'KeyM' || code === 'KeyB') {
    if (!event.repeat && !input.keyMap[code]) {
      toggleSound(code === 'KeyM' ? 'sound' : 'bgm');
      return;
    }
  }
  if (dialog.open) {
    const action = spaceButton(event, code)?.dataset.action;
    if (panel === 'defeat' && (code === 'KeyR' || (code === 'Space' && (!action || action === 'retry')))) {
      event.preventDefault();
      if (!event.repeat) world.retry();
    }
    return;
  }
  if (code === 'Slash' && !event.repeat && !input.keyMap[code]) {
    event.preventDefault();
    showPanel('help');
    return;
  }
  if (world.mode === 'map') {
    const direction = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[code];
    if (direction) {
      event.preventDefault();
      selectStage(selected + direction, true);
      audio.play('click');
    } else if (['Enter', 'Space'].includes(code) && (event.target === document.body || event.target.matches('.stage'))) {
      event.preventDefault();
      if (!event.repeat) {
        if (event.target.matches('.stage')) selectStage(Number(event.target.dataset.index));
        start();
      }
    }
    return;
  }
  if (code === 'Escape' || (code === 'KeyP' && !input.keyMap[code])) {
    event.preventDefault();
    if (!event.repeat) world.pause();
  } else if (code === 'KeyR' && !event.repeat && !input.keyMap[code]) world.retry();
  else if (!spaceButton(event, code) && input.key(event, true)) syncTouchControls();
});
window.addEventListener('keyup', event => {
  if (world.mode === 'playing' && input.key(event, false, !spaceButton(event, keyCodeFor(event)))) syncTouchControls();
});
for (const node of touchControls) {
  node.addEventListener('pointerdown', event => {
    event.preventDefault();
    node.setPointerCapture(event.pointerId);
    input.set(event.pointerId, node.dataset.control, true);
    syncTouchControls();
  });
  for (const type of ['lostpointercapture', 'pointercancel', 'pointerup']) {
    node.addEventListener(type, event => {
      input.set(event.pointerId, node.dataset.control, false);
      syncTouchControls();
    });
  }
}
function suspend() { resetControls(); world.pause(); }
window.addEventListener('blur', suspend);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  lastFrame = performance.now();
});
window.addEventListener('pagehide', () => audio.dispose());

function animate(now) {
  const dt = clampFrame(now - lastFrame);
  lastFrame = now;
  if (!document.hidden) {
    if (world.mode === 'map') {
      if (lastMap === -Infinity || (!dialog.open && !reduced.matches && now - lastMap >= 1000 / 30)) {
        renderer.title(reduced.matches ? 0 : now / 1000);
        lastMap = now;
      }
    } else if (world.mode === 'playing') {
      world.advance(dt, () => input.consume());
      renderer.render(world);
      const touchAttack = $('[data-control="attack"]');
      if (touchAttack) {
        const p = world.player;
        const text = p.cannonId ? '发射' : p.mouthfulType ? '吐出' : '攻击';
        if (touchAttack.textContent !== text) touchAttack.textContent = text;
      }
    }
    if (now >= noticeUntil) notice.hidden = true;
    audio.update();
  }
  requestAnimationFrame(animate);
}
const clampFrame = ms => Math.max(0, Math.min(0.25, ms / 1000));
$('#fullscreen').hidden = !document.fullscreenEnabled;
switchScreen(false);
requestAnimationFrame(animate);
