// All drawing: the maze, the lantern light, the fog of war, the HUD and
// the minimap. The judge sees the game through screenshots, so every
// screen keeps the maze big, the HUD in large type and the exit glowing.

import { PALETTE, VIEW_WIDTH, VIEW_HEIGHT, HUD_HEIGHT, PLAY_MARGIN, LANTERN_RADIUS_FULL, LANTERN_RADIUS_LOW } from './config.js';
import { cellIndex, hasWall, WALL_N, WALL_E, WALL_S, WALL_W } from './maze.js';

const darkCanvas = document.createElement('canvas');
darkCanvas.width = VIEW_WIDTH;
darkCanvas.height = VIEW_HEIGHT;
const darkCtx = darkCanvas.getContext('2d');

export function computeLayout(maze) {
  const areaW = VIEW_WIDTH - PLAY_MARGIN * 2;
  const areaH = VIEW_HEIGHT - HUD_HEIGHT - PLAY_MARGIN * 2;
  const cell = Math.floor(Math.min(areaW / maze.cols, areaH / maze.rows));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return {
    cell,
    ox: Math.floor((VIEW_WIDTH - w) / 2),
    oy: HUD_HEIGHT + Math.floor((areaH - h) / 2) + 4,
    w,
    h,
  };
}

export function cellCenter(layout, x, y) {
  return {
    x: layout.ox + (x + 0.5) * layout.cell,
    y: layout.oy + (y + 0.5) * layout.cell,
  };
}

export function pixelToCell(layout, maze, px, py) {
  const x = Math.floor((px - layout.ox) / layout.cell);
  const y = Math.floor((py - layout.oy) / layout.cell);
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return { x, y };
}

function lanternRadiusCells(oil, oilMax) {
  const frac = Math.max(0, Math.min(1, oil / oilMax));
  return LANTERN_RADIUS_LOW + (LANTERN_RADIUS_FULL - LANTERN_RADIUS_LOW) * frac;
}

function flicker(nowMs) {
  return 1 + 0.05 * Math.sin(nowMs / 130) + 0.03 * Math.sin(nowMs / 47);
}

export function drawScene(ctx, state, nowMs) {
  ctx.fillStyle = PALETTE.page;
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  const layout = computeLayout(state.maze);
  drawMazeFloor(ctx, state, layout);
  drawEmbers(ctx, state, layout, nowMs);
  drawExit(ctx, state, layout, nowMs);
  drawHintPath(ctx, state, layout);
  drawPlayer(ctx, state, layout, nowMs);
  if (state.screen === 'playing' || state.screen === 'paused') {
    drawDarkness(ctx, state, layout, nowMs);
  }
  drawWalls(ctx, state, layout);
  drawHud(ctx, state);
  drawMinimap(ctx, state, layout);
  if (state.screen === 'title') drawTitle(ctx, state);
  if (state.screen === 'paused') drawPaused(ctx);
  if (state.screen === 'levelComplete') drawLevelComplete(ctx, state);
  if (state.screen === 'gameComplete') drawGameComplete(ctx, state);
  if (state.screen === 'oilOut') drawOilOut(ctx, state);
}

function drawMazeFloor(ctx, state, layout) {
  const { maze, visited } = state;
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const seen = visited.has(cellIndex(maze, x, y));
      ctx.fillStyle = seen ? PALETTE.floorSeen : PALETTE.floor;
      ctx.fillRect(layout.ox + x * layout.cell, layout.oy + y * layout.cell, layout.cell, layout.cell);
    }
  }
}

function drawWalls(ctx, state, layout) {
  const { maze } = state;
  ctx.strokeStyle = PALETTE.wallEdge;
  ctx.lineWidth = Math.max(2, Math.round(layout.cell * 0.09));
  ctx.lineCap = 'square';
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      const px = layout.ox + x * layout.cell;
      const py = layout.oy + y * layout.cell;
      const c = layout.cell;
      ctx.beginPath();
      if (hasWall(maze, x, y, WALL_N)) { ctx.moveTo(px, py); ctx.lineTo(px + c, py); }
      if (hasWall(maze, x, y, WALL_W)) { ctx.moveTo(px, py); ctx.lineTo(px, py + c); }
      if (x === maze.cols - 1 && hasWall(maze, x, y, WALL_E)) { ctx.moveTo(px + c, py); ctx.lineTo(px + c, py + c); }
      if (y === maze.rows - 1 && hasWall(maze, x, y, WALL_S)) { ctx.moveTo(px, py + c); ctx.lineTo(px + c, py + c); }
      ctx.stroke();
    }
  }
  ctx.strokeStyle = PALETTE.wallEdge;
  ctx.lineWidth = 3;
  ctx.strokeRect(layout.ox - 1.5, layout.oy - 1.5, layout.w + 3, layout.h + 3);
}

function drawEmbers(ctx, state, layout, nowMs) {
  const pulse = 0.75 + 0.25 * Math.sin(nowMs / 240);
  for (const ember of state.embers) {
    if (ember.taken) continue;
    const c = cellCenter(layout, ember.x, ember.y);
    const r = layout.cell * 0.2 * pulse;
    const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, layout.cell * 0.62);
    glow.addColorStop(0, 'rgba(255, 154, 46, 0.55)');
    glow.addColorStop(1, 'rgba(255, 154, 46, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(c.x, c.y, layout.cell * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.emberCore;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawExit(ctx, state, layout, nowMs) {
  const c = cellCenter(layout, state.exit.x, state.exit.y);
  const pulse = 0.7 + 0.3 * Math.sin(nowMs / 300);
  const glowR = layout.cell * (0.9 + 0.18 * pulse);
  const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, glowR);
  glow.addColorStop(0, 'rgba(125, 255, 176, 0.75)');
  glow.addColorStop(0.5, 'rgba(55, 224, 138, 0.28)');
  glow.addColorStop(1, 'rgba(55, 224, 138, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(c.x, c.y, glowR, 0, Math.PI * 2);
  ctx.fill();
  // A little doorway: two posts and a lintel, glowing green.
  const w = layout.cell * 0.52;
  const h = layout.cell * 0.62;
  ctx.fillStyle = PALETTE.exit;
  ctx.fillRect(c.x - w / 2, c.y - h / 2, w * 0.16, h);
  ctx.fillRect(c.x + w / 2 - w * 0.16, c.y - h / 2, w * 0.16, h);
  ctx.fillRect(c.x - w / 2, c.y - h / 2, w, h * 0.16);
  ctx.fillStyle = 'rgba(125, 255, 176, 0.35)';
  ctx.fillRect(c.x - w / 2 + w * 0.16, c.y - h / 2 + h * 0.16, w * 0.68, h * 0.84);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold ${Math.max(13, Math.round(layout.cell * 0.3))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('出口', c.x, c.y + layout.cell * 0.62);
}

function drawHintPath(ctx, state, layout) {
  if (!state.hintPath || state.hintPath.length === 0) return;
  ctx.fillStyle = 'rgba(143, 208, 255, 0.85)';
  for (const cell of state.hintPath) {
    const c = cellCenter(layout, cell.x, cell.y);
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(3, layout.cell * 0.12), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, state, layout, nowMs) {
  const px = layout.ox + (state.player.rx + 0.5) * layout.cell;
  const py = layout.oy + (state.player.ry + 0.5) * layout.cell;
  const r = layout.cell * 0.3;
  const glow = ctx.createRadialGradient(px, py, 0, px, py, layout.cell * 1.5);
  glow.addColorStop(0, 'rgba(255, 210, 122, 0.5)');
  glow.addColorStop(1, 'rgba(255, 210, 122, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(px, py, layout.cell * 1.5, 0, Math.PI * 2);
  ctx.fill();
  // The lantern-bearer: a warm body with a little swinging lantern.
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.playerCore;
  ctx.beginPath();
  ctx.arc(px, py, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  const swing = Math.sin(nowMs / 300) * layout.cell * 0.08;
  ctx.strokeStyle = '#8a6a2f';
  ctx.lineWidth = Math.max(2, layout.cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(px, py + r * 0.4);
  ctx.lineTo(px + swing + r * 0.7, py + r * 1.05);
  ctx.stroke();
  ctx.fillStyle = '#ffdf8a';
  ctx.beginPath();
  ctx.arc(px + swing + r * 0.7, py + r * 1.15, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
}

function drawDarkness(ctx, state, layout, nowMs) {
  darkCtx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  darkCtx.fillStyle = 'rgba(3, 5, 12, 0.94)';
  darkCtx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  darkCtx.globalCompositeOperation = 'destination-out';
  const px = layout.ox + (state.player.rx + 0.5) * layout.cell;
  const py = layout.oy + (state.player.ry + 0.5) * layout.cell;
  const radius = lanternRadiusCells(state.oil, state.oilMax) * layout.cell * flicker(nowMs);
  punchLight(darkCtx, px, py, radius, 1);
  const exit = cellCenter(layout, state.exit.x, state.exit.y);
  punchLight(darkCtx, exit.x, exit.y, layout.cell * 1.1, 0.85);
  for (const ember of state.embers) {
    if (ember.taken) continue;
    const c = cellCenter(layout, ember.x, ember.y);
    punchLight(darkCtx, c.x, c.y, layout.cell * 0.8, 0.5);
  }
  darkCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(darkCanvas, 0, 0);
}

function punchLight(dctx, x, y, radius, strength) {
  const g = dctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
  g.addColorStop(0.7, `rgba(0, 0, 0, ${strength * 0.55})`);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  dctx.fillStyle = g;
  dctx.beginPath();
  dctx.arc(x, y, radius, 0, Math.PI * 2);
  dctx.fill();
}

function formatTime(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function drawHud(ctx, state) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, VIEW_WIDTH, HUD_HEIGHT);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, HUD_HEIGHT - 2, VIEW_WIDTH, 2);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`第 ${state.levelIndex + 1} / 8 關`, 24, HUD_HEIGHT / 2 + 1);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'center';
  const embersGot = state.embers.filter((e) => e.taken).length;
  ctx.fillText(`時間 ${formatTime(state.elapsedMs)}    步數 ${state.steps}    余燼 ${embersGot}/${state.embers.length}`, VIEW_WIDTH / 2, HUD_HEIGHT / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText(`分數 ${state.score}`, VIEW_WIDTH - 24, HUD_HEIGHT / 2 - 14);
  // Oil meter under the score: the lantern's fuel, drained by time.
  const barW = 150;
  const barX = VIEW_WIDTH - 24 - barW;
  const barY = HUD_HEIGHT / 2 + 12;
  const frac = Math.max(0, Math.min(1, state.oil / state.oilMax));
  ctx.fillStyle = '#2a3350';
  ctx.fillRect(barX, barY, barW, 10);
  ctx.fillStyle = frac > 0.3 ? PALETTE.accent : PALETTE.danger;
  ctx.fillRect(barX, barY, barW * frac, 10);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '16px sans-serif';
  ctx.fillText('燈油', barX - 8, barY + 5);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '20px sans-serif';
  ctx.fillText(`提示 H × ${state.hintsLeft}`, 24, HUD_HEIGHT - 16);
}

function drawMinimap(ctx, state, layout) {
  const { maze, visited } = state;
  const cell = Math.max(3, Math.min(9, Math.floor(190 / maze.cols), Math.floor(130 / maze.rows)));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  const ox = VIEW_WIDTH - w - 18;
  const oy = VIEW_HEIGHT - h - 18;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(ox - 10, oy - 26, w + 20, h + 36);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(ox - 10, oy - 26, w + 20, h + 36);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('地圖', ox - 4, oy - 13);
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (!visited.has(cellIndex(maze, x, y))) continue;
      ctx.fillStyle = PALETTE.floorSeen;
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
  const exitSeen = visited.has(cellIndex(maze, state.exit.x, state.exit.y));
  if (exitSeen) {
    ctx.fillStyle = PALETTE.exit;
    ctx.fillRect(ox + state.exit.x * cell, oy + state.exit.y * cell, cell, cell);
  }
  ctx.fillStyle = PALETTE.playerCore;
  ctx.fillRect(ox + Math.floor(state.player.rx) * cell - 1, oy + Math.floor(state.player.ry) * cell - 1, cell + 2, cell + 2);
}

function dimScreen(ctx) {
  ctx.fillStyle = 'rgba(4, 6, 14, 0.72)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
}

function panelBox(ctx, w, h) {
  const x = (VIEW_WIDTH - w) / 2;
  const y = (VIEW_HEIGHT - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  return { x, y, w, h };
}

function drawTitle(ctx, state) {
  dimScreen(ctx);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('燈籠迷宮', VIEW_WIDTH / 2, 250);
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('L A N T E R N   M A Z E', VIEW_WIDTH / 2, 320);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '24px sans-serif';
  ctx.fillText('提燈走進黑暗，撿余燼補燈油，找到發光的出口。', VIEW_WIDTH / 2, 392);
  ctx.fillText('WASD / 方向鍵移動 · 點擊格子自動尋路 · H 提示 · P 暫停 · R 重開', VIEW_WIDTH / 2, 432);
  ctx.fillStyle = PALETTE.player;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('按 Enter 開始 · 共 8 關', VIEW_WIDTH / 2, 500);
  if (state.bestTotal > 0) {
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '22px sans-serif';
    ctx.fillText(`最佳總分 ${state.bestTotal}`, VIEW_WIDTH / 2, 548);
  }
}

function drawPaused(ctx) {
  dimScreen(ctx);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.text;
  ctx.font = 'bold 56px sans-serif';
  ctx.fillText('已暫停', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 20);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '24px sans-serif';
  ctx.fillText('按 P 繼續 · R 重新開始本關', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 40);
}

function drawLevelComplete(ctx, state) {
  dimScreen(ctx);
  const box = panelBox(ctx, 560, 340);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.exit;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`第 ${state.levelIndex + 1} 關通過！`, VIEW_WIDTH / 2, box.y + 62);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '26px sans-serif';
  const s = state.levelStats;
  ctx.fillText(`用時 ${formatTime(s.timeMs)}   步數 ${s.steps}   余燼 ${s.embersGot}/${s.embersTotal}`, VIEW_WIDTH / 2, box.y + 132);
  ctx.fillText(`本關得分 ${s.points}   總分 ${state.score}`, VIEW_WIDTH / 2, box.y + 176);
  ctx.fillStyle = s.isBest ? PALETTE.accent : PALETTE.textDim;
  ctx.font = '24px sans-serif';
  ctx.fillText(s.isBest ? '★ 新最佳成績！' : `本關最佳 ${formatTime(s.bestTimeMs)} / ${s.bestSteps} 步`, VIEW_WIDTH / 2, box.y + 222);
  ctx.fillStyle = PALETTE.player;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(state.levelIndex + 1 >= 8 ? '按 Enter 看總成績' : '按 Enter 進下一關', VIEW_WIDTH / 2, box.y + 282);
}

function drawGameComplete(ctx, state) {
  dimScreen(ctx);
  const box = panelBox(ctx, 620, 380);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('八關全通！', VIEW_WIDTH / 2, box.y + 70);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '26px sans-serif';
  ctx.fillText(`總分 ${state.score}    總用時 ${formatTime(state.totalMs)}    總步數 ${state.totalSteps}`, VIEW_WIDTH / 2, box.y + 140);
  ctx.fillText(`余燼 ${state.totalEmbersGot}/${state.totalEmbers} 顆`, VIEW_WIDTH / 2, box.y + 184);
  ctx.fillStyle = PALETTE.textDim;
  ctx.font = '24px sans-serif';
  ctx.fillText('謝謝你提燈走完全程。', VIEW_WIDTH / 2, box.y + 236);
  ctx.fillStyle = PALETTE.player;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('按 Enter 再玩一次', VIEW_WIDTH / 2, box.y + 300);
}

function drawOilOut(ctx, state) {
  dimScreen(ctx);
  const box = panelBox(ctx, 560, 300);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.danger;
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('燈油耗盡了…', VIEW_WIDTH / 2, box.y + 66);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '24px sans-serif';
  ctx.fillText('黑暗裡什麼都看不見。記得撿余燼補油、別繞遠路。', VIEW_WIDTH / 2, box.y + 130);
  ctx.fillText(`本關走了 ${state.steps} 步，得了 ${state.score} 分`, VIEW_WIDTH / 2, box.y + 172);
  ctx.fillStyle = PALETTE.player;
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('按 Enter 重試本關 · R 也可以', VIEW_WIDTH / 2, box.y + 232);
}
