# ‘Apiru

## by Nick Rabone

Two thrones divide the stars. Between them lies the March, and the ʿApiru: those who answer to no one.

Vanilla JS + Canvas 2D + CSS, built with Vite.

```
npm install
npm run dev
```

## Phase 1: the galaxy

- Seeded two-armed spiral galaxy of ~1,500 systems in light-year coordinates
- Jump graph, travel-distance territory: Hegemony of Ashkur, Throne of Nekhet, the March, fringe and wilds
- Heritage vs owner: worlds that changed hands are marked conquered or annexed and are less stable
- Per-culture name generator (Ashkuri / Nekheti / Frontier) plus survey codes (HG / TN / UX) for minor stars
- Galactic map: pan, zoom, territory, jump range, targeting, hyperspace jumps, fuel and refuelling
- System chart ported from Starfield, with a settled main world in every inhabited system
- Autosave: seed + player state in localStorage

## Keys

| Key | Action |
| --- | --- |
| Drag / wheel | Pan / zoom |
| Click | Target a system |
| J | Hyperspace jump to target |
| C | System chart (target, or current system) |
| R | Refuel (inhabited systems) |
| H | Centre on your position |
| G | Whole-galaxy view |
| / | Find a system by name or survey code |
| Esc | Clear target / close chart |

`#seed=abc123` in the URL forces the galaxy seed for a new game.
`window.apiru` in the console exposes the galaxy and state.

## Layout

```
src/
  core/    rng, maths, seed
  data/    stellar classes, cultures, factions, governments/economies
  gen/     galaxy, territory, systems, planets, names, universe
  game/    player state, jumping, fuel, save
  render/  colour, planet drawing, hyperspace
  scenes/  title, galaxy map, system chart
  ui/      panels, comms, tooltip, describe, typewriter
  styles/  terminal theme + CRT
```
