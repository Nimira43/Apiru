// Planet, ring and moon drawing lifted out of Starfield's systemView so the
// system chart now and the flight view later can share it.
import { TAU } from '../core/math.js'
import { rgba, shade } from './colour.js'

const wrap = (v) => ((((v + 1.6) % 3.2) + 3.2) % 3.2) - 1.6

export function drawRing(ctx, x, y, r, planet, back) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(planet.ringTilt)
  ctx.scale(1, 0.3)
  const [a0, a1] = back ? [Math.PI, TAU] : [0, Math.PI]
  ctx.strokeStyle = rgba(planet.ringColour, back ? 0.35 : 0.6)
  ctx.lineWidth = r * 0.5
  ctx.beginPath()
  ctx.arc(0, 0, r * 1.75, a0, a1)
  ctx.stroke()
  ctx.strokeStyle = rgba(planet.ringColour, back ? 0.15 : 0.3)
  ctx.lineWidth = r * 0.15
  ctx.beginPath()
  ctx.arc(0, 0, r * 2.2, a0, a1)
  ctx.stroke()
  ctx.restore()
}

// light: angle (radians) pointing from the planet towards its star
export function drawSurface(ctx, planet, x, y, r, light, time) {
  const [c0, c1] = planet.colours
  const spin = time * planet.spin

  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.clip()

  ctx.fillStyle = c0
  ctx.fillRect(x - r, y - r, r * 2, r * 2)

  if (planet.type === 'rocky') {
    ctx.fillStyle = c1
    for (const f of planet.features) {
      ctx.beginPath()
      ctx.ellipse(
        x + wrap(f.x + spin) * r,
        y + f.y * r,
        f.rx * r,
        f.ry * r,
        f.rot,
        0,
        TAU,
      )
      ctx.fill()
    }
    if (planet.living) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)'
      ctx.fillRect(x - r, y - r, r * 2, r * 0.22)
      ctx.fillRect(x - r, y + r * 0.82, r * 2, r * 0.18)
    }
  } else {
    for (const b of planet.bands) {
      ctx.fillStyle = rgba(planet.colours[b.c], b.a)
      ctx.fillRect(x - r, y + b.y * r, r * 2, b.h * r)
    }
    if (planet.storm) {
      const s = planet.storm
      ctx.fillStyle = shade(c1, -0.25)
      ctx.beginPath()
      ctx.ellipse(
        x + wrap(s.x + spin) * r,
        y + s.y * r,
        s.rx * r,
        s.ry * r,
        0,
        0,
        TAU,
      )
      ctx.fill()
    }
  }

  const lx = Math.cos(light)
  const ly = Math.sin(light)
  const g = ctx.createLinearGradient(
    x + lx * r,
    y + ly * r,
    x - lx * r,
    y - ly * r,
  )
  g.addColorStop(0, 'rgba(255, 255, 240, 0.22)')
  g.addColorStop(0.4, 'rgba(0, 0, 0, 0)')
  g.addColorStop(0.62, 'rgba(0, 0, 0, 0.55)')
  g.addColorStop(1, 'rgba(0, 0, 0, 0.88)')
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
  ctx.restore()

  if (planet.living) {
    ctx.lineWidth = 1.2
    ctx.strokeStyle = 'rgba(143, 208, 255, 0.55)'
    ctx.beginPath()
    ctx.arc(x, y, r + 0.8, 0, TAU)
    ctx.stroke()
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(143, 208, 255, 0.12)'
    ctx.beginPath()
    ctx.arc(x, y, r + 2.5, 0, TAU)
    ctx.stroke()
  }
}

export function drawMoonBody(ctx, moon, x, y, light) {
  const r = moon.radiusPx
  const g = ctx.createRadialGradient(
    x + Math.cos(light) * r * 0.5,
    y + Math.sin(light) * r * 0.5,
    0,
    x,
    y,
    r * 1.2,
  )
  g.addColorStop(0, moon.colour)
  g.addColorStop(1, shade(moon.colour, -0.7))
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}
