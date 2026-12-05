// Dev helper: #seed=abc123 in the URL forces the galaxy seed for a new game
export function seedFromUrl() {
  const match = location.hash.match(/seed=([0-9a-z]+)/i)
  return match ? match[1].toLowerCase() : null
}
