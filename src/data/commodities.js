// Trade goods. Prices are in credits per tonne.
//
// econ:     price multiplier by economy type (<1 = produced here, cheap; >1 = in demand)
// tech:     price slope with tech level (negative = cheaper on high-tech worlds)
// mod:      extra multiplier from region, government or faction
// essential: price climbs on unstable worlds
// illegal:  factions that ban it (independents never ban anything)
// producers: for contraband and rare goods, the only places that stock it
// penalty:  multiplier on customs fines (heresy is punished hardest)

export const COMMODITIES = [
  {
    id: 'grain',
    name: 'Grain & Foodstuffs',
    base: 6,
    econ: {
      Agricultural: 0.55,
      Industrial: 1.35,
      Mining: 1.3,
      'High-Tech': 1.35,
      Refinery: 1.2,
    },
    essential: true,
  },
  {
    id: 'textiles',
    name: 'Textiles',
    base: 9,
    econ: { Agricultural: 0.6, Industrial: 1.25, Frontier: 1.3, Mining: 1.15 },
  },
  {
    id: 'ore',
    name: 'Ore',
    base: 5,
    econ: { Mining: 0.5, Refinery: 1.45, Industrial: 1.25 },
  },
  {
    id: 'tin',
    name: 'Tin',
    base: 28,
    econ: { Mining: 0.6, Industrial: 1.25, Refinery: 1.15 },
    // the Hegemony's foundries cannot get enough of it
    mod: (s) => (s.owner === 'ashkur' ? 1.4 : 1),
    producers: (s) => s.economy === 'Mining',
  },
  {
    id: 'alloys',
    name: 'Alloys',
    base: 22,
    econ: { Refinery: 0.6, Industrial: 1.3, 'High-Tech': 1.25, Mining: 1.1 },
  },
  {
    id: 'fuel',
    name: 'Fuel Cells',
    base: 14,
    econ: { Refinery: 0.55, Frontier: 1.35, Mining: 1.3, Agricultural: 1.1 },
  },
  {
    id: 'machinery',
    name: 'Machinery',
    base: 38,
    econ: { Industrial: 0.6, Agricultural: 1.35, Mining: 1.35, Frontier: 1.4 },
    tech: -0.12,
  },
  {
    id: 'electronics',
    name: 'Electronics',
    base: 60,
    econ: {
      'High-Tech': 0.55,
      Industrial: 1.25,
      Refinery: 1.25,
      Agricultural: 1.3,
      Frontier: 1.4,
    },
    tech: -0.18,
  },
  {
    id: 'medicine',
    name: 'Medicine',
    base: 45,
    econ: { 'High-Tech': 0.6, Frontier: 1.45, Mining: 1.2, Agricultural: 1.15 },
    tech: -0.1,
    mod: (s) => (s.government === 'Anarchy' ? 1.3 : 1),
    essential: true,
  },
  {
    id: 'incense',
    name: 'Incense & Sacred Oils',
    base: 32,
    econ: { Agricultural: 0.6 },
    // the Temple burns through it
    mod: (s) =>
      s.owner === 'nekhet'
        ? s.capital
          ? 1.8
          : 1.5
        : s.government === 'Theocracy'
          ? 1.3
          : 1,
  },
  {
    id: 'luxuries',
    name: 'Luxuries',
    base: 85,
    econ: { Agricultural: 0.75, 'High-Tech': 0.7, Mining: 1.3, Frontier: 1.25 },
    mod: (s) => (s.capital ? 1.6 : s.region === 'core' ? 1.25 : 1),
  },
  {
    id: 'weapons',
    name: 'Weapons',
    base: 70,
    econ: { Industrial: 0.65, 'High-Tech': 0.8, Frontier: 1.3 },
    mod: (s) =>
      (s.region === 'border' ? 1.35 : 1) *
      (s.government === 'Military Governorate' ? 1.3 : 1) *
      (s.government === 'Anarchy' ? 1.25 : 1),
    essential: true,
    // the Holy Orders allow no private arms in Nekheti space
    illegal: ['nekhet'],
  },
  {
    id: 'lotus',
    name: 'Blue Lotus',
    base: 90,
    econ: { Agricultural: 0.45 },
    illegal: ['ashkur', 'nekhet'],
    producers: (s) => s.owner === 'independent' && s.economy === 'Agricultural',
  },
  {
    id: 'scriptures',
    name: 'Disc Scriptures',
    base: 40,
    // heresy in Nekhet; the hidden Pure pay almost anything for them
    mod: (s) =>
      s.government === 'Theocracy' ? 0.5 : s.owner === 'nekhet' ? 3.2 : 1,
    illegal: ['nekhet'],
    penalty: 4,
    producers: (s) => s.government === 'Theocracy',
  },
  {
    id: 'papers',
    name: 'Forged Papers',
    base: 110,
    mod: (s) =>
      s.government === 'Anarchy'
        ? 0.5
        : s.government === 'Penal Colony'
          ? 1.9
          : s.conquered
            ? 1.5
            : 1,
    illegal: ['ashkur', 'nekhet'],
    producers: (s) => s.government === 'Anarchy',
  },
]

export const COMMODITY = Object.fromEntries(COMMODITIES.map((c) => [c.id, c]))

export const isIllegal = (c, faction) => Boolean(c.illegal?.includes(faction))
