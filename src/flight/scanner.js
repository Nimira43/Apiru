import { TAU, clamp } from '../core/math.js'
import { FACTIONS } from '../data/factions.js'
import { PHOSPHOR } from '../render/colour.js'
import { SCANNER_RANGE } from './constants.js'

const RADIUS = 84

export const formatDistance = (d) =>
  d >= 100000
    ? `${(d / 1000).toFixed(0)}K`
    : d >= 1000
      ? `${(d / 1000).toFixed(1)}K`
      : `${Math.round(d)}`

// Heading-up radar at the bottom centre of the screen
export function drawScanner(
  ctx,
  w,
  h,
  { player, space, ships, nav, cruising },
) {
  const cx = w / 2
  const cy = h - RADIUS - 46
  const range = cruising ? SCANNER_RANGE.cruise : SCANNER_RANGE.normal
  const rot = -player.angle - Math.PI / 2 // so the ship's nose points up

  ctx.save()
  ctx.fillStyle = 'rgba(1, 9, 4, 0.82)'
  ctx.strokeStyle = 'rgba(51, 255, 102, 0.35)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(cx, cy, RADIUS, 0, TAU)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(51, 255, 102, 0.12)'
  for (const f of [1 / 3, 2 / 3]) {
    ctx.beginPath()
    ctx.arc(cx, cy, RADIUS * f, 0, TAU)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(cx - RADIUS, cy)
  ctx.lineTo(cx + RADIUS, cy)
  ctx.moveTo(cx, cy - RADIUS)
  ctx.lineTo(cx, cy + RADIUS)
  ctx.stroke()

  // clip blips to the dish
  ctx.beginPath()
  ctx.arc(cx, cy, RADIUS - 1, 0, TAU)
  ctx.clip()

  const project = (x, y, pin = false) => {
    const dx = x - player.x
    const dy = y - player.y
    const c = Math.cos(rot)
    const s = Math.sin(rot)
    let rx = (dx * c - dy * s) / range
    let ry = (dx * s + dy * c) / range
    const d = Math.hypot(rx, ry)
    if (d > 1) {
      if (!pin) return null
      rx /= d
      ry /= d
    }
    // gentle compression so near contacts aren't crammed into the centre
    const k =
      Math.sqrt(Math.min(1, Math.hypot(rx, ry))) / (Math.hypot(rx, ry) || 1)
    return {
      x: cx + rx * k * (RADIUS - 6),
      y: cy + ry * k * (RADIUS - 6),
      edge: d > 1,
    }
  }

  // bodies
  for (const b of [space.star, ...space.bodies]) {
    const p = project(b.x, b.y, b.kind === 'star' || b.mainWorld)
    if (!p) continue
    ctx.fillStyle =
      b.kind === 'star'
        ? PHOSPHOR.amber
        : b.mainWorld
          ? PHOSPHOR.bright
          : 'rgba(51, 255, 102, 0.55)'
    const size = b.kind === 'star' ? 4 : b.kind === 'planet' ? 3 : 2
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.edge ? 2 : size, 0, TAU)
    ctx.fill()
  }

  // station
  if (space.station) {
    const p = project(space.station.x, space.station.y, true)
    ctx.strokeStyle = PHOSPHOR.green
    ctx.strokeRect(p.x - 3, p.y - 3, 6, 6)
  }

  // ships: faction-coloured triangles pointing along their heading
  for (const s of ships) {
    if (s.stowed) continue
    const p = project(s.x, s.y)
    if (!p) continue
    const a = s.angle + rot
    ctx.fillStyle = FACTIONS[s.faction].colour
    ctx.beginPath()
    ctx.moveTo(p.x + Math.cos(a) * 5, p.y + Math.sin(a) * 5)
    ctx.lineTo(p.x + Math.cos(a + 2.5) * 4, p.y + Math.sin(a + 2.5) * 4)
    ctx.lineTo(p.x + Math.cos(a - 2.5) * 4, p.y + Math.sin(a - 2.5) * 4)
    ctx.closePath()
    ctx.fill()
    // anything hunting you blinks red; raiders are always marked
    const hostile =
      (s.mode === 'attack' && s.target?.isPlayer) || s.role === 'pirate'
    if (hostile && Math.floor(performance.now() / 250) % 2 === 0) {
      ctx.strokeStyle = PHOSPHOR.red
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.arc(p.x, p.y, 7, 0, TAU)
      ctx.stroke()
    }
  }

  // nav target bracket
  if (nav) {
    const p = project(nav.x, nav.y, true)
    ctx.strokeStyle = PHOSPHOR.bright
    ctx.lineWidth = 1
    ctx.strokeRect(p.x - 6, p.y - 6, 12, 12)
  }
  ctx.restore()

  // you
  ctx.fillStyle = PHOSPHOR.green
  ctx.beginPath()
  ctx.moveTo(cx, cy - 6)
  ctx.lineTo(cx - 4, cy + 4)
  ctx.lineTo(cx + 4, cy + 4)
  ctx.closePath()
  ctx.fill()

  ctx.font = '14px VT323, monospace'
  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(51, 255, 102, 0.55)'
  ctx.fillText(`RANGE ${formatDistance(range)}`, cx, cy + RADIUS + 14)
}

// Bracket the nav target on screen, or point at it from the screen edge
export function drawNavMarker(ctx, w, h, cam, player, nav) {
  if (!nav) return
  const sx = (nav.x - cam.x) * cam.zoom + w / 2
  const sy = (nav.y - cam.y) * cam.zoom + h / 2
  const dist = Math.max(
    0,
    Math.hypot(nav.x - player.x, nav.y - player.y) - (nav.r ?? 0),
  )
  const label = `${nav.name.toUpperCase()} · ${formatDistance(dist)}`
  const margin = 40
  ctx.font = '16px VT323, monospace'
  ctx.strokeStyle = PHOSPHOR.bright
  ctx.fillStyle = PHOSPHOR.bright
  ctx.lineWidth = 1.2

  if (sx > margin && sx < w - margin && sy > margin && sy < h - margin - 200) {
    const r = clamp((nav.r ?? 20) * cam.zoom + 10, 14, 400)
    const k = Math.min(10, r * 0.4)
    ctx.beginPath()
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      ctx.moveTo(sx + dx * r, sy + dy * (r - k))
      ctx.lineTo(sx + dx * r, sy + dy * r)
      ctx.lineTo(sx + dx * (r - k), sy + dy * r)
    }
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.fillText(label, sx, sy - r - 8)
    return
  }

  // off screen: arrow on the edge
  const a = Math.atan2(sy - h / 2, sx - w / 2)
  const ex = clamp(w / 2 + Math.cos(a) * w, margin, w - margin)
  // keep clear of the system banner (top left) and the HUD (bottom)
  const ey = clamp(h / 2 + Math.sin(a) * h, 110, h - 200)
  ctx.save()
  ctx.translate(ex, ey)
  ctx.rotate(a)
  ctx.beginPath()
  ctx.moveTo(12, 0)
  ctx.lineTo(-6, -8)
  ctx.lineTo(-2, 0)
  ctx.lineTo(-6, 8)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.textAlign = ex > w / 2 ? 'right' : 'left'
  ctx.fillText(
    label,
    ex + (ex > w / 2 ? -18 : 18),
    ey + (ey > h / 2 ? -14 : 22),
  )
}
