import { TAU, smoothstep } from '../core/math.js'

// All galaxy coordinates are in light-years, origin at the galactic core
export const GALAXY_RADIUS = 130
export const STAR_TARGET = 1500
export const MIN_SPACING = 1.8
export const LINK_RANGE = 8 // max hyperspace jump considered for the jump graph

const ARMS = 2
const TWIST = 3.4 // how tightly the arms wind, in radians across the radius

// Scatter stars into a two-armed spiral with a dense core and sparse gaps between
// the arms. The gaps matter for gameplay: they create chokepoints and frontiers.
export function scatterStars(rng) {
  const cell = MIN_SPACING
  const grid = new Map()
  const stars = []
  const armOffset = rng.float(0, TAU)
  const key = (gx, gy) => `${gx},${gy}`

  let tries = 0
  while (stars.length < STAR_TARGET && tries < STAR_TARGET * 80) {
    tries++
    const r = GALAXY_RADIUS * Math.sqrt(rng.next())
    const a = rng.float(0, TAU)
    const rn = r / GALAXY_RADIUS

    const phase = (a - armOffset - rn * TWIST) * ARMS
    const arm = Math.pow(0.5 + 0.5 * Math.cos(phase), 2.5)
    const core = Math.exp(-(rn * rn) / 0.012)
    const edge = 1 - smoothstep(0.82, 1, rn)
    const density = (0.03 + 0.97 * arm + 1.2 * core) * edge
    if (rng.next() > density) continue

    const x = Math.cos(a) * r
    const y = Math.sin(a) * r
    const gx = Math.floor(x / cell)
    const gy = Math.floor(y / cell)

    let clear = true
    for (let i = gx - 1; i <= gx + 1 && clear; i++) {
      for (let j = gy - 1; j <= gy + 1 && clear; j++) {
        for (const o of grid.get(key(i, j)) ?? []) {
          if (Math.hypot(o.x - x, o.y - y) < MIN_SPACING) {
            clear = false
            break
          }
        }
      }
    }
    if (!clear) continue

    const star = { x, y }
    stars.push(star)
    const k = key(gx, gy)
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(star)
  }
  return stars
}

// Neighbours within LINK_RANGE: the jump graph used for territory and pathing
export function linkSystems(systems) {
  const cell = LINK_RANGE
  const grid = new Map()
  const key = (gx, gy) => `${gx},${gy}`
  for (const s of systems) {
    const k = key(Math.floor(s.x / cell), Math.floor(s.y / cell))
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(s)
  }
  for (const s of systems) {
    s.links = []
    const gx = Math.floor(s.x / cell)
    const gy = Math.floor(s.y / cell)
    for (let i = gx - 1; i <= gx + 1; i++) {
      for (let j = gy - 1; j <= gy + 1; j++) {
        for (const o of grid.get(key(i, j)) ?? []) {
          if (o === s) continue
          const d = Math.hypot(o.x - s.x, o.y - s.y)
          if (d <= LINK_RANGE) s.links.push({ id: o.id, d })
        }
      }
    }
    s.links.sort((a, b) => a.d - b.d)
  }
}

// Label connected clusters; returns the id of the largest
export function labelComponents(systems) {
  let next = 0
  const sizes = []
  for (const s of systems) s.component = -1
  for (const s of systems) {
    if (s.component !== -1) continue
    const id = next++
    let size = 0
    const stack = [s]
    s.component = id
    while (stack.length) {
      const cur = stack.pop()
      size++
      for (const { id: nid } of cur.links) {
        const n = systems[nid]
        if (n.component === -1) {
          n.component = id
          stack.push(n)
        }
      }
    }
    sizes.push(size)
  }
  return sizes.indexOf(Math.max(...sizes))
}
