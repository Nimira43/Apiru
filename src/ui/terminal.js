const reduceMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Type text into an element one character at a time, like a teletype.
// Resolves when done; skip() finishes instantly.
export function typeInto(el, text, { speed = 14 } = {}) {
  let skip = false
  let i = 0
  const promise = new Promise((resolve) => {
    if (reduceMotion()) {
      el.textContent = text
      return resolve()
    }
    function tick() {
      if (skip) i = text.length
      else i += 1
      el.textContent = text.slice(0, i)
      if (i < text.length) setTimeout(tick, speed)
      else resolve()
    }
    tick()
  })
  promise.skip = () => (skip = true)
  return promise
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms))
