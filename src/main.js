import { AssetLoader } from './engine/assetLoader.js';
import { Input, keyCodeFor } from './engine/input.js';
import { Renderer, formatTime } from './engine/renderer.js';
import { GameWorld } from './game/GameWorld.js';
import { STAGES } from './levels/index.js';
import { createProgressionSystem, createAudioSystem, WORKSHOP, CARDS, LORE } from './systems/index.js';

const $ = selector => document.querySelector(selector);
const shell = $('#game'), map = $('#map'), stages = $('#stages');
const dialog = $('#dialog'), dialogBody = $('#dialog-body'), notice = $('#notice');
const touchControls = document.querySelectorAll('[data-control]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const assets = new AssetLoader();
const renderer = new Renderer($('#scene'), assets);
const input = new Input();
const progress = createProgressionSystem();
const audio = createAudioSystem();
const world = new GameWorld({ progression: progress, audio, onEvent: handleEvent });
const state = progress.state;
let selected = 0, panel = null, noticeUntil = 0, lastFrame = 0, lastMap = -Infinity;
const icon = (name, cls = '') => '<svg aria-hidden="true" class="icon ' + cls + '"><use href="#i-' + name + '"/></svg>';
const button = (action, name, style = 'secondary') =>
  '<button type="button" data-action="' + action + '" class="' + style + '">' + name + '</button>';
const heading = (title, symbol) => '<h2 id="dialog-heading">' + (symbol ? icon(symbol) : '') + title + '</h2>';
const actions = (...buttons) => '<div class="actions">' + buttons.join('') + '</div>';
const mapButton = () => button('home', '返回关卡地图', 'quiet');
const stash = () => '<div class="stash"><span>' + icon('coin') + state.coins + ' 星星币</span><span>'
  + icon('scroll') + state.scrolls + ' 进化卷轴</span></div>';
const mapKeys = [['← →', '选择关卡'], ['Enter', '开始冒险'], ['Tab', '切换按钮']];
const playKeys = [['A D', '移动'], ['空格', '跳跃 / 漂浮'], ['J', '吸入 / 攻击'], ['↓', '吞下'], ['K', '滑铲'], ['Esc', '暂停']];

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
  $('#guide').innerHTML = (inStage ? playKeys : mapKeys)
    .map(([key, text]) => '<span><kbd>' + key + '</kbd>' + text + '</span>').join('');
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
    case 'inhale':
      say(event.mouthfulType === 'super_pink_star' ? '再按 J，发射超级粉星！' : '按 ↓ 吞下  ·  J 吐出星弹', 1500);
      break;
    case 'rescue': say('救生泡泡来了！心心 −1', 1100); break;
    case 'arenaChange': say('脚下的地板变成了浮台！'); break;
    case 'puzzle': if (event.kind === 'fuse') say('导火索点燃啦！'); break;
  }
}

function helpContent() {
  const tips = [
    ['跑跳与滑铲', '<kbd>A D</kbd> 或 ← → 移动，<kbd>空格</kbd> / Z 跳跃。长按跳得更高，<kbd>K</kbd> / C 滑铲。'],
    ['三口噗噗气', '空中再按跳跃键可漂浮三次。落地、踩怪或反制粉星都会回满。<kbd>↓</kbd> + 跳跃可穿过云台。'],
    ['吸入与变身', '按住 <kbd>J</kbd> / X 吸入，松开再按吐出星弹。含住怪物时按 <kbd>↓</kbd> / S 吞下，<kbd>Q</kbd> 丢弃能力。'],
    ['元素解谜', '变身后按 J 出招。火焰点火融冰，宝剑割绳除藤，寒冰冻结水面和怪物，巨锤击碎铁箱、敲下木桩。'],
    ['亮粉反制星', '从上方踩中，或贴近时再按跳跃反弹。也能吸入后吐出贯通粉星。变身时按住 <kbd>↑</kbd> + J 吸入。'],
    ['风车、炮桶和星门', '借气流升空。进入炮桶后按跳跃或 J 发射。靠近星门按 <kbd>↑</kbd> / W 进入或返回，完成试炼可领星星与卷轴。'],
    ['掉落与重战', '掉坑损失一颗心，泡泡送你回安全地面。番茄和首领门都可存进度。失败后按 <kbd>R</kbd> / 空格立即再战。'],
    ['挑战闪耀皇冠', '收齐三颗大梦之星，在目标时间内满心通关，至少反制两次。<kbd>Esc</kbd> 暂停，<kbd>M</kbd> 静音，<kbd>B</kbd> 切换音乐。'],
  ];
  return heading('操作说明', 'help') + '<div class="guide-grid">' + tips.map(([title, text]) =>
    '<article><h3>' + title + '</h3><p>' + text + '</p></article>').join('') + '</div>'
    + actions(button('back', '知道啦', 'primary'));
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
  if (dialog.open) dialog.close();
  resetControls();
  lastFrame = performance.now();
}

function showPanel(name, extra) {
  if (world.mode === 'playing') world.pause();
  resetControls();
  panel = name;
  dialog.classList.toggle('wide', ['help', 'workshop', 'gallery', 'lore'].includes(name));
  const content = {
    help: helpContent,
    workshop: () => workshopContent(extra),
    gallery: () => galleryContent(extra),
    lore: () => heading('怪物图鉴', 'book') + '<div class="lore">' + LORE.map(entry =>
      '<article>' + portrait(entry.spriteKey) + '<div><h3>' + entry.name + '</h3><p>' + entry.text + '</p></div></article>'
    ).join('') + '</div>' + actions(button('gallery', '返回扭蛋图鉴', 'primary')),
    defeat: defeatContent, clear: victoryContent,
    pause: () => heading('冒险暂停', 'pause') + '<p>' + world.stage.name + '　·　目标 ' + formatTime(world.stage.parSeconds) + '</p>'
      + actions(button('resume', '继续冒险', 'primary big'), button('retry', world.boss ? '立即重战 Boss' : '回到存档点'),
        button('workshop', '营地升级'), button('help', '操作说明'), mapButton()),
  };
  dialogBody.innerHTML = content[name]();
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  drawPreviews();
  const target = dialogBody.querySelector('.primary:enabled') ?? dialogBody.querySelector('button:enabled');
  target?.focus({ preventScroll: true });
}

function back() {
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
    case 'help': case 'workshop': case 'gallery': case 'lore': showPanel(action); break;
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
dialog.addEventListener('cancel', event => { event.preventDefault(); back(); });
dialog.addEventListener('click', event => { if (event.target === dialog) back(); });
document.addEventListener('pointerdown', () => audio.unlock(), { passive: true });
const spaceButton = (event, code) => code === 'Space' ? event.target.closest?.('button:not([data-control])') : null;
window.addEventListener('keydown', event => {
  if (dialog.open && event.repeat && (event.code === 'Enter' || event.key === 'Enter')) {
    event.preventDefault();
    return;
  }
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  const code = keyCodeFor(event);
  if (!event.repeat) audio.unlock();
  if (code === 'KeyM' || code === 'KeyB') {
    if (!event.repeat) toggleSound(code === 'KeyM' ? 'sound' : 'bgm');
    return;
  }
  if (dialog.open) {
    const action = spaceButton(event, code)?.dataset.action;
    if (panel === 'defeat' && (code === 'KeyR' || (code === 'Space' && (!action || action === 'retry')))) {
      event.preventDefault();
      if (!event.repeat) world.retry();
    }
    return;
  }
  if (code === 'Slash' && !event.repeat) { event.preventDefault(); showPanel('help'); return; }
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
  if (code === 'Escape' || code === 'KeyP') {
    event.preventDefault();
    if (!event.repeat) world.pause();
  } else if (code === 'KeyR' && !event.repeat) world.retry();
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
      const touchAction = $('[data-control="action"]');
      const p = world.player;
      const text = p.cannonId ? '发射' : p.mouthfulType ? '吐出' : p.ability === 'neutral' ? '吸入' : '攻击';
      if (touchAction.textContent !== text) touchAction.textContent = text;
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
