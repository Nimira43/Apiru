// Temporary states a system can be in. Each lasts a number of days.
//
// stability: change per day while active
// unrest:    change per day while active
// prices:    multipliers on a commodity's price ('*exports' / '*imports' apply to
//            whatever the world produces / needs)
// marker:    how it shows on the galaxy map's events layer

export const CONDITIONS = {
  famine: {
    label: 'Famine',
    stability: -0.5,
    unrest: 0.4,
    prices: { grain: 2.8, medicine: 1.4, luxuries: 0.7 },
    marker: { shape: 'ring', colour: '#ffb000' },
  },
  plague: {
    label: 'Plague',
    stability: -0.4,
    unrest: 0.2,
    prices: { medicine: 3, grain: 1.3, luxuries: 0.6 },
    marker: { shape: 'cross', colour: '#ff4a3d' },
  },
  boom: {
    label: 'Trade Boom',
    stability: 0.25,
    unrest: -0.2,
    prices: { '*exports': 0.8, '*imports': 1.25, luxuries: 1.2 },
    marker: { shape: 'up', colour: '#33ff66' },
  },
  warzone: {
    label: 'War Zone',
    stability: -0.6,
    unrest: 0.3,
    prices: { weapons: 1.7, fuel: 1.5, medicine: 1.5, luxuries: 0.6 },
    marker: { shape: 'x', colour: '#ff4a3d' },
  },
  rebellion: {
    label: 'Rebellion',
    stability: -0.4,
    unrest: 0,
    prices: { weapons: 2, medicine: 1.6, grain: 1.4, papers: 1.5 },
    marker: { shape: 'triangle', colour: '#ffb000' },
  },
  crusade: {
    label: 'Crusade',
    stability: -0.8,
    unrest: 0.5,
    prices: { incense: 1.8, weapons: 1.6, scriptures: 1.5, medicine: 1.3 },
    marker: { shape: 'sun', colour: '#d8b25a' },
  },
  purge: {
    label: 'Weigher Purge',
    stability: -0.5,
    unrest: -2.5, // fear works, for a while
    prices: { scriptures: 1.6, papers: 1.4 },
    marker: { shape: 'ring', colour: '#d8b25a' },
  },
}

export const hasCondition = (s, type) =>
  s.conditions?.some((c) => c.type === type)

export function addCondition(s, type, until) {
  s.conditions ??= []
  const existing = s.conditions.find((c) => c.type === type)
  if (existing) existing.until = Math.max(existing.until, until)
  else s.conditions.push({ type, until })
}

export function removeCondition(s, type) {
  if (s.conditions) s.conditions = s.conditions.filter((c) => c.type !== type)
}

// Combined price multiplier for one commodity in one system
export function conditionPriceFactor(s, commodityId, produced) {
  let f = 1
  for (const { type } of s.conditions ?? []) {
    const p = CONDITIONS[type].prices
    if (p[commodityId]) f *= p[commodityId]
    else if (produced && p['*exports']) f *= p['*exports']
    else if (!produced && p['*imports']) f *= p['*imports']
  }
  return f
}
