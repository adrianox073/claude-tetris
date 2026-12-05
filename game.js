'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#b0bec5', // N - tuerca (gris metálico)
  '#424242', // 9  power-up Bomba
  '#fff176', // 10 power-up Rayo
  '#f48fb1', // 11 power-up Tinte
  '#7e57c2', // 12 power-up Gravedad
  '#b3e5fc', // 13 power-up Congelar
  '#ffffff', // 14 comodín (se dibuja con degradado arcoíris)
];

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
const themeToggle = document.getElementById('theme-toggle');
const THEME_KEY = 'theme';
let gridColor = '#22222e';
let highlightColor = 'rgba(255,255,255,0.12)';

let board, parts, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let nextPowerAt, pendingPower, freezeLeft, flash;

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
    level = levelForLines(lines);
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
      const counts = new Array(COLORS.length).fill(0);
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
  if (isPowerUp(current.type)) {
    activatePowerUp(current.type, current.x, current.y);
  } else {
    merge();
  }
  trackCombo(clearLines());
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
function drawNutSlice(context, x, y, part, size, alpha) {
  const cx = (x - (part % 3)) * size + 1.5 * size;
  const cy = (y - Math.floor(part / 3)) * size + 1.5 * size;
  const R = 1.5 * size - 1;    // mitad del lado exterior (3 celdas)
  const hole = 0.5 * size + 1; // mitad del lado del hueco (celda central)
  context.save();
  context.globalAlpha = alpha ?? 1;
  context.beginPath();
  context.rect(x * size, y * size, size, size);
  context.clip();

  context.beginPath();
  context.rect(cx - R, cy - R, 2 * R, 2 * R);
  context.rect(cx - hole, cy - hole, 2 * hole, 2 * hole);

  const grad = context.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  grad.addColorStop(0, '#eceff1');
  grad.addColorStop(0.45, skinColor(NUT));
  grad.addColorStop(1, '#607d8b');
  context.fillStyle = grad;
  context.fill('evenodd');
  context.strokeStyle = '#37474f';
  context.lineWidth = 2;
  context.stroke();
  context.restore();
}

function drawWild(context, x, y, size, alpha) {
  const px = x * size + 1, py = y * size + 1, s = size - 2;
  const grad = context.createLinearGradient(px, py, px + s, py + s);
  ['#e57373', '#ffb74d', '#fff176', '#81c784', '#4dd0e1', '#ba68c8'].forEach((col, i, arr) =>
    grad.addColorStop(i / (arr.length - 1), col));
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = grad;
  context.fillRect(px, py, s, s);
  context.fillStyle = '#ffffff';
  context.font = `bold ${Math.round(size * 0.55)}px sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('★', px + s / 2, py + s / 2 + 1);
  context.globalAlpha = 1;
}

function drawPowerUp(context, x, y, type, size, alpha) {
  const px = x * size + 1, py = y * size + 1, s = size - 2;
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = skinColor(type);
  context.fillRect(px, py, s, s);
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2;
  context.strokeRect(px + 1, py + 1, s - 2, s - 2);
  context.font = `${Math.round(size * 0.6)}px sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.fillText(POWERUP_INFO[type].icon, px + s / 2, py + s / 2 + 1);
  context.globalAlpha = 1;
}

// --- Skins -----------------------------------------------------------------
// Cada skin es { name, colors?, drawCell, background?, grid?, glow? }:
//   colors     paleta propia indexada como COLORS; los huecos usan COLORS.
//   drawCell   (context, x, y, color, size) dibuja una celda normal (1–7). El
//              globalAlpha ya viene puesto y drawBlock hace save()/restore().
//   background color de fondo del canvas; si falta, se ve el del tema (CSS).
//   grid       color de la rejilla; si falta, se usa el del tema.
//   glow       shadowBlur (× tamaño de celda) para todas las celdas.
// La tuerca, el comodín y los power-ups se dibujan con su propia función, pero
// toman el color de la skin (skinColor) y su glow.

const SKIN_KEY = 'skin';

function roundedRectPath(context, px, py, w, h, r) {
  context.beginPath();
  if (context.roundRect) { context.roundRect(px, py, w, h, r); return; }
  context.moveTo(px + r, py);
  context.arcTo(px + w, py, px + w, py + h, r);
  context.arcTo(px + w, py + h, px, py + h, r);
  context.arcTo(px, py + h, px, py, r);
  context.arcTo(px, py, px + w, py, r);
  context.closePath();
}

const SKINS = {
  retro: {
    name: 'Retro',
    drawCell(context, x, y, color, size) {
      context.fillStyle = color;
      context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
      context.fillStyle = highlightColor;
      context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
    },
  },
  neon: {
    name: 'Neon',
    background: '#000000',
    grid: '#12122a',
    glow: 0.5,
    colors: [null, '#00f0ff', '#fff200', '#d400ff', '#39ff14', '#ff073a',
      '#2979ff', '#ff9100', '#c0d0ff'],
    drawCell(context, x, y, color, size) {
      const px = x * size + 3, py = y * size + 3, s = size - 6;
      const a = context.globalAlpha;
      context.globalAlpha = a * 0.25;
      context.fillStyle = color;
      context.fillRect(px, py, s, s);
      context.globalAlpha = a;
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(px, py, s, s);
    },
  },
  pastel: {
    name: 'Pastel',
    colors: [null, '#a8e6f0', '#fdf1a8', '#d9b8f0', '#b8e6c1', '#f7b8c0',
      '#b8d0f5', '#fcd5a8', '#d5dbe0', null, null, '#f9c6dc', '#c9b8ec', '#d7f0fb'],
    drawCell(context, x, y, color, size) {
      const px = x * size + 2, py = y * size + 2, s = size - 4;
      roundedRectPath(context, px, py, s, s, size * 0.25);
      context.fillStyle = color;
      context.fill();
      context.strokeStyle = 'rgba(255,255,255,0.7)';
      context.lineWidth = 1.5;
      context.stroke();
    },
  },
  pixel: {
    name: 'Pixel art',
    colors: [null, '#00b8d8', '#f8d800', '#a000d0', '#00b800', '#e00000',
      '#0058f8', '#f87800', '#a8a8a8'],
    drawCell(context, x, y, color, size) {
      const px = x * size, py = y * size;
      const p = size / 6; // "píxel" de la textura: rejilla 6×6 por bloque
      context.fillStyle = color;
      context.fillRect(px, py, size, size);
      for (let i = 0; i < 6; i++) {
        for (let j = 0; j < 6; j++) {
          let shade = null;
          if (i === 0 || j === 0) shade = 'rgba(255,255,255,0.45)';      // luz arriba/izq.
          else if (i === 5 || j === 5) shade = 'rgba(0,0,0,0.45)';       // sombra abajo/der.
          else if (i === 1 && j === 1) shade = 'rgba(255,255,255,0.8)';  // brillo
          else if ((i + j) % 3 === 0) shade = 'rgba(0,0,0,0.12)';        // trama
          if (shade) {
            context.fillStyle = shade;
            context.fillRect(px + j * p, py + i * p, p, p);
          }
        }
      }
    },
  },
};

let activeSkin = SKINS.retro;

function skinColor(index) {
  return (activeSkin.colors && activeSkin.colors[index]) || COLORS[index];
}

// Limpia el canvas y, si la skin lo pide, pinta su fondo (Neon fuerza el negro
// en ambos temas; las demás dejan ver el fondo CSS del tema).
function paintBackground(context, cnv) {
  context.clearRect(0, 0, cnv.width, cnv.height);
  if (activeSkin.background) {
    context.fillStyle = activeSkin.background;
    context.fillRect(0, 0, cnv.width, cnv.height);
  }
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

function drawBlock(context, x, y, colorIndex, size, alpha, part) {
  if (!colorIndex) return;
  const skin = activeSkin;
  // save/restore: la skin puede tocar shadowBlur, globalAlpha, clip, etc.
  context.save();
  if (skin.glow) { // halo (Neon) también para tuerca, comodín y power-ups
    context.shadowColor = skinColor(colorIndex);
    context.shadowBlur = skin.glow * size;
  }
  if (colorIndex === NUT) drawNutSlice(context, x, y, part ?? 0, size, alpha);
  else if (colorIndex === WILD) drawWild(context, x, y, size, alpha);
  else if (isPowerUp(colorIndex)) drawPowerUp(context, x, y, colorIndex, size, alpha);
  else {
    context.globalAlpha = alpha ?? 1;
    skin.drawCell(context, x, y, skinColor(colorIndex), size);
  }
  context.restore();
}

function drawGrid() {
  ctx.strokeStyle = activeSkin.grid || gridColor;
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
  paintBackground(ctx, canvas);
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
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2, r * 3 + c);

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
  paintBackground(nextCtx, nextCanvas);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB, 1, r * 3 + c);
}

function endGame() {
  if (gameOver) return; // evita reabrir el game over (y borrar el nombre escrito)
  gameOver = true;
  cancelAnimationFrame(animId);
  showGameOverScreen(); // ver sección Records
}

function togglePause() {
  if (gameOver) return;
  if (paused) closePauseMenu();
  else openPauseMenu();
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
  // lockPiece() puede haber terminado la partida (endGame cancela animId):
  // no volver a programar el bucle o seguirían cayendo piezas tras el game over.
  if (gameOver) return;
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
  lines = 0;
  gameStartLevel = startLevel;
  level = gameStartLevel;
  paused = false;
  gameOver = false;
  dropInterval = dropIntervalFor(level);
  dropAccum = 0;
  combo = 0;
  maxCombo = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  pauseMenu.classList.add('hidden');
  hideRecordsScreen();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (isTypingTarget(e.target) || !current) return; // escribiendo un nombre o en la pantalla de inicio
  if (e.code === 'KeyP' || e.code === 'Escape') {
    // Esc sobre un selector (nivel inicial o skin) solo cierra su desplegable; Ctrl+P es imprimir
    const fromSelect = e.code === 'Escape' && e.target.tagName === 'SELECT';
    if (!e.repeat && !fromSelect && !e.ctrlKey && !e.metaKey && !e.altKey) togglePause();
    return;
  }
  if (e.target.closest && e.target.closest('select')) return; // no robar teclas a los selectores
  if (paused || gameOver || inputLocked()) return;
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


// --- Menú de pausa ---------------------------------------------------------
// Overlay propio (#pause-menu), separado del de game over. Mientras está
// abierto `paused` es true y el keydown ignora el input del juego; al cerrarlo
// se bloquea el input INPUT_LOCK_MS para evitar movimientos accidentales.

const pauseMenu = document.getElementById('pause-menu');
const pauseResumeBtn = document.getElementById('pause-resume');
const pauseRestartBtn = document.getElementById('pause-restart');
const pauseControlsBtn = document.getElementById('pause-controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelSelect = document.getElementById('start-level');
const START_LEVEL_KEY = 'startLevel';
const MAX_START_LEVEL = 10;
const INPUT_LOCK_MS = 150;

let startLevel = 1;      // nivel elegido en el menú (se aplica en la próxima partida)
let gameStartLevel = 1;  // nivel con el que empezó la partida en curso
let inputLockedUntil = 0;

function dropIntervalFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

// El nivel sube cada 10 líneas a partir del nivel inicial de la partida.
function levelForLines(n) {
  return gameStartLevel + Math.floor(n / 10);
}

function inputLocked() {
  return performance.now() < inputLockedUntil;
}

function lockInput() {
  inputLockedUntil = performance.now() + INPUT_LOCK_MS;
}

let pausedAt = 0;

function openPauseMenu() {
  paused = true;
  pausedAt = performance.now();
  cancelAnimationFrame(animId);
  pauseMenu.classList.remove('hidden');
}

function closePauseMenu() {
  paused = false;
  // el aviso de power-up usa una hora absoluta: no debe caducar durante la pausa
  if (flash) flash.until += performance.now() - pausedAt;
  pauseMenu.classList.add('hidden');
  setControlsOpen(false);
  // si el foco quedó en el selector o un botón, las flechas/Espacio lo usarían
  if (pauseMenu.contains(document.activeElement)) document.activeElement.blur();
  lockInput();
  lastTime = performance.now();
  cancelAnimationFrame(animId);
  loop(lastTime);
}

function setControlsOpen(open) {
  pauseControls.classList.toggle('hidden', !open);
  pauseControlsBtn.setAttribute('aria-expanded', String(open));
  pauseControlsBtn.textContent = open ? 'Ocultar controles' : 'Ver controles';
}

// La lista de teclas se copia del panel lateral para no duplicarla en el HTML.
pauseControls.appendChild(document.querySelector('.panel .controls ul').cloneNode(true));

for (let i = 1; i <= MAX_START_LEVEL; i++) {
  const opt = document.createElement('option');
  opt.value = String(i);
  opt.textContent = String(i);
  startLevelSelect.appendChild(opt);
}

try {
  const saved = parseInt(localStorage.getItem(START_LEVEL_KEY), 10);
  if (saved >= 1 && saved <= MAX_START_LEVEL) startLevel = saved;
} catch (e) { /* ignorar */ }
startLevelSelect.value = String(startLevel);

pauseResumeBtn.addEventListener('click', () => {
  pauseResumeBtn.blur();
  closePauseMenu();
});

pauseRestartBtn.addEventListener('click', () => {
  pauseRestartBtn.blur();
  setControlsOpen(false);
  init();
  lockInput();
});

pauseControlsBtn.addEventListener('click', () => {
  setControlsOpen(pauseControls.classList.contains('hidden'));
  pauseControlsBtn.blur();
});

startLevelSelect.addEventListener('change', () => {
  startLevel = parseInt(startLevelSelect.value, 10) || 1;
  try { localStorage.setItem(START_LEVEL_KEY, String(startLevel)); } catch (e) { /* ignorar */ }
  startLevelSelect.blur(); // evita que las flechas cambien el nivel al reanudar
});

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute('aria-checked', String(theme === 'light'));
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignorar */ }
  const styles = getComputedStyle(document.documentElement);
  gridColor = styles.getPropertyValue('--grid').trim();
  highlightColor = styles.getPropertyValue('--block-highlight').trim();
  if (board && current && next) {
    draw();
    drawNext();
  }
}

themeToggle.addEventListener('click', () => {
  applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  themeToggle.blur(); // evita que Space/Enter vuelva a activar el botón
});

let savedTheme = null;
try { savedTheme = localStorage.getItem(THEME_KEY); } catch (e) { /* ignorar */ }
applyTheme(savedTheme === 'light' ? 'light' : 'dark');

// --- Skins: selector y persistencia ----------------------------------------
const skinSelect = document.getElementById('skin-select');

function applySkin(id) {
  if (!Object.prototype.hasOwnProperty.call(SKINS, id)) id = 'retro';
  activeSkin = SKINS[id];
  skinSelect.value = id;
  try { localStorage.setItem(SKIN_KEY, id); } catch (e) { /* ignorar */ }
  if (board && current && next) {
    draw();
    drawNext();
  }
}

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  skinSelect.blur(); // devuelve las flechas y Espacio al juego
});

// Si se cierra el selector sin cambiar de skin, Escape o Enter también
// devuelven el foco al juego (el keydown global ignora las teclas del select).
skinSelect.addEventListener('keydown', e => {
  if (e.key === 'Escape' || e.key === 'Enter') skinSelect.blur();
});

let savedSkin = null;
try { savedSkin = localStorage.getItem(SKIN_KEY); } catch (e) { /* ignorar */ }
applySkin(savedSkin);


// --- Records ---------------------------------------------------------------
// Top 5 local en localStorage + estadísticas históricas (mejor combo, máximo de
// líneas). El overlay #records-overlay hace de pantalla de inicio y de game over.

const RECORDS_KEY = 'tetris-records'; // [{ name, score, lines, level, date }]
const STATS_KEY = 'tetris-stats';     // { bestCombo, maxLines }
const RECORDS_MAX = 5;
const RECORDS_NAME_MAX = 12;

const recordsOverlay = document.getElementById('records-overlay');
const recordsTitle = document.getElementById('records-title');
const recordsSummary = document.getElementById('records-summary');
const recordsForm = document.getElementById('records-form');
const recordsName = document.getElementById('records-name');
const recordsBody = document.getElementById('records-body');
const recordsStats = document.getElementById('records-stats');
const recordsPlay = document.getElementById('records-play');
const recordsReset = document.getElementById('records-reset');

// combo: piezas consecutivas (incluidos power-ups) que han borrado al menos una
// línea; se corta con la primera pieza que no borra nada.
let combo = 0, maxCombo = 0;
let pendingRank = -1;   // posición que ocupará la partida si se guarda (-1: no entra)
let highlightRank = -1; // fila recién guardada que se resalta

function trackCombo(cleared) {
  combo = cleared > 0 ? combo + 1 : 0;
  if (combo > maxCombo) maxCombo = combo;
}

function isTypingTarget(el) {
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}

function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!Array.isArray(data)) return [];
    return data
      .filter(r => r && typeof r.score === 'number' && isFinite(r.score))
      .map(r => ({
        name: String(r.name ?? '').slice(0, RECORDS_NAME_MAX) || 'Anónimo',
        score: r.score,
        lines: Number(r.lines) || 0,
        level: Number(r.level) || 1,
        date: String(r.date ?? ''),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, RECORDS_MAX);
  } catch (e) {
    return [];
  }
}

function saveRecords(records) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (e) { /* ignorar */ }
}

function loadStats() {
  try {
    const data = JSON.parse(localStorage.getItem(STATS_KEY));
    return { bestCombo: Number(data?.bestCombo) || 0, maxLines: Number(data?.maxLines) || 0 };
  } catch (e) {
    return { bestCombo: 0, maxLines: 0 };
  }
}

function saveStats(stats) {
  try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch (e) { /* ignorar */ }
}

// Índice que ocuparía `s` en el top (empates: la partida nueva va detrás), o -1.
function rankFor(records, s) {
  if (s <= 0) return -1;
  let i = 0;
  while (i < records.length && records[i].score >= s) i++;
  return i < RECORDS_MAX ? i : -1;
}

function formatDate(iso) {
  const d = new Date(iso);
  return isNaN(d) ? '—' : d.toLocaleDateString('es-ES');
}

function recordsRow(cells, className) {
  const tr = document.createElement('tr');
  if (className) tr.className = className;
  for (const text of cells) {
    const td = document.createElement('td');
    td.textContent = text;
    tr.appendChild(td);
  }
  return tr;
}

function renderRecords() {
  const records = loadRecords();
  const rows = records.map(r => ({ ...r }));
  // mientras se escribe el nombre, se muestra la posición conseguida
  if (pendingRank >= 0) {
    rows.splice(pendingRank, 0, { name: '— tú —', score, lines, level, date: new Date().toISOString(), pending: true });
    rows.length = Math.min(rows.length, RECORDS_MAX);
  }
  recordsBody.replaceChildren();
  if (!rows.length) {
    const tr = recordsRow(['Aún no hay records. ¡Sé el primero!'], 'records-empty');
    tr.firstChild.colSpan = 6;
    recordsBody.appendChild(tr);
  }
  rows.forEach((r, i) => {
    const isNew = r.pending || i === highlightRank;
    recordsBody.appendChild(recordsRow(
      [i + 1, r.name, r.score.toLocaleString(), r.lines, r.level, formatDate(r.date)],
      isNew ? 'records-new' : ''
    ));
  });
  const stats = loadStats();
  recordsStats.textContent = `Mejor combo: ${stats.bestCombo} · Máx. líneas: ${stats.maxLines}`;
  recordsReset.disabled = !records.length;
}

function showRecordsScreen() {
  renderRecords();
  recordsOverlay.classList.remove('hidden');
}

function hideRecordsScreen() {
  recordsOverlay.classList.add('hidden');
  recordsForm.classList.add('hidden');
  pendingRank = -1;
  highlightRank = -1;
}

function showStartScreen() {
  paintBackground(ctx, canvas);
  drawGrid();
  recordsTitle.textContent = 'TETRIS';
  recordsTitle.classList.remove('game-over');
  recordsSummary.textContent = 'Mejores puntuaciones';
  recordsPlay.textContent = 'Jugar';
  recordsForm.classList.add('hidden');
  showRecordsScreen();
  recordsPlay.focus();
}

function showGameOverScreen() {
  const stats = loadStats();
  saveStats({ bestCombo: Math.max(stats.bestCombo, maxCombo), maxLines: Math.max(stats.maxLines, lines) });

  pendingRank = rankFor(loadRecords(), score);
  highlightRank = -1;
  recordsTitle.textContent = 'GAME OVER';
  recordsTitle.classList.add('game-over');
  recordsSummary.textContent =
    `Puntuación: ${score.toLocaleString()}\nLíneas: ${lines} · Nivel: ${level} · Mejor combo: ${maxCombo}`;
  recordsPlay.textContent = 'Jugar de nuevo';
  showRecordsScreen();
  if (pendingRank >= 0) {
    document.getElementById('records-form-label').textContent = `¡Nuevo record! Puesto #${pendingRank + 1}`;
    recordsName.value = '';
    recordsForm.classList.remove('hidden');
    recordsName.focus();
  } else {
    recordsForm.classList.add('hidden');
    recordsPlay.focus();
  }
}

recordsForm.addEventListener('submit', e => {
  e.preventDefault();
  if (pendingRank < 0) return;
  const name = recordsName.value.trim().slice(0, RECORDS_NAME_MAX) || 'Anónimo';
  const records = loadRecords();
  const rank = rankFor(records, score); // recalculado por si cambió en otra pestaña
  pendingRank = -1;
  recordsForm.classList.add('hidden');
  if (rank >= 0) {
    records.splice(rank, 0, { name, score, lines, level, date: new Date().toISOString() });
    saveRecords(records.slice(0, RECORDS_MAX));
    highlightRank = rank;
  }
  renderRecords();
  recordsName.blur();
  recordsPlay.focus();
});

recordsPlay.addEventListener('click', () => {
  recordsPlay.blur(); // evita que Space vuelva a pulsar el botón durante la partida
  init();
});

recordsReset.addEventListener('click', () => {
  if (!confirm('¿Borrar todos los records y estadísticas?')) return;
  try {
    localStorage.removeItem(RECORDS_KEY);
    localStorage.removeItem(STATS_KEY);
  } catch (e) { /* ignorar */ }
  highlightRank = -1;
  renderRecords();
  recordsReset.blur();
});

// En la pantalla de inicio aún no hay partida que applyTheme pueda redibujar.
themeToggle.addEventListener('click', () => {
  if (!current) { paintBackground(ctx, canvas); drawGrid(); }
});

// El juego ya no arranca solo: se muestra la pantalla de inicio.
showStartScreen();
