// Ashen Banner — all canvas drawing: terrain, unit sprites, highlights and UI panels.
// The renderer is read-only over game state; it registers button hitboxes into ui.buttons
// so main.js can route clicks without duplicating layout numbers.

import { COLS, ROWS, TERRAIN, CLASSES, THEMES, MISSIONS } from './data.js';
import { key, hash2, terrainAt, living } from './rules.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TILE = 72;
export const BOARD_X = 24;
export const BOARD_Y = 92;
export const SIDE_X = 836;
export const SIDE_W = 420;

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, -apple-system, sans-serif';
const INK = '#f3ead8';
const DIM = '#b8ab90';
const PANEL = 'rgba(24, 20, 28, 0.92)';
const PANEL_EDGE = 'rgba(232, 179, 75, 0.55)';

export function tileCenter(x, y) {
  return { cx: BOARD_X + x * TILE + TILE / 2, cy: BOARD_Y + y * TILE + TILE / 2 };
}
export function pixelToTile(px, py) {
  const x = Math.floor((px - BOARD_X) / TILE);
  const y = Math.floor((py - BOARD_Y) / TILE);
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return { x, y };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function panel(ctx, x, y, w, h, fill = PANEL) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, { font = `14px ${SANS}`, color = INK, align = 'left', baseline = 'alphabetic' } = {}) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = baseline;
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, lineH, opts = {}) {
  const words = String(str).split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    ctx.font = opts.font || `13px ${SANS}`;
    if (ctx.measureText(trial).width > maxW && line) {
      text(ctx, line, x, cy, opts); line = word; cy += lineH;
    } else line = trial;
  }
  if (line) { text(ctx, line, x, cy, opts); cy += lineH; }
  return cy;
}
function hpBar(ctx, x, y, w, unit, h = 7) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
  if (frac > 0) {
    rr(ctx, x + 1, y + 1, Math.max(3, (w - 2) * frac), h - 2, (h - 2) / 2);
    ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#e8b34b' : '#e05252';
    ctx.fill();
  }
}
function button(ctx, ui, id, x, y, w, h, label, { primary = false, danger = false, disabled = false, fontSize = 15 } = {}) {
  const hover = ui.hoverBtn === id && !disabled;
  rr(ctx, x, y, w, h, 9);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (disabled) { grad.addColorStop(0, '#3a3642'); grad.addColorStop(1, '#2c2833'); }
  else if (primary) { grad.addColorStop(0, hover ? '#f4c95e' : '#e8b34b'); grad.addColorStop(1, hover ? '#d99a2b' : '#c9851f'); }
  else if (danger) { grad.addColorStop(0, hover ? '#c94a4a' : '#a83a3a'); grad.addColorStop(1, '#7e2a2a'); }
  else { grad.addColorStop(0, hover ? '#4a4258' : '#3c3648'); grad.addColorStop(1, '#2e2a3a'); }
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = primary ? '#ffe1a0' : 'rgba(232,179,75,0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 1, {
    font: `700 ${fontSize}px ${SANS}`, align: 'center', baseline: 'middle',
    color: disabled ? '#8a8296' : primary ? '#2c1e08' : INK,
  });
  if (!disabled) ui.buttons.push({ id, x, y, w, h });
}

// ---- Terrain ---------------------------------------------------------------

function drawTree(ctx, cx, cy, s, snowy, seed) {
  ctx.fillStyle = '#5a4030';
  ctx.fillRect(cx - 2.5 * s, cy + 8 * s, 5 * s, 9 * s);
  const greens = snowy ? ['#2e5a4a', '#386a56', '#427a62'] : ['#2f6b3a', '#3a7d46', '#478f52'];
  for (let i = 0; i < 3; i++) {
    const w = (26 - i * 6) * s, top = cy - (22 - i * 9) * s, bot = cy + (12 - i * 8) * s;
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, bot); ctx.lineTo(cx + (seed - 0.5) * 3 * s, top); ctx.lineTo(cx + w / 2, bot);
    ctx.closePath(); ctx.fillStyle = greens[i]; ctx.fill();
    if (snowy) {
      ctx.beginPath();
      ctx.moveTo(cx - w / 4, (top + bot) / 2); ctx.lineTo(cx, top); ctx.lineTo(cx + w / 4, (top + bot) / 2);
      ctx.closePath(); ctx.fillStyle = 'rgba(240,248,255,0.9)'; ctx.fill();
    }
  }
}

function drawTile(ctx, state, x, y, time) {
  const theme = THEMES[state.mission.theme];
  const ch = state.map[y][x];
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const checker = (x + y) % 2 === 0;
  let base = checker ? theme.grassA : theme.grassB;
  if (ch === 'W' || ch === 'B') base = theme.water;
  if (ch === 'S' || ch === 'C') base = theme.sand;
  if (ch === 'N' || ch === 'P') base = checker ? theme.snow : '#dfe9f2';
  if (ch === 'R') base = theme.road;
  if (ch === 'M') base = state.mission.theme === 'dusk' ? '#b98a5e' : '#7d8a99';
  if (ch === 'T' || ch === 'K') base = '#9a8f7d';
  if (ch === 'V') base = checker ? theme.grassA : theme.grassB;
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  // Deterministic speckle so ground never looks flat.
  for (let i = 0; i < 7; i++) {
    const sx = px + 6 + hash2(x, y, i) * (TILE - 12);
    const sy = py + 6 + hash2(y, x, i + 20) * (TILE - 12);
    ctx.fillStyle = hash2(x, y, i + 40) > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)';
    ctx.beginPath(); ctx.ellipse(sx, sy, 3.5, 1.8, hash2(x, y, i) * 3, 0, Math.PI * 2); ctx.fill();
  }
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (ch === 'F' || ch === 'P') {
    drawTree(ctx, px + 20, py + 30, 0.95, ch === 'P', hash2(x, y, 3));
    drawTree(ctx, px + 50, py + 44, 1.15, ch === 'P', hash2(x, y, 4));
    drawTree(ctx, px + 34, py + 18, 0.7, ch === 'P', hash2(x, y, 5));
  } else if (ch === 'H') {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 12, 27, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = state.mission.theme === 'dusk' ? '#c49a62' : state.mission.theme === 'frost' ? '#e6eef6' : '#6da35c';
    ctx.beginPath(); ctx.ellipse(cx, cy + 4, 26, 15, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 14, cy + 2); ctx.lineTo(cx - 4, cy - 8); ctx.lineTo(cx + 5, cy + 1); ctx.stroke();
  } else if (ch === 'M') {
    ctx.beginPath();
    ctx.moveTo(px + 4, py + TILE - 6); ctx.lineTo(cx - 6, py + 8); ctx.lineTo(cx + 14, py + 34);
    ctx.lineTo(px + TILE - 4, py + TILE - 6); ctx.closePath();
    ctx.fillStyle = state.mission.theme === 'dusk' ? '#a87a52' : '#66788c'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 6, py + 8); ctx.lineTo(cx + 14, py + 34); ctx.lineTo(cx + 2, py + TILE - 6); ctx.lineTo(cx - 14, py + 36);
    ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 13, py + 22); ctx.lineTo(cx - 6, py + 8); ctx.lineTo(cx + 2, py + 24); ctx.lineTo(cx - 4, py + 20);
    ctx.closePath(); ctx.fillStyle = '#f4f9ff'; ctx.fill();
  } else if (ch === 'W') {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 20 + Math.sin(time / 700 + x + i) * 2;
      const wx = px + 10 + ((hash2(x, y, i) * 20 + time / 90) % 26);
      ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(wx + 8, wy - 4, wx + 16, wy); ctx.stroke();
    }
  } else if (ch === 'B') {
    ctx.fillStyle = '#8a6544'; ctx.fillRect(px, py + 12, TILE, TILE - 24);
    ctx.fillStyle = '#a67c52';
    for (let i = 0; i < 6; i++) ctx.fillRect(px + 3 + i * 12, py + 14, 9, TILE - 28);
    ctx.fillStyle = '#6e4f33'; ctx.fillRect(px, py + 10, TILE, 5); ctx.fillRect(px, py + TILE - 15, TILE, 5);
  } else if (ch === 'R') {
    ctx.fillStyle = 'rgba(120,95,60,0.5)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 12 + hash2(x, y, i + 7) * 48, py + 12 + hash2(y, x, i + 9) * 48, 5, 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ch === 'C') {
    for (const [ox, oy, s] of [[-14, 6, 1], [14, 12, 0.75]]) {
      ctx.fillStyle = '#3f7d4a';
      rr(ctx, cx + ox - 5 * s, cy + oy - 20 * s, 10 * s, 30 * s, 5 * s); ctx.fill();
      rr(ctx, cx + ox - 14 * s, cy + oy - 12 * s, 7 * s, 14 * s, 3.5 * s); ctx.fill();
      rr(ctx, cx + ox + 7 * s, cy + oy - 16 * s, 7 * s, 16 * s, 3.5 * s); ctx.fill();
      ctx.fillStyle = '#e86a8a';
      ctx.beginPath(); ctx.arc(cx + ox, cy + oy - 21 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === 'S') {
    ctx.strokeStyle = 'rgba(150,110,55,0.55)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const dy = py + 24 + i * 24;
      ctx.beginPath(); ctx.moveTo(px + 8, dy); ctx.quadraticCurveTo(cx, dy - 11, px + TILE - 8, dy); ctx.stroke();
    }
  } else if (ch === 'V') {
    for (const [ox, oy, roof] of [[-15, 2, '#b3552f'], [15, 8, '#8a4a3a']]) {
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(cx + ox - 13, cy + oy - 4, 26, 18);
      ctx.beginPath(); ctx.moveTo(cx + ox - 16, cy + oy - 4); ctx.lineTo(cx + ox, cy + oy - 19); ctx.lineTo(cx + ox + 16, cy + oy - 4);
      ctx.closePath(); ctx.fillStyle = roof; ctx.fill();
      ctx.fillStyle = '#5a4030'; ctx.fillRect(cx + ox - 3.5, cy + oy + 3, 7, 11);
      ctx.fillStyle = '#ffd977'; ctx.fillRect(cx + ox + 5, cy + oy + 1, 5, 5);
    }
  } else if (ch === 'T' || ch === 'K') {
    const keep = ch === 'K';
    ctx.fillStyle = keep ? '#5c5a6e' : '#8d8474';
    ctx.fillRect(px + 8, py + 26, TILE - 16, TILE - 32);
    ctx.fillRect(px + 8, py + 18, 12, TILE - 24);
    ctx.fillRect(px + TILE - 20, py + 18, 12, TILE - 24);
    ctx.fillStyle = keep ? '#49475c' : '#776e5e';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 12 + i * 14, py + 20, 8, 8);
    ctx.fillStyle = '#3a2e22';
    ctx.beginPath(); ctx.arc(cx, py + TILE - 6, 9, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 9, py + TILE - 6, 18, 6);
    ctx.fillStyle = '#ffd977'; ctx.fillRect(px + 12, py + 30, 5, 7); ctx.fillRect(px + TILE - 17, py + 30, 5, 7);
    // Banner pole and flag.
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(cx, py + 26); ctx.lineTo(cx, py + 4); ctx.stroke();
    const wave = Math.sin(time / 260 + x) * 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, py + 4); ctx.lineTo(cx + 17, py + 8 + wave); ctx.lineTo(cx, py + 14);
    ctx.closePath(); ctx.fillStyle = keep ? '#c93a3a' : '#e8b34b'; ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,26,20,0.28)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---- Unit sprites ----------------------------------------------------------

function drawWeapon(ctx, kind, hx, hy, s, flip, time) {
  ctx.save(); ctx.translate(hx, hy); ctx.scale(flip * s, s);
  ctx.lineCap = 'round';
  if (kind === 'sword') {
    ctx.rotate(-0.5);
    ctx.fillStyle = '#dfe7ee'; ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(4, -26); ctx.lineTo(7, -30); ctx.lineTo(7, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a6a2f'; ctx.fillRect(-5, 0, 17, 4);
    ctx.fillStyle = '#5a4030'; ctx.fillRect(1, 4, 5, 8);
  } else if (kind === 'axe') {
    ctx.rotate(0.35);
    ctx.strokeStyle = '#6e4f33'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(2, -24); ctx.stroke();
    ctx.fillStyle = '#c7d2dc'; ctx.beginPath();
    ctx.moveTo(2, -26); ctx.quadraticCurveTo(20, -24, 18, -8); ctx.quadraticCurveTo(10, -13, 2, -12);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'lance') {
    ctx.rotate(0.5);
    ctx.strokeStyle = '#7a5a38'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(0, -30); ctx.stroke();
    ctx.fillStyle = '#e6edf4'; ctx.beginPath();
    ctx.moveTo(-4, -28); ctx.lineTo(0, -42); ctx.lineTo(4, -28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c93a3a'; ctx.beginPath();
    ctx.moveTo(0, -28); ctx.lineTo(12, -24); ctx.lineTo(0, -19); ctx.closePath(); ctx.fill();
  } else if (kind === 'bow') {
    ctx.strokeStyle = '#7a4a28'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.arc(2, -8, 21, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.4;
    const top = { x: 2 + Math.cos(-1.25) * 21, y: -8 + Math.sin(-1.25) * 21 };
    const bot = { x: 2 + Math.cos(1.25) * 21, y: -8 + Math.sin(1.25) * 21 };
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(bot.x, bot.y); ctx.stroke();
    ctx.strokeStyle = '#a67c52'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(24, -8); ctx.stroke();
    ctx.fillStyle = '#dfe7ee'; ctx.beginPath();
    ctx.moveTo(24, -11); ctx.lineTo(31, -8); ctx.lineTo(24, -5); ctx.closePath(); ctx.fill();
  } else if (kind === 'tome') {
    ctx.rotate(-0.15);
    ctx.fillStyle = '#5b3a8a'; rr(ctx, -3, -16, 19, 24, 3); ctx.fill();
    ctx.fillStyle = '#f2e8d0'; rr(ctx, 0, -13, 14, 18, 2); ctx.fill();
    const glow = 0.65 + Math.sin(time / 220) * 0.35;
    ctx.fillStyle = `rgba(255,150,60,${glow})`;
    ctx.beginPath(); ctx.arc(7, -4, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe1a0'; ctx.beginPath(); ctx.arc(7, -4, 2.2, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'staff') {
    ctx.strokeStyle = '#a67c52'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(2, -28); ctx.stroke();
    const glow = 0.7 + Math.sin(time / 300) * 0.3;
    ctx.fillStyle = `rgba(255,225,140,${glow})`;
    ctx.beginPath(); ctx.arc(2, -33, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(2, -33, 3.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawFigure(ctx, unit, cx, cy, s, time, { portrait = false } = {}) {
  const kind = CLASSES[unit.cls].kind;
  const bob = portrait ? 0 : Math.sin(time / 420 + unit.x * 1.7 + unit.y) * 1.6 * s;
  const flip = unit.side === 'enemy' ? -1 : 1;
  ctx.save(); ctx.translate(cx, cy + bob);
  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 26 * s - bob, (kind === 'horse' || kind === 'wolf' ? 30 : 19) * s, 6.5 * s, 0, 0, Math.PI * 2); ctx.fill();

  if (kind === 'wolf') {
    ctx.scale(flip * s, s);
    ctx.fillStyle = '#6a707c';
    ctx.beginPath(); ctx.ellipse(0, 8, 26, 13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7d8492';
    ctx.beginPath(); ctx.ellipse(24, -2, 13, 10, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(32, 2); ctx.lineTo(46, 6); ctx.lineTo(33, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#565c68';
    for (const [lx, ly] of [[-16, 18], [12, 18], [-8, 20], [19, 20]]) ctx.fillRect(lx, ly, 6, 12);
    ctx.beginPath(); ctx.moveTo(-24, 2); ctx.quadraticCurveTo(-40, -8, -36, 10); ctx.quadraticCurveTo(-28, 8, -22, 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#454a54';
    ctx.beginPath(); ctx.moveTo(16, -10); ctx.lineTo(20, -20); ctx.lineTo(25, -10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(27, -4, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(36 + i * 4, 7); ctx.lineTo(38 + i * 4, 12); ctx.lineTo(40 + i * 4, 7); ctx.fill(); }
    ctx.restore(); return;
  }

  if (kind === 'horse') {
    ctx.save(); ctx.scale(flip * s, s);
    ctx.fillStyle = '#8a5f3d';
    ctx.beginPath(); ctx.ellipse(0, 12, 29, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(18, 4); ctx.lineTo(34, -14); ctx.lineTo(44, -8); ctx.lineTo(30, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#744c2e';
    for (const [lx, ly] of [[-20, 20], [14, 20], [-12, 22], [21, 22]]) ctx.fillRect(lx, ly, 6.5, 13);
    ctx.fillStyle = '#4a3220';
    ctx.beginPath(); ctx.moveTo(16, 2); ctx.quadraticCurveTo(26, -16, 36, -16); ctx.quadraticCurveTo(28, -4, 24, 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-27, 4); ctx.quadraticCurveTo(-40, 14, -34, 28); ctx.quadraticCurveTo(-27, 18, -24, 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = unit.cloak; rr(ctx, -14, 0, 26, 14, 4); ctx.fill();
    ctx.fillStyle = '#2c1e12'; ctx.beginPath(); ctx.arc(38, -9, 2.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.translate(0, -16 * s);
  }

  // Cloak behind the body.
  ctx.fillStyle = unit.cloak;
  ctx.beginPath();
  ctx.moveTo(-13 * s, -8 * s);
  ctx.quadraticCurveTo(-19 * s, 14 * s, -14 * s, 27 * s);
  ctx.lineTo(14 * s, 27 * s);
  ctx.quadraticCurveTo(19 * s, 14 * s, 13 * s, -8 * s);
  ctx.closePath(); ctx.fill();
  // Legs and boots.
  ctx.fillStyle = '#3d3a44';
  ctx.fillRect(-10 * s, 14 * s, 8 * s, 13 * s);
  ctx.fillRect(3 * s, 14 * s, 8 * s, 13 * s);
  ctx.fillStyle = '#2c2118';
  ctx.fillRect(-11 * s, 25 * s, 10 * s, 4.5 * s);
  ctx.fillRect(2 * s, 25 * s, 10 * s, 4.5 * s);
  // Torso armour in the unit's colour.
  const torso = ctx.createLinearGradient(0, -14 * s, 0, 16 * s);
  torso.addColorStop(0, unit.color); torso.addColorStop(1, unit.cloak);
  ctx.fillStyle = torso;
  rr(ctx, -13 * s, -13 * s, 26 * s, 29 * s, 7 * s); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.6 * s; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  rr(ctx, -10 * s, -11 * s, 8 * s, 24 * s, 4 * s); ctx.fill();
  // Belt and emblem.
  ctx.fillStyle = '#4a3520'; ctx.fillRect(-13 * s, 8 * s, 26 * s, 5 * s);
  ctx.fillStyle = '#e8b34b'; ctx.fillRect(-3.5 * s, 8.5 * s, 7 * s, 4 * s);
  ctx.fillStyle = unit.side === 'player' ? '#ffe9b0' : '#ffb0a0';
  ctx.beginPath(); ctx.arc(0, -4 * s, 4.6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.arc(0, -4 * s, 2.2 * s, 0, Math.PI * 2); ctx.fill();
  // Shield arm for lord and knight.
  if (unit.cls === 'lord' || unit.cls === 'knight' || unit.cls === 'warlord') {
    ctx.save(); ctx.translate(-flip * 15 * s, 2 * s);
    ctx.fillStyle = unit.side === 'player' ? '#33506e' : '#4a2028';
    ctx.beginPath();
    ctx.moveTo(-8 * s, -13 * s); ctx.lineTo(8 * s, -13 * s); ctx.lineTo(8 * s, 4 * s);
    ctx.quadraticCurveTo(8 * s, 15 * s, 0, 19 * s);
    ctx.quadraticCurveTo(-8 * s, 15 * s, -8 * s, 4 * s);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 2 * s; ctx.stroke();
    ctx.fillStyle = '#e8b34b';
    ctx.beginPath(); ctx.arc(0, 0, 3.6 * s, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // Weapon arm.
  drawWeapon(ctx, kind, flip * 15 * s, -2 * s, s, flip, time);
  ctx.fillStyle = unit.skin;
  ctx.beginPath(); ctx.arc(flip * 15 * s, -2 * s, 4.4 * s, 0, Math.PI * 2); ctx.fill();
  // Head.
  ctx.fillStyle = unit.skin;
  ctx.beginPath(); ctx.arc(0, -23 * s, 10.5 * s, 0, Math.PI * 2); ctx.fill();
  // Eyes.
  ctx.fillStyle = '#241d18';
  ctx.beginPath(); ctx.arc(-3.6 * s + flip * 1.6 * s, -22.5 * s, 1.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(3.6 * s + flip * 1.6 * s, -22.5 * s, 1.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,30,0.8)'; ctx.lineWidth = 1.4 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(flip * 1.6 * s, -18.6 * s, 3 * s, 0.25, Math.PI - 0.25); ctx.stroke();
  // Hair / helmet / hood by class.
  if (unit.cls === 'knight' || unit.cls === 'lancer') {
    ctx.fillStyle = unit.cls === 'knight' ? '#b9c9d6' : '#565b7d';
    ctx.beginPath(); ctx.arc(0, -25 * s, 11.5 * s, Math.PI, 0); ctx.fill();
    ctx.fillRect(-11.5 * s, -26 * s, 23 * s, 4 * s);
    ctx.fillStyle = unit.cloak;
    ctx.beginPath(); ctx.moveTo(-3 * s, -36 * s); ctx.quadraticCurveTo(8 * s, -40 * s, 13 * s, -32 * s);
    ctx.quadraticCurveTo(5 * s, -33 * s, -3 * s, -31 * s); ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'mage' || unit.cls === 'cultist' || unit.cls === 'cleric') {
    ctx.fillStyle = unit.cloak;
    ctx.beginPath();
    ctx.moveTo(-12 * s, -16 * s);
    ctx.quadraticCurveTo(-13 * s, -36 * s, 0, -38 * s);
    ctx.quadraticCurveTo(13 * s, -36 * s, 12 * s, -16 * s);
    ctx.quadraticCurveTo(6 * s, -27 * s, 0, -27 * s);
    ctx.quadraticCurveTo(-6 * s, -27 * s, -12 * s, -16 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = unit.hair;
    ctx.beginPath(); ctx.arc(0, -29 * s, 7.5 * s, Math.PI, 0); ctx.fill();
  } else {
    ctx.fillStyle = unit.hair;
    ctx.beginPath(); ctx.arc(0, -26 * s, 10.8 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-10 * s, -27 * s); ctx.lineTo(-5 * s, -36 * s); ctx.lineTo(-1 * s, -28 * s);
    ctx.lineTo(4 * s, -37 * s); ctx.lineTo(7 * s, -28 * s); ctx.lineTo(11 * s, -33 * s); ctx.lineTo(10 * s, -25 * s);
    ctx.closePath(); ctx.fill();
    if (unit.cls === 'archer') { // long hair down one side
      ctx.fillRect(-12.5 * s, -26 * s, 5 * s, 20 * s);
    }
  }
  if (unit.boss) { // horned circlet
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.arc(0, -27 * s, 10.5 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#e8e0d0';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 10 * s, -30 * s); ctx.quadraticCurveTo(dir * 19 * s, -36 * s, dir * 18 * s, -46 * s);
      ctx.quadraticCurveTo(dir * 13 * s, -38 * s, dir * 8 * s, -35 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ff5a4d'; ctx.beginPath(); ctx.arc(0, -35 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
  }
  if (unit.lord) { // gold circlet
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 2.6 * s;
    ctx.beginPath(); ctx.arc(0, -27.5 * s, 10.3 * s, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.fillStyle = '#7fd0ff'; ctx.beginPath(); ctx.arc(0, -36.5 * s, 2.8 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawUnitOnBoard(ctx, state, unit, time) {
  const { cx, cy } = tileCenter(unit.x, unit.y);
  const px = cx + (unit.px || 0), py = cy + (unit.py || 0);
  const selected = state.selected === unit;
  // Team ring.
  ctx.beginPath(); ctx.ellipse(px, py + 25, 27, 9.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = unit.side === 'player' ? 'rgba(70,150,255,0.30)' : 'rgba(255,80,70,0.30)';
  ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? '#6ab0ff' : '#ff7a6a';
  ctx.lineWidth = selected ? 3.4 : 2; ctx.stroke();
  if (selected) {
    const pulse = 30 + Math.sin(time / 180) * 3;
    ctx.beginPath(); ctx.ellipse(px, py + 25, pulse, pulse * 0.36, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,225,140,0.9)'; ctx.lineWidth = 2.4; ctx.stroke();
  }
  const scale = unit.boss ? 1.14 : 0.98;
  drawFigure(ctx, unit, px, py - 4, scale, time);
  if (unit.flash > 0) {
    ctx.globalAlpha = Math.min(0.75, unit.flash);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(px, py - 6, 24, 34, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (unit.acted && unit.side === 'player' && state.phase === 'player') {
    ctx.fillStyle = 'rgba(30,30,40,0.42)';
    ctx.beginPath(); ctx.ellipse(px, py - 4, 25, 36, 0, 0, Math.PI * 2); ctx.fill();
    text(ctx, '✓', px + 19, py - 34, { font: `700 17px ${SANS}`, color: '#a8e6a0', align: 'center' });
  }
  // HP bar with numbers, boss gets a crown tag.
  hpBar(ctx, px - 24, py + 29, 48, unit, 8);
  text(ctx, `${unit.hp}`, px, py + 26.5, {
    font: `800 12px ${SANS}`, align: 'center',
    color: unit.hp <= unit.maxHp * 0.3 ? '#ffb0a0' : '#ffffff',
  });
  if (unit.boss) text(ctx, '♛', px, py - 52, { font: `700 19px ${SANS}`, color: '#ffd977', align: 'center' });
  if (unit.buffs?.guard) text(ctx, '🛡', px - 22, py - 32, { font: `13px ${SANS}`, align: 'center' });
  if (unit.buffs?.rally) text(ctx, '▲', px + 22, py - 32, { font: `700 13px ${SANS}`, color: '#ffd977', align: 'center' });
}

// ---- Sidebar pieces --------------------------------------------------------

function statChip(ctx, x, y, label, value) {
  text(ctx, label, x, y, { font: `700 10.5px ${SANS}`, color: DIM });
  text(ctx, String(value), x + 34, y, { font: `800 14px ${SANS}`, color: INK });
}

function drawUnitCard(ctx, state, unit, y) {
  const x = SIDE_X + 14, w = SIDE_W - 28;
  panel(ctx, x, y, w, 196, 'rgba(30,26,38,0.95)');
  // Portrait backdrop
  const grad = ctx.createLinearGradient(x, y, x, y + 120);
  grad.addColorStop(0, unit.side === 'player' ? '#2c4a6e' : '#5e2a2a');
  grad.addColorStop(1, '#1c1826');
  rr(ctx, x + 10, y + 10, 92, 108, 9); ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.stroke();
  drawFigure(ctx, unit, x + 56, y + 76, 1.28, 0, { portrait: true });
  const tx = x + 114;
  text(ctx, unit.name + (unit.boss ? ' ♛' : ''), tx, y + 32, { font: `700 23px ${SERIF}` });
  text(ctx, `${CLASSES[unit.cls].label} · Lv ${unit.level}${unit.lord ? ' · Banner lord' : ''}`, tx, y + 53, { font: `13px ${SANS}`, color: DIM });
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, tx, y + 76, { font: `800 15px ${SANS}`, color: unit.hp <= unit.maxHp * 0.3 ? '#ff9a8a' : '#a8e6a0' });
  hpBar(ctx, tx, y + 83, w - 128, unit, 10);
  if (unit.side === 'player') {
    text(ctx, `XP ${unit.xp} / 100`, tx, y + 110, { font: `11.5px ${SANS}`, color: DIM });
    rr(ctx, tx + 62, y + 102, w - 190, 6, 3); ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
    rr(ctx, tx + 62, y + 102, Math.max(0, (w - 190) * Math.min(1, unit.xp / 100)), 6, 3);
    ctx.fillStyle = '#8fd0ff'; ctx.fill();
  }
  const stats = [
    ['ATK', unit.atk + unit.mt], ['DEF', unit.def + (unit.buffs?.guard ? 6 : 0)],
    ['RES', unit.res], ['SPD', unit.spd], ['SKL', unit.skl], ['MOV', unit.mov],
    ['RNG', unit.rng[0] === unit.rng[1] ? unit.rng[0] : unit.rng[0] + '–' + unit.rng[1]],
    ['TERR', terrainAt(state, unit.x, unit.y).name],
  ];
  stats.forEach(([label, value], i) => {
    statChip(ctx, x + 16 + (i % 4) * 96, y + 140 + Math.floor(i / 4) * 24, label, value);
  });
  const ability = CLASSES[unit.cls].ability;
  const line = ability === '—'
    ? `Weapon: ${unit.weapon}`
    : `${unit.weapon} · ${ability}: ${CLASSES[unit.cls].abilityText}${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : ''}`;
  wrap(ctx, line, x + 16, y + 186, w - 32, 15, { font: `12px ${SANS}`, color: '#d8c9a3' });
  return y + 196;
}

function drawForecast(ctx, state, fc, y) {
  const x = SIDE_X + 14, w = SIDE_W - 28;
  panel(ctx, x, y, w, 92, 'rgba(62,32,32,0.95)');
  const a = fc.attacker, d = fc.defender;
  text(ctx, '⚔  COMBAT FORECAST', x + 16, y + 24, { font: `800 13px ${SANS}`, color: '#ffb0a0' });
  text(ctx, `${a.name}  →  ${d.name}`, x + w - 16, y + 24, { font: `700 14px ${SANS}`, align: 'right' });
  const atkLine = `${fc.atk.dmg} dmg${fc.atk.strikes > 1 ? ' ×2' : ''} · ${fc.atk.hit}% hit · ${fc.atk.crit}% crit`;
  text(ctx, atkLine, x + 16, y + 50, { font: `800 17px ${SANS}`, color: fc.lethal ? '#ffd977' : INK });
  if (fc.lethal) text(ctx, 'LETHAL!', x + w - 16, y + 50, { font: `800 15px ${SANS}`, color: '#ffd977', align: 'right' });
  const counterLine = fc.counter
    ? `Counter: ${fc.counter.dmg} dmg${fc.counter.strikes > 1 ? ' ×2' : ''} · ${fc.counter.hit}% hit`
    : 'No counterattack';
  text(ctx, counterLine, x + 16, y + 74, { font: `13.5px ${SANS}`, color: DIM });
  text(ctx, `${d.name} HP ${d.hp} → ${Math.max(0, d.hp - fc.atk.dmg * fc.atk.strikes)}`, x + w - 16, y + 74,
    { font: `700 13.5px ${SANS}`, align: 'right', color: '#ffb0a0' });
  return y + 92;
}

function drawTurnOrder(ctx, state, y) {
  const x = SIDE_X + 14, w = SIDE_W - 28;
  text(ctx, 'TURN ORDER', x + 2, y + 14, { font: `800 12px ${SANS}`, color: DIM });
  text(ctx, state.phase === 'player' ? 'Your company acts in any order' : 'Enemy phase…',
    x + w - 2, y + 14, { font: `12px ${SANS}`, color: DIM, align: 'right' });
  const order = living(state).sort((a, b) =>
    (a.side === b.side ? b.spd - a.spd : a.side === 'player' ? -1 : 1));
  const chipW = (w - 12) / 3;
  order.slice(0, 15).forEach((unit, i) => {
    const cx = x + (i % 3) * (chipW + 6);
    const cy = y + 22 + Math.floor(i / 3) * 26;
    const done = unit.side === 'player' ? unit.acted : state.phase !== 'enemy' || unit.acted;
    rr(ctx, cx, cy, chipW, 22, 6);
    ctx.fillStyle = state.selected === unit ? 'rgba(232,179,75,0.30)'
      : unit.side === 'player' ? 'rgba(70,130,220,0.20)' : 'rgba(220,80,70,0.18)';
    ctx.fill();
    ctx.strokeStyle = unit.side === 'player' ? 'rgba(106,176,255,0.6)' : 'rgba(255,122,106,0.55)';
    ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = unit.color;
    ctx.beginPath(); ctx.arc(cx + 11, cy + 11, 5.5, 0, Math.PI * 2); ctx.fill();
    const shortName = unit.name.length > 9 ? unit.name.slice(0, 8) + '…' : unit.name;
    text(ctx, shortName, cx + 20, cy + 15, {
      font: `700 11.5px ${SANS}`, color: done && state.phase === 'player' && unit.side === 'player' ? DIM : INK,
    });
    text(ctx, done && unit.side === 'player' && state.phase === 'player' ? '✓' : `${unit.hp}`,
      cx + chipW - 7, cy + 15, { font: `700 11px ${SANS}`, color: DIM, align: 'right' });
  });
  return y + 22 + Math.ceil(Math.min(15, order.length) / 3) * 26;
}

// ---- Whole scene -----------------------------------------------------------

export function drawScene(ctx, state, ui, time) {
  ui.buttons = [];
  const theme = THEMES[state.mission.theme];
  // Backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, theme.sky); bg.addColorStop(0.55, '#1a1622'); bg.addColorStop(1, '#120f18');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting embers / snow motes
  for (let i = 0; i < 42; i++) {
    const ex = (hash2(i, 7) * VIEW_W + time / (26 + i)) % VIEW_W;
    const ey = (hash2(i, 13) * VIEW_H + Math.sin(time / 900 + i) * 14 + VIEW_H) % VIEW_H;
    ctx.fillStyle = state.mission.theme === 'frost' ? 'rgba(220,238,255,0.5)' : 'rgba(255,170,90,0.45)';
    ctx.beginPath(); ctx.arc(ex, ey, 1.4 + hash2(i, 3) * 1.8, 0, Math.PI * 2); ctx.fill();
  }

  drawHeader(ctx, state, ui);
  drawBoard(ctx, state, ui, time);
  drawSidebar(ctx, state, ui, time);

  if (state.banner) drawBanner(ctx, state, time);
  if (state.menu) drawActionMenu(ctx, state, ui);
  if (state.screen === 'title') drawTitle(ctx, state, ui, time);
  if (state.screen === 'victory' || state.screen === 'defeat') drawEndScreen(ctx, state, ui, time);
  if (state.help) drawHelp(ctx, state, ui);
}

function drawHeader(ctx, state, ui) {
  panel(ctx, 16, 12, VIEW_W - 32, 66, 'rgba(20,17,26,0.94)');
  // Banner emblem
  ctx.save(); ctx.translate(48, 45);
  ctx.strokeStyle = '#8a6a2f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(0, 22); ctx.stroke();
  const wave = Math.sin(performance.now() / 300) * 2;
  ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(30, -16 + wave); ctx.lineTo(0, -6); ctx.closePath();
  ctx.fillStyle = '#b3352c'; ctx.fill();
  ctx.fillStyle = '#ffd977'; ctx.beginPath(); ctx.arc(9, -15, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  text(ctx, 'ASHEN BANNER', 92, 42, { font: `700 25px ${SERIF}`, color: '#f4e3b8' });
  text(ctx, state.mission.title + '  ·  ' + state.mission.place, 92, 64, { font: `13px ${SANS}`, color: DIM });

  const foes = living(state, 'enemy').length;
  const pills = [
    ['TURN', String(state.turn)],
    ['PHASE', state.phase === 'player' ? '⚑ Player' : '☠ Enemy'],
    ['FOES LEFT', String(foes)],
    ['GOLD', String(state.gold)],
  ];
  let px = 560;
  for (const [label, value] of pills) {
    rr(ctx, px, 24, 118, 42, 9);
    ctx.fillStyle = label === 'PHASE'
      ? (state.phase === 'player' ? 'rgba(51,96,160,0.55)' : 'rgba(150,50,45,0.55)')
      : 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.35)'; ctx.stroke();
    text(ctx, label, px + 59, 40, { font: `700 10px ${SANS}`, color: DIM, align: 'center' });
    text(ctx, value, px + 59, 60, { font: `800 17px ${SANS}`, align: 'center' });
    px += 128;
  }
  void ui;
}

function drawBoard(ctx, state, ui, time) {
  const bw = COLS * TILE, bh = ROWS * TILE;
  // Frame with a soft shadow
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, bw + 16, bh + 16, 14);
  ctx.fillStyle = '#241d16'; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 2; ctx.stroke();
  ctx.save();
  rr(ctx, BOARD_X, BOARD_Y, bw, bh, 8); ctx.clip();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, time);

  // Enemy threat range (toggle with R): every tile a foe can reach and strike.
  if (state.danger && state.dangerTiles) {
    for (const t of state.dangerTiles.values()) {
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      ctx.fillStyle = 'rgba(255,60,50,0.20)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(255,110,90,0.28)'; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px + 6, py + TILE - 6); ctx.lineTo(px + TILE - 6, py + 6);
      ctx.stroke();
    }
  }
  // Movement / attack highlights
  if (state.reachable) {
    for (const node of state.reachable.values()) {
      const px = BOARD_X + node.x * TILE, py = BOARD_Y + node.y * TILE;
      ctx.fillStyle = 'rgba(70,150,255,0.38)';
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(140,200,255,0.85)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
  }
  if (state.attackTiles) {
    for (const t of state.attackTiles) {
      const px = BOARD_X + t.x * TILE, py = BOARD_Y + t.y * TILE;
      const pulse = 0.34 + Math.sin(time / 200) * 0.1;
      ctx.fillStyle = state.mode === 'heal' ? `rgba(110,230,140,${pulse})` : `rgba(255,70,60,${pulse})`;
      ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = state.mode === 'heal' ? '#8affab' : '#ff8a7a'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      // Crosshair corners on targetable units
      const target = state.units.find(u => u.hp > 0 && u.x === t.x && u.y === t.y);
      if (target) {
        ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        const c = 13, inset = 6;
        for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
          const ox = px + (sx ? TILE - inset : inset), oy = py + (sy ? TILE - inset : inset);
          ctx.beginPath();
          ctx.moveTo(ox + dx * c, oy); ctx.lineTo(ox, oy); ctx.lineTo(ox, oy + dy * c);
          ctx.stroke();
        }
      }
    }
  }
  // Path preview to the hovered destination
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.strokeStyle = 'rgba(255,233,176,0.95)'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.setLineDash([1, 10]);
    ctx.beginPath();
    state.pathPreview.forEach((p, i) => {
      const { cx, cy } = tileCenter(p.x, p.y);
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke(); ctx.setLineDash([]);
    const last = state.pathPreview[state.pathPreview.length - 1];
    const { cx, cy } = tileCenter(last.x, last.y);
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();
  }
  // Hover / keyboard cursor
  const cursor = state.hover || state.cursor;
  if (cursor && state.screen === 'play') {
    const px = BOARD_X + cursor.x * TILE, py = BOARD_Y + cursor.y * TILE;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    const c = 16, inset = 3;
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      const ox = px + (sx ? TILE - inset : inset), oy = py + (sy ? TILE - inset : inset);
      ctx.beginPath(); ctx.moveTo(ox + dx * c, oy); ctx.lineTo(ox, oy); ctx.lineTo(ox, oy + dy * c); ctx.stroke();
    }
  }
  // Units, back row first
  const sorted = living(state).sort((a, b) => (a.y + (a.py || 0) / TILE) - (b.y + (b.py || 0) / TILE));
  for (const unit of sorted) drawUnitOnBoard(ctx, state, unit, time);
  // Particles and floating combat text
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    const rise = f.age * 42;
    ctx.globalAlpha = Math.max(0, 1 - f.age / f.life);
    ctx.font = `800 ${f.size || 21}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,12,8,0.85)';
    ctx.strokeText(f.text, f.x, f.y - rise);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - rise);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  ctx.restore();
  // Hint strip under the board
  text(ctx, state.hint || '', BOARD_X + 2, BOARD_Y + bh + 34, { font: `13.5px ${SANS}`, color: DIM });
  void ui;
}

function drawSidebar(ctx, state, ui, time) {
  panel(ctx, SIDE_X, BOARD_Y - 8, SIDE_W, ROWS * TILE + 16, 'rgba(20,17,26,0.94)');
  const x = SIDE_X + 14, w = SIDE_W - 28;
  let y = BOARD_Y + 4;
  // Objective
  rr(ctx, x, y, w, 54, 10);
  ctx.fillStyle = 'rgba(232,179,75,0.13)'; ctx.fill();
  ctx.strokeStyle = PANEL_EDGE; ctx.stroke();
  text(ctx, '★ OBJECTIVE', x + 14, y + 21, { font: `800 11.5px ${SANS}`, color: '#e8b34b' });
  text(ctx, state.mission.objective, x + 14, y + 43, { font: `700 18px ${SERIF}` });
  text(ctx, `Par ${state.mission.par} turns`, x + w - 14, y + 43, { font: `12.5px ${SANS}`, color: DIM, align: 'right' });
  y += 64;

  const focus = state.forecast?.defender || state.selected || state.hoverUnit;
  if (focus) y = drawUnitCard(ctx, state, focus, y) + 8;
  else {
    panel(ctx, x, y, w, 120, 'rgba(30,26,38,0.95)');
    text(ctx, 'Your company awaits orders.', x + 16, y + 30, { font: `700 17px ${SERIF}` });
    wrap(ctx, 'Click a blue-ringed hero to see where they can move (blue) and strike (red). Hover a foe for a combat forecast, then click to attack. End the turn when everyone has acted.',
      x + 16, y + 54, w - 32, 18, { font: `13px ${SANS}`, color: DIM });
    y += 128;
  }
  if (state.forecast) y = drawForecast(ctx, state, state.forecast, y) + 8;

  y = drawTurnOrder(ctx, state, y) + 6;

  // Battle log, only when the forecast panel leaves room for it.
  const by = BOARD_Y + ROWS * TILE - 52;
  if (y + 76 < by) {
    const logY = y + 8;
    text(ctx, 'BATTLE LOG', x + 2, logY + 4, { font: `800 11.5px ${SANS}`, color: DIM });
    state.log.slice(-3).forEach((line, i) => {
      text(ctx, '· ' + line, x + 2, logY + 24 + i * 18, { font: `12.5px ${SANS}`, color: i === 2 ? INK : DIM });
    });
  }
  // Buttons row: end turn, enemy threat-range toggle, help, sound.
  const canEnd = state.screen === 'play' && state.phase === 'player' && !state.busy;
  button(ctx, ui, 'end-turn', x, by, 152, 44, '⚑ End Turn (E)', { primary: true, disabled: !canEnd, fontSize: 15 });
  button(ctx, ui, 'danger', x + 160, by, 104, 44, state.danger ? '⚠ Threat ON' : '⚠ Threat (R)',
    { danger: !!state.danger, fontSize: 13.5 });
  button(ctx, ui, 'help', x + 272, by, 62, 44, '? Help', { fontSize: 13.5 });
  button(ctx, ui, 'sound', x + 342, by, 50, 44, state.muted ? '🔇' : '🔊', { fontSize: 16 });
  void time;
}

function drawBanner(ctx, state, time) {
  const age = (time - state.banner.at) / 1000;
  const alpha = state.shot ? 1
    : age < 0.18 ? age / 0.18 : age > 1.25 ? Math.max(0, 1 - (age - 1.25) / 0.35) : 1;
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha = alpha;
  const cy = BOARD_Y + (ROWS * TILE) / 2;
  const grad = ctx.createLinearGradient(0, cy - 52, 0, cy + 52);
  grad.addColorStop(0, 'rgba(16,12,20,0)');
  grad.addColorStop(0.5, state.banner.enemy ? 'rgba(90,24,24,0.92)' : 'rgba(28,52,92,0.92)');
  grad.addColorStop(1, 'rgba(16,12,20,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, cy - 52, BOARD_X + COLS * TILE + 16, 104);
  ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(60, cy - 34); ctx.lineTo(BOARD_X + COLS * TILE - 36, cy - 34); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(60, cy + 34); ctx.lineTo(BOARD_X + COLS * TILE - 36, cy + 34); ctx.stroke();
  text(ctx, state.banner.text, (BOARD_X + COLS * TILE) / 2, cy + 13, {
    font: `700 40px ${SERIF}`, align: 'center', color: '#f7ead0',
  });
  ctx.restore();
}

function drawActionMenu(ctx, state, ui) {
  const menu = state.menu;
  const w = 196, rowH = 40;
  const h = menu.items.length * rowH + 14;
  const x = Math.min(menu.x, SIDE_X - w - 18);
  const y = Math.max(BOARD_Y, Math.min(menu.y, BOARD_Y + ROWS * TILE - h));
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  panel(ctx, x, y, w, h, 'rgba(26,22,34,0.98)');
  ctx.restore();
  text(ctx, menu.title, x + 14, y + 24, { font: `800 12px ${SANS}`, color: DIM });
  menu.items.forEach((item, i) => {
    const iy = y + 32 + i * rowH;
    const id = 'menu:' + item.id;
    const hover = ui.hoverBtn === id && !item.disabled;
    rr(ctx, x + 7, iy, w - 14, rowH - 5, 8);
    ctx.fillStyle = item.disabled ? 'rgba(255,255,255,0.03)' : hover ? 'rgba(232,179,75,0.28)' : 'rgba(255,255,255,0.07)';
    ctx.fill();
    if (hover) { ctx.strokeStyle = PANEL_EDGE; ctx.stroke(); }
    text(ctx, item.icon + '  ' + item.label, x + 18, iy + 23, {
      font: `700 15px ${SANS}`, color: item.disabled ? '#7d7488' : INK,
    });
    if (item.note) text(ctx, item.note, x + w - 16, iy + 23, { font: `11.5px ${SANS}`, color: DIM, align: 'right' });
    if (!item.disabled) ui.buttons.push({ id, x: x + 7, y: iy, w: w - 14, h: rowH - 5 });
  });
}

// ---- Overlays --------------------------------------------------------------

function drawTitle(ctx, state, ui, time) {
  ctx.fillStyle = 'rgba(10,8,16,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 70, y = 96, w = 660, h = 540;
  panel(ctx, x, y, w, h, 'rgba(22,18,30,0.97)');
  text(ctx, 'ASHEN BANNER', x + w / 2, y + 74, { font: `700 58px ${SERIF}`, align: 'center', color: '#f4e3b8' });
  text(ctx, 'A turn-based tactics campaign in three chapters', x + w / 2, y + 104,
    { font: `italic 16px ${SERIF}`, align: 'center', color: DIM });
  ctx.strokeStyle = PANEL_EDGE; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 90, y + 122); ctx.lineTo(x + w - 90, y + 122); ctx.stroke();
  // Company portraits
  const heroes = state.units.filter(u => u.side === 'player');
  heroes.forEach((unit, i) => {
    const cx = x + 78 + i * 102;
    rr(ctx, cx - 44, y + 138, 88, 96, 10);
    ctx.fillStyle = 'rgba(70,130,220,0.16)'; ctx.fill();
    ctx.strokeStyle = 'rgba(106,176,255,0.5)'; ctx.stroke();
    drawFigure(ctx, unit, cx, y + 196, 1.05, time + i * 300);
    text(ctx, unit.name, cx, y + 252, { font: `700 13.5px ${SANS}`, align: 'center' });
    text(ctx, CLASSES[unit.cls].label, cx, y + 268, { font: `11px ${SANS}`, color: DIM, align: 'center' });
  });
  // Mission cards
  MISSIONS.forEach((mission, i) => {
    const my = y + 288 + i * 62;
    const chosen = state.missionIndex === i;
    const locked = i > state.unlocked;
    rr(ctx, x + 36, my, w - 72, 54, 10);
    ctx.fillStyle = chosen ? 'rgba(232,179,75,0.22)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = chosen ? '#e8b34b' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = chosen ? 2 : 1.2; ctx.stroke();
    text(ctx, (locked ? '🔒 ' : '') + mission.title, x + 56, my + 24, {
      font: `700 16.5px ${SERIF}`, color: locked ? '#8a8296' : INK,
    });
    text(ctx, mission.objective + '  ·  ' + mission.place, x + 56, my + 44, { font: `12.5px ${SANS}`, color: DIM });
    const stars = state.stars[i] || 0;
    text(ctx, '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars), x + w - 56, my + 34,
      { font: `17px ${SANS}`, color: '#e8b34b', align: 'right' });
    if (!locked) ui.buttons.push({ id: 'mission:' + i, x: x + 36, y: my, w: w - 72, h: 54 });
  });
  button(ctx, ui, 'start', x + w / 2 - 130, y + h - 62, 260, 48, '⚔  Begin Chapter', { primary: true, fontSize: 18 });
  // Right column: how to play
  const rx = 770, rw = 440;
  panel(ctx, rx, y, rw, h, 'rgba(22,18,30,0.97)');
  text(ctx, 'HOW TO PLAY', rx + 30, y + 48, { font: `800 15px ${SANS}`, color: '#e8b34b' });
  const lines = [
    ['🖱  Click a hero', 'Blue tiles are where they can move; red tiles are where they can strike. The dotted line previews the path.'],
    ['⚔  Forecast first', 'Hover a foe in range to see damage, hit and crit — and what the counterattack will cost you. Speed +4 strikes twice.'],
    ['🌲  Use the ground', 'Forests and forts grant DEF and avoid. Forts heal. Villages pay gold. Rivers force a bridge fight.'],
    ['✦  Class abilities', 'Rally, Shield Wall, Longshot, Fireball, Mend and Gallop — each hero brings one. Find it in the action menu after moving.'],
    ['⌨  Keys', 'Arrows move the cursor · Enter select · Tab next hero · E end turn · Esc cancel.'],
    ['♛  Beware', 'If Kael falls, the banner falls. Enemies hunt your healer and finish the wounded.'],
  ];
  let ly = y + 78;
  for (const [head, body] of lines) {
    text(ctx, head, rx + 30, ly, { font: `700 15px ${SANS}` });
    ly = wrap(ctx, body, rx + 30, ly + 20, rw - 60, 17, { font: `13px ${SANS}`, color: DIM }) + 12;
  }
  wrap(ctx, state.mission.intro, rx + 30, y + h - 86, rw - 60, 18, { font: `italic 13.5px ${SERIF}`, color: '#d8c9a3' });
}

function drawEndScreen(ctx, state, ui, time) {
  const victory = state.screen === 'victory';
  ctx.fillStyle = victory ? 'rgba(20,16,8,0.55)' : 'rgba(24,8,10,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 560, h = 470, x = (VIEW_W - w) / 2, y = 118;
  panel(ctx, x, y, w, h, 'rgba(24,20,30,0.98)');
  text(ctx, victory ? '★  VICTORY  ★' : '☠  DEFEAT  ☠', x + w / 2, y + 72,
    { font: `700 46px ${SERIF}`, align: 'center', color: victory ? '#ffd977' : '#ff9a8a' });
  text(ctx, victory ? state.mission.objective + ' — done.' : 'The banner falls… but the company can regroup.',
    x + w / 2, y + 104, { font: `italic 15.5px ${SERIF}`, align: 'center', color: DIM });
  if (victory) {
    const stars = state.lastStars || 1;
    for (let i = 0; i < 3; i++) {
      const sx = x + w / 2 + (i - 1) * 74;
      const pop = 1 + Math.max(0, Math.sin(time / 300 + i)) * 0.06;
      text(ctx, i < stars ? '★' : '☆', sx, y + 176, {
        font: `${Math.round(58 * pop)}px ${SANS}`, align: 'center',
        color: i < stars ? '#e8b34b' : '#5a5468',
      });
    }
  }
  const rows = [
    ['Turns taken', `${state.turn}  (par ${state.mission.par})`],
    ['Foes defeated', String(state.stats.kills)],
    ['Heroes standing', `${living(state, 'player').length} / 6`],
    ['Gold in the purse', String(state.gold)],
    ['Damage dealt', String(state.stats.dealt)],
  ];
  rows.forEach(([label, value], i) => {
    const ry = y + 216 + i * 34;
    text(ctx, label, x + 90, ry, { font: `14.5px ${SANS}`, color: DIM });
    text(ctx, value, x + w - 90, ry, { font: `800 16px ${SANS}`, align: 'right' });
    if (i < rows.length - 1) {
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath(); ctx.moveTo(x + 90, ry + 12); ctx.lineTo(x + w - 90, ry + 12); ctx.stroke();
    }
  });
  const by = y + h - 66;
  if (victory && state.missionIndex < MISSIONS.length - 1) {
    button(ctx, ui, 'next', x + 56, by, 208, 48, 'Next Chapter →', { primary: true, fontSize: 16 });
    button(ctx, ui, 'title', x + w - 264, by, 208, 48, 'Chapter Select');
  } else if (victory) {
    text(ctx, 'The war is over. The banner flies again. 🏆', x + w / 2, by - 14,
      { font: `700 16px ${SERIF}`, align: 'center', color: '#ffd977' });
    button(ctx, ui, 'title', x + w / 2 - 130, by, 260, 48, 'Chapter Select', { primary: true });
  } else {
    button(ctx, ui, 'retry', x + 56, by, 208, 48, '↻  Try Again', { primary: true, fontSize: 16 });
    button(ctx, ui, 'title', x + w - 264, by, 208, 48, 'Chapter Select');
  }
}

function drawHelp(ctx, state, ui) {
  ctx.fillStyle = 'rgba(8,6,14,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 720, h = 560, x = (VIEW_W - w) / 2, y = 76;
  panel(ctx, x, y, w, h, 'rgba(24,20,30,0.99)');
  text(ctx, 'FIELD MANUAL', x + w / 2, y + 52, { font: `700 32px ${SERIF}`, align: 'center', color: '#f4e3b8' });
  const sections = [
    ['Your phase', 'Each hero may move once and take one action: Attack, an Ability, Visit/Seize, or Wait. Click a hero, click a blue tile to move, then choose from the menu. Clicking a red-ringed foe directly also attacks.'],
    ['Combat', 'Damage = ATK + weapon − DEF (or RES vs magic) − terrain. Hit and crit are rolled per strike; a hero 4+ SPD faster strikes twice. Defenders counter if you stand inside their range — archers cannot counter up close.'],
    ['Terrain', 'Forest/pines +1 DEF +20 avoid · Hill +1/+10 · Fort +2/+15 and heals 20% · Keep +3/+15 · Village pays 150 gold once · Peaks and rivers are impassable.'],
    ['Abilities', 'Kael Rally (+3 ATK nearby) · Bram Shield Wall (+6 DEF) · Sylvi Longshot (range 3–4) · Mira Fireball (splash, 3-turn cooldown) · Noa Mend (heal) · Rook Gallop (move again). Rook also deals +3 damage after moving 4+ tiles (Charge).'],
    ['Growth', 'Heroes earn XP for fighting and healing; at 100 they level up with stat gains, and levels carry between chapters. Stars reward speed, survival and a full purse.'],
    ['Keys', 'Arrows/WASD cursor · Enter/Space select · Tab next unacted hero · R enemy threat range · E end turn · Esc cancel · M mute · H help.'],
  ];
  let ly = y + 92;
  for (const [head, body] of sections) {
    text(ctx, head, x + 42, ly, { font: `800 14.5px ${SANS}`, color: '#e8b34b' });
    ly = wrap(ctx, body, x + 42, ly + 21, w - 84, 18, { font: `13.5px ${SANS}`, color: INK }) + 14;
  }
  button(ctx, ui, 'close-help', x + w / 2 - 90, y + h - 58, 180, 42, 'Close', { primary: true });
  void state;
}

export { key as tileKey };
