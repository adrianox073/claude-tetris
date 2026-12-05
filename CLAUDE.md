# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Tetris en JavaScript vanilla + HTML5 Canvas. Sin dependencias, sin `package.json`, sin build, sin tests ni linter. La documentación y los textos de UI están en español.

## Ejecutar

Abrir `index.html` directamente en el navegador, o servirlo con cualquier servidor estático:

```bash
python -m http.server 8000   # luego http://localhost:8000
```

No hay suite de tests: los cambios se verifican jugando en el navegador.

## Arquitectura

Tres archivos: `index.html` (DOM: canvas del tablero, panel HUD, overlays de inicio/game over y de pausa), `style.css` (temas oscuro y claro) y `game.js` (toda la lógica). `game.js` se carga como script clásico al final del `<body>` y obtiene los elementos por `id` al evaluarse, así que renombrar ids en el HTML rompe el JS.

`.github/workflows/` contiene solo workflows de Claude (revisión de PRs, triaje de issues, menciones); no hay CI de build/tests.

Puntos clave de `game.js` que requieren leer varias partes para entenderse:

- **Estado global mutable**: `board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, etc. son variables de módulo declaradas en una sola línea `let` y reinicializadas en `init()` (lo llaman el botón Jugar de `#records-overlay` y Reiniciar del menú de pausa).
- **Índice de pieza = valor de celda = índice de color**: cada matriz de `PIECES[type]` contiene el propio número `type` (1–8) en sus celdas ocupadas; `merge()` copia esos valores al `board`, y `drawBlock` los usa para indexar `COLORS`. Añadir una pieza implica añadirla en `PIECES` y `COLORS` con el mismo índice y ajustar el `* 8` de `randomPiece()`.
- **Tuerca (pieza 8, `NUT`)**: anillo 3×3 con hueco central. Se dibuja como un marco cuadrado con hueco cuadrado mediante `drawNutSlice`, que pinta en cada celda solo su porción (con `clip`). Para saber qué porción es, `merge()` guarda `r * 3 + c` en la matriz paralela `parts`, que `clearLines()` desplaza igual que `board`; la pieza en caída, la fantasma y `drawNext` pasan `r * 3 + c` directamente.
- **Power-ups (tipos 9–13) y comodín (14)**: `clearLines()` activa `pendingPower` cada `POWERUP_EVERY` líneas y `spawn()` hace que la siguiente pieza sea un `randomPowerUp()` de 1×1. En `lockPiece()` un power-up no pasa por `merge()`: llama a `activatePowerUp(type, x, y)` y después a `clearLines()`. Tinte escribe celdas `WILD`, y `rowComplete()` trata cada comodín como si rellenara un hueco de su fila. Congelar usa `freezeLeft` (ms), que `loop` descuenta en vez de acumular `dropAccum`. Cualquier efecto que mueva celdas debe mover también `parts`.
- **Skins** (sección `// --- Skins ---`): `SKINS` es un mapa `id → { name, colors?, drawCell, background?, grid?, glow? }` y `activeSkin` la skin en uso. `drawBlock` envuelve todo en `save()`/`restore()` (para que `shadowBlur`/`globalAlpha` no contaminen banners ni la fantasma), aplica `glow` como `shadowBlur` a cualquier celda y delega las piezas normales en `skin.drawCell(context, x, y, color, size)` con el `globalAlpha` ya puesto. Tuerca, comodín y power-ups mantienen su función de dibujo pero leen el color con `skinColor(i)` (paleta de la skin con respaldo en `COLORS`). `draw()` y `drawNext()` empiezan con `paintBackground`, que solo pinta si la skin define `background`. `applySkin(id)` guarda en `localStorage` (clave `skin`) y redibuja con el mismo patrón que `applyTheme`.
  - **Añadir una skin**: añade una entrada en `SKINS` y un `<option value="id">` con el mismo id en `#skin-select` (`index.html`); documenta la skin en el `README.md`.
  - **Tema claro/oscuro**: sin `background`/`grid` la skin usa el fondo CSS del canvas y `gridColor`/`highlightColor` del tema; con ellos los fuerza en ambos temas (Neon: fondo negro).
  - El `keydown` ignora las teclas cuyo destino es un `select`/`input`/`textarea`, y el selector hace `blur()` tras `change` para devolver las flechas y `Espacio` al juego.
- **Rotación**: `rotateCW` (transponer + invertir) y `tryRotate` con kicks horizontales `[0, -1, 1, -2, 2]`; no es SRS.
- **Colisión**: `collide(shape, ox, oy)` permite `y < 0` (por encima del tablero) pero no fuera de los lados ni del fondo.
- **Ciclo de pieza**: `lockPiece()` → `merge()` → `clearLines()` (actualiza líneas/puntos/nivel/`dropInterval`) → `spawn()`. El Game Over se detecta en `spawn()` si la nueva pieza colisiona al aparecer.
- **Bucle**: `loop` con `requestAnimationFrame` acumula `dt` en `dropAccum`; la pausa cancela el frame (`animId`) y al reanudar se llama a `loop` directamente tras resetear `lastTime`.
- **Menú de pausa** (sección `// --- Menú de pausa ---`, al final de `game.js`): overlay propio `#pause-menu`, independiente de `#records-overlay` (inicio y game over). `togglePause()` (teclas `P` y `Escape`, ignorando `e.repeat`) delega en `openPauseMenu` / `closePauseMenu`. Al cerrar (o tras Reiniciar desde el menú) se llama a `lockInput()`, y el `keydown` descarta el input del juego mientras `inputLocked()`; además `closePauseMenu` quita el foco de cualquier control del menú para que flechas/Espacio no actúen sobre el `<select>` o un botón. La lista de "Ver controles" se clona en tiempo de carga de `.panel .controls ul`, así que no es un cuarto sitio que sincronizar. Las `const`/`let` de las secciones de menú de pausa, skins y records se declaran antes de la llamada final a `showStartScreen()` (y de que `init()` pueda ejecutarse): no muevas esa llamada por encima.
- **Velocidad y nivel inicial**: `dropInterval = dropIntervalFor(level)` = `max(100, 1000 − (level − 1) × 90)` y `level = levelForLines(lines)` = `gameStartLevel + floor(lines / 10)`. `startLevel` es lo elegido en el menú (guardado en `localStorage` como `startLevel`); `init()` lo copia a `gameStartLevel`, por eso un cambio en mitad de partida solo se aplica en la siguiente.
- **Inicio y game over (records)**: el script ya no llama a `init()` al cargar, sino a `showStartScreen()`. `#records-overlay` es a la vez pantalla de inicio y de game over; su botón Jugar llama a `init()`, que lo oculta con `hideRecordsScreen()`. `endGame()` delega en `showGameOverScreen()`. Antes de la primera partida `current` es `undefined`, por eso el `keydown` sale si `!current` (ni pausa ni movimiento en la pantalla de inicio); también sale si el foco está en un input (`isTypingTarget`) para poder escribir el nombre (incluido `Espacio`). Orden del `keydown`: input o sin partida → `P`/`Escape` (pausa) → foco en un `<select>` → `paused`/`gameOver`/`inputLocked()`.
- **Records en `localStorage`**: `tetris-records` = top 5 `[{name, score, lines, level, date}]` ordenado por `score` (fecha ISO); `tetris-stats` = `{bestCombo, maxLines}`, que se actualiza en cada game over aunque no se entre en el top. `pendingRank` es la posición conseguida mientras se escribe el nombre (se pinta una fila provisional) y `highlightRank` la fila recién guardada. Si se pulsa Jugar sin guardar, la entrada se descarta. Todo acceso a `localStorage` va en `try/catch`.
- **Combo**: `clearLines()` devuelve las líneas borradas y `lockPiece()` se las pasa a `trackCombo()`; `combo` cuenta piezas consecutivas (power-ups incluidos) que borran ≥ 1 línea y `maxCombo` el máximo de la partida. Ambos se reinician en `init()`.
- **Tema claro/oscuro**: el botón `#theme-toggle` llama a `applyTheme()`, que pone `data-theme` en `<html>`, guarda la elección en `localStorage` (clave `theme`) y copia las variables CSS `--grid` y `--block-highlight` a `gridColor`/`highlightColor`, porque el canvas no lee CSS. Un color nuevo que dependa del tema debe definirse en ambos bloques de `style.css` (`:root` y `[data-theme="light"]`) y leerse igual en `applyTheme()`.

## Acoplamientos a tener en cuenta

- Si cambias `COLS`, `ROWS` o `BLOCK`, actualiza `width`/`height` de `<canvas id="board">` en `index.html` (`COLS×BLOCK` × `ROWS×BLOCK`).
- El canvas de "next" (120×120) asume una rejilla 4×4 de bloques de 30 px (`NB` en `drawNext`).
- Los controles se documentan en tres sitios: el `switch` de `keydown` en `game.js` (las teclas de pausa, `P`/`Escape`, se atienden antes del `switch`), la lista del panel en `index.html` y la tabla del `README.md`. Mantenlos sincronizados. El menú de pausa clona la lista del panel, así que hereda sus cambios.
