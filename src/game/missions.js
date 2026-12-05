// Jobs. Generated from the live simulation, resolved when you dock at the target.
//
// A mission may need your own cargo (relief, arms) or give you mission cargo to
// carry (dispatches, charges, forged orders, a passenger). Covert jobs risk
// discovery on docking. Hard goals come in two versions: clean (slower, riskier,
// smaller effect) and ruthless (easier, bigger, and ordinary people pay for it).
import { clamp } from '../core/math.js'
import { forkRng } from '../core/rng.js'
import { FACTIONS } from '../data/factions.js'
import { COMMODITY } from '../data/commodities.js'
import { hasBlackMarket } from './market.js'
import { addCondition, hasCondition } from '../sim/conditions.js'
import { tierIndex, addRenown, addHeat } from './renown.js'
import {
  contactsAt,
  hasContact,
  makeContact,
  briefing,
  roleLabel,
} from './contacts.js'
import { displayName } from '../gen/systems.js'

export const MAX_ACTIVE = 4

const DETECTION = {
  'Throne World': 0.8,
  'Military Governorate': 0.6,
  'Penal Colony': 0.55,
  'Imperial Province': 0.35,
  'Client Kingdom': 0.25,
}

const other = (e) => (e === 'ashkur' ? 'nekhet' : 'ashkur')
const imperial = (s) =>
  s.owner !== 'independent' && !(s.capital && s.owner === s.capital)

// ---------- job types ----------
// tier: renown tier needed · pick: which worlds can be targets · make: the job itself

const TYPES = {
  relief: {
    tier: 0,
    pick: (s) => hasCondition(s, 'famine') || hasCondition(s, 'plague'),
    make: ({ target, rng, cap }) => {
      const medicine =
        hasCondition(target, 'plague') && !hasCondition(target, 'famine')
      const commodity = medicine ? 'medicine' : 'grain'
      const qty = Math.min(cap, rng.int(8, 18))
      return {
        title: `Relief for ${target.name}`,
        brief: `${target.name} is ${medicine ? 'in the grip of plague' : 'starving'}. Bring ${qty}t of ${COMMODITY[commodity].name}.`,
        needs: { commodity, qty },
        reward: Math.round(qty * COMMODITY[commodity].base * 2.4 + 60),
        renown: 3,
        mercy: 1,
      }
    },
    effect: ({ target, sim }) => {
      target.stability = clamp(target.stability + 15, 0, 99)
      target.unrest = clamp(target.unrest - 10, 0, 100)
      influence(sim, target, 6)
      return 'Food and medicine reach the people. Stability +15.'
    },
    contact: ['doctor', 0.5],
  },

  courier: {
    tier: 0,
    pick: () => true,
    make: ({ d }) => ({
      title: 'Sealed dispatches',
      brief: 'A sealed case for a contact at the station. Don’t open it.',
      carry: { name: 'Sealed Dispatches', qty: 1, illegalIn: [] },
      reward: Math.round(50 + d * 9),
      renown: 1,
    }),
    effect: () => 'Dispatches delivered. Nobody asked questions.',
    contact: ['dockmaster', 0.25],
  },

  smuggle: {
    tier: 1,
    pick: imperial,
    make: ({ target, d }) => {
      const scriptures = target.owner === 'nekhet'
      return {
        title: scriptures
          ? `Scriptures for the Pure of ${target.name}`
          : `New names for ${target.name}`,
        brief: scriptures
          ? 'The hidden faithful need the Disc Scriptures. The Temple must not find them.'
          : 'Forged papers for people the Hegemony is hunting.',
        carry: scriptures
          ? { name: 'Consigned Scriptures', qty: 4, illegalIn: ['nekhet'] }
          : {
              name: 'Consigned Papers',
              qty: 3,
              illegalIn: ['ashkur', 'nekhet'],
            },
        risk: 1,
        heat: 4,
        reward: Math.round(130 + d * 12),
        renown: 3,
      }
    },
    effect: ({ target, sim }) => {
      target.unrest = clamp(target.unrest + 18, 0, 100)
      influence(sim, target, 4)
      return 'The goods vanish into the backstreets. Unrest +18.'
    },
    contact: ['smuggler', 0.3],
  },

  broadsheets: {
    tier: 1,
    variant: 'clean',
    pick: (s) => imperial(s) && s.unrest > 10,
    make: ({ target, d }) => ({
      title: `The truth about ${target.name}`,
      brief: `Broadsheets naming the governor’s crimes. True, every word. Slower to bite.`,
      carry: { name: 'Broadsheets', qty: 2, illegalIn: [target.owner] },
      risk: 1.15,
      heat: 5,
      reward: Math.round(90 + d * 8),
      renown: 2,
    }),
    effect: ({ target }) => {
      target.unrest = clamp(target.unrest + 12, 0, 100)
      target.stability = clamp(target.stability - 3, 0, 99)
      return 'The broadsheets spread. People start asking questions. Unrest +12.'
    },
  },

  incite: {
    tier: 1,
    variant: 'ruthless',
    pick: (s) => imperial(s) && s.unrest > 10,
    make: ({ target, d }) => ({
      title: `Light the fuse on ${target.name}`,
      brief: 'Lies, rumours and hate tracts. The mob won’t care who gets hurt.',
      carry: { name: 'Hate Tracts', qty: 2, illegalIn: [target.owner] },
      risk: 0.7,
      heat: 6,
      reward: Math.round(160 + d * 10),
      renown: 3,
      cruelty: 1,
    }),
    effect: ({ target }) => {
      target.unrest = clamp(target.unrest + 28, 0, 100)
      target.stability = clamp(target.stability - 14, 0, 99)
      return 'Riots in the streets. Neighbours turn on neighbours. Unrest +28.'
    },
  },

  barracks: {
    tier: 2,
    variant: 'clean',
    pick: imperial,
    make: ({ target, d }) => ({
      title: `Cripple the garrison at ${target.name}`,
      brief:
        'Charges in the barracks armoury, set for the night shift. Soldiers only.',
      carry: {
        name: 'Demolition Charges',
        qty: 3,
        illegalIn: ['ashkur', 'nekhet'],
      },
      risk: 1.3,
      heat: 15,
      reward: Math.round(260 + d * 14),
      renown: 5,
    }),
    effect: ({ target }) => {
      target.garrison = Math.max(0, target.garrison - 35)
      target.unrest = clamp(target.unrest + 8, 0, 100)
      return 'The armoury goes up. The garrison is in disarray. Garrison −35.'
    },
  },

  reactor: {
    tier: 2,
    variant: 'ruthless',
    pick: imperial,
    make: ({ target, d }) => ({
      title: `Break the reactor at ${target.name}`,
      brief:
        'Take out the station’s power plant. The garrison falls, and so does everything else.',
      carry: {
        name: 'Demolition Charges',
        qty: 3,
        illegalIn: ['ashkur', 'nekhet'],
      },
      risk: 0.8,
      heat: 18,
      reward: Math.round(380 + d * 16),
      renown: 6,
      cruelty: 2,
    }),
    effect: ({ target, day }) => {
      target.garrison = Math.max(0, target.garrison - 50)
      target.stability = clamp(target.stability - 25, 0, 99)
      addCondition(target, 'plague', day + 30)
      return 'Blackout. Radiation sickness spreads through the habitats. Garrison −50, stability −25.'
    },
  },

  orders: {
    tier: 2,
    variant: 'clean',
    pick: (s) => imperial(s) && s.region === 'border',
    make: ({ target }) => {
      const framed = FACTIONS[other(target.owner)].adjective
      return {
        title: `Forged ${framed} orders`,
        brief: `Plant ${framed} invasion orders where ${FACTIONS[target.owner].adjective} intelligence will find them. Paper only.`,
        carry: {
          name: `Forged ${framed} Orders`,
          qty: 1,
          illegalIn: [target.owner],
        },
        risk: 1,
        heat: 4,
        reward: 300,
        renown: 5,
      }
    },
    effect: ({ sim }) => {
      sim.pressure = clamp((sim.pressure ?? 0) + 18, 0, 100)
      return 'The orders are found. The thrones edge closer to war. War pressure +18.'
    },
  },

  falseflag: {
    tier: 2,
    variant: 'ruthless',
    pick: (s) => imperial(s) && s.region === 'border',
    make: ({ target }) => {
      const framed = FACTIONS[other(target.owner)].adjective
      return {
        title: `${/^[AEIOU]/.test(framed) ? 'An' : 'A'} ${framed} raid that never was`,
        brief: `Hit a civilian convoy at ${target.name} flying captured ${framed} colours. They’ll want blood.`,
        carry: {
          name: `Captured ${framed} Colours`,
          qty: 1,
          illegalIn: [target.owner],
        },
        risk: 0.6,
        heat: 6,
        reward: 420,
        renown: 6,
        cruelty: 2,
      }
    },
    effect: ({ target, sim, day }) => {
      sim.pressure = clamp((sim.pressure ?? 0) + 40, 0, 100)
      target.stability = clamp(target.stability - 18, 0, 99)
      addCondition(target, 'warzone', day + 10)
      return 'The convoy burns. The thrones scream for vengeance. War pressure +40.'
    },
  },

  strike: {
    tier: 2,
    variant: 'clean',
    pick: (s) =>
      imperial(s) && ['Industrial', 'Mining', 'Refinery'].includes(s.economy),
    make: ({ target, d }) => ({
      title: `Organise the workers of ${target.name}`,
      brief:
        'Union pamphlets and a meeting place. Slow, dangerous, and no one gets hurt.',
      carry: { name: 'Union Pamphlets', qty: 1, illegalIn: [target.owner] },
      risk: 1.2,
      heat: 6,
      reward: Math.round(220 + d * 8),
      renown: 4,
      mercy: 1,
    }),
    effect: ({ target }) => {
      target.unrest = clamp(target.unrest + 18, 0, 100)
      target.stability = clamp(target.stability - 6, 0, 99)
      target.garrison = Math.max(0, target.garrison - 10)
      return 'The works fall silent. The governor sends soldiers to the picket lines. Unrest +18.'
    },
  },

  blight: {
    tier: 2,
    variant: 'ruthless',
    pick: (s) => imperial(s) && s.economy === 'Agricultural',
    make: ({ target, d }) => ({
      title: `Blight the fields of ${target.name}`,
      brief:
        'Spore canisters in the grain stores. The harvest fails, the empire starves, the people starve first.',
      carry: {
        name: 'Spore Canisters',
        qty: 2,
        illegalIn: ['ashkur', 'nekhet'],
      },
      risk: 0.6,
      heat: 10,
      reward: Math.round(350 + d * 10),
      renown: 5,
      cruelty: 3,
    }),
    effect: ({ target, galaxy, day }) => {
      addCondition(target, 'famine', day + 30)
      for (const { id } of target.links) {
        const n = galaxy.systems[id]
        if (n.inhabited && n.owner === target.owner)
          addCondition(n, 'famine', day + 20)
      }
      target.stability = clamp(target.stability - 15, 0, 99)
      target.unrest = clamp(target.unrest + 20, 0, 100)
      return 'The blight spreads. Famine across the region. Stability −15, unrest +20.'
    },
  },

  extraction: {
    tier: 2,
    pick: (s) => s.government === 'Penal Colony',
    make: ({ target, origin }) => ({
      title: `Break a prisoner out of ${target.name}`,
      brief: `Someone worth saving is rotting in ${target.name}. Get them out, bring them back to ${origin.name}.`,
      stage: 'pickup',
      risk: 1.1,
      heat: 10,
      reward: 260,
      renown: 5,
      mercy: 1,
    }),
    effect: () => '',
  },

  arms: {
    tier: 3,
    pick: (s) => hasCondition(s, 'rebellion'),
    make: ({ target, rng, cap }) => {
      const qty = Math.min(cap, rng.int(8, 14))
      return {
        title: `Arms for the rising on ${target.name}`,
        brief: `${target.name} is in revolt. ${qty}t of weapons could break the garrison.`,
        needs: { commodity: 'weapons', qty },
        risk: 0.9,
        heat: 8,
        reward: Math.round(qty * COMMODITY.weapons.base * 1.6 + 150),
        renown: 6,
      }
    },
    effect: ({ target, sim }) => {
      target.garrison = Math.max(0, target.garrison - 30)
      target.unrest = clamp(target.unrest + 15, 0, 100)
      influence(sim, target, 10)
      return 'The rebels are armed. The garrison reels. Garrison −30.'
    },
    contact: ['rebel', 0.6],
  },
}

// clean and ruthless versions of the same goal, offered side by side
const SIBLING = {
  broadsheets: 'incite',
  incite: 'broadsheets',
  barracks: 'reactor',
  reactor: 'barracks',
  orders: 'falseflag',
  falseflag: 'orders',
  strike: 'blight',
  blight: 'strike',
}

// contacts steer which jobs they hand out
const ROLE_JOBS = {
  dockmaster: ['courier', 'smuggle'],
  smuggler: ['smuggle', 'incite', 'broadsheets'],
  priest: ['smuggle', 'broadsheets', 'extraction'],
  deserter: ['barracks', 'reactor', 'orders', 'falseflag'],
  rebel: ['arms', 'strike', 'blight', 'incite'],
  doctor: ['relief', 'extraction'],
}

function influence(sim, s, amount) {
  sim.influence ??= {}
  sim.influence[s.id] = (sim.influence[s.id] ?? 0) + amount
}

// ---------- the board ----------

export function boardFor(galaxy, state, origin) {
  const cached = state.missions.offered
  if (cached?.originId === origin.id && cached.day === state.day)
    return cached.list
  const list = generate(galaxy, state, origin)
  state.missions.offered = { originId: origin.id, day: state.day, list }
  return list
}

function generate(galaxy, state, origin) {
  const rng = forkRng(galaxy.seed, `board:${origin.id}:${state.day}`)
  const tier = tierIndex(state.renown)
  const contacts = contactsAt(state, origin.id)
  // imperial stations only offer covert work through a contact or the black market
  const covertOk =
    origin.owner === 'independent' ||
    contacts.length > 0 ||
    hasBlackMarket(origin)
  const cap = Math.max(4, state.cargoCapacity - 4)

  const nearby = galaxy.systems.filter((s) => {
    if (!s.inhabited || s.id === origin.id) return false
    return Math.hypot(s.x - origin.x, s.y - origin.y) <= 22
  })

  const offers = []
  const made = new Set()
  const tryMake = (type, issuer, forced = null) => {
    const def = TYPES[type]
    if (def.tier > tier || made.has(type)) return
    if (def.tier > 0 && !covertOk && type !== 'relief') return
    const targets = forced ? [forced].filter(def.pick) : nearby.filter(def.pick)
    if (!targets.length) return
    const target = rng.pick(targets)
    made.add(type)
    const d = Math.hypot(target.x - origin.x, target.y - origin.y)
    const job = def.make({ target, origin, rng, d, cap, galaxy })
    const bonus = issuer ? 1.25 : 1
    offers.push({
      id: `m${state.day}-${origin.id}-${offers.length}-${type}`,
      type,
      variant: def.variant ?? null,
      originId: origin.id,
      targetId: target.id,
      deadline: state.day + Math.ceil(8 + d * 1.1),
      issuer: issuer
        ? {
            id: issuer.id,
            name: issuer.name,
            role: issuer.role,
            says: briefing(issuer),
          }
        : null,
      ...job,
      reward: Math.round(job.reward * bonus),
    })
    // the other way to reach the same goal, against the same world if possible
    const sib = SIBLING[type]
    if (sib && !made.has(sib))
      tryMake(sib, issuer, TYPES[sib].pick(target) ? target : null)
  }

  for (const c of contacts) {
    for (const type of ROLE_JOBS[c.role]) {
      if (offers.length >= 2) break
      if (rng.chance(0.6)) tryMake(type, c)
    }
  }
  // every other job type gets one chance, in a random order
  const pool = Object.keys(TYPES)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[pool[i], pool[j]] = [pool[j], pool[i]]
  }
  for (const type of pool) {
    if (offers.length >= 7) break
    tryMake(type, null)
  }
  return offers
}

export function accept(state, offer) {
  if (state.missions.active.length >= MAX_ACTIVE) return 'JOB LIMIT REACHED'
  if (offer.carry && cargoSpace(state) < offer.carry.qty)
    return 'NOT ENOUGH CARGO SPACE'
  state.missions.active.push({ ...offer })
  state.missions.offered.list = state.missions.offered.list.filter(
    (o) => o.id !== offer.id,
  )
  return null
}

export function abandon(state, id) {
  const m = state.missions.active.find((x) => x.id === id)
  if (!m) return null
  state.missions.active = state.missions.active.filter((x) => x.id !== id)
  addRenown(state, -1)
  return m
}

// space used by mission cargo (dispatches, charges, a rescued prisoner)
export const missionCargo = (state) =>
  state.missions.active.reduce((sum, m) => sum + (m.carry?.qty ?? 0), 0)

function cargoSpace(state) {
  const used =
    Object.values(state.cargo).reduce((a, b) => a + b, 0) + missionCargo(state)
  return state.cargoCapacity - used
}

// mission cargo that customs at this faction's stations would seize
export const missionContraband = (state, faction) =>
  state.missions.active.filter((m) => m.carry?.illegalIn.includes(faction))

export function failMissions(state, ids) {
  state.missions.active = state.missions.active.filter(
    (m) => !ids.includes(m.id),
  )
}

// ---------- resolution ----------

function detectionChance(state, s, m) {
  if (s.owner === 'independent') return 0
  let p = (DETECTION[s.government] ?? 0.4) * (m.risk ?? 0)
  p += (state.heat[s.owner] ?? 0) * 0.004
  if (hasContact(state, s.id, 'dockmaster')) p -= 0.3
  return clamp(p, 0, 0.95)
}

// Called on docking. Returns notices: { ok, title, text, ... }
export function resolveAtDock(galaxy, state, system, roll = Math.random) {
  const notices = []
  const sim = state.sim

  for (const m of [...state.missions.active]) {
    if (m.targetId !== system.id) continue
    const def = TYPES[m.type]

    if (m.needs) {
      const held = state.cargo[m.needs.commodity] ?? 0
      if (held < m.needs.qty) {
        notices.push({
          ok: null,
          title: m.title,
          text: `You need ${m.needs.qty}t of ${COMMODITY[m.needs.commodity].name} (holding ${held}t).`,
        })
        continue
      }
    }

    // covert work: are you spotted?
    if (m.risk && roll() < detectionChance(state, system, m)) {
      failMissions(state, [m.id])
      if (m.needs) state.cargo[m.needs.commodity] -= m.needs.qty
      const fine = Math.round(100 + m.reward * 0.5)
      const paid = Math.min(fine, state.credits)
      state.credits -= paid
      if (system.owner !== 'independent') state.offences[system.owner] += 1
      addHeat(state, system.owner, 25)
      addRenown(state, -1)
      notices.push({
        ok: false,
        title: m.title,
        text: `Discovered. Everything seized. Fined ${paid} CR. ${FACTIONS[system.owner].short} heat +25.`,
      })
      continue
    }

    // extraction, first leg: the prisoner comes aboard
    if (m.stage === 'pickup') {
      m.stage = 'deliver'
      m.carry = { name: 'Escaped Prisoner', qty: 2, illegalIn: [system.owner] }
      m.colony = system.id
      m.targetId = m.originId
      addHeat(state, system.owner, m.heat ?? 0)
      system.unrest = clamp(system.unrest + 10, 0, 100)
      notices.push({
        ok: true,
        pickup: true,
        title: m.title,
        text: `The prisoner is aboard. Now get them to ${galaxy.systems[m.originId].name}, and stay out of ${FACTIONS[system.owner].short} customs.`,
      })
      continue
    }

    // success
    failMissions(state, [m.id]) // i.e. remove from active
    if (m.needs) {
      state.cargo[m.needs.commodity] -= m.needs.qty
      if (!state.cargo[m.needs.commodity]) delete state.cargo[m.needs.commodity]
    }
    let text =
      m.type === 'extraction'
        ? 'The prisoner is free, and owes you their life.'
        : def.effect({ target: system, sim, galaxy, day: state.day, state })
    state.credits += m.reward
    const newTier = addRenown(state, m.renown ?? 0)
    if (m.type !== 'extraction') addHeat(state, system.owner, m.heat ?? 0)
    state.conscience.mercy += m.mercy ?? 0
    state.conscience.cruelty += m.cruelty ?? 0

    // someone grateful joins the network
    let contact = null
    if (m.type === 'extraction') {
      const colonyOwner = galaxy.systems[m.colony]?.owner
      contact = makeContact(
        state,
        galaxy,
        system,
        colonyOwner === 'nekhet' ? 'priest' : 'deserter',
        'freed from a penal colony',
      )
    } else if (
      def.contact &&
      !hasContact(state, system.id) &&
      roll() < def.contact[1]
    ) {
      contact = makeContact(state, galaxy, system, def.contact[0], m.title)
    }
    if (contact)
      text += ` ${contact.name} (${roleLabel(contact.role)}) joins your network.`

    notices.push({
      ok: true,
      title: m.title,
      text,
      reward: m.reward,
      newTier,
      variant: m.variant,
      contact,
    })
  }
  return notices
}

// Missions past their deadline fail. Returns the failed missions.
export function expireMissions(state) {
  const late = state.missions.active.filter((m) => state.day > m.deadline)
  if (late.length) {
    failMissions(
      state,
      late.map((m) => m.id),
    )
    addRenown(state, -late.length)
  }
  return late
}

export const missionsTargeting = (state, systemId) =>
  state.missions.active.filter((m) => m.targetId === systemId)

export const targetName = (galaxy, m) => displayName(galaxy.systems[m.targetId])
