import '@fontsource/vt323'
import '@fontsource/share-tech-mono'
import './styles/main.css'

import { createGalaxy } from './gen/universe.js'
import { displayName } from './gen/systems.js'
import { randomSeed, forkRng } from './core/rng.js'
import { seedFromUrl } from './core/seed.js'
import { createBus } from './core/events.js'
import { createInput } from './core/input.js'
import { createMusic } from './audio/music.js'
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
import { FACTIONS, isEmpire } from './data/factions.js'
import { COMMODITY } from './data/commodities.js'
import { OUTFITTING, buyUpgrade } from './data/outfitting.js'
import { buy, sell, cargoUsed, recordPrices } from './game/market.js'
import { inspect, buyAbsolution, contrabandFor } from './game/customs.js'
import {
  createSim,
  advanceTo,
  serialiseSim,
  restoreSim,
  TUNING,
} from './sim/simulation.js'
import { applySale } from './sim/influence.js'
import { SOURCES, publish } from './sim/news.js'
import {
  resolveAtDock,
  expireMissions,
  missionContraband,
  failMissions,
  accept,
  abandon,
  boardFor,
} from './game/missions.js'
import { checkLoyalty, hasContact, makeContact } from './game/contacts.js'
import {
  initResistance,
  resistanceDay,
  joinAlliance,
  joinProblem,
  openSafehouse,
  moveVault,
  cellTargets,
  cellProblem,
  formCell,
  launchUprising,
  uprisingProblem,
  hireWingman,
  wingProblem,
  baseSites,
  foundBase,
  deliverToBase,
  isHaven,
  hasVault,
  isBaseSystem,
} from './game/resistance.js'
import {
  initWar,
  warDay,
  battlePlan,
  siegeKill,
  breakSiege,
  throneFalls,
  stormLost,
  startStorm,
  stormProblem,
  fortify,
  fortifyProblem,
  buildFrigate,
  frigateProblem,
  postFrigate,
  recallFrigate,
  onUprising,
  onJoin,
  epilogue,
  capitalOf,
  applyFallen,
} from './game/war.js'
import { PLAYER_HULLS, buyHull, cargoCapacityFor } from './data/hulls.js'
import {
  addHeat,
  addRenown,
  coolHeat,
  isWanted,
  isRuthless,
  conscienceLabel,
  tierIndex,
} from './game/renown.js'
import {
  esc,
  allegianceLine,
  regionLabel,
  formatCredits,
} from './ui/describe.js'

const $ = (id) => document.getElementById(id)

const HINTS = {
  flight:
    'W/S thrust · A/D turn · Q/E strafe · SPACE fire · R target · G jettison · X cruise · F assist · T nav · K dock · Y wing orders · M map · J jump',
  docked:
    'L launch · T market · O outfitting · N news · B jobs · I the rising · V vault · W wait · R refuel · H repair · M map · C chart',
  resistance:
    'J join · S safe house · F cell · 1–5 rising · H wingman · Y orders · P base · D fortify · B build frigate · G post · U recall · X storm a throne · ESC back',
  vault: '↑/↓ select · S store · T take · SHIFT ×10 · ESC back',
  news: '1–3 choose source · ESC back',
  board: '1–7 accept a job · click ABANDON to drop one · ESC back',
  market: '↑/↓ select · B buy · S sell · SHIFT ×10 · X sell all · ESC back',
  outfit: '1–3 buy upgrade · ESC back',
  map: 'DRAG pan · WHEEL zoom · CLICK target · J jump · C chart · L layer · H home · G galaxy · / find · M close',
}

async function boot() {
  // armed now so the very first key press (even on the title screen) starts it
  createMusic()

  // canvas text needs the fonts in memory before the first frame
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
    if (saved.sim?.systems) state.sim = restoreSim(galaxy, saved.sim)
    else startSim(galaxy, state) // a save from before the living galaxy
    if (!saved.missions) rememberOldDeeds(galaxy, state) // a save from before phase 5
    initResistance(state)
    initWar(state)
    applyFallen(galaxy, state)
    state.shipHull ??= 'sparrow'
    state.cargoCapacity = cargoCapacityFor(state)
  } else {
    galaxy = createGalaxy(seedFromUrl() ?? randomSeed())
    state = createState(galaxy)
    initResistance(state)
    initWar(state)
    state.shipHull = 'sparrow'
    startSim(galaxy, state)
    save({ ...state, sim: serialiseSim(galaxy, state.sim) })
  }
  startGame(galaxy, state, choice === 'continue')
}

// Saves from before phase 5 didn't track gratitude, but the markets remember
// where you sold food and medicine. Those worlds remember too.
function rememberOldDeeds(galaxy, state) {
  state.sim.influence ??= {}
  let best = null
  for (const [id, m] of Object.entries(state.markets ?? {})) {
    const given = (m.delta.grain ?? 0) + (m.delta.medicine ?? 0)
    if (given <= 0) continue
    state.sim.influence[id] = (state.sim.influence[id] ?? 0) + given * 0.3
    state.conscience.mercy += 1
    if (!best || given > best.given) best = { id, given }
  }
  if (best && best.given >= 8) {
    const s = galaxy.systems[best.id]
    makeContact(state, galaxy, s, 'doctor', 'remembers your relief run')
  }
}

// A new galaxy doesn't start frozen: run some history first, so there are
// wars brewing, famines under way and news to read on day one
function startSim(galaxy, state) {
  state.sim = createSim(galaxy, forkRng(galaxy.seed, 'sim-init'))
  state.simDay = state.day - TUNING.warmup
  advanceTo(galaxy, state, state.day)
}

function startGame(galaxy, state, resumed) {
  const events = createBus()
  const input = createInput()
  const tooltip = createTooltip()
  const comms = createComms($('comms'))

  let overlay = null // null | 'map' | 'chart'
  let chartReturn = null
  let jumping = false

  // ---------- scenes ----------

  const flight = createFlightScene({
    canvas: $('space'),
    galaxy,
    state,
    input,
    events,
    // what a patrol's scan finds
    battlePlan: (system) => battlePlan(galaxy, state, system),
    judge: (faction) => ({
      wanted: isWanted(state, faction),
      contraband:
        contrabandFor(state, faction).length > 0 ||
        missionContraband(state, faction).length > 0,
      heat: state.heat[faction] ?? 0,
    }),
    // a cargo canister drifted into the scoop
    scoop: (c) => {
      if (cargoUsed(state) + c.qty > state.cargoCapacity) {
        holdFullWarning()
        return false
      }
      state.cargo[c.id] = (state.cargo[c.id] ?? 0) + c.qty
      comms.push(`SCOOPED ${c.qty}T ${COMMODITY[c.id].name.toUpperCase()}`)
      return true
    },
  })

  let holdFullAt = 0
  function holdFullWarning() {
    if (performance.now() - holdFullAt < 4000) return
    holdFullAt = performance.now()
    comms.push('CARGO HOLD FULL · CANNOT SCOOP', 'warn')
  }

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

  // ---------- panels ----------

  const status = createStatusPanel($('status'), { onSearch: search })
  const target = createTargetPanel($('target'), {
    onJump: () => doJump(),
    onChart: () => openChart(map.getSelected() ?? current()),
    onClose: closeMap,
  })
  const hud = createFlightHud($('flight-hud'), $('banner'), $('alert'))
  const docked = createDockedPanel($('docked'), {
    launch: doLaunch,
    refuel: doRefuel,
    repair: doRepair,
    map: openMap,
    chart: () => openChart(current()),
    absolve: doAbsolve,
    join: () => doJoin(),
    safehouse: () => doSafehouse(),
    cell: (id) => doCell(id),
    rise: (id) => doRise(id),
    hire: () => doHire(),
    dismiss: (id) => doDismiss(id),
    order: () => cycleWingOrder(),
    base: (id) => doBase(id),
    store: (id, n) => doVault(id, n, 'store'),
    fortify: () => doFortify(),
    frigate: () => doFrigate(),
    post: () => doPost(),
    recall: () => doRecall(),
    storm: (id) => doStorm(id),
    hull: (id) => doHull(id),
    take: (id, n) => doVault(id, n, 'take'),
    wait: () => doWait(1),
    buy: (id, n) => trade('buy', id, n),
    sell: (id, n) => trade('sell', id, n),
    upgrade: (id) => doUpgrade(id),
    accept: (id) => takeJob(id),
    abandon: (id) => dropJob(id),
  })

  const current = () => galaxy.systems[state.location]

  const persist = () => save({ ...state, sim: serialiseSim(galaxy, state.sim) })

  // Bring the galaxy up to today. Returns the fresh news.
  function runSim() {
    const days = state.day - state.simDay
    state.sim.apiruRuthless = isRuthless(state)
    let warChanged = false
    const { news, territoryChanged } = advanceTo(
      galaxy,
      state,
      state.day,
      (day) => {
        for (const line of resistanceDay(galaxy, state, day))
          comms.push(line.text, line.kind)
        const war = warDay(galaxy, state, day)
        for (const line of war.lines) comms.push(line.text, line.kind)
        warChanged ||= war.territory
      },
    )
    if (flight.isDocked?.()) flight.rebattle()
    if (territoryChanged || warChanged) {
      map.rebuildTerritory()
      map.refresh()
    }
    coolHeat(state, days)
    for (const m of expireMissions(state))
      comms.push(`JOB FAILED · ${m.title.toUpperCase()} · OUT OF TIME`, 'warn')
    return news
  }

  function takeJob(id) {
    const offer = boardFor(galaxy, state, current()).find((o) => o.id === id)
    if (!offer) return
    const problem = accept(state, offer)
    if (problem) return comms.push(problem, 'warn')
    comms.push(`JOB ACCEPTED · ${offer.title.toUpperCase()}`)
    map.refresh()
    persist()
    syncUi()
  }

  function dropJob(id) {
    const m = abandon(state, id)
    if (!m) return
    comms.push(`JOB ABANDONED · ${m.title.toUpperCase()}`, 'warn')
    persist()
    syncUi()
  }

  // big operations make the news, and so does your growing name
  const NEWSWORTHY = {
    barracks: 'barracks',
    reactor: 'reactor',
    falseflag: 'falseflag',
    blight: 'blight',
    strike: 'strike',
    extraction: 'prisonbreak',
  }

  function reportJob(n, m, system) {
    const named = tierIndex(state.renown) >= 2
    const type = NEWSWORTHY[m.type]
    // a prison break is news when it happens, not when the prisoner lands
    if (type && (m.type !== 'extraction' || n.pickup)) {
      const where = system
      publish(
        state.sim,
        state.day,
        type,
        {
          id: where.id,
          name: where.name,
          owner: where.owner,
          named,
          framed: where.owner === 'ashkur' ? 'nekhet' : 'ashkur',
        },
        3,
      )
    }
    if (n.newTier) {
      publish(state.sim, state.day, 'renown', { tier: n.newTier }, 3)
      comms.push(
        `THE MARCH KNOWS YOUR NAME · ${n.newTier.toUpperCase()}`,
        'warn',
      )
    }
  }

  // the most important fresh stories from the local source, into the comms log
  function headlines(news, max = 2) {
    const here = current()
    const source = here.owner
    const near = (n) => {
      if (n.systemId === null) return true
      const s = galaxy.systems[n.systemId]
      return Math.hypot(s.x - here.x, s.y - here.y) < 25
    }
    news
      .filter((n) => n.source === source && (n.importance >= 2 || near(n)))
      .sort((a, b) => b.importance - a.importance)
      .slice(0, max)
      .forEach((n) =>
        comms.push(
          `[${SOURCES[n.source].short}] ${n.text}`,
          n.importance >= 3 ? 'warn' : '',
        ),
      )
  }

  function doWait(days = 1) {
    if (!flight.isDocked()) return
    state.day += days
    const news = runSim()
    recordPrices(galaxy, state, current())
    persist()
    comms.push(days === 1 ? 'A DAY PASSES' : `${days} DAYS PASS`)
    headlines(news)
    syncUi()
  }

  function syncUi() {
    const isDocked = flight.isDocked()
    const free = overlay === null
    $('banner').hidden = !(free && !isDocked)
    $('flight-hud').hidden = !(free && !isDocked)
    $('alert').hidden = !(free && !isDocked)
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
    status.render(state, galaxy, map.layer)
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
      welcome: flight.space().station?.hidden
        ? 'The Hollow. Lights low, voices lower. Welcome back.'
        : welcomeLine(system, state.day),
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

  // ---------- flight events ----------

  events.on('hud', (info) => {
    if (overlay !== null || info.docked) return
    info.cargoUsed = cargoUsed(state)
    info.contraband = contrabandFor(state, current().owner).length > 0
    const owner = current().owner
    info.wanted =
      isEmpire(owner) && isWanted(state, owner)
        ? FACTIONS[owner].short.toUpperCase()
        : null
    hud.render(info, state)
  })
  events.on('clearance', (st) =>
    comms.push(`DOCKING CLEARANCE GRANTED · ${st.name.toUpperCase()}`),
  )
  events.on('impact', (dmg) => comms.push(`COLLISION · HULL −${dmg}%`, 'warn'))

  // ---------- combat ----------

  const HAILS = {
    ashkur: {
      intercept:
        'VESSEL. HOLD POSITION FOR INSPECTION. NON-COMPLIANCE IS RECORDED.',
      clear: 'INSPECTION COMPLETE. PROCEED. YOU ARE BEING WATCHED.',
      demand: 'CONTRABAND DETECTED. JETTISON YOUR CARGO [G] OR BE DESTROYED.',
      complied: 'CARGO RECOVERED. THE OFFENCE IS RECORDED.',
      refused: 'NON-COMPLIANCE CONFIRMED. WEAPONS FREE.',
      fled: 'FLIGHT FROM INSPECTION IS AN ADMISSION OF GUILT. WEAPONS FREE.',
      wanted: 'ʿAPIRU VESSEL IDENTIFIED. WEAPONS FREE.',
      attacked: 'HOSTILE ACTION AGAINST THE HEGEMONY. WEAPONS FREE.',
    },
    nekhet: {
      intercept: 'BE STILL, TRAVELLER, WHILE WE WEIGH YOUR CARGO.',
      clear: 'YOU ARE WEIGHED AND FOUND TRUE. GO IN PEACE.',
      demand: 'HERESY IN YOUR HOLD. CAST IT OUT [G], OR BE CAST OUT.',
      complied: 'YOUR SIN IS CAST INTO THE VOID. PRAY IT IS ENOUGH.',
      refused: 'THE WEIGHERS HAVE JUDGED YOU.',
      fled: 'ONLY THE GUILTY RUN FROM THE SCALES.',
      wanted: 'HERETIC. YOUR NAME IS WRITTEN. YOUR JUDGEMENT IS NOW.',
      attacked: 'YOU RAISE YOUR HAND AGAINST THE THRONE. BURN.',
    },
    independent: {
      pirate: 'NICE SHIP. DUMP YOUR CARGO [G] AND YOU MIGHT KEEP IT.',
      refused: 'HAVE IT YOUR WAY.',
      attacked: 'YOU PICKED THE WRONG SHIP.',
      wanted: 'YOU PICKED THE WRONG SHIP.',
      fled: 'YOU PICKED THE WRONG SHIP.',
    },
  }

  events.on('hail', ({ ship, kind }) => {
    const voice =
      HAILS[ship.role === 'pirate' ? 'independent' : ship.faction] ??
      HAILS.independent
    const line = voice[kind]
    if (!line) return
    const bad = [
      'demand',
      'refused',
      'fled',
      'wanted',
      'attacked',
      'pirate',
    ].includes(kind)
    comms.push(`[${ship.name.toUpperCase()}] ${line}`, bad ? 'crit' : '')
  })

  events.on('scan:fled', (ship) => addHeat(state, ship.faction, 10))
  events.on('overheat', () => comms.push('LASER OVERHEATED · COOLING', 'warn'))

  // first shot at someone who wasn't already fighting you
  events.on('assault', (ship) => {
    if (ship.faction !== 'independent')
      addHeat(state, ship.faction, ship.role === 'patrol' ? 10 : 8)
  })

  // ---------- battles ----------

  function battleKill(ship, byPlayer) {
    if (ship.flagship) {
      comms.push(
        `${ship.name.toUpperCase()} IS BREAKING UP · THE FLAGSHIP IS DOWN`,
        'warn',
      )
      return
    }
    if (ship.tag && !ship.tag.startsWith('storm')) siegeKill(state, ship.tag)
    comms.push(
      `${ship.name.toUpperCase()} DOWN${byPlayer ? '' : ' · ALLIED KILL'}`,
    )
    if (byPlayer) addRenown(state, 1)
  }

  events.on('battleWave', ({ plan, wave }) => {
    if (wave === 0)
      comms.push(
        plan.kind === 'storm'
          ? `${plan.label} · ${plan.allies.length} FRIGATES WITH YOU · BREAK THE DEFENCE FLEET`
          : `${plan.label} · DRIVE THEM OFF`,
        'crit',
      )
    else comms.push(`WAVE ${wave + 1} OF ${plan.waves.length} INBOUND`, 'crit')
  })

  events.on('flagship', (name) =>
    comms.push(`${name.toUpperCase()} HAS ENTERED THE BATTLE`, 'crit'),
  )

  events.on('allyLost', (ship) => {
    comms.push(`${ship.name.toUpperCase()} LOST`, 'warn')
  })

  events.on('battleWon', ({ plan, survivors }) => {
    if (plan.kind === 'siege') {
      for (const line of breakSiege(galaxy, state, plan.id))
        comms.push(line.text, line.kind)
    } else {
      const capital = throneFalls(galaxy, state, survivors)
      if (capital) {
        comms.push(
          `THE ${FACTIONS[plan.empire].name.toUpperCase()} HAS FALLEN · ${capital.name.toUpperCase()} IS FREE`,
          'warn',
        )
        renderBanner()
      }
    }
    map.rebuildTerritory()
    map.refresh()
    persist()
    if (state.war.ended && !state.war.endingSeen) setTimeout(showEnding, 2500)
  })

  // ---------- the end ----------

  function showEnding() {
    const ep = epilogue(state)
    const r = state.war.record
    const free = galaxy.systems.filter((s) => s.owner === 'apiru').length
    const el = $('ending')
    el.innerHTML = `
      <div class="ending-box">
        <div class="ending-kicker">BOTH THRONES HAVE FALLEN</div>
        <div class="ending-title">${ep.title}</div>
        ${ep.text.map((p) => `<p>${p}</p>`).join('')}
        <div class="ending-stats">
          <div><span>DAYS</span>${state.day}</div>
          <div><span>FREE WORLDS</span>${free}</div>
          <div><span>LIBERATED</span>${r.liberated}</div>
          <div><span>SIEGES BROKEN</span>${r.repelled}</div>
          <div><span>FLAGSHIPS SUNK</span>${r.flagships}</div>
          <div><span>CONSCIENCE</span>${conscienceLabel(state)}</div>
        </div>
        <div class="ending-foot">No masters. · [ENTER] keep flying</div>
      </div>`
    el.hidden = false
    overlay = 'ending'
    state.war.endingSeen = true
    persist()
  }

  function closeEnding() {
    $('ending').hidden = true
    overlay = null
    syncUi()
  }

  events.on('wingLost', (w) => {
    state.resistance.wingmen = state.resistance.wingmen.filter(
      (x) => x.id !== w.id,
    )
    comms.push(`${w.name.toUpperCase()} IS DOWN · WE LOST THEM`, 'crit')
    persist()
  })

  events.on('beacon', () => {
    const msg = deliverToBase(state)
    if (!msg) return
    comms.push(msg, state.resistance.base.built ? '' : 'warn')
    if (state.resistance.base.built) {
      flight.rebuild()
      addRenown(state, 3)
    }
    persist()
  })

  events.on('kill', ({ ship, byPlayer, byWing }) => {
    if (ship.battle === 'enemy') return battleKill(ship, byPlayer)
    if (byWing && !byPlayer)
      comms.push(
        `${byWing.name.toUpperCase()}: SPLASH ONE · ${ship.name.toUpperCase()}`,
      )
    if (!byPlayer && !byWing) return
    const here = current()
    if (ship.role === 'pirate') {
      const bounty = 60 + Math.round(Math.random() * 120)
      state.credits += bounty
      addRenown(state, 1)
      comms.push(
        `${ship.name.toUpperCase()} DESTROYED · BOUNTY ${formatCredits(bounty)}`,
      )
    } else if (ship.role === 'patrol' && ship.faction !== 'independent') {
      addHeat(state, ship.faction, 30)
      const tier = addRenown(state, 2)
      comms.push(
        `${ship.name.toUpperCase()} DESTROYED · ${FACTIONS[ship.faction].short.toUpperCase()} HEAT +30`,
        'crit',
      )
      publish(
        state.sim,
        state.day,
        'patrolKilled',
        {
          id: here.id,
          name: displayName(here),
          owner: ship.faction,
          named: tierIndex(state.renown) >= 2,
        },
        3,
      )
      if (tier) publish(state.sim, state.day, 'renown', { tier }, 3)
    } else {
      // traders and militia: no glory in that
      state.conscience.cruelty += 1
      addRenown(state, -1)
      if (ship.faction !== 'independent') addHeat(state, ship.faction, 20)
      comms.push(
        `${ship.name.toUpperCase()} DESTROYED · THE MARCH WILL HEAR OF THIS`,
        'crit',
      )
    }
    persist()
  })

  // G: throw cargo out. For raiders, half the hold; for a patrol, the contraband.
  function doJettison() {
    const here = current()
    let items = []
    if (
      flight.demandActive() &&
      !contrabandFor(state, here.owner).length &&
      !missionContraband(state, here.owner).length
    ) {
      // raiders: give them the biggest half of the hold
      const stacks = Object.entries(state.cargo).sort((a, b) => b[1] - a[1])
      let toDump = Math.ceil(
        Object.values(state.cargo).reduce((a, b) => a + b, 0) / 2,
      )
      for (const [id, qty] of stacks) {
        if (toDump <= 0) break
        const n = Math.min(qty, toDump)
        items.push({ id, qty: n })
        toDump -= n
      }
    } else {
      items = contrabandFor(state, here.owner).map(({ id, qty }) => ({
        id,
        qty,
      }))
      const jobs = missionContraband(state, here.owner)
      if (jobs.length) {
        failMissions(
          state,
          jobs.map((m) => m.id),
        )
        for (const m of jobs)
          comms.push(
            `JOB FAILED · ${m.title.toUpperCase()} · CARGO DUMPED`,
            'warn',
          )
      }
    }
    for (const { id, qty } of items) {
      state.cargo[id] -= qty
      if (state.cargo[id] <= 0) delete state.cargo[id]
    }
    if (!items.length && !flight.demandActive())
      return comms.push('NOTHING TO JETTISON', 'warn')
    flight.jettison(items)
    comms.push(
      `JETTISONED ${items.reduce((a, b) => a + b.qty, 0)}T OF CARGO`,
      'warn',
    )
    persist()
  }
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

    // customs (a friendly dockmaster loses the paperwork)
    const dockmaster = hasContact(state, system.id, 'dockmaster')
    const result = inspect(state, system, { dockmaster })
    if (result) {
      docked.addNotice(result)
      comms.push(
        `CUSTOMS SEIZED ${result.contraband.map((c) => c.name.toUpperCase()).join(', ')} · FINE ${formatCredits(result.fine)}`,
        'crit',
      )
      for (const m of result.failedJobs ?? [])
        comms.push(`JOB FAILED · ${m.title.toUpperCase()}`, 'crit')
    }

    // wanted: they know your face here
    if (
      isEmpire(system.owner) &&
      isWanted(state, system.owner) &&
      Math.random() < 0.5
    ) {
      const fine = Math.round(200 + state.heat[system.owner] * 5)
      const paid = Math.min(fine, state.credits)
      state.credits -= paid
      addHeat(state, system.owner, -30)
      state.offences[system.owner] += 1
      docked.addNotice({ wanted: true, faction: system.owner, paid })
      comms.push(
        `IDENTIFIED BY ${FACTIONS[system.owner].short.toUpperCase()} SECURITY · FINED`,
        'crit',
      )
    }

    // jobs ending here
    const active = [...state.missions.active]
    for (const n of resolveAtDock(galaxy, state, system)) {
      docked.addNotice({ job: true, ...n })
      const m = active.find((x) => x.title === n.title)
      if (n.ok) {
        comms.push(`JOB DONE · ${n.title.toUpperCase()}`)
        if (m) reportJob(n, m, system)
      } else if (n.ok === false)
        comms.push(`JOB FAILED · ${n.title.toUpperCase()}`, 'crit')
    }
    for (const { contact, words } of checkLoyalty(state)) {
      docked.addNotice({ left: contact, words })
      comms.push(`${contact.name.toUpperCase()} HAS LEFT YOUR NETWORK`, 'crit')
    }
    map.refresh()

    // your wing patches up in the hangar
    for (const w of state.resistance.wingmen) w.hull = 100

    if (system.inhabited) recordPrices(galaxy, state, system)
    persist()
    syncUi()
  })

  events.on('destroyed', (reason) => {
    comms.push(`${reason} · SHIP LOST`, 'crit')
    if (state.war.storm && current().capital === state.war.storm.empire) {
      stormLost(state, 0)
      comms.push(
        'THE ASSAULT ON THE THRONE HAS FAILED · THE FRIGATES ARE LOST',
        'crit',
      )
    }
    setTimeout(() => {
      respawn(state)
      docked.reset()
      flight.enter('docked')
      map.refresh()
      map.setSelected(null)
      persist()
      comms.push(
        `INSURERS REBUILT YOUR SHIP · ${formatCredits(INSURANCE_FEE)} DEDUCTED`,
        'warn',
      )
      syncUi()
    }, 3200)
  })

  // ---------- actions ----------

  // ---------- the rising ----------

  function afterRising(msg, kind = '') {
    if (msg) comms.push(msg, kind)
    map.rebuildTerritory()
    map.refresh()
    persist()
    syncUi()
  }

  function doJoin() {
    const s = current()
    const problem = joinProblem(state, s)
    if (problem) return comms.push(problem.toUpperCase(), 'warn')
    joinAlliance(state, s)
    onJoin(state)
    addRenown(state, 5)
    renderBanner()
    afterRising(
      `${s.name.toUpperCase()} JOINS THE ʿAPIRU ALLIANCE · A FREE WORLD`,
    )
  }

  function doSafehouse() {
    if (!openSafehouse(state, current()))
      return comms.push('CANNOT OPEN A SAFE HOUSE HERE', 'warn')
    afterRising('SAFE HOUSE OPENED · VAULT AVAILABLE')
  }

  function doCell(id) {
    const here = current()
    if (!isHaven(state, here)) return
    const t = id ? galaxy.systems[id] : cellTargets(galaxy, state, here)[0]
    if (!t) return comms.push('NO WORLDS IN REACH FOR A CELL', 'warn')
    const problem = cellProblem(state)
    if (problem) return comms.push(problem.toUpperCase(), 'warn')
    formCell(state, t)
    afterRising(
      `CELL PLANTED ON ${t.name.toUpperCase()} · THEY WILL STIR THINGS UP`,
    )
  }

  function doRise(id) {
    if (!isHaven(state, current())) return
    const cell = state.resistance.cells.find((c) => c.id === id)
    if (!cell) return
    const problem = uprisingProblem(state, cell, galaxy)
    if (problem) return comms.push(problem.toUpperCase(), 'warn')
    const s = galaxy.systems[cell.systemId]
    launchUprising(galaxy, state, cell)
    onUprising(state, s.owner)
    addRenown(state, 4)
    afterRising(
      `${s.name.toUpperCase()} RISES · THE ʿAPIRU ARE WITH THEM`,
      'warn',
    )
  }

  function doHire() {
    const problem = wingProblem(state, current())
    if (problem) return comms.push(problem.toUpperCase(), 'warn')
    const w = hireWingman(galaxy, state, current())
    afterRising(`${w.name.toUpperCase()} JOINS YOUR WING`)
  }

  function doDismiss(id) {
    const w = state.resistance.wingmen.find((x) => x.id === id)
    if (!w) return
    state.resistance.wingmen = state.resistance.wingmen.filter((x) => x !== w)
    afterRising(`${w.name.toUpperCase()} STOOD DOWN`)
  }

  const ORDER_CYCLE = ['escort', 'engage', 'hold']
  const ORDER_LINES = {
    escort: 'WING · ESCORT · STAYING ON YOUR WING',
    engage: 'WING · ENGAGE · GOING FOR YOUR TARGET',
    hold: 'WING · HOLD · HOLDING POSITION',
  }
  function cycleWingOrder() {
    const r = state.resistance
    if (!r.wingmen.length) return comms.push('YOU HAVE NO WING', 'warn')
    r.wingOrder = ORDER_CYCLE[(ORDER_CYCLE.indexOf(r.wingOrder) + 1) % 3]
    comms.push(ORDER_LINES[r.wingOrder])
    persist()
    if (flight.isDocked()) syncUi()
  }

  function doBase(id) {
    const here = current()
    if (!isHaven(state, here)) return
    const site = id ? galaxy.systems[id] : baseSites(galaxy, state, here)[0]
    if (!site) return comms.push('NO SITES IN REACH', 'warn')
    if (!foundBase(state, site))
      return comms.push('CANNOT SURVEY A BASE NOW', 'warn')
    afterRising(
      `BASE SITE CHOSEN · ${(site.name ?? site.designation).toUpperCase()} · CONSTRUCTION BEACON PLACED`,
    )
  }

  // ---------- the war ----------

  function doFortify() {
    const s = current()
    const problem = fortifyProblem(state, s)
    if (problem) return comms.push(problem.toUpperCase(), 'warn')
    fortify(state, s)
    afterRising(
      `${s.name.toUpperCase()} FORTIFIED · DEFENCE ${state.war.defence[s.id]}`,
    )
  }

  function doFrigate() {
    const atBase = isBaseSystem(state, current())
    const problem = frigateProblem(state, atBase)
    if (problem) return comms.push(problem.toUpperCase(), 'warn')
    buildFrigate(state, atBase)
    afterRising(
      `FRIGATE LAUNCHED FROM THE HOLLOW · ${state.war.fleet.reserve} IN RESERVE`,
    )
  }

  function doPost() {
    const s = current()
    if (!postFrigate(state, s))
      return comms.push('NO FRIGATE IN RESERVE TO POST HERE', 'warn')
    afterRising(`FRIGATE POSTED TO ${s.name.toUpperCase()}`)
  }

  function doRecall() {
    const s = current()
    if (!recallFrigate(state, s))
      return comms.push('NO FRIGATES POSTED HERE', 'warn')
    afterRising('FRIGATE RECALLED TO THE RESERVE')
  }

  function doStorm(empire) {
    if (!isHaven(state, current())) return
    empire ??= ['ashkur', 'nekhet'].find((e) => !stormProblem(state, e))
    if (!empire) {
      const reason =
        stormProblem(state, 'ashkur') ?? stormProblem(state, 'nekhet')
      return comms.push(
        (reason ?? 'NO THRONE CAN BE STORMED').toUpperCase(),
        'warn',
      )
    }
    const problem = stormProblem(state, empire)
    if (problem) return comms.push(problem.toUpperCase(), 'warn')
    startStorm(state, empire)
    const cap = capitalOf(galaxy, empire)
    map.setSelected(cap)
    afterRising(
      `THE FLEET SAILS FOR ${cap.name.toUpperCase()} · JUMP THERE AND LEAD THE ASSAULT`,
      'warn',
    )
  }

  function doHull(id) {
    const hull = PLAYER_HULLS[id]
    if (!hull || !buyHull(state, current(), hull, cargoUsed(state))) return
    comms.push(`NEW SHIP · THE ${hull.name.toUpperCase()} IS YOURS`)
    flight.enter('docked')
    persist()
    syncUi()
  }

  function doVault(id, n, dir) {
    if (!id || !hasVault(state, current())) return
    const space = state.cargoCapacity - cargoUsed(state)
    const moved = moveVault(state, id, n, dir, space)
    if (!moved) return
    comms.push(
      `${dir === 'store' ? 'STASHED' : 'TOOK'} ${moved}T ${COMMODITY[id].name.toUpperCase()}`,
    )
    persist()
    syncUi()
  }

  function doLaunch() {
    if (!flight.isDocked()) return
    flight.launch()
    docked.reset()
    state.docked = false
    persist()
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
    if (side === 'sell') {
      const effect = applySale(system, id, qty, state.sim)
      if (effect) comms.push(effect, 'warn')
    }
    recordPrices(galaxy, state, system)
    persist()
    syncUi()
  }

  function doUpgrade(id) {
    const item = OUTFITTING.find((o) => o.id === id)
    if (!item || !buyUpgrade(state, current(), item)) return
    comms.push(`INSTALLED ${item.name.toUpperCase()}`)
    map.refresh()
    persist()
    syncUi()
  }

  function doAbsolve() {
    if (current().owner !== 'nekhet') return
    if (buyAbsolution(state)) {
      comms.push('ABSOLUTION GRANTED · YOUR SINS ARE WEIGHED AND FORGIVEN')
      persist()
      syncUi()
    }
  }

  function doRefuel() {
    if (!flight.isDocked()) return
    const amount = refuel(state)
    if (amount > 0.01) {
      comms.push(`REFUELLED ${amount.toFixed(1)} LY`)
      map.refresh()
      persist()
      syncUi()
    }
  }

  function doRepair() {
    if (!flight.isDocked()) return
    const amount = repair(state)
    if (amount > 0.01) {
      comms.push(`HULL REPAIRED ${Math.round(amount)}%`)
      persist()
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

  let jumpNews = []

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
    const storm = state.war.storm
    if (storm && current().capital === storm.empire && flight.battleActive()) {
      const survivors = flight
        .debug()
        .traffic.battleShips('ally')
        .filter((s) => s.shape === 'frigate').length
      stormLost(state, survivors)
      comms.push(
        `ASSAULT ABANDONED · ${survivors} FRIGATES WITHDRAW WITH YOU`,
        'warn',
      )
    }

    jumping = true
    if (overlay === 'map') map.stop()
    overlay = null
    flight.stop()
    tooltip.hide()
    for (const id of [
      'banner',
      'flight-hud',
      'alert',
      'status',
      'target',
      'hint',
    ])
      $(id).hidden = true
    $('map').classList.remove('open')

    await playHyperspace($('fx'), {
      onFlash() {
        const d = jump(galaxy, state, t)
        jumpNews = runSim()
        map.setSelected(null)
        map.refresh()
        flight.enter('hyperspace')
        flight.start()
        persist()
        comms.push(`JUMP COMPLETE · ${d.toFixed(1)} LY`)
      },
    })
    renderBanner()
    syncUi()
    arrivalMessage(t)
    headlines(jumpNews)
    jumping = false
  }

  function arrivalMessage(s) {
    const f = FACTIONS[s.owner]
    if (!s.inhabited)
      return comms.push(`${s.designation}: NO SETTLEMENT · NO STATION`, 'warn')
    if (s.capital)
      comms.push(`THRONE WORLD OF THE ${f.name.toUpperCase()}`, 'warn')
    else if (s.owner === 'apiru')
      comms.push(
        `${s.name.toUpperCase()} · A FREE WORLD OF THE ʿAPIRU · WELCOME HOME`,
      )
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

  // ---------- keys ----------

  window.addEventListener('keydown', (e) => {
    if (jumping || e.repeat) return
    if (e.target.tagName === 'INPUT') {
      if (e.key === 'Escape') e.target.blur()
      return
    }
    const k = e.key.toLowerCase()

    if (overlay === 'ending') {
      if (k === 'enter' || k === 'escape' || k === ' ') closeEnding()
      return
    }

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
      if (k === 'l') {
        map.cycleLayer()
        renderMapPanels()
      }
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
      if (docked.view === 'board') {
        const offer = boardFor(galaxy, state, current())[Number(k) - 1]
        if (offer) takeJob(offer.id)
        if (k === 'escape' || k === 'b') {
          docked.setView('services')
          syncUi()
        }
        return
      }
      if (docked.view === 'news') {
        const src = Object.keys(SOURCES)[Number(k) - 1]
        if (src) docked.setSource(src)
        if (k === 'escape' || k === 'n') {
          docked.setView('services')
          syncUi()
        }
        return
      }
      if (docked.view === 'resistance') {
        const r = state.resistance
        if (k === 'j') doJoin()
        if (k === 's') doSafehouse()
        if (k === 'f') doCell()
        if (k === 'h') doHire()
        if (k === 'y') cycleWingOrder()
        if (k === 'p') doBase()
        if (k === 'd') doFortify()
        if (k === 'b') doFrigate()
        if (k === 'g') doPost()
        if (k === 'u') doRecall()
        if (k === 'x') doStorm()
        const cell = r.cells[Number(k) - 1]
        if (cell) doRise(cell.id)
        if (k === 'escape' || k === 'i') {
          docked.setView('services')
          syncUi()
        }
        return
      }
      if (docked.view === 'vault') {
        const id = docked.selectedId()
        const n = e.shiftKey ? 10 : 1
        if (k === 'arrowup') docked.move(-1)
        if (k === 'arrowdown') docked.move(1)
        if (k === 's' || k === 'arrowright') doVault(id, n, 'store')
        if (k === 't' || k === 'arrowleft') doVault(id, n, 'take')
        if (k === 'escape' || k === 'v') {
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
      const market = current().inhabited
      if (k === 'i') {
        docked.setView('resistance')
        syncUi()
      }
      if (k === 'v' && hasVault(state, current())) {
        docked.setView('vault')
        syncUi()
      }
      if (!market && 'tob'.includes(k)) return
      if (k === 't') {
        docked.setView('market')
        syncUi()
      }
      if (k === 'o') {
        docked.setView('outfit')
        syncUi()
      }
      if (k === 'n') {
        docked.setView('news')
        syncUi()
      }
      if (k === 'b') {
        docked.setView('board')
        syncUi()
      }
      if (k === 'w') doWait(e.shiftKey ? 5 : 1)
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
    if (k === 'r') {
      const t = flight.cycleTarget()
      comms.push(
        t ? `TARGET LOCKED · ${t.name.toUpperCase()}` : 'NO SHIPS IN RANGE',
      )
    }
    if (k === 'g') doJettison()
    if (k === 'y') cycleWingOrder()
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

  // ---------- go ----------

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

  // console handle for poking around during development
  window.apiru = { galaxy, state, flight, stats: galaxy.stats }
}

boot()
