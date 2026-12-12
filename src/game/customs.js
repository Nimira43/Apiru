// Customs inspections on docking. Only imperial stations check, and only
// contraband matters. Ashkur fines you and never forgets; Nekhet confiscates,
// marks you a heretic, then sells you forgiveness.
import { clamp } from '../core/math.js'
import { COMMODITY, isIllegal } from '../data/commodities.js'
import { missionContraband, failMissions } from './missions.js'
import { addHeat } from './renown.js'
import { isEmpire } from '../data/factions.js'

const INSPECTION_CHANCE = {
  'Throne World': 0.95,
  'Military Governorate': 0.85,
  'Penal Colony': 0.7,
  'Imperial Province': 0.5,
  'Client Kingdom': 0.35,
}

export const ABSOLUTION_PRICE = 150 // per recorded offence

export function contrabandFor(state, faction) {
  return Object.entries(state.cargo)
    .filter(([id, qty]) => qty > 0 && isIllegal(COMMODITY[id], faction))
    .map(([id, qty]) => ({ id, qty, name: COMMODITY[id].name }))
}

export function inspectionChance(state, s, dockmaster = false) {
  if (!isEmpire(s.owner)) return 0
  const base = INSPECTION_CHANCE[s.government] ?? 0.5
  // every past offence, and every bit of heat, makes them look harder
  const p =
    base + state.offences[s.owner] * 0.05 + (state.heat?.[s.owner] ?? 0) * 0.004
  // a friendly dockmaster loses the paperwork
  return clamp(p - (dockmaster ? 0.35 : 0), 0, 0.98)
}

// Runs on docking. Returns null (no inspection) or { caught, ... }.
// Mission cargo counts too: forged orders and charges are seized like anything else.
export function inspect(
  state,
  s,
  { roll = Math.random(), dockmaster = false } = {},
) {
  const contraband = contrabandFor(state, s.owner)
  const jobs = missionContraband(state, s.owner)
  if (!contraband.length && !jobs.length) return null
  if (roll > inspectionChance(state, s, dockmaster)) return null

  const record = state.offences[s.owner]
  const severity = 1.5 * (1 + record * 0.25) // repeat offenders pay more
  let fine = 0
  for (const { id, qty } of contraband) {
    fine += qty * COMMODITY[id].base * (COMMODITY[id].penalty ?? 1) * severity
    delete state.cargo[id]
  }
  for (const m of jobs) fine += 60 * m.carry.qty * severity
  failMissions(
    state,
    jobs.map((m) => m.id),
  )
  if (jobs.length) addHeat(state, s.owner, 15)

  fine = Math.round(fine)
  const paid = Math.min(fine, state.credits)
  state.credits -= paid
  state.offences[s.owner] += 1
  return {
    caught: true,
    contraband: [
      ...contraband,
      ...jobs.map((m) => ({ id: m.id, qty: m.carry.qty, name: m.carry.name })),
    ],
    failedJobs: jobs,
    fine,
    paid,
    faction: s.owner,
  }
}

export const absolutionCost = (state) =>
  state.offences.nekhet * ABSOLUTION_PRICE

export function buyAbsolution(state) {
  const cost = absolutionCost(state)
  if (!cost || state.credits < cost) return false
  state.credits -= cost
  state.offences.nekhet = 0
  return true
}
