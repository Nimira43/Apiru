import { hashString } from '../core/rng.js'

// Screen-space parallax star layers plus a world-locked dust layer.
// Distant layers barely move; in cruise every layer streaks with your velocity.
const LAYERS = [
  { factor: 0.002, cell: 180, count: 3, size: 1, alpha: 0.35 },
  { factor: 0.005, cell: 220, count: 3, size: 1.2, alpha: 0.5 },
  { factor: 0.012, cell: 260, count: 2, size: 1.6, alpha: 0.7 },
]
const DUST_CELL = 600 // world units

// cheap deterministic 0..1 values from integers
function rand(a, b, c) {
  return (hashString(`${a},${b},${c}`) % 10000) / 10000
}

export function drawStarfield(ctx, w, h, cam, velocity, streak) {
  ctx.fillStyle = '#d8ffe2'
  ctx.strokeStyle = '#d8ffe2'
  const speed = Math.hypot(velocity.x, velocity.y)

  for (const [li, layer] of LAYERS.entries()) {
    const ox = cam.x * layer.factor
    const oy = cam.y * layer.factor
    const c = layer.cell
    const x0 = Math.floor(ox / c)
    const y0 = Math.floor(oy / c)
    const sl = streak ? Math.min(220, speed * layer.factor * 0.08) : 0
    const ux = speed ? velocity.x / speed : 0
    const uy = speed ? velocity.y / speed : 0

    ctx.globalAlpha = layer.alpha
    ctx.lineWidth = layer.size
    if (sl > 1) ctx.beginPath()
    for (let gx = x0; gx <= x0 + Math.ceil(w / c) + 1; gx++) {
      for (let gy = y0; gy <= y0 + Math.ceil(h / c) + 1; gy++) {
        for (let k = 0; k < layer.count; k++) {
          const px = gx * c + rand(gx, gy, k * 7 + li) * c - ox
          const py = gy * c + rand(gy, gx, k * 13 + li) * c - oy
          if (sl > 1) {
            ctx.moveTo(px, py)
            ctx.lineTo(px - ux * sl, py - uy * sl)
          } else ctx.fillRect(px, py, layer.size, layer.size)
        }
      }
    }
    if (sl > 1) ctx.stroke()
  }
  ctx.globalAlpha = 1
}

// Specks fixed in world space: your only sense of motion out in the empty dark
export function drawDust(ctx, w, h, cam) {
  if (cam.zoom < 0.12) return
  const fade = Math.min(1, (cam.zoom - 0.12) / 0.25)
  const x0 = Math.floor((cam.x - w / 2 / cam.zoom) / DUST_CELL)
  const y0 = Math.floor((cam.y - h / 2 / cam.zoom) / DUST_CELL)
  const x1 = Math.floor((cam.x + w / 2 / cam.zoom) / DUST_CELL)
  const y1 = Math.floor((cam.y + h / 2 / cam.zoom) / DUST_CELL)
  ctx.fillStyle = 'rgba(166, 255, 191, 0.5)'
  ctx.globalAlpha = fade * 0.5
  for (let gx = x0; gx <= x1; gx++) {
    for (let gy = y0; gy <= y1; gy++) {
      for (let k = 0; k < 2; k++) {
        const wx = (gx + rand(gx, gy, 90 + k)) * DUST_CELL
        const wy = (gy + rand(gy, gx, 50 + k)) * DUST_CELL
        const sx = (wx - cam.x) * cam.zoom + w / 2
        const sy = (wy - cam.y) * cam.zoom + h / 2
        ctx.fillRect(sx, sy, 1.5, 1.5)
      }
    }
  }
  ctx.globalAlpha = 1
}
