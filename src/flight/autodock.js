import { clamp } from '../core/math.js'
import { SHIP, STATION } from './constants.js'
import { toLocal, surfaceVelocity, approachPoint } from './station.js'

const LANE = 650 
const ACCEL = 320 
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a))

export function createAutodock() {
  let phase = 'approach' 

  return {
    reset() {
      phase = 'approach'
    },
    get phase() {
      return phase
    },
    step(p, st, dt) {
      const inward = st.angle + Math.PI
      let want 
      let heading

      if (phase === 'approach') {
        let target = approachPoint(st, LANE)
        const pa = Math.atan2(p.y - st.y, p.x - st.x)
        const ta = Math.atan2(target.y - st.y, target.x - st.x)
        const gap = wrapAngle(ta - pa)
        if (Math.abs(gap) > 0.45) {
          const r = Math.max(
            STATION.radius + LANE,
            Math.hypot(p.x - st.x, p.y - st.y),
          )
          const a = pa + Math.sign(gap) * 0.45
          target = { x: st.x + Math.cos(a) * r, y: st.y + Math.sin(a) * r }
        }
        const dx = target.x - p.x
        const dy = target.y - p.y
        const d = Math.hypot(dx, dy) || 1
        const speed = Math.min(260, d * 0.8)
        const sv = surfaceVelocity(st, target.x, target.y)
        want = { x: (dx / d) * speed + sv.x, y: (dy / d) * speed + sv.y }
        heading = d > 180 ? Math.atan2(dy, dx) : inward
        if (Math.abs(gap) <= 0.45 && d < 70) phase = 'align'
      } else {
        const local = toLocal(st, p.x, p.y)
        const sv = surfaceVelocity(st, p.x, p.y)
        const err = wrapAngle(p.angle - inward)
        const ox = Math.cos(st.angle)
        const oy = Math.sin(st.angle)
        const lx = -oy 
        const ly = ox
        const lateral = -local.y * 2
        const inSpeed = Math.abs(err) < 0.1 ? 60 : 0
        const hold = inSpeed ? 0 : (STATION.radius + LANE - local.x) * 1.2
        want = {
          x: sv.x + lx * lateral + ox * (hold - inSpeed),
          y: sv.y + ly * lateral + oy * (hold - inSpeed),
        }
        heading = inward
      }

      const diff = wrapAngle(heading - p.angle)
      p.angle += clamp(diff, -SHIP.turnRate * dt, SHIP.turnRate * dt)

      const dvx = want.x - p.vx
      const dvy = want.y - p.vy
      const dv = Math.hypot(dvx, dvy)
      const max = ACCEL * dt
      const k = dv > max ? max / dv : 1
      p.vx += dvx * k
      p.vy += dvy * k
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.thrust = dv > 20 ? 0.8 : 0.2
    },
  }
}
