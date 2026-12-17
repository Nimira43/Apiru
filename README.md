# ‘Apiru

## by Nick Rabone

Two thrones divide the stars. Between them lies the March, and the ʿApiru: those who answer to no one.

Vanilla JS + Canvas 2D + CSS, built with Vite.

```
npm install
npm run dev
```

The player's manual is `docs/manual.md` (The March Pilot's Handbook). Lore lives in `docs/factions.md` and `docs/governments.md`.

## Phase 1: the galaxy

- Seeded two-armed spiral galaxy of ~1,500 systems in light-year coordinates
- Jump graph, travel-distance territory: Hegemony of Ashkur, Throne of Nekhet, the March, fringe and wilds
- Heritage vs owner: worlds that changed hands are marked conquered or annexed and are less stable
- Per-culture name generator (Ashkuri / Nekheti / Frontier) plus survey codes (HG / TN / UX) for minor stars
- Galactic map with territory, jump range, targeting and hyperspace jumps
- System chart ported from Starfield, with a settled main world in every inhabited system

## Phase 2: flight

- Top-down flight in every system: Newtonian with flight assist (F) to damp drift
- Cruise drive (X): spools up, slows itself near planets and stations, drops out at mass lock
- Faction stations with rotating docking slots: match the spin and fly in slowly, nose first
- Traffic in each faction's style: Ashkuri wedges with red eyes, white-and-gold Temple cutters, patched free traders
- Heading-up scanner, nav target markers (T to cycle), collision damage, insurance respawn
- Hyperspace jumps from flight, outside mass lock

## Phase 3: trade

- 15 commodities, from grain and ore to tin, incense, blue lotus, Disc Scriptures and forged papers
- Layered prices: economy type, tech level, region, government, faction, stability and seeded variation
- Supply and demand: buying drains stock and raises prices, selling floods it, markets recover day by day
- Contraband: illegal by faction, sold on black markets at frayed imperial stations
- Customs on docking: chance set by government and your record. Ashkur fines and never forgets; Nekhet confiscates and sells absolution writs
- Outfitting: cargo racks (35t), extended fuel tank (10 LY), docking computer (K)
- The galaxy map remembers prices where you've docked, with their age

## Phase 4: the living galaxy

- One simulation tick per game day: days pass in hyperspace and when you wait (W) at a station
- Live stability, unrest and garrisons on every inhabited world, drifting towards what its rulers and history allow
- The thrones cycle through peace, tension, war and truce. War strikes across the March and worlds change hands
- Ashkur annexes weak neighbours; Nekhet preaches crusades and sends the Weighers to restless provinces
- Rebellions can break worlds free, and imperial garrisons fight back
- Conditions with real price effects: famine, plague, trade boom, war zone, rebellion, crusade, purge
- Your cargo matters: relief steadies worlds; weapons, Scriptures and forged papers stoke unrest
- News from three biased sources (N), arrival headlines, galaxy map layers for territory, stability and events (L)
- 40 days of history are simulated before a new game, so there's always something going on
- Starting credits: 1,000 (`STARTING_CREDITS` in `game/state.js`)

## Phase 5: meddling

- Jobs board (B) built from the live simulation: relief, courier, smuggling, propaganda, sabotage, framing, strikes and blights, prison breaks, arming rebellions
- Clean and ruthless versions of hard goals, side by side: mercy and cruelty are tracked and remembered
- Mission cargo in your hold that customs can seize anywhere on the route; discovery risk when you dock at the target
- Renown tiers (Drifter → Liberator) unlock harder work; per-empire heat cools daily, and at 60 you're wanted
- Named contacts with roles and temperaments: they greet you, hand out better-paid jobs, and idealists walk away from a ruthless commander
- Framing builds war pressure that cuts peace short and makes the thrones fight harder
- Worlds you've helped that break free become ʿApiru-friendly
- The news names the ʿApiru once you're known, and blames the wrong throne for your false flags
- Network map layer (contacts, free worlds) and job markers on every layer
- Old saves: worlds you fed before phase 5 remember it

## Phase 6: combat and patrols

- Lasers (Space) with heat build-up and overheating; regenerating shields over the hull
- Swept bolt collisions; NPCs dogfight in passes and lead their shots
- Imperial patrols hail and scan you in flight: hold position, jettison contraband (G), or fight
- Wanted players are attacked on sight; fleeing a scan is guilt
- Raiders in lawless space demand cargo; bounties when they die
- Destroyed ships drop cargo canisters to scoop; jettisoned cargo can be recovered later
- Hostile ships mass lock you; war zones see Ashkuri and Nekheti warships fight each other
- Target lock (R) with shield and hull bars; alerts for scans, demands and attacks; hostiles blink on the scanner
- New outfitting: beam laser, shield booster, military armour
- Kills have consequences: heat, renown, cruelty, and the news

## Phase 7: the rising

- The ʿApiru Alliance is a third power: friendly worlds can join (I → J), and alliance worlds are Havens with no customs
- Followers grow daily from free worlds, friendly worlds and safe houses
- Safe houses (500 CR) on alliance worlds, sharing one 100 t vault that customs never see
- Cells planted on imperial worlds raise unrest and wear down garrisons, and can be caught
- Risings: a cell plus 20 followers and 10 t weapons sparks a backed revolt; if it wins, the world joins the alliance
- Wingmen (up to two): formation flying, escort / engage / hold orders (Y), they improve with kills, cost daily upkeep, and can die
- The hidden base: survey an empty system, build it in three stages at a construction beacon, then dock at The Hollow; high heat risks a raid
- New news stories: joined, liberated, uprisings, cells lost, base raided
- Map: alliance territory in teal, with cell (✕) and base (◇) markers on every layer

## Phase 8: the war

- Every throne has **legitimacy**. Liberations and broken sieges bleed it, and a weak throne breeds unrest across its empire. Free worlds spread unrest to the imperial worlds next door.
- **Wrath** drives counter-offensives. A fleet musters against an alliance world, gives four days' warning, holds the world for two, then the outcome is weighed. Fly in and fight: each kill weakens the fleet, and wiping it out breaks the siege.
- Defence: fortify alliance worlds and post frigates there. Militia cutters and posted frigates fight beside you.
- Frigates are built at The Hollow from credits, alloys, machinery and weapons.
- At 35% legitimacy a throne is vulnerable. Send three or more frigates, jump to the capital, and fight three waves plus the flagship (the Iron Labarna or the Eye of Nekhet).
- When the flagship dies, the throne falls: its capital joins the alliance and its empire breaks into friendly free worlds.
- When both thrones have fallen there is an ending, with three epilogues set by your conscience. You can keep flying afterwards.
- Shipyard: the Mule hauler and the Jackal gunship, with part-exchange.
- New hulls: Warhound, Reliquary, ʿApiru frigate, two flagships, Mule and Jackal.
- Map: red rings for incoming fleets and amber rings for vulnerable thrones. The status panel shows each throne's legitimacy.

## Keys

### Flight

| Key      | Action                                          |
| -------- | ----------------------------------------------- |
| W / S    | Thrust / reverse                                |
| A / D    | Turn                                            |
| Q / E    | Strafe                                          |
| Space    | Fire lasers                                     |
| R        | Lock nearest ship                               |
| G        | Jettison cargo                                  |
| X        | Cruise drive on/off (hold S in cruise to crawl) |
| F        | Flight assist on/off                            |
| T        | Cycle nav target                                |
| K        | Docking computer (if fitted)                    |
| Y        | Wing orders: escort / engage / hold             |
| M or Tab | Galaxy map                                      |
| J        | Hyperspace to the galaxy map target             |
| C        | System chart                                    |
| Wheel    | Zoom                                            |

### Docked

| Key   | Action                                                   |
| ----- | -------------------------------------------------------- |
| L     | Launch                                                   |
| T     | Market (↑/↓ select, B/S buy/sell, Shift ×10, X sell all) |
| O     | Outfitting                                               |
| N     | News (1–3 choose source)                                 |
| B     | Jobs board (1–7 accept)                                  |
| W     | Wait a day (Shift: five days)                            |
| R     | Refuel                                                   |
| H     | Repair                                                   |
| A     | Absolution writ (Nekheti stations)                       |
| I     | The Rising: alliance, cells, risings, wing, base, war    |
| V     | Vault (at safe houses and the base)                      |
| M / C | Galaxy map / system chart                                |

### Galaxy map

| Key          | Action                                              |
| ------------ | --------------------------------------------------- |
| Drag / wheel | Pan / zoom                                          |
| Click        | Target a system                                     |
| J            | Hyperspace jump to target (from flight)             |
| C            | System chart (target, or current system)            |
| L            | Map layer: territory / stability / events / network |
| H            | Centre on your position                             |
| G            | Whole-galaxy view                                   |
| /            | Find a system by name or survey code                |
| M / Esc      | Close the map                                       |

### Anywhere

| Key | Action               |
| --- | -------------------- |
| P   | Pause / resume music |
| ]   | Next music track     |

Music: `public/music/Track01.mp3` … `Track06.mp3` play in a continuous loop from the first key press.

`#seed=abc123` in the URL forces the galaxy seed for a new game. `window.apiru` in the console exposes the galaxy and state.

## Layout

```
src/
  audio/   music player
  core/    rng, maths, seed, input, events
  data/    stellar classes, cultures, factions, governments/economies, commodities, outfitting, ships
  gen/     galaxy, territory, systems, planets, names, universe
  game/    player state, markets, customs, missions, contacts, renown, save
  sim/     the living galaxy: simulation, conditions, news, trade influence
  flight/  ship physics, cruise, stations, docking computer, traffic and combat AI, weapons, scanner, particles
  render/  colour, planets, bodies, ships, starfield, hyperspace
  scenes/  title, flight, galaxy map, system chart
  ui/      panels, flight HUD, docked panel, comms, tooltip, typewriter
  styles/  terminal theme + CRT
```
