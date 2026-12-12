import { isEmpire } from '../data/factions.js'
// How the player's cargo moves a world. Called after a sale.
// Returns a line for the comms log, or null if nothing notable happened.
import { clamp } from '../core/math.js'
import { hasCondition } from './conditions.js'

export function applySale(s, commodityId, qty, sim) {
  const owe = (n) => {
    if (!sim) return
    sim.influence ??= {}
    sim.influence[s.id] = (sim.influence[s.id] ?? 0) + n
  }
  const suffering =
    hasCondition(s, 'famine') ||
    hasCondition(s, 'plague') ||
    hasCondition(s, 'warzone') ||
    s.stability < 45

  // relief: food and medicine where they're needed steady a world
  if ((commodityId === 'grain' || commodityId === 'medicine') && suffering) {
    const gain = Math.min(qty * (commodityId === 'medicine' ? 0.5 : 0.25), 12)
    s.stability = clamp(s.stability + gain, 0, 99)
    s.unrest = clamp(s.unrest - gain * 0.8, 0, 100)
    owe(gain * 0.4)
    return gain >= 1
      ? `THE PEOPLE OF ${s.name.toUpperCase()} WILL REMEMBER THIS · STABILITY +${gain.toFixed(0)}`
      : null
  }

  // guns on a restless imperial world end up in the wrong hands
  if (commodityId === 'weapons' && isEmpire(s.owner) && s.stability < 60) {
    const gain = Math.min(qty * 0.6, 15)
    s.unrest = clamp(s.unrest + gain, 0, 100)
    owe(gain * 0.3)
    return gain >= 1
      ? `THE WEAPONS WILL FIND THEIR WAY TO THE DISCONTENTED · UNREST +${gain.toFixed(0)}`
      : null
  }

  // the Scriptures feed the hidden Pure
  if (commodityId === 'scriptures' && s.owner === 'nekhet') {
    const gain = Math.min(qty, 20)
    s.unrest = clamp(s.unrest + gain, 0, 100)
    return `THE PURE OF ${s.name.toUpperCase()} GROW BOLDER · UNREST +${gain.toFixed(0)}`
  }

  // forged papers let the hunted vanish from imperial rolls
  if (commodityId === 'papers' && isEmpire(s.owner)) {
    const gain = Math.min(qty * 0.8, 15)
    s.unrest = clamp(s.unrest + gain, 0, 100)
    return gain >= 1
      ? `NEW NAMES FOR THE HUNTED OF ${s.name.toUpperCase()} · UNREST +${gain.toFixed(0)}`
      : null
  }

  return null
}
