// Background music: plays public/music/Track01.mp3 … Track06.mp3 in order and
// loops back to the start, forever. Browsers block audio until the player
// interacts with the page, so it starts on the first key press or click.
//
// Keys: P = pause / resume · ] = next track

const TRACK_COUNT = 6
const VOLUME = 0.5
const FADE_MS = 1500

const trackUrl = (i) =>
  `${import.meta.env.BASE_URL}music/Track${String(i + 1).padStart(2, '0')}.mp3`

export function createMusic({ onTrack } = {}) {
  const audio = new Audio()
  audio.preload = 'auto'
  audio.volume = 0
  let index = 0
  let started = false
  let failures = 0 // consecutive tracks that wouldn't load
  let fadeRaf = 0

  function fadeTo(target, ms = FADE_MS) {
    cancelAnimationFrame(fadeRaf)
    const from = audio.volume
    const start = performance.now()
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms)
      audio.volume = from + (target - from) * t
      if (t < 1) fadeRaf = requestAnimationFrame(step)
    }
    fadeRaf = requestAnimationFrame(step)
  }

  function play(i) {
    index = ((i % TRACK_COUNT) + TRACK_COUNT) % TRACK_COUNT
    audio.src = trackUrl(index)
    audio.volume = 0
    audio
      .play()
      .then(() => {
        failures = 0
        fadeTo(VOLUME)
        onTrack?.(index + 1)
      })
      .catch(() => {}) // a load failure is handled by the 'error' event below
  }

  // continuous play: when one track ends, start the next
  audio.addEventListener('ended', () => play(index + 1))

  // a missing or broken file: skip it, but don't spin forever if none load
  audio.addEventListener('error', () => {
    failures++
    if (failures < TRACK_COUNT) play(index + 1)
    else console.warn('Music: no tracks could be loaded from public/music/')
  })

  function start() {
    if (started) return
    started = true
    play(0)
  }

  // first interaction starts the music (and is the only way browsers allow it)
  const arm = () => {
    start()
    window.removeEventListener('keydown', arm)
    window.removeEventListener('pointerdown', arm)
  }
  window.addEventListener('keydown', arm)
  window.addEventListener('pointerdown', arm)

  window.addEventListener('keydown', (e) => {
    if (!started || e.repeat || e.target.tagName === 'INPUT') return
    if (e.key.toLowerCase() === 'p') {
      if (audio.paused) {
        audio.play().catch(() => {})
        fadeTo(VOLUME, 400)
      } else audio.pause()
    }
    if (e.key === ']') play(index + 1)
  })

  return {
    start,
    next: () => play(index + 1),
    toggle: () => (audio.paused ? audio.play() : audio.pause()),
    get track() {
      return index + 1
    },
  }
}
