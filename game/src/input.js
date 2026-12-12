// Keyboard and mouse input.
// Arrow keys / WASD step one cell at a time. Clicking a cell walks there
// along the shortest path (computed with the maze's own BFS), so the mouse
// is a real way to play, not a decoration. H hints, P pauses, R restarts,
// M mutes, Enter confirms on the title and level-complete screens.

import { shortestPath } from './maze.js';

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyW: { dx: 0, dy: -1 },
  KeyS: { dx: 0, dy: 1 },
  KeyA: { dx: -1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

export function createInput(canvas, hooks) {
  const state = {
    keysDown: new Set(),
    mouseCell: null,
    mouseDown: false,
  };

  function cellFromEvent(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;
    return { px, py };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      state.keysDown.add(event.code);
      hooks.onStep(dir);
      return;
    }
    if (event.code === 'KeyH') hooks.onHint();
    if (event.code === 'KeyP' || event.code === 'Escape') hooks.onPauseToggle();
    if (event.code === 'KeyR') hooks.onRestart();
    if (event.code === 'KeyM') hooks.onMuteToggle();
    if (event.code === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      hooks.onConfirm();
    }
  });

  window.addEventListener('keyup', (event) => {
    state.keysDown.delete(event.code);
  });

  canvas.addEventListener('mousemove', (event) => {
    const { px, py } = cellFromEvent(event);
    state.mouseCell = hooks.pixelToCell(px, py);
  });

  canvas.addEventListener('click', (event) => {
    const { px, py } = cellFromEvent(event);
    const cell = hooks.pixelToCell(px, py);
    if (!cell) return;
    const target = cell;
    const path = hooks.clickPathTo(target);
    if (path) hooks.onWalkPath(path);
  });

  canvas.addEventListener('mouseleave', () => {
    state.mouseCell = null;
  });

  return state;
}

// Build the click-to-move path from the player's cell to the clicked cell.
export function pathToCell(maze, from, to) {
  if (from.x === to.x && from.y === to.y) return [];
  return shortestPath(maze, from, to);
}
