// Level layout, palette and tuning for Lantern Maze.
// Every number here is a design choice: bigger mazes, more embers and a
// shorter lantern as the eight levels go on, so a wrong turn costs oil.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;
export const HUD_HEIGHT = 72;
export const PLAY_MARGIN = 24;

// One entry per level: odd sizes keep the maze generator's grid tidy.
export const LEVELS = [
  { cols: 9,  rows: 9,  embers: 3,  hintUses: 3, oilSeconds: 150, extraLoops: 0 },
  { cols: 11, rows: 11, embers: 4,  hintUses: 3, oilSeconds: 150, extraLoops: 1 },
  { cols: 13, rows: 11, embers: 5,  hintUses: 3, oilSeconds: 140, extraLoops: 2 },
  { cols: 13, rows: 13, embers: 6,  hintUses: 2, oilSeconds: 140, extraLoops: 3 },
  { cols: 15, rows: 13, embers: 7,  hintUses: 2, oilSeconds: 130, extraLoops: 4 },
  { cols: 17, rows: 15, embers: 8,  hintUses: 2, oilSeconds: 130, extraLoops: 5 },
  { cols: 19, rows: 15, embers: 9,  hintUses: 2, oilSeconds: 120, extraLoops: 6 },
  { cols: 21, rows: 17, embers: 10, hintUses: 2, oilSeconds: 120, extraLoops: 8 },
];

export const TOTAL_LEVELS = LEVELS.length;

// How far the lantern sees, in cells, at full oil and when nearly dry.
export const LANTERN_RADIUS_FULL = 4.2;
export const LANTERN_RADIUS_LOW = 2.2;
// One ember refills this many seconds of oil.
export const EMBER_OIL_REFILL = 22;
// Points: finishing fast matters, and every ember is worth real score.
export const EMBER_POINTS = 50;
export const LEVEL_CLEAR_POINTS = 200;
export const TIME_BONUS_PER_SECOND = 5;

export const PALETTE = {
  page: '#070a14',
  floor: '#1b2236',
  floorSeen: '#232c47',
  wall: '#0d1120',
  wallEdge: '#3d4a6e',
  player: '#ffd27a',
  playerCore: '#fff3cf',
  ember: '#ff9a2e',
  emberCore: '#ffe9a8',
  exit: '#7dffb0',
  exitGlow: '#37e08a',
  hintPath: '#8fd0ff',
  text: '#f2ead8',
  textDim: '#9aa5c4',
  accent: '#ffb648',
  danger: '#ff6b5e',
  panel: 'rgba(8, 11, 24, 0.88)',
  panelEdge: '#4a5878',
};

export const BEST_KEY = 'lantern-maze-best-v1';

export function levelConfig(levelIndex) {
  return LEVELS[Math.min(levelIndex, LEVELS.length - 1)];
}
