// The player's live state. Together with the seed this is the whole save file:
// the galaxy itself is always rebuilt from the seed.
const SAVE_KEY = 'apiru.save.v1'

export const MAX_FUEL = 7
export const INSURANCE_FEE = 25
export const STARTING_CREDITS = 1000

export function createState(galaxy) {
  return {
    seed: galaxy.seed,
    location: galaxy.startSystem.id,
    fuel: MAX_FUEL,
    maxFuel: MAX_FUEL,
    fuelPrice: 2.4, // credits per light-year
    hull: 100, // percent
    repairPrice: 0.8, // credits per percent
    credits: STARTING_CREDITS,
    day: 1,
    docked: true,
    lastDocked: galaxy.startSystem.id,
    visited: new Set([galaxy.startSystem.id]),
    cargo: {}, // commodity id -> tonnes
    cargoCapacity: 20,
    equipment: {
      cargoRacks: false,
      fuelTank: false,
      dockingComputer: false,
      beamLaser: false,
      shieldBooster: false,
      militaryArmour: false,
    },
    offences: { ashkur: 0, nekhet: 0 },
    markets: {}, // system id -> { day, delta } : your effect on local markets
    marketLog: {}, // system id -> { day, prices } : prices you have seen
    renown: 0,
    heat: { ashkur: 0, nekhet: 0 },
    conscience: { mercy: 0, cruelty: 0 },
    contacts: [],
    missions: { active: [], offered: null },
    sim: null, // the living galaxy (see sim/simulation.js)
    simDay: 0,
  }
}

export const jumpDistance = (galaxy, state, target) => {
  const here = galaxy.systems[state.location]
  return Math.hypot(target.x - here.x, target.y - here.y)
}

export function canJump(galaxy, state, target) {
  return (
    target.id !== state.location &&
    jumpDistance(galaxy, state, target) <= state.fuel
  )
}

export function jump(galaxy, state, target) {
  const d = jumpDistance(galaxy, state, target)
  state.fuel = Math.max(0, state.fuel - d)
  state.day += Math.max(1, Math.round(d / 2))
  state.location = target.id
  state.docked = false
  state.visited.add(target.id)
  return d
}

export const refuelCost = (state) =>
  Math.min((state.maxFuel - state.fuel) * state.fuelPrice, state.credits)

export function refuel(state) {
  const amount = refuelCost(state) / state.fuelPrice
  state.fuel = Math.min(state.maxFuel, state.fuel + amount)
  state.credits = Math.max(0, state.credits - amount * state.fuelPrice)
  return amount
}

export const repairCost = (state) =>
  Math.min((100 - state.hull) * state.repairPrice, state.credits)

export function repair(state) {
  const amount = repairCost(state) / state.repairPrice
  state.hull = Math.min(100, state.hull + amount)
  state.credits = Math.max(0, state.credits - amount * state.repairPrice)
  return amount
}

// Ship lost: the insurers rebuild you at the last station you docked at
export function respawn(state) {
  state.location = state.lastDocked
  state.hull = 100
  state.fuel = state.maxFuel
  state.credits = Math.max(0, state.credits - INSURANCE_FEE)
  state.cargo = {} // the insurers don't cover cargo
  state.docked = true
}

// ---------- persistence ----------

export function save(state) {
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({ ...state, visited: [...state.visited] }),
    )
  } catch {
    // storage full or blocked: the game carries on unsaved
  }
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    return { ...data, visited: new Set(data.visited) }
  } catch {
    return null
  }
}
