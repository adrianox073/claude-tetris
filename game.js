'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const NUT = 8;

// Power-ups: piezas especiales de 1×1 que no se fijan al tablero, sino que
// activan su efecto en la celda donde caen. Aparecen cada POWERUP_EVERY líneas.
const BOMB = 9, RAY = 10, TINT = 11, GRAVITY = 12, FREEZE = 13;
const WILD = 14; // valor de celda de un bloque comodín (creado por Tinte)
const POWERUPS = [BOMB, RAY, TINT, GRAVITY, FREEZE];
const POWERUP_INFO = {
  [BOMB]:    { icon: '💣', name: 'BOMBA' },
  [RAY]:     { icon: '⚡', name: 'RAYO' },
  [TINT]:    { icon: '🎨', name: 'TINTE' },
  [GRAVITY]: { icon: '🌀', name: 'GRAVEDAD' },
  [FREEZE]:  { icon: '❄', name: 'CONGELAR' },
};
const POWERUP_EVERY = 5;      // líneas necesarias para ganar un power-up
const FREEZE_MS = 5000;       // duración de Congelar
const DESTROY_SCORE = 10;     // puntos por bloque destruido (× nivel)

// --- Skins -----------------------------------------------------------------
// Cada skin aporta su paleta (`colors`, indexada por valor de celda), los datos
// de la tuerca (`nut`) y `drawTile`, que pinta una casilla de lado `s` con la
// esquina en (px, py). `fill` puede ser un color o un degradado (comodín) y
// `type` es el valor de la celda. drawBlock() ya fija el alfa y hace
// save()/restore(), así que drawTile puede tocar el contexto con libertad.

// Textura de Pixel art: 7×7 píxeles de 4 px (L = luz, D = sombra).
const PIXEL = 4;
const PIXEL_TEXTURE = [
  'LLLLLL.',
  'L.....D',
  'L.L.D.D',
  'L..D..D',
  'L.D.L.D',
  'L.....D',
  '.DDDDDD',
];

function texturePath(mark) {
  const path = new Path2D();
  PIXEL_TEXTURE.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === mark) path.rect(c * PIXEL, r * PIXEL, PIXEL, PIXEL);
  }));
  return path;
}

const PIXEL_LIGHT = texturePath('L');
const PIXEL_DARK = texturePath('D');

function drawPixelTexture(context, px, py) {
  context.translate(px, py);
  context.fillStyle = 'rgba(255,255,255,0.4)';
  context.fill(PIXEL_LIGHT);
  context.fillStyle = 'rgba(0,0,0,0.3)';
  context.fill(PIXEL_DARK);
  context.translate(-px, -py);
}

const SKINS = {
  retro: {
    colors: [
      null,
      '#4dd0e1', // 1  I - cyan
      '#ffd54f', // 2  O - yellow
      '#ba68c8', // 3  T - purple
      '#81c784', // 4  S - green
      '#e57373', // 5  Z - red
      '#90caf9', // 6  J - pale blue
      '#ffb74d', // 7  L - orange
      '#b0bec5', // 8  N - tuerca (gris metálico)
      '#424242', // 9  power-up Bomba
      '#fff176', // 10 power-up Rayo
      '#f48fb1', // 11 power-up Tinte
      '#7e57c2', // 12 power-up Gravedad
      '#b3e5fc', // 13 power-up Congelar
      '#ffffff', // 14 comodín (se dibuja con degradado arcoíris)
    ],
    rainbow: ['#e57373', '#ffb74d', '#fff176', '#81c784', '#4dd0e1', '#ba68c8'],
    ghostAlpha: 0.2,
    nut: { light: '#eceff1', dark: '#607d8b', stroke: '#37474f', radius: 0 },
    drawTile(context, px, py, s, fill, type) {
      context.fillStyle = fill;
      context.fillRect(px, py, s, s);
      if (type < BOMB) { // brillo superior, solo en las piezas normales
        context.fillStyle = highlightColor;
        context.fillRect(px, py, s, 4);
      } else if (isPowerUp(type)) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 2;
        context.strokeRect(px + 1, py + 1, s - 2, s - 2);
      }
    },
  },

  neon: {
    colors: [
      null, '#00f0ff', '#fff200', '#d400ff', '#39ff14', '#ff1744', '#2979ff', '#ff9100',
      '#e0f7ff', '#ff5252', '#ffea00', '#ff4fd8', '#9d4dff', '#80e5ff', '#ffffff',
    ],
    rainbow: ['#ff1744', '#ff9100', '#fff200', '#39ff14', '#00f0ff', '#d400ff'],
    ghostAlpha: 0.35,
    nut: { light: '#16242a', dark: '#16242a', stroke: '#e0f7ff', radius: 0, glow: 12 },
    drawTile(context, px, py, s, fill, type) {
      // interior tenue y borde luminoso con halo
      const alpha = context.globalAlpha;
      context.globalAlpha = alpha * 0.25;
      context.fillStyle = fill;
      context.fillRect(px, py, s, s);
      context.globalAlpha = alpha;
      context.shadowColor = skin.colors[type];
      context.shadowBlur = 12;
      context.strokeStyle = fill;
      context.lineWidth = 2;
      context.strokeRect(px + 2, py + 2, s - 4, s - 4);
    },
  },

  pastel: {
    colors: [
      null, '#a8dfe8', '#fbe7a1', '#d5bdea', '#b9e3c0', '#f6b8b8', '#b8cdf5', '#fbd0a8',
      '#cfd4e2', '#a9a4b8', '#f7e58f', '#f7bfd8', '#bfb0ea', '#c5e8f7', '#ffffff',
    ],
    rainbow: ['#f6b8b8', '#fbd0a8', '#fbe7a1', '#b9e3c0', '#a8dfe8', '#d5bdea'],
    ghostAlpha: 0.35,
    nut: { light: '#eef0f7', dark: '#b4bbd0', stroke: '#a3abc4', radius: 10 },
    drawTile(context, px, py, s, fill) {
      context.fillStyle = fill;
      context.beginPath();
      context.roundRect(px, py, s, s, 8);
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.45)';
      context.beginPath();
      context.roundRect(px + 5, py + 4, s - 10, 5, 2.5);
      context.fill();
    },
  },

  pixel: {
    colors: [
      null, '#29adff', '#ffcc22', '#a04fb0', '#00b543', '#e8274f', '#4f6bd8', '#f58a1f',
      '#9aa0a8', '#3a3f55', '#f2d50f', '#ff77a8', '#7550a8', '#7fd4f5', '#ffffff',
    ],
    rainbow: ['#e8274f', '#f58a1f', '#ffcc22', '#00b543', '#29adff', '#a04fb0'],
    ghostAlpha: 0.3,
    nut: { light: '#9aa0a8', dark: '#9aa0a8', stroke: '#4a4f5c', radius: 0, texture: true },
    drawTile(context, px, py, s, fill) {
      context.fillStyle = fill;
      context.fillRect(px, py, s, s);
      drawPixelTexture(context, px, py);
    },
  },
};

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // N - tuerca (reto: hueco central)
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const pauseMenu = document.getElementById('pause-menu');
const pauseMain = document.getElementById('pause-main');
const pauseControls = document.getElementById('pause-controls');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const showControlsBtn = document.getElementById('show-controls-btn');
const hideControlsBtn = document.getElementById('hide-controls-btn');
const startLevelInput = document.getElementById('start-level');
const startLevelValue = document.getElementById('start-level-value');
const recordForm = document.getElementById('record-form');
const recordMessage = document.getElementById('record-message');
const playerNameInput = document.getElementById('player-name');
const recordsSection = document.getElementById('records');
const recordsList = document.getElementById('records-list');
const recordsEmpty = document.getElementById('records-empty');
const bestComboEl = document.getElementById('best-combo');
const maxLinesEl = document.getElementById('max-lines');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const themeToggle = document.getElementById('theme-toggle');
const skinButtons = document.querySelectorAll('#skin-picker button');
const THEME_KEY = 'theme';
const SKIN_KEY = 'skin';
let skin = SKINS.retro;
const RECORDS_KEY = 'records';
const MAX_RECORDS = 5;
const DEFAULT_NAME = 'Anónimo';
let gridColor = '#22222e';
let highlightColor = 'rgba(255,255,255,0.12)';

let board, parts, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let nextPowerAt, pendingPower, freezeLeft, flash;
let baseLevel; // nivel con el que empezó la partida en curso
// Teclas pulsadas con el juego bloqueado (menú o game over): se ignora su
// autorrepetición al volver hasta que se suelten.
const heldWhileBlocked = new Set();
let combo, bestCombo;     // piezas seguidas que borran líneas: racha actual y mejor de la partida
let records;              // { top: [{ name, score }], bestCombo, maxLines }
let currentRecord = null; // entrada de `records.top` de la partida recién terminada

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 8) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function randomPowerUp() {
  const type = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
  return { type, shape: [[type]], x: Math.floor(COLS / 2), y: 0 };
}

function isPowerUp(type) {
  return type >= BOMB && type <= FREEZE;
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c]) {
        board[current.y + r][current.x + c] = current.shape[r][c];
        // trozo de la tuerca (0–8) que ocupa esta celda, para dibujarla por partes
        parts[current.y + r][current.x + c] = r * 3 + c;
      }
}

// Una fila está completa si no tiene huecos, o si sus comodines bastan para
// cubrirlos (cada comodín rellena un hueco de su propia fila).
function rowComplete(row) {
  let empty = 0, wild = 0;
  for (const v of row) {
    if (v === 0) empty++;
    else if (v === WILD) wild++;
  }
  return empty <= wild;
}

function removeRow(r) {
  board.splice(r, 1);
  board.unshift(new Array(COLS).fill(0));
  parts.splice(r, 1);
  parts.unshift(new Array(COLS).fill(0));
}

function dropIntervalFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (rowComplete(board[r])) {
      removeRow(r);
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[Math.min(cleared, 4)] || 0) * level;
    level = baseLevel + Math.floor(lines / 10);
    dropInterval = dropIntervalFor(level);
    if (lines >= nextPowerAt) {
      pendingPower = true;
      nextPowerAt += POWERUP_EVERY;
    }
    updateHUD();
  }
  return cleared;
}

// --- Power-ups -------------------------------------------------------------

function clearCell(r, c) {
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS || !board[r][c]) return 0;
  board[r][c] = 0;
  parts[r][c] = 0;
  return 1;
}

function activatePowerUp(type, px, py) {
  let destroyed = 0;
  switch (type) {
    case BOMB: // destruye el área 3×3 centrada donde cae
      for (let r = py - 1; r <= py + 1; r++)
        for (let c = px - 1; c <= px + 1; c++)
          destroyed += clearCell(r, c);
      break;
    case RAY: // vacía la columna y elimina la fila (las de arriba bajan)
      for (let r = 0; r < ROWS; r++) destroyed += clearCell(r, px);
      if (py >= 0) {
        destroyed += board[py].filter(v => v).length;
        removeRow(py);
      }
      break;
    case TINT: { // el color más abundante del tablero se vuelve comodín
      const counts = new Array(WILD + 1).fill(0);
      for (const row of board) for (const v of row) if (v && v !== WILD) counts[v]++;
      let best = 0;
      for (let i = 1; i < counts.length; i++) if (counts[i] > counts[best]) best = i;
      if (best) {
        for (let r = 0; r < ROWS; r++)
          for (let c = 0; c < COLS; c++)
            if (board[r][c] === best) { board[r][c] = WILD; parts[r][c] = 0; }
      }
      break;
    }
    case GRAVITY: // cada columna cae hasta compactarse, sin huecos
      for (let c = 0; c < COLS; c++) {
        let write = ROWS - 1;
        for (let r = ROWS - 1; r >= 0; r--) {
          if (!board[r][c]) continue;
          if (write !== r) {
            board[write][c] = board[r][c];
            parts[write][c] = parts[r][c];
            board[r][c] = 0;
            parts[r][c] = 0;
          }
          write--;
        }
      }
      break;
    case FREEZE: // la caída automática se detiene durante FREEZE_MS
      freezeLeft = FREEZE_MS;
      break;
  }
  if (destroyed) score += destroyed * DESTROY_SCORE * level;
  flash = { text: `${POWERUP_INFO[type].icon} ${POWERUP_INFO[type].name}`, until: performance.now() + 1200 };
  updateHUD();
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  const powerUp = isPowerUp(current.type);
  if (powerUp) {
    activatePowerUp(current.type, current.x, current.y);
  } else {
    merge();
  }
  if (clearLines()) {
    combo++;
    bestCombo = Math.max(bestCombo, combo);
  } else if (!powerUp) { // un power-up que no borra líneas no corta la racha
    combo = 0;
  }
  spawn();
}

function spawn() {
  current = next;
  if (pendingPower) {
    pendingPower = false;
    next = randomPowerUp();
  } else {
    next = randomPiece();
  }
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

// Dibuja solo la porción de la tuerca (marco cuadrado 3×3 con hueco cuadrado en
// el centro) que cae en la celda (x, y). `part` (0–8) indica qué celda del 3×3
// es, para situar la tuerca completa.
function drawNutSlice(context, x, y, part, size) {
  const { light, dark, stroke, radius, glow = 0, texture } = skin.nut;
  const col = part % 3, row = Math.floor(part / 3);
  const cx = (x - col) * size + 1.5 * size;
  const cy = (y - row) * size + 1.5 * size;
  const R = 1.5 * size - 1;    // mitad del lado exterior (3 celdas)
  const hole = 0.5 * size + 1; // mitad del lado del hueco (celda central)

  // El recorte es la propia celda, ampliada en los lados exteriores de la
  // tuerca para que quepa el halo (si el skin lo tiene).
  const left = col === 0 ? glow : 0, right = col === 2 ? glow : 0;
  const top = row === 0 ? glow : 0, bottom = row === 2 ? glow : 0;
  context.beginPath();
  context.rect(x * size - left, y * size - top, size + left + right, size + top + bottom);
  context.clip();

  context.beginPath();
  if (radius) {
    context.roundRect(cx - R, cy - R, 2 * R, 2 * R, radius);
    context.roundRect(cx - hole, cy - hole, 2 * hole, 2 * hole, radius / 2);
  } else {
    context.rect(cx - R, cy - R, 2 * R, 2 * R);
    context.rect(cx - hole, cy - hole, 2 * hole, 2 * hole);
  }

  const grad = context.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  grad.addColorStop(0, light);
  grad.addColorStop(0.45, glow ? light : skin.colors[NUT]);
  grad.addColorStop(1, dark);
  context.fillStyle = grad;
  context.fill('evenodd');
  context.shadowColor = stroke;
  context.shadowBlur = glow;
  context.strokeStyle = stroke;
  context.lineWidth = 2;
  context.stroke();
  if (texture) drawPixelTexture(context, x * size + 1, y * size + 1);
}

function rainbowGradient(context, px, py, s) {
  const grad = context.createLinearGradient(px, py, px + s, py + s);
  skin.rainbow.forEach((col, i, arr) => grad.addColorStop(i / (arr.length - 1), col));
  return grad;
}

// Icono centrado en la casilla: ★ del comodín o emoji del power-up.
function drawIcon(context, text, font, px, py, s) {
  context.shadowBlur = 0;
  context.font = font;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.fillText(text, px + s / 2, py + s / 2 + 1);
}

// Texto centrado con sombra, legible en los dos temas.
function drawBanner(text, y) {
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.strokeText(text, canvas.width / 2, y);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, canvas.width / 2, y);
}

function drawBlock(context, x, y, type, size, alpha, part) {
  if (!type) return;
  const px = x * size + 1, py = y * size + 1, s = size - 2;
  context.save();
  context.globalAlpha = alpha ?? 1;
  if (type === NUT) {
    drawNutSlice(context, x, y, part ?? 0, size);
  } else {
    const fill = type === WILD ? rainbowGradient(context, px, py, s) : skin.colors[type];
    skin.drawTile(context, px, py, s, fill, type);
    if (type === WILD) {
      drawIcon(context, '★', `bold ${Math.round(size * 0.55)}px sans-serif`, px, py, s);
    } else if (isPowerUp(type)) {
      drawIcon(context, POWERUP_INFO[type].icon, `${Math.round(size * 0.6)}px sans-serif`, px, py, s);
    }
  }
  context.restore();
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK, 1, parts[r][c]);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, skin.ghostAlpha, r * 3 + c);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK, 1, r * 3 + c);

  // indicadores de power-ups
  if (freezeLeft > 0) drawBanner(`❄ ${(freezeLeft / 1000).toFixed(1)} s`, 24);
  if (flash && performance.now() < flash.until) drawBanner(flash.text, canvas.height / 2);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB, 1, r * 3 + c);
}

// --- Récords ---------------------------------------------------------------

function loadRecords() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(RECORDS_KEY)); } catch (e) { /* ignorar */ }
  const count = v => (Number.isFinite(v) && v > 0 ? v : 0);
  const top = Array.isArray(data?.top) ? data.top : [];
  return {
    top: top
      .filter(r => r && count(r.score))
      .map(r => ({ name: String(r.name || DEFAULT_NAME), score: r.score }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_RECORDS),
    bestCombo: count(data?.bestCombo),
    maxLines: count(data?.maxLines),
  };
}

function saveRecords() {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (e) { /* ignorar */ }
}

// Registra la partida terminada. La entrada se guarda ya, con un nombre
// provisional, para no perderla si se cierra la página sin pulsar Guardar.
function registerGame() {
  records.bestCombo = Math.max(records.bestCombo, bestCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  currentRecord = null;
  const better = records.top.filter(r => r.score >= score).length;
  if (score > 0 && better < MAX_RECORDS) {
    currentRecord = { name: playerNameInput.value.trim() || DEFAULT_NAME, score };
    records.top.splice(better, 0, currentRecord);
    records.top.length = Math.min(records.top.length, MAX_RECORDS);
    recordMessage.textContent = `¡Entras en el top ${MAX_RECORDS}! Puesto ${better + 1}`;
  }
  saveRecords();
}

// Pasa a la entrada actual el nombre escrito en el formulario, si está abierto.
function commitName() {
  if (!currentRecord || recordForm.classList.contains('hidden')) return;
  currentRecord.name = playerNameInput.value.trim() || DEFAULT_NAME;
  saveRecords();
}

function renderRecords() {
  recordsList.replaceChildren(...records.top.map((record, i) => {
    const li = document.createElement('li');
    const texts = { 'record-pos': `${i + 1}.`, 'record-name': record.name, 'record-score': record.score.toLocaleString() };
    for (const [className, text] of Object.entries(texts)) {
      const span = document.createElement('span');
      span.className = className;
      span.textContent = text;
      li.append(span);
    }
    if (record === currentRecord) {
      li.classList.add('current');
      li.setAttribute('aria-current', 'true');
    }
    return li;
  }));
  const hasTop = records.top.length > 0;
  recordsList.classList.toggle('hidden', !hasTop);
  recordsEmpty.classList.toggle('hidden', hasTop);
  bestComboEl.textContent = records.bestCombo;
  maxLinesEl.textContent = records.maxLines;
  resetRecordsBtn.classList.toggle('hidden', !hasTop && !records.bestCombo && !records.maxLines);
}

function resetRecords() {
  if (!confirm('¿Borrar todos los récords? No se puede deshacer.')) return;
  records = { top: [], bestCombo: 0, maxLines: 0 };
  currentRecord = null;
  saveRecords();
  recordForm.classList.add('hidden');
  renderRecords();
}

function showStartScreen() {
  gameOver = true; // sin partida en curso: bloquea las teclas del juego
  overlayTitle.textContent = '¿LISTO?';
  overlayScore.textContent = '';
  restartBtn.textContent = 'Jugar';
  renderRecords();
  recordsSection.classList.remove('hidden');
  overlay.classList.remove('hidden');
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  restartBtn.textContent = 'Reiniciar';
  registerGame();
  renderRecords();
  recordForm.classList.toggle('hidden', !currentRecord);
  recordsSection.classList.remove('hidden');
  overlay.classList.remove('hidden');
  if (currentRecord) {
    playerNameInput.focus();
    playerNameInput.select();
  }
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    closePauseMenu();
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    pauseMenu.classList.remove('hidden');
    showPauseControls(false);
    resumeBtn.focus();
  }
}

function closePauseMenu() {
  pauseMenu.classList.add('hidden');
  // que Space/Enter no vuelvan a activar un botón del menú ya cerrado
  if (pauseMenu.contains(document.activeElement)) document.activeElement.blur();
}

// Alterna entre las opciones del menú y la lista de controles.
function showPauseControls(show) {
  pauseMain.classList.toggle('hidden', show);
  pauseControls.classList.toggle('hidden', !show);
  (show ? hideControlsBtn : showControlsBtn).focus();
}

function handleMenuKey(e) {
  if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return;
  e.preventDefault();
  const view = pauseControls.classList.contains('hidden') ? pauseMain : pauseControls;
  const items = [...view.querySelectorAll('button, input')];
  const i = items.indexOf(document.activeElement);
  const step = e.code === 'ArrowDown' ? 1 : -1;
  items[i < 0 ? 0 : (i + step + items.length) % items.length].focus();
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  if (freezeLeft > 0) {
    // Congelar: no hay caída automática; el jugador aún puede mover y soltar.
    freezeLeft = Math.max(0, freezeLeft - dt);
    dropAccum = 0;
  } else {
    dropAccum += dt;
  }
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  if (gameOver) return; // lockPiece() puede haber terminado la partida
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  parts = createBoard();
  nextPowerAt = POWERUP_EVERY;
  pendingPower = false;
  freezeLeft = 0;
  flash = null;
  score = 0;
  combo = 0;
  bestCombo = 0;
  lines = 0;
  baseLevel = Number(startLevelInput.value);
  level = baseLevel;
  paused = false;
  gameOver = false;
  dropInterval = dropIntervalFor(level);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  closePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.repeat) return;
    if (e.code === 'Escape' && paused && !pauseControls.classList.contains('hidden')) {
      showPauseControls(false); // de los controles se vuelve al menú
    } else {
      togglePause();
    }
    return;
  }
  if (paused || gameOver) {
    heldWhileBlocked.add(e.code);
    if (paused) handleMenuKey(e);
    return;
  }
  if (e.repeat && heldWhileBlocked.has(e.code)) {
    e.preventDefault();
    return;
  }
  heldWhileBlocked.delete(e.code);
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

document.addEventListener('keyup', e => heldWhileBlocked.delete(e.code));

restartBtn.addEventListener('click', () => {
  commitName();
  restartBtn.blur(); // evita que Space/Enter vuelva a activar el botón
  init();
});
pauseRestartBtn.addEventListener('click', init);
resumeBtn.addEventListener('click', togglePause);
showControlsBtn.addEventListener('click', () => showPauseControls(true));
hideControlsBtn.addEventListener('click', () => showPauseControls(false));
startLevelInput.addEventListener('input', () => {
  startLevelValue.textContent = startLevelInput.value;
});

// La lista de controles del menú es una copia de la del panel lateral.
const menuControlsList = document.getElementById('controls-list').cloneNode(true);
menuControlsList.removeAttribute('id');
hideControlsBtn.before(menuControlsList);

recordForm.addEventListener('submit', e => {
  e.preventDefault();
  commitName();
  recordForm.classList.add('hidden');
  renderRecords();
  restartBtn.focus();
});

resetRecordsBtn.addEventListener('click', resetRecords);

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', String(theme === 'light'));
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignorar */ }
  refreshCanvas();
}

function applySkin(name) {
  skin = SKINS[name];
  document.documentElement.dataset.skin = name;
  skinButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.skin === name)));
  themeToggle.disabled = name === 'neon'; // Neon siempre va sobre fondo negro
  try { localStorage.setItem(SKIN_KEY, name); } catch (e) { /* ignorar */ }
  refreshCanvas();
}

// El canvas no lee CSS: copia los colores que dependen de tema/skin y redibuja
// (también con el juego en pausa).
function refreshCanvas() {
  const styles = getComputedStyle(document.documentElement);
  gridColor = styles.getPropertyValue('--grid').trim();
  highlightColor = styles.getPropertyValue('--block-highlight').trim();
  if (board && current && next) {
    draw();
    drawNext();
  } else { // pantalla de inicio: solo la rejilla
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();
  }
}

skinButtons.forEach(btn => btn.addEventListener('click', () => {
  applySkin(btn.dataset.skin);
  btn.blur(); // evita que Space/Enter vuelva a activar el botón
}));

themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Space/Enter vuelva a activar el botón
});

let savedSkin = null;
try { savedSkin = localStorage.getItem(SKIN_KEY); } catch (e) { /* ignorar */ }
applySkin(Object.hasOwn(SKINS, savedSkin) ? savedSkin : 'retro');

let savedTheme = null;
try { savedTheme = localStorage.getItem(THEME_KEY); } catch (e) { /* ignorar */ }
applyTheme(savedTheme === 'light' ? 'light' : 'dark');

records = loadRecords();
showStartScreen();
