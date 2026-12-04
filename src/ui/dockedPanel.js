import { esc, formatCredits, allegianceLine, bar } from './describe.js'
import { typeInto } from './terminal.js'
import { refuelCost, repairCost } from '../game/state.js'
import { getMarket, cargoUsed } from '../game/market.js'
import { absolutionCost } from '../game/customs.js'
import { OUTFITTING, canBuyUpgrade } from '../data/outfitting.js'
import { FACTIONS } from '../data/factions.js'
import { SOURCES } from '../sim/news.js'

const row = (k, v, cls = '') =>
  `<div class="row"><span class="k">${k}</span><span class="v ${cls}">${v}</span></div>`

// Station services, market and outfitting, shown while docked
export function createDockedPanel(root, actions) {
  let view = 'services' // 'services' | 'market' | 'outfit' | 'news'
  let source = null // news source being read
  let selected = 0
  let lastWelcome = ''
  let notice = null // customs result, shown once on arrival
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
      ${notice ? noticeHtml(notice) : '<div class="welcome" data-welcome></div>'}
      <div class="rows">
        ${row('CREDITS', formatCredits(state.credits))}
        ${row('CARGO', `${cargoUsed(state)} / ${state.cargoCapacity} t`)}
        ${row('FUEL', `<span class="bar">${bar(state.fuel / state.maxFuel)}</span> ${state.fuel.toFixed(1)} LY`)}
        ${row('HULL', `<span class="bar">${bar(state.hull / 100)}</span> ${Math.round(state.hull)}%`)}
        ${recordRows(state)}
      </div>
      <div class="p-controls col">
        <button data-act="launch">[L] LAUNCH</button>
        <button data-act="view" data-view="market">[T] MARKET${market.black ? ' · <span class="warn">BLACK MARKET</span>' : ''}</button>
        <button data-act="view" data-view="outfit">[O] OUTFITTING</button>
        <button data-act="view" data-view="news">[N] NEWS</button>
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

  function noticeHtml(n) {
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

  function render() {
    if (!ctx) return
    root.classList.toggle('wide', view === 'market' || view === 'news')
    root.innerHTML =
      view === 'market'
        ? market(ctx)
        : view === 'outfit'
          ? outfit(ctx)
          : view === 'news'
            ? news(ctx)
            : services(ctx)
    if (view !== 'services' || notice) return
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
    setNotice(n) {
      notice = n
    },
    reset() {
      source = null
      view = 'services'
      selected = 0
      notice = null
    },
  }
}
