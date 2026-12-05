// Tiny event bus: lets scenes and UI talk without importing each other
export function createBus() {
  const handlers = new Map()
  return {
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, new Set())
      handlers.get(type).add(fn)
      return () => handlers.get(type).delete(fn)
    },
    emit(type, payload) {
      handlers.get(type)?.forEach((fn) => fn(payload))
    },
  }
}
