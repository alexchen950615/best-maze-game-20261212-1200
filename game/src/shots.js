// Deterministic screenshot states for ?shot= links.
// A shot rebuilds the game from a seed and then walks the player part-way
// down the solution path, so the screenshot is a real render of the game
// in a real state — never a staged picture. The four shots:
//   start     title screen over the level-1 maze
//   play      mid-level, minimap half explored, some embers collected
//   near-exit the player two steps from the glowing exit
//   complete  the level-complete panel after finishing level 1

import { levelConfig } from './config.js';
import { generateMaze, findExitCell, placeEmbers, shortestPath, cellIndex } from './maze.js';

export function buildShotState(shot, seed) {
  const levelIndex = 0;
  const cfg = levelConfig(levelIndex);
  const maze = generateMaze(cfg.cols, cfg.rows, seed, cfg.extraLoops);
  const start = { x: 0, y: 0 };
  const exit = findExitCell(maze, start);
  const emberCells = placeEmbers(maze, start, exit, cfg.embers, seed + 11);
  const embers = emberCells.map((c) => ({ x: c.x, y: c.y, taken: false }));
  const solution = shortestPath(maze, start, exit);

  const state = {
    screen: 'playing',
    levelIndex,
    maze,
    start,
    exit,
    embers,
    player: { x: 0, y: 0, rx: 0, ry: 0 },
    visited: new Set([cellIndex(maze, 0, 0)]),
    steps: 0,
    elapsedMs: 0,
    score: 0,
    oil: cfg.oilSeconds,
    oilMax: cfg.oilSeconds,
    hintsLeft: cfg.hintUses,
    hintPath: null,
    levelStats: null,
    bestTotal: 0,
    totalMs: 0,
    totalSteps: 0,
    totalEmbersGot: 0,
    totalEmbers: cfg.embers,
    moveQueue: [],
    moving: false,
    lowOilWarned: false,
  };

  function walkTo(cell, collectEmbers) {
    state.player.x = cell.x;
    state.player.y = cell.y;
    state.player.rx = cell.x;
    state.player.ry = cell.y;
    state.visited.add(cellIndex(maze, cell.x, cell.y));
    state.steps += 1;
    state.elapsedMs += 1400;
    state.oil = Math.max(0, state.oil - 1.4);
    if (collectEmbers) {
      for (const ember of state.embers) {
        if (!ember.taken && ember.x === cell.x && ember.y === cell.y) {
          ember.taken = true;
          state.score += 50;
        }
      }
    }
  }

  if (shot === 'start') {
    state.screen = 'title';
    state.elapsedMs = 0;
    state.oil = cfg.oilSeconds;
    return state;
  }

  if (shot === 'play') {
    // Walk about 40% down the solution path, collecting embers on the way.
    const stopAt = Math.max(2, Math.floor(solution.length * 0.4));
    for (let i = 0; i < stopAt; i += 1) walkTo(solution[i], true);
    state.hintPath = solution.slice(stopAt, stopAt + 6);
    return state;
  }

  if (shot === 'near-exit') {
    // Stop two cells short of the exit, most embers already collected.
    const stopAt = Math.max(2, solution.length - 2);
    for (let i = 0; i < stopAt; i += 1) walkTo(solution[i], true);
    state.elapsedMs = 83000;
    return state;
  }

  if (shot === 'complete') {
    for (let i = 0; i < solution.length; i += 1) walkTo(solution[i], true);
    const embersGot = state.embers.filter((e) => e.taken).length;
    state.score += 200 + 25;
    state.screen = 'levelComplete';
    state.levelStats = {
      timeMs: state.elapsedMs,
      steps: state.steps,
      embersGot,
      embersTotal: state.embers.length,
      points: 225,
      isBest: true,
      bestTimeMs: state.elapsedMs,
      bestSteps: state.steps,
    };
    return state;
  }

  return state;
}
