import { TAU } from '../core/math.js'
import { rgba, shade, glowSprite } from './colour.js'
import { drawSurface, drawRing, drawMoonBody } from './planets.js'
import { STATION } from '../flight/constants.js'

// All functions draw in world coordinates (the caller has applied the camera).
// pixel = world units per screen pixel.

export function drawStar(ctx, star, time) {
  const { x, y, r, colour } = star
  const pulse = 1 + Math.sin(time * 1.3) * 0.015
  const corona = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 6 * pulse)
  corona.addColorStop(0, rgba(colour, 0.55))
  corona.addColorStop(0.18, rgba(colour, 0.18))
  corona.addColorStop(0.5, rgba(colour, 0.05))
  corona.addColorStop(1, rgba(colour, 0))
  ctx.fillStyle = corona
  ctx.beginPath()
  ctx.arc(x, y, r * 6 * pulse, 0, TAU)
  ctx.fill()

  const core = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, 0, x, y, r)
  core.addColorStop(0, '#ffffff')
  core.addColorStop(0.6, shade(colour, 0.35))
  core.addColorStop(1, colour)
  ctx.fillStyle = core
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}

export function drawPlanet(ctx, body, time) {
  const { x, y, r, data } = body
  const light = Math.atan2(-y, -x) // towards the star at the origin
  if (data.rings) drawRing(ctx, x, y, r, data, true)
  drawSurface(ctx, data, x, y, r, light, time * 0.02)
  if (data.rings) drawRing(ctx, x, y, r, data, false)
}

export function drawMoon(ctx, body) {
  const light = Math.atan2(-body.y, -body.x)
  drawMoonBody(
    ctx,
    { colour: body.data.colour, radiusPx: body.r },
    body.x,
    body.y,
    light,
  )
}

const STATION_STYLES = {
  ashkur: {
    hull: '#1b1e22',
    line: '#7d838c',
    inner: '#2a2e34',
    light: '#ff3b2a',
    slotLight: '#ff7a3a',
  },
  nekhet: {
    hull: '#e6dec8',
    line: '#c9a24a',
    inner: '#2f5fa8',
    light: '#fff1c0',
    slotLight: '#9fc4ff',
  },
  apiru: {
    hull: '#0f1f19',
    line: '#2fd8a0',
    inner: '#163329',
    light: '#33ff66',
    slotLight: '#a6ffbf',
  },
  independent: {
    hull: '#18201b',
    line: '#6f8f78',
    inner: '#232e26',
    light: '#7dff9a',
    slotLight: '#ffd27a',
  },
}

function octagon(ctx, r) {
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16
    const px = Math.cos(a) * r
    const py = Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

// Octagonal station with a docking slot cut along local +x
export function drawStation(ctx, st, time, pixel, { cleared = false } = {}) {
  const s = STATION_STYLES[st.faction] ?? STATION_STYLES.independent
  const R = STATION.radius
  const W = STATION.slotHalfWidth
  const lw = 1.3 * pixel

  ctx.save()
  ctx.translate(st.x, st.y)
  ctx.rotate(st.angle)

  // hull
  octagon(ctx, R)
  ctx.fillStyle = s.hull
  ctx.fill()
  ctx.strokeStyle = s.line
  ctx.lineWidth = lw * 1.5
  ctx.stroke()

  // structural rings and spokes
  ctx.lineWidth = lw
  ctx.globalAlpha = 0.7
  octagon(ctx, R * 0.72)
  ctx.stroke()
  ctx.beginPath()
  for (let i = 1; i < 8; i++) {
    const a = (i / 8) * TAU
    ctx.moveTo(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3)
    ctx.lineTo(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9)
  }
  ctx.stroke()
  ctx.globalAlpha = 1

  // hub
  ctx.fillStyle = s.inner
  ctx.beginPath()
  ctx.arc(0, 0, R * 0.26, 0, TAU)
  ctx.fill()
  ctx.stroke()

  // slot: a dark channel from the rim to the bay
  ctx.fillStyle = '#000'
  ctx.fillRect(
    R * STATION.slotDepth,
    -W,
    R * (1 - STATION.slotDepth) + 2,
    W * 2,
  )
  ctx.strokeStyle = s.line
  ctx.strokeRect(R * STATION.slotDepth, -W, R * (1 - STATION.slotDepth), W * 2)

  // slot lights chase inward when docking is cleared
  ctx.globalCompositeOperation = 'lighter'
  const lights = 6
  for (let i = 0; i < lights; i++) {
    const t = i / (lights - 1)
    const lx = R * (0.98 - t * (0.98 - STATION.slotDepth - 0.04))
    const phase = (time * 1.6 - t) % 1
    const on = cleared ? (phase < 0.35 ? 1 : 0.25) : 0.35
    ctx.globalAlpha = on
    for (const side of [-1, 1]) {
      ctx.drawImage(
        glowSprite(cleared ? '#33ff66' : s.slotLight),
        lx - 9,
        side * (W + 4) - 9,
        18,
        18,
      )
    }
  }

  // corner beacons
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 2 + i)
    ctx.drawImage(
      glowSprite(s.light),
      Math.cos(a) * R - 10,
      Math.sin(a) * R - 10,
      20,
      20,
    )
  }
  ctx.restore()
}
