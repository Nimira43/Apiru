import { FACTIONS } from '../data/factions.js'
import { displayName } from '../gen/systems.js'
import { typeInto } from './terminal.js'
import {
  esc,
  bar,
  formatCredits,
  formatPopulation,
  starClassLine,
  allegianceLine,
  regionLabel,
  heritageLine,
  stabilityClass,
} from './describe.js'

const row = (label, value, cls = '') =>
  `<div class="row"><span class="k">${label}</span><span class="v ${cls}">${value}</span></div>`

export function createStatusPanel(root, { onSearch }) {
  root.innerHTML = `
    <div class="brand">‘APIRU</div>
    <div class="p-head">COMMANDER</div>
    <div data-rows></div>
    <form class="search">
      <span class="prompt">&gt;</span>
      <input type="search" placeholder="FIND SYSTEM  [/]" spellcheck="false" autocomplete="off">
    </form>
    <div class="search-msg dim" data-msg></div>`
  const rows = root.querySelector('[data-rows]')
  const input = root.querySelector('input')
  const msg = root.querySelector('[data-msg]')

  root.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault()
    onSearch(input.value)
  })

  return {
    render(state, galaxy) {
      const here = galaxy.systems[state.location]
      const fuelCls = state.fuel < 2 ? 'crit' : state.fuel < 4 ? 'warn' : ''
      rows.innerHTML =
        row('LOCATION', esc(displayName(here)), 'bright') +
        row('ALLEGIANCE', FACTIONS[here.owner].short) +
        row('DAY', String(state.day).padStart(4, '0')) +
        row('CREDITS', formatCredits(state.credits)) +
        row(
          'FUEL',
          `<span class="bar ${fuelCls}">${bar(state.fuel / state.maxFuel)}</span> ${state.fuel.toFixed(1)} LY`,
        )
    },
    message(text) {
      msg.textContent = text
    },
    focusSearch() {
      input.focus()
      input.select()
    },
  }
}


export function createTargetPanel(root, { onJump, onChart, onRefuel }) {
  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act
    if (act === 'jump') onJump()
    if (act === 'chart') onChart()
    if (act === 'refuel') onRefuel()
  })

  return {
    render(system, { state, galaxy, reachable }) {
      const here = galaxy.systems[state.location]
      const isHere = system === here
      const d = Math.hypot(system.x - here.x, system.y - here.y)
      const stab = system.stability

      const header = isHere ? 'CURRENT SYSTEM' : 'TARGET SYSTEM'
      const rows = [
        row('STAR', starClassLine(system)),
        row('ALLEGIANCE', allegianceLine(system)),
        row('REGION', regionLabel(system)),
      ]
      if (system.inhabited) {
        rows.push(
          row('HERITAGE', heritageLine(system)),
          row('GOVERNMENT', esc(system.government)),
          row('ECONOMY', esc(system.economy)),
          row('TECH LEVEL', String(system.tech)),
          row('POPULATION', formatPopulation(system.population)),
          row(
            'STABILITY',
            `<span class="bar">${bar(stab / 100)}</span> ${stab}%`,
            stabilityClass(stab),
          ),
        )
      } else {
        rows.push(row('STATUS', 'Uninhabited · survey record only', 'dim'))
      }
      if (!isHere)
        rows.push(
          row(
            'DISTANCE',
            `${d.toFixed(1)} LY${reachable ? '' : ' · OUT OF RANGE'}`,
            reachable ? '' : 'warn',
          ),
        )

      const refuelCost = (state.maxFuel - state.fuel) * state.fuelPrice
      const buttons = []
      if (!isHere)
        buttons.push(
          `<button data-act="jump" ${reachable ? '' : 'disabled'}>[J] HYPERSPACE</button>`,
        )
      buttons.push('<button data-act="chart">[C] SYSTEM CHART</button>')
      if (isHere && system.inhabited && state.fuel < state.maxFuel - 0.05)
        buttons.push(
          `<button data-act="refuel" ${state.credits >= 0.1 ? '' : 'disabled'}>[R] REFUEL · ${formatCredits(Math.min(refuelCost, state.credits))}</button>`,
        )

      root.innerHTML = `
        <div class="p-head">${header}</div>
        <div class="p-title">${esc(displayName(system))}</div>
        ${system.name ? `<div class="p-sub dim">Survey ref ${system.designation}</div>` : ''}
        <div class="rows">${rows.join('')}</div>
        <div class="p-controls">${buttons.join('')}</div>`
    },
  }
}

export function createComms(root, { max = 5 } = {}) {
  const queue = []
  let busy = false

  async function drain() {
    if (busy) return
    busy = true
    while (queue.length) {
      const { text, kind } = queue.shift()
      const line = document.createElement('div')
      line.className = `line ${kind}`
      root.appendChild(line)
      while (root.children.length > max) root.firstChild.remove()
      await typeInto(line, `> ${text}`, { speed: 12 })
    }
    busy = false
  }

  return {
    push(text, kind = '') {
      queue.push({ text, kind })
      drain()
    },
  }
}
