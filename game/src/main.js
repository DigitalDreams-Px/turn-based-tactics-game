// Emberfall Tactics controller: input, turn flow, enemy-phase animation,
// campaign persistence and the staged states used for screenshots.

import { COLS, ROWS, CLASSES, MISSIONS } from "./data.js";
import {
  createBattle, freshCampaign, settleCampaign, reachableTiles, pathTo,
  moveUnit, resolveAttack, useAbility, targetsInRange, unitAt, living,
  endPlayerTurn, beginPhase, aiAct, checkEnd,
} from "./engine.js";
import {
  W, H, TILE, OX, OY, tileCenter,
  drawTitle, drawMissions, drawBattle, drawEnd,
} from "./render.js";
import { sfx, setMuted, isMuted, startDrone } from "./audio.js";
import { keyOf, manhattan } from "./rng.js";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const params = new URLSearchParams(location.search);
const seed = Number(params.get("seed") || 1);

function loadCampaign() {
  try {
    const raw = localStorage.getItem("emberfall-campaign");
    if (raw) return { ...freshCampaign(), ...JSON.parse(raw) };
  } catch { /* storage unavailable: play a fresh campaign */ }
  return freshCampaign();
}
function saveCampaign() {
  try { localStorage.setItem("emberfall-campaign", JSON.stringify(state.campaign)); }
  catch { /* ignore */ }
}

const state = {
  screen: "title",
  campaign: loadCampaign(),
  battle: null,
  backdropBattle: createBattle(0, freshCampaign(), seed),
  selected: null,
  reachable: null,
  path: null,
  hover: null,
  hoverUnit: null,
  mode: "select", // select | move | target | ability
  undo: null,
  mouse: { x: -99, y: -99 },
  buttons: [],
  floaters: [],
  particles: [],
  lunges: new Map(),
  unitOffsets: new Map(),
  banner: null,
  help: false,
  paused: false,
  muted: false,
  enemyQueue: [],
  enemyTimer: 0,
  settled: false,
  endTimer: 0,
};

function banner(text, color = "rgba(46,90,160,0.94)") {
  state.banner = { text, color, age: 0 };
}

function floater(unit, text, color = "#ffffff", big = false) {
  const { x, y } = tileCenter(unit.x, unit.y);
  state.floaters.push({ x, y: y - 34, text, color, big, age: 0 });
}

function burst(unit, color, count = 16) {
  const { x, y } = tileCenter(unit.x, unit.y);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    state.particles.push({
      x, y, r: 2 + Math.random() * 3, color, age: 0,
      life: 480 + Math.random() * 420,
      vx: Math.cos(angle) * (0.05 + Math.random() * 0.16),
      vy: Math.sin(angle) * (0.05 + Math.random() * 0.16) - 0.05,
    });
  }
}

// Turn engine events into sound, floating numbers and particle bursts.
function playEvents(events) {
  for (const ev of events) {
    if (ev.type === "hit" || ev.type === "crit") {
      floater(ev.unit, ev.text, ev.type === "crit" ? "#ffd76e" : "#ff9a9a", ev.type === "crit");
      burst(ev.unit, ev.type === "crit" ? "#ffd76e" : "#ff7a3c", ev.type === "crit" ? 26 : 14);
      if (ev.from) {
        state.lunges.set(ev.from.uid, {
          dx: Math.sign(ev.unit.x - ev.from.x) * 16,
          dy: Math.sign(ev.unit.y - ev.from.y) * 16, age: 0,
        });
        const weapon = ev.from.weapon;
        if (weapon === "bow") sfx.bow();
        else if (weapon === "tome") sfx.fire();
        else sfx.sword();
      }
      sfx.hurt();
    } else if (ev.type === "miss") {
      floater(ev.unit, "MISS", "#aab2d6");
      sfx.move();
    } else if (ev.type === "heal") {
      floater(ev.unit, ev.text, "#7dff9a", true);
      burst(ev.unit, "#7dff9a", 18);
      sfx.heal();
    } else if (ev.type === "buff") {
      floater(ev.unit, ev.text, "#ffd76e");
    } else if (ev.type === "ability") {
      floater(ev.unit, ev.text, "#ffb85e", true);
      burst(ev.unit, "#ff7a3c", 22);
      sfx.fire();
    } else if (ev.type === "level") {
      floater(ev.unit, "LEVEL UP!", "#ffd76e", true);
      burst(ev.unit, "#ffd76e", 30);
      sfx.levelUp();
    } else if (ev.type === "fall") {
      floater(ev.unit, ev.text, "#c8cde6", true);
      burst(ev.unit, "#8f97bd", 24);
      sfx.fall();
    }
  }
}

function startMission(index) {
  state.battle = createBattle(index, state.campaign, seed + index * 31);
  state.screen = "battle";
  state.selected = null;
  state.reachable = null;
  state.mode = "select";
  state.undo = null;
  state.settled = false;
  state.paused = false;
  state.enemyQueue = [];
  banner(state.battle.mission.name.split("· ")[1] || "Battle", "rgba(120,64,24,0.94)");
  sfx.horn();
}

function selectUnit(unit) {
  state.selected = unit;
  state.reachable = reachableTiles(state.battle, unit);
  state.mode = "move";
  state.path = null;
  sfx.select();
}

function deselect() {
  state.selected = null;
  state.reachable = null;
  state.path = null;
  state.mode = "select";
}

function afterAction() {
  const battle = state.battle;
  deselect();
  state.undo = null;
  if (checkEnd(battle)) {
    state.endTimer = 1100;
    return;
  }
  if (battle.phase === "player"
    && living(battle, "player").every((u) => u.acted)) {
    beginEnemyPhase();
  }
}

function beginEnemyPhase() {
  const battle = state.battle;
  deselect();
  state.undo = null;
  endPlayerTurn(battle);
  banner(`ENEMY TURN ${battle.turn}`, "rgba(150,48,48,0.94)");
  sfx.turn();
  state.enemyQueue = living(battle, "enemy");
  state.enemyTimer = 750;
}

function stepEnemyPhase(dt) {
  if (!state.enemyQueue.length) return;
  state.enemyTimer -= dt;
  if (state.enemyTimer > 0) return;
  const unit = state.enemyQueue.shift();
  if (unit.alive && !state.battle.over) {
    playEvents(aiAct(state.battle, unit));
  }
  state.enemyTimer = 680;
  if (checkEnd(state.battle)) {
    state.enemyQueue = [];
    state.endTimer = 1100;
    return;
  }
  if (!state.enemyQueue.length) {
    state.battle.turn += 1;
    beginPhase(state.battle, "player");
    state.battle.log.push(`— Turn ${state.battle.turn}: your move —`);
    banner(`TURN ${state.battle.turn} — YOUR MOVE`);
    sfx.turn();
  }
}

function finishBattle() {
  if (!state.settled) {
    settleCampaign(state.campaign, state.battle);
    saveCampaign();
    state.settled = true;
  }
  state.screen = "end";
  if (state.battle.over === "victory") sfx.victory(); else sfx.defeat();
}

// ---------- player actions ----------

function tryAttack(target) {
  const unit = state.selected;
  if (!unit || unit.acted) return false;
  if (!targetsInRange(state.battle, unit).includes(target)) return false;
  playEvents(resolveAttack(state.battle, unit, target));
  afterAction();
  return true;
}

function tryAbility(tile, targetUnit) {
  const unit = state.selected;
  if (!unit || unit.acted || unit.cooldown > 0) return;
  const kind = CLASSES[unit.cls].ability.kind;
  if (kind === "whirl" || kind === "rally") {
    playEvents(useAbility(state.battle, unit, null));
    afterAction();
  } else if (kind === "charge") {
    if (targetUnit && targetUnit.side === "enemy" && manhattan(unit, targetUnit) === 1) {
      playEvents(useAbility(state.battle, unit, tile, targetUnit));
      afterAction();
    } else sfx.error();
  } else if (kind === "blast") {
    if (tile && manhattan(unit, tile) <= 3) {
      playEvents(useAbility(state.battle, unit, tile));
      afterAction();
    } else sfx.error();
  } else if (kind === "heal") {
    if (targetUnit && targetUnit.side === "player" && manhattan(unit, targetUnit) <= 2) {
      playEvents(useAbility(state.battle, unit, tile));
      afterAction();
    } else sfx.error();
  }
}

function handleTileClick(x, y) {
  const battle = state.battle;
  if (!battle || battle.phase !== "player" || battle.over || state.paused) return;
  const clicked = unitAt(battle, x, y);
  if (state.mode === "ability" && state.selected) {
    tryAbility({ x, y }, clicked);
    return;
  }
  if (state.selected && clicked && clicked.side === "enemy") {
    // Attack from here, or first step to the best reachable firing tile.
    if (tryAttack(clicked)) return;
    if (!state.selected.moved && state.reachable) {
      let best = null;
      for (const node of state.reachable.values()) {
        const d = Math.abs(node.x - clicked.x) + Math.abs(node.y - clicked.y);
        if (d >= state.selected.minRange && d <= state.selected.maxRange) {
          if (!best || node.cost < best.cost) best = node;
        }
      }
      if (best) {
        moveSelectedTo(best.x, best.y);
        if (tryAttack(clicked)) return;
      }
    }
    sfx.error();
    return;
  }
  if (clicked && clicked.side === "player" && !clicked.acted) {
    if (state.selected === clicked && state.mode === "target") {
      clicked.acted = true; // clicking yourself again = Wait
      battle.log.push(`${clicked.name} waits.`);
      afterAction();
    } else if (state.selected !== clicked) {
      selectUnit(clicked);
    }
    return;
  }
  if (state.selected && !state.selected.moved && state.reachable?.has(keyOf(x, y))) {
    moveSelectedTo(x, y);
    return;
  }
  if (state.selected && state.mode === "move") deselect();
}

function moveSelectedTo(x, y) {
  const unit = state.selected;
  state.undo = { unit, x: unit.x, y: unit.y };
  moveUnit(state.battle, unit, x, y);
  sfx.move();
  state.mode = "target";
  state.reachable = reachableTiles(state.battle, unit);
  // No enemy in reach and no ability to spend: the hero simply waits.
  const abilityReady = unit.cooldown === 0;
  if (!targetsInRange(state.battle, unit).length && !abilityReady) {
    unit.acted = true;
    afterAction();
  }
}

function handleButton(id) {
  startDrone();
  if (id === "play" || id === "missions") { state.screen = "missions"; state.paused = false; sfx.select(); }
  else if (id === "back") { state.screen = "title"; sfx.select(); }
  else if (id === "menu") { state.screen = "title"; state.paused = false; sfx.select(); }
  else if (id === "help" || id === "howto") { state.help = true; sfx.select(); }
  else if (id === "closehelp") { state.help = false; sfx.select(); }
  else if (id === "resume") { state.paused = false; sfx.select(); }
  else if (id === "mute") {
    state.muted = !state.muted;
    setMuted(state.muted);
    if (!state.muted) sfx.select();
  } else if (id === "reset") {
    state.campaign = freshCampaign();
    saveCampaign();
    sfx.horn();
  } else if (id.startsWith("mission-")) {
    startMission(Number(id.split("-")[1]));
  } else if (id === "endturn") {
    if (state.battle?.phase === "player" && !state.battle.over) beginEnemyPhase();
  } else if (id === "wait") {
    if (state.selected && !state.selected.acted) {
      state.selected.acted = true;
      state.battle.log.push(`${state.selected.name} waits.`);
      afterAction();
    }
  } else if (id === "undo") {
    if (state.undo && !state.undo.unit.acted) {
      const { unit, x, y } = state.undo;
      unit.x = x; unit.y = y; unit.moved = false;
      state.undo = null;
      selectUnit(unit);
      sfx.move();
    }
  } else if (id === "ability") {
    const unit = state.selected;
    if (!unit || unit.acted || unit.cooldown > 0) return;
    const kind = CLASSES[unit.cls].ability.kind;
    if (kind === "whirl" || kind === "rally") tryAbility(null, null);
    else {
      state.mode = "ability";
      state.battle.log.push(`${unit.name}: choose a target for ${CLASSES[unit.cls].ability.name}.`);
      sfx.select();
    }
  }
}

// ---------- input ----------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener("mousemove", (event) => {
  const p = canvasPoint(event);
  state.mouse = p;
  const tx = Math.floor((p.x - OX) / TILE);
  const ty = Math.floor((p.y - OY) / TILE);
  if (state.screen === "battle" && tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) {
    state.hover = { x: tx, y: ty };
    state.hoverUnit = unitAt(state.battle, tx, ty);
    state.path = state.selected && state.reachable?.has(keyOf(tx, ty))
      ? pathTo(state.reachable, tx, ty) : null;
  } else {
    state.hover = null;
    state.hoverUnit = null;
    state.path = null;
  }
});

canvas.addEventListener("click", (event) => {
  canvas.focus();
  startDrone();
  const p = canvasPoint(event);
  const button = [...state.buttons].reverse()
    .find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (button) { handleButton(button.id); return; }
  if (state.help) { state.help = false; return; }
  if (state.screen !== "battle") return;
  const tx = Math.floor((p.x - OX) / TILE);
  const ty = Math.floor((p.y - OY) / TILE);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) handleTileClick(tx, ty);
});

canvas.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  if (state.mode === "ability") state.mode = state.selected?.moved ? "target" : "move";
  else deselect();
});

window.addEventListener("keydown", (event) => {
  const k = event.key.toLowerCase();
  startDrone();
  if (k === "h") { state.help = !state.help; return; }
  if (k === "m") { handleButton("mute"); return; }
  if (k === "escape") {
    if (state.help) state.help = false;
    else if (state.screen === "battle") state.paused = !state.paused;
    return;
  }
  if (state.screen === "title" && (k === "enter" || k === " ")) { handleButton("play"); return; }
  if (state.screen !== "battle" || state.paused || state.help) return;
  const cursor = state.hover || { x: 1, y: 4 };
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    event.preventDefault();
    const [dx, dy] = moves[k];
    const nx = Math.max(0, Math.min(COLS - 1, cursor.x + dx));
    const ny = Math.max(0, Math.min(ROWS - 1, cursor.y + dy));
    state.hover = { x: nx, y: ny };
    state.hoverUnit = unitAt(state.battle, nx, ny);
    state.path = state.selected && state.reachable?.has(keyOf(nx, ny))
      ? pathTo(state.reachable, nx, ny) : null;
  } else if (k === "enter" || k === " ") {
    event.preventDefault();
    handleTileClick(cursor.x, cursor.y);
  } else if (k === "e") handleButton("endturn");
  else if (k === "u") handleButton("undo");
  else if (k === "q") handleButton("ability");
  else if (k === "tab") {
    event.preventDefault();
    const ready = living(state.battle, "player").filter((u) => !u.acted);
    if (ready.length) {
      const idx = ready.indexOf(state.selected);
      selectUnit(ready[(idx + 1) % ready.length]);
    }
  }
});

// ---------- staged screenshot states (?shot=...) ----------

function stageShot(name) {
  if (name === "start") { state.screen = "title"; return; }
  if (name === "missions") { state.screen = "missions"; return; }
  if (name === "play" || name === "combat" || name === "end") {
    const index = name === "combat" ? 2 : 0;
    state.battle = createBattle(index, freshCampaign(), seed);
    state.screen = "battle";
    const b = state.battle;
    const byId = (id) => b.units.find((u) => u.id === id);
    if (name === "play") {
      // Mid-battle at the ford: heroes advanced, Kael selected with his
      // move range lit and a forecast up against the ford guard.
      b.turn = 3;
      Object.assign(byId("kael"), { x: 8, y: 5 });
      Object.assign(byId("mira"), { x: 5, y: 6 });
      Object.assign(byId("brann"), { x: 6, y: 6, hp: 21 });
      Object.assign(byId("solenne"), { x: 4, y: 3 });
      Object.assign(byId("tomas"), { x: 4, y: 5 });
      Object.assign(byId("yara"), { x: 5, y: 2, acted: true });
      const guard = b.units.find((u) => u.name === "Ford Guard");
      guard.hp = 17;
      const raider = b.units.find((u) => u.name === "Raider");
      raider.hp = 12;
      selectUnit(byId("kael"));
      state.hover = { x: 9, y: 5 };
      state.hoverUnit = raider;
      state.path = pathTo(state.reachable, 9, 5);
      b.log.push("Kael crosses the bridge, blade ready for the raider.");
    } else if (name === "combat") {
      // The Cinder Keep: Solenne's Ember Nova targeting over the gate.
      b.turn = 4;
      Object.assign(byId("kael"), { x: 5, y: 5, hp: 18 });
      Object.assign(byId("mira"), { x: 4, y: 6 });
      Object.assign(byId("brann"), { x: 6, y: 5, hp: 15 });
      Object.assign(byId("solenne"), { x: 6, y: 4 });
      Object.assign(byId("tomas"), { x: 4, y: 4 });
      Object.assign(byId("yara"), { x: 5, y: 7, buffAtk: 3, buffTurns: 2 });
      selectUnit(byId("solenne"));
      state.mode = "ability";
      const brute = b.units.find((u) => u.name === "Gate Brute");
      state.hover = { x: brute.x, y: brute.y };
      state.hoverUnit = brute;
      floater(byId("brann"), "9", "#ff9a9a");
      floater(byId("yara"), "+3 ATK", "#ffd76e");
      burst(brute, "#ff7a3c", 20);
      b.log.push("Solenne gathers embers over the gate brute…");
    } else {
      // Victory at the ford, heroes levelled, one injured.
      b.turn = 6;
      b.over = "victory";
      b.kills = 6; b.losses = 1;
      for (const u of b.units) {
        if (u.side === "enemy") u.alive = false;
        if (u.side === "player") { u.level = 2; u.xp = 40; }
      }
      const tomas = byId("tomas");
      tomas.alive = false; tomas.hp = 0;
      state.screen = "end";
    }
  }
}
if (params.get("shot")) stageShot(params.get("shot"));

// ---------- frame loop ----------

let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last);
  last = now;
  state.buttons = [];
  if (state.banner) {
    state.banner.age += dt;
    if (state.banner.age > 1750) state.banner = null;
  }
  for (const f of state.floaters) f.age += dt;
  state.floaters = state.floaters.filter((f) => f.age < 1450);
  for (const p of state.particles) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 0.00012 * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
  state.unitOffsets = new Map();
  for (const [uid, lunge] of state.lunges) {
    lunge.age += dt;
    const t = Math.sin(Math.min(1, lunge.age / 340) * Math.PI);
    state.unitOffsets.set(uid, { dx: lunge.dx * t, dy: lunge.dy * t });
    if (lunge.age > 360) state.lunges.delete(uid);
  }
  if (state.screen === "battle" && !state.paused && !state.help) {
    stepEnemyPhase(dt);
    if (state.endTimer > 0) {
      state.endTimer -= dt;
      if (state.endTimer <= 0) finishBattle();
    }
  }
  if (state.screen === "title") drawTitle(ctx, state, now);
  else if (state.screen === "missions") drawMissions(ctx, state, now);
  else if (state.screen === "battle") drawBattle(ctx, state, now);
  else if (state.screen === "end") drawEnd(ctx, state, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
canvas.focus();

// Exposed for headless play-tests; harmless in normal play.
window.__emberfall = { state, startMission, handleTileClick, handleButton, MISSIONS };
