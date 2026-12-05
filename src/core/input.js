// Held-key state for continuous controls (thrust, turning).
// One-off actions (toggle cruise, open map) are handled by keydown listeners instead.
const BLOCK_SCROLL = new Set([
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
  ' ',
])

export function createInput() {
  const down = new Set()

  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return
    const k = e.key.toLowerCase()
    down.add(k)
    if (BLOCK_SCROLL.has(k)) e.preventDefault()
  })
  window.addEventListener('keyup', (e) => down.delete(e.key.toLowerCase()))
  window.addEventListener('blur', () => down.clear())

  return {
    isDown: (...keys) => keys.some((k) => down.has(k)),
    // -1, 0 or 1 from a pair of opposing key groups
    axis(negative, positive) {
      return (
        (positive.some((k) => down.has(k)) ? 1 : 0) -
        (negative.some((k) => down.has(k)) ? 1 : 0)
      )
    },
    clear: () => down.clear(),
  }
}
