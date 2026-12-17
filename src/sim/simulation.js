// The living galaxy. One tick per game day.
//
// The simulation works directly on the galaxy's system objects (owner, stability,
// government, region...), so everything else in the game reads live values without
// knowing the simulation exists. The save stores those live values; on load they
// are written back over the freshly generated galaxy.
import { clamp, createHeap } from '../core/math.js'
import { forkRng } from '../core/rng.js'
import { EMPIRES, isEmpire } from '../data/factions.js'
import { INDEPENDENT_GOVERNMENTS } from '../data/worlds.js'
import { targetStability } from '../gen/systems.js'
import {
  CONDITIONS,
  addCondition,
  removeCondition,
  hasCondition,
} from './conditions.js'
import { stories } from './news.js'

export const TUNING = {
  // relations cycle: [min, max] days in each stance
  stance: {
    peace: [70, 130],
    tension: [20, 40],
    war: [35, 80],
    truce: [30, 50],
  },
  attackChance: 0.3, // per empire per war day
  reach: 26, // ly of travel an empire can strike across (enough to cross the March)
  seizeChance: 0.02, // per empire per day of war or tension: grab a March world
  annexChance: 0.006, // per day, Ashkur absorbing a weak neighbour
  crusadeChance: 0.007, // per day, Nekhet preaching a crusade
  purgeChance: 0.012, // per day
  // random events, per inhabited system per day
  famine: 0.0012,
  plague: 0.0005,
  boom: 0.0009,
  rebellionUnrest: 75,
  upkeep: 0.0009, // reserve cost per garrison point per day: big empires stretch thin
  foreignUnrest: 0.35, // extra unrest per day on worlds ruled by outsiders
  newsKept: 80,
  warmup: 40, // days of history simulated before a new game starts
}

const OWN_CULTURE = { ashkur: 'ashkuri', nekhet: 'nekheti' }
const NEXT = { peace: 'tension', tension: 'war', war: 'truce', truce: 'peace' }
const other = (e) => (e === 'ashkur' ? 'nekhet' : 'ashkur')
const isImperial = (s) => isEmpire(s.owner)

function garrisonTarget(s, stance) {
  if (s.capital && s.owner === s.capital) return 100
  const base = { core: 60, province: 45, border: 60 }[s.region] ?? 45
  const alert = stance === 'war' || stance === 'tension' ? 15 : 0
  return (
    base +
    (s.region === 'border' ? alert : 0) +
    (hasCondition(s, 'rebellion') ? 20 : 0)
  )
}

// ---------- creation and persistence ----------

export function createSim(galaxy, rng) {
  const inhabited = galaxy.systems.filter((s) => s.inhabited)
  for (const s of inhabited) {
    s.unrest = s.stability < 40 ? (40 - s.stability) * 0.8 : 0
    s.conditions = []
    s.garrison = isImperial(s) ? garrisonTarget(s, 'peace') : 0
  }
  const stance = rng.chance(0.5) ? 'peace' : 'tension'
  return {
    stance,
    stanceUntil: 1 + rng.int(10, TUNING.stance[stance][1]),
    reserves: { ashkur: 400, nekhet: 400 },
    news: [],
  }
}

// What goes in the save: live values for every inhabited system
export function serialiseSim(galaxy, sim) {
  const systems = {}
  for (const s of galaxy.systems) {
    if (!s.inhabited) continue
    systems[s.id] = [
      s.owner,
      Math.round(s.stability * 100) / 100,
      Math.round(s.unrest * 100) / 100,
      Math.round(s.garrison * 100) / 100,
      s.government,
      s.region,
      s.conditions.map((c) => [c.type, c.until]),
    ]
  }
  return { ...sim, systems }
}

export function restoreSim(galaxy, saved) {
  for (const [id, row] of Object.entries(saved.systems ?? {})) {
    const s = galaxy.systems[id]
    if (!s) continue
    const [owner, stability, unrest, garrison, government, region, conds] = row
    Object.assign(s, { owner, stability, unrest, garrison, government, region })
    s.conditions = conds.map(([type, until]) => ({ type, until }))
  }
  const { systems: _, ...sim } = saved
  return sim
}

// ---------- the tick ----------

// Run every day from (state.simDay + 1) to `day`. Returns the news produced.
export function advanceTo(galaxy, state, day, onDay) {
  const fresh = []
  let territoryChanged = false
  while (state.simDay < day) {
    state.simDay++
    const result = tick(galaxy, state.sim, state.simDay, galaxy.seed)
    fresh.push(...result.news)
    territoryChanged ||= result.territoryChanged
    onDay?.(state.simDay)
  }
  return { news: fresh, territoryChanged }
}

function tick(galaxy, sim, day, seed) {
  const rng = forkRng(seed, `sim:${day}`)
  const news = []
  let territoryChanged = false
  const systems = galaxy.systems
  const inhabited = systems.filter((s) => s.inhabited)

  // the war layer (game/war.js) reads today's events after the tick
  sim.lastEvents = []
  const fallen = (e) => Boolean(sim.fallen?.[e])
  const report = (type, data = {}, importance = 1) => {
    sim.lastEvents.push({
      type,
      id: data.id,
      owner: data.owner,
      defender: data.defender,
    })
    for (const st of stories(type, { day, ...data }))
      news.push({ day, ...st, systemId: data.id ?? null, importance })
  }

  const changeOwner = (s, owner, government, region) => {
    s.owner = owner
    s.government = government
    s.region = region
    removeCondition(s, 'rebellion')
    territoryChanged = true
  }

  // --- relations between the thrones ---
  // war pressure (from forged orders and false flags) cuts peace short
  sim.pressure = Math.max(0, (sim.pressure ?? 0) - 0.4)
  const calm = sim.stance === 'peace' || sim.stance === 'tension'
  if (calm && sim.pressure > 0 && rng.chance(sim.pressure / 1500))
    sim.stanceUntil = day

  // once a throne has fallen, there is no one left for the other to war with
  if (EMPIRES.some(fallen)) {
    sim.stance = 'peace'
    sim.stanceUntil = day + 9999
  } else if (day >= sim.stanceUntil) {
    sim.stance = NEXT[sim.stance]
    const [lo, hi] = TUNING.stance[sim.stance]
    let length = rng.int(lo, hi)
    if (sim.stance === 'peace' || sim.stance === 'tension')
      length *= 1 - sim.pressure / 250
    sim.stanceUntil = day + Math.max(5, Math.round(length))
    report(sim.stance, {}, 3)
  }

  // --- imperial income: worlds pay into the war chest ---
  for (const e of EMPIRES) {
    if (fallen(e)) continue
    let income = 0
    for (const s of inhabited)
      if (s.owner === e)
        income +=
          (0.04 + Math.sqrt(s.population) * 0.03) * (s.stability / 100) -
          s.garrison * TUNING.upkeep
    sim.reserves[e] = Math.min(1500, sim.reserves[e] + income)
  }

  // --- each world: conditions, garrisons, stability, unrest ---
  for (const s of inhabited) {
    // expire conditions; finish crusades
    for (const c of [...s.conditions]) {
      if (day < c.until) continue
      removeCondition(s, c.type)
      if (c.type === 'crusade') resolveCrusade(s)
    }

    let stabDelta =
      (targetStability(s) - s.stability) * 0.05 + rng.float(-1.2, 1.2)
    let unrestDelta = 0
    for (const { type } of s.conditions) {
      stabDelta += CONDITIONS[type].stability
      unrestDelta += CONDITIONS[type].unrest
    }

    if (isImperial(s)) {
      // reinforce towards the target, paid from the reserve
      const want = garrisonTarget(s, sim.stance) - s.garrison
      if (want > 0 && sim.reserves[s.owner] > 1) {
        const add = Math.min(want, 2, sim.reserves[s.owner])
        s.garrison += add
        sim.reserves[s.owner] -= add
      } else if (want < 0) s.garrison += want * 0.05
      stabDelta += (s.garrison - 50) * 0.004
    }

    // unrest grows on unhappy worlds and fades on content ones; soldiers suppress it
    if (s.stability < 45) unrestDelta += (45 - s.stability) * 0.05
    else unrestDelta -= 0.8
    if (isImperial(s)) {
      unrestDelta -= s.garrison * 0.006
      // conquered and annexed worlds never quite settle
      if (s.heritage !== OWN_CULTURE[s.owner])
        unrestDelta += TUNING.foreignUnrest
    }

    s.stability = clamp(s.stability + stabDelta, 3, 99)
    s.unrest = clamp(s.unrest + unrestDelta, 0, 100)

    if (isImperial(s) && !s.capital) updateRebellion(s)
  }

  function updateRebellion(s) {
    const rebelling = hasCondition(s, 'rebellion')
    if (!rebelling) {
      if (s.unrest >= TUNING.rebellionUnrest && rng.chance(0.15)) {
        addCondition(s, 'rebellion', day + 999)
        report('rebellion', { id: s.id, name: s.name, owner: s.owner }, 2)
      }
      return
    }
    // rebels fight the garrison; the garrison fights back
    s.garrison -= rng.float(0, 1) * s.unrest * 0.08
    if (sim.backed?.[s.id]) s.garrison -= 1 // ʿApiru guns and organisers
    s.unrest -= s.garrison * 0.02 * rng.float(0.5, 1.2)
    if (s.garrison <= 0) {
      const former = s.owner
      // a rising the ʿApiru planned and backed joins the alliance outright
      if (sim.backed?.[s.id]) {
        delete sim.backed[s.id]
        changeOwner(s, 'apiru', 'Free Council', 'free')
        s.garrison = 0
        s.unrest = 10
        s.stability = 55
        report('liberated', { id: s.id, name: s.name, owner: former }, 3)
        return
      }
      changeOwner(
        s,
        'independent',
        rng.pickWeighted(BREAKAWAY_GOVERNMENTS),
        'fringe',
      )
      s.garrison = 0
      s.unrest = 25
      s.stability = 35
      report('breakaway', { id: s.id, name: s.name, owner: former }, 3)
      // worlds the ʿApiru fed and armed remember who stood with them
      const owed = sim.influence?.[s.id] ?? 0
      if (owed >= (sim.apiruRuthless ? 16 : 8)) {
        sim.friendly ??= {}
        sim.friendly[s.id] = true
        report('freed', { id: s.id, name: s.name }, 3)
      }
    } else if (s.unrest < 35) {
      removeCondition(s, 'rebellion')
      if (sim.backed?.[s.id]) {
        delete sim.backed[s.id]
        report('uprisingCrushed', { id: s.id, name: s.name, owner: s.owner }, 3)
      }
      s.stability = Math.max(5, s.stability - 10) // reprisals
      report('crushed', { id: s.id, name: s.name, owner: s.owner }, 2)
    }
  }

  function resolveCrusade(s) {
    if (s.owner === 'independent' && rng.chance(0.5)) {
      changeOwner(s, 'nekhet', 'Penal Colony', 'border')
      s.garrison = 40
      s.stability = 25
      report('crusadeWon', { id: s.id, name: s.name }, 3)
    } else report('crusadeFailed', { id: s.id, name: s.name }, 2)
  }

  // --- war along the border ---
  if (sim.stance === 'war') {
    for (const attacker of EMPIRES) {
      if (fallen(attacker) || fallen(other(attacker))) continue
      const fury = 1 + (sim.pressure ?? 0) / 100
      if (
        !rng.chance(TUNING.attackChance * fury) ||
        sim.reserves[attacker] < 30
      )
        continue
      const target = pickTarget(attacker)
      if (!target) continue
      const s = target.system
      const defender = s.owner
      const attack =
        (target.strength + sim.reserves[attacker] * 0.02) * rng.float(0.6, 1.4)
      const defence = (s.garrison + s.stability * 0.3) * rng.float(0.6, 1.4)
      sim.reserves[attacker] -= 25
      addCondition(s, 'warzone', day + rng.int(10, 20))
      if (attack > defence) {
        changeOwner(s, attacker, 'Military Governorate', 'border')
        s.garrison = attack * 0.4
        s.stability = 30
        s.unrest = 20
        report('conquest', { id: s.id, name: s.name, attacker, defender }, 3)
      } else {
        s.garrison = Math.max(5, s.garrison - attack * 0.3)
        report('repelled', { id: s.id, name: s.name, attacker, defender }, 2)
      }
    }
  }

  // Every system within striking range of an empire's territory, with the
  // garrison of the nearest world it would strike from
  function reachable(empire) {
    const dist = new Map()
    const from = new Map()
    const heap = createHeap()
    for (const s of inhabited) {
      if (s.owner !== empire) continue
      dist.set(s.id, 0)
      from.set(s.id, s.garrison)
      heap.push({ id: s.id, priority: 0 })
    }
    while (heap.size) {
      const { id, priority } = heap.pop()
      if (priority > dist.get(id)) continue
      for (const { id: nid, d } of systems[id].links) {
        const nd = priority + d
        if (nd > TUNING.reach || nd >= (dist.get(nid) ?? Infinity)) continue
        dist.set(nid, nd)
        from.set(nid, from.get(id))
        heap.push({ id: nid, priority: nd })
      }
    }
    return { dist, from }
  }

  // enemy worlds within reach, weakest (or reclaimable) first
  function pickTarget(attacker) {
    const { dist, from } = reachable(attacker)
    const options = []
    for (const s of inhabited) {
      if (s.owner !== other(attacker) || (s.capital && s.owner === s.capital))
        continue
      const d = dist.get(s.id)
      if (d === undefined) continue
      // the further the strike, the weaker it lands
      const strength = from.get(s.id) * (1 - d / (TUNING.reach * 2))
      const reclaim =
        s.heritage === (attacker === 'ashkur' ? 'ashkuri' : 'nekheti') ? 25 : 0
      options.push({
        system: s,
        strength,
        score:
          strength +
          reclaim -
          s.garrison -
          s.stability * 0.3 +
          rng.float(0, 20),
      })
    }
    options.sort((a, b) => b.score - a.score)
    return options[0] ?? null
  }

  // --- in war and tension, both thrones grab what they can in the March ---
  if (sim.stance === 'war' || sim.stance === 'tension') {
    for (const empire of EMPIRES) {
      if (fallen(empire)) continue
      if (!rng.chance(TUNING.seizeChance) || sim.reserves[empire] < 40) continue
      const { dist } = reachable(empire)
      const options = inhabited.filter(
        (s) =>
          s.owner === 'independent' &&
          (s.region === 'march' || s.region === 'fringe') &&
          (dist.get(s.id) ?? Infinity) < 12,
      )
      if (!options.length) continue
      const s = rng.pick(options)
      sim.reserves[empire] -= 40
      changeOwner(s, empire, 'Military Governorate', 'border')
      s.garrison = 40
      s.stability = Math.min(s.stability, 40)
      s.unrest += 15
      addCondition(s, 'warzone', day + rng.int(8, 16))
      report(
        empire === 'ashkur' ? 'annexed' : 'seized',
        { id: s.id, name: s.name },
        2,
      )
    }
  }

  // --- Ashkur annexes weak independent neighbours ---
  if (
    !fallen('ashkur') &&
    sim.stance !== 'war' &&
    rng.chance(TUNING.annexChance)
  ) {
    const target = weakNeighbour(
      'ashkur',
      (s) => s.stability < 50 && !s.capital,
    )
    if (target) {
      changeOwner(
        target,
        'ashkur',
        rng.chance(0.5) ? 'Client Kingdom' : 'Military Governorate',
        'border',
      )
      target.garrison = 35
      report('annexed', { id: target.id, name: target.name }, 2)
    }
  }

  // --- Nekhet preaches a crusade against a Theocracy on its borders ---
  if (
    !fallen('nekhet') &&
    sim.stance !== 'war' &&
    rng.chance(TUNING.crusadeChance)
  ) {
    const target = weakNeighbour(
      'nekhet',
      (s) => s.government === 'Theocracy' && !hasCondition(s, 'crusade'),
    )
    if (target) {
      addCondition(target, 'crusade', day + rng.int(20, 40))
      report('crusade', { id: target.id, name: target.name }, 3)
    }
  }

  // --- the Weighers come to restless provinces ---
  if (!fallen('nekhet') && rng.chance(TUNING.purgeChance)) {
    const restless = inhabited.filter(
      (s) => s.owner === 'nekhet' && s.unrest > 35 && !hasCondition(s, 'purge'),
    )
    if (restless.length) {
      const s = rng.pick(restless)
      addCondition(s, 'purge', day + rng.int(10, 20))
      report('purge', { id: s.id, name: s.name }, 2)
    }
  }

  function weakNeighbour(empire, filter) {
    const options = inhabited.filter(
      (s) =>
        s.owner === 'independent' &&
        filter(s) &&
        s.links.some(
          ({ id }) => systems[id].owner === empire && systems[id].inhabited,
        ),
    )
    return options.length ? rng.pick(options) : null
  }

  // --- random events ---
  for (const s of inhabited) {
    const fragile = s.stability < 50 ? 2 : 1
    if (
      !hasCondition(s, 'famine') &&
      s.economy !== 'Agricultural' &&
      rng.chance(TUNING.famine * fragile)
    ) {
      addCondition(s, 'famine', day + rng.int(15, 40))
      report('famine', { id: s.id, name: s.name, owner: s.owner }, 1)
    } else if (
      !hasCondition(s, 'plague') &&
      rng.chance(TUNING.plague * fragile)
    ) {
      addCondition(s, 'plague', day + rng.int(20, 45))
      report('plague', { id: s.id, name: s.name, owner: s.owner }, 1)
    } else if (
      !hasCondition(s, 'boom') &&
      s.stability > 65 &&
      rng.chance(TUNING.boom)
    ) {
      addCondition(s, 'boom', day + rng.int(20, 40))
      report('boom', { id: s.id, name: s.name }, 1)
    }
  }

  sim.news = [...news, ...sim.news].slice(0, TUNING.newsKept)
  return { news, territoryChanged }
}

// newly free worlds rarely start out as Theocracies or Corporate Charters
const BREAKAWAY_GOVERNMENTS = INDEPENDENT_GOVERNMENTS.map(([g, w]) => [
  g,
  g === 'Free Confederacy' || g === 'Anarchy' || g === 'Commonwealth'
    ? w * 2
    : w * 0.5,
])
