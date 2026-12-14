// Emberfall Tactics renderer: every pixel is drawn with canvas paths —
// terrain, unit tokens, weapon glyphs, HUD panels and all menu screens.

import { COLS, ROWS, TERRAIN, CLASSES, MISSIONS, SQUAD } from "./data.js";
import { terrainAt, living, forecast, targetsInRange } from "./engine.js";
import { hash2, clamp } from "./rng.js";

export const W = 1280, H = 720;
export const TILE = 58, OX = 22, OY = 88;
export const PANEL_X = 850;
export const tileCenter = (x, y) => ({ x: OX + x * TILE + TILE / 2, y: OY + y * TILE + TILE / 2 });

const INK = "#f3ead8", DIM = "#aab2d6", GOLD = "#f2b04e", EMBER = "#ff7a3c";
const BLUE = "#4ea3ff", RED = "#ff5a5a", PANEL = "rgba(23,27,48,0.92)";

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = PANEL) {
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = "rgba(242,176,78,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
}

function text(ctx, str, x, y, size, color = INK, align = "left", weight = "") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, serif`.trim();
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x, y);
}

export function drawButton(ctx, state, id, x, y, w, h, label, opts = {}) {
  const hover = state.mouse.x >= x && state.mouse.x <= x + w
    && state.mouse.y >= y && state.mouse.y <= y + h;
  rr(ctx, x, y, w, h, 9);
  ctx.fillStyle = opts.disabled ? "rgba(60,66,96,0.7)"
    : opts.primary ? (hover ? "#ffb85e" : GOLD)
    : hover ? "rgba(84,96,150,0.95)" : "rgba(44,52,88,0.95)";
  ctx.fill();
  ctx.strokeStyle = opts.primary ? "#ffe1ae" : "rgba(170,178,214,0.5)";
  ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 6, opts.size || 17,
    opts.disabled ? "#7d84a8" : opts.primary ? "#2a1c08" : INK, "center", "bold");
  if (!opts.disabled) state.buttons.push({ id, x, y, w, h });
}

// ---------- terrain ----------

function drawPine(ctx, cx, cy, s, shade) {
  ctx.fillStyle = "#5a3d24";
  ctx.fillRect(cx - 2 * s, cy + 8 * s, 4 * s, 7 * s);
  for (let i = 0; i < 3; i++) {
    const w = (15 - i * 3.4) * s, top = cy - (16 - i * 7) * s;
    ctx.fillStyle = ["#1e4d33", "#256040", "#2e7350"][i];
    if (shade) ctx.fillStyle = ["#173d29", "#1d4d34", "#245c40"][i];
    ctx.beginPath();
    ctx.moveTo(cx - w / 2, top + 13 * s);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + w / 2, top + 13 * s);
    ctx.closePath(); ctx.fill();
  }
}

function drawTile(ctx, battle, x, y, time) {
  const px = OX + x * TILE, py = OY + y * TILE;
  const kind = battle.mission.map[y][x];
  const v = hash2(x, y, battle.missionIndex + 1);
  const base = {
    ".": ["#4a7a45", "#527f4a"], R: ["#8a7a56", "#94835e"], F: ["#3c6b42", "#426f47"],
    H: ["#7d8a52", "#85935a"], W: ["#2c5f8a", "#2f6592"], B: ["#2c5f8a", "#2f6592"],
    T: ["#6d7a55", "#75825c"], V: ["#5d8148", "#648a4f"], M: ["#5d5a66", "#666371"],
    S: ["#6e625c", "#766a64"],
  }[kind] || ["#4a7a45", "#527f4a"];
  ctx.fillStyle = v > 0.5 ? base[0] : base[1];
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = "rgba(16,20,36,0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (kind === "." || kind === "V" || kind === "R") {
    ctx.strokeStyle = "rgba(20,60,28,0.5)"; ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const gx = px + 8 + hash2(x, y, i + 3) * (TILE - 16);
      const gy = py + 10 + hash2(y, x, i + 7) * (TILE - 18);
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 6); ctx.stroke();
    }
    if (v > 0.82 && kind === ".") {
      ctx.fillStyle = "#f6d47c";
      ctx.beginPath(); ctx.arc(px + 12 + v * 30, py + 14 + v * 24, 2.4, 0, 7); ctx.fill();
    }
  }
  if (kind === "R") {
    ctx.fillStyle = "rgba(60,48,30,0.35)";
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(px + 8 + hash2(x, y, i) * 42, py + 10 + hash2(y, x, i + 2) * 38, 4, 2.4, 0, 0, 7);
      ctx.fill();
    }
  }
  if (kind === "F") {
    drawPine(ctx, px + 16, py + 30, 1.05, false);
    drawPine(ctx, px + 40, py + 22, 0.85, true);
    drawPine(ctx, px + 33, py + 42, 0.95, false);
  }
  if (kind === "H") {
    ctx.fillStyle = "rgba(90,84,58,0.85)";
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 46); ctx.lineTo(cx, py + 12); ctx.lineTo(px + 52, py + 46);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e8e2cc";
    ctx.beginPath();
    ctx.moveTo(cx - 8, py + 25); ctx.lineTo(cx, py + 12); ctx.lineTo(cx + 8, py + 25);
    ctx.lineTo(cx + 3, py + 29); ctx.lineTo(cx - 3, py + 27);
    ctx.closePath(); ctx.fill();
    text(ctx, "+HIT", px + TILE - 4, py + 13, 9, "rgba(243,234,216,0.85)", "right", "bold");
  }
  if (kind === "W" || kind === "B") {
    ctx.strokeStyle = "rgba(190,225,255,0.55)"; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 16 + Math.sin(time / 700 + x + i) * 1.6;
      ctx.beginPath();
      ctx.moveTo(px + 6, wy);
      ctx.quadraticCurveTo(px + 18, wy - 4, px + 30, wy);
      ctx.quadraticCurveTo(px + 42, wy + 4, px + 52, wy);
      ctx.stroke();
    }
  }
  if (kind === "B") {
    ctx.fillStyle = "#9a6f3f";
    ctx.fillRect(px + 2, py + 12, TILE - 4, TILE - 24);
    ctx.strokeStyle = "#5f4023"; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 8 + i * 11, py + 12); ctx.lineTo(px + 8 + i * 11, py + TILE - 12);
      ctx.stroke();
    }
    ctx.fillStyle = "#a87a46";
    ctx.fillRect(px + 2, py + 9, TILE - 4, 5);
    ctx.fillRect(px + 2, py + TILE - 14, TILE - 4, 5);
  }
  if (kind === "T") {
    ctx.fillStyle = "#8d8fa3"; ctx.fillRect(cx - 13, py + 18, 26, 32);
    ctx.fillStyle = "#6f7186";
    for (let i = 0; i < 3; i++) ctx.fillRect(cx - 15 + i * 11, py + 10, 8, 10);
    ctx.fillStyle = "#3c3f55"; ctx.fillRect(cx - 4, py + 34, 8, 16);
    ctx.fillStyle = EMBER;
    ctx.beginPath();
    ctx.moveTo(cx, py + 2); ctx.lineTo(cx + 13, py + 6); ctx.lineTo(cx, py + 11);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#d8d2ba"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, py + 2); ctx.lineTo(cx, py + 12); ctx.stroke();
  }
  if (kind === "V") {
    ctx.fillStyle = "#cdbb96"; ctx.fillRect(cx - 15, py + 26, 30, 20);
    ctx.fillStyle = "#a84f35";
    ctx.beginPath();
    ctx.moveTo(cx - 19, py + 27); ctx.lineTo(cx, py + 12); ctx.lineTo(cx + 19, py + 27);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#4a3421"; ctx.fillRect(cx - 4, py + 34, 8, 12);
    ctx.fillStyle = "#ffe9a8"; ctx.fillRect(cx - 12, py + 31, 6, 6); ctx.fillRect(cx + 7, py + 31, 6, 6);
  }
  if (kind === "M") {
    ctx.fillStyle = "#4c4a57";
    ctx.beginPath();
    ctx.moveTo(px + 2, py + 50); ctx.lineTo(px + 20, py + 14); ctx.lineTo(px + 34, py + 38);
    ctx.lineTo(px + 44, py + 20); ctx.lineTo(px + 56, py + 50);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e8e6f0";
    ctx.beginPath();
    ctx.moveTo(px + 15, py + 24); ctx.lineTo(px + 20, py + 14); ctx.lineTo(px + 26, py + 25);
    ctx.lineTo(px + 20, py + 28); ctx.closePath(); ctx.fill();
  }
  if (kind === "S") {
    ctx.fillStyle = "rgba(30,26,28,0.4)";
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(px + 8 + hash2(x, y, i + 11) * 42, py + 8 + hash2(y, x, i + 5) * 42, 2 + v * 2, 0, 7);
      ctx.fill();
    }
    if (v > 0.6) {
      ctx.fillStyle = "rgba(255,122,60,0.75)";
      ctx.beginPath(); ctx.arc(cx + (v - 0.7) * 40, cy, 2.2, 0, 7); ctx.fill();
    }
  }
}

// ---------- unit tokens & weapon glyphs ----------

const CLASS_COLORS = {
  blade: "#d9e6ff", lancer: "#ffe3b3", archer: "#c9f2c0", mage: "#ffc4a3",
  cleric: "#fff3c4", rider: "#ffd9ec", brute: "#f0b8a8", wraith: "#d8c9ff",
};

export function drawGlyph(ctx, glyph, cx, cy, s, color) {
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.6 * s;
  ctx.lineCap = "round";
  if (glyph === "sword") {
    ctx.beginPath(); ctx.moveTo(cx - 8 * s, cy + 8 * s); ctx.lineTo(cx + 7 * s, cy - 7 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 7 * s, cy - 11 * s); ctx.lineTo(cx + 11 * s, cy - 7 * s); ctx.lineTo(cx + 7 * s, cy - 7 * s); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx - 4 * s, cy + 2 * s); ctx.lineTo(cx + 2 * s, cy + 8 * s); ctx.stroke();
  } else if (glyph === "spear") {
    ctx.beginPath(); ctx.moveTo(cx - 9 * s, cy + 10 * s); ctx.lineTo(cx + 6 * s, cy - 5 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 12 * s, cy - 12 * s); ctx.lineTo(cx + 4 * s, cy - 4 * s); ctx.lineTo(cx + 11 * s, cy - 3 * s); ctx.closePath(); ctx.fill();
  } else if (glyph === "bow") {
    ctx.beginPath(); ctx.arc(cx - 2 * s, cy, 11 * s, -1.15, 1.15); ctx.stroke();
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.moveTo(cx - 2 * s + Math.cos(-1.15) * 11 * s, cy + Math.sin(-1.15) * 11 * s);
    ctx.lineTo(cx - 2 * s + Math.cos(1.15) * 11 * s, cy + Math.sin(1.15) * 11 * s);
    ctx.stroke();
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath(); ctx.moveTo(cx - 10 * s, cy); ctx.lineTo(cx + 10 * s, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 13 * s, cy); ctx.lineTo(cx + 7 * s, cy - 3.4 * s); ctx.lineTo(cx + 7 * s, cy + 3.4 * s); ctx.closePath(); ctx.fill();
  } else if (glyph === "flame") {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 13 * s);
    ctx.quadraticCurveTo(cx + 9 * s, cy - 2 * s, cx + 6 * s, cy + 6 * s);
    ctx.quadraticCurveTo(cx + 3 * s, cy + 12 * s, cx, cy + 12 * s);
    ctx.quadraticCurveTo(cx - 7 * s, cy + 11 * s, cx - 7 * s, cy + 3 * s);
    ctx.quadraticCurveTo(cx - 7 * s, cy - 4 * s, cx - 2 * s, cy - 7 * s);
    ctx.quadraticCurveTo(cx - 2 * s, cy - 11 * s, cx, cy - 13 * s);
    ctx.fill();
  } else if (glyph === "cross") {
    ctx.fillRect(cx - 2.6 * s, cy - 12 * s, 5.2 * s, 24 * s);
    ctx.fillRect(cx - 9 * s, cy - 5 * s, 18 * s, 5.2 * s);
  } else if (glyph === "axe") {
    ctx.beginPath(); ctx.moveTo(cx - 7 * s, cy + 11 * s); ctx.lineTo(cx + 5 * s, cy - 9 * s); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 2 * s, cy - 12 * s);
    ctx.quadraticCurveTo(cx + 14 * s, cy - 8 * s, cx + 12 * s, cy + 3 * s);
    ctx.quadraticCurveTo(cx + 6 * s, cy - 1 * s, cx + 3 * s, cy - 3 * s);
    ctx.closePath(); ctx.fill();
  }
}

function drawUnit(ctx, unit, time, opts = {}) {
  const { x: cx, y: cy } = tileCenter(unit.x, unit.y);
  const bob = unit.alive && !unit.acted ? Math.sin(time / 480 + unit.uid * 1.7) * 1.6 : 0;
  const px = cx + (opts.dx || 0), py = cy + bob + (opts.dy || 0);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 21, 17, 5.5, 0, 0, 7); ctx.fill();
  const sideColor = unit.side === "player" ? BLUE : RED;
  const r = unit.boss ? 23 : 20;
  const grad = ctx.createRadialGradient(px - 6, py - 8, 4, px, py, r + 4);
  grad.addColorStop(0, unit.acted ? "#565d80" : "#39406b");
  grad.addColorStop(1, unit.acted ? "#333856" : "#1d2242");
  ctx.beginPath(); ctx.arc(px, py, r, 0, 7);
  ctx.fillStyle = grad; ctx.fill();
  ctx.lineWidth = unit.boss ? 4 : 3;
  ctx.strokeStyle = unit.acted ? "#6d7396" : sideColor; ctx.stroke();
  ctx.beginPath(); ctx.arc(px, py, r - 4.5, 0, 7);
  ctx.strokeStyle = "rgba(243,234,216,0.28)"; ctx.lineWidth = 1.2; ctx.stroke();
  drawGlyph(ctx, unit.glyph, px, py - 1, 0.92,
    unit.acted ? "#9aa0bd" : CLASS_COLORS[unit.cls] || INK);
  if (unit.boss) {
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(px - 11, py - r - 2); ctx.lineTo(px - 11, py - r - 10);
    ctx.lineTo(px - 4, py - r - 4); ctx.lineTo(px, py - r - 12);
    ctx.lineTo(px + 4, py - r - 4); ctx.lineTo(px + 11, py - r - 10);
    ctx.lineTo(px + 11, py - r - 2); ctx.closePath(); ctx.fill();
  }
  // HP bar
  const bw = 40, bx = cx - bw / 2, by = cy + 23;
  ctx.fillStyle = "rgba(10,12,24,0.8)"; ctx.fillRect(bx - 1, by - 1, bw + 2, 7);
  const frac = clamp(unit.hp / unit.maxHp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? "#57d977" : frac > 0.25 ? "#f2b04e" : "#ff5a5a";
  ctx.fillRect(bx, by, bw * frac, 5);
  text(ctx, `${unit.hp}`, cx, by + 16, 10.5, INK, "center", "bold");
  // level pips + buff / cooldown markers
  for (let i = 0; i < Math.min(5, unit.level); i++) {
    ctx.fillStyle = GOLD;
    ctx.beginPath(); ctx.arc(px - r + 4 + i * 6, py - r + 2, 2.1, 0, 7); ctx.fill();
  }
  if (unit.buffAtk > 0) text(ctx, "ATK+", px + r - 2, py - r + 4, 9.5, "#ffd76e", "right", "bold");
  if (unit.cooldown === 0 && !unit.acted && unit.side === "player") {
    ctx.fillStyle = EMBER;
    ctx.beginPath(); ctx.arc(px + r - 3, py + r - 5, 3.4, 0, 7); ctx.fill();
    ctx.strokeStyle = "#ffe1ae"; ctx.lineWidth = 1; ctx.stroke();
  }
}

// ---------- battle screen ----------

function drawHighlights(ctx, state, time) {
  const { battle, selected, reachable, hover, mode } = state;
  if (selected && reachable && battle.phase === "player") {
    for (const node of reachable.values()) {
      const px = OX + node.x * TILE, py = OY + node.y * TILE;
      const isStart = node.x === selected.x && node.y === selected.y;
      ctx.fillStyle = isStart ? "rgba(242,176,78,0.4)" : "rgba(78,163,255,0.34)";
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "rgba(160,205,255,0.75)"; ctx.lineWidth = 1.4;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
    }
    // enemies attackable from the hovered / current tile glow red
    const from = hover && reachable.has(`${hover.x},${hover.y}`) ? hover : selected;
    for (const foe of targetsInRange(battle, selected, from.x, from.y)) {
      const { x: cx, y: cy } = tileCenter(foe.x, foe.y);
      ctx.strokeStyle = `rgba(255,90,90,${0.65 + Math.sin(time / 220) * 0.3})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, 26, 0, 7); ctx.stroke();
      text(ctx, "ATK", cx, cy - 30, 11, "#ff8a8a", "center", "bold");
    }
    if (state.path && state.path.length > 1) {
      ctx.fillStyle = "rgba(255,225,174,0.95)";
      for (const step of state.path.slice(1)) {
        const { x: cx, y: cy } = tileCenter(step.x, step.y);
        ctx.beginPath(); ctx.arc(cx, cy, 4.5, 0, 7); ctx.fill();
      }
    }
  }
  if (mode === "ability" && selected) {
    const ability = CLASSES[selected.cls].ability;
    const range = ability.kind === "heal" ? 2 : ability.kind === "blast" ? 3 : 1;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (Math.abs(x - selected.x) + Math.abs(y - selected.y) <= range) {
        ctx.fillStyle = "rgba(255,122,60,0.3)";
        ctx.fillRect(OX + x * TILE + 2, OY + y * TILE + 2, TILE - 4, TILE - 4);
      }
    }
  }
  if (hover) {
    ctx.strokeStyle = "#ffe1ae"; ctx.lineWidth = 2.4;
    ctx.strokeRect(OX + hover.x * TILE + 1.5, OY + hover.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  if (selected) {
    const { x: cx, y: cy } = tileCenter(selected.x, selected.y);
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    const r = 27 + Math.sin(time / 260) * 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
  }
}

function unitCard(ctx, unit, x, y, w) {
  const c = CLASSES[unit.cls];
  drawGlyph(ctx, unit.glyph, x + 24, y + 26, 1.25, CLASS_COLORS[unit.cls]);
  text(ctx, unit.name, x + 50, y + 24, 21, INK, "left", "bold");
  text(ctx, `${c.title} · Lv ${unit.level}${unit.boss ? " · BOSS" : ""}`, x + 50, y + 44, 13.5, DIM);
  const frac = clamp(unit.hp / unit.maxHp, 0, 1);
  ctx.fillStyle = "rgba(10,12,24,0.85)"; ctx.fillRect(x + 8, y + 52, w - 16, 14);
  ctx.fillStyle = frac > 0.5 ? "#57d977" : frac > 0.25 ? GOLD : RED;
  ctx.fillRect(x + 9, y + 53, (w - 18) * frac, 12);
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + w / 2 + 1, y + 63.5, 11.5, "#10131f", "center", "bold");
  text(ctx, `HP ${unit.hp} / ${unit.maxHp}`, x + w / 2, y + 62.5, 11.5, INK, "center", "bold");
  const stats = [
    ["ATK", unit.atk + unit.buffAtk], ["DEF", unit.def], ["SPD", unit.spd],
    ["SKL", unit.skl], ["MOV", unit.move],
    ["RNG", unit.minRange === unit.maxRange ? unit.maxRange : `${unit.minRange}-${unit.maxRange}`],
  ];
  stats.forEach(([label, value], i) => {
    const sx = x + 12 + (i % 3) * ((w - 20) / 3);
    const sy = y + 86 + Math.floor(i / 3) * 22;
    text(ctx, label, sx, sy, 12, DIM, "left", "bold");
    text(ctx, `${value}`, sx + 40, sy, 15, INK, "left", "bold");
  });
  if (unit.side === "player") {
    ctx.fillStyle = "rgba(10,12,24,0.85)"; ctx.fillRect(x + 8, y + 122, w - 16, 8);
    ctx.fillStyle = GOLD; ctx.fillRect(x + 9, y + 123, (w - 18) * (unit.xp / 100), 6);
    text(ctx, `XP ${unit.xp} / 100`, x + w - 10, y + 118, 11, DIM, "right");
  }
  text(ctx, `${c.ability.name}${unit.cooldown > 0 ? ` (ready in ${unit.cooldown})` : " — READY"}`,
    x + 10, y + 148, 14, unit.cooldown > 0 ? DIM : EMBER, "left", "bold");
  text(ctx, c.ability.text, x + 10, y + 166, 12.5, DIM);
  text(ctx, c.blurb, x + 10, y + 184, 12.5, "#7d84a8");
}

function drawSidePanel(ctx, state) {
  const { battle, selected, hoverUnit } = state;
  const x = PANEL_X, w = W - PANEL_X - 18;
  panel(ctx, x, OY, w, ROWS * TILE);
  text(ctx, battle.mission.name, x + 14, OY + 28, 17.5, GOLD, "left", "bold");
  text(ctx, battle.mission.objective, x + 14, OY + 49, 13, DIM);
  const phaseText = battle.over ? battle.over.toUpperCase()
    : battle.phase === "player" ? `TURN ${battle.turn} — YOUR MOVE` : `TURN ${battle.turn} — ENEMY`;
  rr(ctx, x + 14, OY + 58, w - 28, 30, 8);
  ctx.fillStyle = battle.phase === "player" ? "rgba(46,90,160,0.85)" : "rgba(150,48,48,0.85)";
  ctx.fill();
  text(ctx, phaseText, x + w / 2, OY + 79, 16, INK, "center", "bold");
  text(ctx, `Heroes ${living(battle, "player").length}   ·   Enemies ${living(battle, "enemy").length}   ·   Par ${battle.mission.par} turns`,
    x + w / 2, OY + 106, 12.5, DIM, "center");

  const focus = hoverUnit || selected;
  if (focus) unitCard(ctx, focus, x + 8, OY + 114, w - 16);
  else {
    text(ctx, "Select a blue hero.", x + 16, OY + 150, 16, INK, "left", "bold");
    text(ctx, "Blue tiles are its move range.", x + 16, OY + 174, 13.5, DIM);
    text(ctx, "Red rings mark enemies it can strike.", x + 16, OY + 194, 13.5, DIM);
    text(ctx, "Forest and hills give cover; high", x + 16, OY + 222, 13.5, DIM);
    text(ctx, "ground sharpens aim. Villages and", x + 16, OY + 242, 13.5, DIM);
    text(ctx, "watchtowers mend wounds each turn.", x + 16, OY + 262, 13.5, DIM);
  }

  // Combat forecast when hovering an enemy the selected hero can hit.
  let fy = OY + 332;
  if (selected && hoverUnit && hoverUnit.side === "enemy" && battle.phase === "player") {
    const from = state.hover && state.reachable?.has(`${state.hover.x},${state.hover.y}`)
      ? state.hover : selected;
    const saved = { x: selected.x, y: selected.y };
    selected.x = from.x; selected.y = from.y;
    const f = forecast(battle, selected, hoverUnit);
    selected.x = saved.x; selected.y = saved.y;
    rr(ctx, x + 12, fy - 22, w - 24, 74, 9);
    ctx.fillStyle = "rgba(70,32,32,0.9)"; ctx.fill();
    ctx.strokeStyle = "rgba(255,138,138,0.6)"; ctx.stroke();
    text(ctx, `FORECAST  ${selected.name} → ${hoverUnit.name}`, x + w / 2, fy, 13.5, "#ffb3b3", "center", "bold");
    text(ctx, `Damage ${f.dmg}${f.doubles ? " ×2 (speed)" : ""}   Hit ${f.hit}%   Crit ${f.crit}%`,
      x + w / 2, fy + 22, 14.5, INK, "center", "bold");
    text(ctx, f.counter
      ? `Counter: ${f.counter.dmg} dmg at ${f.counter.hit}%`
      : "No counter — safe strike",
      x + w / 2, fy + 42, 13, DIM, "center");
    fy += 62;
  }

  // Action buttons
  const by = OY + ROWS * TILE - 104;
  const ability = selected ? CLASSES[selected.cls].ability : null;
  drawButton(ctx, state, "ability", x + 14, by, (w - 36) / 2, 40,
    ability ? `✦ ${ability.name}` : "✦ Ability",
    { disabled: !selected || selected.acted || selected.cooldown > 0 || battle.phase !== "player", size: 14.5 });
  drawButton(ctx, state, "wait", x + 22 + (w - 36) / 2, by, (w - 36) / 2, 40, "Wait",
    { disabled: !selected || selected.acted || battle.phase !== "player" });
  drawButton(ctx, state, "undo", x + 14, by + 48, (w - 36) / 2, 40, "↩ Undo move",
    { disabled: !state.undo || battle.phase !== "player", size: 14.5 });
  drawButton(ctx, state, "endturn", x + 22 + (w - 36) / 2, by + 48, (w - 36) / 2, 40,
    "End Turn ⏎", { primary: true, disabled: battle.phase !== "player" || !!battle.over, size: 15.5 });

  // Turn order + log sit between the card and the buttons.
  const oy = Math.max(fy + 2, OY + 396);
  text(ctx, "TURN ORDER (by speed)", x + 14, oy, 11.5, DIM, "left", "bold");
  const order = battle.units.filter((u) => u.alive).sort((a, b) => b.spd - a.spd).slice(0, 9);
  order.forEach((u, i) => {
    const ox = x + 16 + i * 42;
    ctx.beginPath(); ctx.arc(ox + 14, oy + 22, 14, 0, 7);
    ctx.fillStyle = u.acted ? "#333856" : "#232a4d"; ctx.fill();
    ctx.strokeStyle = u.side === "player" ? BLUE : RED; ctx.lineWidth = 2; ctx.stroke();
    drawGlyph(ctx, u.glyph, ox + 14, oy + 22, 0.62, u.acted ? "#7d84a8" : CLASS_COLORS[u.cls]);
  });
  const logLines = battle.log.slice(-2);
  logLines.forEach((line, i) => {
    const clipped = line.length > 52 ? `${line.slice(0, 51)}…` : line;
    text(ctx, clipped, x + 14, oy + 54 + i * 16, 12, i === logLines.length - 1 ? INK : DIM);
  });
}

function drawTopBar(ctx, state) {
  const { battle } = state;
  ctx.fillStyle = "rgba(16,19,36,0.94)";
  ctx.fillRect(0, 0, W, 72);
  ctx.fillStyle = GOLD; ctx.fillRect(0, 71, W, 2);
  drawGlyph(ctx, "flame", 40, 36, 1.5, EMBER);
  text(ctx, "EMBERFALL TACTICS", 66, 45, 27, INK, "left", "bold");
  if (battle) {
    text(ctx, `${battle.mission.name}  ·  Turn ${battle.turn}`, 470, 45, 17, DIM);
  }
  drawButton(ctx, state, "help", W - 330, 16, 96, 40, "? Help");
  drawButton(ctx, state, "mute", W - 222, 16, 96, 40, state.muted ? "🔇 Muted" : "🔊 Sound");
  drawButton(ctx, state, "menu", W - 114, 16, 96, 40, "☰ Menu");
}

function drawFloaters(ctx, state) {
  for (const f of state.floaters) {
    const alpha = clamp(1 - f.age / 1400, 0, 1);
    ctx.globalAlpha = alpha;
    text(ctx, f.text, f.x, f.y - f.age / 22, f.big ? 26 : 19, f.color, "center", "bold");
    ctx.globalAlpha = 1;
  }
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
}

export function drawBattle(ctx, state, time) {
  const { battle } = state;
  ctx.fillStyle = "#10131f"; ctx.fillRect(0, 0, W, H);
  // board frame
  rr(ctx, OX - 8, OY - 8, COLS * TILE + 16, ROWS * TILE + 16, 14);
  ctx.fillStyle = "#232a4d"; ctx.fill();
  ctx.strokeStyle = "rgba(242,176,78,0.45)"; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) drawTile(ctx, battle, x, y, time);
  drawHighlights(ctx, state, time);
  const sorted = [...battle.units].filter((u) => u.alive).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const off = state.unitOffsets.get(u.uid) || { dx: 0, dy: 0 };
    drawUnit(ctx, u, time, off);
  }
  // terrain tooltip for the hovered tile
  if (state.hover && !state.hoverUnit) {
    const t = terrainAt(battle, state.hover.x, state.hover.y);
    const label = `${t.name}${t.def ? ` · DEF +${t.def}` : ""}${t.avo ? ` · AVO ${t.avo > 0 ? "+" : ""}${t.avo}` : ""}${t.hit ? ` · HIT +${t.hit}` : ""}${t.heal ? ` · heals ${t.heal}` : ""}`;
    const { x: cx, y: cy } = tileCenter(state.hover.x, state.hover.y);
    ctx.font = "bold 12.5px Georgia, serif";
    const tw = ctx.measureText(label).width + 18;
    rr(ctx, clamp(cx - tw / 2, OX, OX + COLS * TILE - tw), cy - TILE / 2 - 30, tw, 22, 6);
    ctx.fillStyle = "rgba(16,19,36,0.92)"; ctx.fill();
    text(ctx, label, clamp(cx, OX + tw / 2, OX + COLS * TILE - tw / 2), cy - TILE / 2 - 15, 12.5, INK, "center", "bold");
  }
  drawSidePanel(ctx, state);
  drawTopBar(ctx, state);
  if (state.banner) {
    const a = clamp(1 - Math.abs(state.banner.age - 800) / 900, 0, 1);
    ctx.globalAlpha = a;
    rr(ctx, W / 2 - 280, 300, 560, 92, 16);
    ctx.fillStyle = state.banner.color; ctx.fill();
    ctx.strokeStyle = "#ffe1ae"; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, state.banner.text, W / 2, 358, 40, INK, "center", "bold");
    ctx.globalAlpha = 1;
  }
  drawFloaters(ctx, state);
  if (state.help) drawHelp(ctx, state);
  if (state.paused) drawPause(ctx, state);
}

// ---------- menu screens ----------

function backdrop(ctx, state, time) {
  ctx.fillStyle = "#10131f"; ctx.fillRect(0, 0, W, H);
  const fake = state.backdropBattle;
  if (fake) {
    ctx.save();
    ctx.translate(120, 40); ctx.scale(1.28, 1.28);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) drawTile(ctx, fake, x, y, time);
    for (const u of fake.units.filter((u) => u.alive)) drawUnit(ctx, u, time);
    ctx.restore();
  }
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, "rgba(13,16,32,0.72)");
  grad.addColorStop(0.55, "rgba(13,16,32,0.55)");
  grad.addColorStop(1, "rgba(13,16,32,0.92)");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // drifting embers
  for (let i = 0; i < 46; i++) {
    const ex = (hash2(i, 3) * W + Math.sin(time / 900 + i) * 22 + W) % W;
    const ey = H - ((hash2(i, 7) * H + time / (26 + (i % 5) * 7)) % (H + 40));
    ctx.fillStyle = `rgba(255,${140 + (i % 4) * 24},60,${0.35 + hash2(i, 9) * 0.5})`;
    ctx.beginPath(); ctx.arc(ex, ey, 1.4 + hash2(i, 5) * 2.2, 0, 7); ctx.fill();
  }
}

export function drawTitle(ctx, state, time) {
  backdrop(ctx, state, time);
  drawGlyph(ctx, "flame", W / 2, 84, 2.3, EMBER);
  text(ctx, "EMBERFALL", W / 2, 212, 84, INK, "center", "bold");
  text(ctx, "T A C T I C S", W / 2, 262, 40, GOLD, "center", "bold");
  text(ctx, "Six heroes. Three battlefields. Every move matters.",
    W / 2, 302, 20, DIM, "center");
  text(ctx, "Grid tactics with terrain cover, weapon triangles, abilities,",
    W / 2, 330, 16.5, DIM, "center");
  text(ctx, "combat forecasts, levelling heroes and an enemy that hunts.",
    W / 2, 353, 16.5, DIM, "center");
  drawButton(ctx, state, "play", W / 2 - 170, 386, 340, 58, "⚔  Choose a Mission", { primary: true, size: 21 });
  drawButton(ctx, state, "howto", W / 2 - 170, 458, 164, 48, "? How to Play", { size: 16 });
  drawButton(ctx, state, "mute", W / 2 + 6, 458, 164, 48, state.muted ? "🔇 Muted" : "🔊 Sound", { size: 16 });
  // squad showcase
  SQUAD.forEach((hero, i) => {
    const x = 92 + i * 186, y = 548;
    panel(ctx, x, y, 172, 128, "rgba(23,27,48,0.88)");
    drawGlyph(ctx, CLASSES[hero.cls].glyph, x + 86, y + 40, 1.7, CLASS_COLORS[hero.cls]);
    text(ctx, hero.name, x + 86, y + 84, 19, INK, "center", "bold");
    text(ctx, CLASSES[hero.cls].title, x + 86, y + 106, 13.5, GOLD, "center");
  });
  text(ctx, "Mouse or keyboard · Arrows + Enter · E end turn · U undo · H help · Esc pause",
    W / 2, 706, 13.5, "#7d84a8", "center");
  if (state.help) drawHelp(ctx, state);
}

function drawMinimap(ctx, mission, x, y, scale) {
  const colors = { ".": "#4a7a45", R: "#8a7a56", F: "#2e5c3a", H: "#7d8a52", W: "#2c5f8a", B: "#a87a46", T: "#8d8fa3", V: "#cdbb96", M: "#5d5a66", S: "#6e625c" };
  mission.map.forEach((row, ry) => {
    [...row].forEach((ch, rx) => {
      ctx.fillStyle = colors[ch] || "#4a7a45";
      ctx.fillRect(x + rx * scale, y + ry * scale, scale - 1, scale - 1);
    });
  });
  for (const e of mission.enemies) {
    ctx.fillStyle = e.boss ? GOLD : RED;
    ctx.beginPath();
    ctx.arc(x + e.x * scale + scale / 2, y + e.y * scale + scale / 2, scale / 2.6, 0, 7);
    ctx.fill();
  }
}

export function drawMissions(ctx, state, time) {
  backdrop(ctx, state, time);
  text(ctx, "Choose a Mission", W / 2, 84, 46, INK, "center", "bold");
  text(ctx, "Heroes keep their levels between missions. The fallen are injured and sit out the next battle.",
    W / 2, 116, 16, DIM, "center");
  MISSIONS.forEach((mission, i) => {
    const x = 70 + i * 392, y = 148, w = 368, h = 402;
    const cleared = state.campaign.cleared.includes(mission.id);
    panel(ctx, x, y, w, h, "rgba(23,27,48,0.94)");
    text(ctx, mission.name, x + w / 2, y + 38, 20, GOLD, "center", "bold");
    drawMinimap(ctx, mission, x + (w - COLS * 21) / 2, y + 56, 21);
    text(ctx, mission.intro, x + w / 2, y + 298, 14.5, DIM, "center");
    text(ctx, `Objective: ${mission.objective}`, x + w / 2, y + 324, 14, INK, "center");
    text(ctx, `${mission.enemies.length} enemies · par ${mission.par} turns${cleared ? " · CLEARED ✓" : ""}`,
      x + w / 2, y + 348, 14, cleared ? "#57d977" : DIM, "center", "bold");
    drawButton(ctx, state, `mission-${i}`, x + 54, y + h - 52, w - 108, 42,
      cleared ? "↻ Replay Mission" : "⚔ Begin Battle", { primary: !cleared, size: 17 });
  });
  // roster strip
  const y = 578;
  panel(ctx, 70, y, W - 140, 104, "rgba(23,27,48,0.94)");
  text(ctx, "YOUR SQUAD", 92, y + 30, 13, DIM, "left", "bold");
  SQUAD.forEach((hero, i) => {
    const saved = state.campaign.heroes[hero.id];
    const x = 92 + i * 186;
    drawGlyph(ctx, CLASSES[hero.cls].glyph, x + 20, y + 62, 1.15,
      saved.injured > 0 ? "#7d84a8" : CLASS_COLORS[hero.cls]);
    text(ctx, hero.name, x + 44, y + 58, 17, saved.injured > 0 ? DIM : INK, "left", "bold");
    text(ctx, saved.injured > 0 ? "INJURED — resting" : `${CLASSES[hero.cls].title} · Lv ${saved.level}`,
      x + 44, y + 79, 12.5, saved.injured > 0 ? RED : DIM);
  });
  drawButton(ctx, state, "back", 70, 22, 110, 40, "← Back");
  drawButton(ctx, state, "reset", W - 210, 22, 140, 40, "Reset Squad", { size: 14 });
  if (state.help) drawHelp(ctx, state);
}

export function drawEnd(ctx, state, time) {
  const { battle } = state;
  const won = battle.over === "victory";
  backdrop(ctx, state, time);
  drawGlyph(ctx, won ? "flame" : "sword", W / 2, 96, 2.1, won ? GOLD : "#8f97bd");
  text(ctx, won ? "VICTORY" : "DEFEAT", W / 2, 216, 72, won ? GOLD : "#c8cde6", "center", "bold");
  text(ctx, won
    ? `${battle.mission.name} is yours in ${battle.turn} turns (par ${battle.mission.par}).`
    : `The squad was driven from ${battle.mission.name.split("· ")[1] || "the field"}.`,
    W / 2, 256, 19, DIM, "center");
  const stars = won ? (battle.turn <= battle.mission.par ? 3 : battle.turn <= battle.mission.par + 3 ? 2 : 1) : 0;
  text(ctx, "★".repeat(stars) + "☆".repeat(3 - stars), W / 2, 302, 40, GOLD, "center");
  panel(ctx, W / 2 - 330, 330, 660, 196, "rgba(23,27,48,0.94)");
  text(ctx, `Enemies defeated ${battle.kills}    ·    Heroes fallen ${battle.losses}    ·    Turns ${battle.turn}`,
    W / 2, 368, 17, INK, "center", "bold");
  const heroes = battle.units.filter((u) => u.side === "player");
  heroes.forEach((u, i) => {
    const x = W / 2 - 300 + (i % 3) * 210;
    const y = 404 + Math.floor(i / 3) * 58;
    drawGlyph(ctx, u.glyph, x + 18, y + 8, 1.0, u.alive ? CLASS_COLORS[u.cls] : "#5d6284");
    text(ctx, u.name, x + 42, y + 4, 16.5, u.alive ? INK : DIM, "left", "bold");
    text(ctx, u.alive ? `Lv ${u.level} · HP ${u.hp}/${u.maxHp} · XP ${u.xp}` : "Injured — rests next mission",
      x + 42, y + 24, 12.5, u.alive ? DIM : RED);
  });
  const nextIndex = battle.missionIndex + 1;
  if (won && nextIndex < MISSIONS.length) {
    drawButton(ctx, state, `mission-${nextIndex}`, W / 2 - 330, 556, 320, 54,
      "⚔ Next Mission", { primary: true, size: 19 });
    drawButton(ctx, state, "missions", W / 2 + 10, 556, 320, 54, "Mission Select", { size: 18 });
  } else if (won) {
    text(ctx, "The Cinder Lord has fallen. The valley is free — campaign complete!",
      W / 2, 552, 18, GOLD, "center", "bold");
    drawButton(ctx, state, "missions", W / 2 - 170, 574, 340, 54, "Mission Select", { primary: true, size: 19 });
  } else {
    drawButton(ctx, state, `mission-${battle.missionIndex}`, W / 2 - 330, 556, 320, 54,
      "↻ Retry Mission", { primary: true, size: 19 });
    drawButton(ctx, state, "missions", W / 2 + 10, 556, 320, 54, "Mission Select", { size: 18 });
  }
  if (state.help) drawHelp(ctx, state);
}

export function drawHelp(ctx, state) {
  ctx.fillStyle = "rgba(8,10,20,0.78)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 430, 66, 860, 588, "rgba(23,27,48,0.98)");
  text(ctx, "How to Play Emberfall Tactics", W / 2, 118, 32, GOLD, "center", "bold");
  const lines = [
    ["Goal", "Rout the enemy force on each map. Clear all three missions to free the valley."],
    ["Your turn", "Click a blue hero: blue tiles are its move range (terrain costs movement)."],
    ["", "Click a tile to move there, then click a red-ringed enemy to attack it."],
    ["Forecast", "Hover an enemy to see damage, hit %, crit % and the counter before you commit."],
    ["Terrain", "Pinewood +DEF/ evasion · Hills +HIT · Watchtower/Village heal each turn."],
    ["", "Rivers and crags block movement; bridges cross the river."],
    ["Triangle", "Blade beats axe, axe beats lance, lance beats blade (± damage and accuracy)."],
    ["Speed", "A unit 4+ SPD faster strikes twice. Bows strike at range 2-3, tomes at 1-2."],
    ["Abilities", "Each hero has a signature ability (ember dot = ready): Whirlwind, Charge,"],
    ["", "Arrow Rain, Ember Nova, Greater Mend, Rallying Horn."],
    ["Growth", "Hits and kills earn XP; level-ups raise stats. Fallen heroes are injured,"],
    ["", "miss the next mission, then return — nobody dies for good."],
    ["Keys", "Arrows/WASD cursor · Enter/Space select · E end turn · U undo move ·"],
    ["", "Tab next hero · H help · Esc pause · M mute."],
  ];
  lines.forEach(([head, body], i) => {
    const y = 158 + i * 30;
    if (head) text(ctx, head, W / 2 - 392, y, 16, GOLD, "left", "bold");
    text(ctx, body, W / 2 - 262, y, 16, INK);
  });
  drawButton(ctx, state, "closehelp", W / 2 - 110, 592, 220, 44, "Close (H)", { primary: true });
}

export function drawPause(ctx, state) {
  ctx.fillStyle = "rgba(8,10,20,0.72)"; ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 210, 196, 420, 330, "rgba(23,27,48,0.98)");
  text(ctx, "Paused", W / 2, 262, 40, INK, "center", "bold");
  drawButton(ctx, state, "resume", W / 2 - 140, 292, 280, 50, "▶ Resume", { primary: true, size: 18 });
  drawButton(ctx, state, "help", W / 2 - 140, 356, 280, 50, "? How to Play", { size: 17 });
  drawButton(ctx, state, "missions", W / 2 - 140, 420, 280, 50, "Mission Select", { size: 17 });
}
