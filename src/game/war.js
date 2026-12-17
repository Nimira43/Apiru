// Phase 8: the thrones strike back, and the war ends.
//
// Each throne has LEGITIMACY (100 = unshaken) and WRATH towards the ʿApiru.
// Losing worlds bleeds legitimacy; a weak throne breeds unrest everywhere it
// rules, and once it falls to 35% its capital can be stormed. Wrath drives
// counter-offensives: fleets that muster, warn, arrive and lay siege to
// alliance worlds. Fly in and fight, fortify, post frigates, or lose the world.
//
// Everything lives in state.war and is advanced once a day by warDay().
import { clamp } from '../core/math.js'
import { forkRng } from '../core/rng.js'
import { EMPIRES, FACTIONS, isEmpire } from '../data/factions.js'
import { publish } from '../sim/news.js'
import {
  addCondition,
  removeCondition,
  hasCondition,
} from '../sim/conditions.js'
import { addRenown } from './renown.js'
import { COMMODITY } from '../data/commodities.js'

export const WAR = {
  vulnerable: 35, // legitimacy at which a capital can be stormed
  recovery: 0.04, // legitimacy regained per day
  liberated: 6, // legitimacy lost when the ʿApiru free one of its worlds
  breakaway: 1.5,
  conquered: 1,
  repelled: 5,
  crushed: 2, // legitimacy regained by crushing a backed rising
  retaken: 3,
  stormFailed: 8,
  weakUnrest: 0.004, // × (70 - legitimacy) unrest per day on its worlds
  contagion: 0.12, // unrest per day on imperial worlds next to free ones
  wrathCrackdown: 10,
  wrathWar: 30,
  musterDays: 4, // warning before a fleet arrives
  siegeDays: 2, // how long it sits over the world before the outcome
  reach: 26,
  baseDefence: 20,
  fortify: { followers: 5, credits: 200, amount: 10, max: 100 },
  frigate: {
    credits: 800,
    goods: { alloys: 10, machinery: 5, weapons: 5 },
    defence: 25,
    max: 12,
  },
  stormFrigates: 3,
}

export function initWar(state) {
  state.war ??= {}
  const w = state.war
  w.legit ??= { ashkur: 100, nekhet: 100 }
  w.wrath ??= { ashkur: 0, nekhet: 0 }
  w.nextAssault ??= { ashkur: 0, nekhet: 0 }
  w.assaults ??= []
  w.fallen ??= {}
  w.storm ??= null
  w.fleet ??= { reserve: 0, posted: {} }
  w.defence ??= {}
  w.warned ??= {}
  w.record ??= {
    liberated: 0,
    repelled: 0,
    lost: 0,
    frigatesLost: 0,
    flagships: 0,
  }
  w.ended ??= null
  w.endingSeen ??= false
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
export const capitalOf = (galaxy, empire) =>
  galaxy.systems.find((s) => s.capital === empire)
export const isFallen = (state, empire) => Boolean(state.war.fallen[empire])
export const isVulnerable = (state, empire) =>
  !isFallen(state, empire) && state.war.legit[empire] <= WAR.vulnerable

export function wrathLevel(state, empire) {
  const w = state.war.wrath[empire]
  if (w >= WAR.wrathWar) return 2
  if (w >= WAR.wrathCrackdown) return 1
  return 0
}

export const WRATH_LABELS = ['WATCHFUL', 'CRACKDOWN', 'WAR ON THE ʿAPIRU']

export const fleetSize = (state) =>
  state.war.fleet.reserve +
  Object.values(state.war.fleet.posted).reduce((a, b) => a + b, 0)

export const defenceOf = (state, s) =>
  (state.war.defence[s.id] ?? WAR.baseDefence) +
  (state.war.fleet.posted[s.id] ?? 0) * WAR.frigate.defence +
  s.stability * 0.2

export const assaultOn = (state, systemId) =>
  state.war.assaults.find((a) => a.targetId === systemId)

// An assault is "live" in a system from its arrival until it resolves
export const liveAssault = (state, systemId) => {
  const a = assaultOn(state, systemId)
  return a && state.day >= a.arrive && a.strength > 0 ? a : null
}

// ---------- hooks from the player's actions ----------

export function onUprising(state, empire) {
  if (isEmpire(empire)) state.war.wrath[empire] += 4
}

export function onJoin(state) {
  for (const e of EMPIRES) if (!isFallen(state, e)) state.war.wrath[e] += 2
}

// ---------- fortify and the fleet ----------

export function fortifyProblem(state, s) {
  const f = WAR.fortify
  if (s.owner !== 'apiru') return 'Only alliance worlds can be fortified'
  if ((state.war.defence[s.id] ?? WAR.baseDefence) >= f.max)
    return 'Defences are at their limit'
  if (state.resistance.followers < f.followers)
    return `Needs ${f.followers} followers`
  if (state.credits < f.credits) return `Needs ${f.credits} CR`
  return null
}

export function fortify(state, s) {
  if (fortifyProblem(state, s)) return false
  const f = WAR.fortify
  state.resistance.followers -= f.followers
  state.credits -= f.credits
  state.war.defence[s.id] = Math.min(
    f.max,
    (state.war.defence[s.id] ?? WAR.baseDefence) + f.amount,
  )
  return true
}

// goods come from your hold first, then the vault
const goodsAvailable = (state, id) =>
  (state.cargo[id] ?? 0) + (state.resistance.vault[id] ?? 0)

function takeGoods(state, id, qty) {
  const fromHold = Math.min(qty, state.cargo[id] ?? 0)
  state.cargo[id] = (state.cargo[id] ?? 0) - fromHold
  if (!state.cargo[id]) delete state.cargo[id]
  const rest = qty - fromHold
  if (rest) {
    state.resistance.vault[id] -= rest
    if (!state.resistance.vault[id]) delete state.resistance.vault[id]
  }
}

export function frigateProblem(state, atBase) {
  const f = WAR.frigate
  if (!atBase) return 'Frigates are built at The Hollow'
  if (fleetSize(state) >= f.max)
    return 'The fleet is as big as the alliance can crew'
  if (state.credits < f.credits) return `Needs ${f.credits} CR`
  for (const [id, qty] of Object.entries(f.goods))
    if (goodsAvailable(state, id) < qty)
      return `Needs ${qty}t ${COMMODITY[id].name.toLowerCase()} (hold or vault)`
  return null
}

export function buildFrigate(state, atBase) {
  if (frigateProblem(state, atBase)) return false
  const f = WAR.frigate
  state.credits -= f.credits
  for (const [id, qty] of Object.entries(f.goods)) takeGoods(state, id, qty)
  state.war.fleet.reserve += 1
  return true
}

export function postFrigate(state, s) {
  const fl = state.war.fleet
  if (s.owner !== 'apiru' || fl.reserve < 1) return false
  fl.reserve -= 1
  fl.posted[s.id] = (fl.posted[s.id] ?? 0) + 1
  return true
}

export function recallFrigate(state, s) {
  const fl = state.war.fleet
  if (!fl.posted[s.id]) return false
  fl.posted[s.id] -= 1
  if (!fl.posted[s.id]) delete fl.posted[s.id]
  fl.reserve += 1
  return true
}

// ---------- storming a throne ----------

export function stormProblem(state, empire) {
  if (isFallen(state, empire)) return 'That throne has already fallen'
  if (state.war.storm) return 'An assault is already under way'
  if (state.war.legit[empire] > WAR.vulnerable)
    return `The throne stands firm (legitimacy ${Math.round(state.war.legit[empire])}%, must fall to ${WAR.vulnerable}%)`
  if (state.war.fleet.reserve < WAR.stormFrigates)
    return `Needs ${WAR.stormFrigates} frigates in reserve`
  return null
}

export function startStorm(state, empire) {
  if (stormProblem(state, empire)) return false
  state.war.storm = {
    empire,
    frigates: state.war.fleet.reserve,
    started: state.day,
  }
  state.war.fleet.reserve = 0
  return true
}

// survivors: frigates still flying when it ended
export function stormLost(state, survivors = 0) {
  const s = state.war.storm
  if (!s) return
  state.war.record.frigatesLost += s.frigates - survivors
  state.war.fleet.reserve += survivors
  state.war.legit[s.empire] = Math.min(
    100,
    state.war.legit[s.empire] + WAR.stormFailed,
  )
  publish(state.sim, state.day, 'stormFailed', { owner: s.empire }, 3)
  state.war.storm = null
}

const FREED_GOVERNMENTS = [
  'Free Confederacy',
  'Commonwealth',
  'Free Confederacy',
  'Anarchy',
]

// The flagship is dead and the capital is open. The throne falls.
export function throneFalls(galaxy, state, survivors = 0) {
  const w = state.war
  const storm = w.storm
  if (!storm) return null
  const empire = storm.empire
  const rng = forkRng(galaxy.seed, `fall:${empire}:${state.day}`)
  const capital = capitalOf(galaxy, empire)

  w.record.frigatesLost += storm.frigates - survivors
  w.record.flagships += 1
  w.fleet.reserve += survivors
  w.storm = null
  w.fallen[empire] = state.day
  w.legit[empire] = 0
  w.wrath[empire] = 0
  w.assaults = w.assaults.filter((a) => a.empire !== empire)
  state.sim.fallen ??= {}
  state.sim.fallen[empire] = state.day
  state.sim.reserves[empire] = 0
  state.sim.friendly ??= {}

  // the capital raises the ʿApiru banner; the rest of the empire breaks apart
  capital.owner = 'apiru'
  capital.government = 'Free Council'
  capital.region = 'free'
  capital.garrison = 0
  capital.unrest = 15
  capital.stability = 50
  applyFallen(galaxy, state)
  for (const s of galaxy.systems) {
    if (!s.inhabited || s.owner !== empire) continue
    s.owner = 'independent'
    s.government = rng.pick(FREED_GOVERNMENTS)
    s.region = 'fringe'
    s.garrison = 0
    s.unrest = 20
    s.stability = Math.min(s.stability, 45)
    removeCondition(s, 'rebellion')
    removeCondition(s, 'purge')
    state.sim.friendly[s.id] = true
  }
  for (const e of EMPIRES)
    if (!isFallen(state, e)) w.wrath[e] = Math.max(w.wrath[e], 40)

  addRenown(state, 30)
  publish(
    state.sim,
    state.day,
    'throneFalls',
    { id: capital.id, name: capital.name, owner: empire },
    3,
  )
  if (EMPIRES.every((e) => isFallen(state, e))) w.ended = state.day
  return capital
}

// Empty systems aren't in the sim's save, so after loading a game the
// territory of a fallen throne has to be dissolved again
export function applyFallen(galaxy, state) {
  for (const e of Object.keys(state.war.fallen))
    for (const s of galaxy.systems)
      if (!s.inhabited && s.owner === e) s.owner = 'independent'
}

// ---------- the daily war ----------

// Runs after the sim's tick for `day`. Returns { lines, territory }.
export function warDay(galaxy, state, day) {
  const w = state.war
  const sim = state.sim
  const lines = []
  let territory = false
  const rng = forkRng(galaxy.seed, `war:${day}`)
  const inhabited = galaxy.systems.filter((s) => s.inhabited)
  const alliance = inhabited.filter((s) => s.owner === 'apiru')

  // --- what the sim did today bleeds or steadies the thrones ---
  for (const ev of sim.lastEvents ?? []) {
    const e = ev.owner
    if (ev.type === 'liberated' && isEmpire(e)) {
      w.legit[e] -= WAR.liberated
      w.wrath[e] += 8
      w.record.liberated += 1
    } else if (ev.type === 'breakaway' && isEmpire(e))
      w.legit[e] -= WAR.breakaway
    else if (ev.type === 'conquest' && isEmpire(ev.defender))
      w.legit[ev.defender] -= WAR.conquered
    else if (ev.type === 'uprisingCrushed' && isEmpire(e))
      w.legit[e] += WAR.crushed
  }

  for (const e of EMPIRES) {
    if (isFallen(state, e)) continue
    w.legit[e] = clamp(w.legit[e] + WAR.recovery, 0, 100)
    // a hunted outlaw stokes the throne's anger
    w.wrath[e] = Math.max(0, w.wrath[e] - 0.05 + (state.heat[e] ?? 0) / 400)
    if (w.legit[e] <= WAR.vulnerable && !w.warned[e]) {
      w.warned[e] = day
      const cap = capitalOf(galaxy, e)
      publish(
        sim,
        day,
        'throneTotters',
        { id: cap.id, name: cap.name, owner: e },
        3,
      )
      lines.push({
        text: `THE ${FACTIONS[e].short.toUpperCase()} THRONE IS VULNERABLE · ${cap.name.toUpperCase()} CAN BE STORMED`,
        kind: 'warn',
      })
    }
    if (w.legit[e] > WAR.vulnerable + 10) w.warned[e] = 0
  }

  // --- a weak throne's people stop believing; free worlds next door spread it ---
  const freeIds = new Set(alliance.map((s) => s.id))
  for (const s of inhabited) {
    if (!isEmpire(s.owner) || (s.capital && s.owner === s.capital)) continue
    const legit = w.legit[s.owner]
    let push = legit < 70 ? (70 - legit) * WAR.weakUnrest : 0
    if (s.links.some(({ id }) => freeIds.has(id))) push += WAR.contagion
    s.unrest = clamp(s.unrest + push, 0, 100)
  }

  // --- counter-offensives: muster, arrive, resolve ---
  for (const e of EMPIRES) {
    if (isFallen(state, e) || !alliance.length) continue
    const level = wrathLevel(state, e)
    if (
      level === 0 ||
      day < w.nextAssault[e] ||
      w.assaults.some((a) => a.empire === e)
    )
      continue
    if ((sim.reserves[e] ?? 0) < 80) continue
    const own = inhabited.filter((s) => s.owner === e)
    const options = alliance
      .filter((t) => !assaultOn(state, t.id) && !t.capital)
      .map((t) => ({ t, d: Math.min(...own.map((o) => dist(o, t))) }))
      .filter(({ d }) => d <= WAR.reach)
    if (!options.length) continue
    // weakest and closest first
    options.sort(
      (a, b) => defenceOf(state, a.t) + a.d - (defenceOf(state, b.t) + b.d),
    )
    const target = options[Math.min(options.length - 1, rng.int(0, 1))].t
    const strength = Math.round(
      (50 + sim.reserves[e] * 0.04 + w.wrath[e] * 0.5) *
        (level === 1 ? 0.8 : 1) *
        rng.float(0.85, 1.15),
    )
    sim.reserves[e] -= strength * 0.6
    w.assaults.push({
      id: `${e}${day}`,
      empire: e,
      targetId: target.id,
      strength,
      strength0: strength,
      mustered: day,
      arrive: day + WAR.musterDays,
      resolve: day + WAR.musterDays + WAR.siegeDays,
    })
    w.nextAssault[e] = day + (level === 2 ? rng.int(14, 22) : rng.int(30, 45))
    publish(
      sim,
      day,
      'muster',
      { id: target.id, name: target.name, owner: e },
      3,
    )
    lines.push({
      text: `${FACTIONS[e].short.toUpperCase()} FLEET MUSTERS AGAINST ${target.name.toUpperCase()} · ARRIVES DAY ${day + WAR.musterDays} · STRENGTH ${strength}`,
      kind: 'crit',
    })
  }

  for (const a of [...w.assaults]) {
    const s = galaxy.systems[a.targetId]
    if (s.owner !== 'apiru') {
      w.assaults = w.assaults.filter((x) => x !== a)
      continue
    }
    if (day === a.arrive) {
      addCondition(s, 'warzone', a.resolve + 1)
      lines.push({
        text: `${FACTIONS[a.empire].short.toUpperCase()} FLEET OVER ${s.name.toUpperCase()} · SIEGE UNTIL DAY ${a.resolve}`,
        kind: 'crit',
      })
    }
    if (day < a.resolve && a.strength > 0) continue
    resolveAssault(galaxy, state, a, rng, lines)
    territory = true
  }

  return { lines, territory }
}

function resolveAssault(galaxy, state, a, rng, lines) {
  const w = state.war
  const s = galaxy.systems[a.targetId]
  w.assaults = w.assaults.filter((x) => x !== a)
  const attack = a.strength * rng.float(0.7, 1.3)
  const defence = defenceOf(state, s) * rng.float(0.8, 1.2)
  if (a.strength <= 0 || attack <= defence) {
    w.legit[a.empire] -= WAR.repelled
    w.record.repelled += 1
    if (!hasCondition(s, 'warzone')) addCondition(s, 'warzone', state.day + 3)
    addRenown(state, 2)
    publish(
      state.sim,
      state.day,
      'assaultRepelled',
      { id: s.id, name: s.name, owner: a.empire },
      3,
    )
    lines.push({
      text: `${s.name.toUpperCase()} HOLDS · THE ${FACTIONS[a.empire].short.toUpperCase()} FLEET IS BROKEN`,
      kind: '',
    })
    return
  }
  // the world falls back under the throne
  const lost = w.fleet.posted[s.id] ?? 0
  w.record.frigatesLost += lost
  w.record.lost += 1
  delete w.fleet.posted[s.id]
  delete w.defence[s.id]
  w.legit[a.empire] = Math.min(100, w.legit[a.empire] + WAR.retaken)
  s.owner = a.empire
  s.government = 'Military Governorate'
  s.region = 'border'
  s.garrison = Math.max(30, a.strength * 0.5)
  s.unrest = 45
  s.stability = 30
  publish(
    state.sim,
    state.day,
    'retaken',
    { id: s.id, name: s.name, owner: a.empire },
    3,
  )
  lines.push({
    text: `${s.name.toUpperCase()} HAS FALLEN TO THE ${FACTIONS[a.empire].short.toUpperCase()}${lost ? ` · ${lost} FRIGATE${lost > 1 ? 'S' : ''} LOST` : ''}`,
    kind: 'crit',
  })
}

// A siege ship died in flight: the assault loses its share of strength.
// Returns true if that broke the assault outright.
export function siegeKill(state, assaultId, count) {
  const a = state.war.assaults.find((x) => x.id === assaultId)
  if (!a) return false
  count ??= clamp(Math.round(a.strength0 / 16), 3, 8)
  a.strength = Math.max(0, a.strength - a.strength0 / count)
  return a.strength <= 0.5
}

export function breakSiege(galaxy, state, assaultId) {
  const a = state.war.assaults.find((x) => x.id === assaultId)
  if (!a) return []
  a.strength = 0
  const lines = []
  resolveAssault(
    galaxy,
    state,
    a,
    forkRng(galaxy.seed, `siege:${assaultId}`),
    lines,
  )
  return lines
}

// ---------- battle plans for the flight scene ----------

// What you fly into when you arrive at `system`, or null
export function battlePlan(galaxy, state, system) {
  const w = state.war
  const a = liveAssault(state, system.id)
  if (a) {
    const count = clamp(Math.round(a.strength0 / 16), 3, 8)
    const alive = Math.max(1, Math.round((a.strength / a.strength0) * count))
    const militia = Math.min(
      4,
      Math.floor((w.defence[system.id] ?? WAR.baseDefence) / 25),
    )
    return {
      kind: 'siege',
      id: a.id,
      empire: a.empire,
      label: `SIEGE OF ${system.name.toUpperCase()}`,
      count,
      waves:
        alive > 4 ? [Math.ceil(alive / 2), Math.floor(alive / 2)] : [alive],
      allies: [
        ...Array(w.fleet.posted[system.id] ?? 0).fill('frigate'),
        ...Array(militia).fill('militia'),
      ],
      flagship: false,
    }
  }
  if (
    w.storm &&
    system.capital === w.storm.empire &&
    system.owner === w.storm.empire
  ) {
    return {
      kind: 'storm',
      id: `storm-${w.storm.empire}`,
      empire: w.storm.empire,
      label: `STORMING ${system.name.toUpperCase()}`,
      waves: [4, 5, 6],
      allies: Array(w.storm.frigates).fill('frigate'),
      flagship: true, // arrives with the last wave
    }
  }
  return null
}

// ---------- the epilogue ----------

export function epilogue(state) {
  const { mercy, cruelty } = state.conscience
  const balance = mercy - cruelty
  if (balance >= 3)
    return {
      title: 'THE FREE REPUBLIC',
      text: [
        'Both thrones are ash. Where the Hegemony drilled its legions and the Temple weighed the souls of the poor, councils now argue late into the night, and nobody is shot for losing the vote.',
        'You were offered a crown at the first Free Assembly. You laughed, and handed it to the miners of a world you once fed through a famine. They melted it down for wiring.',
        'The ʿApiru are no longer outlaws in the March. They are the March, and the stars between the empires belong to whoever flies them.',
      ],
    }
  if (balance <= -3)
    return {
      title: 'THE NEW THRONE',
      text: [
        'Both thrones are ash, and you stand in the hall where the old masters sat. The people cheer, because the people know what happens to those who do not.',
        'The garrisons wear green now. The Weighers have new scales and new names to weigh. The broadsheets say the ʿApiru freed the stars, and nobody prints anything else.',
        'Somewhere in the March, in a hold full of contraband, someone is whispering a new word for those who answer to no one. It sounds a lot like yours did.',
      ],
    }
  return {
    title: 'THE HARD PEACE',
    text: [
      'Both thrones are ash. The war was won the way wars are won: with medicine and broadsheets, and with some things nobody will put in the histories.',
      'The alliance holds. It is quarrelsome and poor and free. Old Hegemony officers teach its pilots; old Temple scribes keep its records, and watch the new council carefully.',
      'You still fly. Some say you could have been a king. Some say you nearly were. The March remembers both, and keeps its doors open for you anyway.',
    ],
  }
}
