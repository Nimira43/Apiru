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
    const market = getMarket(galaxy, state, system)

    return `
      <div class="p-head">DOCKED</div>
      <div class="p-title">${esc(station.name)}</div>
      <div class="p-sub">${allegianceLine(system)} · ${esc(system.government)}</div>
      ${isFriendly(state, system) ? '<div class="friendly">ʿAPIRU-FRIENDLY WORLD · YOU ARE AMONG FRIENDS</div>' : ''}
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
        <button data-act="view" data-view="market">[T] MARKET${market.black ? ' · <span class="warn">BLACK MARKET</span>' : ''}</button>
        <button data-act="view" data-view="outfit">[O] OUTFITTING</button>
        <button data-act="view" data-view="news">[N] NEWS</button>
        <button data-act="view" data-view="board">[B] JOBS BOARD${state.missions.active.length ? ` · ${state.missions.active.length} ACTIVE` : ''}</button>
        <button data-act="refuel" ${needFuel && fuelCost > 0.05 ? '' : 'disabled'}>[R] REFUEL${needFuel ? ` · ${formatCredits(fuelCost)}` : ' · FULL'}</button>
        <button data-act="repair" ${needHull && hullCost > 0.05 ? '' : 'disabled'}>[H] REPAIR${needHull ? ` · ${formatCredits(hullCost)}` : ' · SOUND'}</button>
        ${absolution ? `<button data-act="absolve" ${state.credits >= absolution ? '' : 'disabled'}>[A] ABSOLUTION WRIT · ${formatCredits(absolution)}</button>` : ''}
        <button data-act="wait">[W] WAIT A DAY</button>
        <button data-act="map">[M] GALAXY MAP</button>
        <button data-act="chart">[C] SYSTEM CHART</button>
      </div>`
  }

  function news({ system, state }) {
    source ??= system.owner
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
    return `
      <div class="p-head">OUTFITTING · TECH ${system.tech}</div>
      <div class="market-top"><span>${formatCredits(state.credits)}</span></div>
      ${items}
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

  function render() {
    if (!ctx) return
    root.classList.toggle('wide', ['market', 'news', 'board'].includes(view))
    root.innerHTML =
      view === 'market'
        ? market(ctx)
        : view === 'outfit'
          ? outfit(ctx)
          : view === 'news'
            ? news(ctx)
            : view === 'board'
              ? board(ctx)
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
      return (
        getMarket(ctx.galaxy, ctx.state, ctx.system).listings[selected]?.id ??
        null
      )
    },
    move(step) {
      const n = getMarket(ctx.galaxy, ctx.state, ctx.system).listings.length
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
