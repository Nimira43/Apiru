import '@fontsource/vt323'
import '@fontsource/share-tech-mono'
import './styles/main.css'

import { createGalaxy } from './gen/universe.js'
import { displayName } from './gen/systems.js'
import { randomSeed } from './core/rng.js'
import { seedFromUrl } from './core/seed.js'
import { createBus } from './core/events.js'
import { createInput } from './core/input.js'
import {
  createState,
  canJump,
  jump,
  refuel,
  repair,
  respawn,
  save,
  loadSave,
  INSURANCE_FEE,
} from './game/state.js'
import { createGalaxyMap } from './scenes/galaxyMap.js'
import { createSystemChart } from './scenes/systemChart.js'
import { createFlightScene } from './scenes/flight.js'
import { runTitle } from './scenes/title.js'
import { playHyperspace } from './render/hyperspace.js'
import { createTooltip } from './ui/tooltip.js'
import {
  createStatusPanel,
  createTargetPanel,
  createComms,
} from './ui/panels.js'
import { createFlightHud } from './ui/flightHud.js'
import { createDockedPanel } from './ui/dockedPanel.js'
import { welcomeLine, launchLine } from './flight/station.js'
import { FACTIONS } from './data/factions.js'
import { COMMODITY } from './data/commodities.js'
import { OUTFITTING, buyUpgrade } from './data/outfitting.js'
import { buy, sell, cargoUsed, recordPrices } from './game/market.js'
import { inspect, buyAbsolution, contrabandFor } from './game/customs.js'
import {
  esc,
  allegianceLine,
  regionLabel,
  formatCredits,
} from './ui/describe.js'
import { createMusic } from './audio/music.js'

const $ = (id) => document.getElementById(id)

const HINTS = {
  flight:
    'W/S thrust · A/D turn · Q/E strafe · X cruise · F assist · T nav · K dock computer · M map · J jump · C chart',
  docked:
    'L launch · T market · O outfitting · R refuel · H repair · M galaxy map · C system chart',
  market: '↑/↓ select · B buy · S sell · SHIFT ×10 · X sell all · ESC back',
  outfit: '1–3 buy upgrade · ESC back',
  map: 'DRAG pan · WHEEL zoom · CLICK target · J jump · C chart · H home · G galaxy · / find · M close',
}

async function boot() {
  createMusic()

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
  const events = createBus()
  const input = createInput()
  const tooltip = createTooltip()
  const comms = createComms($('comms'))

  let overlay = null // null | 'map' | 'chart'
  let chartReturn = null
  let jumping = false

  const flight = createFlightScene({
    canvas: $('space'),
    galaxy,
    state,
    input,
    events,
  })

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
      overlay = chartReturn
      if (overlay === 'map') map.start()
      else flight.start()
      syncUi()
    },
  })

  const status = createStatusPanel($('status'), { onSearch: search })
  const target = createTargetPanel($('target'), {
    onJump: () => doJump(),
    onChart: () => openChart(map.getSelected() ?? current()),
    onClose: closeMap,
  })
  const hud = createFlightHud($('flight-hud'), $('banner'))
  const docked = createDockedPanel($('docked'), {
    launch: doLaunch,
    refuel: doRefuel,
    repair: doRepair,
    map: openMap,
    chart: () => openChart(current()),
    absolve: doAbsolve,
    buy: (id, n) => trade('buy', id, n),
    sell: (id, n) => trade('sell', id, n),
    upgrade: (id) => doUpgrade(id),
  })

  const current = () => galaxy.systems[state.location]

  function syncUi() {
    const isDocked = flight.isDocked()
    const free = overlay === null
    $('banner').hidden = !(free && !isDocked)
    $('flight-hud').hidden = !(free && !isDocked)
    $('docked').hidden = !(free && isDocked)
    $('status').hidden = overlay !== 'map'
    $('target').hidden = overlay !== 'map'
    $('comms').hidden = overlay === 'chart'
    $('hint').hidden = overlay === 'chart'
    $('map').classList.toggle('open', overlay === 'map')
    $('hint').textContent =
      HINTS[
        overlay === 'map'
          ? 'map'
          : isDocked
            ? docked.view === 'services'
              ? 'docked'
              : docked.view
            : 'flight'
      ]
    if (overlay === 'map') renderMapPanels()
    if (free && isDocked) renderDocked()
    if (overlay !== 'map') tooltip.hide()
  }

  function renderMapPanels() {
    status.render(state, galaxy)
    renderTarget()
  }

  function renderTarget() {
    const s = map.getSelected() ?? current()
    target.render(s, { state, galaxy, reachable: canJump(galaxy, state, s) })
  }

  function renderDocked() {
    const system = current()
    docked.render({
      station: flight.space().station,
      system,
      state,
      galaxy,
      welcome: welcomeLine(system, state.day),
    })
  }

  function renderBanner() {
    const s = current()
    hud.setBanner(`
      <div class="b-name">${esc(displayName(s))}</div>
      <div class="b-sub">${allegianceLine(s)} · ${regionLabel(s)}</div>`)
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

  events.on('hud', (info) => {
    if (overlay !== null || info.docked) return
    info.cargoUsed = cargoUsed(state)
    info.contraband = contrabandFor(state, current().owner).length > 0
    hud.render(info, state)
  })
  events.on('clearance', (st) =>
    comms.push(`DOCKING CLEARANCE GRANTED · ${st.name.toUpperCase()}`),
  )
  events.on('impact', (dmg) => comms.push(`COLLISION · HULL −${dmg}%`, 'warn'))
  events.on('cruise:engaged', () => comms.push('CRUISE ENGAGED'))
  events.on('cruise:dropped', () =>
    comms.push('MASS LOCK · DROPPED FROM CRUISE', 'warn'),
  )
  events.on('cruise:blocked', () =>
    comms.push('MASS LOCKED · CRUISE UNAVAILABLE', 'warn'),
  )

  events.on('autodock', () =>
    comms.push('DOCKING COMPUTER DISENGAGED · OUT OF RANGE', 'warn'),
  )

  events.on('docked', (st) => {
    const system = current()
    state.docked = true
    state.lastDocked = state.location
    comms.push(`DOCKED · ${st.name.toUpperCase()}`)
    docked.reset()
    const result = inspect(state, system)
    if (result) {
      docked.setNotice(result)
      comms.push(
        `CUSTOMS SEIZED ${result.contraband.map((c) => c.name.toUpperCase()).join(', ')} · FINE ${formatCredits(result.fine)}`,
        'crit',
      )
    }
    recordPrices(galaxy, state, system)
    save(state)
    syncUi()
  })

  events.on('destroyed', (reason) => {
    comms.push(`${reason} · SHIP LOST`, 'crit')
    setTimeout(() => {
      respawn(state)
      docked.reset()
      flight.enter('docked')
      map.refresh()
      map.setSelected(null)
      save(state)
      comms.push(
        `INSURERS REBUILT YOUR SHIP · ${formatCredits(INSURANCE_FEE)} DEDUCTED`,
        'warn',
      )
      syncUi()
    }, 3200)
  })

  function doLaunch() {
    if (!flight.isDocked()) return
    flight.launch()
    docked.reset()
    state.docked = false
    save(state)
    renderBanner()
    comms.push(launchLine(current()))
    syncUi()
  }

  function trade(side, id, n) {
    if (!flight.isDocked() || !id) return
    const system = current()
    const qty =
      side === 'buy'
        ? buy(galaxy, state, system, id, n)
        : sell(galaxy, state, system, id, n)
    if (!qty) return
    comms.push(
      `${side === 'buy' ? 'BOUGHT' : 'SOLD'} ${qty}T ${COMMODITY[id].name.toUpperCase()}`,
    )
    recordPrices(galaxy, state, system)
    save(state)
    syncUi()
  }

  function doUpgrade(id) {
    const item = OUTFITTING.find((o) => o.id === id)
    if (!item || !buyUpgrade(state, current(), item)) return
    comms.push(`INSTALLED ${item.name.toUpperCase()}`)
    map.refresh()
    save(state)
    syncUi()
  }

  function doAbsolve() {
    if (current().owner !== 'nekhet') return
    if (buyAbsolution(state)) {
      comms.push('ABSOLUTION GRANTED · YOUR SINS ARE WEIGHED AND FORGIVEN')
      save(state)
      syncUi()
    }
  }

  function doRefuel() {
    if (!flight.isDocked()) return
    const amount = refuel(state)
    if (amount > 0.01) {
      comms.push(`REFUELLED ${amount.toFixed(1)} LY`)
      map.refresh()
      save(state)
      syncUi()
    }
  }

  function doRepair() {
    if (!flight.isDocked()) return
    const amount = repair(state)
    if (amount > 0.01) {
      comms.push(`HULL REPAIRED ${Math.round(amount)}%`)
      save(state)
      syncUi()
    }
  }

  function openMap() {
    if (overlay) return
    overlay = 'map'
    flight.stop()
    map.refresh()
    map.centreOn(current(), { zoom: 9, instant: true })
    map.start()
    syncUi()
  }

  function closeMap() {
    if (overlay !== 'map') return
    overlay = null
    map.stop()
    flight.start()
    syncUi()
  }

  function openChart(system) {
    if (overlay === 'chart') return
    chartReturn = overlay
    if (overlay === 'map') map.stop()
    else flight.stop()
    overlay = 'chart'
    syncUi()
    chart.open(
      galaxy.getDetail(system),
      window.innerWidth / 2,
      window.innerHeight / 2,
    )
  }

  async function doJump() {
    const t = map.getSelected()
    if (jumping) return
    if (!t)
      return comms.push(
        'NO HYPERSPACE TARGET · SELECT ONE ON THE GALAXY MAP [M]',
        'warn',
      )
    if (!canJump(galaxy, state, t))
      return comms.push(
        `INSUFFICIENT FUEL FOR ${displayName(t).toUpperCase()}`,
        'warn',
      )
    const blocked = flight.hyperspaceCheck()
    if (blocked) return comms.push(blocked, 'warn')

    jumping = true
    if (overlay === 'map') map.stop()
    overlay = null
    flight.stop()
    tooltip.hide()
    for (const id of ['banner', 'flight-hud', 'status', 'target', 'hint'])
      $(id).hidden = true
    $('map').classList.remove('open')

    await playHyperspace($('fx'), {
      onFlash() {
        const d = jump(galaxy, state, t)
        map.setSelected(null)
        map.refresh()
        flight.enter('hyperspace')
        flight.start()
        save(state)
        comms.push(`JUMP COMPLETE · ${d.toFixed(1)} LY`)
      },
    })
    renderBanner()
    syncUi()
    arrivalMessage(t)
    jumping = false
  }

  function arrivalMessage(s) {
    const f = FACTIONS[s.owner]
    if (!s.inhabited)
      return comms.push(`${s.designation}: NO SETTLEMENT · NO STATION`, 'warn')
    if (s.capital)
      comms.push(`THRONE WORLD OF THE ${f.name.toUpperCase()}`, 'warn')
    else if (s.owner === 'independent')
      comms.push(
        `${s.name.toUpperCase()} · ${regionLabel(s).toUpperCase()} · NO IMPERIAL PATROLS`,
      )
    else
      comms.push(`${s.name.toUpperCase()} · ${f.adjective.toUpperCase()} SPACE`)
  }

  function search(query) {
    const q = query.trim().toLowerCase()
    if (!q) return
    const { systems } = galaxy
    const match =
      systems.find(
        (s) => s.name?.toLowerCase() === q || s.designation.toLowerCase() === q,
      ) ??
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
    if (jumping || e.repeat) return
    if (e.target.tagName === 'INPUT') {
      if (e.key === 'Escape') e.target.blur()
      return
    }
    const k = e.key.toLowerCase()

    if (overlay === 'chart') {
      if (k === 'escape' || k === 'c') chart.close()
      if (k === ' ') {
        e.preventDefault()
        chart.togglePause()
      }
      return
    }

    if (overlay === 'map') {
      if (k === 'm' || k === 'tab') {
        e.preventDefault()
        closeMap()
      }
      if (k === 'escape') {
        if (map.getSelected()) {
          map.setSelected(null)
          renderTarget()
        } else closeMap()
      }
      if (k === 'j') doJump()
      if (k === 'c') openChart(map.getSelected() ?? current())
      if (k === 'h') map.centreOn(current(), { zoom: 9 })
      if (k === 'g') map.overview()
      if (k === '=' || k === '+') map.zoomBy(1.25)
      if (k === '-') map.zoomBy(0.8)
      if (k === '/') {
        e.preventDefault()
        status.focusSearch()
      }
      return
    }

    if (flight.isDocked()) {
      if (docked.view === 'market') {
        const id = docked.selectedId()
        const n = e.shiftKey ? 10 : 1
        if (k === 'arrowup') docked.move(-1)
        if (k === 'arrowdown') docked.move(1)
        if (k === 'b' || k === 'arrowright') trade('buy', id, n)
        if (k === 's' || k === 'arrowleft') trade('sell', id, n)
        if (k === 'x') trade('sell', id, state.cargo[id] ?? 0)
        if (k === 'escape' || k === 't') {
          docked.setView('services')
          syncUi()
        }
        return
      }
      if (docked.view === 'outfit') {
        const item = OUTFITTING[Number(k) - 1]
        if (item) doUpgrade(item.id)
        if (k === 'escape' || k === 'o') {
          docked.setView('services')
          syncUi()
        }
        return
      }
      if (k === 'l') doLaunch()
      if (k === 't') {
        docked.setView('market')
        syncUi()
      }
      if (k === 'o') {
        docked.setView('outfit')
        syncUi()
      }
      if (k === 'r') doRefuel()
      if (k === 'h') doRepair()
      if (k === 'a') doAbsolve()
      if (k === 'm' || k === 'tab') {
        e.preventDefault()
        openMap()
      }
      if (k === 'c') openChart(current())
      return
    }

    // in flight
    if (!flight.isAlive()) return
    if (k === 'm' || k === 'tab') {
      e.preventDefault()
      openMap()
    }
    if (k === 'c') openChart(current())
    if (k === 'j') doJump()
    if (k === 'x') {
      const r = flight.toggleCruise()
      if (r === 'spooling') comms.push('CRUISE DRIVE SPOOLING')
      if (r === 'manual') comms.push('CRUISE DISENGAGED')
      if (r === 'cancelled') comms.push('CRUISE CANCELLED')
      if (r === 'blocked')
        comms.push('MASS LOCKED · CRUISE UNAVAILABLE', 'warn')
    }
    if (k === 'k') {
      const r = flight.toggleAutodock()
      const msg = {
        on: ['DOCKING COMPUTER ENGAGED', ''],
        off: ['DOCKING COMPUTER DISENGAGED', 'warn'],
        none: ['NO DOCKING COMPUTER FITTED', 'warn'],
        range: ['DOCKING COMPUTER · MOVE WITHIN CLEARANCE RANGE', 'warn'],
        nostation: ['NO STATION IN THIS SYSTEM', 'warn'],
      }[r]
      if (msg) comms.push(...msg)
    }
    if (k === 'f')
      comms.push(
        flight.toggleAssist() ? 'FLIGHT ASSIST ON' : 'FLIGHT ASSIST OFF',
        'warn',
      )
    if (k === 't') {
      const nav = flight.cycleNav()
      if (nav) comms.push(`NAV TARGET · ${nav.name.toUpperCase()}`)
    }
  })

  flight.enter(state.docked ? 'docked' : 'hyperspace')
  state.docked = flight.isDocked()
  if (state.docked) recordPrices(galaxy, state, current())
  renderBanner()
  flight.start()
  syncUi()

  const here = current()
  comms.push(
    resumed
      ? 'COMMANDER LOG RESTORED'
      : `GALAXY ${galaxy.seed.toUpperCase()} CHARTED · ${galaxy.stats.inhabited} INHABITED SYSTEMS`,
  )
  comms.push(
    `${state.docked ? 'DOCKED AT' : 'HOLDING AT'} ${(state.docked ? flight.space().station.name : displayName(here)).toUpperCase()} · ${regionLabel(here).toUpperCase()}`,
  )

  window.apiru = { galaxy, state, flight, stats: galaxy.stats }
}

boot()
