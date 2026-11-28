import { esc, formatCredits, allegianceLine, bar } from './describe.js'
import { typeInto } from './terminal.js'
import { refuelCost, repairCost } from '../game/state.js'

export function createDockedPanel(root, actions) {
  let lastWelcome = ''

  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act
    if (act) actions[act]?.()
  })

  return {
    render(station, system, state, welcome) {
      const fuelCost = refuelCost(state)
      const hullCost = repairCost(state)
      const needFuel = state.fuel < state.maxFuel - 0.05
      const needHull = state.hull < 99.5

      root.innerHTML = `
        <div class="p-head">DOCKED</div>
        <div class="p-title">${esc(station.name)}</div>
        <div class="p-sub">${allegianceLine(system)}</div>
        <div class="welcome" data-welcome></div>
        <div class="rows">
          <div class="row"><span class="k">CREDITS</span><span class="v">${formatCredits(state.credits)}</span></div>
          <div class="row"><span class="k">FUEL</span><span class="v"><span class="bar">${bar(state.fuel / state.maxFuel)}</span> ${state.fuel.toFixed(1)} LY</span></div>
          <div class="row"><span class="k">HULL</span><span class="v"><span class="bar">${bar(state.hull / 100)}</span> ${Math.round(state.hull)}%</span></div>
        </div>
        <div class="p-controls col">
          <button data-act="launch">[L] LAUNCH</button>
          <button data-act="refuel" ${needFuel && fuelCost > 0.05 ? '' : 'disabled'}>[R] REFUEL${needFuel ? ` · ${formatCredits(fuelCost)}` : ' · FULL'}</button>
          <button data-act="repair" ${needHull && hullCost > 0.05 ? '' : 'disabled'}>[H] REPAIR${needHull ? ` · ${formatCredits(hullCost)}` : ' · SOUND'}</button>
          <button data-act="map">[M] GALAXY MAP</button>
          <button data-act="chart">[C] SYSTEM CHART</button>
        </div>`

      const el = root.querySelector('[data-welcome]')
      if (welcome !== lastWelcome) {
        lastWelcome = welcome
        typeInto(el, `“${welcome}”`, { speed: 16 })
      } else el.textContent = `“${welcome}”`
    },
  }
}
