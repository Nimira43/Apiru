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

## Phase 2: flight

- Top-down flight in every system: Newtonian with flight assist (F) to damp drift
- Cruise drive (X): spools up, slows itself near planets and stations, drops out at mass lock
- Faction stations with rotating docking slots: match the spin and fly in slowly, nose first
- Traffic in each faction's style: Ashkuri wedges with red eyes, white-and-gold Temple cutters, patched free traders
- Heading-up scanner, nav target markers (T to cycle), collision damage, insurance respawn
- Docked services: launch, refuel, repair, with a welcome in each faction's voice
- Hyperspace now jumps from flight, outside mass lock

### Flight keys

| Key      | Action                                          |
| -------- | ----------------------------------------------- |
| W / S    | Thrust / reverse                                |
| A / D    | Turn                                            |
| Q / E    | Strafe                                          |
| X        | Cruise drive on/off (hold S in cruise to crawl) |
| F        | Flight assist on/off                            |
| T        | Cycle nav target                                |
| M or Tab | Galaxy map                                      |
| J        | Hyperspace to the galaxy map target             |
| C        | System chart                                    |
| Wheel    | Zoom                                            |

### Docked keys

| Key   | Action                    |
| ----- | ------------------------- |
| L     | Launch                    |
| R     | Refuel                    |
| H     | Repair                    |
| M / C | Galaxy map / system chart |

## Galaxy map keys

| Key          | Action                                   |
| ------------ | ---------------------------------------- |
| Drag / wheel | Pan / zoom                               |
| Click        | Target a system                          |
| J            | Hyperspace jump to target                |
| C            | System chart (target, or current system) |
| R            | Refuel (inhabited systems)               |
| H            | Centre on your position                  |
| G            | Whole-galaxy view                        |
| /            | Find a system by name or survey code     |
| Esc          | Clear target / close chart               |

`#seed=abc123` in the URL forces the galaxy seed for a new game.
`window.apiru` in the console exposes the galaxy and state.

## Layout

```
src/
  core/    rng, maths, seed, input, events
  data/    stellar classes, cultures, factions, governments/economies, commodities, outfitting
  gen/     galaxy, territory, systems, planets, names, universe
  game/    player state, markets, customs, jumping, fuel, hull, save
  flight/  ship physics, cruise, stations, traffic, scanner, particles
  render/  colour, planets, bodies, ships, starfield, hyperspace
  scenes/  title, flight, galaxy map, system chart
  ui/      panels, flight HUD, docked panel, comms, tooltip, typewriter
  styles/  terminal theme + CRT
```
