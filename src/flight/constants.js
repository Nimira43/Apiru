export const SHIP = {
  thrust: 260, 
  reverse: 150,
  strafe: 140,
  turnRate: 3.0, 
  maxSpeed: 320, 
  maxSpeedFree: 440, 
  assistDamp: 2.4, 
  brake: 0.8, 
  length: 26,
  radius: 11,
}

export const CRUISE = {
  min: 1500,
  max: 90000,
  spool: 1.4, 
  turnRate: 1.1,
  accel: 0.7,
  decel: 2.4,
  approach: 0.8, 
  dropSpeed: 240,
}

export const STATION = {
  radius: 320,
  slotHalfWidth: 38,
  slotDepth: 0.3, 
  bay: 0.55, 
  spin: 0.11, 
  clearanceRange: 2500,
  massLock: 3000,
  dockSpeed: 95, 
  dockAngle: 0.5, 
}

export const MASS_LOCK = {
  star: 2.5, 
  planet: 1.6,
  moon: 2.2,
}

export const SCANNER_RANGE = {
  normal: 9000,
  cruise: 160000,
}
