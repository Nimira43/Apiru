export function seedFromUrl() {
  const match = location.hash.match(/seed=([0-9a-z]+)/i)
  return match ? match[1].toLowerCase() : null
}
