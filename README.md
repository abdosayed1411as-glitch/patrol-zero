# PATROL ZERO

Original mobile action game (HTML5 + Three.js). Unit 9-9, a converted maintenance
mech, patrols the coastal city of Marsa in 2061.

This repository is the playable web build plus its source. Everything in it is
original: no assets, names, maps or characters from any existing game.

## Play

Open `index.html` (GitHub Pages serves it at the repository URL). Works on a phone
browser: touch stick on the left, FIRE on the right, and JUMP / DASH / TARGET /
MODE buttons around it. Desktop: WASD, Space, Shift, F, Q, E.

## Milestone 1 (current build)

- Low-poly Old Town district with a market plaza, street lamps, stalls, containers
- Unit 9-9: mech form and six-wheel car form, 1.2 s transform, different speed and handling
- Touch controls, keyboard fallback
- Shoulder cannon, pooled projectiles, drones with rotor rigs, swarm beacons
- Armor + regenerating shield, heat and ammo, target lock
- Mission M01 "Cold Start": reach the market, destroy two swarm beacons, return to the depot
- HUD, English UI by default with a full Arabic UI (settings, no restart needed)
- Performance budget: merged city geometry (one draw call per material), no shadow maps,
  no post-processing, pixel-ratio cap and three graphics presets

## Not in this build yet

Co-op and PvP (up to 4 players, server-based), chapters 2-5, tower defence mode,
bosses, progression, sound design beyond procedural effects, Android/iOS wrappers.

## Build

```
npm install
npm run build      # writes index.html (self-contained, three.js inlined)
```

Source: `main.js` (boot), `game.js` (loop, combat, mission, HUD), `player.js`
(mech/car models and transform), `world.js` (city generation), `i18n.js` (EN/AR
strings), `audio.js` (procedural sound), `template.html` (UI shell and styles).

## Design

Full design document: 5 chapters, 24 missions, 5 bosses, Co-op and PvP up to 4
players, English UI with full Arabic. This build covers M01 only.
