import { STATION } from './constants.js'
import { hashString } from '../core/rng.js'

// ---------- naming and voice ----------

export function stationName(system) {
  if (system.capital === 'ashkur') return 'Ashkur High Bastion'
  if (system.capital === 'nekhet') return 'Great Sanctum of Nekhet'
  if (system.owner === 'ashkur') return `${system.name} Bastion`
  if (system.owner === 'nekhet') return `Sanctum of ${system.name}`
  if (system.owner === 'apiru') return `${system.name} Haven`
  return `${system.name} Freeport`
}

const WELCOME = {
  ashkur: [
    'Vessel registered. Docking fee recorded. Conduct yourself accordingly.',
    'You are in Hegemony space. Your manifest has been filed with the Governor.',
    'Bay assigned. Oath-breakers are hanged at the third bell. Enjoy your stay.',
  ],
  nekhet: [
    'Peace of the Throne upon you, traveller. Your cargo has been weighed.',
    'Welcome, child of Maat. Absolution writs are available at the Temple counter.',
    'The Weighers thank you for your patience. Remain where you can be seen.',
  ],
  apiru: [
    'Welcome home. Nobody here answers to a throne.',
    'Haven control: docking clear. Good to see you alive.',
    'Free world, free dock. The council sends its thanks.',
  ],
  independent: [
    'Welcome to {station}. No questions asked. None answered.',
    'Dock where you like. Pay what you owe. Leave the thrones outside.',
    'Freeport rules: no Weighers, no Hegemony, no trouble.',
  ],
}

const LAUNCH = {
  ashkur: 'LAUNCH AUTHORISED · MAINTAIN ASSIGNED VECTOR',
  nekhet: 'GO IN THE LIGHT OF THE THRONE',
  apiru: 'FLY FREE · NO MASTERS',
  independent: 'CLEAR SKIES · WATCH FOR PATROLS',
}

const pickFor = (system, list, salt) =>
  list[hashString(`${system.id}:${salt}`) % list.length]

export function welcomeLine(system, day) {
  return pickFor(system, WELCOME[system.owner], day).replace(
    '{station}',
    stationName(system),
  )
}

export const launchLine = (system) => LAUNCH[system.owner]

// ---------- geometry ----------

// Station-local frame: origin at the hub, the slot points along +x
export function toLocal(st, x, y) {
  const dx = x - st.x
  const dy = y - st.y
  const c = Math.cos(-st.angle)
  const s = Math.sin(-st.angle)
  return { x: dx * c - dy * s, y: dx * s + dy * c }
}

export function toWorld(st, lx, ly) {
  const c = Math.cos(st.angle)
  const s = Math.sin(st.angle)
  return { x: st.x + lx * c - ly * s, y: st.y + lx * s + ly * c }
}

// Velocity of the station's rotating structure at a world point
export function surfaceVelocity(st, x, y) {
  return { x: -st.spin * (y - st.y), y: st.spin * (x - st.x) }
}

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a))

// Resolve the player against the station. Mutates the ship's position and
// velocity on contact. Returns { docked } or { impact } (relative speed) or null.
export function stationContact(st, ship, shipRadius) {
  const R = STATION.radius
  const hull = R * 0.93 // inscribed radius of the octagon, near enough
  const W = STATION.slotHalfWidth
  const local = toLocal(st, ship.x, ship.y)
  const d = Math.hypot(local.x, local.y)
  if (d > hull + shipRadius) return null

  const sv = surfaceVelocity(st, ship.x, ship.y)
  const rel = { x: ship.vx - sv.x, y: ship.vy - sv.y }
  const relSpeed = Math.hypot(rel.x, rel.y)
  const inSlot = local.x > R * STATION.slotDepth && Math.abs(local.y) < W

  if (inSlot) {
    // facing inward along -x of the station frame?
    const heading = wrapAngle(ship.angle - st.angle - Math.PI)
    if (local.x < R * STATION.bay) {
      if (
        relSpeed <= STATION.dockSpeed &&
        Math.abs(heading) <= STATION.dockAngle
      )
        return { docked: true }
      // came in too hot or sideways: thrown back out of the slot
      bounce(st, ship, sv, { x: 1, y: 0 }, 0.5)
      return { impact: relSpeed }
    }
    // scraping the slot walls
    if (Math.abs(local.y) > W - shipRadius * 0.8) {
      const side = Math.sign(local.y)
      const pushed = toWorld(st, local.x, side * (W - shipRadius * 0.8))
      ship.x = pushed.x
      ship.y = pushed.y
      const n = rotate({ x: 0, y: -side }, st.angle)
      const into = -(rel.x * n.x + rel.y * n.y)
      if (into > 0) {
        ship.vx += n.x * into * 1.3
        ship.vy += n.y * into * 1.3
        return into > 25 ? { impact: into } : null
      }
    }
    return null
  }

  // solid hull: push out along the radius and bounce
  const nx = local.x / (d || 1)
  const ny = local.y / (d || 1)
  const out = toWorld(
    st,
    nx * (hull + shipRadius + 0.5),
    ny * (hull + shipRadius + 0.5),
  )
  ship.x = out.x
  ship.y = out.y
  const n = rotate({ x: nx, y: ny }, st.angle)
  const into = -(rel.x * n.x + rel.y * n.y)
  if (into <= 0) return null
  ship.vx += n.x * into * 1.4
  ship.vy += n.y * into * 1.4
  return { impact: into }
}

function rotate(v, a) {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }
}

function bounce(st, ship, sv, localNormal, restitution) {
  const n = rotate(localNormal, st.angle)
  ship.vx = sv.x + n.x * 80 * restitution
  ship.vy = sv.y + n.y * 80 * restitution
}

// Where a ship leaving the station appears, and which way it faces
export function launchPose(st) {
  const p = toWorld(st, STATION.radius * 0.75, 0)
  const sv = surfaceVelocity(st, p.x, p.y)
  return {
    x: p.x,
    y: p.y,
    angle: st.angle,
    vx: sv.x + Math.cos(st.angle) * 160,
    vy: sv.y + Math.sin(st.angle) * 160,
  }
}

// A point out in front of the slot mouth: the approach lane
export const approachPoint = (st, distance) =>
  toWorld(st, STATION.radius + distance, 0)
