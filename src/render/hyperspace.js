import { TAU, easeIn } from '../core/math.js'

const DURATION = 1900
const FLASH_AT = 0.72

// Witch-space tunnel: streaks accelerate outward, a white flash, then fade.
// onFlash fires under cover of the flash, which is when the jump really happens.
export function playHyperspace(canvas, { onFlash } = {}) {
  const ctx = canvas.getContext('2d')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = window.innerWidth
  const h = window.innerHeight
  canvas.width = Math.round(w * dpr)
  canvas.height = Math.round(h * dpr)
  canvas.style.width = `${w}px`
  canvas.style.height = `${h}px`
  canvas.style.display = 'block'

  const streaks = Array.from({ length: 260 }, () => ({
    a: Math.random() * TAU,
    d: Math.random() * 0.9 + 0.05,
    v: Math.random() * 0.6 + 0.4,
    hue: Math.random() < 0.15 ? '#ffb000' : '#33ff66',
  }))
  const cx = w / 2
  const cy = h / 2
  const maxR = Math.hypot(cx, cy)
  let flashed = false

  return new Promise((resolve) => {
    const start = performance.now()
    function frame(now) {
      const p = Math.min(1, (now - start) / DURATION)
      const speed = easeIn(Math.min(1, p / FLASH_AT))

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = `rgba(1, 4, 2, ${0.35 + speed * 0.4})`
      ctx.fillRect(0, 0, w, h)

      ctx.globalCompositeOperation = 'lighter'
      for (const s of streaks) {
        s.d += s.v * (0.002 + speed * 0.05)
        if (s.d > 1.2) s.d = 0.02
        const r0 = s.d * maxR
        const r1 = r0 + (4 + speed * 160) * s.v * s.d
        ctx.strokeStyle = s.hue
        ctx.globalAlpha = Math.min(1, s.d * 1.6)
        ctx.lineWidth = 0.6 + s.d * 1.6
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0)
        ctx.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1)
        ctx.stroke()
      }
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'

      if (p >= FLASH_AT) {
        if (!flashed) {
          flashed = true
          onFlash?.()
        }
        // after the flash the tunnel is gone: fade the white out over the new map
        const f = 1 - (p - FLASH_AT) / (1 - FLASH_AT)
        ctx.clearRect(0, 0, w, h)
        ctx.fillStyle = `rgba(210, 255, 225, ${f})`
        ctx.fillRect(0, 0, w, h)
      }

      if (p < 1) requestAnimationFrame(frame)
      else {
        canvas.style.display = 'none'
        resolve()
      }
    }
    requestAnimationFrame(frame)
  })
}
