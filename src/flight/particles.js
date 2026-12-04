import { TAU } from '../core/math.js'

// Simple additive particles in world space: sparks, explosions, exhaust
export function createParticles() {
  let items = []

  return {
    burst(
      x,
      y,
      {
        count = 30,
        speed = 200,
        life = 1.2,
        colours = ['#ffb000', '#ff4a3d', '#ffffff'],
        size = 3,
        vx = 0,
        vy = 0,
      } = {},
    ) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * TAU
        const v = speed * (0.2 + Math.random() * 0.8)
        items.push({
          x,
          y,
          vx: vx + Math.cos(a) * v,
          vy: vy + Math.sin(a) * v,
          life: life * (0.5 + Math.random() * 0.5),
          max: life,
          colour: colours[i % colours.length],
          size: size * (0.5 + Math.random()),
        })
      }
    },
    update(dt) {
      for (const p of items) {
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vx *= 1 - dt * 0.8
        p.vy *= 1 - dt * 0.8
        p.life -= dt
      }
      items = items.filter((p) => p.life > 0)
    },
    draw(ctx, pixel) {
      if (!items.length) return
      ctx.globalCompositeOperation = 'lighter'
      for (const p of items) {
        ctx.globalAlpha = Math.max(0, p.life / p.max)
        ctx.fillStyle = p.colour
        const s = Math.max(p.size, 1.5 * pixel)
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s)
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    },
    clear() {
      items = []
    },
  }
}
