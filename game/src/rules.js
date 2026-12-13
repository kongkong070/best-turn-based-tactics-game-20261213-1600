// Ashen Banner — pure tactics rules: movement ranges, combat forecasts and enemy AI planning.
// No drawing and no DOM here, so the same code drives the player UI, the AI and the shot setups.

import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Small deterministic hash so decorative speckles are stable between frames.
export function hash2(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function terrainAt(state, x, y) {
  if (!inBounds(x, y)) return TERRAIN['M'];
  return TERRAIN[state.map[y][x]] || TERRAIN['.'];
}
export function unitAt(state, x, y) {
  return state.units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
}
export function living(state, side) {
  return state.units.filter(u => u.hp > 0 && (!side || u.side === side));
}

// Dijkstra over terrain costs. Enemies block passage; allies can be passed through
// but not stopped on. Returns Map key -> {x, y, cost, path:[{x,y}...]}.
export function movementRange(state, unit, budget = null) {
  const mov = budget === null ? unit.mov : budget;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > (best.get(key(cur.x, cur.y))?.cost ?? 99)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (step >= 99) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > mov) continue;
      const prev = best.get(key(nx, ny));
      if (prev && prev.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(key(nx, ny), node);
      queue.push(node);
    }
  }
  // Cannot end on another unit's tile.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from a given tile (or its current tile).
export function attackTilesFrom(unit, x, y, rangeOverride = null) {
  const [lo, hi] = rangeOverride || unit.rng;
  const tiles = [];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= lo && d <= hi) tiles.push({ x: tx, y: ty });
  }
  return tiles;
}

// Every tile the unit threatens this turn: move, then attack.
export function threatTiles(state, unit) {
  const out = new Map();
  for (const node of movementRange(state, unit).values()) {
    for (const t of attackTilesFrom(unit, node.x, node.y)) out.set(key(t.x, t.y), t);
  }
  return out;
}

export function targetsFrom(state, unit, x, y, rangeOverride = null, friendly = false) {
  return attackTilesFrom(unit, x, y, rangeOverride)
    .map(t => unitAt(state, t.x, t.y))
    .filter(u => u && (friendly ? u.side === unit.side && u !== unit : u.side !== unit.side));
}

// One strike's numbers. Terrain helps the defender; speed grants a follow-up strike.
export function strikeNumbers(state, attacker, defender, opts = {}) {
  const ground = terrainAt(state, defender.x, defender.y);
  const magic = !!CLASSES[attacker.cls].magic;
  const guard = defender.buffs?.guard ? 6 : 0;
  const rawAtk = attacker.atk + attacker.mt + (attacker.buffs?.rally ? 3 : 0) + (opts.dmgBonus || 0);
  const soak = (magic ? defender.res : defender.def + guard) + ground.def;
  const dmg = Math.max(0, rawAtk - soak);
  const hit = clamp(88 + attacker.skl * 2 - defender.spd * 2 - ground.avo + (opts.hitBonus || 0), 5, 100);
  const crit = clamp(attacker.skl - 4 + (opts.critBonus || 0), 0, 45);
  const strikes = attacker.spd >= defender.spd + 4 ? 2 : 1;
  return { dmg, hit, crit, strikes, magic };
}

// Full exchange forecast shown before the player commits: attack, counter, follow-ups.
export function forecast(state, attacker, defender, opts = {}) {
  const atk = strikeNumbers(state, attacker, defender, opts);
  const dist = manhattan(attacker, defender);
  const canCounter = defender.hp > 0 && dist >= defender.rng[0] && dist <= defender.rng[1] && !CLASSES[defender.cls].healer;
  const counter = canCounter ? strikeNumbers(state, defender, attacker) : null;
  const lethal = atk.dmg * atk.strikes >= defender.hp;
  return { atk, counter, lethal, dist };
}

export function healAmount(healer) {
  return 10 + healer.atk;
}

// ---- Enemy AI ----------------------------------------------------------------
// Score every (destination, target) pair the unit can reach this turn, then pick
// the best. Kills and soft targets score high; good terrain and staying near
// allies add a little; standing next to the whole company is punished.
export function planEnemyMove(state, unit) {
  const reach = movementRange(state, unit);
  const foes = living(state, 'player');
  let best = null;

  const consider = (node, target, score) => {
    if (!best || score > best.score) best = { node, target, score };
  };

  for (const node of reach.values()) {
    const ground = terrainAt(state, node.x, node.y);
    const shelter = ground.def * 1.6 + ground.avo * 0.05;
    const targets = targetsFrom(state, unit, node.x, node.y);
    for (const target of targets) {
      const ghost = { ...unit, x: node.x, y: node.y };
      const f = forecast(state, ghost, target);
      const expected = f.atk.dmg * f.atk.strikes * (f.atk.hit / 100);
      let score = expected * 2.2 + shelter;
      if (expected >= target.hp) score += 40;                    // secure the kill
      if (target.lord) score += 6;                               // pressure the banner
      if (CLASSES[target.cls].healer) score += 6;               // silence the healer
      if (target.hp <= target.maxHp * 0.4) score += 7;           // finish the wounded
      if (f.counter) score -= f.counter.dmg * f.counter.strikes * (f.counter.hit / 100) * 1.1;
      if (f.counter && f.counter.dmg * f.counter.strikes >= unit.hp) score -= 26;
      consider(node, target, score);
    }
    if (!targets.length) {
      // No shot from here: value closing distance, but only within aggro range.
      const nearest = Math.min(...foes.map(f => Math.abs(f.x - node.x) + Math.abs(f.y - node.y)));
      const startDist = Math.min(...foes.map(f => manhattan(unit, f)));
      const aggro = unit.hold ? 6 : 8;
      if (startDist <= aggro) {
        let score = -nearest * 2 + shelter;
        // Archers and mages prefer to keep a tile of breathing room.
        if (unit.rng[0] >= 2 && nearest < 2) score -= 6;
        // A boss on his keep does not abandon it for a stroll.
        if (unit.hold && (node.x !== unit.x || node.y !== unit.y)) score -= 30;
        consider(node, null, score - 4);
      }
    }
  }
  if (!best) {
    const stay = reach.get(key(unit.x, unit.y)) || { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
    best = { node: stay, target: null, score: -999 };
  }
  return best;
}

// Experience for an exchange: more for hurting, most for a kill, a little for healing.
export function xpFor(attacker, defender, dealt, killed) {
  if (killed) return defender.boss ? 60 : 34;
  if (dealt > 0) return 12 + Math.min(10, dealt);
  return 4;
}

export function levelUp(unit, rng) {
  unit.level += 1;
  const gains = [];
  const table = [['hp', 0.75], ['atk', 0.55], ['def', 0.45], ['res', 0.4], ['spd', 0.5], ['skl', 0.5]];
  for (const [stat, chance] of table) {
    if (rng() < chance) {
      if (stat === 'hp') { unit.maxHp += 1; unit.hp += 1; }
      else unit[stat] += 1;
      gains.push(stat.toUpperCase() + '+1');
    }
  }
  if (!gains.length) { unit.maxHp += 1; unit.hp += 1; gains.push('HP+1'); }
  return gains;
}
