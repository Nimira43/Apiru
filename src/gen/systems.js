import { clamp } from '../core/math.js'
import { FACTIONS, cultureFaction } from '../data/factions.js'
import {
  IMPERIAL_GOVERNMENTS,
  INDEPENDENT_GOVERNMENTS,
  ECONOMIES,
} from '../data/worlds.js'

const TECH_RANGE = {
  march: [4, 10],
  fringe: [3, 9],
  wilds: [1, 6],
}

function rollTech(rng, s) {
  if (s.capital) return 15
  if (s.owner !== 'independent')
    return Math.round(clamp(13 - s.reach * 7 + rng.float(-2, 2), 4, 14))
  const [lo, hi] = TECH_RANGE[s.region] ?? [2, 8]
  return rng.int(lo, hi)
}

function rollEconomy(rng, tech) {
  const t = tech / 15
  return rng.pickWeighted(
    ECONOMIES.map(([name, low, high]) => [name, low + (high - low) * t + 0.01]),
  )
}

function rollStability(rng, s) {
  let base
  if (s.capital) base = 95
  else if (s.owner === 'independent')
    base = s.government === 'Anarchy' ? 25 : rng.int(45, 70)
  else base = { core: 85, province: 72, border: 55 }[s.region] ?? 65

  const founders = cultureFaction(s.heritage)
  if (s.owner !== 'independent' && founders.id !== s.owner)
    base -= founders.id === 'independent' ? 10 : 25

  return Math.round(clamp(base + rng.float(-8, 8), 5, 99))
}

function rollPopulation(rng, s) {
  if (s.capital) return rng.float(18, 30)
  return Math.max(0.01, Math.pow(rng.float(0.05, 1), 2) * (2 + s.tech * 0.8))
}

export function populateSystems(rng, systems, nextName, nextCode) {
  for (const s of systems) {
    const imperial = s.owner !== 'independent'

    let settle = 0.06 + 0.24 * s.cls.lifeFactor
    if (imperial) settle += 0.32 * (1 - s.reach)
    else if (s.region === 'march') settle += 0.15
    else if (s.region === 'wilds') settle -= 0.08
    s.inhabited = Boolean(s.capital) || rng.chance(clamp(settle, 0.03, 0.95))

    s.designation = nextCode(FACTIONS[s.owner].culture)

    if (!s.inhabited) {
      s.name = null
      s.tech = 0
      s.population = 0
      s.government = 'Uninhabited'
      s.economy = 'None'
      s.stability = null
      continue
    }

    s.name = s.capital ? FACTIONS[s.capital].capital : nextName(s.heritage)
    s.tech = rollTech(rng, s)
    s.population = rollPopulation(rng, s)
    s.government = s.capital
      ? 'Throne World'
      : rng.pickWeighted(
          imperial ? IMPERIAL_GOVERNMENTS : INDEPENDENT_GOVERNMENTS,
        )
    s.economy = rollEconomy(rng, s.tech)
    s.stability = rollStability(rng, s)
  }
}

export const displayName = (s) => s.name ?? s.designation
