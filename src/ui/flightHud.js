import { bar } from './describe.js'
import { formatDistance } from '../flight/scanner.js'
import { SHIP, CRUISE } from '../flight/constants.js'
import { FACTIONS } from '../data/factions.js'

const row = (label, value, cls = '') =>
  `<div class="row"><span class="k">${label}</span><span class="v ${cls}">${value}</span></div>`

function modeLabel(info) {
  if (info.autoDocking) return ['DOCKING COMPUTER', 'bright']
  if (info.cruise === 'on') return ['CRUISE', 'bright']
  if (info.cruise === 'spooling') return ['SPOOLING…', 'warn']
  return info.assist ? ['NORMAL', ''] : ['ASSIST OFF', 'warn']
}

// The big warning across the top of the screen: scans, demands, attacks
function alertHtml(info) {
  if (info.demand) {
    const who = info.demand.pirate
      ? 'RAIDERS'
      : FACTIONS[info.demand.faction].short.toUpperCase()
    return `<div class="alert crit">${who} DEMAND YOUR CARGO · [G] JETTISON · ${Math.ceil(info.demand.left)}s</div>`
  }
  if (info.scan) {
    return `<div class="alert warn">${FACTIONS[info.scan.faction].short.toUpperCase()} SCAN IN PROGRESS <span class="bar">${bar(info.scan.progress, 12)}</span> STAY IN RANGE</div>`
  }
  const b = info.battle
  if (b) {
    if (b.waiting)
      return `<div class="alert apiru-alert">${b.label} · AT THE STATION · ${formatDistance(b.distance)}</div>`
    const fs = b.flagship
      ? ` · ${b.flagship.name.toUpperCase()} <span class="bar">${bar(b.flagship.hull, 12)}</span>`
      : ''
    return `<div class="alert crit">${b.label} · WAVE ${b.wave}/${b.waves} · ${b.enemies} HOSTILE${b.enemies === 1 ? '' : 'S'} · ${b.allies} ALLIED${fs}</div>`
  }
  if (info.threats)
    return `<div class="alert crit">UNDER ATTACK · ${info.threats} HOSTILE${info.threats > 1 ? 'S' : ''}</div>`
  return ''
}

// Flight readouts (bottom left), the system banner (top left) and alerts (top centre)
export function createFlightHud(root, banner, alert) {
  return {
    render(info, state) {
      const [mode, modeCls] = modeLabel(info)
      // cruise speeds span two orders of magnitude, so its bar is logarithmic
      const speedFill =
        info.cruise === 'on'
          ? Math.log(info.speed / CRUISE.min) /
            Math.log(CRUISE.max / CRUISE.min)
          : info.speed / (SHIP.maxSpeedFree * (info.speedScale ?? 1))
      const hullCls = state.hull < 30 ? 'crit' : state.hull < 60 ? 'warn' : ''
      const fuelCls = state.fuel < 2 ? 'crit' : state.fuel < 4 ? 'warn' : ''
      const laserCls = info.overheated
        ? 'crit'
        : info.laserTemp > 70
          ? 'warn'
          : ''
      const t = info.target
      root.innerHTML = `
        <div class="p-head">FLIGHT</div>
        ${row('MODE', mode, modeCls)}
        ${row('SPEED', `<span class="bar">${bar(speedFill)}</span> ${formatDistance(info.speed)}`)}
        ${row('SHIELD', `<span class="bar shield">${bar(info.shield / info.maxShield)}</span> ${Math.round(info.shield)}`, info.shield < 25 ? 'warn' : '')}
        ${row('HULL', `<span class="bar">${bar(state.hull / 100)}</span> ${Math.round(state.hull)}%`, hullCls)}
        ${row('LASER', `<span class="bar">${bar(info.laserTemp / 100)}</span> ${info.overheated ? 'OVERHEAT' : `${Math.round(info.laserTemp)}°`}`, laserCls)}
        ${row('FUEL', `<span class="bar">${bar(state.fuel / state.maxFuel)}</span> ${state.fuel.toFixed(1)} LY`, fuelCls)}
        ${row('CARGO', `${info.cargoUsed} / ${state.cargoCapacity} t`, info.contraband ? 'warn' : '')}
        ${info.battle?.flagship ? row('FLAGSHIP', `<span class="bar shield">${bar(info.battle.flagship.shield)}</span> <span class="bar">${bar(info.battle.flagship.hull)}</span>`, 'crit') : ''}
        ${t ? row('TARGET', `${t.name} · ${formatDistance(t.distance)} · ${Math.round(Math.max(0, t.hull) * 100)}%`, t.hostile ? 'crit' : 'bright') : ''}
        ${row('NAV', info.nav ? info.nav.name : '—', 'bright')}
        ${row('RANGE', info.nav ? formatDistance(info.navDistance) : '—')}
        ${info.wanted ? `<div class="lock on crit">WANTED BY ${info.wanted}</div>` : ''}
        <div class="lock ${info.massLocked ? 'on' : ''}">${info.massLocked ? 'MASS LOCKED' : 'FREE SPACE'}</div>`
      alert.innerHTML = alertHtml(info)
    },
    setBanner(html) {
      banner.innerHTML = html
    },
    clearAlert() {
      alert.innerHTML = ''
    },
  }
}
