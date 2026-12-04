// Ported from Starfield's systemView: the tilted orrery is now Apiru's system chart.
import { TAU, lerp, easeOut } from '../core/math.js'
import { forkRng } from '../core/rng.js'
import { rgba, shade, PHOSPHOR } from '../render/colour.js'
import { drawRing, drawSurface, drawMoonBody } from '../render/planets.js'
import { displayName } from '../gen/systems.js'
import {
  esc,
  plural,
  formatAU,
  formatYear,
  starClassLine,
  allegianceLine,
} from '../ui/describe.js'

const TILT = 0.42
const SPEEDS = [0.25, 1, 4, 16]
const DURATION = 450
const visualPeriod = (years) => 14 * Math.pow(years, 0.4)

function habTag(w) {
  if (w.mainWorld) return '<span class="tag settled">settled</span>'
  if (w.habitability === 'biosphere')
    return '<span class="tag bio">biosphere</span>'
  if (w.habitability === 'habitable')
    return '<span class="tag hab">habitable</span>'
  return ''
}

function planetTooltipHtml(p) {
  const moons = p.moons
    .map(
      (m) =>
        `<div class="tt-moon">◦ ${esc(m.name)} <span class="dim">${m.large ? 'large ' : ''}${m.type}</span>${habTag(m)}</div>`,
    )
    .join('')
  return `
    <div class="tt-title">${esc(p.name)}</div>
    <div>${p.type} · ${p.size.toFixed(1)}× Earth radius${p.rings ? ' · ringed' : ''}</div>
    <div class="dim">Orbit ${formatAU(p.orbit)} AU · year of ${formatYear(p.period)}</div>
    <div class="dim">Mean temperature ${p.tempC}°C${p.inZone ? ' · habitable zone' : ''}</div>
    ${p.settlement ? `<div class="bright">◆ ${p.settlement}</div>` : ''}
    ${habTag(p) ? `<div>${habTag(p)}</div>` : ''}
    ${moons ? `<div class="tt-moons">${moons}</div>` : '<div class="dim">No moons</div>'}`
}

export function createSystemChart({ canvas, panel, tooltip, onClose }) {
  const ctx = canvas.getContext('2d')
  let w = 0
  let h = 0
  let dpr = 1
  let detail = null
  let open = false
  let transition = { start: 0, dir: 1, from: { x: 0, y: 0 } }
  let simTime = 0
  let last = 0
  let speedIndex = 1
  let paused = false
  let hovered = null
  let highlighted = null
  let layout = null
  let positions = []
  let bgStars = []
  let raf = 0
  const mouse = { x: -1, y: -1 }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    w = window.innerWidth
    h = window.innerHeight
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`
    computeLayout()
  }

  function computeLayout() {
    if (!detail) return
    const panelW = w >= 900 ? 350 : 0
    const cx = (w - panelW) / 2
    const cy = h / 2 + (w >= 900 ? 10 : 40)
    const starR = detail.system.cls.systemRadius
    const { planets } = detail
    const biggest = planets.reduce(
      (m, p) => Math.max(m, p.radiusPx * (p.rings ? 2.3 : 1)),
      0,
    )
    const maxR = Math.max(
      starR * 2.5,
      Math.min((w - panelW) / 2 - 30 - biggest, (h / 2 - 70) / TILT),
    )
    const minR = starR * 1.5 + 20 + (planets[0]?.radiusPx ?? 0)

    let orbitPx
    if (planets.length <= 1) {
      const a0 = planets[0]?.orbit ?? 1
      const mid = (minR + maxR) / 2
      orbitPx = (a) => mid * Math.pow(a / a0, 0.5)
    } else {
      const aMin = planets[0].orbit
      const span = Math.log(planets[planets.length - 1].orbit / aMin)
      orbitPx = (a) => minR + (Math.log(a / aMin) / span) * (maxR - minR)
    }
    layout = {
      cx,
      cy,
      starR,
      maxR,
      orbitPx,
      orbits: planets.map((p) => orbitPx(p.orbit)),
    }
  }

  function makeBackground() {
    const rng = forkRng(detail.system.id, 'chart-bg')
    bgStars = Array.from({ length: 220 }, () => ({
      x: rng.next(),
      y: rng.next(),
      r: rng.float(0.3, 1.1),
      a: rng.float(0.15, 0.6),
    }))
  }

  function computePositions() {
    const { cx, cy, orbits } = layout
    return detail.planets.map((planet, i) => {
      const r = orbits[i]
      const angle = planet.phase + (simTime * TAU) / visualPeriod(planet.period)
      const sin = Math.sin(angle)
      const x = cx + Math.cos(angle) * r
      const y = cy + sin * r * TILT
      return {
        planet,
        x,
        y,
        sin,
        radius: planet.radiusPx * (1 + sin * 0.1),
        light: Math.atan2(cy - y, cx - x),
      }
    })
  }

  function moonPositions(q) {
    const { planet, x, y, radius } = q
    const base = radius * (planet.rings ? 2.3 : 1) + 5
    return planet.moons.map((moon, i) => {
      const d = base + i * 4
      const angle = moon.phase + (simTime * moon.speed * TAU) / (2 + i * 0.9)
      const sin = Math.sin(angle)
      return {
        moon,
        x: x + Math.cos(angle) * d,
        y: y + sin * d * TILT * 1.2,
        sin,
      }
    })
  }

  function drawStarGlow(t) {
    const { cx, cy, starR } = layout
    const colour = detail.system.cls.colour
    const R = starR * 4.5 * (1 + Math.sin(t * 1.7) * 0.03)
    const g = ctx.createRadialGradient(cx, cy, starR * 0.5, cx, cy, R)
    g.addColorStop(0, rgba(colour, 0.5))
    g.addColorStop(0.25, rgba(colour, 0.16))
    g.addColorStop(1, rgba(colour, 0))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, TAU)
    ctx.fill()
  }

  function drawStarCore() {
    const { cx, cy, starR } = layout
    const colour = detail.system.cls.colour
    const g = ctx.createRadialGradient(
      cx - starR * 0.25,
      cy - starR * 0.25,
      0,
      cx,
      cy,
      starR,
    )
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.55, shade(colour, 0.3))
    g.addColorStop(1, colour)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cy, starR, 0, TAU)
    ctx.fill()
  }

  function drawZones() {
    const { cx, cy, orbitPx, starR, maxR } = layout
    const limit = maxR + 80
    ctx.font = '15px VT323, monospace'
    ctx.textAlign = 'center'

    const inner = Math.max(starR * 1.2, orbitPx(detail.habitableZone[0]))
    const outer = Math.min(limit, orbitPx(detail.habitableZone[1]))
    if (outer > inner) {
      ctx.beginPath()
      ctx.ellipse(cx, cy, outer, outer * TILT, 0, 0, TAU)
      ctx.moveTo(cx + inner, cy)
      ctx.ellipse(cx, cy, inner, inner * TILT, 0, 0, TAU)
      ctx.fillStyle = 'rgba(51, 255, 102, 0.06)'
      ctx.fill('evenodd')
      ctx.fillStyle = 'rgba(120, 255, 160, 0.5)'
      ctx.fillText('HABITABLE ZONE', cx, cy - outer * TILT - 5)
    }

    const frost = orbitPx(detail.frostLine)
    if (frost > starR * 1.3 && frost < limit) {
      ctx.setLineDash([4, 6])
      ctx.strokeStyle = 'rgba(140, 200, 255, 0.2)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.ellipse(cx, cy, frost, frost * TILT, 0, 0, TAU)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(140, 200, 255, 0.45)'
      ctx.fillText('FROST LINE', cx, cy + frost * TILT + 14)
    }
  }

  function drawOrbits() {
    const { cx, cy, orbits } = layout
    detail.planets.forEach((p, i) => {
      const r = orbits[i]
      const active = p === hovered || p === highlighted
      ctx.strokeStyle = active
        ? 'rgba(166, 255, 191, 0.7)'
        : p.mainWorld || p.moons.some((m) => m.mainWorld)
          ? 'rgba(51, 255, 102, 0.3)'
          : 'rgba(255, 255, 255, 0.1)'
      ctx.lineWidth = active ? 1.5 : 1
      ctx.beginPath()
      ctx.ellipse(cx, cy, r, r * TILT, 0, 0, TAU)
      ctx.stroke()
    })
  }

  function drawMoon(m, light) {
    drawMoonBody(ctx, m.moon, m.x, m.y, light)
    if (m.moon.mainWorld || m.moon.habitability) {
      ctx.strokeStyle = m.moon.mainWorld
        ? PHOSPHOR.green
        : 'rgba(166, 255, 191, 0.5)'
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.arc(m.x, m.y, m.moon.radiusPx + 1.5, 0, TAU)
      ctx.stroke()
    }
  }

  function drawBody(q) {
    const { planet, x, y, radius: r, light } = q
    const moons = moonPositions(q)
    moons.filter((m) => m.sin < 0).forEach((m) => drawMoon(m, light))
    if (planet.rings) drawRing(ctx, x, y, r, planet, true)
    drawSurface(ctx, planet, x, y, r, light, simTime)
    if (planet.rings) drawRing(ctx, x, y, r, planet, false)
    moons.filter((m) => m.sin >= 0).forEach((m) => drawMoon(m, light))

    if (planet.mainWorld) {
      ctx.strokeStyle = PHOSPHOR.green
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(x, y, r + 4, 0, TAU)
      ctx.stroke()
    }
    if (planet === hovered || planet === highlighted) {
      ctx.strokeStyle = 'rgba(166, 255, 191, 0.9)'
      ctx.lineWidth = 1
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.arc(x, y, r + 7, 0, TAU)
      ctx.stroke()
      ctx.setLineDash([])
    }
  }

  function drawLabel(q) {
    const { planet, x, y, radius } = q
    ctx.font = '16px VT323, monospace'
    ctx.textAlign = 'center'
    ctx.fillStyle = planet.mainWorld
      ? PHOSPHOR.bright
      : planet.habitability
        ? 'rgba(120, 255, 160, 0.75)'
        : 'rgba(120, 255, 160, 0.42)'
    const text = planet.mainWorld ? `◆ ${planet.name}` : planet.name
    ctx.fillText(text, x, y + radius * (planet.rings ? 1.3 : 1) + 15)
  }

  function draw(p, t) {
    const { cx, cy } = layout
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)

    ctx.globalAlpha = p
    ctx.fillStyle = '#010402'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#d8ffe2'
    for (const s of bgStars) {
      ctx.globalAlpha = p * s.a
      ctx.beginPath()
      ctx.arc(s.x * w, s.y * h, s.r, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = p

    ctx.save()
    const scale = lerp(0.03, 1, p)
    ctx.translate(
      lerp(transition.from.x, cx, p),
      lerp(transition.from.y, cy, p),
    )
    ctx.scale(scale, scale)
    ctx.translate(-cx, -cy)

    drawStarGlow(t)
    drawZones()
    drawOrbits()

    positions = computePositions()
    const byDepth = (a, b) => a.y - b.y
    positions
      .filter((q) => q.sin < 0)
      .sort(byDepth)
      .forEach(drawBody)
    drawStarCore()
    positions
      .filter((q) => q.sin >= 0)
      .sort(byDepth)
      .forEach(drawBody)
    positions.forEach(drawLabel)

    ctx.restore()
    ctx.globalAlpha = 1
  }

  function updateHover() {
    let found = null
    for (const q of positions) {
      if (Math.hypot(q.x - mouse.x, q.y - mouse.y) < q.radius + 6) {
        if (!found || q.sin > found.sin) found = q
      }
    }
    const planet = found?.planet ?? null
    if (planet !== hovered) {
      hovered = planet
      syncPanel()
    }
    canvas.style.cursor = planet ? 'pointer' : 'default'
    if (planet) tooltip.show(planetTooltipHtml(planet), mouse.x, mouse.y)
    else if (mouse.x >= 0) tooltip.hide()
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (!paused) simTime += dt * SPEEDS[speedIndex]

    const raw = Math.min(1, (now - transition.start) / DURATION)
    const p = transition.dir > 0 ? easeOut(raw) : 1 - easeOut(raw)
    draw(p, now / 1000)

    if (transition.dir < 0 && raw >= 1) return finishClose()
    if (transition.dir > 0 && raw >= 1) updateHover()
    raf = requestAnimationFrame(frame)
  }

  function buildPanel() {
    const {
      system: s,
      planets,
      habitableZone: [h0, h1],
      mainWorld,
    } = detail
    const items = planets
      .map((p, i) => {
        const moonList = p.moons.length
          ? `<div class="sp-moons">${plural(p.moons.length, 'moon')}${p.moons.some((m) => m.mainWorld) ? ' · <span class="bright">◆ settled moon</span>' : ''}</div>`
          : ''
        return `
        <li data-i="${i}" class="${p.mainWorld ? 'main' : (p.habitability ?? '')}">
          <div class="sp-name">${p.mainWorld ? '◆ ' : ''}${esc(p.name)}</div>
          <div class="sp-meta">${p.type} · ${formatAU(p.orbit)} AU · ${p.tempC}°C${habTag(p)}</div>
          ${moonList}
        </li>`
      })
      .join('')

    panel.innerHTML = `
      <div class="p-head">SYSTEM CHART</div>
      <div class="p-title">${esc(displayName(s))}</div>
      ${s.name ? `<div class="p-sub dim">${s.designation}</div>` : ''}
      <div class="p-sub">${starClassLine(s)}</div>
      <div class="p-sub">${allegianceLine(s)}</div>
      ${mainWorld ? `<div class="p-sub bright">◆ ${esc(mainWorld.name)}: ${mainWorld.settlement}</div>` : ''}
      <div class="p-controls">
        <button data-act="back">[ESC] BACK</button>
        <button data-act="pause">${paused ? 'RUN' : 'HOLD'}</button>
        <button data-act="speed">${SPEEDS[speedIndex]}×</button>
      </div>
      <div class="sp-zone">Habitable zone ${formatAU(h0)}–${formatAU(h1)} AU</div>
      <ul class="sp-planets">${items || '<li class="empty dim">No planets. Bare star.</li>'}</ul>`
  }

  function syncPanel() {
    const active = hovered ?? highlighted
    panel.querySelectorAll('.sp-planets li[data-i]').forEach((li) => {
      const on = detail.planets[+li.dataset.i] === active
      li.classList.toggle('active', on)
      if (on && active === highlighted && !hovered)
        li.scrollIntoView({ block: 'nearest' })
    })
  }

  function syncControls() {
    const pause = panel.querySelector('[data-act="pause"]')
    const speed = panel.querySelector('[data-act="speed"]')
    if (pause) pause.textContent = paused ? 'RUN' : 'HOLD'
    if (speed) speed.textContent = `${SPEEDS[speedIndex]}×`
  }

  panel.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act
    if (act === 'back') close()
    if (act === 'pause') togglePause()
    if (act === 'speed') {
      speedIndex = (speedIndex + 1) % SPEEDS.length
      syncControls()
    }
    const li = e.target.closest('li[data-i]')
    if (li) {
      highlighted = detail.planets[+li.dataset.i]
      syncPanel()
    }
  })

  panel.addEventListener('mouseover', (e) => {
    const li = e.target.closest('li[data-i]')
    if (li && detail) {
      highlighted = detail.planets[+li.dataset.i]
      syncPanel()
    }
  })

  canvas.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX
    mouse.y = e.clientY
  })

  canvas.addEventListener('mouseleave', () => {
    mouse.x = mouse.y = -1
    tooltip.hide()
  })

  canvas.addEventListener('click', () => {
    highlighted = hovered
    syncPanel()
  })

  function openChart(sysDetail, fromX, fromY) {
    detail = sysDetail
    open = true
    hovered = null
    highlighted =
      sysDetail.mainWorld && sysDetail.planets.includes(sysDetail.mainWorld)
        ? sysDetail.mainWorld
        : null
    simTime = 0
    paused = false
    canvas.style.display = 'block'
    panel.hidden = false
    transition = {
      start: performance.now(),
      dir: 1,
      from: { x: fromX, y: fromY },
    }
    resize()
    makeBackground()
    buildPanel()
    syncPanel()
    last = performance.now()
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(frame)
  }

  function close() {
    if (!open || transition.dir < 0) return
    tooltip.hide()
    const now = performance.now()
    const elapsed = Math.min(1, (now - transition.start) / DURATION)
    transition = {
      ...transition,
      start: now - (1 - elapsed) * DURATION,
      dir: -1,
    }
    panel.hidden = true
    canvas.style.cursor = 'default'
    onClose?.()
  }

  function finishClose() {
    open = false
    detail = null
    canvas.style.display = 'none'
    cancelAnimationFrame(raf)
  }

  function togglePause() {
    paused = !paused
    syncControls()
  }

  window.addEventListener('resize', () => {
    if (open) resize()
  })

  return {
    open: openChart,
    close,
    togglePause,
    isOpen: () => open && transition.dir > 0,
  }
}
