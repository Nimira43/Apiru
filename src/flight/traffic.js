// Everyone else in the system: traders going about their business, imperial
// patrols that hail and scan you, pirates in lawless space, and in war zones
// the two thrones' ships fighting each other.
//
// Each ship has a role (trader, patrol, pirate) and a mode:
//   travel     going somewhere (or docking)
//   intercept  a patrol closing in to scan you
//   scan       holding station while the scan runs
//   demand     waiting for you to jettison cargo
//   attack     fighting its target (you, or an enemy ship)
//   flee       running for it
//   loot       a pirate scooping up what you dropped
//
// Your wingmen fly in here too (wing: true). They keep formation, defend you,
// go after your target on command, and never answer to anyone else.
import { TAU, clamp } from '../core/math.js'
import { STATION, SHIP } from './constants.js'
import { toLocal, launchPose, approachPoint } from './station.js'
import { SHIP_CLASSES, FACTION_TWEAKS, SHIP_NAMES } from '../data/ships.js'

const MAX_RANGE = 70000 // beyond this from the station, ships vanish and relaunch later
const SCAN_TIME = 4.5
const SCAN_RANGE = 1500
const DEMAND_TIME = 15
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a))

const isHot = (system, type) => system.conditions?.some((c) => c.type === type)
const lawless = (system) =>
  system.owner === 'independent' &&
  (system.government === 'Anarchy' ||
    system.region === 'wilds' ||
    system.region === 'fringe' ||
    !system.inhabited)

// Who flies here: mostly the owner's ships, plus traders, plus patrols in the March
function factionMix(system) {
  if (isHot(system, 'warzone'))
    return [
      ['ashkur', 5],
      ['nekhet', 5],
      ['independent', 1],
    ]
  if (isHot(system, 'crusade'))
    return [
      ['nekhet', 7],
      ['independent', 3],
    ]
  if (isHot(system, 'rebellion'))
    return [
      [system.owner === 'independent' ? 'independent' : system.owner, 7],
      ['independent', 3],
    ]
  if (system.region === 'march')
    return [
      ['independent', 6],
      ['ashkur', 2],
      ['nekhet', 2],
    ]
  if (system.owner === 'apiru')
    return [
      ['apiru', 6],
      ['independent', 4],
    ]
  if (system.owner === 'independent')
    return [
      ['independent', 9],
      ['ashkur', 0.5],
      ['nekhet', 0.5],
    ]
  return [
    [system.owner, 7],
    ['independent', 3],
  ]
}

const FORMATION = [
  [-110, -90],
  [-110, 90],
]
const WING_STATS = {
  hull: 70,
  shield: 50,
  turn: 3.2,
  weapon: { damage: 8, cooldown: 0.3, speed: 900, life: 1.1 },
}

export function createTraffic(
  space,
  rng,
  { combat, events, judge, wingmen = [] },
) {
  const { system, station, bodies } = space
  const ships = []
  const pending = [] // relaunch times
  let time = 0
  let scanned = false // patrols only scan you once per visit
  let pirateTimer = rng.float(25, 60)

  const busy = ['warzone', 'crusade', 'rebellion'].some((t) => isHot(system, t))
  const count = station
    ? clamp(
        Math.round(2 + system.tech * 0.35 + system.population * 0.25) +
          (busy ? 3 : 0),
        2,
        12,
      )
    : rng.chance(0.4)
      ? 1
      : 0
  const mix = factionMix(system)

  // ---------- making ships ----------

  function pickRole(faction) {
    if (faction === 'independent') return rng.chance(0.15) ? 'patrol' : 'trader'
    return rng.chance(busy ? 0.7 : 0.45) ? 'patrol' : 'trader'
  }

  function makeShip(
    pose,
    faction = rng.pickWeighted(mix),
    role = pickRole(faction),
  ) {
    const base = SHIP_CLASSES[role]
    const tweak = FACTION_TWEAKS[faction]?.[role] ?? {}
    const stats = { ...base, ...tweak }
    const weapon = base.weapon
      ? {
          ...base.weapon,
          damage: tweak.damage ?? base.weapon.damage,
          cooldown: tweak.cooldown ?? base.weapon.cooldown,
        }
      : null
    const ship = {
      faction,
      role,
      shape: role === 'pirate' ? 'pirate' : faction, // which hull drawing
      name: SHIP_NAMES[faction][role] ?? SHIP_NAMES.independent[role],
      x: pose.x,
      y: pose.y,
      vx: pose.vx ?? 0,
      vy: pose.vy ?? 0,
      angle: pose.angle,
      speed: Math.hypot(pose.vx ?? 0, pose.vy ?? 0),
      maxSpeed: rng.float(stats.speed[0], stats.speed[1]),
      turn: stats.turn,
      weapon,
      cooldown: 0,
      maxHull: stats.hull,
      hull: stats.hull, // hit points
      maxShield: stats.shield,
      shield: stats.shield,
      lastHit: 99,
      thrust: 0,
      mode: 'travel',
      dest: null,
      phase: 'cruise',
      target: null,
      timer: 0,
      strafe: rng.chance(0.5) ? 1 : -1,
    }
    ship.dest = pickDestination(ship)
    return ship
  }

  function pickDestination(ship) {
    if (
      station &&
      ship.role !== 'pirate' &&
      rng.chance(ship.role === 'patrol' ? 0.15 : 0.45)
    )
      return { dock: true }
    const near = station ?? space.star
    if (rng.chance(0.5) && bodies.length && ship.role !== 'patrol') {
      const b = rng.pick(bodies)
      const a = rng.float(0, TAU)
      const d = b.r * 3 + 1500
      return { x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d }
    }
    const a = rng.float(0, TAU)
    const d =
      ship.role === 'patrol' ? rng.float(3000, 12000) : rng.float(6000, 22000)
    return { x: near.x + Math.cos(a) * d, y: near.y + Math.sin(a) * d }
  }

  // initial population, scattered around the station or star
  const centre = station ?? space.star
  for (let i = 0; i < count; i++) {
    const a = rng.float(0, TAU)
    const d = station
      ? rng.float(2500, 16000)
      : rng.float(centre.lock + 3000, centre.lock + 15000)
    ships.push(
      makeShip({
        x: centre.x + Math.cos(a) * d,
        y: centre.y + Math.sin(a) * d,
        angle: rng.float(0, TAU),
      }),
    )
  }

  // ---------- wingmen ----------

  function makeWing(w, slot) {
    const base = SHIP_CLASSES.patrol.weapon
    const bonus = 1 + Math.min(0.5, (w.kills ?? 0) * 0.05) // they get better
    const ship = {
      faction: 'apiru',
      role: 'patrol',
      wing: true,
      record: w, // the saved wingman, kept in step
      slot,
      shape: 'apiru',
      name: w.name,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      speed: 0,
      maxSpeed: SHIP.maxSpeedFree + 60,
      turn: WING_STATS.turn,
      weapon: {
        ...base,
        ...WING_STATS.weapon,
        damage: WING_STATS.weapon.damage * bonus,
      },
      cooldown: 0,
      maxHull: WING_STATS.hull,
      hull: (WING_STATS.hull * (w.hull ?? 100)) / 100,
      maxShield: WING_STATS.shield,
      shield: WING_STATS.shield,
      lastHit: 99,
      thrust: 0,
      mode: 'escort',
      target: null,
      timer: 0,
      strafe: slot === 0 ? -1 : 1,
      stowed: true, // in the hangar until you're flying
    }
    return ship
  }
  wingmen.forEach((w, i) => ships.push(makeWing(w, i)))

  function formationPoint(ship, p) {
    const [back, side] = FORMATION[ship.slot % FORMATION.length]
    const c = Math.cos(p.angle)
    const s = Math.sin(p.angle)
    return { x: p.x + c * back - s * side, y: p.y + s * back + c * side }
  }

  function snapToFormation(ship, p) {
    const f = formationPoint(ship, p)
    Object.assign(ship, {
      x: f.x,
      y: f.y,
      angle: p.angle,
      vx: p.vx,
      vy: p.vy,
      speed: Math.hypot(p.vx, p.vy),
    })
  }

  // someone shooting at you (or at your wing) within reach
  function wingThreat(ship, p) {
    let best = null
    let bestD = 4500
    for (const s of ships) {
      if (s.dead || s.wing || s.ally) continue
      const hostile =
        s.battle === 'enemy' ||
        (s.mode === 'attack' &&
          (s.target?.isPlayer || s.target?.wing || s.target?.ally))
      if (!hostile) continue
      const d =
        Math.hypot(s.x - ship.x, s.y - ship.y) * (s.target === ship ? 0.6 : 1)
      if (d < bestD && Math.hypot(s.x - p.x, s.y - p.y) < 7000) {
        best = s
        bestD = d
      }
    }
    return best
  }

  function updateWing(ship, dt, ctx) {
    ship.lastHit += dt
    if (ship.lastHit > 4)
      ship.shield = Math.min(ship.maxShield, ship.shield + 4 * dt)
    ship.record.hull = Math.max(1, Math.round((100 * ship.hull) / ship.maxHull))
    const p = ctx.player
    if (!ctx.playerActive) {
      ship.stowed = true
      return false
    }
    // cruising: they jump with you and drop in alongside
    if (
      ship.stowed ||
      p.cruising ||
      Math.hypot(p.x - ship.x, p.y - ship.y) > 9000
    ) {
      ship.stowed = p.cruising
      snapToFormation(ship, p)
      if (!p.cruising) ship.stowed = false
      return false
    }

    const order = ctx.wingOrder ?? 'escort'
    let foe =
      ship.target && !ship.target.dead && ships.includes(ship.target)
        ? ship.target
        : null
    if (
      order === 'engage' &&
      ctx.playerTarget &&
      !ctx.playerTarget.wing &&
      !ctx.playerTarget.dead
    )
      foe = ctx.playerTarget
    // finish off anyone running, as long as they're close
    const chasing =
      foe?.mode === 'flee' && Math.hypot(foe.x - ship.x, foe.y - ship.y) < 3500
    if (!foe || (order !== 'engage' && foe.mode !== 'attack' && !chasing))
      foe = wingThreat(ship, p)
    ship.target = foe

    if (foe) {
      ship.mode = 'attack'
      fight(ship, foe, dt)
      // stray too far from you and they come back
      if (order !== 'engage' && Math.hypot(p.x - ship.x, p.y - ship.y) > 6000)
        ship.target = null
      return false
    }

    ship.mode = order === 'hold' ? 'hold' : 'escort'
    if (order === 'hold') {
      ship.speed = Math.max(0, ship.speed - 200 * dt)
      move(ship, dt)
      return false
    }
    const f = formationPoint(ship, p)
    const ps = Math.hypot(p.vx, p.vy)
    const d = steer(ship, f.x, f.y, dt, ps, Math.max(ship.maxSpeed, ps + 120))
    if (d < 40) {
      // settle into formation: match heading
      const diff = wrapAngle(p.angle - ship.angle)
      ship.angle += clamp(diff, -ship.turn * dt, ship.turn * dt)
    }
    return false
  }

  // ---------- battles: sieges and the storming of thrones ----------

  // spec: an entry from WARSHIPS. side: 'enemy' | 'ally'
  function spawnBattleShip(spec, pose, side, tag) {
    const ship = {
      faction: spec.faction,
      role: 'patrol',
      battle: side,
      ally: side === 'ally',
      tag,
      flagship: Boolean(spec.flagship),
      shape: spec.shape,
      name: spec.name,
      scale: spec.scale ?? 1,
      hitRadius: spec.hitRadius,
      turrets: spec.turrets,
      turretRange: spec.turretRange,
      x: pose.x,
      y: pose.y,
      vx: 0,
      vy: 0,
      angle: pose.angle,
      speed: 0,
      maxSpeed: rng.float(spec.speed[0], spec.speed[1]),
      turn: spec.turn,
      weapon: { ...spec.weapon },
      cooldown: rng.float(0, 1),
      maxHull: spec.hull,
      hull: spec.hull,
      maxShield: spec.shield,
      shield: spec.shield,
      lastHit: 99,
      thrust: 0,
      mode: 'attack',
      target: null,
      timer: 0,
      strafe: rng.chance(0.5) ? 1 : -1,
      anchor: pose.anchor ?? { x: pose.x, y: pose.y },
    }
    ships.push(ship)
    return ship
  }

  const alive = (s) => s && !s.dead && !s.stowed && ships.includes(s)

  function pickBattleTarget(ship, ctx) {
    const p = ctx.player
    let best = null
    let bestD = Infinity
    const consider = (t, weight = 1) => {
      const d = Math.hypot(t.x - ship.x, t.y - ship.y) * weight
      if (d < bestD) {
        best = t
        bestD = d
      }
    }
    if (ship.battle === 'enemy') {
      if (ctx.playerActive) consider(p, 0.7) // you're the one they want
      for (const s of ships)
        if (!s.dead && !s.stowed && (s.ally || s.wing)) consider(s)
    } else {
      for (const s of ships)
        if (!s.dead && s.battle === 'enemy') consider(s, s.flagship ? 1.4 : 1)
    }
    return best
  }

  function updateBattle(ship, dt, ctx) {
    ship.lastHit += dt
    if (ship.lastHit > 4)
      ship.shield = Math.min(
        ship.maxShield,
        ship.shield + (ship.flagship ? 14 : 5) * dt,
      )
    if (ship.flagship) return updateFlagship(ship, dt, ctx)

    const t = ship.target
    const valid =
      t && (t.isPlayer ? ctx.playerActive && t.alive !== false : alive(t))
    if (!valid || rng.chance(dt * 0.15))
      ship.target = pickBattleTarget(ship, ctx)
    if (ship.target) {
      ship.mode = 'attack'
      fight(ship, ship.target, dt)
    } else if (ship.ally && ctx.playerActive) {
      // nothing left to shoot: close up on you
      const p = ctx.player
      ship.mode = 'escort'
      steer(
        ship,
        p.x - Math.cos(p.angle) * 260,
        p.y - Math.sin(p.angle) * 260,
        dt,
        Math.hypot(p.vx, p.vy),
        ship.maxSpeed,
      )
    } else {
      ship.speed = Math.max(0, ship.speed - 120 * dt)
      move(ship, dt)
    }
    return false
  }

  // Flagships lumber about their capital and fight with turrets, not passes
  function updateFlagship(ship, dt, ctx) {
    const p = ctx.player
    const goal =
      ctx.playerActive &&
      Math.hypot(p.x - ship.anchor.x, p.y - ship.anchor.y) < 4000
        ? p
        : ship.anchor
    const want = Math.atan2(goal.y - ship.y, goal.x - ship.x)
    ship.angle += clamp(
      wrapAngle(want - ship.angle),
      -ship.turn * dt,
      ship.turn * dt,
    )
    const d = Math.hypot(goal.x - ship.x, goal.y - ship.y)
    ship.thrust = d > 500 ? 1 : 0
    ship.speed += clamp(
      (d > 500 ? ship.maxSpeed : 0) - ship.speed,
      -40 * dt,
      30 * dt,
    )
    move(ship, dt)

    ship.cooldown -= dt
    if (ship.cooldown > 0) return false
    // every turret picks the nearest enemy in range
    const foes = []
    if (ctx.playerActive) foes.push(p)
    for (const s of ships)
      if (!s.dead && !s.stowed && (s.ally || s.wing)) foes.push(s)
    const c = Math.cos(ship.angle)
    const s = Math.sin(ship.angle)
    let fired = false
    for (const [tx, ty] of ship.turrets) {
      const x = ship.x + c * tx - s * ty
      const y = ship.y + s * tx + c * ty
      let foe = null
      let best = ship.turretRange
      for (const f of foes) {
        const fd = Math.hypot(f.x - x, f.y - y)
        if (fd < best) {
          foe = f
          best = fd
        }
      }
      if (!foe || rng.chance(0.35)) continue
      const lead = best / ship.weapon.speed
      const angle = Math.atan2(
        foe.y + (foe.vy ?? 0) * lead - y,
        foe.x + (foe.vx ?? 0) * lead - x,
      )
      combat.fire(
        ship,
        {
          x,
          y,
          angle: angle + rng.float(-0.06, 0.06),
          vx: ship.vx,
          vy: ship.vy,
        },
        ship.weapon,
        ship.faction,
        foe.isPlayer ? 'player' : foe,
      )
      fired = true
    }
    ship.cooldown = fired ? ship.weapon.cooldown * rng.float(0.8, 1.2) : 0.2
    return false
  }

  // ---------- movement ----------

  function steer(ship, tx, ty, dt, arriveSpeed = 0, maxSpeed = ship.maxSpeed) {
    const dx = tx - ship.x
    const dy = ty - ship.y
    const dist = Math.hypot(dx, dy)
    const diff = wrapAngle(Math.atan2(dy, dx) - ship.angle)
    ship.angle += clamp(diff, -ship.turn * dt, ship.turn * dt)
    const facing = Math.abs(diff) < 0.6
    const desired = facing ? Math.min(maxSpeed, arriveSpeed + dist * 0.4) : 40
    ship.thrust = desired > ship.speed ? 1 : 0
    ship.speed += clamp(desired - ship.speed, -220 * dt, 180 * dt)
    move(ship, dt)
    return dist
  }

  function move(ship, dt) {
    ship.vx = Math.cos(ship.angle) * ship.speed
    ship.vy = Math.sin(ship.angle) * ship.speed
    ship.x += ship.vx * dt
    ship.y += ship.vy * dt
  }

  // Dogfighting in passes: run in firing, break away when too close, swing round
  // and come again. Ships lead their shots, aiming where the target will be.
  function fight(ship, target, dt) {
    const dist = Math.hypot(target.x - ship.x, target.y - ship.y)
    ship.breakTimer = (ship.breakTimer ?? 0) - dt
    if (dist < 230 && ship.breakTimer <= 0) {
      ship.breakTimer = 1.6
      ship.breakAngle =
        Math.atan2(ship.y - target.y, ship.x - target.x) + ship.strafe * 0.7
    }

    let want
    let desired
    const breaking = ship.breakTimer > 0
    if (breaking) {
      want = ship.breakAngle
      desired = ship.maxSpeed
    } else {
      const t = dist / (ship.weapon?.speed ?? 800)
      want = Math.atan2(
        target.y + (target.vy ?? 0) * t - ship.y,
        target.x + (target.vx ?? 0) * t - ship.x,
      )
      desired = dist > 600 ? ship.maxSpeed : ship.maxSpeed * 0.6
    }
    const diff = wrapAngle(want - ship.angle)
    ship.angle += clamp(diff, -ship.turn * dt, ship.turn * dt)
    ship.thrust = 1
    ship.speed += clamp(desired - ship.speed, -260 * dt, 220 * dt)
    move(ship, dt)

    ship.cooldown -= dt
    if (
      !breaking &&
      ship.weapon &&
      ship.cooldown <= 0 &&
      dist < 950 &&
      Math.abs(diff) < 0.25
    ) {
      ship.cooldown = ship.weapon.cooldown * rng.float(0.85, 1.3)
      combat.fire(
        ship,
        {
          x: ship.x + Math.cos(ship.angle) * 16,
          y: ship.y + Math.sin(ship.angle) * 16,
          angle: ship.angle + rng.float(-0.05, 0.05),
          vx: ship.vx,
          vy: ship.vy,
        },
        ship.weapon,
        ship.faction,
        target.isPlayer ? 'player' : target,
      )
    }
    return dist
  }

  // ---------- behaviour ----------

  function hail(ship, kind) {
    events.emit('hail', { ship, kind })
  }

  function setMode(ship, mode, target = null) {
    ship.mode = mode
    ship.target = target
    ship.timer = 0
  }

  // Turn on the player: this ship and nearby friends of the same faction
  function turnHostile(ship, reason) {
    if (ship.mode === 'attack' && ship.target?.isPlayer) return
    setMode(ship, ship.weapon ? 'attack' : 'flee', ship.weapon ? PLAYER : null)
    if (ship.weapon) hail(ship, reason)
    for (const s of ships) {
      if (
        s === ship ||
        s.faction !== ship.faction ||
        !s.weapon ||
        s.role === 'trader'
      )
        continue
      if (
        Math.hypot(s.x - ship.x, s.y - ship.y) < 3000 &&
        !(s.mode === 'attack' && s.target?.isPlayer)
      )
        setMode(s, 'attack', PLAYER)
    }
  }

  let PLAYER = null // the player's ship, refreshed each frame

  function updateShip(ship, dt, ctx) {
    if (ship.wing) return updateWing(ship, dt, ctx)
    if (ship.battle) return updateBattle(ship, dt, ctx)
    ship.lastHit += dt
    if (ship.lastHit > 4)
      ship.shield = Math.min(ship.maxShield, ship.shield + 3 * dt)

    const p = ctx.player
    const pd = Math.hypot(p.x - ship.x, p.y - ship.y)
    const playerHere = ctx.playerActive

    // badly hurt ships run
    if (
      ship.mode !== 'flee' &&
      ship.hull < ship.maxHull * 0.25 &&
      ship.role !== 'patrol'
    )
      setMode(ship, 'flee')

    // decide whether to start something
    if (ship.mode === 'travel' && playerHere) {
      const verdict =
        ship.role === 'patrol' && ship.faction !== 'independent'
          ? ctx.judge(ship.faction)
          : null
      if (verdict?.wanted && pd < 3500) turnHostile(ship, 'wanted')
      else if (
        ship.role === 'patrol' &&
        ship.faction === system.owner &&
        !scanned &&
        pd < 4500 &&
        rng.chance(dt * (0.12 + (verdict?.heat ?? 0) * 0.004))
      ) {
        scanned = true
        setMode(ship, 'intercept')
        hail(ship, 'intercept')
      }
    }

    // war zones: the thrones' warships go for each other
    if (
      ship.role === 'patrol' &&
      ship.mode === 'travel' &&
      isHot(system, 'warzone') &&
      ship.faction !== 'independent'
    ) {
      const enemy = ships.find(
        (s) =>
          !s.dead &&
          !s.wing &&
          s.faction !== ship.faction &&
          s.faction !== 'independent' &&
          Math.hypot(s.x - ship.x, s.y - ship.y) < 5000,
      )
      if (enemy) setMode(ship, 'attack', enemy)
    }

    switch (ship.mode) {
      case 'intercept': {
        if (!playerHere) return setMode(ship, 'travel')
        steer(ship, p.x, p.y, dt, p.speed ?? 0)
        if (pd < 900) setMode(ship, 'scan')
        return false
      }
      case 'scan': {
        if (!playerHere) return setMode(ship, 'travel')
        steer(
          ship,
          p.x - Math.cos(ship.angle) * 500,
          p.y - Math.sin(ship.angle) * 500,
          dt,
          200,
        )
        ship.timer += dt
        ctx.scanProgress = {
          ship,
          progress: Math.min(1, ship.timer / SCAN_TIME),
        }
        if (pd > SCAN_RANGE * 1.6 || p.cruising) {
          turnHostile(ship, 'fled')
          events.emit('scan:fled', ship)
          return false
        }
        if (ship.timer >= SCAN_TIME) {
          const verdict = ctx.judge(ship.faction)
          if (verdict.wanted) turnHostile(ship, 'wanted')
          else if (verdict.contraband) {
            setMode(ship, 'demand', PLAYER)
            hail(ship, 'demand')
          } else {
            setMode(ship, 'travel')
            hail(ship, 'clear')
          }
        }
        return false
      }
      case 'demand': {
        if (!playerHere) return setMode(ship, 'travel')
        steer(
          ship,
          p.x - Math.cos(ship.angle) * 450,
          p.y - Math.sin(ship.angle) * 450,
          dt,
          200,
        )
        ship.timer += dt
        ctx.demand = { ship, left: Math.max(0, DEMAND_TIME - ship.timer) }
        if (ship.timer >= DEMAND_TIME) turnHostile(ship, 'refused')
        return false
      }
      case 'attack': {
        const target = ship.target
        if (
          !target ||
          target.dead ||
          target.stowed ||
          (target.isPlayer && !playerHere)
        ) {
          setMode(ship, 'travel')
          return false
        }
        const d = fight(ship, target, dt)
        if (d > 9000) setMode(ship, 'travel') // lost them
        return false
      }
      case 'flee': {
        const from = ship.target ?? p
        const a = Math.atan2(ship.y - from.y, ship.x - from.x)
        steer(
          ship,
          ship.x + Math.cos(a) * 2000,
          ship.y + Math.sin(a) * 2000,
          dt,
          ship.maxSpeed,
        )
        return Math.hypot(from.x - ship.x, from.y - ship.y) > 9000 // gone
      }
      case 'loot': {
        const can = combat.canisters.find(
          (c) => Math.hypot(c.x - ship.x, c.y - ship.y) < 4000,
        )
        if (!can) {
          setMode(ship, 'flee')
          return false
        }
        if (steer(ship, can.x, can.y, dt, 40) < 40) combat.removeCanister(can)
        return false
      }
    }

    // travel: business as usual
    const { dest } = ship
    if (dest.dock && station) {
      if (ship.phase === 'entering') {
        steer(ship, station.x, station.y, dt, 60)
        ship.speed = Math.min(ship.speed, 90)
        return toLocal(station, ship.x, ship.y).x < STATION.radius * STATION.bay
      }
      const lane = approachPoint(station, 600)
      if (steer(ship, lane.x, lane.y, dt, 60) < 250) ship.phase = 'entering'
      return false
    }
    if (ship.role === 'pirate' && playerHere) {
      // pirates hunt the player
      setMode(ship, 'demand', PLAYER)
      hail(ship, 'pirate')
      return false
    }
    if (steer(ship, dest.x, dest.y, dt) < 300) {
      ship.dest = pickDestination(ship)
      ship.phase = 'cruise'
    }
    const ref = station ?? space.star
    return Math.hypot(ship.x - ref.x, ship.y - ref.y) > MAX_RANGE
  }

  // pirates turn up in lawless space, away from the station
  function maybeSpawnPirates(dt, ctx) {
    if (!lawless(system) || !ctx.playerActive) return
    const p = ctx.player
    if (station && Math.hypot(station.x - p.x, station.y - p.y) < 6000) return
    pirateTimer -= dt
    if (pirateTimer > 0) return
    pirateTimer = rng.float(70, 140)
    if (!rng.chance(system.inhabited ? 0.55 : 0.4)) return
    const n = rng.int(1, system.government === 'Anarchy' ? 3 : 2)
    const a = rng.float(0, TAU)
    for (let i = 0; i < n; i++) {
      const x = p.x + Math.cos(a + i * 0.3) * 4500
      const y = p.y + Math.sin(a + i * 0.3) * 4500
      const ship = makeShip(
        { x, y, angle: a + Math.PI },
        'independent',
        'pirate',
      )
      setMode(ship, i === 0 ? 'travel' : 'demand', i === 0 ? null : PLAYER)
      ships.push(ship)
    }
  }

  return {
    ships,
    // ctx: { player, playerActive, judge } plus outputs scanProgress / demand
    update(dt, ctx) {
      time += dt
      PLAYER = ctx.player
      ctx.scanProgress = null
      ctx.demand = null
      maybeSpawnPirates(dt, ctx)
      for (let i = ships.length - 1; i >= 0; i--) {
        const s = ships[i]
        if (s.dead || updateShip(s, dt, ctx)) {
          ships.splice(i, 1)
          if (s.wing) continue
          if (!s.dead && s.role !== 'pirate')
            pending.push({ at: time + rng.float(4, 14) })
          else if (s.dead && s.role !== 'pirate')
            pending.push({ at: time + rng.float(30, 60) })
        }
      }
      for (let i = pending.length - 1; i >= 0; i--) {
        if (time < pending[i].at) continue
        pending.splice(i, 1)
        if (station) {
          const ship = makeShip(launchPose(station))
          if (ship.dest.dock) {
            const out = approachPoint(station, 4000)
            ship.dest = { x: out.x, y: out.y }
          }
          ships.push(ship)
        }
      }
    },
    turnHostile,
    wing: () => ships.filter((s) => s.wing && !s.dead),
    spawnBattleShip,
    battleShips: (side) => ships.filter((s) => !s.dead && s.battle === side),
    // bring the wing in line with who's on the payroll (hired or dismissed while docked)
    syncWing(list) {
      for (let i = ships.length - 1; i >= 0; i--)
        if (ships[i].wing && !list.includes(ships[i].record)) ships.splice(i, 1)
      list.forEach((w, i) => {
        const ship = ships.find((s) => s.record === w)
        if (ship) ship.slot = i
        else ships.push(makeWing(w, i))
      })
    },
    // a wingman's shot landed: the victim may turn on them
    wingHit(victim, wing) {
      if (victim.wing || victim.ally) return
      if (victim.battle) {
        if (!victim.flagship && rng.chance(0.3)) victim.target = wing
        return
      }
      if (!(victim.mode === 'attack')) turnHostile(victim, 'attacked')
      else if (rng.chance(0.35)) victim.target = wing
    },
    // the player dumped cargo: whoever was demanding it is satisfied
    satisfied() {
      for (const s of ships) {
        if (s.wing || s.mode !== 'demand') continue
        if (s.role === 'pirate') setMode(s, 'loot')
        else {
          setMode(s, 'travel')
          hail(s, 'complied')
        }
      }
    },
    // ships hostile to the player and close enough to stop you cruising away
    threats(player, range = 2500) {
      return ships.filter(
        (s) =>
          !s.dead &&
          s.mode === 'attack' &&
          s.target?.isPlayer &&
          Math.hypot(s.x - player.x, s.y - player.y) < range,
      )
    },
    nearest(player) {
      let best = null
      let bestD = Infinity
      for (const s of ships) {
        if (s.wing || s.ally || s.stowed) continue
        // in a battle, the enemy comes first
        const d =
          Math.hypot(s.x - player.x, s.y - player.y) *
          (s.battle === 'enemy' ? 0.5 : 1)
        if (d < bestD) {
          best = s
          bestD = d
        }
      }
      return best
    },
  }
}
