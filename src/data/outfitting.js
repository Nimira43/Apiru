// Ship upgrades. minTech: the lowest tech level that sells it.
export const OUTFITTING = [
  {
    id: 'cargoRacks',
    name: 'Cargo Racks',
    desc: 'Extra bulkhead racking. Hold 20 → 35 tonnes.',
    price: 400,
    minTech: 4,
    apply: (state) => {
      state.cargoCapacity = 35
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
