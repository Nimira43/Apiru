import '@fontsource/vt323'
import '@fontsource/share-tech-mono'
import './styles/main.css'

import { createGalaxy } from './gen/universe.js'
import { displayName } from './gen/systems.js'
import { randomSeed } from './core/rng.js'
import { seedFromUrl } from './core/seed.js'
import {
  createState,
  canJump,
  jump,
  refuel,
  save,
  loadSave,
} from './game/state.js'
import { createGalaxyMap } from './scenes/galaxyMap.js'
import { createSystemChart } from './scenes/systemChart.js'
import { runTitle } from './scenes/title.js'
import { playHyperspace } from './render/hyperspace.js'
import { createTooltip } from './ui/tooltip.js'
import { createStatusPanel, createTargetPanel, createComms } from './ui/panels.js'
import { FACTIONS } from './data/factions.js'
import { esc, allegianceLine, regionLabel } from './ui/describe.js'

const $ = (id) => document.getElementById(id)

async function boot() {
  await Promise.all([
    document.fonts.load('16px VT323'),
    document.fonts.load('16px "Share Tech Mono"'),
  ]).catch(() => {})

  const saved = loadSave()
  const choice = await runTitle($('title'), { canContinue: Boolean(saved) })

  let galaxy, state
  if (choice === 'continue' && saved) {
    galaxy = createGalaxy(saved.seed)
    state = { ...createState(galaxy), ...saved }
  } else {
    galaxy = createGalaxy(seedFromUrl() ?? randomSeed())
    state = createState(galaxy)
    save(state)
  }
  startGame(galaxy, state, choice === 'continue')
}

function startGame(galaxy, state, resumed) {
  const tooltip = createTooltip()
  let jumping = false

  const map = createGalaxyMap({
    canvas: $('map'),
    galaxy,
    state,
    onSelect: () => renderTarget(),
    onHover(s, x, y) {
      if (!s) return tooltip.hide()
      tooltip.show(systemTooltip(s), x, y)
    },
  })

  const chart = createSystemChart({
    canvas: $('chart'),
    panel: $('chart-panel'),
    tooltip,
    onClose() {
      map.start()
      setMapUi(true)
    },
  })

  const status = createStatusPanel($('status'), { onSearch: search })
  const target = createTargetPanel($('target'), {
    onJump: doJump,
    onChart: openChart,
    onRefuel: doRefuel,
  })
  const comms = createComms($('comms'))

  function setMapUi(visible) {
    for (const id of ['status', 'target', 'comms', 'hint']) $(id).hidden = !visible
  }

  const current = () => galaxy.systems[state.location]
  const focus = () => map.getSelected() ?? current()

  function renderAll() {
    status.render(state, galaxy)
    renderTarget()
  }

  function renderTarget() {
    const s = focus()
    target.render(s, { state, galaxy, reachable: canJump(galaxy, state, s) })
  }

  function systemTooltip(s) {
    const f = FACTIONS[s.owner]
    return `
      <div class="tt-title">${esc(displayName(s))}</div>
      <div class="dim">${s.cls.code}-type ${s.cls.label}</div>
      <div>${allegianceLine(s)}</div>
      <div class="dim">${regionLabel(s)}${s.inhabited ? ` · ${esc(s.government)}` : ' · uninhabited'}</div>
      ${s.capital ? `<div class="bright">Throne world of the ${esc(f.name)}</div>` : ''}`
  }

  async function doJump() {
    const t = map.getSelected()
    if (jumping || !t) return
    if (!canJump(galaxy, state, t)) {
      comms.push(`INSUFFICIENT FUEL FOR ${displayName(t).toUpperCase()}`, 'warn')
      return
    }
    jumping = true
    tooltip.hide()
    setMapUi(false)
    await playHyperspace($('fx'), {
      onFlash() {
        const d = jump(galaxy, state, t)
        map.setSelected(null)
        map.refresh()
        map.centreOn(t, { instant: true })
        save(state)
        comms.push(`JUMP COMPLETE · ${d.toFixed(1)} LY`)
      },
    })
    setMapUi(true)
    renderAll()
    arrivalMessage(t)
    jumping = false
  }

  function arrivalMessage(s) {
    const f = FACTIONS[s.owner]
    if (!s.inhabited) {
      comms.push(`${s.designation}: NO SETTLEMENT. NO FUEL HERE.`, 'warn')
      return
    }
    if (s.capital) comms.push(`THRONE WORLD OF THE ${f.name.toUpperCase()}`, 'warn')
    else if (s.owner === 'independent')
      comms.push(`${s.name.toUpperCase()} · ${regionLabel(s).toUpperCase()} · NO IMPERIAL PATROLS`)
    else comms.push(`${s.name.toUpperCase()} · ${f.adjective.toUpperCase()} SPACE`)
  }

  function doRefuel() {
    const s = current()
    if (!s.inhabited) return
    const amount = refuel(state)
    if (amount > 0) {
      comms.push(`REFUELLED ${amount.toFixed(1)} LY`)
      map.refresh()
      save(state)
      renderAll()
    }
  }

  function openChart() {
    const s = focus()
    tooltip.hide()
    setMapUi(false)
    chart.open(galaxy.getDetail(s), window.innerWidth / 2, window.innerHeight / 2)
    setTimeout(() => {
      if (chart.isOpen()) map.stop()
    }, 500)
  }

  function search(query) {
    const q = query.trim().toLowerCase()
    if (!q) return
    const { systems } = galaxy
    const match =
      systems.find((s) => s.name?.toLowerCase() === q || s.designation.toLowerCase() === q) ??
      systems.find((s) => s.name?.toLowerCase().startsWith(q)) ??
      systems.find((s) => s.designation.toLowerCase().startsWith(q))
    if (!match) return status.message('NO RECORD FOUND')
    status.message('')
    map.setSelected(match)
    map.centreOn(match, { zoom: 12 })
    renderTarget()
    document.activeElement.blur()
  }

  window.addEventListener('keydown', (e) => {
    if (jumping) return
    if (e.target.tagName === 'INPUT') {
      if (e.key === 'Escape') e.target.blur()
      return
    }
    const k = e.key.toLowerCase()
    if (chart.isOpen()) {
      if (k === 'escape' || k === 'c') chart.close()
      if (k === ' ') {
        e.preventDefault()
        chart.togglePause()
      }
      return
    }
    if (k === 'j') doJump()
    if (k === 'c') openChart()
    if (k === 'r') doRefuel()
    if (k === 'h') map.centreOn(current(), { zoom: 9 })
    if (k === 'g') map.overview()
    if (k === '=' || k === '+') map.zoomBy(1.25)
    if (k === '-') map.zoomBy(0.8)
    if (k === 'escape') {
      map.setSelected(null)
      renderTarget()
    }
    if (k === '/') {
      e.preventDefault()
      status.focusSearch()
    }
  })

  $('hint').textContent =
    'DRAG pan · WHEEL zoom · CLICK target · J jump · C chart · R refuel · H home · G galaxy · / find'

  map.centreOn(current(), { zoom: 9, instant: true })
  map.start()
  setMapUi(true)
  renderAll()

  const here = current()
  comms.push(resumed ? 'COMMANDER LOG RESTORED' : `GALAXY ${galaxy.seed.toUpperCase()} CHARTED · ${galaxy.stats.inhabited} INHABITED SYSTEMS`)
  comms.push(`${here.inhabited ? 'DOCKED AT' : 'HOLDING AT'} ${displayName(here).toUpperCase()} · ${regionLabel(here).toUpperCase()}`)

  window.apiru = { galaxy, state, stats: galaxy.stats }
}

boot()
