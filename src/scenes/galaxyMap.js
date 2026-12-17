import { TAU, clamp } from '../core/math.js'
import { FACTIONS, EMPIRES } from '../data/factions.js'
import { GALAXY_RADIUS } from '../gen/galaxy.js'
import { rgba, glowSprite, PHOSPHOR } from '../render/colour.js'
import { CONDITIONS } from '../sim/conditions.js'

const PICK_CELL = 4 // ly
const MIN_ZOOM = 1.2
const MAX_ZOOM = 48
const TERRITORY_SCALE = 4 // px per ly in the cached territory image
const TERRITORY_RADIUS = 7 // ly of influence drawn around each owned system

export function createGalaxyMap({ canvas, galaxy, state, onSelect, onHover }) {
  const ctx = canvas.getContext('2d')
  const { systems } = galaxy
  const cam = { x: 0, y: 0, zoom: 7 }
  let goal = null // smooth camera target
  let w = 0
  let h = 0
  let dpr = 1
  let selected = null
  let hovered = null
  let reachable = new Set()
  let running = false
  let raf = 0

  let territory = buildTerritory()
  let layer = 'territory' // 'territory' | 'stability' | 'events'
  const pickGrid = buildPickGrid()

  // ---------- caches ----------

  // Flat faction fills with a brighter rim, rendered once at world scale
  function buildTerritory() {
    const pad = 20
    const S = TERRITORY_SCALE
    const size = Math.ceil((GALAXY_RADIUS + pad) * 2 * S)
    const out = document.createElement('canvas')
    out.width = out.height = size
    const g = out.getContext('2d')
    const layer = document.createElement('canvas')
    layer.width = layer.height = size
    const lg = layer.getContext('2d')
    const toPx = (v) => (v + GALAXY_RADIUS + pad) * S

    for (const empire of [...EMPIRES, 'apiru']) {
      const owned = systems.filter((s) => s.owner === empire)
      const fill = (radius) => {
        lg.beginPath()
        for (const s of owned) {
          lg.moveTo(toPx(s.x) + radius * S, toPx(s.y))
          lg.arc(toPx(s.x), toPx(s.y), radius * S, 0, TAU)
        }
        lg.fill()
      }

      lg.globalCompositeOperation = 'source-over'
      lg.clearRect(0, 0, size, size)
      lg.fillStyle = FACTIONS[empire].colour
      fill(TERRITORY_RADIUS)
      g.globalAlpha = 0.1
      g.drawImage(layer, 0, 0)

      // rim: the union minus a slightly smaller union
      lg.globalCompositeOperation = 'destination-out'
      fill(TERRITORY_RADIUS - 0.45)
      g.globalAlpha = 0.4
      g.drawImage(layer, 0, 0)
    }
    g.globalAlpha = 1
    return { canvas: out, offset: GALAXY_RADIUS + pad }
  }

  function buildPickGrid() {
    const grid = new Map()
    for (const s of systems) {
      const k = `${Math.floor(s.x / PICK_CELL)},${Math.floor(s.y / PICK_CELL)}`
      if (!grid.has(k)) grid.set(k, [])
      grid.get(k).push(s)
    }
    return grid
  }

  // ---------- coordinates ----------

  const sx = (x) => (x - cam.x) * cam.zoom + w / 2
  const sy = (y) => (y - cam.y) * cam.zoom + h / 2
  const wx = (px) => (px - w / 2) / cam.zoom + cam.x
  const wy = (py) => (py - h / 2) / cam.zoom + cam.y

  function pickAt(px, py) {
    const x = wx(px)
    const y = wy(py)
    const radius = Math.max(12 / cam.zoom, 0.6)
    const span = Math.ceil(radius / PICK_CELL)
    const cx = Math.floor(x / PICK_CELL)
    const cy = Math.floor(y / PICK_CELL)
    let best = null
    let bestD = radius
    for (let i = cx - span; i <= cx + span; i++) {
      for (let j = cy - span; j <= cy + span; j++) {
        for (const s of pickGrid.get(`${i},${j}`) ?? []) {
          const d = Math.hypot(s.x - x, s.y - y)
          if (d < bestD) {
            best = s
            bestD = d
          }
        }
      }
    }
    return best
  }

  // ---------- drawing ----------

  function drawGrid() {
    const step = cam.zoom >= 6 ? 10 : cam.zoom >= 2.5 ? 25 : 50
    const x0 = Math.floor(wx(0) / step) * step
    const y0 = Math.floor(wy(0) / step) * step
    ctx.lineWidth = 1
    ctx.strokeStyle = 'rgba(51, 255, 102, 0.05)'
    ctx.beginPath()
    for (let x = x0; x <= wx(w); x += step) {
      const px = Math.round(sx(x)) + 0.5
      ctx.moveTo(px, 0)
      ctx.lineTo(px, h)
    }
    for (let y = y0; y <= wy(h); y += step) {
      const py = Math.round(sy(y)) + 0.5
      ctx.moveTo(0, py)
      ctx.lineTo(w, py)
    }
    ctx.stroke()
  }

  // green when calm, amber when restless, red when collapsing
  function stabilityColour(v) {
    if (v >= 65) return '#33ff66'
    if (v >= 45) return '#c8ff4a'
    if (v >= 30) return '#ffb000'
    return '#ff4a3d'
  }

  function drawStabilityLayer() {
    const r = clamp(cam.zoom * 2.4, 3, 18)
    ctx.globalCompositeOperation = 'lighter'
    for (const s of systems) {
      if (!s.inhabited) continue
      const x = sx(s.x)
      const y = sy(s.y)
      if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue
      ctx.globalAlpha = 0.55
      ctx.drawImage(
        glowSprite(stabilityColour(s.stability)),
        x - r * 2,
        y - r * 2,
        r * 4,
        r * 4,
      )
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  function drawMarker(shape, x, y, size, colour) {
    ctx.strokeStyle = colour
    ctx.fillStyle = colour
    ctx.lineWidth = 1.6
    ctx.beginPath()
    if (shape === 'ring') ctx.arc(x, y, size, 0, TAU)
    else if (shape === 'x') {
      ctx.moveTo(x - size, y - size)
      ctx.lineTo(x + size, y + size)
      ctx.moveTo(x + size, y - size)
      ctx.lineTo(x - size, y + size)
    } else if (shape === 'cross') {
      ctx.moveTo(x - size, y)
      ctx.lineTo(x + size, y)
      ctx.moveTo(x, y - size)
      ctx.lineTo(x, y + size)
    } else if (shape === 'triangle') {
      ctx.moveTo(x, y - size)
      ctx.lineTo(x + size, y + size * 0.8)
      ctx.lineTo(x - size, y + size * 0.8)
      ctx.closePath()
    } else if (shape === 'up') {
      ctx.moveTo(x - size, y + size * 0.5)
      ctx.lineTo(x, y - size * 0.7)
      ctx.lineTo(x + size, y + size * 0.5)
    } else if (shape === 'sun') {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU
        ctx.moveTo(x + Math.cos(a) * size * 0.4, y + Math.sin(a) * size * 0.4)
        ctx.lineTo(x + Math.cos(a) * size * 1.1, y + Math.sin(a) * size * 1.1)
      }
    }
    ctx.stroke()
  }

  function drawEventsLayer(t) {
    const size = clamp(cam.zoom * 0.8, 4, 8)
    const pulse = 0.65 + Math.sin(t * 3) * 0.35
    for (const s of systems) {
      if (!s.conditions?.length) continue
      const x = sx(s.x)
      const y = sy(s.y)
      if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue
      s.conditions.forEach((c, i) => {
        const m = CONDITIONS[c.type].marker
        ctx.globalAlpha = pulse
        drawMarker(
          m.shape,
          x + (i - (s.conditions.length - 1) / 2) * size * 2.6,
          y - size * 2.2,
          size,
          m.colour,
        )
      })
    }
    ctx.globalAlpha = 1
  }

  // contacts and free worlds
  function drawNetworkLayer(t) {
    const friendly = state.sim?.friendly ?? {}
    const contactWorlds = new Set((state.contacts ?? []).map((c) => c.systemId))
    for (const s of systems) {
      const x = sx(s.x)
      const y = sy(s.y)
      if (x < -30 || y < -30 || x > w + 30 || y > h + 30) continue
      if (friendly[s.id] && s.owner === 'independent') {
        ctx.strokeStyle = PHOSPHOR.bright
        ctx.lineWidth = 2
        ctx.globalAlpha = 0.7 + Math.sin(t * 2) * 0.3
        ctx.beginPath()
        ctx.arc(x, y, 11, 0, TAU)
        ctx.stroke()
        ctx.globalAlpha = 1
      }
      if (contactWorlds.has(s.id)) {
        ctx.fillStyle = PHOSPHOR.green
        ctx.beginPath()
        ctx.moveTo(x, y - 8)
        ctx.lineTo(x + 5, y - 3)
        ctx.lineTo(x, y + 2)
        ctx.lineTo(x - 5, y - 3)
        ctx.closePath()
        ctx.fill()
      }
    }
  }

  // cells and the hidden base: always marked, like jobs
  function drawRisingMarkers(t) {
    const r = state.resistance
    if (!r) return
    ctx.strokeStyle = '#2fd8a0'
    ctx.lineWidth = 1.6
    for (const c of r.cells) {
      const s = systems[c.systemId]
      const x = sx(s.x)
      const y = sy(s.y)
      ctx.globalAlpha = 0.65 + Math.sin(t * 3 + s.id) * 0.35
      ctx.beginPath()
      ctx.moveTo(x - 6, y - 6)
      ctx.lineTo(x + 6, y + 6)
      ctx.moveTo(x + 6, y - 6)
      ctx.lineTo(x - 6, y + 6)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    // counter-offensives: a red ring closing on the target
    const war = state.war
    for (const a of war?.assaults ?? []) {
      const s = systems[a.targetId]
      const pulse = (t * 0.8) % 1
      ctx.strokeStyle = '#ff4a3d'
      ctx.globalAlpha = 1 - pulse
      ctx.beginPath()
      ctx.arc(sx(s.x), sy(s.y), 8 + (1 - pulse) * 16, 0, Math.PI * 2)
      ctx.stroke()
    }
    // thrones that can be stormed
    for (const e of ['ashkur', 'nekhet']) {
      if (!war || war.fallen[e] || war.legit[e] > 35) continue
      const s = systems.find((x) => x.capital === e)
      ctx.strokeStyle = '#ffb000'
      ctx.globalAlpha = 0.6 + Math.sin(t * 4) * 0.4
      ctx.beginPath()
      ctx.arc(sx(s.x), sy(s.y), 14, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    ctx.strokeStyle = '#2fd8a0'
    if (r.base) {
      const s = systems[r.base.systemId]
      const x = sx(s.x)
      const y = sy(s.y)
      const k = r.base.built ? 10 : 8 + Math.sin(t * 4)
      ctx.beginPath()
      ctx.moveTo(x, y - k)
      ctx.lineTo(x + k, y)
      ctx.lineTo(x, y + k)
      ctx.lineTo(x - k, y)
      ctx.closePath()
      ctx.stroke()
    }
  }

  // job targets are always marked, whatever the layer
  function drawJobMarkers(t) {
    drawRisingMarkers(t)
    const jobs = state.missions?.active ?? []
    for (const m of jobs) {
      const s = systems[m.targetId]
      const x = sx(s.x)
      const y = sy(s.y)
      const r = 13 + Math.sin(t * 4) * 1.5
      ctx.strokeStyle = PHOSPHOR.amber
      ctx.lineWidth = 1.4
      ctx.beginPath()
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        ctx.moveTo(x + dx * r, y + dy * (r - 5))
        ctx.lineTo(x + dx * r, y + dy * r)
        ctx.lineTo(x + dx * (r - 5), y + dy * r)
      }
      ctx.stroke()
      ctx.font = '13px VT323, monospace'
      ctx.textAlign = 'center'
      ctx.fillStyle = PHOSPHOR.amber
      ctx.fillText('JOB', x, y + r + 11)
    }
  }

  function drawTerritory() {
    const { canvas: img, offset } = territory
    const size = (img.width / TERRITORY_SCALE) * cam.zoom
    ctx.drawImage(img, sx(-offset), sy(-offset), size, size)
  }

  function drawRange(here) {
    const r = state.fuel * cam.zoom
    if (r < 2) return
    ctx.save()
    ctx.fillStyle = 'rgba(51, 255, 102, 0.035)'
    ctx.strokeStyle = 'rgba(51, 255, 102, 0.45)'
    ctx.setLineDash([6, 6])
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(sx(here.x), sy(here.y), r, 0, TAU)
    ctx.fill()
    ctx.stroke()
    ctx.restore()

    // faint lanes to every system within range
    ctx.strokeStyle = 'rgba(51, 255, 102, 0.14)'
    ctx.beginPath()
    for (const id of reachable) {
      const s = systems[id]
      ctx.moveTo(sx(here.x), sy(here.y))
      ctx.lineTo(sx(s.x), sy(s.y))
    }
    ctx.stroke()
  }

  function drawStars() {
    const scale = clamp(cam.zoom / 7, 0.5, 1.9)
    const margin = 40
    ctx.globalCompositeOperation = 'lighter'
    for (const s of systems) {
      const x = sx(s.x)
      const y = sy(s.y)
      if (x < -margin || y < -margin || x > w + margin || y > h + margin)
        continue
      const size = (s.inhabited ? 9 : 5.5) * scale
      ctx.globalAlpha = s.inhabited ? 1 : 0.6
      ctx.drawImage(
        glowSprite(s.cls.colour),
        x - size / 2,
        y - size / 2,
        size,
        size,
      )
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'

    // allegiance rings round inhabited worlds, crowns on throne worlds
    for (const s of systems) {
      if (!s.inhabited) continue
      const x = sx(s.x)
      const y = sy(s.y)
      if (x < -margin || y < -margin || x > w + margin || y > h + margin)
        continue
      const colour = FACTIONS[s.owner].colour
      if (s.capital) {
        const d = 7 * scale + 3
        ctx.strokeStyle = colour
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(x, y - d)
        ctx.lineTo(x + d, y)
        ctx.lineTo(x, y + d)
        ctx.lineTo(x - d, y)
        ctx.closePath()
        ctx.stroke()
      } else if (cam.zoom > 2.5) {
        ctx.strokeStyle = rgba(colour, 0.8)
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(x, y, 2.6 * scale + 1.5, 0, TAU)
        ctx.stroke()
      }
    }
  }

  // Labels are placed in priority order and skipped if they'd overlap one already
  // drawn, so dense regions stay readable at any zoom
  function drawLabels(here) {
    const showNames = cam.zoom >= 5
    const showCodes = cam.zoom >= 18
    const offset = clamp(cam.zoom / 7, 0.5, 1.9) * 5 + 6
    const candidates = []
    for (const s of systems) {
      const x = sx(s.x)
      const y = sy(s.y)
      if (x < -60 || y < -20 || x > w + 20 || y > h + 20) continue
      let priority
      if (s.capital) priority = 100
      else if (s === here || s === selected) priority = 90
      else if (s.inhabited && showNames) priority = 10 + s.population
      else if (!s.inhabited && showCodes) priority = 0
      else continue
      candidates.push({ s, x, y, priority })
    }
    candidates.sort((a, b) => b.priority - a.priority)

    const placed = []
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    for (const { s, x, y } of candidates) {
      let font, colour, text
      if (s.capital) {
        font = '20px VT323, monospace'
        colour = FACTIONS[s.capital].colour
        text = s.name.toUpperCase()
      } else if (s.inhabited) {
        font = '16px VT323, monospace'
        colour =
          s === here || s === selected
            ? PHOSPHOR.bright
            : 'rgba(140, 255, 175, 0.78)'
        text = s.name
      } else {
        font = '14px VT323, monospace'
        colour =
          s === here || s === selected
            ? PHOSPHOR.bright
            : 'rgba(140, 255, 175, 0.32)'
        text = s.designation
      }
      ctx.font = font
      const lx = x + offset + (s.capital ? 4 : 0)
      const tw = ctx.measureText(text).width
      const box = { x0: lx - 2, x1: lx + tw + 2, y0: y - 8, y1: y + 8 }
      if (
        placed.some(
          (b) =>
            box.x0 < b.x1 && box.x1 > b.x0 && box.y0 < b.y1 && box.y1 > b.y0,
        )
      )
        continue
      placed.push(box)
      ctx.fillStyle = colour
      ctx.fillText(text, lx, y)
    }
  }

  function brackets(x, y, size, colour, lineWidth = 1.5) {
    const k = size * 0.45
    ctx.strokeStyle = colour
    ctx.lineWidth = lineWidth
    ctx.beginPath()
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      ctx.moveTo(x + dx * size, y + dy * (size - k))
      ctx.lineTo(x + dx * size, y + dy * size)
      ctx.lineTo(x + dx * (size - k), y + dy * size)
    }
    ctx.stroke()
  }

  function drawMarkers(t, here) {
    // route to the selected target
    if (selected && selected !== here) {
      const d = Math.hypot(selected.x - here.x, selected.y - here.y)
      const inRange = reachable.has(selected.id)
      const x0 = sx(here.x)
      const y0 = sy(here.y)
      const x1 = sx(selected.x)
      const y1 = sy(selected.y)
      ctx.save()
      ctx.strokeStyle = inRange ? PHOSPHOR.green : PHOSPHOR.amber
      ctx.lineWidth = 1.2
      if (!inRange) ctx.setLineDash([4, 5])
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x1, y1)
      ctx.stroke()
      ctx.restore()
      ctx.font = '16px VT323, monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'bottom'
      ctx.fillStyle = inRange ? PHOSPHOR.green : PHOSPHOR.amber
      ctx.fillText(`${d.toFixed(1)} LY`, (x0 + x1) / 2, (y0 + y1) / 2 - 4)
    }

    // you are here
    brackets(sx(here.x), sy(here.y), 11, PHOSPHOR.green)

    if (hovered && hovered !== selected && hovered !== here) {
      ctx.strokeStyle = 'rgba(166, 255, 191, 0.7)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(sx(hovered.x), sy(hovered.y), 8, 0, TAU)
      ctx.stroke()
    }

    // rotating target reticle
    if (selected && selected !== here) {
      const x = sx(selected.x)
      const y = sy(selected.y)
      const colour = reachable.has(selected.id)
        ? PHOSPHOR.bright
        : PHOSPHOR.amber
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(t * 0.8)
      ctx.strokeStyle = colour
      ctx.lineWidth = 1.4
      for (let i = 0; i < 4; i++) {
        ctx.rotate(TAU / 4)
        ctx.beginPath()
        ctx.arc(0, 0, 10, -0.45, 0.45)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(13, 0)
        ctx.lineTo(18, 0)
        ctx.stroke()
      }
      ctx.restore()
    }
  }

  function draw(now) {
    const t = now / 1000
    if (goal) {
      cam.x += (goal.x - cam.x) * 0.14
      cam.y += (goal.y - cam.y) * 0.14
      cam.zoom += (goal.zoom - cam.zoom) * 0.14
      if (
        Math.abs(goal.x - cam.x) < 0.01 &&
        Math.abs(goal.y - cam.y) < 0.01 &&
        Math.abs(goal.zoom - cam.zoom) < 0.01
      )
        goal = null
    }

    const here = systems[state.location]
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#010402'
    ctx.fillRect(0, 0, w, h)
    drawGrid()
    if (layer === 'territory') drawTerritory()
    else {
      ctx.globalAlpha = 0.35
      drawTerritory()
      ctx.globalAlpha = 1
    }
    if (layer === 'stability') drawStabilityLayer()
    drawRange(here)
    drawStars()
    drawLabels(here)
    if (layer === 'events') drawEventsLayer(t)
    if (layer === 'network') drawNetworkLayer(t)
    drawJobMarkers(t)
    drawMarkers(t, here)
  }

  function loop(now) {
    draw(now)
    if (running) raf = requestAnimationFrame(loop)
  }

  // ---------- input ----------

  let drag = null

  canvas.addEventListener('pointerdown', (e) => {
    drag = {
      x: e.clientX,
      y: e.clientY,
      camX: cam.x,
      camY: cam.y,
      moved: false,
    }
    canvas.setPointerCapture(e.pointerId)
  })

  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = e.clientX - drag.x
      const dy = e.clientY - drag.y
      if (!drag.moved && Math.hypot(dx, dy) > 4) drag.moved = true
      if (drag.moved) {
        goal = null
        cam.x = drag.camX - dx / cam.zoom
        cam.y = drag.camY - dy / cam.zoom
        canvas.style.cursor = 'grabbing'
        return
      }
    }
    const s = pickAt(e.clientX, e.clientY)
    if (s !== hovered) hovered = s
    canvas.style.cursor = s ? 'pointer' : 'crosshair'
    onHover?.(s, e.clientX, e.clientY)
  })

  canvas.addEventListener('pointerup', (e) => {
    if (drag && !drag.moved) {
      const s = pickAt(e.clientX, e.clientY)
      setSelected(s)
      onSelect?.(s)
    }
    drag = null
    canvas.style.cursor = 'crosshair'
  })

  canvas.addEventListener('pointerleave', () => {
    hovered = null
    onHover?.(null)
  })

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015))
    },
    { passive: false },
  )

  function zoomAt(px, py, factor) {
    goal = null
    const before = { x: wx(px), y: wy(py) }
    cam.zoom = clamp(cam.zoom * factor, MIN_ZOOM, MAX_ZOOM)
    cam.x = before.x - (px - w / 2) / cam.zoom
    cam.y = before.y - (py - h / 2) / cam.zoom
  }

  // ---------- lifecycle ----------

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    w = window.innerWidth
    h = window.innerHeight
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`
  }
  window.addEventListener('resize', resize)
  resize()

  function refresh() {
    const here = systems[state.location]
    reachable = new Set(
      systems
        .filter(
          (s) =>
            s !== here && Math.hypot(s.x - here.x, s.y - here.y) <= state.fuel,
        )
        .map((s) => s.id),
    )
  }

  function setSelected(s) {
    selected = s && s.id !== state.location ? s : null
  }

  refresh()

  return {
    start() {
      if (running) return
      running = true
      raf = requestAnimationFrame(loop)
    },
    stop() {
      running = false
      cancelAnimationFrame(raf)
    },
    refresh,
    // borders moved: redraw the cached territory image
    rebuildTerritory() {
      territory = buildTerritory()
    },
    cycleLayer() {
      layer = {
        territory: 'stability',
        stability: 'events',
        events: 'network',
        network: 'territory',
      }[layer]
      return layer
    },
    get layer() {
      return layer
    },
    setSelected,
    getSelected: () => selected,
    isReachable: (s) => reachable.has(s.id),
    centreOn(s, { zoom = cam.zoom, instant = false } = {}) {
      if (instant) {
        cam.x = s.x
        cam.y = s.y
        cam.zoom = zoom
        goal = null
      } else goal = { x: s.x, y: s.y, zoom }
    },
    zoomBy(factor) {
      zoomAt(w / 2, h / 2, factor)
    },
    overview() {
      goal = { x: 0, y: 0, zoom: Math.min(w, h) / (GALAXY_RADIUS * 2.15) }
    },
  }
}
