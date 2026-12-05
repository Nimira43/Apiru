import { bar } from './describe.js'
import { formatDistance } from '../flight/scanner.js'
import { SHIP, CRUISE } from '../flight/constants.js'

const row = (label, value, cls = '') =>
  `<div class="row"><span class="k">${label}</span><span class="v ${cls}">${value}</span></div>`

function modeLabel(info) {
  if (info.autoDocking) return ['DOCKING COMPUTER', 'bright']
  if (info.cruise === 'on') return ['CRUISE', 'bright']
  if (info.cruise === 'spooling') return ['SPOOLING…', 'warn']
  return info.assist ? ['NORMAL', ''] : ['ASSIST OFF', 'warn']
}

// Flight readouts (bottom left) and the system banner (top left)
export function createFlightHud(root, banner) {
  return {
    render(info, state) {
      const [mode, modeCls] = modeLabel(info)
      // cruise speeds span two orders of magnitude, so its bar is logarithmic
      const speedFill =
        info.cruise === 'on'
          ? Math.log(info.speed / CRUISE.min) /
            Math.log(CRUISE.max / CRUISE.min)
          : info.speed / SHIP.maxSpeedFree
      const hullCls = state.hull < 30 ? 'crit' : state.hull < 60 ? 'warn' : ''
      const fuelCls = state.fuel < 2 ? 'crit' : state.fuel < 4 ? 'warn' : ''
      root.innerHTML = `
        <div class="p-head">FLIGHT</div>
        ${row('MODE', mode, modeCls)}
        ${row('SPEED', `<span class="bar">${bar(speedFill)}</span> ${formatDistance(info.speed)}`)}
        ${row('HULL', `<span class="bar">${bar(state.hull / 100)}</span> ${Math.round(state.hull)}%`, hullCls)}
        ${row('FUEL', `<span class="bar">${bar(state.fuel / state.maxFuel)}</span> ${state.fuel.toFixed(1)} LY`, fuelCls)}
        ${row('CARGO', `${info.cargoUsed} / ${state.cargoCapacity} t`, info.contraband ? 'warn' : '')}
        ${row('NAV', info.nav ? info.nav.name : '—', 'bright')}
        ${row('RANGE', info.nav ? formatDistance(info.navDistance) : '—')}
        ${info.wanted ? `<div class="lock on crit">WANTED BY ${info.wanted}</div>` : ''}
        <div class="lock ${info.massLocked ? 'on' : ''}">${info.massLocked ? 'MASS LOCKED' : 'FREE SPACE'}</div>`
    },
    setBanner(html) {
      banner.innerHTML = html
    },
  }
}
