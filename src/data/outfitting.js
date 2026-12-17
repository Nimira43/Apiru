import { cargoCapacityFor, RACK_BONUS } from './hulls.js'

// Ship upgrades. minTech: the lowest tech level that sells it.
export const OUTFITTING = [
  {
    id: 'cargoRacks',
    name: 'Cargo Racks',
    desc: `Extra bulkhead racking. +${RACK_BONUS} tonnes of hold on any hull.`,
    price: 400,
    minTech: 4,
    apply: (state) => {
      state.cargoCapacity = cargoCapacityFor(state)
    },
  },
  {
    id: 'fuelTank',
    name: 'Extended Fuel Tank',
    desc: 'Larger hyperspace tank. Range 7 → 10 light-years.',
    price: 650,
    minTech: 6,
    apply: (state) => {
      state.maxFuel = 10
    },
  },
  {
    id: 'beamLaser',
    name: 'Beam Laser',
    desc: 'Harder-hitting, faster-firing, cooler-running than the pulse laser.',
    price: 900,
    minTech: 8,
    apply: () => {},
  },
  {
    id: 'shieldBooster',
    name: 'Shield Booster',
    desc: 'Shield capacity 100 → 160.',
    price: 700,
    minTech: 7,
    apply: () => {},
  },
  {
    id: 'militaryArmour',
    name: 'Military Armour',
    desc: 'Composite hull plating. Hull damage reduced by a third.',
    price: 800,
    minTech: 6,
    apply: () => {},
  },
  {
    id: 'dockingComputer',
    name: 'Docking Computer',
    desc: 'Flies you into the slot. [K] within clearance range.',
    price: 1200,
    minTech: 9,
    apply: () => {},
  },
]

export function canBuyUpgrade(state, system, item) {
  if (state.equipment[item.id]) return 'INSTALLED'
  if (system.tech < item.minTech) return `NEEDS TECH ${item.minTech}`
  if (state.credits < item.price) return 'TOO EXPENSIVE'
  return null
}

export function buyUpgrade(state, system, item) {
  if (canBuyUpgrade(state, system, item)) return false
  state.credits -= item.price
  state.equipment[item.id] = true
  item.apply(state)
  return true
}
