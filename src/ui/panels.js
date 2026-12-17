import { FACTIONS } from '../data/factions.js'
import { displayName } from '../gen/systems.js'
import { typeInto } from './terminal.js'
import { summariseLog } from '../game/market.js'
import { CONDITIONS } from '../sim/conditions.js'
import { tierName, isWanted } from '../game/renown.js'
import { contactsAt, roleLabel } from '../game/contacts.js'
import { missionsTargeting } from '../game/missions.js'
import { FACTIONS as FACTION_INFO } from '../data/factions.js'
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

// ---------- commander status (top left) ----------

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
    render(state, galaxy, layer = 'territory') {
      const here = galaxy.systems[state.location]
      const stance = state.sim?.stance ?? 'peace'
      const stanceCls =
        stance === 'war' ? 'crit' : stance === 'tension' ? 'warn' : ''
      const fuelCls = state.fuel < 2 ? 'crit' : state.fuel < 4 ? 'warn' : ''
      rows.innerHTML =
        row('LOCATION', esc(displayName(here)), 'bright') +
        row('ALLEGIANCE', FACTIONS[here.owner].short) +
        row('DAY', String(state.day).padStart(4, '0')) +
        row('CREDITS', formatCredits(state.credits)) +
        row(
          'FUEL',
          `<span class="bar ${fuelCls}">${bar(state.fuel / state.maxFuel)}</span> ${state.fuel.toFixed(1)} LY`,
        ) +
        row('THE THRONES', stance.toUpperCase(), stanceCls) +
        row('RENOWN', tierName(state.renown).toUpperCase(), 'bright') +
        (state.war
          ? ['ashkur', 'nekhet']
              .map((e) =>
                state.war.fallen[e]
                  ? row(
                      `${FACTIONS[e].short.toUpperCase()} THRONE`,
                      'FALLEN',
                      'apiru',
                    )
                  : row(
                      `${FACTIONS[e].short.toUpperCase()} THRONE`,
                      `${Math.round(state.war.legit[e])}%${state.war.legit[e] <= 35 ? ' · VULNERABLE' : ''}`,
                      state.war.legit[e] <= 35 ? 'warn' : '',
                    ),
              )
              .join('')
          : '') +
        (state.resistance
          ? row(
              'THE RISING',
              `${Math.floor(state.resistance.followers)} FOLLOWERS · ${state.resistance.cells.length} CELLS · ${state.resistance.wingmen.length} WING`,
              'apiru',
            )
          : '') +
        Object.entries(state.heat ?? {})
          .filter(([, h]) => h >= 5)
          .map(([f, h]) =>
            row(
              `${FACTION_INFO[f].short.toUpperCase()} HEAT`,
              `${Math.round(h)}${isWanted(state, f) ? ' · WANTED' : ''}`,
              isWanted(state, f) ? 'crit' : 'warn',
            ),
          )
          .join('') +
        row('MAP LAYER [L]', layer.toUpperCase(), 'bright') +
        legend(layer)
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

// ---------- target system (right) ----------

export function createTargetPanel(root, { onJump, onChart, onClose }) {
  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act
    if (act === 'jump') onJump()
    if (act === 'chart') onChart()
    if (act === 'close') onClose()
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
            `<span class="bar">${bar(stab / 100)}</span> ${Math.round(stab)}%`,
            stabilityClass(stab),
          ),
        )
        if (system.unrest >= 20)
          rows.push(
            row(
              'UNREST',
              `<span class="bar">${bar(system.unrest / 100)}</span> ${Math.round(system.unrest)}%`,
              system.unrest >= 50 ? 'crit' : 'warn',
            ),
          )
        if (
          system.owner !== 'independent' &&
          system.garrison !== undefined &&
          system.owner !== 'apiru'
        )
          rows.push(
            row(
              'GARRISON',
              `<span class="bar">${bar(system.garrison / 100)}</span> ${Math.round(system.garrison)}`,
            ),
          )
        for (const c of system.conditions ?? [])
          rows.push(
            row(
              CONDITIONS[c.type].label.toUpperCase(),
              c.until > 900 + state.day
                ? 'ONGOING'
                : `${Math.max(1, c.until - state.day)} DAYS`,
              c.type === 'boom' ? 'bright' : 'warn',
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

      const buttons = []
      if (!isHere)
        buttons.push(
          `<button data-act="jump" ${reachable ? '' : 'disabled'}>[J] HYPERSPACE</button>`,
        )
      buttons.push('<button data-act="chart">[C] SYSTEM CHART</button>')
      buttons.push('<button data-act="close">[M] CLOSE MAP</button>')

      root.innerHTML = `
        <div class="p-head">${header}</div>
        <div class="p-title">${esc(displayName(system))}</div>
        ${system.name ? `<div class="p-sub dim">Survey ref ${system.designation}</div>` : ''}
        <div class="rows">${rows.join('')}</div>
        ${jobsAndNetwork(system, state)}
        ${system.inhabited ? marketIntel(system, state) : ''}
        <div class="p-controls">${buttons.join('')}</div>`
    },
  }
}

// Jobs aimed at this world, contacts living there, and whether it's a free world
function jobsAndNetwork(system, state) {
  const jobs = missionsTargeting(state, system.id)
  const contacts = contactsAt(state, system.id)
  const free =
    system.owner === 'apiru' ||
    (system.owner === 'independent' && state.sim?.friendly?.[system.id])
  const r = state.resistance
  const cell = r?.cells.find((c) => c.systemId === system.id)
  const base = r?.base?.systemId === system.id ? r.base : null
  const safehouse = r?.safehouses[system.id]
  const backed = state.sim?.backed?.[system.id]
  const assault = state.war?.assaults.find((a) => a.targetId === system.id)
  const storming = state.war?.storm && system.capital === state.war.storm.empire
  if (
    !jobs.length &&
    !contacts.length &&
    !free &&
    !cell &&
    !base &&
    !backed &&
    !assault &&
    !storming
  )
    return ''
  return `
    <div class="intel">
      ${system.owner === 'apiru' ? `<div class="apiru">FREE WORLD OF THE ALLIANCE${safehouse ? ' · SAFE HOUSE' : ''}</div>` : free ? '<div class="bright">ʿAPIRU-FRIENDLY WORLD</div>' : ''}
      ${cell ? `<div class="apiru">ʿAPIRU CELL ACTIVE · SINCE DAY ${cell.since}</div>` : ''}
      ${backed ? '<div class="warn">ʿAPIRU-BACKED RISING UNDER WAY</div>' : ''}
      ${assault ? `<div class="crit">${FACTIONS[assault.empire].short.toUpperCase()} FLEET ${state.day < assault.arrive ? `ARRIVES DAY ${assault.arrive}` : `LAYING SIEGE UNTIL DAY ${assault.resolve}`}</div>` : ''}
      ${storming ? '<div class="warn">YOUR FLEET WAITS HERE · LEAD THE ASSAULT</div>' : ''}
      ${base ? `<div class="apiru">${base.built ? 'THE HOLLOW · YOUR HIDDEN BASE' : 'HIDDEN BASE · UNDER CONSTRUCTION'}</div>` : ''}
      ${jobs.map((m) => `<div class="row"><span class="k warn">JOB</span><span class="v">${esc(m.title)} · ${m.deadline - state.day} DAYS</span></div>`).join('')}
      ${contacts.map((c) => `<div class="row"><span class="k">CONTACT</span><span class="v bright">${esc(c.name)} · ${roleLabel(c.role)}</span></div>`).join('')}
    </div>`
}

// Key for the stability, events and network layers
function legend(layer) {
  if (layer === 'network')
    return `<div class="legend"><span class="bright">◯ FREE WORLD</span> · <span style="color:#33ff66">◆ CONTACT</span> · <span style="color:#ffb000">[ ] JOB</span> · <span class="apiru">✕ CELL · ◇ BASE</span></div>`
  if (layer === 'stability')
    return `<div class="legend"><span style="color:#33ff66">● CALM</span> <span style="color:#c8ff4a">● UNEASY</span> <span style="color:#ffb000">● RESTLESS</span> <span style="color:#ff4a3d">● COLLAPSING</span></div>`
  if (layer === 'events')
    return `<div class="legend">${Object.values(CONDITIONS)
      .map((c) => `<span style="color:${c.marker.colour}">${c.label}</span>`)
      .join(' · ')}</div>`
  return ''
}

// Remembered prices from a past visit, or just what the economy suggests
function marketIntel(system, state) {
  const entry = state.marketLog[system.id]
  if (!entry)
    return `<div class="intel"><div class="p-head">MARKET DATA</div><div class="dim">No data · ${esc(system.economy)} economy</div></div>`
  const age = state.day - entry.day
  const { cheap, dear } = summariseLog(entry)
  const line = (r, side) =>
    `<div class="row"><span class="k">${esc(r.name)}</span><span class="v">${side === 'buy' ? r.buy : r.sell} CR</span></div>`
  return `
    <div class="intel">
      <div class="p-head">MARKET DATA · ${age ? `${age} DAY${age > 1 ? 'S' : ''} OLD` : 'TODAY'}</div>
      <div class="dim">CHEAP HERE</div>${cheap.map((r) => line(r, 'buy')).join('') || '<div class="dim">—</div>'}
      <div class="dim">IN DEMAND</div>${dear.map((r) => line(r, 'sell')).join('') || '<div class="dim">—</div>'}
    </div>`
}

// ---------- comms log (bottom left) ----------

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
