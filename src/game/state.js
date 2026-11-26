const SAVE_KEY = 'apiru.save.v1'

export const MAX_FUEL = 7

export function createState(galaxy) {
  return {
    seed: galaxy.seed,
    location: galaxy.startSystem.id,
    fuel: MAX_FUEL,
    maxFuel: MAX_FUEL,
    fuelPrice: 2.4, 
    credits: 100,
    day: 1,
    visited: new Set([galaxy.startSystem.id]),
  }
}

export const jumpDistance = (galaxy, state, target) => {
  const here = galaxy.systems[state.location]
  return Math.hypot(target.x - here.x, target.y - here.y)
}

export function canJump(galaxy, state, target) {
  return target.id !== state.location && jumpDistance(galaxy, state, target) <= state.fuel
}

export function jump(galaxy, state, target) {
  const d = jumpDistance(galaxy, state, target)
  state.fuel = Math.max(0, state.fuel - d)
  state.day += Math.max(1, Math.round(d / 2))
  state.location = target.id
  state.visited.add(target.id)
  return d
}

export function refuel(state) {
  const wanted = state.maxFuel - state.fuel
  const affordable = state.credits / state.fuelPrice
  const amount = Math.min(wanted, affordable)
  state.fuel += amount
  state.credits = Math.max(0, state.credits - amount * state.fuelPrice)
  return amount
}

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
