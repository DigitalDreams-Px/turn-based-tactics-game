// Emberfall Tactics battle engine: pure logic, no DOM. The browser UI and
// the headless autopilot proof both drive a battle through this module.

import { COLS, ROWS, TERRAIN, TRIANGLE, CLASSES, SQUAD, MISSIONS } from "./data.js";
import { makeRng, clamp, manhattan, keyOf } from "./rng.js";

let nextUid = 1;

export function makeUnit(spec, side, level = 1) {
  const c = CLASSES[spec.cls];
  const bonus = level - 1;
  const maxHp = c.hp + bonus * 2 + (spec.boss ? 8 : 0);
  return {
    uid: nextUid++, id: spec.id || null, name: spec.name, cls: spec.cls,
    title: c.title, weapon: c.weapon, glyph: c.glyph, side,
    x: spec.x, y: spec.y, hp: maxHp, maxHp,
    atk: c.atk + bonus + (spec.boss ? 2 : 0),
    def: c.def + Math.floor(bonus / 2), spd: c.spd + Math.floor(bonus / 2),
    skl: c.skl, move: c.move, minRange: c.minRange, maxRange: c.maxRange,
    level, xp: 0, acted: false, moved: false, cooldown: 0,
    buffAtk: 0, buffTurns: 0, boss: !!spec.boss, alive: true,
  };
}

// campaign: { heroes: { [id]: { level, xp, injured } }, cleared: [ids] }
export function freshCampaign() {
  const heroes = {};
  for (const h of SQUAD) heroes[h.id] = { level: 1, xp: 0, injured: 0 };
  return { heroes, cleared: [], totalTurns: 0 };
}

export function createBattle(missionIndex, campaign, seed = 1) {
  const mission = MISSIONS[missionIndex];
  const units = [];
  for (const spec of SQUAD) {
    const saved = campaign.heroes[spec.id];
    if (saved.injured > 0) continue; // sitting this mission out
    const u = makeUnit(spec, "player", saved.level);
    u.xp = saved.xp;
    units.push(u);
  }
  for (const spec of mission.enemies) {
    // Enemies scale gently: heroes level up between missions, so mission 2
    // fields level-1 foes in greater numbers and mission 3 level-2 foes.
    units.push(makeUnit(spec, "enemy", Math.max(1, missionIndex)));
  }
  return {
    missionIndex, mission, units, turn: 1, phase: "player",
    rng: makeRng(seed * 7919 + missionIndex * 104729 + 13),
    log: [`${mission.name} — ${mission.objective}.`],
    kills: 0, losses: 0, over: null,
  };
}

export const terrainAt = (battle, x, y) =>
  TERRAIN[battle.mission.map[y][x]] || TERRAIN["."];
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const unitAt = (battle, x, y) =>
  battle.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const living = (battle, side) =>
  battle.units.filter((u) => u.alive && u.side === side);

// Dijkstra over terrain costs; enemies block, allies can be passed through
// but not stopped on. Returns Map key -> { x, y, cost, from }.
export function reachableTiles(battle, unit) {
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, from: null };
  best.set(keyOf(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(keyOf(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const step = terrainAt(battle, x, y).move;
      if (step >= 99) continue;
      const occupant = unitAt(battle, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const k = keyOf(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x, y, cost, from: keyOf(cur.x, cur.y) };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Tiles occupied by anyone else are pass-through only, never a stop.
  for (const [k, node] of [...best]) {
    const occupant = unitAt(battle, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let node = reachable.get(keyOf(x, y));
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.from ? reachable.get(node.from) || null : null;
    // from may point at a pass-through tile that was pruned; stop there.
    if (node && !reachable.has(keyOf(node.x, node.y))) break;
  }
  return path;
}

export function moveUnit(battle, unit, x, y) {
  unit.x = x; unit.y = y; unit.moved = true;
  battle.log.push(`${unit.name} advances to ${terrainAt(battle, x, y).name.toLowerCase()}.`);
}

function triangleBonus(attacker, defender) {
  if (TRIANGLE[attacker.weapon] === defender.weapon) return 1;
  if (TRIANGLE[defender.weapon] === attacker.weapon) return -1;
  return 0;
}

// The full combat forecast the UI shows before the player commits.
export function forecast(battle, attacker, defender, opts = {}) {
  const tri = triangleBonus(attacker, defender);
  const aGround = terrainAt(battle, attacker.x, attacker.y);
  const dGround = terrainAt(battle, defender.x, defender.y);
  const magic = attacker.weapon === "tome";
  const effDef = Math.floor((defender.def + dGround.def) * (magic ? 0.5 : 1));
  const dmg = Math.max(0, attacker.atk + attacker.buffAtk + tri + (opts.bonusDmg || 0) - effDef);
  const hit = clamp(78 + attacker.skl * 2 + tri * 10 + aGround.hit
    - defender.spd * 2 - dGround.avo, 25, 100);
  const crit = clamp(attacker.skl - 4 + (opts.bonusCrit || 0), 0, 45);
  const dist = manhattan(attacker, defender);
  const canCounter = !opts.noCounter && defender.alive
    && dist >= defender.minRange && dist <= defender.maxRange;
  let counter = null;
  if (canCounter) {
    const back = forecast(battle, defender, attacker, { noCounter: true });
    counter = { dmg: back.dmg, hit: back.hit, crit: back.crit };
  }
  const doubles = attacker.spd - defender.spd >= 4;
  return { dmg, hit, crit, counter, doubles, tri };
}

export function targetsInRange(battle, unit, fromX = unit.x, fromY = unit.y) {
  return battle.units.filter((u) => {
    if (!u.alive || u.side === unit.side) return false;
    const d = Math.abs(u.x - fromX) + Math.abs(u.y - fromY);
    return d >= unit.minRange && d <= unit.maxRange;
  });
}

function gainXp(battle, unit, amount, events) {
  if (unit.side !== "player" || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    unit.level += 1;
    unit.maxHp += 2; unit.hp = Math.min(unit.maxHp, unit.hp + 4);
    unit.atk += 1;
    if (unit.level % 2 === 0) unit.def += 1; else unit.spd += 1;
    events.push({ type: "level", unit, text: `${unit.name} reached level ${unit.level}!` });
    battle.log.push(`${unit.name} reached level ${unit.level}.`);
  }
}

function strike(battle, attacker, defender, events, opts = {}) {
  const f = forecast(battle, attacker, defender, { ...opts, noCounter: true });
  const roll = battle.rng.int(1, 100);
  if (roll > f.hit) {
    events.push({ type: "miss", unit: defender, from: attacker, text: "Miss" });
    battle.log.push(`${attacker.name} attacks ${defender.name} — miss.`);
    return 0;
  }
  const crit = battle.rng.chance(f.crit);
  const dmg = crit ? Math.floor(f.dmg * 1.8) : f.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  events.push({
    type: crit ? "crit" : "hit", unit: defender, from: attacker, dmg,
    text: crit ? `${dmg} CRIT` : `${dmg}`,
  });
  battle.log.push(`${attacker.name} hits ${defender.name} for ${dmg}${crit ? " (critical)" : ""}.`);
  if (defender.hp <= 0 && defender.alive) {
    defender.alive = false;
    events.push({ type: "fall", unit: defender, text: `${defender.name} falls` });
    battle.log.push(defender.side === "player"
      ? `${defender.name} is carried from the field, injured.`
      : `${defender.name} is defeated.`);
    if (defender.side === "enemy") battle.kills += 1; else battle.losses += 1;
  }
  return dmg;
}

// Attack, counter, follow-up. Returns animation/log events for the UI.
export function resolveAttack(battle, attacker, defender, opts = {}) {
  const events = [];
  const dealt = strike(battle, attacker, defender, events, opts);
  gainXp(battle, attacker, defender.alive ? 12 : 36, events);
  if (defender.alive && !opts.noCounter) {
    const dist = manhattan(attacker, defender);
    if (dist >= defender.minRange && dist <= defender.maxRange) {
      strike(battle, defender, attacker, events);
    }
  }
  if (attacker.alive && defender.alive && attacker.spd - defender.spd >= 4) {
    strike(battle, attacker, defender, events, opts);
    if (!defender.alive) gainXp(battle, attacker, 24, events);
  }
  attacker.acted = true;
  checkEnd(battle);
  return events;
}

// Abilities: whirl / charge / blast / heal / rally. `tile` is the target
// tile for blast and heal; charge takes a defender.
export function useAbility(battle, unit, tile, defender = null) {
  const ability = CLASSES[unit.cls].ability;
  const events = [];
  if (unit.cooldown > 0) return events;
  unit.cooldown = ability.cooldown;
  unit.acted = true;
  battle.log.push(`${unit.name} uses ${ability.name}!`);
  events.push({ type: "ability", unit, text: ability.name });
  if (ability.kind === "whirl") {
    for (const foe of battle.units.filter((u) => u.alive && u.side !== unit.side
      && manhattan(u, unit) === 1)) {
      strike(battle, unit, foe, events, { bonusDmg: -Math.floor(unit.atk * 0.3), noCounter: true });
    }
    gainXp(battle, unit, 16, events);
  } else if (ability.kind === "charge" && defender) {
    strike(battle, unit, defender, events, { bonusDmg: 5, bonusCrit: 15, noCounter: true });
    gainXp(battle, unit, defender.alive ? 14 : 38, events);
  } else if (ability.kind === "blast" && tile) {
    const power = unit.cls === "mage" || unit.cls === "wraith" ? 0.75 : 0.6;
    for (const foe of battle.units.filter((u) => u.alive && u.side !== unit.side
      && Math.abs(u.x - tile.x) + Math.abs(u.y - tile.y) <= 1)) {
      strike(battle, unit, foe, events,
        { bonusDmg: -Math.floor(unit.atk * (1 - power)), noCounter: true });
    }
    gainXp(battle, unit, 16, events);
  } else if (ability.kind === "heal" && tile) {
    const ally = unitAt(battle, tile.x, tile.y);
    if (ally && ally.side === unit.side) {
      const healed = Math.min(14, ally.maxHp - ally.hp);
      ally.hp += healed;
      events.push({ type: "heal", unit: ally, dmg: healed, text: `+${healed}` });
      battle.log.push(`${unit.name} mends ${ally.name} for ${healed} HP.`);
      gainXp(battle, unit, 16, events);
    }
  } else if (ability.kind === "rally") {
    for (const ally of battle.units.filter((u) => u.alive && u.side === unit.side
      && manhattan(u, unit) <= 2)) {
      ally.buffAtk = 3; ally.buffTurns = 2;
      events.push({ type: "buff", unit: ally, text: "+3 ATK" });
    }
    gainXp(battle, unit, 12, events);
  }
  checkEnd(battle);
  return events;
}

export function checkEnd(battle) {
  if (battle.over) return battle.over;
  if (living(battle, "enemy").length === 0) battle.over = "victory";
  else if (living(battle, "player").length === 0) battle.over = "defeat";
  return battle.over;
}

// Start-of-turn upkeep for a side: terrain healing, cooldowns, buffs.
export function beginPhase(battle, side) {
  battle.phase = side;
  for (const u of living(battle, side)) {
    u.acted = false; u.moved = false;
    if (u.cooldown > 0) u.cooldown -= 1;
    if (u.buffTurns > 0) { u.buffTurns -= 1; if (u.buffTurns === 0) u.buffAtk = 0; }
    const heal = terrainAt(battle, u.x, u.y).heal;
    if (heal && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + heal);
      battle.log.push(`${u.name} recovers ${heal} HP at the ${terrainAt(battle, u.x, u.y).name.toLowerCase()}.`);
    }
  }
}

export function endPlayerTurn(battle) {
  beginPhase(battle, "enemy");
  battle.log.push(`— Enemy turn ${battle.turn} —`);
}

// Score every (destination, target) pair for one unit; used by the enemy
// AI and by the autopilot that proof-plays the player's side.
export function planUnitAction(battle, unit) {
  const reach = reachableTiles(battle, unit);
  let best = null;
  for (const node of reach.values()) {
    const saved = { x: unit.x, y: unit.y };
    unit.x = node.x; unit.y = node.y;
    for (const foe of targetsInRange(battle, unit)) {
      const f = forecast(battle, unit, foe);
      const expected = f.dmg * (f.hit / 100) * (f.doubles ? 1.7 : 1);
      const killBonus = f.dmg >= foe.hp ? 60 : 0;
      const counterRisk = f.counter ? f.counter.dmg * (f.counter.hit / 100) * 0.8 : 0;
      const ground = terrainAt(battle, node.x, node.y);
      const score = expected * 3 + killBonus - counterRisk * 2
        + ground.def * 2 + ground.avo / 10 - node.cost * 0.1;
      if (!best || score > best.score) {
        best = { kind: "attack", x: node.x, y: node.y, target: foe, score };
      }
    }
    unit.x = saved.x; unit.y = saved.y;
  }
  if (best) return best;
  // No attack available: advance on the nearest foe, preferring cover.
  const foes = living(battle, unit.side === "player" ? "enemy" : "player");
  if (!foes.length) return { kind: "wait", x: unit.x, y: unit.y };
  let bestMove = { kind: "wait", x: unit.x, y: unit.y, score: -Infinity };
  for (const node of reach.values()) {
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - node.x) + Math.abs(f.y - node.y)));
    const ground = terrainAt(battle, node.x, node.y);
    const score = -nearest * 4 + ground.def * 1.5 + ground.avo / 12;
    if (score > bestMove.score) bestMove = { kind: "move", x: node.x, y: node.y, score };
  }
  return bestMove;
}

// One AI unit acts (move + attack/ability/wait). Returns events.
export function aiAct(battle, unit) {
  const events = [];
  if (!unit.alive || unit.acted) return events;
  const ability = CLASSES[unit.cls].ability;
  // Healers mend the most wounded ally in reach instead of fighting.
  if (ability.kind === "heal" && unit.cooldown === 0) {
    const wounded = living(battle, unit.side)
      .filter((a) => a.hp <= a.maxHp - 6 && manhattan(a, unit) <= 2 + unit.move)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded) {
      const reach = reachableTiles(battle, unit);
      let spot = null;
      for (const node of reach.values()) {
        if (Math.abs(node.x - wounded.x) + Math.abs(node.y - wounded.y) <= 2) spot = node;
      }
      if (spot) {
        moveUnit(battle, unit, spot.x, spot.y);
        return useAbility(battle, unit, { x: wounded.x, y: wounded.y });
      }
    }
  }
  const plan = planUnitAction(battle, unit);
  if (plan.x !== unit.x || plan.y !== unit.y) moveUnit(battle, unit, plan.x, plan.y);
  if (plan.kind === "attack" && plan.target.alive) {
    // Spend a blast when it would catch a second foe beside the target.
    if (ability.kind === "blast" && unit.cooldown === 0) {
      const caught = battle.units.filter((u) => u.alive && u.side !== unit.side
        && Math.abs(u.x - plan.target.x) + Math.abs(u.y - plan.target.y) <= 1).length;
      if (caught >= 2) return useAbility(battle, unit, { x: plan.target.x, y: plan.target.y });
    }
    if (ability.kind === "whirl" && unit.cooldown === 0) {
      const adjacent = battle.units.filter((u) => u.alive && u.side !== unit.side
        && manhattan(u, unit) === 1).length;
      if (adjacent >= 2) return useAbility(battle, unit, null);
    }
    events.push(...resolveAttack(battle, unit, plan.target));
  } else {
    unit.acted = true;
  }
  return events;
}

// Run the whole enemy phase at once (the UI animates it unit by unit by
// calling aiAct itself; this is for the autopilot and tests).
export function runEnemyPhase(battle) {
  const events = [];
  for (const u of living(battle, "enemy")) {
    events.push(...aiAct(battle, u));
    if (checkEnd(battle)) break;
  }
  battle.turn += 1;
  beginPhase(battle, "player");
  battle.log.push(`— Turn ${battle.turn}: your move —`);
  return events;
}

// Headless proof: the AI plays both sides of a mission to a finish.
// Proves victory and defeat are both reachable states of the real rules.
export function autopilotMission(missionIndex, seed = 1, maxTurns = 40) {
  const battle = createBattle(missionIndex, freshCampaign(), seed);
  while (!battle.over && battle.turn <= maxTurns) {
    for (const u of living(battle, "player")) {
      aiAct(battle, u);
      if (checkEnd(battle)) break;
    }
    if (battle.over) break;
    endPlayerTurn(battle);
    runEnemyPhase(battle);
  }
  return {
    result: battle.over || "unfinished",
    turns: battle.turn,
    heroesStanding: living(battle, "player").length,
    enemiesStanding: living(battle, "enemy").length,
    kills: battle.kills, losses: battle.losses,
  };
}

// Fold a finished battle back into the campaign: XP, levels, injuries.
export function settleCampaign(campaign, battle) {
  for (const u of battle.units) {
    if (u.side !== "player" || !u.id) continue;
    const saved = campaign.heroes[u.id];
    saved.level = u.level;
    saved.xp = u.xp;
    if (!u.alive) saved.injured = 2; // miss next mission, then return
  }
  for (const id of Object.keys(campaign.heroes)) {
    const saved = campaign.heroes[id];
    const fought = battle.units.some((u) => u.id === id);
    if (!fought && saved.injured > 0) saved.injured -= 1;
  }
  if (battle.over === "victory"
    && !campaign.cleared.includes(battle.mission.id)) {
    campaign.cleared.push(battle.mission.id);
  }
  campaign.totalTurns += battle.turn;
  return campaign;
}
