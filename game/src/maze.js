// Maze generation and solving.
// A maze is a grid of cells. Each cell keeps four walls (N/E/S/W as a
// bitmask). The generator carves passages with a recursive backtracker,
// then knocks a few extra walls out so later levels have loops and
// shortcuts instead of one single corridor.

import { makeRng, randomInt, shuffle } from './random.js';

export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E },
];

export function cellIndex(maze, x, y) {
  return y * maze.cols + x;
}

export function inBounds(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows;
}

export function hasWall(maze, x, y, wall) {
  return (maze.walls[cellIndex(maze, x, y)] & wall) !== 0;
}

// Breadth-first search from (sx, sy). Returns the distance grid and, for
// every cell, the previous cell on the shortest path back to the start.
export function bfsDistances(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const prev = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [cellIndex(maze, sx, sy)];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    const cx = cur % maze.cols;
    const cy = Math.floor(cur / maze.cols);
    for (const d of DIRS) {
      const nx = cx + d.dx;
      const ny = cy + d.dy;
      if (!inBounds(maze, nx, ny)) continue;
      if (hasWall(maze, cx, cy, d.wall)) continue;
      const ni = cellIndex(maze, nx, ny);
      if (dist[ni] !== -1) continue;
      dist[ni] = dist[cur] + 1;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  return { dist, prev };
}

// Rebuild the shortest path from the BFS tables, as a list of {x, y} cells
// from the cell after the start through the target, in walking order.
export function shortestPath(maze, from, to) {
  const { dist, prev } = bfsDistances(maze, from.x, from.y);
  const target = cellIndex(maze, to.x, to.y);
  if (dist[target] === -1) return [];
  const path = [];
  let cur = target;
  while (cur !== -1 && cur !== cellIndex(maze, from.x, from.y)) {
    path.push({ x: cur % maze.cols, y: Math.floor(cur / maze.cols) });
    cur = prev[cur];
  }
  path.reverse();
  return path;
}

export function generateMaze(cols, rows, seed, extraLoops) {
  const rng = makeRng(seed);
  const walls = new Uint8Array(cols * rows).fill(WALL_N | WALL_E | WALL_S | WALL_W);
  const maze = { cols, rows, walls, seed };
  const visited = new Uint8Array(cols * rows);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = shuffle(rng, DIRS.slice()).filter((d) => {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      return inBounds(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const pick = options[0];
    const nx = cur.x + pick.dx;
    const ny = cur.y + pick.dy;
    walls[cellIndex(maze, cur.x, cur.y)] &= ~pick.wall;
    walls[cellIndex(maze, nx, ny)] &= ~pick.opposite;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
  // Knock out a few interior walls so the maze has loops: a shortcut is
  // only worth finding when the maze is not a single winding corridor.
  let loopsMade = 0;
  let guard = 0;
  while (loopsMade < extraLoops && guard < extraLoops * 40 + 40) {
    guard += 1;
    const x = randomInt(rng, 0, cols - 1);
    const y = randomInt(rng, 0, rows);
    const d = pickDir(rng);
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (!inBounds(maze, nx, ny)) continue;
    if (!hasWall(maze, x, y, d.wall)) continue;
    walls[cellIndex(maze, x, y)] &= ~d.wall;
    walls[cellIndex(maze, nx, ny)] &= ~d.opposite;
    loopsMade += 1;
  }
  return maze;
}

function pickDir(rng) {
  return DIRS[Math.floor(rng() * DIRS.length)];
}

// The exit sits in the cell farthest (by shortest path) from the start, so
// reaching it always means crossing the maze, never hugging the entrance.
export function findExitCell(maze, start) {
  const { dist } = bfsDistances(maze, start.x, start.y);
  let best = start;
  let bestDist = -1;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return best;
}

// Scatter embers on cells that are off the direct solution path where
// possible, so collecting them means taking a detour on purpose.
export function placeEmbers(maze, start, exit, count, seed) {
  const rng = makeRng(seed ^ 0x51ab);
  const solution = new Set(shortestPath(maze, start, exit).map((c) => cellIndex(maze, c.x, c.y)));
  const offPath = [];
  const onPath = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const i = cellIndex(maze, x, y);
      if ((x === start.x && y === start.y) || (x === exit.x && y === exit.y)) continue;
      if (solution.has(i)) onPath.push({ x, y });
      else offPath.push({ x, y });
    }
  }
  shuffle(rng, offPath);
  shuffle(rng, onPath);
  const chosen = offPath.slice(0, count);
  let k = 0;
  while (chosen.length < count && k < onPath.length) {
    chosen.push(onPath[k]);
    k += 1;
  }
  return chosen;
}
