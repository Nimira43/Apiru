import { clamp } from '../core/math.js'
import { SHIP, CRUISE } from './constants.js'

export function createPlayer() {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    assist: true,
    cruise: 'off', // 'off' | 'spooling' | 'on'
    spool: 0,
    cruiseSpeed: 0,
    thrust: 0, // 0..1 for the engine flame
    alive: true,
  }
}

export const speedOf = (p) => Math.hypot(p.vx, p.vy)

function capSpeed(p, max) {
  const s = speedOf(p)
  if (s > max) {
    p.vx *= max / s
    p.vy *= max / s
  }
}

// One step of flight. env: { massLocked, cruiseCap }
// Returns an event string when something notable happens ('engaged', 'dropped').
export function updatePlayer(p, input, dt, env) {
  const turn = input.axis(['a', 'arrowleft'], ['d', 'arrowright'])
  const throttle = input.axis(['s', 'arrowdown'], ['w', 'arrowup'])
  const strafe = input.axis(['q'], ['e'])
  const fx = Math.cos(p.angle)
  const fy = Math.sin(p.angle)
  let event = null

  if (p.cruise === 'spooling') {
    p.spool += dt
    if (env.massLocked) {
      p.cruise = 'off'
      event = 'blocked'
    } else if (p.spool >= CRUISE.spool) {
      p.cruise = 'on'
      p.cruiseSpeed = Math.max(speedOf(p), CRUISE.min)
      event = 'engaged'
    }
  }

  if (p.cruise === 'on') {
    if (env.massLocked) return dropOut(p, 'dropped')
    p.angle += turn * CRUISE.turnRate * dt
    // hold S to crawl at minimum cruise; otherwise run as fast as proximity allows
    const desired = throttle < 0 ? CRUISE.min : env.cruiseCap
    const rate = desired > p.cruiseSpeed ? CRUISE.accel : CRUISE.decel
    p.cruiseSpeed += (desired - p.cruiseSpeed) * Math.min(1, dt * rate)
    p.vx = Math.cos(p.angle) * p.cruiseSpeed
    p.vy = Math.sin(p.angle) * p.cruiseSpeed
    p.thrust = 1
  } else {
    // the hull you fly scales the base flight model
    const k = p.stats ?? { thrust: 1, turn: 1, speed: 1 }
    p.angle += turn * SHIP.turnRate * k.turn * dt
    const accel =
      throttle > 0
        ? SHIP.thrust * k.thrust
        : throttle < 0
          ? -SHIP.reverse * k.thrust
          : 0
    const rx = -fy
    const ry = fx
    p.vx += (fx * accel + rx * strafe * SHIP.strafe * k.thrust) * dt
    p.vy += (fy * accel + ry * strafe * SHIP.strafe * k.thrust) * dt

    if (p.assist) {
      // split velocity into forward and sideways, damp what you didn't ask for
      let fwd = p.vx * fx + p.vy * fy
      let side = p.vx * rx + p.vy * ry
      if (!strafe) side -= side * Math.min(1, SHIP.assistDamp * dt)
      if (!throttle) fwd -= fwd * Math.min(1, SHIP.brake * dt)
      p.vx = fx * fwd + rx * side
      p.vy = fy * fwd + ry * side
      capSpeed(p, SHIP.maxSpeed * k.speed)
    } else {
      capSpeed(p, SHIP.maxSpeedFree * k.speed)
    }
    p.thrust = throttle > 0 ? 1 : Math.abs(strafe) * 0.4
  }

  p.x += p.vx * dt
  p.y += p.vy * dt
  return event
}

export function dropOut(p, event = 'dropped') {
  p.cruise = 'off'
  p.spool = 0
  const speed = clamp(p.cruiseSpeed, 0, CRUISE.dropSpeed)
  p.vx = Math.cos(p.angle) * speed
  p.vy = Math.sin(p.angle) * speed
  return event
}
