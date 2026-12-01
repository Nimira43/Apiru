import { clamp } from '../core/math.js'
import { forkRng } from '../core/rng.js'
import { FACTIONS } from '../data/factions.js'
import { COMMODITIES, COMMODITY, isIllegal } from '../data/commodities.js'

const SPREAD = 0.06 
const RECOVERY = 0.88 
const BLACK_PREMIUM = { buy: 1.3, sell: 1.6 }

const isConquered = (s) =>
  s.owner !== 'independent' && s.heritage !== FACTIONS[s.owner].culture

export const hasBlackMarket = (s) =>
  s.inhabited &&
  s.owner !== 'independent' &&
  !s.capital &&
  (s.stability < 55 || s.government === 'Penal Colony' || isConquered(s))

const baselines = new Map()

function baseline(galaxy, s) {
  const key = `${galaxy.seed}:${s.id}`
  if (baselines.has(key)) return baselines.get(key)
  const rng = forkRng(galaxy.seed, `market:${s.id}`)
  const view = { ...s, conquered: isConquered(s) }
  const scale = clamp(0.5 + Math.sqrt(s.population), 0.6, 4)

  const goods = {}
  for (const c of COMMODITIES) {
    let f = c.econ?.[s.economy] ?? 1
    if (c.tech) f *= 1 + (c.tech * (s.tech - 7)) / 8
    if (c.mod) f *= c.mod(view)
    if (c.essential) f *= 1 + Math.max(0, 60 - s.stability) / 120
    f *= rng.float(0.9, 1.1)

    const produced = c.producers ? c.producers(view) : f < 0.85
    let stock
    if (c.producers && !produced) stock = 0
    else if (produced) stock = rng.int(50, 120) * scale
    else if (f > 1.15) stock = rng.int(3, 15) * scale
    else stock = rng.int(12, 40) * scale

    goods[c.id] = { mid: c.base * f, eq: Math.round(stock) }
  }
  const result = { goods }
  baselines.set(key, result)
  return result
}

function disturbance(state, s) {
  const m = state.markets[s.id]
  if (!m) return {}
  const decay = Math.pow(RECOVERY, Math.max(0, state.day - m.day))
  const out = {}
  for (const [id, d] of Object.entries(m.delta)) out[id] = d * decay
  return out
}

function commit(state, s, id, change) {
  const current = disturbance(state, s)
  current[id] = (current[id] ?? 0) + change
  for (const k of Object.keys(current))
    if (Math.abs(current[k]) < 0.5) delete current[k]
  state.markets[s.id] = { day: state.day, delta: current }
}

export function getMarket(galaxy, state, s) {
  if (!s.inhabited) return null
  const { goods } = baseline(galaxy, s)
  const dist = disturbance(state, s)
  const black = hasBlackMarket(s)

  const listings = []
  for (const c of COMMODITIES) {
    const illegal = isIllegal(c, s.owner)
    if (illegal && !black) continue
    const g = goods[c.id]
    const stock = Math.max(0, Math.round(g.eq + (dist[c.id] ?? 0)))
    const pressure = clamp(Math.pow((g.eq + 6) / (stock + 6), 0.4), 0.55, 2.2)
    const mid = g.mid * pressure
    const premium = illegal ? BLACK_PREMIUM : { buy: 1, sell: 1 }
    listings.push({
      id: c.id,
      name: c.name,
      buy: Math.max(1, mid * (1 + SPREAD) * premium.buy),
      sell: Math.max(0.5, mid * (1 - SPREAD) * premium.sell),
      stock: illegal ? Math.min(stock, 6) : stock,
      illegal,
      held: state.cargo[c.id] ?? 0,
      ratio: g.mid / c.base, 
    })
  }
  return { listings, black, faction: s.owner }
}

export const cargoUsed = (state) =>
  Object.values(state.cargo).reduce((sum, n) => sum + n, 0)

export function buy(galaxy, state, s, id, wanted) {
  const listing = getMarket(galaxy, state, s)?.listings.find((l) => l.id === id)
  if (!listing) return 0
  const space = state.cargoCapacity - cargoUsed(state)
  const affordable = Math.floor(state.credits / listing.buy)
  const qty = Math.max(0, Math.min(wanted, listing.stock, space, affordable))
  if (!qty) return 0
  let cost = 0
  for (let i = 0; i < qty; i++) {
    cost += currentPrice(galaxy, state, s, id, 'buy')
    commit(state, s, id, -1)
  }
  state.credits -= cost
  state.cargo[id] = (state.cargo[id] ?? 0) + qty
  return qty
}

export function sell(galaxy, state, s, id, wanted) {
  const listing = getMarket(galaxy, state, s)?.listings.find((l) => l.id === id)
  const held = state.cargo[id] ?? 0
  if (!listing || !held) return 0
  const qty = Math.min(wanted, held)
  let income = 0
  for (let i = 0; i < qty; i++) {
    income += currentPrice(galaxy, state, s, id, 'sell')
    commit(state, s, id, 1)
  }
  state.credits += income
  state.cargo[id] = held - qty
  if (!state.cargo[id]) delete state.cargo[id]
  return qty
}

function currentPrice(galaxy, state, s, id, side) {
  return getMarket(galaxy, state, s).listings.find((l) => l.id === id)[side]
}

export function recordPrices(galaxy, state, s) {
  const market = getMarket(galaxy, state, s)
  if (!market) return
  state.marketLog[s.id] = {
    day: state.day,
    prices: Object.fromEntries(
      market.listings.map((l) => [
        l.id,
        [Math.round(l.buy), Math.round(l.sell), l.stock],
      ]),
    ),
  }
}

export function summariseLog(entry) {
  const rows = Object.entries(entry.prices).map(([id, [b, s, stock = 1]]) => ({
    id,
    name: COMMODITY[id].name,
    buy: b,
    sell: s,
    stock,
    rel: (b + s) / 2 / COMMODITY[id].base,
  }))
  rows.sort((a, b) => a.rel - b.rel)
  return {
    cheap: rows.filter((r) => r.stock > 0 && r.rel < 1).slice(0, 3),
    dear: rows
      .filter((r) => r.rel > 1)
      .slice(-3)
      .reverse(),
  }
}
