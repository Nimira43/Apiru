import { CULTURES } from '../data/cultures.js'

const VOWEL = /[aeiouy]/

// Shapes that read badly in any culture
const REJECT = [
  /([aeiouy])\1/, // doubled vowel: "aa"
  /([^aeiouy])\1\1/, // tripled consonant
  /[^aeiouy]{4,}/, // four consonants in a row: "rshk"
  /^[^aeiouy]{3}/, // three-consonant opening
  /[^aeiouy]{3}$/, // three-consonant ending
  /^.?$/, // too short to be a name
]

const capitalise = (s) => s.charAt(0).toUpperCase() + s.slice(1)

// Build one candidate name from a culture's phonology.
// `extra` adds syllables: used as a fallback when a culture runs short of unique names.
export function generateName(rng, cultureId, extra = 0) {
  const c = CULTURES[cultureId]
  for (let attempt = 0; attempt < 40; attempt++) {
    const count = rng.pickWeighted(c.syllables) + extra
    let s = ''
    for (let i = 0; i < count; i++) {
      s += rng.pickWeighted(c.onsets) + rng.pickWeighted(c.nuclei)
      // codas mid-word make consonant clusters, so they're rarer there
      const last = i === count - 1
      if (last || rng.chance(0.35)) s += rng.pickWeighted(c.codas)
    }

    if (c.endings && rng.chance(c.endings.chance)) {
      const end = rng.pickWeighted(c.endings.list)
      if (VOWEL.test(s.at(-1)) && VOWEL.test(end[0])) s = s.slice(0, -1)
      s += end
    }

    if (s.length < c.minLen || s.length > c.maxLen + extra * 2) continue
    if (REJECT.some((re) => re.test(s))) continue
    return capitalise(s)
  }
  return null
}

// Hands out names that are unique across the whole galaxy.
// Always terminates: it lengthens names rather than ever reusing one.
export function createNameRegistry(rng, reserved = []) {
  const taken = new Set(reserved.map((n) => n.toLowerCase()))
  return (cultureId) => {
    for (let extra = 0; ; extra++) {
      for (let i = 0; i < 30; i++) {
        const name = generateName(rng, cultureId, extra)
        if (name && !taken.has(name.toLowerCase())) {
          taken.add(name.toLowerCase())
          return name
        }
      }
    }
  }
}

// Survey catalogue designations for minor stars, e.g. "HG-2291"
export function createSurveyRegistry(rng) {
  const taken = new Set()
  return (cultureId) => {
    const prefix = CULTURES[cultureId].survey
    let code
    do code = `${prefix}-${rng.int(1000, 9999)}`
    while (taken.has(code))
    taken.add(code)
    return code
  }
}
