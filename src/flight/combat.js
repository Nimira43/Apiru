// Bolts, damage, explosions and floating cargo. Ships (player and NPC) share one
// damage model: shields soak hits and recharge after a pause; hull is what's left.
import { TAU } from '../core/math.js'
import { glowSprite } from '../render/colour.js'
import { COMMODITY } from '../data/commodities.js'

const BOLT_COLOURS = {
  player: '#33ff66',
  ashkur: '#ff3b2a',
  nekhet: '#ffd27a',
  independent: '#ffb000',
  apiru: '#2fd8a0',
}

const SHIP_HIT_RADIUS = 16
const PLAYER_HIT_RADIUS = 11
const SCOOP_RADIUS = 45

// Distance from point (px, py) to the segment a→b. Bolts move fast enough to skip
// clean over a ship between frames, so hits are tested along the whole path.
function segmentDistance(ax, ay, bx, by, px, py) {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return Math.hypot(ax + dx * t - px, ay + dy * t - py)
}

export function createCombat({ particles }) {
  let bolts = []
  let canisters = []
  let flashes = [] // shield-hit rings

  // shooter: 'player' or an NPC ship; target: 'player', a ship, or null (anything)
  function fire(
    shooter,
    { x, y, angle, vx = 0, vy = 0 },
    weapon,
    faction,
    target = null,
  ) {
    bolts.push({
      x,
      y,
      vx: vx + Math.cos(angle) * weapon.speed,
      vy: vy + Math.sin(angle) * weapon.speed,
      life: weapon.life,
      damage: weapon.damage,
      shooter,
      target,
      colour: BOLT_COLOURS[shooter === 'player' ? 'player' : faction],
    })
  }

  // Apply damage to anything with { shield, hull }. Returns true if destroyed.
  function damage(victim, amount, hullScale = 1) {
    victim.lastHit = 0
    const soaked = Math.min(victim.shield, amount)
    victim.shield -= soaked
    const rest = amount - soaked
    if (soaked > 0) flashes.push({ who: victim, life: 0.25 })
    if (rest > 0) victim.hull -= rest * hullScale
    return victim.hull <= 0
  }

  function explode(x, y, vx = 0, vy = 0, big = false) {
    particles.burst(x, y, {
      count: big ? 90 : 45,
      speed: big ? 260 : 200,
      life: big ? 1.8 : 1.3,
      size: big ? 4 : 3,
      vx: vx * 0.3,
      vy: vy * 0.3,
    })
    particles.burst(x, y, {
      count: big ? 30 : 15,
      speed: 70,
      life: 2.2,
      size: 5,
      colours: ['#ffffff', '#ffb000'],
    })
  }

  function dropCargo(x, y, items, vx = 0, vy = 0, grace = 0) {
    for (const { id, qty } of items) {
      if (!qty) continue
      const a = Math.random() * TAU
      canisters.push({
        id,
        qty,
        x,
        y,
        vx: vx * 0.3 + Math.cos(a) * 40,
        vy: vy * 0.3 + Math.sin(a) * 40,
        spin: Math.random() * TAU,
        life: 180, // seconds before it drifts out of reach
        grace, // seconds before it can be scooped (so you don't re-scoop what you dumped)
      })
    }
  }

  // hooks: { player, ships, playerAlive, onPlayerHit(dmg, shooter), onShipHit(ship, dmg, byPlayer) }
  function update(dt, hooks) {
    for (const b of bolts) {
      const ox = b.x
      const oy = b.y
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.life -= dt
      if (b.life <= 0) continue
      const near = (o, r) => segmentDistance(ox, oy, b.x, b.y, o.x, o.y) < r

      if (b.shooter === 'player') {
        for (const s of hooks.ships) {
          if (s.dead || s.wing || s.ally || s.stowed) continue // no friendly fire
          if (near(s, s.hitRadius ?? SHIP_HIT_RADIUS)) {
            b.life = 0
            hooks.onShipHit(s, b.damage, true)
            break
          }
        }
      } else if (b.target === 'player') {
        const p = hooks.player
        if (hooks.playerAlive && near(p, PLAYER_HIT_RADIUS)) {
          b.life = 0
          hooks.onPlayerHit(b.damage, b.shooter)
        }
      } else if (b.target && !b.target.dead) {
        if (near(b.target, b.target.hitRadius ?? SHIP_HIT_RADIUS)) {
          b.life = 0
          hooks.onShipHit(b.target, b.damage, false, b.shooter)
        }
      }
    }
    bolts = bolts.filter((b) => b.life > 0)

    for (const c of canisters) {
      c.x += c.vx * dt
      c.y += c.vy * dt
      c.vx *= 1 - dt * 0.3
      c.vy *= 1 - dt * 0.3
      c.spin += dt
      c.life -= dt
      c.grace = Math.max(0, c.grace - dt)
    }
    canisters = canisters.filter((c) => c.life > 0)

    for (const f of flashes) f.life -= dt
    flashes = flashes.filter((f) => f.life > 0)
  }

  // canisters close enough to scoop: the caller decides whether there's room
  function scoopable(player) {
    return canisters.filter(
      (c) =>
        c.grace <= 0 &&
        Math.hypot(c.x - player.x, c.y - player.y) < SCOOP_RADIUS,
    )
  }

  function removeCanister(c) {
    canisters = canisters.filter((x) => x !== c)
  }

  function draw(ctx, pixel, time, player) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    ctx.lineCap = 'round'
    for (const b of bolts) {
      const len = 0.022
      ctx.strokeStyle = b.colour
      ctx.lineWidth = Math.max(2.2, 2.4 * pixel)
      ctx.globalAlpha = 0.95
      ctx.beginPath()
      ctx.moveTo(b.x, b.y)
      ctx.lineTo(b.x - b.vx * len, b.y - b.vy * len)
      ctx.stroke()
    }
    for (const f of flashes) {
      const w = f.who === 'player' ? player : f.who
      ctx.strokeStyle = '#9fc4ff'
      ctx.globalAlpha = f.life * 3
      ctx.lineWidth = 2 * pixel
      ctx.beginPath()
      ctx.arc(w.x, w.y, 24, 0, TAU)
      ctx.stroke()
    }
    ctx.restore()

    for (const c of canisters) {
      const s = Math.max(7, 4 * pixel)
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.rotate(c.spin)
      ctx.strokeStyle = '#ffb000'
      ctx.fillStyle = 'rgba(255, 176, 0, 0.15)'
      ctx.lineWidth = 1.2 * pixel
      ctx.fillRect(-s / 2, -s / 2, s, s)
      ctx.strokeRect(-s / 2, -s / 2, s, s)
      ctx.restore()
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = 0.5 + Math.sin(time * 4 + c.spin) * 0.3
      ctx.drawImage(glowSprite('#ffb000'), c.x - 12, c.y - 12, 24, 24)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }
  }

  return {
    fire,
    damage,
    flash: (who) => flashes.push({ who, life: 0.25 }),
    explode,
    dropCargo,
    update,
    scoopable,
    removeCanister,
    draw,
    get canisters() {
      return canisters
    },
    clear() {
      bolts = []
      canisters = []
      flashes = []
    },
    canisterLabel: (c) => `${c.qty}t ${COMMODITY[c.id].name}`,
  }
}
