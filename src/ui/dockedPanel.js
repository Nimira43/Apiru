import { esc, formatCredits, allegianceLine, bar } from './describe.js'
import { typeInto } from './terminal.js'
import { refuelCost, repairCost } from '../game/state.js'
import { getMarket, cargoUsed } from '../game/market.js'
import { absolutionCost } from '../game/customs.js'
import { OUTFITTING, canBuyUpgrade } from '../data/outfitting.js'
import { FACTIONS } from '../data/factions.js'
import { SOURCES } from '../sim/news.js'
import { boardFor, MAX_ACTIVE } from '../game/missions.js'
import { contactsAt, greeting, roleLabel } from '../game/contacts.js'
import { tierName, conscienceLabel, isWanted } from '../game/renown.js'
import { isFriendly } from '../game/market.js'
import { COMMODITY } from '../data/commodities.js'
import {
  RESISTANCE,
  joinProblem,
  isHaven,
  hasVault,
  vaultUsed,
  cellTargets,
  cellProblem,
  uprisingProblem,
  wingProblem,
  baseSites,
  baseStage,
  allianceWorlds,
} from '../game/resistance.js'

import {
  WAR,
  fortifyProblem,
  frigateProblem,
  stormProblem,
  wrathLevel,
  WRATH_LABELS,
  isFallen,
  defenceOf,
  fleetSize,
  capitalOf,
} from '../game/war.js'
import {
  PLAYER_HULLS,
  hullProblem,
  tradeIn,
  playerHull,
} from '../data/hulls.js'
import { isBaseSystem } from '../game/resistance.js'

const WING_ORDERS = {
  escort: 'ESCORT · DEFEND YOU',
  engage: 'ENGAGE · ATTACK YOUR TARGET',
  hold: 'HOLD · STAY PUT',
}

const row = (k, v, cls = '') =>
  `<div class="row"><span class="k">${k}</span><span class="v ${cls}">${v}</span></div>`

// Station services, market and outfitting, shown while docked
export function createDockedPanel(root, actions) {
  let view = 'services' // 'services' | 'market' | 'outfit' | 'news' | 'board'
  let source = null // news source being read
  let selected = 0
  let lastWelcome = ''
  let notices = [] // customs and job results, shown once on arrival
  let ctx = null // last render arguments, so views can re-render themselves

  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]')
    if (!el) return
    const { act, id } = el.dataset
    if (act === 'view') return setView(el.dataset.view)
    if (act === 'source') {
      source = el.dataset.source
      return render()
    }
    if (act === 'select') {
      selected = +el.dataset.i
      return render()
    }
    actions[act]?.(id, e.shiftKey ? 10 : 1)
  })

  function setView(v) {
    view = v
    selected = 0
    render()
  }

  // ---------- views ----------

  function services({ station, system, state, galaxy, welcome }) {
    const fuelCost = refuelCost(state)
    const hullCost = repairCost(state)
    const needFuel = state.fuel < state.maxFuel - 0.05
    const needHull = state.hull < 99.5
    const absolution = system.owner === 'nekhet' ? absolutionCost(state) : 0
    const market = system.inhabited ? getMarket(galaxy, state, system) : null
    const r = state.resistance
    const haven = isHaven(state, system)
    const canJoin = !joinProblem(state, system)

    return `
      <div class="p-head">DOCKED</div>
      <div class="p-title">${esc(station.name)}</div>
      <div class="p-sub">${station.hidden ? '<span class="apiru">■ The ʿApiru Alliance · hidden base</span>' : `${allegianceLine(system)} · ${esc(system.government)}`}</div>
      ${
        system.owner === 'apiru'
          ? '<div class="friendly">FREE WORLD OF THE ʿAPIRU ALLIANCE · YOU ARE HOME</div>'
          : station.hidden
            ? '<div class="friendly">THE HOLLOW · THE ʿAPIRU HIDDEN BASE</div>'
            : isFriendly(state, system)
              ? `<div class="friendly">ʿAPIRU-FRIENDLY WORLD · YOU ARE AMONG FRIENDS${canJoin ? ' · <span class="bright">READY TO JOIN THE ALLIANCE</span>' : ''}</div>`
              : ''
      }
      ${notices.length ? notices.map(noticeHtml).join('') : '<div class="welcome" data-welcome></div>'}
      ${contactsHtml(state, system)}
      <div class="rows">
        ${row('CREDITS', formatCredits(state.credits))}
        ${row('CARGO', `${cargoUsed(state)} / ${state.cargoCapacity} t`)}
        ${row('FUEL', `<span class="bar">${bar(state.fuel / state.maxFuel)}</span> ${state.fuel.toFixed(1)} LY`)}
        ${row('HULL', `<span class="bar">${bar(state.hull / 100)}</span> ${Math.round(state.hull)}%`)}
        ${recordRows(state)}
        ${row('RENOWN', `${tierName(state.renown).toUpperCase()} · ${Math.round(state.renown)}`, 'bright')}
        ${heatRows(state)}
      </div>
      <div class="p-controls col">
        <button data-act="launch">[L] LAUNCH</button>
        ${
          market
            ? `<button data-act="view" data-view="market">[T] MARKET${market.black ? ' · <span class="warn">BLACK MARKET</span>' : ''}</button>
        <button data-act="view" data-view="outfit">[O] OUTFITTING</button>`
            : ''
        }
        <button data-act="view" data-view="news">[N] NEWS</button>
        ${market ? `<button data-act="view" data-view="board">[B] JOBS BOARD${state.missions.active.length ? ` · ${state.missions.active.length} ACTIVE` : ''}</button>` : ''}
        <button data-act="view" data-view="resistance" class="${haven || canJoin ? 'apiru' : ''}">[I] THE RISING${r.followers >= 1 ? ` · ${Math.floor(r.followers)} FOLLOWERS` : ''}</button>
        ${hasVault(state, system) ? `<button data-act="view" data-view="vault" class="apiru">[V] VAULT · ${vaultUsed(state)}/${RESISTANCE.vaultCapacity} t</button>` : ''}
        <button data-act="refuel" ${needFuel && fuelCost > 0.05 ? '' : 'disabled'}>[R] REFUEL${needFuel ? ` · ${formatCredits(fuelCost)}` : ' · FULL'}</button>
        <button data-act="repair" ${needHull && hullCost > 0.05 ? '' : 'disabled'}>[H] REPAIR${needHull ? ` · ${formatCredits(hullCost)}` : ' · SOUND'}</button>
        ${absolution ? `<button data-act="absolve" ${state.credits >= absolution ? '' : 'disabled'}>[A] ABSOLUTION WRIT · ${formatCredits(absolution)}</button>` : ''}
        <button data-act="wait">[W] WAIT A DAY</button>
        <button data-act="map">[M] GALAXY MAP</button>
        <button data-act="chart">[C] SYSTEM CHART</button>
      </div>`
  }

  function news({ system, state }) {
    source ??= SOURCES[system.owner] ? system.owner : 'independent'
    const items = (state.sim?.news ?? [])
      .filter((n) => n.source === source)
      .slice(0, 14)
    const tabs = Object.entries(SOURCES)
      .map(
        ([id, src], i) =>
          `<button data-act="source" data-source="${id}" class="${id === source ? 'on' : ''}">[${i + 1}] ${src.short}</button>`,
      )
      .join('')
    const age = (d) => {
      const n = state.day - d
      return n <= 0 ? 'TODAY' : n === 1 ? '1 DAY AGO' : `${n} DAYS AGO`
    }
    const list = items.length
      ? items
          .map(
            (n) => `
          <div class="story ${n.systemId === system.id ? 'local' : ''} imp${n.importance}">
            <div class="s-age dim">${age(n.day)}</div>
            <div class="s-text">${esc(n.text)}</div>
          </div>`,
          )
          .join('')
      : '<div class="dim">Nothing worth printing.</div>'
    return `
      <div class="p-head">NEWS · ${esc(SOURCES[source].name.toUpperCase())}</div>
      <div class="p-controls tabs">${tabs}</div>
      <div class="stories">${list}</div>
      <div class="p-controls"><button data-act="view" data-view="services">[ESC] BACK</button></div>`
  }

  function recordRows(state) {
    const rows = []
    if (state.offences.ashkur)
      rows.push(
        row(
          'ASHKUR RECORD',
          `${state.offences.ashkur} offence${state.offences.ashkur > 1 ? 's' : ''}`,
          'warn',
        ),
      )
    if (state.offences.nekhet)
      rows.push(
        row(
          'NEKHET RECORD',
          `${state.offences.nekhet} heres${state.offences.nekhet > 1 ? 'ies' : 'y'}`,
          'warn',
        ),
      )
    return rows.join('')
  }

  function contactsHtml(state, system) {
    const here = contactsAt(state, system.id)
    if (!here.length) return ''
    return here
      .map(
        (c) => `
        <div class="contact">
          <div class="c-name">${esc(c.name)} <span class="dim">· ${roleLabel(c.role)} · ${c.temperament}</span></div>
          <div class="c-says">“${esc(greeting(c, state.day))}”</div>
        </div>`,
      )
      .join('')
  }

  function heatRows(state) {
    return Object.entries(state.heat)
      .filter(([, h]) => h >= 5)
      .map(([f, h]) =>
        row(
          `${FACTIONS[f].short.toUpperCase()} HEAT`,
          `<span class="bar">${bar(h / 100)}</span> ${Math.round(h)}${isWanted(state, f) ? ' · WANTED' : ''}`,
          isWanted(state, f) ? 'crit' : 'warn',
        ),
      )
      .join('')
  }

  function noticeHtml(n) {
    if (n.job) {
      const cls = n.ok === true ? 'good' : n.ok === false ? 'crit' : 'warn'
      return `
        <div class="notice ${cls}">
          <div class="n-head">${n.ok === true ? 'JOB DONE' : n.ok === false ? 'JOB FAILED' : 'JOB WAITING'} · ${esc(n.title.toUpperCase())}</div>
          <div>${esc(n.text)}</div>
          ${n.reward ? `<div class="bright">PAID ${formatCredits(n.reward)}${n.newTier ? ` · YOU ARE NOW KNOWN AS A${/^[AEIOU]/.test(n.newTier) ? 'N' : ''} ${n.newTier.toUpperCase()}` : ''}</div>` : ''}
        </div>`
    }
    if (n.wanted) {
      return `
        <div class="notice crit">
          <div class="n-head">IDENTIFIED · ${FACTIONS[n.faction].short.toUpperCase()}</div>
          <div>Your face is on every wanted list. Fined ${formatCredits(n.paid)}.</div>
        </div>`
    }
    if (n.left) {
      return `
        <div class="notice crit">
          <div class="n-head">${esc(n.left.name.toUpperCase())} HAS LEFT YOUR NETWORK</div>
          <div class="n-voice">“${esc(n.words)}”</div>
        </div>`
    }
    if (!n.caught)
      return '<div class="notice">CUSTOMS INSPECTION · NOTHING FOUND</div>'
    const goods = n.contraband.map((c) => `${c.qty}t ${esc(c.name)}`).join(', ')
    const voice =
      n.faction === 'ashkur'
        ? 'Contraband seized. Fine levied. The offence is recorded.'
        : 'Your heresy has been weighed. The Temple keeps what it has taken.'
    return `
      <div class="notice crit">
        <div class="n-head">CUSTOMS · ${FACTIONS[n.faction].short.toUpperCase()}</div>
        <div>SEIZED: ${goods}</div>
        <div>FINE: ${formatCredits(n.fine)}${n.paid < n.fine ? ` · PAID ${formatCredits(n.paid)}` : ''}</div>
        <div class="n-voice">“${voice}”</div>
      </div>`
  }

  function market({ system, state, galaxy }) {
    const m = getMarket(galaxy, state, system)
    selected = Math.min(selected, m.listings.length - 1)
    const used = cargoUsed(state)
    const rows = m.listings
      .map((l, i) => {
        const cls = [
          i === selected ? 'active' : '',
          l.illegal ? 'illegal' : '',
        ].join(' ')
        const trend =
          l.ratio < 0.85
            ? '<span class="cheap">▼</span>'
            : l.ratio > 1.15
              ? '<span class="dear">▲</span>'
              : '&nbsp;'
        return `
          <tr class="${cls}" data-act="select" data-i="${i}">
            <td>${trend} ${esc(l.name)}${l.illegal ? ' <span class="crit">⚠</span>' : ''}</td>
            <td class="num">${l.buy.toFixed(1)}</td>
            <td class="num">${l.sell.toFixed(1)}</td>
            <td class="num ${l.stock ? '' : 'dim'}">${l.stock}</td>
            <td class="num ${l.held ? 'bright' : 'dim'}">${l.held || '—'}</td>
            <td class="acts">
              <button data-act="buy" data-id="${l.id}" ${l.stock && used < state.cargoCapacity && state.credits >= l.buy ? '' : 'disabled'}>BUY</button>
              <button data-act="sell" data-id="${l.id}" ${l.held ? '' : 'disabled'}>SELL</button>
            </td>
          </tr>`
      })
      .join('')

    return `
      <div class="p-head">MARKET${m.black ? ' · <span class="warn">BLACK MARKET</span>' : ''}</div>
      <div class="market-top">
        <span>${formatCredits(state.credits)}</span>
        <span>HOLD ${used} / ${state.cargoCapacity} t</span>
      </div>
      <table class="market">
        <thead><tr><th>COMMODITY</th><th class="num">BUY</th><th class="num">SELL</th><th class="num">STOCK</th><th class="num">HOLD</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="market-help dim">↑/↓ select · B buy · S sell · SHIFT ×10 · X sell all · ▼ cheap here · ▲ in demand · ⚠ contraband</div>
      <div class="p-controls"><button data-act="view" data-view="services">[ESC] BACK</button></div>`
  }

  function outfit({ system, state }) {
    const items = OUTFITTING.map((item) => {
      const blocked = canBuyUpgrade(state, system, item)
      return `
        <div class="outfit-item ${state.equipment[item.id] ? 'owned' : ''}">
          <div class="o-name">${esc(item.name)}</div>
          <div class="o-desc dim">${esc(item.desc)}</div>
          <button data-act="upgrade" data-id="${item.id}" ${blocked ? 'disabled' : ''}>
            ${blocked ?? `BUY · ${formatCredits(item.price)}`}
          </button>
        </div>`
    }).join('')
    const used = cargoUsed(state)
    const current = playerHull(state)
    const hulls = Object.values(PLAYER_HULLS)
      .map((h) => {
        const blocked = hullProblem(state, system, h, used)
        const net = h.price - tradeIn(state)
        return `
        <div class="outfit-item ${h.id === current.id ? 'owned' : ''}">
          <div class="o-name">${esc(h.name)} <span class="dim">· hold ${h.cargo}t</span></div>
          <div class="o-desc dim">${esc(h.desc)}</div>
          <button data-act="hull" data-id="${h.id}" ${blocked ? 'disabled' : ''}>
            ${blocked ?? `BUY · ${formatCredits(Math.max(0, net))} AFTER TRADE-IN`}
          </button>
        </div>`
      })
      .join('')
    return `
      <div class="p-head">OUTFITTING · TECH ${system.tech}</div>
      <div class="market-top"><span>${formatCredits(state.credits)}</span><span>FLYING: ${esc(current.name.toUpperCase())}</span></div>
      ${items}
      <div class="dim j-section">SHIPYARD · trade-in ${formatCredits(tradeIn(state))}</div>
      ${hulls}
      <div class="p-controls"><button data-act="view" data-view="services">[ESC] BACK</button></div>`
  }

  function jobCard(galaxy, state, system, m, active) {
    const t = galaxy.systems[m.targetId]
    const d = Math.hypot(t.x - system.x, t.y - system.y)
    const left = m.deadline - state.day
    const tags = [
      m.variant === 'ruthless'
        ? '<span class="tag-ruthless">RUTHLESS</span>'
        : '',
      m.variant === 'clean' ? '<span class="tag-clean">CLEAN</span>' : '',
      m.risk
        ? `<span class="warn">RISK ${m.risk >= 1.2 ? 'HIGH' : m.risk >= 0.9 ? 'MEDIUM' : 'LOW'}</span>`
        : '',
    ].join(' ')
    const what = m.needs
      ? `BRING ${m.needs.qty}t ${COMMODITY[m.needs.commodity].name.toUpperCase()}`
      : m.carry
        ? `CARRY ${m.carry.qty}t ${m.carry.name.toUpperCase()}`
        : m.stage === 'pickup'
          ? 'PICK UP 1 PASSENGER (2t)'
          : ''
    return `
      <div class="job ${m.variant ?? ''}">
        <div class="j-head"><span class="j-title">${esc(m.title)}</span> ${tags}</div>
        ${m.issuer ? `<div class="j-issuer">“${esc(m.issuer.says)}” <span class="dim">· ${esc(m.issuer.name)}, ${roleLabel(m.issuer.role)}</span></div>` : ''}
        <div class="j-brief dim">${esc(m.brief)}</div>
        <div class="j-meta">
          <span>→ ${esc(t.name ?? t.designation)} · ${d.toFixed(1)} LY</span>
          <span class="${left < 5 ? 'warn' : ''}">${left} DAYS</span>
          <span>${what}</span>
          <span class="bright">${formatCredits(m.reward)}</span>
        </div>
        ${
          active
            ? `<button data-act="abandon" data-id="${m.id}">ABANDON</button>`
            : `<button data-act="accept" data-id="${m.id}" ${state.missions.active.length >= MAX_ACTIVE ? 'disabled' : ''}>ACCEPT</button>`
        }
      </div>`
  }

  function board({ galaxy, state, system }) {
    const offers = boardFor(galaxy, state, system)
    const active = state.missions.active
    return `
      <div class="p-head">JOBS BOARD · ${esc(tierName(state.renown).toUpperCase())} · ${conscienceLabel(state)}</div>
      <div class="stories">
        <div class="dim j-section">YOUR JOBS (${active.length}/${MAX_ACTIVE})</div>
        ${active.map((m) => jobCard(galaxy, state, system, m, true)).join('') || '<div class="dim">None.</div>'}
        <div class="dim j-section">ON OFFER HERE</div>
        ${offers.map((m) => jobCard(galaxy, state, system, m, false)).join('') || '<div class="dim">Nothing for you here today.</div>'}
      </div>
      <div class="p-controls"><button data-act="view" data-view="services">[ESC] BACK</button></div>`
  }

  // ---------- the rising ----------

  function resistance({ galaxy, state, system }) {
    const r = state.resistance
    const haven = isHaven(state, system)
    const alliance = allianceWorlds(galaxy)
    const btn = (act, label, problem, id = '') =>
      `<button data-act="${act}" data-id="${id}" ${problem ? `disabled title="${esc(problem)}"` : ''}>${label}${problem ? ` <span class="dim">· ${esc(problem.toUpperCase())}</span>` : ''}</button>`

    // this world
    let here = ''
    if (system.owner === 'independent' && system.inhabited) {
      here = btn(
        'join',
        '[J] ASK THIS WORLD TO JOIN THE ALLIANCE',
        joinProblem(state, system),
      )
    } else if (system.owner === 'apiru') {
      here = r.safehouses[system.id]
        ? `<div class="dim">You keep a safe house here: a vault, and a door that opens for followers.</div>`
        : btn(
            'safehouse',
            `[S] OPEN A SAFE HOUSE · ${formatCredits(RESISTANCE.safehousePrice)}`,
            state.credits < RESISTANCE.safehousePrice
              ? 'Not enough credits'
              : null,
          )
    }

    const cells = r.cells
      .map((c, i) => {
        const s = galaxy.systems[c.systemId]
        const problem = uprisingProblem(state, c, galaxy)
        return `
        <div class="cell">
          <div><span class="bright">${i + 1}. ${esc(s.name)}</span> <span class="dim">· ${FACTIONS[s.owner]?.short ?? ''} · since day ${c.since}</span></div>
          <div class="cell-bars">UNREST <span class="bar">${bar(s.unrest / 100)}</span> ${Math.round(s.unrest)}% · GARRISON ${Math.round(s.garrison)}</div>
          ${haven ? btn('rise', `[${i + 1}] CALL THE RISING`, problem, c.id) : ''}
        </div>`
      })
      .join('')

    const targets = haven ? cellTargets(galaxy, state, system) : []
    const cellBlock = cellProblem(state)
    const targetList = targets
      .map(
        (s, i) => `
        <div class="cell-target">
          ${btn('cell', `${i === 0 ? '[F] ' : ''}PLANT A CELL ON ${esc(s.name.toUpperCase())}`, cellBlock, s.id)}
          <span class="dim">${FACTIONS[s.owner].short} · unrest ${Math.round(s.unrest)}% · ${Math.hypot(s.x - system.x, s.y - system.y).toFixed(1)} ly</span>
        </div>`,
      )
      .join('')

    const wing = r.wingmen
      .map(
        (w) => `
        <div class="wingman">
          <span class="bright">${esc(w.name)}</span>
          <span class="dim">· hull ${w.hull ?? 100}% · ${w.kills ?? 0} kill${w.kills === 1 ? '' : 's'}</span>
          <button data-act="dismiss" data-id="${w.id}">DISMISS</button>
        </div>`,
      )
      .join('')

    const b = r.base
    let base = ''
    if (!b) {
      const sites = haven ? baseSites(galaxy, state, system) : []
      base = sites.length
        ? sites
            .map((s, i) =>
              btn(
                'base',
                `${i === 0 ? '[P] ' : ''}SURVEY ${esc((s.name ?? s.designation).toUpperCase())} · ${Math.hypot(s.x - system.x, s.y - system.y).toFixed(1)} LY · ${formatCredits(RESISTANCE.baseSurvey)}`,
                state.credits < RESISTANCE.baseSurvey
                  ? 'Not enough credits'
                  : null,
                s.id,
              ),
            )
            .join('')
        : `<div class="dim">${haven ? 'No empty systems close enough.' : 'Plan a base from an ʿApiru haven.'}</div>`
    } else {
      const site = galaxy.systems[b.systemId]
      const stage = baseStage(state)
      base = b.built
        ? `<div>THE HOLLOW at <span class="bright">${esc(site.name ?? site.designation)}</span> · operational</div>`
        : `<div>Construction at <span class="bright">${esc(site.name ?? site.designation)}</span> · stage ${b.stage + 1}/${RESISTANCE.baseStages.length}: ${stage.label.toUpperCase()}</div>
           <div class="dim">Bring ${stage.qty - b.delivered}t of ${COMMODITY[stage.commodity].name} to the construction beacon and hold still beside it.</div>`
    }

    const war = warBlock(galaxy, state, system, haven, btn)

    return `
      <div class="p-head">THE RISING · ${Math.floor(r.followers)} FOLLOWERS · ${alliance.length} FREE WORLD${alliance.length === 1 ? '' : 'S'}</div>
      <div class="stories">
        ${here ? `<div class="dim j-section">THIS WORLD</div>${here}` : ''}
        <div class="dim j-section">CELLS (${r.cells.length}/${RESISTANCE.maxCells}) · each costs ${RESISTANCE.cellFollowers} followers and ${formatCredits(RESISTANCE.cellPrice)} · a rising needs ${RESISTANCE.uprisingFollowers} followers, ${RESISTANCE.uprisingWeapons}t weapons and ${RESISTANCE.uprisingUnrest}% unrest</div>
        ${cells || '<div class="dim">No cells. Nobody inside the empires is working for you yet.</div>'}
        ${haven ? targetList : '<div class="dim">Cells are planted and risings called from ʿApiru havens.</div>'}
        <div class="dim j-section">YOUR WING (${r.wingmen.length}/${RESISTANCE.maxWing}) · orders: ${WING_ORDERS[r.wingOrder]} · ${formatCredits(RESISTANCE.wingUpkeep)} a day each</div>
        ${wing || '<div class="dim">You fly alone.</div>'}
        ${btn('hire', `[H] HIRE A WINGMAN · ${formatCredits(RESISTANCE.wingPrice)}`, wingProblem(state, system))}
        <button data-act="order">[Y] CHANGE ORDERS</button>
        <div class="dim j-section">THE HIDDEN BASE</div>
        ${base}
        ${war}
      </div>
      <div class="p-controls"><button data-act="view" data-view="services">[ESC] BACK</button></div>`
  }

  // the war with the thrones: legitimacy, sieges, fleet, the final assault
  function warBlock(galaxy, state, system, haven, btn) {
    const w = state.war
    const thrones = ['ashkur', 'nekhet']
      .map((e) => {
        const cap = capitalOf(galaxy, e)
        if (isFallen(state, e))
          return `<div class="apiru">${FACTIONS[e].name.toUpperCase()} · FALLEN ON DAY ${w.fallen[e]}</div>`
        const legit = Math.round(w.legit[e])
        const cls = legit <= WAR.vulnerable ? 'warn' : ''
        return `
          <div class="cell">
            <div><span class="bright">${esc(FACTIONS[e].name)}</span> <span class="dim">· throne at ${esc(cap.name)} · ${WRATH_LABELS[wrathLevel(state, e)]}</span></div>
            <div class="cell-bars ${cls}">LEGITIMACY <span class="bar">${bar(legit / 100)}</span> ${legit}%${legit <= WAR.vulnerable ? ' · VULNERABLE' : ` · falls to ${WAR.vulnerable}% to storm`}</div>
            ${haven ? btn('storm', `[X] STORM THE THRONE AT ${esc(cap.name.toUpperCase())}`, stormProblem(state, e), e) : ''}
          </div>`
      })
      .join('')

    const sieges = w.assaults
      .map((a) => {
        const t = galaxy.systems[a.targetId]
        const when =
          state.day < a.arrive
            ? `arrives day ${a.arrive}`
            : `over the world until day ${a.resolve}`
        return `<div class="warn">${FACTIONS[a.empire].short.toUpperCase()} FLEET → ${esc(t.name.toUpperCase())} · strength ${Math.round(a.strength)} vs defence ${Math.round(defenceOf(state, t))} · ${when}</div>`
      })
      .join('')

    const here = system.owner === 'apiru'
    const posted = w.fleet.posted[system.id] ?? 0
    const goods = Object.entries(WAR.frigate.goods)
      .map(([id, q]) => `${q}t ${COMMODITY[id].name.toLowerCase()}`)
      .join(', ')
    const storm = w.storm
      ? `<div class="warn">THE FLEET IS WAITING AT ${esc(capitalOf(galaxy, w.storm.empire).name.toUpperCase())} · ${w.storm.frigates} FRIGATES · JUMP THERE TO LEAD THE ASSAULT</div>`
      : ''

    return `
      <div class="dim j-section">THE WAR · ${w.record.liberated} liberated · ${w.record.repelled} sieges broken · ${w.record.lost} worlds lost</div>
      ${thrones}
      ${storm}
      ${sieges ? `<div class="dim j-section">COUNTER-OFFENSIVES</div>${sieges}` : ''}
      <div class="dim j-section">THE FLEET · ${fleetSize(state)}/${WAR.frigate.max} frigates · ${w.fleet.reserve} in reserve</div>
      ${here ? `<div class="dim">${esc(system.name)}: defence ${Math.round(defenceOf(state, system))} · ${posted} frigate${posted === 1 ? '' : 's'} posted</div>` : ''}
      ${here ? btn('fortify', `[D] FORTIFY · ${WAR.fortify.followers} FOLLOWERS + ${formatCredits(WAR.fortify.credits)}`, fortifyProblem(state, system)) : ''}
      ${btn('frigate', `[B] BUILD A FRIGATE · ${formatCredits(WAR.frigate.credits)} + ${goods}`, frigateProblem(state, isBaseSystem(state, system)))}
      ${here ? btn('post', '[G] POST A FRIGATE HERE', w.fleet.reserve ? null : 'None in reserve') : ''}
      ${here && posted ? btn('recall', '[U] RECALL A FRIGATE', null) : ''}`
  }

  // goods you hold or have stashed, side by side
  function vaultRows(state) {
    const ids = [
      ...new Set([
        ...Object.keys(state.cargo),
        ...Object.keys(state.resistance.vault),
      ]),
    ]
    return ids.filter((id) => COMMODITY[id])
  }

  function vault({ state }) {
    const ids = vaultRows(state)
    selected = Math.min(selected, Math.max(0, ids.length - 1))
    const rows = ids
      .map(
        (id, i) => `
        <tr class="${i === selected ? 'active' : ''}" data-act="select" data-i="${i}">
          <td>${esc(COMMODITY[id].name)}</td>
          <td class="num">${state.cargo[id] ?? '—'}</td>
          <td class="num">${state.resistance.vault[id] ?? '—'}</td>
          <td class="acts">
            <button data-act="store" data-id="${id}" ${state.cargo[id] ? '' : 'disabled'}>STORE</button>
            <button data-act="take" data-id="${id}" ${state.resistance.vault[id] ? '' : 'disabled'}>TAKE</button>
          </td>
        </tr>`,
      )
      .join('')
    return `
      <div class="p-head">VAULT · ${vaultUsed(state)}/${RESISTANCE.vaultCapacity} t</div>
      <div class="dim">One stash, shared by every safe house and the base. Customs never see it.</div>
      <table class="market">
        <thead><tr><th>GOODS</th><th class="num">HOLD</th><th class="num">VAULT</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td class="dim">Nothing to stash.</td></tr>'}</tbody>
      </table>
      <div class="market-help dim">↑/↓ select · S store · T take · SHIFT ×10</div>
      <div class="p-controls"><button data-act="view" data-view="services">[ESC] BACK</button></div>`
  }

  function render() {
    if (!ctx) return
    root.classList.toggle(
      'wide',
      ['market', 'news', 'board', 'resistance', 'vault'].includes(view),
    )
    root.innerHTML =
      view === 'market'
        ? market(ctx)
        : view === 'outfit'
          ? outfit(ctx)
          : view === 'news'
            ? news(ctx)
            : view === 'board'
              ? board(ctx)
              : view === 'resistance'
                ? resistance(ctx)
                : view === 'vault'
                  ? vault(ctx)
                  : services(ctx)
    if (view !== 'services' || notices.length) return
    const el = root.querySelector('[data-welcome]')
    if (ctx.welcome !== lastWelcome) {
      lastWelcome = ctx.welcome
      typeInto(el, `“${ctx.welcome}”`, { speed: 16 })
    } else el.textContent = `“${ctx.welcome}”`
  }

  return {
    render(args) {
      ctx = args
      render()
    },
    get view() {
      return view
    },
    setView,
    // the commodity under the cursor in the market view
    selectedId() {
      if (!ctx) return null
      if (view === 'vault') return vaultRows(ctx.state)[selected] ?? null
      return (
        getMarket(ctx.galaxy, ctx.state, ctx.system).listings[selected]?.id ??
        null
      )
    },
    move(step) {
      const n =
        view === 'vault'
          ? Math.max(1, vaultRows(ctx.state).length)
          : getMarket(ctx.galaxy, ctx.state, ctx.system).listings.length
      selected = (selected + step + n) % n
      render()
    },
    setSource(id) {
      source = id
      render()
    },
    addNotice(n) {
      notices.push(n)
    },
    reset() {
      source = null
      view = 'services'
      selected = 0
      notices = []
    },
  }
}
