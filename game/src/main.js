// Ashen Banner — game state, input, animation and the turn loop.
// Rules live in rules.js, drawing in render.js, static data in data.js, sound in audio.js.

import { COLS, ROWS, CLASSES, COMPANY, MISSIONS, enemyLook } from './data.js';
import {
  key, inBounds, manhattan, movementRange, attackTilesFrom, targetsFrom, threatTiles,
  forecast as makeForecast, healAmount, planEnemyMove, xpFor, levelUp, living, unitAt, terrainAt,
} from './rules.js';
import { drawScene, pixelToTile, tileCenter, VIEW_W, VIEW_H, TILE } from './render.js';
import { sfx, setMuted, isMuted, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const statusEl = document.getElementById('status');
const ui = { buttons: [], hoverBtn: null };
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  screen: 'title', missionIndex: 0, mission: MISSIONS[0], map: [],
  units: [], turn: 1, phase: 'player', gold: 200,
  selected: null, reachable: null, attackTiles: null, pathPreview: null,
  hover: null, hoverUnit: null, cursor: { x: 1, y: 3 }, forecast: null,
  mode: 'idle', menu: null, busy: false, help: false, muted: false,
  banner: null, floaters: [], particles: [], log: [], hint: '',
  stats: { kills: 0, dealt: 0, deaths: 0 }, lastStars: 0,
  unlocked: 0, stars: [0, 0, 0], progress: {}, shot: !!shot, shake: 0,
  preMove: null, lastMoveTiles: 0, abilityUsed: false, reinforced: false,
  danger: false, dangerTiles: null,
};

function saveProgress() {
  if (shot) return;
  try {
    localStorage.setItem('ashen-banner', JSON.stringify({
      unlocked: state.unlocked, stars: state.stars, progress: state.progress, gold: state.gold,
    }));
  } catch { /* private mode: play on without saving */ }
}
function loadProgress() {
  try {
    const raw = localStorage.getItem('ashen-banner');
    if (!raw) return;
    const data = JSON.parse(raw);
    state.unlocked = data.unlocked || 0;
    state.stars = data.stars || [0, 0, 0];
    state.progress = data.progress || {};
    if (typeof data.gold === 'number') state.gold = data.gold;
  } catch { /* ignore corrupt saves */ }
}

function makeUnit(base, cls, x, y, side, levelBonus = 0, opts = {}) {
  const c = CLASSES[cls];
  const unit = {
    ...base, cls, x, y, side, px: 0, py: 0, flash: 0,
    level: 1 + levelBonus, xp: 0, acted: false, buffs: {}, cooldown: 0,
    maxHp: c.hp + levelBonus * 3, hp: c.hp + levelBonus * 3,
    atk: c.atk + levelBonus, def: c.def + Math.floor(levelBonus / 2),
    res: c.res + Math.floor(levelBonus / 2), spd: c.spd + Math.floor(levelBonus / 2),
    skl: c.skl + levelBonus, mov: c.mov, rng: [...c.rng], mt: c.mt,
    weapon: c.weapon, boss: !!opts.boss || !!c.boss, hold: !!opts.hold, lord: !!base.lord,
  };
  if (side === 'player' && state.progress[unit.id]) {
    const saved = state.progress[unit.id];
    Object.assign(unit, saved);
    unit.hp = unit.maxHp;
  }
  return unit;
}

function loadMission(index) {
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.map = state.mission.map.map(row => row.split(''));
  state.units = [];
  for (const [id, x, y] of state.mission.spawns) {
    const base = COMPANY.find(c => c.id === id);
    state.units.push(makeUnit(base, base.cls, x, y, 'player'));
  }
  for (const [cls, name, x, y, bonus, opts] of state.mission.foes) {
    state.units.push(makeUnit({ id: name.toLowerCase().replace(/\W+/g, '-'), name, ...enemyLook(cls) },
      cls, x, y, 'enemy', bonus, opts || {}));
  }
  state.turn = 1;
  state.phase = 'player';
  state.selected = null; state.reachable = null; state.attackTiles = null;
  state.pathPreview = null; state.forecast = null; state.menu = null;
  state.mode = 'idle'; state.busy = false; state.reinforced = false;
  state.floaters = []; state.particles = [];
  state.stats = { kills: 0, dealt: 0, deaths: 0 };
  state.log = [state.mission.title, 'Objective: ' + state.mission.objective];
  state.hint = 'Click a hero to move. Blue = move range · Red = attack range · E = end turn';
  announce(state.mission.title + '. ' + state.mission.objective);
}

function announce(message) { if (statusEl) statusEl.textContent = message; }
function log(message) { state.log.push(message); if (state.log.length > 30) state.log.shift(); }
function sleep(ms) { return new Promise(resolve => setTimeout(resolve, shot ? Math.min(ms, 30) : ms)); }
function showBanner(text, enemy = false) {
  state.banner = { text, enemy, at: performance.now() };
}
function floater(x, y, text, color = '#ffffff', size = 21) {
  state.floaters.push({ x, y, text, color, size, age: 0, life: shot ? 99 : 1.35 });
}
function burst(x, y, color, count = 16, speed = 130) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 55,
      size: 2 + Math.random() * 3.4, color, age: 0, life: 0.55 + Math.random() * 0.5,
    });
  }
}

// ---- Selection and menus ---------------------------------------------------

function clearSelection() {
  state.selected = null; state.reachable = null; state.attackTiles = null;
  state.pathPreview = null; state.forecast = null; state.menu = null; state.mode = 'idle';
}

function selectUnit(unit) {
  state.selected = unit;
  state.mode = 'move';
  state.menu = null; state.forecast = null;
  state.reachable = movementRange(state, unit);
  state.attackTiles = CLASSES[unit.cls].healer ? [] : attackTilesFrom(unit, unit.x, unit.y);
  state.hint = `${unit.name}: click a blue tile to move, a red-ringed foe to strike, or Esc to cancel.`;
  sfx.select();
}

function openActionMenu(unit) {
  const targets = CLASSES[unit.cls].healer ? [] : targetsFrom(state, unit, unit.x, unit.y);
  const items = [];
  if (!CLASSES[unit.cls].healer) {
    items.push({ id: 'attack', icon: '⚔', label: 'Attack', note: targets.length ? targets.length + ' in range' : '', disabled: !targets.length });
  }
  const ability = CLASSES[unit.cls].ability;
  if (ability !== '—') {
    let disabled = state.abilityUsed || unit.cooldown > 0;
    let note = unit.cooldown > 0 ? 'in ' + unit.cooldown : '';
    if (unit.cls === 'cleric') {
      const hurt = living(state, 'player').some(u => u.hp < u.maxHp && manhattan(unit, u) <= 2);
      disabled = disabled || !hurt; note = hurt ? '' : 'nobody hurt';
    }
    if (unit.cls === 'archer') {
      const far = targetsFrom(state, unit, unit.x, unit.y, [3, 4]);
      disabled = disabled || !far.length; note = far.length ? 'rng 3–4' : 'no target';
    }
    items.push({ id: 'ability', icon: '✦', label: ability, note, disabled });
  }
  const tile = state.map[unit.y][unit.x];
  if (tile === 'V') items.push({ id: 'visit', icon: '🏠', label: 'Visit village', note: '+150 gold' });
  if ((tile === 'T' || tile === 'K') && unit.lord && state.mission.objectiveKind === 'seize') {
    items.push({ id: 'seize', icon: '⚑', label: 'Seize fort', note: 'win!' });
  }
  if (state.preMove && (state.preMove.x !== unit.x || state.preMove.y !== unit.y)) {
    items.push({ id: 'undo', icon: '↩', label: 'Undo move' });
  }
  items.push({ id: 'wait', icon: '⏳', label: 'Wait' });
  const { cx, cy } = tileCenter(unit.x, unit.y);
  state.menu = { title: unit.name.toUpperCase() + ' — CHOOSE', items, x: cx + 44, y: cy - 30 };
  state.mode = 'menu';
  state.reachable = null; state.pathPreview = null;
  state.attackTiles = targets.map(t => ({ x: t.x, y: t.y }));
  state.hint = `${unit.name} moved. Choose an action — hover a foe to preview the forecast.`;
}

function finishUnit(unit) {
  unit.acted = true;
  clearSelection();
  if (checkEnd()) return;
  const remaining = living(state, 'player').filter(u => !u.acted);
  if (!remaining.length) {
    state.hint = 'Everyone has acted — enemy phase begins…';
    setTimeout(() => { if (state.screen === 'play' && state.phase === 'player' && !state.busy) endPlayerPhase(); }, shot ? 99999 : 650);
  } else {
    state.hint = `${remaining.length} hero${remaining.length > 1 ? 'es' : ''} still to act. Tab jumps to the next.`;
  }
}

// ---- Animation -------------------------------------------------------------

async function animateMove(unit, path) {
  state.busy = true;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const dx = (to.x - from.x) * TILE, dy = (to.y - from.y) * TILE;
    const steps = shot ? 1 : 7;
    for (let s = 1; s <= steps; s++) {
      unit.px = (dx * s) / steps;
      unit.py = (dy * s) / steps - Math.sin((s / steps) * Math.PI) * 7;
      await sleep(26);
    }
    unit.x = to.x; unit.y = to.y; unit.px = 0; unit.py = 0;
    sfx.step();
  }
  state.busy = false;
}

async function lunge(unit, toward) {
  const dx = Math.sign(toward.x - unit.x) * 20, dy = Math.sign(toward.y - unit.y) * 14;
  unit.px = dx; unit.py = dy;
  await sleep(120);
  unit.px = 0; unit.py = 0;
  await sleep(90);
}

function projectile(from, to, color) {
  const a = tileCenter(from.x, from.y), b = tileCenter(to.x, to.y);
  for (let i = 0; i <= 10; i++) {
    state.particles.push({
      x: a.cx + ((b.cx - a.cx) * i) / 10, y: a.cy - 22 + ((b.cy - a.cy) * i) / 10 - Math.sin((i / 10) * Math.PI) * 26,
      vx: 0, vy: 0, size: 3.2, color, age: -i * 0.016, life: 0.34,
    });
  }
}

// ---- Combat ----------------------------------------------------------------

function gainXp(unit, amount) {
  if (unit.side !== 'player' || unit.hp <= 0) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    const gains = levelUp(unit, Math.random);
    const { cx, cy } = tileCenter(unit.x, unit.y);
    floater(cx, cy - 58, 'LEVEL UP! ' + gains.join(' '), '#8fd0ff', 19);
    burst(cx, cy - 20, '#8fd0ff', 22, 110);
    sfx.levelup();
    log(`${unit.name} reached level ${unit.level}!`);
  }
  state.progress[unit.id] = {
    level: unit.level, xp: unit.xp, maxHp: unit.maxHp, atk: unit.atk, def: unit.def,
    res: unit.res, spd: unit.spd, skl: unit.skl,
  };
}

async function strike(attacker, defender, numbers) {
  const ranged = manhattan(attacker, defender) > 1;
  const kind = CLASSES[attacker.cls].kind;
  if (ranged) projectile(attacker, defender, kind === 'tome' ? '#ff9a4d' : '#f2e8d0');
  else await lunge(attacker, defender);
  if (kind === 'bow') sfx.bow();
  else if (kind === 'tome') sfx.magic();
  else sfx.sword();
  await sleep(ranged ? 190 : 40);
  const { cx, cy } = tileCenter(defender.x, defender.y);
  if (Math.random() * 100 >= numbers.hit) {
    floater(cx, cy - 46, 'MISS', '#cfd6e4', 19);
    sfx.miss();
    log(`${attacker.name} missed ${defender.name}.`);
    await sleep(300);
    return 0;
  }
  const crit = Math.random() * 100 < numbers.crit;
  const dmg = crit ? Math.floor(numbers.dmg * 1.5) + 2 : numbers.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.flash = 0.9;
  state.shake = crit ? 7 : 3.5;
  floater(cx, cy - 48, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffd977' : '#ffffff', crit ? 27 : 22);
  burst(cx, cy - 16, crit ? '#ffd977' : '#ff8a6a', crit ? 26 : 15);
  if (crit) sfx.crit(); else sfx.hurt();
  if (attacker.side === 'player') state.stats.dealt += dmg;
  log(`${attacker.name} hit ${defender.name} for ${dmg}${crit ? ' (crit!)' : ''}.`);
  await sleep(380);
  if (defender.hp <= 0) await handleDeath(defender, attacker);
  return dmg;
}

async function handleDeath(unit, killer) {
  const { cx, cy } = tileCenter(unit.x, unit.y);
  floater(cx, cy - 56, unit.side === 'enemy' ? 'DEFEATED!' : 'FALLEN!', unit.side === 'enemy' ? '#ffd977' : '#ff9a8a', 20);
  burst(cx, cy - 14, unit.color, 30, 160);
  sfx.death();
  log(unit.side === 'enemy' ? `${unit.name} was defeated.` : `${unit.name} has fallen!`);
  if (unit.side === 'enemy') {
    state.stats.kills += 1;
    const bounty = unit.boss ? 300 : 40;
    state.gold += bounty;
    floater(cx, cy - 30, '+' + bounty + ' gold', '#e8b34b', 16);
  } else {
    state.stats.deaths += 1;
    delete state.progress[unit.id];
  }
  if (killer) gainXp(killer, xpFor(killer, unit, 0, true));
  await sleep(420);
}

async function executeCombat(attacker, defender, opts = {}) {
  state.busy = true;
  const fc = makeForecast(state, attacker, defender, opts);
  let dealt = await strike(attacker, defender, fc.atk);
  if (defender.hp > 0 && fc.counter && attacker.hp > 0) {
    const counterNumbers = makeForecast(state, defender, attacker).atk;
    await strike(defender, attacker, counterNumbers);
    if (defender.side === 'player' && attacker.hp > 0) gainXp(defender, 8);
  }
  if (attacker.hp > 0 && defender.hp > 0 && fc.atk.strikes > 1) {
    dealt += await strike(attacker, defender, fc.atk);
  }
  if (attacker.hp > 0 && defender.hp > 0) gainXp(attacker, xpFor(attacker, defender, dealt, false));
  state.busy = false;
}

async function executeFireball(mage, tx, ty) {
  state.busy = true;
  projectile(mage, { x: tx, y: ty }, '#ff9a4d');
  sfx.fireball();
  await sleep(230);
  const { cx, cy } = tileCenter(tx, ty);
  state.shake = 9;
  burst(cx, cy - 10, '#ff9a4d', 42, 210);
  burst(cx, cy - 10, '#ffd977', 24, 140);
  const splash = [{ x: tx, y: ty }, { x: tx + 1, y: ty }, { x: tx - 1, y: ty }, { x: tx, y: ty + 1 }, { x: tx, y: ty - 1 }];
  let total = 0;
  for (const tile of splash) {
    const victim = unitAt(state, tile.x, tile.y);
    if (!victim || victim.side !== 'enemy') continue;
    const centre = tile.x === tx && tile.y === ty;
    const dmg = Math.max(1, mage.atk + 7 - victim.res - (centre ? 0 : 4));
    victim.hp = Math.max(0, victim.hp - dmg);
    victim.flash = 0.9;
    const c = tileCenter(victim.x, victim.y);
    floater(c.cx, c.cy - 48, '-' + dmg, '#ffb060', 22);
    total += dmg; state.stats.dealt += dmg;
    log(`Fireball scorched ${victim.name} for ${dmg}.`);
    if (victim.hp <= 0) await handleDeath(victim, mage);
  }
  mage.cooldown = CLASSES.mage.cooldown + 1;
  if (total > 0) gainXp(mage, 16);
  await sleep(360);
  state.busy = false;
}

async function executeHeal(cleric, ally) {
  state.busy = true;
  const amount = Math.min(healAmount(cleric), ally.maxHp - ally.hp);
  ally.hp += amount;
  const { cx, cy } = tileCenter(ally.x, ally.y);
  floater(cx, cy - 50, '+' + amount + ' HP', '#8affab', 22);
  burst(cx, cy - 18, '#8affab', 20, 80);
  sfx.heal();
  log(`${cleric.name} mended ${ally.name} for ${amount}.`);
  gainXp(cleric, 15);
  await sleep(420);
  state.busy = false;
}

// ---- Win / lose ------------------------------------------------------------

function checkEnd() {
  if (state.screen !== 'play') return true;
  const lord = state.units.find(u => u.lord);
  const foes = living(state, 'enemy');
  const boss = state.units.find(u => u.boss);
  let victory = false;
  if (state.mission.objectiveKind === 'rout' && foes.length === 0) victory = true;
  if (state.mission.objectiveKind === 'boss' && boss && boss.hp <= 0) victory = true;
  if (victory) { winMission(); return true; }
  if ((lord && lord.hp <= 0) || living(state, 'player').length === 0) {
    state.screen = 'defeat';
    clearSelection();
    sfx.defeat();
    announce('Defeat.');
    return true;
  }
  return false;
}

function winMission() {
  const par = state.mission.par;
  let stars = 1;
  if (state.turn <= par + 2 && state.stats.deaths === 0) stars = 2;
  if (state.turn <= par && state.stats.deaths === 0) stars = 3;
  state.lastStars = stars;
  state.stars[state.missionIndex] = Math.max(state.stars[state.missionIndex] || 0, stars);
  state.unlocked = Math.max(state.unlocked, Math.min(MISSIONS.length - 1, state.missionIndex + 1));
  state.screen = 'victory';
  clearSelection();
  sfx.victory();
  saveProgress();
  announce('Victory in ' + state.turn + ' turns.');
}

// ---- Enemy phase -----------------------------------------------------------

async function endPlayerPhase() {
  if (state.busy || state.phase !== 'player' || state.screen !== 'play') return;
  clearSelection();
  state.phase = 'enemy';
  state.busy = true;
  showBanner('☠  ENEMY PHASE', true);
  sfx.enemyHorn();
  log('— Enemy phase, turn ' + state.turn + ' —');
  await sleep(950);

  const reinf = state.mission.reinforcements;
  if (reinf && !state.reinforced && state.turn >= reinf.turn) {
    state.reinforced = true;
    for (const [cls, name, x, y, bonus] of reinf.foes) {
      if (!unitAt(state, x, y)) {
        const unit = makeUnit({ id: name.toLowerCase(), name, ...enemyLook(cls) }, cls, x, y, 'enemy', bonus);
        state.units.push(unit);
        const { cx, cy } = tileCenter(x, y);
        burst(cx, cy - 14, '#ff8a6a', 18, 110);
      }
    }
    showBanner('⚠  REINFORCEMENTS', true);
    log(reinf.note);
    state.hint = reinf.note;
    await sleep(1000);
  }

  for (const enemy of living(state, 'enemy')) {
    if (state.screen !== 'play') break;
    if (enemy.hp <= 0) continue;
    enemy.acted = false;
    const plan = planEnemyMove(state, enemy);
    if (plan.node.path.length > 1) await animateMove(enemy, plan.node.path);
    if (plan.target && plan.target.hp > 0 && enemy.hp > 0) {
      const charge = CLASSES[enemy.cls].charge && plan.node.path.length - 1 >= 4 ? 3 : 0;
      await executeCombat(enemy, plan.target, { dmgBonus: charge });
    }
    enemy.acted = true;
    if (checkEnd()) { state.busy = false; return; }
    await sleep(140);
  }

  state.turn += 1;
  state.phase = 'player';
  for (const unit of living(state)) {
    unit.acted = false;
    unit.buffs = {};
    if (unit.cooldown > 0) unit.cooldown -= 1;
    const tile = state.map[unit.y][unit.x];
    if ((tile === 'T' || tile === 'K') && unit.hp < unit.maxHp) {
      const healed = Math.min(Math.ceil(unit.maxHp * 0.2), unit.maxHp - unit.hp);
      unit.hp += healed;
      const { cx, cy } = tileCenter(unit.x, unit.y);
      floater(cx, cy - 48, '+' + healed + ' HP', '#8affab', 17);
    }
  }
  state.busy = false;
  showBanner('⚑  PLAYER PHASE · TURN ' + state.turn);
  sfx.horn();
  log('— Turn ' + state.turn + ' —');
  state.hint = 'Your move. Click a hero; Tab cycles to the next unacted hero.';
  announce('Turn ' + state.turn + ', player phase.');
}

// ---- Player actions --------------------------------------------------------

async function playerAttack(unit, target, opts = {}) {
  clearSelectionKeep(unit);
  const charge = CLASSES[unit.cls].charge && state.lastMoveTiles >= 4 ? 3 : 0;
  await executeCombat(unit, target, { dmgBonus: charge + (opts.dmgBonus || 0), hitBonus: opts.hitBonus || 0 });
  finishUnit(unit);
}
function clearSelectionKeep() {
  state.reachable = null; state.attackTiles = null; state.menu = null;
  state.forecast = null; state.pathPreview = null; state.mode = 'idle';
}

async function handleMenuChoice(id) {
  const unit = state.selected;
  if (!unit) return;
  unlockAudio();
  if (id === 'wait') { log(unit.name + ' waits.'); finishUnit(unit); return; }
  if (id === 'undo') {
    unit.x = state.preMove.x; unit.y = state.preMove.y;
    state.menu = null; state.abilityUsed = false;
    selectUnit(unit);
    return;
  }
  if (id === 'visit') {
    state.map[unit.y][unit.x] = '.';
    state.gold += 150;
    unit.hp = Math.min(unit.maxHp, unit.hp + 10);
    const { cx, cy } = tileCenter(unit.x, unit.y);
    floater(cx, cy - 52, '+150 gold · +10 HP', '#e8b34b', 19);
    burst(cx, cy - 16, '#e8b34b', 20, 100);
    sfx.coin();
    log(unit.name + ' visited the village: +150 gold.');
    finishUnit(unit);
    return;
  }
  if (id === 'seize') {
    log(unit.name + ' planted the Ashen Banner on the fort!');
    winMission();
    return;
  }
  if (id === 'attack') {
    state.menu = null;
    state.mode = 'attack';
    const targets = targetsFrom(state, unit, unit.x, unit.y);
    state.attackTiles = targets.map(t => ({ x: t.x, y: t.y }));
    state.hint = 'Choose a foe to strike. Hover for the forecast, Esc to go back.';
    return;
  }
  if (id === 'ability') {
    state.menu = null;
    if (unit.cls === 'lord') {
      state.abilityUsed = true;
      let rallied = 0;
      for (const ally of living(state, 'player')) {
        if (ally !== unit && manhattan(unit, ally) <= 2) {
          ally.buffs.rally = true; rallied += 1;
          const { cx, cy } = tileCenter(ally.x, ally.y);
          floater(cx, cy - 50, 'ATK +3', '#ffd977', 17);
        }
      }
      const { cx, cy } = tileCenter(unit.x, unit.y);
      burst(cx, cy - 18, '#ffd977', 24, 120);
      sfx.horn();
      log(`Kael rallied ${rallied} ${rallied === 1 ? 'ally' : 'allies'}.`);
      finishUnit(unit);
      return;
    }
    if (unit.cls === 'knight') {
      state.abilityUsed = true;
      unit.buffs.guard = true;
      const { cx, cy } = tileCenter(unit.x, unit.y);
      floater(cx, cy - 52, 'DEF +6', '#8fd0ff', 19);
      burst(cx, cy - 16, '#8fd0ff', 18, 90);
      sfx.select();
      log('Bram raised his Shield Wall.');
      finishUnit(unit);
      return;
    }
    if (unit.cls === 'cavalier') {
      state.abilityUsed = true;
      state.mode = 'gallop';
      state.reachable = movementRange(state, unit, 4);
      state.attackTiles = [];
      state.hint = 'Gallop: click a blue tile to ride on, then act.';
      return;
    }
    if (unit.cls === 'archer') {
      state.abilityUsed = true;
      state.mode = 'longshot';
      const targets = targetsFrom(state, unit, unit.x, unit.y, [3, 4]);
      state.attackTiles = targets.map(t => ({ x: t.x, y: t.y }));
      state.hint = 'Longshot: pick a distant foe (range 3–4, −2 damage).';
      return;
    }
    if (unit.cls === 'mage') {
      state.abilityUsed = true;
      state.mode = 'fireball';
      state.attackTiles = attackTilesFrom(unit, unit.x, unit.y, [1, 2]);
      state.hint = 'Fireball: click a tile — the blast splashes its neighbours.';
      return;
    }
    if (unit.cls === 'cleric') {
      state.abilityUsed = true;
      state.mode = 'heal';
      state.attackTiles = living(state, 'player')
        .filter(u => u.hp < u.maxHp && manhattan(unit, u) <= 2)
        .map(u => ({ x: u.x, y: u.y }));
      state.hint = 'Mend: click a wounded ally to heal them.';
      return;
    }
  }
}

async function handleTileClick(tile) {
  if (state.busy || state.screen !== 'play' || state.phase !== 'player' || state.help) return;
  const clicked = unitAt(state, tile.x, tile.y);
  const selected = state.selected;

  if (state.mode === 'attack' && selected && clicked && clicked.side === 'enemy'
      && state.attackTiles?.some(t => t.x === tile.x && t.y === tile.y)) {
    await playerAttack(selected, clicked);
    return;
  }
  if (state.mode === 'longshot' && selected && clicked && clicked.side === 'enemy'
      && state.attackTiles?.some(t => t.x === tile.x && t.y === tile.y)) {
    await playerAttack(selected, clicked, { dmgBonus: -2, hitBonus: -10 });
    return;
  }
  if (state.mode === 'fireball' && selected
      && state.attackTiles?.some(t => t.x === tile.x && t.y === tile.y)) {
    const mage = selected;
    clearSelectionKeep();
    await executeFireball(mage, tile.x, tile.y);
    finishUnit(mage);
    return;
  }
  if (state.mode === 'heal' && selected && clicked && clicked.side === 'player'
      && state.attackTiles?.some(t => t.x === tile.x && t.y === tile.y)) {
    const cleric = selected;
    clearSelectionKeep();
    await executeHeal(cleric, clicked);
    finishUnit(cleric);
    return;
  }
  if ((state.mode === 'move' || state.mode === 'gallop') && selected) {
    // Direct attack without moving first.
    if (state.mode === 'move' && clicked && clicked.side === 'enemy' && !CLASSES[selected.cls].healer
        && manhattan(selected, clicked) >= selected.rng[0]
        && manhattan(selected, clicked) <= selected.rng[1]) {
      state.preMove = { x: selected.x, y: selected.y };
      state.lastMoveTiles = 0;
      await playerAttack(selected, clicked);
      return;
    }
    const node = state.reachable?.get(key(tile.x, tile.y));
    if (node && (node.x !== selected.x || node.y !== selected.y)) {
      if (state.mode === 'move') {
        state.preMove = { x: selected.x, y: selected.y };
        state.abilityUsed = false;
      }
      state.lastMoveTiles = node.path.length - 1;
      state.reachable = null; state.attackTiles = null; state.pathPreview = null;
      await animateMove(selected, node.path);
      openActionMenu(selected);
      return;
    }
    if (node && state.mode === 'move') { // clicked own tile: open menu in place
      state.preMove = { x: selected.x, y: selected.y };
      state.lastMoveTiles = 0;
      openActionMenu(selected);
      return;
    }
  }
  if (clicked && clicked.side === 'player' && !clicked.acted && state.mode !== 'menu') {
    selectUnit(clicked);
    return;
  }
  if (state.mode === 'move') { clearSelection(); sfx.cancel(); }
}

function updateHover(tile) {
  state.hover = tile;
  state.hoverUnit = tile ? unitAt(state, tile.x, tile.y) : null;
  state.pathPreview = null;
  state.forecast = null;
  if (!tile || state.busy) return;
  const selected = state.selected;
  if (selected && (state.mode === 'move' || state.mode === 'gallop')) {
    const node = state.reachable?.get(key(tile.x, tile.y));
    if (node && node.path.length > 1) state.pathPreview = node.path;
  }
  if (selected && state.hoverUnit && state.hoverUnit.side === 'enemy'
      && ['move', 'menu', 'attack', 'longshot'].includes(state.mode)) {
    const dist = manhattan(selected, state.hoverUnit);
    const range = state.mode === 'longshot' ? [3, 4] : selected.rng;
    if (dist >= range[0] && dist <= range[1] && !CLASSES[selected.cls].healer) {
      const charge = CLASSES[selected.cls].charge && state.lastMoveTiles >= 4 ? 3 : 0;
      const opts = state.mode === 'longshot'
        ? { dmgBonus: -2, hitBonus: -10 } : { dmgBonus: charge };
      state.forecast = {
        attacker: selected, defender: state.hoverUnit,
        ...makeForecast(state, selected, state.hoverUnit, opts),
      };
    }
  }
}

// ---- Buttons and keys ------------------------------------------------------

function handleButton(id) {
  unlockAudio();
  if (id === 'end-turn') { endPlayerPhase(); return; }
  if (id === 'danger') {
    state.danger = !state.danger;
    state.hint = state.danger
      ? 'Threat range ON: hatched red tiles are where a foe can reach and strike you.'
      : 'Threat range off. Press R to check enemy reach before you commit.';
    sfx.select();
    return;
  }
  if (id === 'help') { state.help = true; return; }
  if (id === 'close-help') { state.help = false; return; }
  if (id === 'sound') {
    state.muted = !state.muted;
    setMuted(state.muted);
    if (!state.muted) sfx.select();
    return;
  }
  if (id.startsWith('mission:')) {
    const index = Number(id.split(':')[1]);
    loadMission(index);
    sfx.select();
    return;
  }
  if (id === 'start') {
    loadMission(state.missionIndex);
    state.screen = 'play';
    showBanner('⚑  PLAYER PHASE · TURN 1');
    sfx.horn();
    return;
  }
  if (id === 'next') {
    loadMission(Math.min(MISSIONS.length - 1, state.missionIndex + 1));
    state.screen = 'play';
    showBanner('⚑  PLAYER PHASE · TURN 1');
    sfx.horn();
    return;
  }
  if (id === 'retry') {
    loadMission(state.missionIndex);
    state.screen = 'play';
    showBanner('⚑  PLAYER PHASE · TURN 1');
    return;
  }
  if (id === 'title') {
    state.screen = 'title';
    loadMission(state.missionIndex);
    return;
  }
  if (id.startsWith('menu:')) handleMenuChoice(id.slice(5));
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW_W,
    y: ((event.clientY - rect.top) / rect.height) * VIEW_H,
  };
}
canvas.addEventListener('mousemove', event => {
  const pos = canvasPos(event);
  const hit = ui.buttons.find(b => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  ui.hoverBtn = hit ? hit.id : null;
  canvas.style.cursor = hit ? 'pointer' : 'default';
  updateHover(pixelToTile(pos.x, pos.y));
});
canvas.addEventListener('click', event => {
  unlockAudio();
  const pos = canvasPos(event);
  const hit = ui.buttons.find(b => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (hit) { handleButton(hit.id); return; }
  if (state.help) return;
  const tile = pixelToTile(pos.x, pos.y);
  if (tile) { state.cursor = tile; handleTileClick(tile); }
});
canvas.addEventListener('contextmenu', event => {
  event.preventDefault();
  if (state.mode === 'attack' || state.mode === 'longshot' || state.mode === 'fireball' || state.mode === 'heal') {
    state.abilityUsed = state.mode === 'attack' ? state.abilityUsed : false;
    if (state.selected) openActionMenu(state.selected);
  } else if (state.mode === 'move') clearSelection();
});

window.addEventListener('keydown', event => {
  const k = event.key.toLowerCase();
  if (state.help) { if (k === 'escape' || k === 'h') state.help = false; return; }
  if (state.screen !== 'play') {
    if (k === 'enter' || k === ' ') handleButton(state.screen === 'title' ? 'start' : 'title');
    return;
  }
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    event.preventDefault();
    const [dx, dy] = moves[k];
    state.cursor = {
      x: Math.max(0, Math.min(COLS - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, state.cursor.y + dy)),
    };
    updateHover(state.cursor);
    return;
  }
  if (k === 'enter' || k === ' ') { event.preventDefault(); unlockAudio(); handleTileClick(state.cursor); }
  else if (k === 'escape') {
    if (['attack', 'longshot', 'fireball', 'heal'].includes(state.mode) && state.selected) {
      if (state.mode !== 'attack') state.abilityUsed = false;
      openActionMenu(state.selected);
    } else clearSelection();
  } else if (k === 'e') endPlayerPhase();
  else if (k === 'r') handleButton('danger');
  else if (k === 'h') state.help = true;
  else if (k === 'm') handleButton('sound');
  else if (k === 'tab') {
    event.preventDefault();
    const ready = living(state, 'player').filter(u => !u.acted);
    if (ready.length && !state.busy && state.phase === 'player') {
      const next = ready.find(u => u !== state.selected) || ready[0];
      state.cursor = { x: next.x, y: next.y };
      selectUnit(next);
    }
  }
});

// ---- Screenshot staging ----------------------------------------------------
// ?shot=cover|dunes|boss|victory arranges a real mid-game state so screenshots
// are honest renders of the game's own code at its most complete.

function stageShot(name) {
  const byId = id => state.units.find(u => u.id === id);
  const place = (unit, x, y, hp) => { if (unit) { unit.x = x; unit.y = y; if (hp) unit.hp = hp; } };
  if (name === 'cover') {
    loadMission(0);
    state.screen = 'play'; state.turn = 3; state.gold = 340;
    place(byId('kael'), 5, 3, 21); place(byId('bram'), 6, 4, 27);
    place(byId('sylvi'), 4, 2, 22); place(byId('mira'), 4, 4, 17);
    place(byId('noa'), 3, 5, 23); place(byId('rook'), 5, 5, 24);
    byId('rook').acted = true;
    const foes = living(state, 'enemy');
    place(foes[0], 6, 3, 14); place(foes[1], 8, 4, 20); place(foes[2], 9, 1, 19);
    place(foes[3], 8, 6, 18); place(foes[4], 6, 6, 12); place(foes[5], 9, 3, 16);
    place(foes[6], 7, 2, 29);
    selectUnit(byId('kael'));
    state.lastMoveTiles = 3;
    updateHover({ x: 6, y: 3 });
    state.hover = { x: 6, y: 3 };
    const c = tileCenter(7, 2);
    floater(c.cx, c.cy - 50, '-9', '#ffffff', 22);
    log('Mira scorched Ugg for 9.');
    log('Kael rallied 2 allies.');
    state.hint = 'Kael can strike Ghor — forecast on the right. Click the foe to attack!';
  } else if (name === 'dunes') {
    loadMission(1);
    state.screen = 'play'; state.turn = 4; state.gold = 490;
    place(byId('kael'), 4, 4, 24); place(byId('bram'), 5, 4, 31);
    place(byId('sylvi'), 3, 3, 19); place(byId('mira'), 4, 5, 21);
    place(byId('noa'), 3, 5, 20); place(byId('rook'), 3, 6, 28);
    const foes = living(state, 'enemy');
    place(foes[0], 7, 2, 15); place(foes[1], 8, 4, 18); place(foes[2], 8, 3, 22);
    place(foes[3], 7, 3, 26); place(foes[4], 9, 1, 17); place(foes[5], 9, 3, 34);
    place(foes[6], 6, 6, 13); place(foes[7], 10, 4, 24);
    state.reinforced = true;
    selectUnit(byId('rook'));
    const node = state.reachable.get(key(7, 5));
    if (node) state.pathPreview = node.path;
    state.hover = { x: 7, y: 5 };
    log('Sand riders circle in from the south-east!');
    log('Sylvi dropped Tik to 15 HP.');
    state.hint = 'Rook rides 7 tiles — the dotted path previews his charge toward the fort.';
  } else if (name === 'boss') {
    loadMission(2);
    state.screen = 'play'; state.turn = 6; state.gold = 720; state.phase = 'enemy';
    place(byId('kael'), 6, 3, 18); place(byId('bram'), 7, 4, 22);
    place(byId('sylvi'), 5, 2, 14); place(byId('mira'), 6, 4, 12);
    place(byId('noa'), 5, 5, 17); place(byId('rook'), 7, 5, 20);
    const foes = living(state, 'enemy');
    place(foes[0], 8, 2, 20); place(foes[1], 8, 5, 24); place(foes[2], 9, 1, 13);
    place(foes[3], 8, 4, 28); place(foes[4], 9, 6, 11); place(foes[5], 7, 6, 9);
    place(foes[6], 9, 2, 19); place(foes[7], 10, 0, 38);
    const vex = byId('vex');
    state.hoverUnit = vex;
    state.hover = { x: 10, y: 0 };
    state.forecast = { attacker: byId('mira'), defender: vex, ...makeForecast(state, byId('mira'), vex) };
    showBanner('☠  ENEMY PHASE', true);
    const c = tileCenter(7, 4);
    floater(c.cx, c.cy - 52, 'CRIT -13', '#ffd977', 24);
    log('Grom crit Bram for 13!');
    log('Warlord Vex holds the keep…');
    state.hint = 'Vex waits on his keep with +3 DEF — soften him with Mira before Kael charges.';
  } else if (name === 'victory') {
    loadMission(0);
    state.turn = 6; state.gold = 640;
    state.stats = { kills: 7, dealt: 148, deaths: 0 };
    for (const foe of living(state, 'enemy')) foe.hp = 0;
    place(byId('kael'), 7, 3, 19); place(byId('bram'), 8, 4, 26);
    place(byId('sylvi'), 6, 2, 22); place(byId('mira'), 6, 4, 15);
    place(byId('noa'), 5, 5, 23); place(byId('rook'), 8, 5, 24);
    state.lastStars = 3;
    state.screen = 'victory';
  } else if (name === 'title') {
    loadMission(0);
    state.screen = 'title';
  }
}

// ---- Main loop -------------------------------------------------------------

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  for (const f of state.floaters) f.age += dt;
  state.floaters = state.floaters.filter(f => f.age < f.life);
  for (const p of state.particles) {
    p.age += dt;
    if (p.age > 0) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
  }
  state.particles = state.particles.filter(p => p.age < p.life);
  for (const unit of state.units) if (unit.flash > 0) unit.flash = Math.max(0, unit.flash - dt * 2.4);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
  if (state.banner && !shot && now - state.banner.at > 1700) state.banner = null;
  if (state.danger) {
    // Recompute the union of enemy threat tiles so it tracks deaths and movement.
    const union = new Map();
    for (const foe of living(state, 'enemy')) {
      for (const [k, t] of threatTiles(state, foe)) union.set(k, t);
    }
    state.dangerTiles = union;
  }
  drawScene(ctx, state, ui, now);
  requestAnimationFrame(frame);
}

loadProgress();
if (shot) stageShot(shot);
else { loadMission(0); state.screen = 'title'; }
requestAnimationFrame(frame);
