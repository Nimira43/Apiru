export function hexToRgb(hex) {
  let v = hex.replace('#', '')
  if (v.length === 3)
    v = v
      .split('')
      .map((c) => c + c)
      .join('')
  const n = parseInt(v, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r},${g},${b},${alpha})`
}

export function shade(hex, amount) {
  const [r, g, b] = hexToRgb(hex)
  const f = (c) =>
    Math.round(amount < 0 ? c * (1 + amount) : c + (255 - c) * amount)
  return `rgb(${f(r)},${f(g)},${f(b)})`
}

// Soft glow sprites, cached per colour (from Starfield)
const sprites = new Map()
export function glowSprite(colour) {
  if (sprites.has(colour)) return sprites.get(colour)
  const size = 64
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  )
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.16, colour)
  grad.addColorStop(0.25, rgba(colour, 0.85))
  grad.addColorStop(0.45, rgba(colour, 0.18))
  grad.addColorStop(1, rgba(colour, 0))
  g.fillStyle = grad
  g.fillRect(0, 0, size, size)
  sprites.set(colour, c)
  return c
}

// The terminal palette, for canvas drawing (CSS has its own copy in :root)
export const PHOSPHOR = {
  green: '#33ff66',
  bright: '#a6ffbf',
  amber: '#ffb000',
  red: '#ff4a3d',
}
