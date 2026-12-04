import { TAU, clamp } from '../core/math.js'
import { STATION } from './constants.js'
import { toLocal, launchPose, approachPoint } from './station.js'

const MAX_RANGE = 70000 // beyond this from the station, ships vanish and relaunch later
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a))

// Who flies here: mostly the owner's ships, plus traders, plus patrols in the March
function factionMix(system) {
  const hot = system.conditions?.some((c) =>
    ['warzone', 'crusade', 'rebellion'].includes(c.type),
  )
  if (hot) {
    // fighting draws the military in: both empires near the front, the owner elsewhere
    if (system.conditions.some((c) => c.type === 'warzone'))
      return [
        ['ashkur', 5],
        ['nekhet', 5],
        ['independent', 1],
      ]
    if (system.conditions.some((c) => c.type === 'crusade'))
      return [
        ['nekhet', 7],
        ['independent', 3],
      ]
    return [
      [system.owner === 'independent' ? 'independent' : system.owner, 7],
      ['independent', 3],
    ]
  }
  if (system.region === 'march')
    return [
      ['independent', 6],
      ['ashkur', 2],
      ['nekhet', 2],
    ]
  if (system.owner === 'independent')
    return [
      ['independent', 9],
      ['ashkur', 0.5],
      ['nekhet', 0.5],
    ]
  return [
    [system.owner, 7],
    ['independent', 3],
  ]
}

export function createTraffic(space, rng) {
  const { system, station, bodies } = space
  const ships = []
  const pending = [] // { at } relaunch times
  let time = 0

  const busy = system.conditions?.some((c) =>
    ['warzone', 'crusade', 'rebellion'].includes(c.type),
  )
  const count = station
    ? clamp(
        Math.round(2 + system.tech * 0.35 + system.population * 0.25) +
          (busy ? 3 : 0),
        2,
        12,
      )
    : rng.chance(0.4)
      ? 1
      : 0
  const mix = factionMix(system)

  function pickDestination(ship) {
    if (station && rng.chance(0.45)) return { dock: true }
    const near = station ?? space.star
    if (rng.chance(0.5) && bodies.length) {
      const b = rng.pick(bodies)
      const a = rng.float(0, TAU)
      const d = b.r * 3 + 1500
      return { x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d }
    }
    const a = rng.float(0, TAU)
    const d = rng.float(6000, 22000)
    return { x: near.x + Math.cos(a) * d, y: near.y + Math.sin(a) * d, ship }
  }

  function makeShip(pose) {
    const ship = {
      faction: rng.pickWeighted(mix),
      x: pose.x,
      y: pose.y,
      vx: pose.vx ?? 0,
      vy: pose.vy ?? 0,
      angle: pose.angle,
      speed: Math.hypot(pose.vx ?? 0, pose.vy ?? 0),
      maxSpeed: rng.float(170, 260),
      thrust: 0,
      dest: null,
      phase: 'cruise', // 'cruise' | 'approach' | 'entering'
    }
    ship.dest = pickDestination(ship)
    return ship
  }

  // initial population, scattered around the station or star
  const centre = station ?? space.star
  for (let i = 0; i < count; i++) {
    const a = rng.float(0, TAU)
    const d = station
      ? rng.float(2500, 16000)
      : rng.float(centre.lock + 3000, centre.lock + 15000)
    ships.push(
      makeShip({
        x: centre.x + Math.cos(a) * d,
        y: centre.y + Math.sin(a) * d,
        angle: rng.float(0, TAU),
      }),
    )
  }

  function steer(ship, tx, ty, dt, arriveSpeed = 0) {
    const dx = tx - ship.x
    const dy = ty - ship.y
    const dist = Math.hypot(dx, dy)
    const want = Math.atan2(dy, dx)
    const diff = wrapAngle(want - ship.angle)
    ship.angle += clamp(diff, -2 * dt, 2 * dt)
    const facing = Math.abs(diff) < 0.6
    const desired = facing
      ? Math.min(ship.maxSpeed, arriveSpeed + dist * 0.4)
      : 40
    ship.thrust = desired > ship.speed ? 1 : 0
    ship.speed += clamp(desired - ship.speed, -220 * dt, 160 * dt)
    ship.vx = Math.cos(ship.angle) * ship.speed
    ship.vy = Math.sin(ship.angle) * ship.speed
    ship.x += ship.vx * dt
    ship.y += ship.vy * dt
    return dist
  }

  function updateShip(ship, dt) {
    const { dest } = ship
    if (dest.dock && station) {
      if (ship.phase === 'entering') {
        steer(ship, station.x, station.y, dt, 60)
        ship.speed = Math.min(ship.speed, 90)
        const local = toLocal(station, ship.x, ship.y)
        return local.x < STATION.radius * STATION.bay // docked: remove
      }
      const lane = approachPoint(station, 600)
      if (steer(ship, lane.x, lane.y, dt, 60) < 250) ship.phase = 'entering'
      return false
    }
    if (steer(ship, dest.x, dest.y, dt) < 300) {
      ship.dest = pickDestination(ship)
      ship.phase = 'cruise'
    }
    const ref = station ?? space.star
    return Math.hypot(ship.x - ref.x, ship.y - ref.y) > MAX_RANGE
  }

  return {
    ships,
    update(dt) {
      time += dt
      for (let i = ships.length - 1; i >= 0; i--) {
        if (updateShip(ships[i], dt)) {
          ships.splice(i, 1)
          pending.push({ at: time + rng.float(4, 14) })
        }
      }
      // relaunch from the station (or drift in from nowhere if there isn't one)
      for (let i = pending.length - 1; i >= 0; i--) {
        if (time < pending[i].at) continue
        pending.splice(i, 1)
        if (station) {
          const ship = makeShip(launchPose(station))
          ship.dest = pickDestination(ship)
          if (ship.dest.dock)
            ship.dest = {
              x: approachPoint(station, 4000).x,
              y: approachPoint(station, 4000).y,
            }
          ships.push(ship)
        }
      }
    },
  }
}
