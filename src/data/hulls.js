// Ships you can fly, and the warships of the endgame.
//
// Player hulls are multipliers over the base flight model (constants.js SHIP),
// the base shield and the laser. `armour` scales hull damage taken.

export const PLAYER_HULLS = {
  sparrow: {
    id: 'sparrow',
    name: 'Sparrow',
    desc: 'The light runner you started with. Quick, nimble, small hold.',
    price: 0,
    minTech: 0,
    cargo: 20,
    thrust: 1,
    turn: 1,
    speed: 1,
    shield: 1,
    armour: 1,
    damage: 1,
    shape: 'player',
  },
  mule: {
    id: 'mule',
    name: 'Mule',
    desc: 'Broad-beamed hauler. Twice the hold, thicker plating, sluggish in a fight.',
    price: 6500,
    minTech: 6,
    cargo: 44,
    thrust: 0.8,
    turn: 0.8,
    speed: 0.9,
    shield: 1.15,
    armour: 0.8,
    damage: 1,
    shape: 'playerMule',
  },
  jackal: {
    id: 'jackal',
    name: 'Jackal',
    desc: 'A gunship built from Hegemony scrap. Hard-hitting and fast, hold barely there.',
    price: 9500,
    minTech: 8,
    cargo: 12,
    thrust: 1.2,
    turn: 1.15,
    speed: 1.1,
    shield: 1.4,
    armour: 0.7,
    damage: 1.25,
    shape: 'playerJackal',
  },
}

export const RACK_BONUS = 15 // cargo racks add this much to any hull

export const playerHull = (state) =>
  PLAYER_HULLS[state.shipHull ?? 'sparrow'] ?? PLAYER_HULLS.sparrow

export const cargoCapacityFor = (state, hullId = state.shipHull) =>
  (PLAYER_HULLS[hullId ?? 'sparrow'] ?? PLAYER_HULLS.sparrow).cargo +
  (state.equipment.cargoRacks ? RACK_BONUS : 0)

// What a hull is worth when you trade it in
export const tradeIn = (state) => Math.round(playerHull(state).price * 0.6)

export function hullProblem(state, system, hull, cargoUsed) {
  if ((state.shipHull ?? 'sparrow') === hull.id) return 'YOUR CURRENT SHIP'
  if (system.tech < hull.minTech) return `NEEDS TECH ${hull.minTech}`
  if (state.credits + tradeIn(state) < hull.price) return 'TOO EXPENSIVE'
  if (cargoUsed > cargoCapacityFor(state, hull.id))
    return 'EMPTY YOUR HOLD FIRST'
  return null
}

export function buyHull(state, system, hull, cargoUsed) {
  if (hullProblem(state, system, hull, cargoUsed)) return false
  state.credits += tradeIn(state) - hull.price
  state.shipHull = hull.id
  state.cargoCapacity = cargoCapacityFor(state)
  state.hull = 100
  return true
}

// ---------- warships ----------

const gun = (damage, cooldown, speed = 900, life = 1.2) => ({
  damage,
  cooldown,
  speed,
  life,
})

export const WARSHIPS = {
  // Hegemony line warship: black iron, red eyes, built to grind you down
  warhound: {
    faction: 'ashkur',
    shape: 'warhound',
    name: 'Warhound',
    hull: 120,
    shield: 80,
    weapon: gun(10, 0.32),
    speed: [250, 310],
    turn: 2.4,
    scale: 1.25,
    hitRadius: 19,
  },
  // Holy Orders battle cutter: slower, tougher, hits like a sermon
  reliquary: {
    faction: 'nekhet',
    shape: 'reliquary',
    name: 'Reliquary',
    hull: 150,
    shield: 100,
    weapon: gun(12, 0.42),
    speed: [220, 280],
    turn: 2.1,
    scale: 1.3,
    hitRadius: 20,
  },
  // the alliance's own
  frigate: {
    faction: 'apiru',
    shape: 'frigate',
    name: 'ʿApiru Frigate',
    hull: 170,
    shield: 90,
    weapon: gun(10, 0.3),
    speed: [280, 320],
    turn: 2.3,
    scale: 1.5,
    hitRadius: 22,
  },
  militia: {
    faction: 'apiru',
    shape: 'apiru',
    name: 'Militia Cutter',
    hull: 70,
    shield: 40,
    weapon: gun(7, 0.34),
    speed: [280, 330],
    turn: 2.8,
    scale: 1,
    hitRadius: 16,
  },
  // the thrones' flagships: slow, vast, bristling with turrets
  flagshipAshkur: {
    faction: 'ashkur',
    shape: 'flagshipAshkur',
    name: 'The Iron Labarna',
    hull: 1500,
    shield: 600,
    weapon: gun(11, 0.2, 950, 1.4),
    speed: [70, 70],
    turn: 0.35,
    scale: 7,
    hitRadius: 100,
    flagship: true,
    turretRange: 1400,
    turrets: [
      [90, -30],
      [90, 30],
      [10, -60],
      [10, 60],
      [-80, -45],
      [-80, 45],
    ],
  },
  flagshipNekhet: {
    faction: 'nekhet',
    shape: 'flagshipNekhet',
    name: 'The Eye of Nekhet',
    hull: 1700,
    shield: 650,
    weapon: gun(12, 0.22, 950, 1.4),
    speed: [60, 60],
    turn: 0.3,
    scale: 7.2,
    hitRadius: 105,
    flagship: true,
    turretRange: 1400,
    turrets: [
      [120, 0],
      [20, -70],
      [20, 70],
      [-50, -40],
      [-50, 40],
      [-95, -60],
      [-95, 60],
    ],
  },
}

export const EMPIRE_WARSHIP = { ashkur: 'warhound', nekhet: 'reliquary' }
export const EMPIRE_FLAGSHIP = {
  ashkur: 'flagshipAshkur',
  nekhet: 'flagshipNekhet',
}
