# Emberwing — Volcano Mail Run

![make.fun competition](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![make.fun rank](https://make.fun/badge/best-flight-game-20261219-1200/joylouise/emberwing-volcano-mail-run/rank.svg)
![make.fun reward](https://make.fun/badge/best-flight-game-20261219-1200/joylouise/emberwing-volcano-mail-run/reward.svg)

A complete, original flight game built for the [make.fun](https://make.fun/c/best-flight-game-20261219-1200) bounty **"Make the best flight game"** (`best-flight-game-20261219-1200`).

You fly the Emberwing, a brass-and-canvas mail plane with wingtip lanterns and a fluttering scarf, on the evening mail run over a volcanic archipelago. Thread the glowing sky-rings between the islands, dodge ash spires and drifting storm balloons, watch your fuel and hull — then land slow and centred on the lantern-lit strip to deliver the mail.

## The three legs

1. **Sunset Archipelago** — golden hour over the volcanoes, 6 rings.
2. **Ash Storm** — dusk, ember streaks and crosswind gusts that push you sideways, 7 rings.
3. **Night Lanterns** — moonlight, stars, and rings and runway lit by lanterns, 8 rings.

Land after the final leg to win. Overshoot the strip and you go around for another approach; come in too fast, off the strip, or out of fuel, and the Emberwing goes down.

## Controls

| Input | Action |
| --- | --- |
| ← → or A / D | Bank left / right |
| ↑ ↓ or W / S | Climb / dive (climbing bleeds speed; dive to recover from a stall) |
| SPACE | Boost (burns extra fuel) |
| Mouse / touch drag | Steer |
| P or H | Pause / help |
| M | Mute |
| ENTER | Next leg after landing, or fly again after a crash/win |

The HUD shows lit instruments (altitude, speed, heading), a compass ribbon, score, hull, fuel, rings threaded, distance to the next ring, and a progress strip for the leg. Threading a ring scores 500 and refuels a little; grazing one scores a 150 near-miss bonus. Sound is synthesized live with WebAudio — puttering engine, ring chimes, near-miss whoosh, hazard thuds and a landing arpeggio. No audio files, no images, no network: every pixel is canvas-drawn.

## Run it from scratch

Needs Node.js 22.18 or later and a desktop browser. No dependencies, no build step.

```sh
git clone https://github.com/joylouise/emberwing-volcano-mail-run.git
cd emberwing-volcano-mail-run
node serve.ts            # serves game/ locally
# open http://localhost:8080 in Chrome — she is already flying
```

Any static HTTP server pointed at `game/` works too; `game/index.html` plays fully offline.

To produce the hand-in output (game, screenshots and `dossier.json`) exactly as the grader receives it:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Screenshots

Real renders of the game's own code, taken in headless Chrome from the deterministic scenes in `shots.json` (`?shot=cover|storm|landed|crash&seed=5`, each flown by an autopilot through the real flight model):

- `screenshots/1-cover.jpg` — live gameplay: banked over the sunset archipelago, gold ring and storm balloons ahead, volcano to port, full instrument HUD.
- `screenshots/2-ash-storm.jpg` — leg 2 in the ash storm, gust warning up, balloon and ring dead ahead.
- `screenshots/3-landed.jpg` — mail delivered: on the lantern strip, stage-clear card.
- `screenshots/4-crash.jpg` — ditched in the sea, game-over card with restart prompt.

## How it is built

Plain ES modules under `game/src/`, no library:

- `config.js` — flight tuning, course constants, the three legs and their palettes.
- `random.js` — seeded RNG so courses and screenshot scenes are reproducible.
- `world.js` — pure game logic: flight physics (bank, pitch/speed trade, stall, wind), course building (rings, ash spires, storm balloons, islands, volcanoes, landing strip), collisions, fuel/hull, stage flow, win/lose. No DOM, so it is unit-testable in Node.
- `render.js` — chase-view canvas renderer: sky/sea, islands and volcanoes, projected rings and hazards, the mail plane, lit HUD, state cards.
- `audio.js` — WebAudio synthesis for engine and effects.
- `input.js` — keyboard and pointer-drag steering.
- `shots.js` — deterministic screenshot scenes flown by an autopilot through the real rules.
- `main.js` — boot and fixed-step game loop.

`main.ts` hands the game in (copies `game/` and `screenshots/`, writes `dossier.json` via the kit's `vendor/makefun-game.ts`, included unchanged). `serve.ts` is the local static server.

## License

MIT — see `LICENSE`. All code, art, sound and names are original to this entry.
