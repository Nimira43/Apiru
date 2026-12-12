// The rising: the alliance of free worlds, safe houses, followers, cells,
// uprisings, wingmen and the hidden base. Everything here reads and writes
// state.resistance (saved with the game) and the live galaxy.
import { clamp } from '../core/math.js'
import { forkRng } from '../core/rng.js'
import { isEmpire } from '../data/factions.js'
import { publish } from '../sim/news.js'
import { addCondition, hasCondition } from '../sim/conditions.js'
import { tierIndex, addHeat } from './renown.js'
import { generateName } from '../gen/names.js'

export const RESISTANCE = {
  joinInfluence: 12, // how much a free world must owe you to join
  joinTier: 2, // Agitator
  safehousePrice: 500,
  vaultCapacity: 100,
  cellFollowers: 10,
  cellPrice: 100,
  maxCells: 5,
  cellRange: 20, // ly from where you form it
  uprisingFollowers: 20,
  uprisingWeapons: 10,
  uprisingUnrest: 50,
  wingPrice: 600,
  wingUpkeep: 15, // credits per wingman per day
  maxWing: 2,
  baseSurvey: 300,
  baseRange: 15,
  baseStages: [
    { commodity: 'alloys', qty: 20, label: 'Frame' },
    { commodity: 'machinery', qty: 15, label: 'Fittings' },
    { commodity: 'electronics', qty: 10, label: 'Systems' },
  ],
}

export function initResistance(state) {
  state.resistance ??= {}
  const r = state.resistance
  r.followers ??= 0
  r.safehouses ??= {}
  r.vault ??= {}
  r.cells ??= []
  r.wingmen ??= []
  r.base ??= null
  r.wingOrder ??= 'escort'
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export const allianceWorlds = (galaxy) =>
  galaxy.systems.filter((s) => s.owner === 'apiru')
export const isBaseSystem = (state, s) =>
  state.resistance.base?.systemId === s.id
export const baseBuilt = (state) => Boolean(state.resistance.base?.built)

// where you can run the resistance from: alliance worlds and the finished base
export const isHaven = (state, s) =>
  s.owner === 'apiru' || (isBaseSystem(state, s) && baseBuilt(state))

// ---------- the alliance ----------

export function joinProblem(state, s) {
  if (s.owner !== 'independent') return 'Only free independent worlds can join'
  if (!state.sim.friendly?.[s.id])
    return 'This world does not trust the ʿApiru yet'
  if (tierIndex(state.renown) < RESISTANCE.joinTier)
    return 'They need to hear your name first (Agitator)'
  if ((state.sim.influence?.[s.id] ?? 0) < RESISTANCE.joinInfluence)
    return 'Do more for this world before you ask'
  return null
}

export function joinAlliance(state, s) {
  if (joinProblem(state, s)) return false
  s.owner = 'apiru'
  s.government = 'Free Council'
  s.region = 'free'
  s.garrison = 0
  publish(state.sim, state.day, 'joined', { id: s.id, name: s.name }, 3)
  return true
}

// ---------- safe houses and the vault ----------

export function openSafehouse(state, s) {
  const r = state.resistance
  if (
    s.owner !== 'apiru' ||
    r.safehouses[s.id] ||
    state.credits < RESISTANCE.safehousePrice
  )
    return false
  state.credits -= RESISTANCE.safehousePrice
  r.safehouses[s.id] = state.day
  return true
}

export const hasVault = (state, s) =>
  Boolean(state.resistance.safehouses[s.id]) ||
  (isBaseSystem(state, s) && baseBuilt(state))

export const vaultUsed = (state) =>
  Object.values(state.resistance.vault).reduce((a, b) => a + b, 0)

// move goods between hold and vault. dir: 'store' | 'take'
export function moveVault(state, id, qty, dir, holdSpace) {
  const v = state.resistance.vault
  if (dir === 'store') {
    const n = Math.min(
      qty,
      state.cargo[id] ?? 0,
      RESISTANCE.vaultCapacity - vaultUsed(state),
    )
    if (n <= 0) return 0
    state.cargo[id] -= n
    if (!state.cargo[id]) delete state.cargo[id]
    v[id] = (v[id] ?? 0) + n
    return n
  }
  const n = Math.min(qty, v[id] ?? 0, holdSpace)
  if (n <= 0) return 0
  v[id] -= n
  if (!v[id]) delete v[id]
  state.cargo[id] = (state.cargo[id] ?? 0) + n
  return n
}

// ---------- cells and uprisings ----------

export function cellTargets(galaxy, state, origin) {
  const taken = new Set(state.resistance.cells.map((c) => c.systemId))
  return galaxy.systems
    .filter(
      (s) =>
        s.inhabited &&
        isEmpire(s.owner) &&
        !(s.capital && s.owner === s.capital) &&
        !taken.has(s.id) &&
        dist(s, origin) <= RESISTANCE.cellRange,
    )
    .sort((a, b) => b.unrest - a.unrest)
    .slice(0, 6)
}

export function cellProblem(state) {
  const r = state.resistance
  if (r.cells.length >= RESISTANCE.maxCells)
    return 'All your people are committed'
  if (r.followers < RESISTANCE.cellFollowers)
    return `Needs ${RESISTANCE.cellFollowers} followers`
  if (state.credits < RESISTANCE.cellPrice)
    return `Needs ${RESISTANCE.cellPrice} CR`
  return null
}

export function formCell(state, target) {
  if (cellProblem(state)) return false
  const r = state.resistance
  r.followers -= RESISTANCE.cellFollowers
  state.credits -= RESISTANCE.cellPrice
  r.cells.push({
    id: `cell${state.day}-${target.id}`,
    systemId: target.id,
    since: state.day,
  })
  return true
}

export function uprisingProblem(state, cell, galaxy) {
  const s = galaxy.systems[cell.systemId]
  if (!isEmpire(s.owner)) return 'This world is no longer imperial'
  if (hasCondition(s, 'rebellion')) return 'Already in revolt'
  if (s.unrest < RESISTANCE.uprisingUnrest)
    return `Unrest must reach ${RESISTANCE.uprisingUnrest}%`
  if (state.resistance.followers < RESISTANCE.uprisingFollowers)
    return `Needs ${RESISTANCE.uprisingFollowers} followers`
  if ((state.cargo.weapons ?? 0) < RESISTANCE.uprisingWeapons)
    return `Needs ${RESISTANCE.uprisingWeapons}t of weapons in your hold`
  return null
}

// The cell rises, armed and organised. If the garrison breaks, the world joins the alliance.
export function launchUprising(galaxy, state, cell) {
  if (uprisingProblem(state, cell, galaxy)) return false
  const s = galaxy.systems[cell.systemId]
  const r = state.resistance
  r.followers -= RESISTANCE.uprisingFollowers
  state.cargo.weapons -= RESISTANCE.uprisingWeapons
  if (!state.cargo.weapons) delete state.cargo.weapons
  r.cells = r.cells.filter((c) => c !== cell)
  addCondition(s, 'rebellion', state.day + 999)
  s.garrison = Math.max(0, s.garrison - 40)
  s.unrest = clamp(s.unrest + 20, 0, 100)
  state.sim.backed ??= {}
  state.sim.backed[s.id] = true
  addHeat(state, s.owner, 15)
  publish(
    state.sim,
    state.day,
    'uprising',
    { id: s.id, name: s.name, owner: s.owner },
    3,
  )
  return true
}

// ---------- wingmen ----------

export function wingProblem(state, s) {
  const r = state.resistance
  if (!isHaven(state, s)) return 'Pilots only sign up at ʿApiru havens'
  if (r.wingmen.length >= RESISTANCE.maxWing) return 'Your wing is full'
  if (state.credits < RESISTANCE.wingPrice)
    return `Needs ${RESISTANCE.wingPrice} CR`
  return null
}

export function hireWingman(galaxy, state, s) {
  if (wingProblem(state, s)) return null
  const rng = forkRng(
    galaxy.seed,
    `wing:${state.day}:${state.resistance.wingmen.length}:${Math.random()}`,
  )
  const w = {
    id: `w${Date.now().toString(36)}`,
    name: generateName(rng, s.heritage) ?? 'Nameless',
    hull: 100,
    kills: 0,
    joined: state.day,
  }
  state.credits -= RESISTANCE.wingPrice
  state.resistance.wingmen.push(w)
  return w
}

export const wingDamageBonus = (w) => 1 + Math.min(0.5, w.kills * 0.05)

// ---------- the hidden base ----------

export function baseSites(galaxy, state, origin) {
  return galaxy.systems
    .filter((s) => !s.inhabited && dist(s, origin) <= RESISTANCE.baseRange)
    .sort((a, b) => dist(a, origin) - dist(b, origin))
    .slice(0, 6)
}

export function foundBase(state, s) {
  if (
    state.resistance.base ||
    state.credits < RESISTANCE.baseSurvey ||
    s.inhabited
  )
    return false
  state.credits -= RESISTANCE.baseSurvey
  state.resistance.base = {
    systemId: s.id,
    stage: 0,
    delivered: 0,
    built: false,
    founded: state.day,
  }
  return true
}

export const baseStage = (state) => {
  const b = state.resistance.base
  return b && !b.built ? RESISTANCE.baseStages[b.stage] : null
}

// Unload building materials at the site. Returns a message, or null.
export function deliverToBase(state) {
  const b = state.resistance.base
  const stage = baseStage(state)
  if (!stage) return null
  const held = state.cargo[stage.commodity] ?? 0
  if (!held) return null
  const n = Math.min(held, stage.qty - b.delivered)
  state.cargo[stage.commodity] -= n
  if (!state.cargo[stage.commodity]) delete state.cargo[stage.commodity]
  b.delivered += n
  if (b.delivered < stage.qty)
    return `BASE ${stage.label.toUpperCase()}: ${b.delivered}/${stage.qty}T ${stage.commodity.toUpperCase()}`
  b.stage += 1
  b.delivered = 0
  if (b.stage >= RESISTANCE.baseStages.length) {
    b.built = true
    return 'THE HIDDEN BASE IS COMPLETE · DOCKING OPEN'
  }
  return `${stage.label.toUpperCase()} COMPLETE · NEXT: ${RESISTANCE.baseStages[b.stage].label.toUpperCase()}`
}

// ---------- the daily tick ----------

// Runs once per game day. Returns comms lines [{ text, kind }].
export function resistanceDay(galaxy, state, day) {
  const r = state.resistance
  const out = []
  const rng = forkRng(galaxy.seed, `resistance:${day}`)

  // followers drift in from free worlds and safe houses
  const alliance = allianceWorlds(galaxy).length
  const friendly = Object.keys(state.sim.friendly ?? {}).length
  r.followers +=
    alliance * 0.4 + friendly * 0.15 + Object.keys(r.safehouses).length
  r.followers = Math.min(r.followers, 200)

  // safe houses on worlds that are no longer free are lost
  for (const id of Object.keys(r.safehouses)) {
    if (galaxy.systems[id].owner !== 'apiru') {
      delete r.safehouses[id]
      out.push({
        text: `SAFE HOUSE ON ${galaxy.systems[id].name.toUpperCase()} LOST`,
        kind: 'crit',
      })
    }
  }

  // cells wear their targets down, and sometimes get caught
  for (const cell of [...r.cells]) {
    const s = galaxy.systems[cell.systemId]
    if (!isEmpire(s.owner)) {
      r.cells = r.cells.filter((c) => c !== cell)
      r.followers += RESISTANCE.cellFollowers // they come home
      continue
    }
    s.unrest = clamp(s.unrest + 0.7, 0, 100)
    s.garrison = Math.max(0, s.garrison - 0.2)
    state.sim.influence ??= {}
    state.sim.influence[s.id] = (state.sim.influence[s.id] ?? 0) + 0.1
    if (rng.chance(0.008 + (state.heat[s.owner] ?? 0) * 0.0002)) {
      r.cells = r.cells.filter((c) => c !== cell)
      addHeat(state, s.owner, 5)
      publish(
        state.sim,
        day,
        'cellLost',
        { id: s.id, name: s.name, owner: s.owner },
        2,
      )
      out.push({
        text: `CELL ON ${s.name.toUpperCase()} UNCOVERED · ARRESTS MADE`,
        kind: 'crit',
      })
    }
  }

  // wingmen want paying
  if (r.wingmen.length) {
    const due = r.wingmen.length * RESISTANCE.wingUpkeep
    if (state.credits >= due) state.credits -= due
    else {
      state.credits = 0
      const gone = r.wingmen.pop()
      out.push({
        text: `${gone.name.toUpperCase()} LEFT YOUR WING · UNPAID`,
        kind: 'crit',
      })
    }
  }

  // a well-known hidden base can be found
  const b = r.base
  if (b?.built) {
    const heat = Math.max(state.heat.ashkur ?? 0, state.heat.nekhet ?? 0)
    if (rng.chance(Math.max(0, heat - 40) / 1500)) {
      const raider =
        (state.heat.ashkur ?? 0) >= (state.heat.nekhet ?? 0)
          ? 'ashkur'
          : 'nekhet'
      r.vault = {}
      b.built = false
      b.stage = RESISTANCE.baseStages.length - 1
      b.delivered = 0
      publish(state.sim, day, 'baseRaided', { owner: raider }, 3)
      out.push({
        text: 'THE HIDDEN BASE HAS BEEN RAIDED · VAULT LOST · SYSTEMS WRECKED',
        kind: 'crit',
      })
    }
  }
  return out
}
