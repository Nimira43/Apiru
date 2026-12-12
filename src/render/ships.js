// Vector hulls, nose pointing along +x. Each faction has a distinct silhouette
// and colours so you can read a contact before its name comes up.
import { glowSprite } from './colour.js'

export const HULLS = {
  player: {
    points: [
      [15, 0],
      [-9, -11],
      [-4, -4],
      [-11, 0],
      [-4, 4],
      [-9, 11],
    ],
    details: [
      [
        [-4, -4],
        [5, 0],
        [-4, 4],
      ],
    ],
    fill: 'rgba(51, 255, 102, 0.1)',
    stroke: '#33ff66',
    engines: [[-11, 0]],
    flame: '#9dffb4',
    lights: [],
  },
  // Hegemony: heavy armoured wedge, two red "eyes" at the bow
  ashkur: {
    points: [
      [17, 0],
      [5, -9],
      [-11, -13],
      [-15, -6],
      [-15, 6],
      [-11, 13],
      [5, 9],
    ],
    details: [
      [
        [5, -9],
        [-2, 0],
        [5, 9],
      ],
      [
        [-11, -13],
        [-7, 0],
        [-11, 13],
      ],
    ],
    fill: '#1d2025',
    stroke: '#8a9098',
    engines: [
      [-15, -3],
      [-15, 3],
    ],
    flame: '#ff7a3a',
    lights: [
      [10, -3, '#ff3b2a'],
      [10, 3, '#ff3b2a'],
    ],
  },
  // Temple: long and ornate, white and gold with a lapis spine
  nekhet: {
    points: [
      [21, 0],
      [9, -4],
      [-5, -6],
      [-14, -11],
      [-12, -3],
      [-17, 0],
      [-12, 3],
      [-14, 11],
      [-5, 6],
      [9, 4],
    ],
    details: [
      [
        [17, 0],
        [-12, 0],
      ],
    ],
    detailStroke: '#4f7fd0',
    fill: 'rgba(236, 228, 206, 0.85)',
    stroke: '#d8b25a',
    engines: [[-17, 0]],
    flame: '#cfe3ff',
    lights: [
      [-14, -11, '#fff1c0'],
      [-14, 11, '#fff1c0'],
    ],
  },
  // ʿApiru: the player's lines, in alliance green, with a beacon on the spine
  apiru: {
    points: [
      [15, 0],
      [-9, -11],
      [-4, -4],
      [-11, 0],
      [-4, 4],
      [-9, 11],
    ],
    details: [
      [
        [-4, -4],
        [5, 0],
        [-4, 4],
      ],
    ],
    fill: 'rgba(47, 216, 160, 0.12)',
    stroke: '#2fd8a0',
    engines: [[-11, 0]],
    flame: '#a6ffbf',
    lights: [[-2, 0, '#33ff66']],
  },
  // Raiders: jagged, mismatched plating, scavenged guns
  pirate: {
    points: [
      [16, 0],
      [6, -5],
      [9, -11],
      [-4, -7],
      [-13, -12],
      [-10, -3],
      [-15, 0],
      [-10, 4],
      [-14, 10],
      [-3, 7],
      [7, 9],
      [5, 4],
    ],
    details: [
      [
        [9, -11],
        [12, -11],
      ],
      [
        [7, 9],
        [11, 9],
      ],
    ],
    fill: '#24170f',
    stroke: '#c8722e',
    engines: [[-15, 0]],
    flame: '#ffb000',
    lights: [[6, 0, '#ff6a2a']],
  },
  // Free traders: boxy, patched, asymmetrical
  independent: {
    points: [
      [13, 0],
      [9, -7],
      [-9, -9],
      [-13, -3],
      [-12, 5],
      [-8, 10],
      [7, 6],
    ],
    details: [
      [
        [9, -7],
        [4, 1],
        [7, 6],
      ],
    ],
    fill: '#18201b',
    stroke: '#9db5a3',
    engines: [[-13, 0]],
    flame: '#ffd27a',
    lights: [[-8, 10, '#7dff9a']],
  },
}

function path(ctx, pts, close = true) {
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  if (close) ctx.closePath()
}

// scale: world units per hull unit (≥ 1, raised when zoomed out so ships stay visible)
// pixel: world units per screen pixel, so line widths stay crisp at any zoom
export function drawShip(
  ctx,
  hull,
  x,
  y,
  angle,
  scale,
  { thrust = 0, time = 0, alpha = 1, pixel = 1 } = {},
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.scale(scale, scale)
  ctx.globalAlpha = alpha
  const lw = (1.3 * pixel) / scale

  // engine flame
  if (thrust > 0) {
    const flicker = 0.75 + Math.sin(time * 40) * 0.15 + Math.random() * 0.1
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = hull.flame
    for (const [ex, ey] of hull.engines) {
      const len = (6 + 10 * thrust) * flicker
      ctx.globalAlpha = alpha * 0.85
      ctx.beginPath()
      ctx.moveTo(ex, ey - 2.4)
      ctx.lineTo(ex - len, ey)
      ctx.lineTo(ex, ey + 2.4)
      ctx.closePath()
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = alpha
  }

  // hull: soft glow pass, then crisp line
  ctx.fillStyle = hull.fill
  path(ctx, hull.points)
  ctx.fill()
  ctx.lineJoin = 'round'
  ctx.strokeStyle = hull.stroke
  ctx.globalAlpha = alpha * 0.25
  ctx.lineWidth = lw * 4
  ctx.stroke()
  ctx.globalAlpha = alpha
  ctx.lineWidth = lw
  ctx.stroke()

  ctx.strokeStyle = hull.detailStroke ?? hull.stroke
  ctx.globalAlpha = alpha * 0.6
  for (const d of hull.details) {
    path(ctx, d, false)
    ctx.stroke()
  }

  // running lights
  ctx.globalCompositeOperation = 'lighter'
  for (const [lx, ly, colour] of hull.lights) {
    ctx.globalAlpha = alpha * (0.75 + Math.sin(time * 3 + lx) * 0.25)
    ctx.drawImage(glowSprite(colour), lx - 5, ly - 5, 10, 10)
  }
  ctx.restore()
}
