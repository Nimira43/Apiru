// Ship classes for non-player ships, and the player's weapons and shields.
//
// weapon: damage per bolt, seconds between shots, bolt speed and lifetime

const BOLT = { speed: 820, life: 1.25 }

export const SHIP_CLASSES = {
  trader: {
    hull: 50,
    shield: 20,
    speed: [170, 240],
    turn: 2,
    weapon: null,
  },
  patrol: {
    hull: 80,
    shield: 60,
    speed: [270, 310],
    turn: 2.6,
    weapon: { damage: 9, cooldown: 0.3, ...BOLT },
  },
  pirate: {
    hull: 60,
    shield: 30,
    speed: [250, 300],
    turn: 2.7,
    weapon: { damage: 7, cooldown: 0.34, ...BOLT },
  },
}

// The Holy Orders fly heavier, slower ships than the Hegemony
export const FACTION_TWEAKS = {
  nekhet: {
    patrol: {
      hull: 110,
      shield: 80,
      speed: [230, 260],
      turn: 2.1,
      damage: 11,
      cooldown: 0.4,
    },
  },
}

export const SHIP_NAMES = {
  ashkur: { trader: 'Ashkuri Freighter', patrol: 'Hegemony Interceptor' },
  nekhet: { trader: 'Temple Barge', patrol: 'Holy Order Cutter' },
  apiru: {
    trader: 'ʿApiru Runner',
    patrol: 'ʿApiru Guard',
    wing: 'ʿApiru Wingman',
  },
  independent: {
    trader: 'Free Trader',
    patrol: 'March Militia',
    pirate: 'Raider',
  },
}

export const PLAYER_WEAPONS = {
  pulse: {
    name: 'Pulse Laser',
    damage: 9.6, // +20% after play-testing
    cooldown: 0.13,
    heat: 7,
    speed: 1000,
    life: 1.05,
  },
  beam: {
    name: 'Beam Laser',
    damage: 11,
    cooldown: 0.11,
    heat: 6.2,
    speed: 1100,
    life: 1.05,
  },
}

export const PLAYER_SHIELD = {
  base: 100,
  boosted: 160,
  regen: 9, // per second
  delay: 3, // seconds after a hit before it starts recharging
}

export const LASER = {
  cooling: 32, // heat lost per second
  overheat: 100,
  recover: 45, // heat level at which an overheated laser fires again
}

// What a destroyed ship spills: weighted commodity ids
export const LOOT = {
  trader: [
    ['grain', 3],
    ['textiles', 2],
    ['machinery', 2],
    ['alloys', 2],
    ['luxuries', 1],
    ['medicine', 1],
  ],
  patrol: [
    ['weapons', 3],
    ['fuel', 3],
    ['alloys', 1],
    ['medicine', 1],
  ],
  pirate: [
    ['lotus', 3],
    ['papers', 1],
    ['weapons', 2],
    ['luxuries', 2],
    ['electronics', 1],
  ],
}
