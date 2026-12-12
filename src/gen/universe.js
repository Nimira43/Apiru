import { forkRng } from '../core/rng.js'
import { STELLAR_CLASSES } from '../data/stellarClasses.js'
import { FACTIONS } from '../data/factions.js'
import { scatterStars, linkSystems, labelComponents } from './galaxy.js'
import { assignTerritory } from './territory.js'
import { populateSystems } from './systems.js'
import { generateSystemDetail } from './planets.js'
import { createNameRegistry, createSurveyRegistry } from './names.js'

// Everything here is rebuilt from the seed and is never saved.
// Only the simulation's changes to it will ever go into a save file.
export function createGalaxy(seed) {
  const positions = scatterStars(forkRng(seed, 'scatter'))
  const starRng = forkRng(seed, 'stars')

  const systems = positions.map(({ x, y }, id) => {
    const cls = starRng.weighted(STELLAR_CLASSES)
    return {
      id,
      x,
      y,
      cls,
      luminosity: cls.luminosity * starRng.float(0.6, 1.5),
      mass: cls.mass * starRng.float(0.85, 1.15),
    }
  })

  linkSystems(systems)
  const mainComponent = labelComponents(systems)
  const capitals = assignTerritory(
    forkRng(seed, 'territory'),
    systems,
    mainComponent,
  )

  const nameRng = forkRng(seed, 'names')
  populateSystems(
    forkRng(seed, 'worlds'),
    systems,
    createNameRegistry(
      nameRng,
      Object.values(FACTIONS).map((f) => f.capital ?? ''),
    ),
    createSurveyRegistry(nameRng),
  )

  const details = new Map()
  function getDetail(system) {
    if (!details.has(system.id))
      details.set(system.id, generateSystemDetail(system, seed))
    return details.get(system.id)
  }

  return {
    seed,
    systems,
    capitals,
    mainComponent,
    getDetail,
    startSystem: pickStart(systems, capitals, mainComponent),
    stats: computeStats(systems, mainComponent),
  }
}

// The ʿApiru begin in the March: an inhabited, well-connected independent world
// roughly halfway between the two thrones
function pickStart(systems, capitals, mainComponent) {
  const mx = (capitals.ashkur.x + capitals.nekhet.x) / 2
  const my = (capitals.ashkur.y + capitals.nekhet.y) / 2
  const candidates = systems.filter(
    (s) =>
      s.component === mainComponent &&
      s.region === 'march' &&
      s.inhabited &&
      s.links.length >= 3,
  )
  const pool = candidates.length
    ? candidates
    : systems.filter((s) => s.component === mainComponent && s.inhabited)
  return pool.reduce((best, s) =>
    Math.hypot(s.x - mx, s.y - my) < Math.hypot(best.x - mx, best.y - my)
      ? s
      : best,
  )
}

function computeStats(systems, mainComponent) {
  const stats = {
    systems: systems.length,
    inhabited: 0,
    connected: 0,
    byOwner: { ashkur: 0, nekhet: 0, independent: 0, apiru: 0 },
    byRegion: {},
    conquered: 0,
  }
  for (const s of systems) {
    if (s.inhabited) stats.inhabited++
    if (s.component === mainComponent) stats.connected++
    stats.byOwner[s.owner]++
    stats.byRegion[s.region] = (stats.byRegion[s.region] ?? 0) + 1
    if (s.owner !== 'independent' && s.heritage !== FACTIONS[s.owner].culture)
      stats.conquered++
  }
  return stats
}
