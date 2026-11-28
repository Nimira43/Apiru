import { TAU, createHeap } from '../core/math.js'
import { GALAXY_RADIUS } from './galaxy.js'
import { FACTIONS } from '../data/factions.js'

const MARCH_WIDTH = 26 
const FRINGE_SHARE = 0.2 
const BORDER_WIDTH = 18

function travelDistances(systems, fromId) {
  const dist = new Float64Array(systems.length).fill(Infinity)
  const heap = createHeap()
  dist[fromId] = 0
  heap.push({ id: fromId, priority: 0 })
  while (heap.size) {
    const { id, priority } = heap.pop()
    if (priority > dist[id]) continue
    for (const { id: nid, d } of systems[id].links) {
      const nd = priority + d
      if (nd < dist[nid]) {
        dist[nid] = nd
        heap.push({ id: nid, priority: nd })
      }
    }
  }
  return dist
}

function nearestInComponent(systems, component, x, y) {
  let best = null
  let bestD = Infinity
  for (const s of systems) {
    if (s.component !== component) continue
    const d = Math.hypot(s.x - x, s.y - y)
    if (d < bestD) {
      best = s
      bestD = d
    }
  }
  return best
}

const quantile = (values, q) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor((sorted.length - 1) * q)] ?? Infinity
}

export function assignTerritory(rng, systems, mainComponent) {
  const theta = rng.float(0, TAU)
  const reach = GALAXY_RADIUS * 0.55
  const capitals = {
    ashkur: nearestInComponent(
      systems,
      mainComponent,
      Math.cos(theta) * reach,
      Math.sin(theta) * reach,
    ),
    nekhet: nearestInComponent(
      systems,
      mainComponent,
      Math.cos(theta + Math.PI) * reach,
      Math.sin(theta + Math.PI) * reach,
    ),
  }

  const dA = travelDistances(systems, capitals.ashkur.id)
  const dN = travelDistances(systems, capitals.nekhet.id)

  const lean = systems.map(() => rng.float(-6, 6))

  const claims = { ashkur: [], nekhet: [] }
  for (const s of systems) {
    const a = dA[s.id] + lean[s.id]
    const n = dN[s.id] - lean[s.id]
    s.dist = { ashkur: dA[s.id], nekhet: dN[s.id] }
    if (a === Infinity && n === Infinity) {
      s.owner = 'independent'
      s.region = 'wilds'
    } else if (Math.abs(a - n) < MARCH_WIDTH) {
      s.owner = 'independent'
      s.region = 'march'
    } else {
      s.owner = a < n ? 'ashkur' : 'nekhet'
      claims[s.owner].push(s)
    }
    s.borderGap = Math.abs(a - n)
  }

  const reachLimit = {}
  for (const empire of ['ashkur', 'nekhet']) {
    const own = claims[empire]
    const limit = quantile(
      own.map((s) => s.dist[empire]),
      1 - FRINGE_SHARE,
    )
    reachLimit[empire] = limit
    for (const s of own) {
      const d = s.dist[empire]
      if (d > limit) {
        s.owner = 'independent'
        s.region = 'fringe'
      } else if (s.borderGap < MARCH_WIDTH + BORDER_WIDTH) {
        s.region = 'border'
      } else if (d < limit * 0.4) {
        s.region = 'core'
      } else {
        s.region = 'province'
      }
      s.reach = d / limit 
    }
  }

  const shift = rng.float(22, 40) * (rng.chance(0.5) ? 1 : -1)
  for (const s of systems) {
    const jitter = rng.float(-8, 8)
    const a = dA[s.id] + shift + jitter
    const n = dN[s.id] - shift + jitter
    const empire = a < n ? 'ashkur' : 'nekhet'
    const d = Math.min(a, n)
    if (
      d === Infinity ||
      Math.abs(a - n) < MARCH_WIDTH * 0.6 ||
      d > reachLimit[empire] * 1.15
    ) {
      s.heritage = 'frontier'
    } else {
      s.heritage = FACTIONS[empire].culture
    }
  }

  for (const [empire, s] of Object.entries(capitals)) {
    s.owner = empire
    s.region = 'capital'
    s.capital = empire
    s.heritage = FACTIONS[empire].culture
    s.reach = 0
  }

  return capitals
}
