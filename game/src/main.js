// Game state machine and loop for Lantern Maze.
// Screens: title -> playing <-> paused -> levelComplete -> (next level or
// gameComplete) ; running out of oil sends the level to oilOut.
// Oil drains in real time, embers refill it, and the exit ends the level.

import { BEST_KEY, EMBER_OIL_REFILL, EMBER_POINTS, LEVEL_CLEAR_POINTS, TIME_BONUS_PER_SECOND, TOTAL_LEVELS, VIEW_HEIGHT, VIEW_WIDTH, levelConfig } from './config.js';
import { createAudio } from './audio.js';
import { createInput, pathToCell } from './input.js';
import { cellIndex, findExitCell, generateMaze, hasWall, placeEmbers, shortestPath, WALL_E, WALL_N, WALL_S, WALL_W } from './maze.js';
import { computeLayout, drawScene, pixelToCell } from './render.js';
import { buildShotState } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = createAudio();

const DIRS = {
  up: { dx: 0, dy: -1, wall: WALL_N },
  down: { dx: 0, dy: 1, wall: WALL_S },
  left: { dx: -1, dy: 0, wall: WALL_W },
  right: { dx: 1, dy: 0, wall: WALL_E },
};

function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return { levels: {}, total: 0 };
    const parsed = JSON.parse(raw);
    return { levels: parsed.levels || {}, total: parsed.total || 0 };
  } catch (e) {
    return { levels: {}, total: 0 };
  }
}

function saveBest(best) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch (e) { /* storage unavailable: best scores just do not persist */ }
}

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') || '7');

let state;
if (shotName) {
  state = buildShotState(shotName, shotSeed);
  state.bestTotal = loadBest().total;
} else {
  state = freshState();
  state.screen = 'title';
  setupLevel(state, 0, randomSeed());
}

function randomSeed() {
  return (Math.floor(Math.random() * 900000) + 1000) >>> 0;
}

function freshState() {
  return {
    screen: 'title',
    levelIndex: 0,
    maze: null,
    start: { x: 0, y: 0 },
    exit: { x: 0, y: 0 },
    embers: [],
    player: { x: 0, y: 0, rx: 0, ry: 0 },
    visited: new Set(),
    steps: 0,
    elapsedMs: 0,
    score: 0,
    oil: 0,
    oilMax: 1,
    hintsLeft: 0,
    hintPath: null,
    hintUntilMs: 0,
    levelStats: null,
    bestTotal: loadBest().total,
    totalMs: 0,
    totalSteps: 0,
    totalEmbersGot: 0,
    totalEmbers: 0,
    moveQueue: [],
    moving: false,
    moveFrom: null,
    moveTo: null,
    moveStartMs: 0,
    pendingDir: null,
    lowOilWarned: false,
    parSeconds: 60,
  };
}

function setupLevel(st, levelIndex, seed) {
  const cfg = levelConfig(levelIndex);
  const maze = generateMaze(cfg.cols, cfg.rows, seed, cfg.extraLoops);
  const start = { x: 0, y: 0 };
  const exit = findExitCell(maze, start);
  const emberCells = placeEmbers(maze, start, exit, cfg.embers, seed + 11);
  st.levelIndex = levelIndex;
  st.maze = maze;
  st.start = start;
  st.exit = exit;
  st.embers = emberCells.map((c) => ({ x: c.x, y: c.y, taken: false }));
  st.player = { x: 0, y: 0, rx: 0, ry: 0 };
  st.visited = new Set([cellIndex(maze, 0, 0)]);
  st.steps = 0;
  st.elapsedMs = 0;
  st.oil = cfg.oilSeconds;
  st.oilMax = cfg.oilSeconds;
  st.hintsLeft = cfg.hintUses;
  st.hintPath = null;
  st.hintUntilMs = 0;
  st.levelStats = null;
  st.moveQueue = [];
  st.moving = false;
  st.pendingDir = null;
  st.lowOilWarned = false;
  st.parSeconds = shortestPath(maze, start, exit).length * 4 + 20;
  st.totalEmbers += cfg.embers;
}

function tryStep(st, dir) {
  if (st.screen !== 'playing' || st.moving) {
    if (st.screen === 'playing' && !st.moving) { /* fall through */ }
    else { st.pendingDir = dir; return; }
  }
  const wall = dir.wall;
  const nx = st.player.x + dir.dx;
  const ny = st.player.y + dir.dy;
  if (hasWall(st.maze, st.player.x, st.player.y, wall)) {
    audio.bump();
    return;
  }
  st.moveFrom = { x: st.player.x, y: st.player.y };
  st.moveTo = { x: nx, y: ny };
  st.moveStartMs = performance.now();
  st.moving = true;
  st.player.x = nx;
  st.player.y = ny;
}

function finishStep(st) {
  st.moving = false;
  st.player.rx = st.player.x;
  st.player.ry = st.player.y;
  st.steps += 1;
  st.visited.add(cellIndex(st.maze, st.player.x, st.player.y));
  audio.step();
  for (const ember of st.embers) {
    if (!ember.taken && ember.x === st.player.x && ember.y === st.player.y) {
      ember.taken = true;
      st.score += EMBER_POINTS;
      st.totalEmbersGot += 1;
      st.oil = Math.min(st.oilMax, st.oil + EMBER_OIL_REFILL);
      audio.ember();
    }
  }
  if (st.player.x === st.exit.x && st.player.y === st.exit.y) {
    completeLevel(st);
    return;
  }
  if (st.moveQueue.length > 0) {
    const next = st.moveQueue.shift();
    tryStep(st, dirTo(st.player, next));
  } else if (st.pendingDir) {
    const dir = st.pendingDir;
    st.pendingDir = null;
    tryStep(st, dir);
  }
}

function dirTo(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 1) return DIRS.right;
  if (dx === -1) return DIRS.left;
  if (dy === 1) return DIRS.down;
  return DIRS.up;
}

function completeLevel(st) {
  const elapsedSec = st.elapsedMs / 1000;
  const timeBonus = Math.max(0, Math.round(st.parSeconds - elapsedSec)) * TIME_BONUS_PER_SECOND;
  const embersGot = st.embers.filter((e) => e.taken).length;
  const points = LEVEL_CLEAR_POINTS + embersGot * EMBER_POINTS + timeBonus;
  st.score += points;
  const best = loadBest();
  const key = String(st.levelIndex + 1);
  const prev = best.levels[key];
  const isBest = !prev || st.elapsedMs < prev.timeMs || (st.elapsedMs === prev.timeMs && st.steps < prev.steps);
  if (isBest) {
    best.levels[key] = { timeMs: st.elapsedMs, steps: st.steps };
    saveBest(best);
  }
  st.totalMs += st.elapsedMs;
  st.totalSteps += st.steps;
  st.levelStats = {
    timeMs: st.elapsedMs,
    steps: st.steps,
    embersGot,
    embersTotal: st.embers.length,
    points,
    isBest,
    bestTimeMs: best.levels[key].timeMs,
    bestSteps: best.levels[key].steps,
  };
  st.screen = 'levelComplete';
  st.hintPath = null;
  audio.levelClear();
  if (st.levelIndex + 1 >= TOTAL_LEVELS) {
    const total = loadBest();
    if (st.score > total.total) {
      total.total = st.score;
      saveBest(total);
      st.bestTotal = st.score;
    }
  }
}

function startGame(st) {
  const keepScore = st.screen === 'gameComplete';
  const fresh = freshState();
  fresh.score = keepScore ? 0 : st.score;
  fresh.bestTotal = loadBest().total;
  Object.assign(st, fresh);
  setupLevel(st, 0, randomSeed());
  st.screen = 'playing';
  audio.unlock();
  audio.startDrone();
}

function confirmAction() {
  if (shotName) return;
  audio.unlock();
  if (state.screen === 'title') {
    startGame(state);
  } else if (state.screen === 'levelComplete') {
    if (state.levelIndex + 1 >= TOTAL_LEVELS) {
      state.screen = 'gameComplete';
      audio.gameClear();
    } else {
      setupLevel(state, state.levelIndex + 1, randomSeed());
      state.screen = 'playing';
    }
  } else if (state.screen === 'gameComplete') {
    startGame(state);
  } else if (state.screen === 'oilOut') {
    setupLevel(state, state.levelIndex, randomSeed());
    state.screen = 'playing';
  }
}

function useHint() {
  if (state.screen !== 'playing' || state.hintsLeft <= 0) return;
  state.hintsLeft -= 1;
  state.hintPath = shortestPath(state.maze, state.player, state.exit);
  state.hintUntilMs = performance.now() + 3000;
  audio.hint();
}

createInput(canvas, {
  onStep(dir) {
    if (shotName || state.screen !== 'playing') return;
    audio.unlock();
    tryStep(state, dir);
  },
  onHint() { if (!shotName) useHint(); },
  onPauseToggle() {
    if (shotName) return;
    if (state.screen === 'playing') { state.screen = 'paused'; audio.stopDrone(); }
    else if (state.screen === 'paused') { state.screen = 'playing'; audio.startDrone(); }
  },
  onRestart() {
    if (shotName || (state.screen !== 'playing' && state.screen !== 'paused')) return;
    setupLevel(state, state.levelIndex, randomSeed());
    state.screen = 'playing';
  },
  onMuteToggle() {
    const muted = audio.toggleMute();
    state.muted = muted;
  },
  onConfirm() { confirmAction(); },
  pixelToCell(px, py) {
    if (!state.maze) return null;
    return pixelToCell(computeLayout(state.maze), state.maze, px, py);
  },
  clickPathTo(target) {
    if (state.screen === 'title' || state.screen === 'levelComplete' || state.screen === 'gameComplete' || state.screen === 'oilOut') {
      confirmAction();
      return null;
    }
    if (state.screen !== 'playing') return null;
    return pathToCell(state.maze, state.player, target);
  },
  onWalkPath(path) {
    if (!path || path.length === 0) return;
    audio.unlock();
    state.moveQueue = path.map((c) => ({ x: c.x, y: c.y }));
    if (!state.moving) {
      const next = state.moveQueue.shift();
      tryStep(state, dirTo(state.player, next));
    }
  },
});

let lastMs = performance.now();

function frame(nowMs) {
  const dt = Math.min(0.1, (nowMs - lastMs) / 1000);
  lastMs = nowMs;
  if (!shotName && state.screen === 'playing') {
    state.elapsedMs += dt * 1000;
    state.oil -= dt;
    if (state.hintPath && nowMs > state.hintUntilMs) state.hintPath = null;
    if (state.oil < state.oilMax * 0.25 && !state.lowOilWarned) {
      state.lowOilWarned = true;
      audio.oilLow();
    }
    if (state.oil <= 0) {
      state.oil = 0;
      state.screen = 'oilOut';
      state.moveQueue = [];
      state.moving = false;
      audio.stopDrone();
    }
    if (state.moving && state.moveFrom && state.moveTo) {
      const t = Math.min(1, (nowMs - state.moveStartMs) / 140);
      const eased = t * t * (3 - 2 * t);
      state.player.rx = state.moveFrom.x + (state.moveTo.x - state.moveFrom.x) * eased;
      state.player.ry = state.moveFrom.y + (state.moveTo.y - state.moveFrom.y) * eased;
      if (t >= 1) finishStep(state);
    }
  }
  drawScene(ctx, state, nowMs);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
