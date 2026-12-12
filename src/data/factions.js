// Working names: rename freely, nothing else depends on the strings
export const FACTIONS = {
  ashkur: {
    id: 'ashkur',
    name: 'Hegemony of Ashkur',
    short: 'Ashkur',
    adjective: 'Ashkuri',
    culture: 'ashkuri',
    capital: 'Ashkur',
    colour: '#d0573f',
  },
  nekhet: {
    id: 'nekhet',
    name: 'Throne of Nekhet',
    short: 'Nekhet',
    adjective: 'Nekheti',
    culture: 'nekheti',
    capital: 'Nekhet',
    colour: '#4f9bd9',
  },
  // the alliance of free worlds you build
  apiru: {
    id: 'apiru',
    name: 'The ʿApiru Alliance',
    short: 'ʿApiru',
    adjective: 'ʿApiru',
    culture: 'frontier',
    colour: '#2fd8a0',
  },
  independent: {
    id: 'independent',
    name: 'Independent',
    short: 'Independent',
    adjective: 'Independent',
    culture: 'frontier',
    colour: '#7d9b84',
  },
}

export const EMPIRES = ['ashkur', 'nekhet']

export const isEmpire = (f) => f === 'ashkur' || f === 'nekhet'

export const cultureFaction = (culture) =>
  Object.values(FACTIONS).find((f) => f.culture === culture && f.id !== 'apiru')
