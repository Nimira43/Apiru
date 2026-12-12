import { TAU } from '../core/math.js'
import { forkRng } from '../core/rng.js'
import { displayName } from '../gen/systems.js'
import { STATION, MASS_LOCK } from './constants.js'
import { stationName } from './station.js'

// Planet sizes in world units: heavily compressed, but big enough to dwarf a station
function planetRadius(p) {
  if (p.type === 'rocky') return 900 + p.size * 700
  if (p.type === 'gas giant') return 3500 + (p.size - 6) * 300
  return 2600 + (p.size - 3.4) * 600
}

// Turn a generated system (planets, orbits in AU) into a flyable top-down layout.
// Orbits are log-compressed so the whole system is a few seconds apart in cruise.
// Positions depend on the game day, so worlds drift between visits.
export function buildSystemSpace(detail, { seed, day, base = null }) {
  const { system, planets } = detail
  const rng = forkRng(seed, `space:${system.id}`)
  const starR = 2400 + system.cls.systemRadius * 160
  const a0 = planets[0]?.orbit ?? 1
  const orbitRadius = (au) => starR * 4 + 30000 * Math.log2(1 + au / a0)

  const star = {
    kind: 'star',
    name: displayName(system),
    x: 0,
    y: 0,
    r: starR,
    lock: starR * MASS_LOCK.star,
    colour: system.cls.colour,
  }

  const bodies = []
  for (const planet of planets) {
    const r = planetRadius(planet)
    const orbit = orbitRadius(planet.orbit)
    const angle = planet.phase + (day / (planet.period * 365.25)) * TAU
    const body = {
      kind: 'planet',
      name: planet.name,
      data: planet,
      x: Math.cos(angle) * orbit,
      y: Math.sin(angle) * orbit,
      r,
      orbit,
      lock: r * MASS_LOCK.planet,
      mainWorld: Boolean(planet.mainWorld),
    }
    bodies.push(body)

    planet.moons.forEach((moon, k) => {
      const mr = moon.large ? rng.float(350, 550) : rng.float(150, 300)
      // moons sit well outside the station's parking orbit
      const md = r * (planet.rings ? 2.4 : 1.6) + 5000 + k * 1800
      const ma = moon.phase + day * moon.speed * 0.05
      bodies.push({
        kind: 'moon',
        name: moon.name,
        data: moon,
        parent: body,
        x: body.x + Math.cos(ma) * md,
        y: body.y + Math.sin(ma) * md,
        r: mr,
        lock: mr * MASS_LOCK.moon,
        mainWorld: Boolean(moon.mainWorld),
      })
    })
  }

  let station = null
  const home = bodies.find((b) => b.mainWorld)
  if (system.inhabited && home) {
    const a = rng.float(0, TAU)
    const d = home.r + 2500
    station = {
      kind: 'station',
      name: stationName(system),
      x: home.x + Math.cos(a) * d,
      y: home.y + Math.sin(a) * d,
      r: STATION.radius,
      lock: STATION.massLock,
      angle: rng.float(0, TAU),
      spin: STATION.spin,
      home,
      faction: system.owner,
    }
  }

  // the hidden ʿApiru base: tucked out past the last world, where nobody looks
  let beacon = null
  if (base && !system.inhabited) {
    const brng = forkRng(seed, `base:${system.id}`)
    const outer = bodies.filter((b) => b.kind === 'planet').at(-1)
    const ref = outer ?? star
    const a = brng.float(0, TAU)
    const d = ref === star ? star.lock + 9000 : ref.r * 2 + 9000
    const x = ref.x + Math.cos(a) * d
    const y = ref.y + Math.sin(a) * d
    if (base.built) {
      station = {
        kind: 'station',
        name: 'The Hollow',
        x,
        y,
        r: STATION.radius,
        lock: STATION.massLock,
        angle: brng.float(0, TAU),
        spin: STATION.spin * 0.8,
        home: ref,
        faction: 'apiru',
        hidden: true,
      }
    } else {
      beacon = {
        kind: 'beacon',
        name: 'Construction Beacon',
        x,
        y,
        r: 40,
        stage: base.stage,
      }
    }
  }

  const all = [star, ...bodies, ...(station ? [station] : [])]
  const arrival = findArrival(rng, star, station, all)

  return { system, star, bodies, station, beacon, all, arrival }
}

// Hyperspace exit point: near the station if there is one, otherwise near the star,
// always outside every mass lock
function findArrival(rng, star, station, all) {
  const anchor = station ?? star
  let dist = station ? 12000 : star.lock + 6000
  for (let tries = 0; tries < 40; tries++) {
    const a = rng.float(0, TAU)
    const x = anchor.x + Math.cos(a) * dist
    const y = anchor.y + Math.sin(a) * dist
    if (all.every((b) => Math.hypot(b.x - x, b.y - y) > b.lock + 500)) {
      return { x, y, angle: Math.atan2(anchor.y - y, anchor.x - x) }
    }
    if (tries % 8 === 7) dist *= 1.4
  }
  const x = anchor.x + dist * 3
  return { x, y: anchor.y, angle: Math.PI }
}
