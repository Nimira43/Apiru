import { typeInto, wait } from '../ui/terminal.js'

const BOOT = [
  'ʿAPIRU NAVIGATION CORE · REV 0.1',
  'STELLAR CARTOGRAPHY ............ ONLINE',
  'SURVEY CATALOGUES HG / TN / UX .. LOADED',
  'HYPERSPACE DRIVE ............... CHARGED',
  '',
  'Two thrones divide the stars.',
  'Between them lies the March, and the ʿApiru: those who answer to no one.',
]

// Boot sequence, then wait for New / Continue. Resolves 'new' or 'continue'.
export function runTitle(root, { canContinue }) {
  root.hidden = false
  root.innerHTML = `
    <div class="title-inner">
      <h1 class="title-word">‘APIRU</h1>
      <div class="title-boot" data-boot></div>
      <div class="title-menu" data-menu hidden>
        <button data-act="new">[N] NEW COMMANDER</button>
        ${canContinue ? '<button data-act="continue">[C] CONTINUE</button>' : ''}
      </div>
    </div>`
  const boot = root.querySelector('[data-boot]')
  const menu = root.querySelector('[data-menu]')
  let skipping = false
  let current = null

  const skip = () => {
    skipping = true
    current?.skip()
  }
  window.addEventListener('keydown', skip, { once: true })
  root.addEventListener('pointerdown', skip, { once: true })

  return new Promise((resolve) => {
    ;(async () => {
      for (const text of BOOT) {
        const line = document.createElement('div')
        line.className =
          text.startsWith('Two') || text.startsWith('Between') ? 'lore' : ''
        boot.appendChild(line)
        current = typeInto(line, text || ' ', { speed: 10 })
        if (skipping) current.skip()
        await current
        if (!skipping) await wait(120)
      }
      menu.hidden = false

      const choose = (choice) => {
        window.removeEventListener('keydown', onKey)
        root.classList.add('leaving')
        setTimeout(() => {
          root.hidden = true
          root.classList.remove('leaving')
          resolve(choice)
        }, 350)
      }
      const onKey = (e) => {
        const k = e.key.toLowerCase()
        if (k === 'n') choose('new')
        if (k === 'c' && canContinue) choose('continue')
      }
      // let the skip keypress settle before listening for a choice
      setTimeout(() => window.addEventListener('keydown', onKey), 50)
      menu.addEventListener('click', (e) => {
        const act = e.target.closest('[data-act]')?.dataset.act
        if (act) choose(act)
      })
    })()
  })
}
