export const TAU = Math.PI * 2

export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v)
export const lerp = (a, b, t) => a + (b - a) * t
export const easeOut = (t) => 1 - Math.pow(1 - t, 3)
export const easeIn = (t) => t * t * t

export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)

const NUMERALS = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
]

export function roman(n) {
  let out = ''
  for (const [v, s] of NUMERALS) {
    while (n >= v) {
      out += s
      n -= v
    }
  }
  return out
}

// Minimal binary min-heap keyed on .priority
export function createHeap() {
  const items = []
  const up = (i) => {
    while (i > 0) {
      const p = (i - 1) >> 1
      if (items[p].priority <= items[i].priority) break
      ;[items[p], items[i]] = [items[i], items[p]]
      i = p
    }
  }
  const down = (i) => {
    const n = items.length
    for (;;) {
      const l = i * 2 + 1
      const r = l + 1
      let m = i
      if (l < n && items[l].priority < items[m].priority) m = l
      if (r < n && items[r].priority < items[m].priority) m = r
      if (m === i) break
      ;[items[m], items[i]] = [items[i], items[m]]
      i = m
    }
  }
  return {
    get size() {
      return items.length
    },
    push(item) {
      items.push(item)
      up(items.length - 1)
    },
    pop() {
      const top = items[0]
      const last = items.pop()
      if (items.length) {
        items[0] = last
        down(0)
      }
      return top
    },
  }
}
