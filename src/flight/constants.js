// Tuning for normal-space flight. World units are abstract ("u"); the ship is ~26u long.
export const SHIP = {
  thrust: 260, // u/s² forward
  reverse: 150,
  strafe: 140,
  turnRate: 3.0, // rad/s
  maxSpeed: 320, // flight-assist speed cap
  maxSpeedFree: 440, // cap with flight assist off
  assistDamp: 2.4, // how quickly assist kills sideways drift (per second)
  brake: 0.8, // assist braking when no thrust is held
  length: 26,
  radius: 11,
}

// In-system cruise drive (Elite's J-drive / supercruise)
export const CRUISE = {
  min: 1500,
  max: 90000,
  spool: 1.4, // seconds to engage
  turnRate: 1.1,
  accel: 0.7,
  decel: 2.4,
  approach: 0.8, // speed cap = this × distance to the nearest mass lock edge
  dropSpeed: 240,
}

export const STATION = {
  radius: 320,
  slotHalfWidth: 38,
  slotDepth: 0.3, // slot runs from the rim in to this fraction of the radius
  bay: 0.55, // reaching this fraction of the radius inside the slot = docked
  spin: 0.11, // rad/s
  clearanceRange: 2500,
  massLock: 3000,
  dockSpeed: 95, // max speed relative to the slot
  dockAngle: 0.5, // max heading error, radians
}

export const MASS_LOCK = {
  star: 2.5, // × radius
  planet: 1.6,
  moon: 2.2,
}

export const SCANNER_RANGE = {
  normal: 9000,
  cruise: 160000,
}
