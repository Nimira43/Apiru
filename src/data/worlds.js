export const IMPERIAL_GOVERNMENTS = [
  ['Imperial Province', 6],
  ['Military Governorate', 3],
  ['Client Kingdom', 2],
  ['Penal Colony', 1],
]

export const INDEPENDENT_GOVERNMENTS = [
  ['Anarchy', 3],
  ['Feudal Lordship', 3],
  ['Free Confederacy', 3],
  ['Corporate Charter', 2],
  ['Theocracy', 2],
  ['Commonwealth', 2],
]

// Economy weights shift with tech level: [name, lowTechWeight, highTechWeight]
export const ECONOMIES = [
  ['Agricultural', 6, 2],
  ['Mining', 5, 2],
  ['Frontier', 4, 0],
  ['Refinery', 2, 3],
  ['Industrial', 1, 5],
  ['High-Tech', 0, 4],
]

export const REGION_LABELS = {
  capital: 'Throne World',
  core: 'Core',
  province: 'Province',
  border: 'Contested Border',
  march: 'The March',
  fringe: 'Fringe',
  wilds: 'Unclaimed Wilds',
  free: 'Free World',
}
