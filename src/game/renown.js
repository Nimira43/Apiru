// Renown: how much the March has heard of you. Unlocks harder jobs.
// Heat: how close each empire is to putting a name to the trouble. Cools daily.
// Conscience: what kind of ʿApiru you are. Mercy and cruelty are both remembered.
import { clamp } from '../core/math.js'

export const TIERS = [
  { name: 'Drifter', at: 0 },
  { name: 'Runner', at: 8 },
  { name: 'Agitator', at: 25 },
  { name: 'Saboteur', at: 50 },
  { name: 'Liberator', at: 90 },
]

export const WANTED = 60 // heat at which an empire is actively looking for you
const HEAT_DECAY = 1 // per day

export function tierIndex(renown) {
  let t = 0
  TIERS.forEach((tier, i) => {
    if (renown >= tier.at) t = i
  })
  return t
}

export const tierName = (renown) => TIERS[tierIndex(renown)].name

// Returns the new tier's name if this gain crossed a threshold
export function addRenown(state, amount) {
  const before = tierIndex(state.renown)
  state.renown = Math.max(0, state.renown + amount)
  const after = tierIndex(state.renown)
  return after > before ? TIERS[after].name : null
}

export function addHeat(state, faction, amount) {
  if (faction === 'independent') return
  state.heat[faction] = clamp(state.heat[faction] + amount, 0, 100)
}

export function coolHeat(state, days) {
  for (const f of Object.keys(state.heat))
    state.heat[f] = Math.max(0, state.heat[f] - HEAT_DECAY * days)
}

export const isWanted = (state, faction) => (state.heat[faction] ?? 0) >= WANTED

// Merciful, Hard or Ruthless, by the balance of your deeds
export function conscienceLabel(state) {
  const { mercy, cruelty } = state.conscience
  if (cruelty === 0 && mercy === 0) return 'UNKNOWN'
  const balance = mercy - cruelty
  if (balance >= 3) return 'MERCIFUL'
  if (balance <= -3) return 'RUTHLESS'
  return 'HARD'
}

export const isRuthless = (state) =>
  state.conscience.cruelty - state.conscience.mercy > 3
