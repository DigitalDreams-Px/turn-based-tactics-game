# Emberfall Tactics

[![make.fun competition](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/DigitalDreams-Px/turn-based-tactics-game/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/DigitalDreams-Px/turn-based-tactics-game/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Entered in the make.fun bounty [Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

Six heroes. Three battlefields. Every move matters.

Emberfall Tactics is a complete, original turn-based tactics game that plays
offline in a desktop browser from static files — no network requests, no
external assets, every pixel drawn with canvas paths and every sound
synthesised with WebAudio.

## Play

Open `game/index.html` in Chrome, or serve it locally:

```sh
node serve.ts   # then open http://localhost:8080
```

## What's in the game

- **Three hand-drawn missions** — The Ember Ford, Ambush in the Pines and
  The Cinder Keep — each with its own map, enemy force, boss and par.
- **Six hero classes** (Blade, Lancer, Archer, Ember Mage, Cleric, Dawn
  Rider) with distinct stats, ranges and signature abilities: Whirlwind,
  Skyfall Charge, Arrow Rain, Ember Nova, Greater Mend, Rallying Horn.
- **Real tactics rules**: Dijkstra movement over terrain costs, forest/hill/
  watchtower/village cover and healing, rivers and crags that block, a
  blade/axe/lance weapon triangle, speed-based double strikes, crits,
  counters, and a full combat forecast before you commit.
- **An enemy that hunts**: the AI scores every destination/target pair,
  takes kills, avoids bad counters, uses cover and spends its abilities.
- **Campaign growth**: XP and level-ups carry between missions; fallen
  heroes are injured and sit out the next battle instead of dying.
- **Undo a move**, turn-order strip, battle log, terrain tooltips, help and
  pause overlays, keyboard play (arrows/WASD, Enter, E, U, Tab, H, Esc, M)
  and synthesised sound effects with a battlefield drone.

## Layout

- `game/` — the playable game (`index.html` + ES modules under `src/`:
  `data.js` terrain/classes/missions, `engine.js` pure battle rules and AI,
  `render.js` all canvas art and screens, `audio.js` synth SFX,
  `main.js` input and turn flow, `rng.js` seeded randomness)
- `main.ts` — Node 22 hand-in program: copies `game/` and `screenshots/`
  to `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — four real renders of the game (title, battle at the
  ford, Ember Nova at the Cinder Keep, victory)
- `shots.json` — the staged states the screenshots were taken from

The battle engine is DOM-free, so it can be proof-played headlessly: the
AI plays both sides of every mission to a finish, proving victory and
defeat are both reachable under the real rules.

MIT licensed. Original idea, art, sounds and names.
