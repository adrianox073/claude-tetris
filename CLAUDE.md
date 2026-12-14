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

Tres archivos: `index.html` (DOM: canvas del tablero, panel HUD, overlay), `style.css` (temas oscuro y claro, skins) y `game.js` (toda la lógica). `game.js` se carga como script clásico al final del `<body>` y obtiene los elementos por `id` al evaluarse, así que renombrar ids en el HTML rompe el JS.

`.github/workflows/` contiene solo workflows de Claude (revisión de PRs, triaje de issues, menciones); no hay CI de build/tests.

Puntos clave de `game.js` que requieren leer varias partes para entenderse:

- **Estado global mutable**: `board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, etc. son variables de módulo declaradas en una sola línea `let` y reinicializadas en `init()` (que se ejecuta al pulsar el botón Jugar/Reiniciar, no al cargar la página).
- **Índice de pieza = valor de celda = índice de color**: cada matriz de `PIECES[type]` contiene el propio número `type` (1–8) en sus celdas ocupadas; `merge()` copia esos valores al `board`, y `drawBlock` los usa para indexar `skin.colors`. Añadir una pieza implica añadirla en `PIECES` y en `colors` de **todos** los `SKINS` con el mismo índice y ajustar el `* 8` de `randomPiece()`.
- **Tuerca (pieza 8, `NUT`)**: anillo 3×3 con hueco central. Se dibuja como un marco cuadrado con hueco cuadrado mediante `drawNutSlice`, que pinta en cada celda solo su porción (con `clip`). Para saber qué porción es, `merge()` guarda `r * 3 + c` en la matriz paralela `parts`, que `clearLines()` desplaza igual que `board`; la pieza en caída, la fantasma y `drawNext` pasan `r * 3 + c` directamente.
- **Power-ups (tipos 9–13) y comodín (14)**: `clearLines()` activa `pendingPower` cada `POWERUP_EVERY` líneas y `spawn()` hace que la siguiente pieza sea un `randomPowerUp()` de 1×1. En `lockPiece()` un power-up no pasa por `merge()`: llama a `activatePowerUp(type, x, y)` y después a `clearLines()`. Tinte escribe celdas `WILD`, y `rowComplete()` trata cada comodín como si rellenara un hueco de su fila. Congelar usa `freezeLeft` (ms), que `loop` descuenta en vez de acumular `dropAccum`. Cualquier efecto que mueva celdas debe mover también `parts`.
- **Rotación**: `rotateCW` (transponer + invertir) y `tryRotate` con kicks horizontales `[0, -1, 1, -2, 2]`; no es SRS.
- **Colisión**: `collide(shape, ox, oy)` permite `y < 0` (por encima del tablero) pero no fuera de los lados ni del fondo.
- **Ciclo de pieza**: `lockPiece()` → `merge()` → `clearLines()` (actualiza líneas/puntos/nivel/`dropInterval`) → `spawn()`. El Game Over se detecta en `spawn()` si la nueva pieza colisiona al aparecer.
- **Bucle**: `loop` con `requestAnimationFrame` acumula `dt` en `dropAccum`; la pausa cancela el frame (`animId`) y al reanudar se llama a `loop` directamente tras resetear `lastTime`.
- **Velocidad**: `dropInterval = max(100, 1000 − (level − 1) × 90)`, nivel = `baseLevel + floor(lines / 10)`. `baseLevel` se lee del selector `#start-level` solo en `init()`, así que cambiarlo en pausa no afecta a la partida en curso.
- **Menú de pausa**: `#pause-menu` es independiente de `#overlay` (pantalla de inicio y Game Over). Con el juego bloqueado, `keydown` guarda las teclas en `heldWhileBlocked` para ignorar su autorrepetición al volver. La lista de controles del menú se clona de `#controls-list` (panel).
- **Récords**: al cargar, `showStartScreen()` muestra el overlay con `gameOver = true` y `board` aún sin definir, hasta que el botón llama a `init()`. `endGame()` llama a `registerGame()`, que guarda la partida en `records` (`localStorage`, clave `records`: `{ top, bestCombo, maxLines }`) con un nombre provisional; `commitName()` lo cambia al enviar el formulario o reiniciar. `endGame()` debe ejecutarse una sola vez por partida: por eso `loop` no pide otro frame si `gameOver`. El combo se cuenta en `lockPiece()`.
- **Tema claro/oscuro**: el botón `#theme-toggle` llama a `applyTheme()`, que pone `data-theme` en `<html>`, guarda la elección en `localStorage` (clave `theme`) y llama a `refreshCanvas()`, que copia las variables CSS `--grid` y `--block-highlight` a `gridColor`/`highlightColor` y redibuja, porque el canvas no lee CSS. Un color nuevo que dependa del tema debe definirse en ambos bloques de `style.css` (`:root` y `[data-theme="light"]`) y en los de cada skin, y leerse en `refreshCanvas()`.
- **Skins**: `SKINS[nombre]` define `colors`, `rainbow` (comodín), `ghostAlpha`, `nut` (tuerca) y `drawTile`; `skin` es el activo. `applySkin()` pone `data-skin` en `<html>`, guarda en `localStorage` (clave `skin`) y redibuja. Es independiente del tema: en `style.css` cada skin tiene su bloque `[data-skin]` y otro combinado con `[data-theme="light"]`, salvo Retro (usa los temas base) y Neon (siempre negro; desactiva `#theme-toggle`). Añadir un skin implica `SKINS`, sus bloques CSS y un botón en `#skin-picker`. `drawTile` se ejecuta entre `save()`/`restore()` y con el alfa ya fijado.

## Acoplamientos a tener en cuenta

- Si cambias `COLS`, `ROWS` o `BLOCK`, actualiza `width`/`height` de `<canvas id="board">` en `index.html` (`COLS×BLOCK` × `ROWS×BLOCK`).
- El canvas de "next" (120×120) asume una rejilla 4×4 de bloques de 30 px (`NB` en `drawNext`).
- Los controles se documentan en tres sitios: el `switch` de `keydown` en `game.js`, la lista del panel en `index.html` y la tabla del `README.md`. Mantenlos sincronizados.
