import { TAU, clamp } from '../core/math.js'
import { forkRng } from '../core/rng.js'
import { buildSystemSpace } from '../flight/space.js'
import { createPlayer, updatePlayer, dropOut, speedOf } from '../flight/ship.js'
import { createTraffic } from '../flight/traffic.js'
import { createParticles } from '../flight/particles.js'
import { createAutodock } from '../flight/autodock.js'
import { createCombat } from '../flight/combat.js'
import { PLAYER_WEAPONS, PLAYER_SHIELD, LASER, LOOT } from '../data/ships.js'
import {
  WARSHIPS,
  EMPIRE_WARSHIP,
  EMPIRE_FLAGSHIP,
  playerHull,
} from '../data/hulls.js'
import { stationContact, launchPose, approachPoint } from '../flight/station.js'
import { drawScanner, drawNavMarker } from '../flight/scanner.js'
import { SHIP, CRUISE, STATION } from '../flight/constants.js'
import { HULLS, drawShip } from '../render/ships.js'
import {
  drawStar,
  drawPlanet,
  drawMoon,
  drawStation,
} from '../render/bodies.js'
import { drawStarfield, drawDust } from '../render/starfield.js'
import { PHOSPHOR } from '../render/colour.js'

const MIN_SHIP_PX = 16 // ships never shrink below this on screen

export function createFlightScene({
  canvas,
  galaxy,
  state,
  input,
  events,
  judge, // (faction) => { wanted, contraband, heat }: what a patrol's scan would find
  scoop, // (canister) => true if it fit in the hold
  battlePlan, // (system) => a siege or storm to fight here, or null
}) {
  const ctx = canvas.getContext('2d')
  const player = createPlayer()
  const particles = createParticles()
  const cam = { x: 0, y: 0, zoom: 1 }
  let zoomBias = 1
  let w = 0
  let h = 0
  let dpr = 1
  let space = null
  let traffic = null
  let navList = []
  let navIndex = 0
  let docked = false
  let cleared = false
  let massLocked = false
  let cruiseCap = CRUISE.max
  let running = false
  let raf = 0
  let last = 0
  let time = 0
  let hudTimer = 0
  let launchGrace = 0 // seconds of free passage out of the slot after launch
  const autodock = createAutodock()
  let autoDocking = false
  const combat = createCombat({ particles })
  // the player's combat state (hull lives in game state, as a percentage)
  const vitals = {
    shield: PLAYER_SHIELD.base,
    laserTemp: 0,
    overheated: false,
    cooldown: 0,
    lastHit: 99,
  }
  let target = null // ship locked with R
  let battle = null // { plan, wave, spawned, done, nextWave }
  const trafficCtx = {
    player,
    playerActive: false,
    judge: (f) => judge?.(f) ?? {},
  }
  player.isPlayer = true

  // ---------- system entry ----------

  function enter(mode) {
    const system = galaxy.systems[state.location]
    const base = state.resistance?.base
    space = buildSystemSpace(galaxy.getDetail(system), {
      seed: galaxy.seed,
      day: state.day,
      base: base?.systemId === system.id ? base : null,
    })
    traffic = createTraffic(
      space,
      forkRng(
        galaxy.seed,
        `traffic:${system.id}:${state.day}:${Math.random()}`,
      ),
      {
        combat,
        events,
        judge: trafficCtx.judge,
        wingmen: state.resistance?.wingmen ?? [],
      },
    )
    combat.clear()
    target = null
    vitals.shield = maxShield()
    vitals.laserTemp = 0
    vitals.overheated = false
    navList = [
      space.station,
      space.beacon,
      ...space.bodies.filter((b) => b.kind === 'planet'),
      space.star,
    ].filter(Boolean)
    navIndex = 0
    particles.clear()
    cleared = false
    Object.assign(player, createPlayer())
    player.isPlayer = true
    player.stats = playerHull(state)
    const plan = battlePlan?.(system)
    battle = plan
      ? { plan, wave: -1, spawned: false, done: false, nextWave: 0 }
      : null

    if (mode === 'docked' && space.station) {
      setDocked(true)
    } else {
      docked = false
      const a = space.arrival
      Object.assign(player, {
        x: a.x,
        y: a.y,
        angle: a.angle,
        vx: Math.cos(a.angle) * 150,
        vy: Math.sin(a.angle) * 150,
      })
      snapCamera()
    }
  }

  function setDocked(on) {
    docked = on
    autoDocking = false
    if (on) {
      player.vx = player.vy = 0
      player.cruise = 'off'
      cam.x = space.station.x
      cam.y = space.station.y
      cam.zoom = 0.55
    }
  }

  function launch() {
    if (!docked) return
    const pose = launchPose(space.station)
    Object.assign(player, createPlayer(), pose)
    player.isPlayer = true
    player.stats = playerHull(state)
    traffic.syncWing(state.resistance?.wingmen ?? [])
    docked = false
    cleared = true
    launchGrace = 2.5
    snapCamera()
  }

  function snapCamera() {
    cam.x = player.x
    cam.y = player.y
    cam.zoom = targetZoom()
  }

  // ---------- update ----------

  function targetZoom() {
    if (docked) return 0.55
    return zoomBias * clamp(1.3 / (1 + speedOf(player) / 300), 0.003, 1.4)
  }

  function updateMassLock() {
    let nearest = Infinity
    for (const b of space.all) {
      const edge = Math.hypot(b.x - player.x, b.y - player.y) - b.lock
      if (edge < nearest) nearest = edge
    }
    // hostile ships close by stop you running into cruise
    massLocked = nearest < 0 || traffic.threats(player).length > 0
    cruiseCap = clamp(nearest * CRUISE.approach, CRUISE.min, CRUISE.max)
  }

  function checkCollisions() {
    for (const b of space.all) {
      if (b.kind === 'station') continue
      if (
        Math.hypot(b.x - player.x, b.y - player.y) <
        b.r + SHIP.radius * 0.5
      ) {
        return destroy(
          b.kind === 'star'
            ? `INCINERATED BY ${b.name.toUpperCase()}`
            : `IMPACT ON ${b.name.toUpperCase()}`,
        )
      }
    }
    const st = space.station
    if (!st) return
    const d = Math.hypot(st.x - player.x, st.y - player.y)
    if (!cleared && d < STATION.clearanceRange) {
      cleared = true
      events.emit('clearance', st)
    }
    if (launchGrace > 0 || d > STATION.radius + 40) return
    const contact = stationContact(st, player, SHIP.radius)
    if (!contact) return
    if (contact.docked) {
      setDocked(true)
      events.emit('docked', st)
    } else if (contact.impact > 20) {
      const damage = Math.round((contact.impact - 20) * 0.15)
      particles.burst(player.x, player.y, {
        count: 10,
        speed: 120,
        life: 0.6,
        colours: ['#ffb000', '#ffffff'],
        size: 2,
      })
      if (damage > 0) {
        state.hull = Math.max(0, state.hull - damage)
        events.emit('impact', damage)
        if (state.hull <= 0) destroy('HULL BREACH')
      }
    }
  }

  // ---------- battles: sieges of free worlds, storming a throne ----------

  function battleAnchor() {
    return space.station ?? space.star
  }

  function spawnWave(index) {
    const { plan } = battle
    const a = battleAnchor()
    const spec = WARSHIPS[EMPIRE_WARSHIP[plan.empire]]
    const n = plan.waves[index]
    // they come in from the far side of the station
    const from = Math.atan2(a.y - player.y, a.x - player.x)
    for (let i = 0; i < n; i++) {
      const ang = from + (i - (n - 1) / 2) * 0.35
      const r = 1600 + Math.random() * 500
      traffic.spawnBattleShip(
        spec,
        {
          x: a.x + Math.cos(ang) * r,
          y: a.y + Math.sin(ang) * r,
          angle: from + Math.PI,
        },
        'enemy',
        plan.id,
      )
    }
    if (plan.flagship && index === plan.waves.length - 1) {
      const fs = WARSHIPS[EMPIRE_FLAGSHIP[plan.empire]]
      const r = 2600
      traffic.spawnBattleShip(
        fs,
        {
          x: a.x + Math.cos(from) * r,
          y: a.y + Math.sin(from) * r,
          angle: from + Math.PI,
          anchor: { x: a.x + Math.cos(from) * r, y: a.y + Math.sin(from) * r },
        },
        'enemy',
        plan.id,
      )
      events.emit('flagship', fs.name)
    }
    battle.wave = index
    events.emit('battleWave', { plan, wave: index })
  }

  function spawnAllies() {
    const { plan } = battle
    plan.allies.forEach((kind, i) => {
      const spec = WARSHIPS[kind]
      const side = i % 2 ? 1 : -1
      const back = 160 + Math.floor(i / 2) * 120
      const c = Math.cos(player.angle)
      const s = Math.sin(player.angle)
      traffic.spawnBattleShip(
        spec,
        {
          x: player.x - c * back - s * side * 140,
          y: player.y - s * back + c * side * 140,
          angle: player.angle,
        },
        'ally',
        plan.id,
      )
    })
  }

  function updateBattle(dt) {
    if (!battle || battle.done) return
    const a = battleAnchor()
    if (!battle.spawned) {
      const near = Math.hypot(a.x - player.x, a.y - player.y) < 14000
      if (!near || player.cruise !== 'off') return
      battle.spawned = true
      // the throne's patrols in the system join the defence
      for (const s of traffic.ships)
        if (
          !s.dead &&
          !s.battle &&
          !s.wing &&
          s.faction === battle.plan.empire &&
          s.role === 'patrol'
        ) {
          s.battle = 'enemy'
          s.tag = battle.plan.id
          s.target = null
        }
      spawnAllies()
      spawnWave(0)
      return
    }
    if (traffic.battleShips('enemy').length) return
    if (battle.wave < battle.plan.waves.length - 1) {
      battle.nextWave = battle.nextWave || time + 4
      if (time >= battle.nextWave) {
        battle.nextWave = 0
        spawnWave(battle.wave + 1)
      }
      return
    }
    battle.done = true
    const survivors = traffic
      .battleShips('ally')
      .filter((s) => s.shape === 'frigate').length
    events.emit('battleWon', { plan: battle.plan, survivors })
  }

  // ---------- the base construction site ----------

  let beaconTimer = 0
  function checkBeacon(dt) {
    const b = space.beacon
    if (!b) return
    beaconTimer -= dt
    const d = Math.hypot(b.x - player.x, b.y - player.y)
    if (d < 700 && speedOf(player) < 120 && beaconTimer <= 0) {
      beaconTimer = 2
      events.emit('beacon', b)
    }
  }

  function drawBeacon(b, pixel) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3)
    ctx.save()
    ctx.translate(b.x, b.y)
    ctx.strokeStyle = '#2fd8a0'
    ctx.lineWidth = 1.5 * pixel
    // the frame grows with each stage
    ctx.globalAlpha = 0.85
    const arms = 4 + (b.stage ?? 0) * 4
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * TAU + time * 0.05
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * 60, Math.sin(a) * 60)
      ctx.lineTo(
        Math.cos(a) * (140 + (b.stage ?? 0) * 60),
        Math.sin(a) * (140 + (b.stage ?? 0) * 60),
      )
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(0, 0, 60, 0, TAU)
    ctx.stroke()
    ctx.globalAlpha = 0.25 + pulse * 0.5
    ctx.fillStyle = '#a6ffbf'
    ctx.beginPath()
    ctx.arc(0, 0, 14 + pulse * 6, 0, TAU)
    ctx.fill()
    ctx.globalAlpha = 0.2
    ctx.setLineDash([10 * pixel, 10 * pixel])
    ctx.beginPath()
    ctx.arc(0, 0, 700, 0, TAU)
    ctx.stroke()
    ctx.restore()
  }

  // ---------- combat ----------

  const maxShield = () =>
    (state.equipment.shieldBooster
      ? PLAYER_SHIELD.boosted
      : PLAYER_SHIELD.base) * playerHull(state).shield
  const weapon = () => {
    const w = state.equipment.beamLaser
      ? PLAYER_WEAPONS.beam
      : PLAYER_WEAPONS.pulse
    return { ...w, damage: w.damage * playerHull(state).damage }
  }

  function updateWeapons(dt) {
    vitals.cooldown -= dt
    vitals.laserTemp = Math.max(0, vitals.laserTemp - LASER.cooling * dt)
    if (vitals.overheated && vitals.laserTemp <= LASER.recover)
      vitals.overheated = false
    vitals.lastHit += dt
    if (vitals.lastHit > PLAYER_SHIELD.delay)
      vitals.shield = Math.min(
        maxShield(),
        vitals.shield + PLAYER_SHIELD.regen * dt,
      )

    const firing = input.isDown(' ') && player.cruise === 'off' && !autoDocking
    if (!firing || vitals.overheated || vitals.cooldown > 0) return
    const wpn = weapon()
    vitals.cooldown = wpn.cooldown
    vitals.laserTemp += wpn.heat
    if (vitals.laserTemp >= LASER.overheat) {
      vitals.overheated = true
      events.emit('overheat')
    }
    combat.fire(
      'player',
      {
        x: player.x + Math.cos(player.angle) * 16,
        y: player.y + Math.sin(player.angle) * 16,
        angle: player.angle,
        vx: player.vx,
        vy: player.vy,
      },
      wpn,
      'player',
    )
  }

  function onPlayerHit(dmg, shooter) {
    vitals.lastHit = 0
    const soaked = Math.min(vitals.shield, dmg)
    vitals.shield -= soaked
    if (soaked > 0) combat.flash('player')
    const rest = dmg - soaked
    if (rest > 0) {
      const armour =
        (state.equipment.militaryArmour ? 0.65 : 1) * playerHull(state).armour
      state.hull = Math.max(0, state.hull - rest * 0.6 * armour)
      particles.burst(player.x, player.y, {
        count: 6,
        speed: 90,
        life: 0.5,
        colours: ['#ffb000', '#ffffff'],
        size: 2,
      })
      if (state.hull <= 0)
        destroy(`SHOT DOWN BY ${shooter.name?.toUpperCase() ?? 'UNKNOWN'}`)
    }
  }

  function onShipHit(ship, dmg, byPlayer, shooter) {
    if (
      byPlayer &&
      !ship.battle &&
      !(ship.mode === 'attack' && ship.target?.isPlayer)
    ) {
      events.emit('assault', ship)
      traffic.turnHostile(ship, 'attacked')
    }
    const byWing = shooter?.wing ? shooter : null
    if (byWing) traffic.wingHit(ship, byWing)
    if (!combat.damage(ship, dmg)) return
    ship.dead = true
    if (ship.wing) {
      combat.explode(ship.x, ship.y, ship.vx, ship.vy, true)
      events.emit('wingLost', ship.record)
      return
    }
    if (ship.ally) {
      combat.explode(ship.x, ship.y, ship.vx, ship.vy, true)
      events.emit('allyLost', ship)
      return
    }
    if (ship.flagship) {
      // a flagship goes up in a chain of blasts
      for (let i = 0; i < 6; i++) {
        const ox = (Math.random() - 0.5) * 140
        const oy = (Math.random() - 0.5) * 140
        setTimeout(
          () =>
            combat.explode(ship.x + ox, ship.y + oy, ship.vx, ship.vy, true),
          i * 180,
        )
      }
    }
    combat.explode(ship.x, ship.y, ship.vx, ship.vy, ship.role === 'patrol')
    const pool = LOOT[ship.role]
    const items = []
    const n = 1 + Math.floor(Math.random() * 3)
    for (let i = 0; i < n; i++) {
      const total = pool.reduce((a, [, w]) => a + w, 0)
      let r = Math.random() * total
      const id = pool.find(([, w]) => (r -= w) <= 0)?.[0] ?? pool[0][0]
      items.push({ id, qty: 1 + Math.floor(Math.random() * 3) })
    }
    combat.dropCargo(ship.x, ship.y, items, ship.vx, ship.vy)
    if (target === ship) target = null
    if (byWing) byWing.record.kills = (byWing.record.kills ?? 0) + 1
    events.emit('kill', { ship, byPlayer, byWing: byWing?.record ?? null })
  }

  function updateCombat(dt) {
    trafficCtx.playerActive = !docked && player.alive
    player.cruising = player.cruise === 'on'
    player.speed = speedOf(player)
    trafficCtx.wingOrder = state.resistance?.wingOrder ?? 'escort'
    trafficCtx.playerTarget = target
    traffic.update(dt, trafficCtx)
    combat.update(dt, {
      player,
      ships: traffic.ships,
      playerAlive: trafficCtx.playerActive,
      onPlayerHit,
      onShipHit,
    })
    if (trafficCtx.playerActive) {
      updateWeapons(dt)
      for (const c of combat.scoopable(player)) {
        if (speedOf(player) > 220) continue
        if (scoop?.(c)) {
          combat.removeCanister(c)
          particles.burst(c.x, c.y, {
            count: 8,
            speed: 40,
            life: 0.5,
            colours: ['#ffb000'],
            size: 2,
          })
        }
      }
    }
    if (target?.dead || (target && !traffic.ships.includes(target)))
      target = null
  }

  function destroy(reason) {
    if (!player.alive) return
    player.alive = false
    autoDocking = false
    player.cruise = 'off'
    particles.burst(player.x, player.y, {
      count: 90,
      speed: 260,
      life: 1.8,
      size: 4,
      vx: player.vx * 0.3,
      vy: player.vy * 0.3,
    })
    particles.burst(player.x, player.y, {
      count: 30,
      speed: 80,
      life: 2.4,
      size: 6,
      colours: ['#ffffff', '#ffb000'],
    })
    player.vx = player.vy = 0
    events.emit('destroyed', reason)
  }

  function update(dt) {
    time += dt
    if (space.station) space.station.angle += space.station.spin * dt
    updateCombat(dt)
    particles.update(dt)

    launchGrace = Math.max(0, launchGrace - dt)
    if (!docked && player.alive) {
      updateMassLock()
      let event = null
      if (autoDocking) {
        const st = space.station
        if (
          Math.hypot(st.x - player.x, st.y - player.y) >
          STATION.clearanceRange * 1.6
        ) {
          autoDocking = false
          events.emit('autodock', 'lost')
        } else autodock.step(player, st, dt)
      } else event = updatePlayer(player, input, dt, { massLocked, cruiseCap })
      if (event) events.emit(`cruise:${event}`)
      checkCollisions()
      checkBeacon(dt)
      updateBattle(dt)
      if (player.thrust > 0 && Math.random() < 0.5 && player.cruise === 'off') {
        const bx = player.x - Math.cos(player.angle) * 12
        const by = player.y - Math.sin(player.angle) * 12
        particles.burst(bx, by, {
          count: 1,
          speed: 20,
          life: 0.4,
          colours: ['#33ff66'],
          size: 2,
          vx: player.vx * 0.6,
          vy: player.vy * 0.6,
        })
      }
    }

    // camera: follow with a little look-ahead, zoom out with speed
    const lead = docked ? 0 : 0.3
    const tx = docked ? space.station.x : player.x + player.vx * lead
    const ty = docked ? space.station.y : player.y + player.vy * lead
    const k = 1 - Math.exp(-dt * 6)
    cam.x += (tx - cam.x) * (player.cruise === 'on' ? 1 : k)
    cam.y += (ty - cam.y) * (player.cruise === 'on' ? 1 : k)
    const zk = 1 - Math.exp(-dt * 2.2)
    cam.zoom = Math.exp(
      Math.log(cam.zoom) + (Math.log(targetZoom()) - Math.log(cam.zoom)) * zk,
    )

    hudTimer -= dt
    if (hudTimer <= 0) {
      hudTimer = 0.1
      events.emit('hud', snapshot())
    }
  }

  function battleInfo() {
    if (!battle || battle.done) return null
    const enemies = traffic.battleShips('enemy')
    const flag = enemies.find((s) => s.flagship)
    const a = battleAnchor()
    return {
      label: battle.plan.label,
      kind: battle.plan.kind,
      waiting: !battle.spawned,
      distance: Math.hypot(a.x - player.x, a.y - player.y),
      wave: battle.wave + 1,
      waves: battle.plan.waves.length,
      enemies: enemies.length,
      allies: traffic.battleShips('ally').length,
      flagship: flag
        ? {
            name: flag.name,
            hull: flag.hull / flag.maxHull,
            shield: flag.shield / flag.maxShield,
          }
        : null,
    }
  }

  function snapshot() {
    const nav = navList[navIndex] ?? null
    return {
      docked,
      alive: player.alive,
      speed: speedOf(player),
      cruise: player.cruise,
      autoDocking,
      assist: player.assist,
      massLocked,
      shield: vitals.shield,
      maxShield: maxShield(),
      laserTemp: vitals.laserTemp,
      overheated: vitals.overheated,
      target: target
        ? {
            name: target.name,
            faction: target.faction,
            hostile: target.mode === 'attack' && target.target?.isPlayer,
            shield: target.shield / target.maxShield,
            hull: target.hull / target.maxHull,
            distance: Math.hypot(target.x - player.x, target.y - player.y),
          }
        : null,
      threats: traffic.threats(player, 6000).length,
      battle: battleInfo(),
      scan: trafficCtx.scanProgress
        ? {
            faction: trafficCtx.scanProgress.ship.faction,
            progress: trafficCtx.scanProgress.progress,
          }
        : null,
      demand: trafficCtx.demand
        ? {
            faction: trafficCtx.demand.ship.faction,
            pirate: trafficCtx.demand.ship.role === 'pirate',
            left: trafficCtx.demand.left,
          }
        : null,
      nav,
      navDistance: nav
        ? Math.max(
            0,
            Math.hypot(nav.x - player.x, nav.y - player.y) - (nav.r ?? 0),
          )
        : 0,
    }
  }

  // ---------- drawing ----------

  function draw() {
    const pixel = 1 / cam.zoom
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#010402'
    ctx.fillRect(0, 0, w, h)
    drawStarfield(
      ctx,
      w,
      h,
      cam,
      { x: player.vx, y: player.vy },
      player.cruise === 'on',
    )
    drawDust(ctx, w, h, cam)

    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.scale(cam.zoom, cam.zoom)
    ctx.translate(-cam.x, -cam.y)

    const view = {
      x0: cam.x - w / 2 / cam.zoom,
      x1: cam.x + w / 2 / cam.zoom,
      y0: cam.y - h / 2 / cam.zoom,
      y1: cam.y + h / 2 / cam.zoom,
    }
    const visible = (x, y, r) =>
      x + r > view.x0 && x - r < view.x1 && y + r > view.y0 && y - r < view.y1

    // orbit lines
    ctx.strokeStyle = 'rgba(51, 255, 102, 0.07)'
    ctx.lineWidth = pixel
    for (const b of space.bodies) {
      if (b.kind !== 'planet') continue
      ctx.beginPath()
      ctx.arc(0, 0, b.orbit, 0, TAU)
      ctx.stroke()
    }

    if (visible(0, 0, space.star.r * 6)) drawStar(ctx, space.star, time)

    for (const b of space.bodies) {
      if (!visible(b.x, b.y, b.r * 2.5)) continue
      if (b.r * cam.zoom < 1.5) {
        ctx.fillStyle = 'rgba(166, 255, 191, 0.7)'
        ctx.fillRect(b.x - pixel, b.y - pixel, pixel * 2, pixel * 2)
      } else if (b.kind === 'planet') drawPlanet(ctx, b, time)
      else drawMoon(ctx, b)
    }

    const st = space.station
    if (st && visible(st.x, st.y, STATION.radius * 2)) {
      if (STATION.radius * cam.zoom < 4) {
        ctx.strokeStyle = PHOSPHOR.green
        ctx.lineWidth = pixel
        ctx.strokeRect(st.x - 4 * pixel, st.y - 4 * pixel, 8 * pixel, 8 * pixel)
      } else {
        drawStation(ctx, st, time, pixel, { cleared })
        // approach lane guide once cleared
        if (cleared && !docked) {
          const a = approachPoint(st, 900)
          const m = approachPoint(st, 0)
          ctx.save()
          ctx.setLineDash([12 * pixel, 10 * pixel])
          ctx.strokeStyle = 'rgba(51, 255, 102, 0.35)'
          ctx.lineWidth = pixel
          ctx.beginPath()
          ctx.moveTo(m.x, m.y)
          ctx.lineTo(a.x, a.y)
          ctx.stroke()
          ctx.restore()
        }
      }
    }

    if (space.beacon && visible(space.beacon.x, space.beacon.y, 800))
      drawBeacon(space.beacon, pixel)

    // traffic
    for (const s of traffic.ships) {
      if (s.stowed || !visible(s.x, s.y, 200 * (s.scale ?? 1))) continue
      const scale = Math.max(1, MIN_SHIP_PX / (SHIP.length * cam.zoom))
      drawShip(ctx, HULLS[s.shape], s.x, s.y, s.angle, scale * (s.scale ?? 1), {
        thrust: s.thrust,
        time,
        pixel,
      })
    }

    // you
    if (!docked && player.alive) {
      const scale = Math.max(1, MIN_SHIP_PX / (SHIP.length * cam.zoom))
      drawShip(
        ctx,
        HULLS[playerHull(state).shape],
        player.x,
        player.y,
        player.angle,
        scale,
        {
          thrust: player.thrust,
          time,
          pixel,
        },
      )
    }

    combat.draw(ctx, pixel, time, player)
    particles.draw(ctx, pixel)
    ctx.restore()

    // body labels when they're big enough to matter
    ctx.font = '15px VT323, monospace'
    ctx.textAlign = 'center'
    for (const s of traffic.ships) {
      if (!s.wing || s.stowed || docked) continue
      const sx = (s.x - cam.x) * cam.zoom + w / 2
      const sy = (s.y - cam.y) * cam.zoom + h / 2 + 22
      ctx.fillStyle = 'rgba(47, 216, 160, 0.75)'
      ctx.fillText(s.name.toUpperCase(), sx, sy)
    }
    for (const b of [
      space.star,
      ...space.bodies,
      ...(st ? [st] : []),
      ...(space.beacon ? [space.beacon] : []),
    ]) {
      const sr = (b.r ?? 0) * cam.zoom
      if (b.kind === 'moon' && sr < 3) continue
      const sx = (b.x - cam.x) * cam.zoom + w / 2
      const sy = (b.y - cam.y) * cam.zoom + h / 2 + Math.max(sr, 4) + 14
      if (sx < -100 || sx > w + 100 || sy < -20 || sy > h + 20) continue
      ctx.fillStyle =
        b.mainWorld || b.kind === 'station'
          ? 'rgba(166, 255, 191, 0.8)'
          : 'rgba(120, 255, 160, 0.45)'
      ctx.fillText(b.kind === 'station' ? b.name.toUpperCase() : b.name, sx, sy)
    }

    if (!docked) {
      drawCombatMarkers()
      drawNavMarker(ctx, w, h, cam, player, navList[navIndex])
      drawScanner(ctx, w, h, {
        player,
        space,
        ships: traffic.ships,
        nav: navList[navIndex],
        cruising: player.cruise === 'on',
      })
    }
  }

  // red brackets on anything shooting at you; the locked target gets a reticle
  function drawCombatMarkers() {
    const toScreen = (o) => [
      (o.x - cam.x) * cam.zoom + w / 2,
      (o.y - cam.y) * cam.zoom + h / 2,
    ]
    ctx.lineWidth = 1.3
    for (const s of traffic.threats(player, 8000)) {
      const [x, y] = toScreen(s)
      ctx.strokeStyle = PHOSPHOR.red
      ctx.strokeRect(x - 13, y - 13, 26, 26)
    }
    if (target) {
      const [x, y] = toScreen(target)
      const hostile = target.mode === 'attack' && target.target?.isPlayer
      ctx.strokeStyle = hostile ? PHOSPHOR.red : PHOSPHOR.bright
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(time * 1.2)
      for (let i = 0; i < 4; i++) {
        ctx.rotate(TAU / 4)
        ctx.beginPath()
        ctx.arc(0, 0, 20, -0.4, 0.4)
        ctx.stroke()
      }
      ctx.restore()
      // shield and hull bars
      const bw = 40
      ctx.fillStyle = 'rgba(0,0,0,0.6)'
      ctx.fillRect(x - bw / 2, y + 26, bw, 7)
      ctx.fillStyle = '#9fc4ff'
      ctx.fillRect(
        x - bw / 2,
        y + 26,
        (bw * Math.max(0, target.shield)) / target.maxShield,
        3,
      )
      ctx.fillStyle = hostile ? PHOSPHOR.red : PHOSPHOR.green
      ctx.fillRect(
        x - bw / 2,
        y + 30,
        (bw * Math.max(0, target.hull)) / target.maxHull,
        3,
      )
      ctx.font = '14px VT323, monospace'
      ctx.textAlign = 'center'
      ctx.fillText(target.name.toUpperCase(), x, y - 26)
    }
    for (const c of combat.canisters) {
      const [x, y] = toScreen(c)
      if (Math.hypot(c.x - player.x, c.y - player.y) > 1500) continue
      ctx.font = '13px VT323, monospace'
      ctx.textAlign = 'center'
      ctx.fillStyle = PHOSPHOR.amber
      ctx.fillText(combat.canisterLabel(c).toUpperCase(), x, y - 14)
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    update(dt)
    draw()
    if (running) raf = requestAnimationFrame(loop)
  }

  // ---------- lifecycle ----------

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    w = window.innerWidth
    h = window.innerHeight
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`
  }
  window.addEventListener('resize', resize)
  resize()

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoomBias = clamp(zoomBias * Math.exp(-e.deltaY * 0.001), 0.35, 2.5)
    },
    { passive: false },
  )

  // the system changed under you (the base just came online): rebuild it in place
  function rebuild() {
    const keep = { ...player }
    const wasDocked = docked
    enter(wasDocked ? 'docked' : 'arrive')
    if (!wasDocked) {
      Object.assign(player, keep)
      // a station just appeared around you: step clear of it
      const st = space.station
      const d = st ? Math.hypot(player.x - st.x, player.y - st.y) : Infinity
      if (d < STATION.radius + 400) {
        const a = Math.atan2(player.y - st.y, player.x - st.x)
        player.x = st.x + Math.cos(a) * (STATION.radius + 400)
        player.y = st.y + Math.sin(a) * (STATION.radius + 400)
      }
      snapCamera()
    }
  }

  // the day moved on while you sat docked: a siege may have arrived
  function rebattle() {
    if (battle?.spawned) return
    const plan = battlePlan?.(space.system)
    battle = plan
      ? { plan, wave: -1, spawned: false, done: false, nextWave: 0 }
      : null
  }

  return {
    enter,
    launch,
    rebuild,
    rebattle,
    start() {
      if (running) return
      running = true
      last = performance.now()
      raf = requestAnimationFrame(loop)
    },
    stop() {
      running = false
      cancelAnimationFrame(raf)
      input.clear()
    },
    isDocked: () => docked,
    debug: () => ({ player, cam, traffic, combat, vitals, battle }),
    battleActive: () => Boolean(battle && battle.spawned && !battle.done),
    isAlive: () => player.alive,
    space: () => space,
    toggleCruise() {
      if (docked || !player.alive) return null
      if (player.cruise === 'on') return dropOut(player, 'manual')
      if (player.cruise === 'spooling') {
        player.cruise = 'off'
        return 'cancelled'
      }
      updateMassLock()
      if (massLocked) return 'blocked'
      player.cruise = 'spooling'
      player.spool = 0
      return 'spooling'
    },
    // Docking computer: needs the upgrade, a station, and to be within clearance range
    toggleAutodock() {
      if (docked || !player.alive) return null
      if (!state.equipment.dockingComputer) return 'none'
      if (autoDocking) {
        autoDocking = false
        return 'off'
      }
      const st = space.station
      if (!st) return 'nostation'
      if (Math.hypot(st.x - player.x, st.y - player.y) > STATION.clearanceRange)
        return 'range'
      if (player.cruise !== 'off') dropOut(player, 'manual')
      autodock.reset()
      autoDocking = true
      cleared = true
      return 'on'
    },
    // R: lock the nearest ship
    cycleTarget() {
      if (docked || !player.alive) return null
      target = traffic.nearest(player)
      return target
    },
    // throw cargo out of the airlock: items [{ id, qty }]
    jettison(items) {
      combat.dropCargo(
        player.x - Math.cos(player.angle) * 40,
        player.y - Math.sin(player.angle) * 40,
        items,
        player.vx - Math.cos(player.angle) * 120,
        player.vy - Math.sin(player.angle) * 120,
        8,
      )
      traffic.satisfied()
    },
    demandActive: () => Boolean(trafficCtx.demand),
    toggleAssist() {
      player.assist = !player.assist
      return player.assist
    },
    cycleNav() {
      navIndex = (navIndex + 1) % navList.length
      return navList[navIndex]
    },
    // Hyperspace needs open space: no mass lock, not docked
    hyperspaceCheck() {
      if (docked) return 'DOCKED · LAUNCH FIRST'
      if (!player.alive) return 'NO SHIP'
      updateMassLock()
      if (traffic.threats(player).length)
        return 'HOSTILES IN RANGE · MASS LOCKED'
      if (massLocked) return 'MASS LOCKED · MOVE AWAY FROM NEARBY BODIES'
      return null
    },
  }
}
