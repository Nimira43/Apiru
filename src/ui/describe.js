import { FACTIONS, cultureFaction, isEmpire } from '../data/factions.js'
import { CULTURES } from '../data/cultures.js'
import { REGION_LABELS } from '../data/worlds.js'

export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  )

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

export const formatAU = (au) => (au < 10 ? au.toFixed(2) : au.toFixed(0))

export function formatYear(years) {
  const days = years * 365.25
  if (days < 1) return `${Math.round(days * 24)} hours`
  if (days < 730) return `${Math.round(days)} days`
  return `${years < 100 ? years.toFixed(1) : Math.round(years)} years`
}

export function formatPopulation(billions) {
  if (!billions) return 'None'
  if (billions >= 1) return `${billions.toFixed(1)} billion`
  return `${Math.max(1, Math.round(billions * 1000))} million`
}

export const formatCredits = (cr) =>
  `${cr.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} CR`

// [██████░░░░] style bar, segments filled by fraction
export function bar(fraction, segments = 10) {
  const n = Math.round(Math.max(0, Math.min(1, fraction)) * segments)
  return `${'█'.repeat(n)}${'░'.repeat(segments - n)}`
}

export function starClassLine(s) {
  return `<i class="class-dot" style="color:${s.cls.colour};background:${s.cls.colour}"></i>${s.cls.code}-type ${s.cls.label}`
}

export function allegianceLine(s) {
  const f = FACTIONS[s.owner]
  return `<i class="faction-dot" style="background:${f.colour}"></i>${esc(f.name)}`
}

export const regionLabel = (s) => REGION_LABELS[s.region] ?? s.region

// Who settled it vs who holds it now
export function heritageLine(s) {
  const founders = cultureFaction(s.heritage)
  const label = CULTURES[s.heritage].label
  if (s.owner === 'apiru') return `${label} · free`
  if (!isEmpire(s.owner) || founders.id === s.owner) return label
  return founders.id === 'independent'
    ? `${label} · annexed`
    : `${label} · conquered`
}

export function stabilityClass(v) {
  if (v === null) return ''
  if (v < 35) return 'crit'
  if (v < 60) return 'warn'
  return ''
}
