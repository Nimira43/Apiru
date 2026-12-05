// Contacts: the people who make up the ʿApiru network. Each has a name from
// their own culture, a role, a temperament, and a way of talking.
import { forkRng } from '../core/rng.js'
import { generateName } from '../gen/names.js'
import { isRuthless } from './renown.js'

export const ROLES = {
  dockmaster: {
    label: 'Dockmaster',
    perk: 'Customs look the other way at their station',
  },
  smuggler: { label: 'Smuggler', perk: 'Better-paid smuggling jobs' },
  priest: { label: 'Priest of the Pure', perk: 'Jobs against the Temple' },
  deserter: { label: 'Deserter Officer', perk: 'Jobs against the Hegemony' },
  rebel: { label: 'Rebel Leader', perk: 'Jobs supplying the rising' },
  doctor: { label: 'Field Doctor', perk: 'Relief work that pays' },
}

// idealists walk away from a ruthless commander; zealots don't care
const TEMPERAMENTS = ['idealist', 'pragmatist', 'zealot', 'cynic']

const VOICE = {
  idealist: {
    greet: [
      'Good to see you. Every run you make, someone eats tonight.',
      'We do this for them, not for us. Never forget that.',
      'You came back. Not everyone does.',
    ],
    brief: 'There are people who need this. Will you help?',
    leave:
      'I can’t stand beside what you’ve become. Don’t come looking for me.',
  },
  pragmatist: {
    greet: [
      'Right on time. Let’s talk business.',
      'Keep your head down and your hold full. That’s how we win.',
      'The thrones are big. We just have to be clever.',
    ],
    brief: 'Here’s the job. Here’s the pay. Your choice.',
    leave: null,
  },
  zealot: {
    greet: [
      'The thrones will burn. All of it. Are you with me?',
      'Every mask that falls, every priest who runs: that’s us.',
      'Mercy is a luxury for people who aren’t at war.',
    ],
    brief: 'They had their chance. Make them pay.',
    leave: null,
  },
  cynic: {
    greet: [
      'Still alive? Huh. Drink?',
      'Heroes die young. Try being useful instead.',
      'Whatever the Bulletin says, believe the opposite.',
    ],
    brief: 'Somebody has to do it. Might as well be someone who gets paid.',
    leave: null,
  },
}

let nextId = 1

export function makeContact(state, galaxy, system, role, reason) {
  const rng = forkRng(
    galaxy.seed,
    `contact:${system.id}:${role}:${state.day}:${state.contacts.length}`,
  )
  const contact = {
    id: `c${Date.now().toString(36)}${nextId++}`,
    name: generateName(rng, system.heritage) ?? 'Nameless',
    role,
    systemId: system.id,
    temperament: rng.pick(TEMPERAMENTS),
    met: state.day,
    reason,
  }
  state.contacts.push(contact)
  return contact
}

export const contactsAt = (state, systemId) =>
  state.contacts.filter((c) => c.systemId === systemId)

export const hasContact = (state, systemId, role) =>
  state.contacts.some(
    (c) => c.systemId === systemId && (!role || c.role === role),
  )

export function greeting(contact, day) {
  const lines = VOICE[contact.temperament].greet
  return lines[(day + contact.name.length) % lines.length]
}

export const briefing = (contact) => VOICE[contact.temperament].brief

// Idealists leave a commander whose cruelty outweighs their mercy.
// Returns the contacts who walked away, with their parting words.
export function checkLoyalty(state) {
  if (!isRuthless(state)) return []
  const leaving = state.contacts.filter((c) => c.temperament === 'idealist')
  state.contacts = state.contacts.filter((c) => c.temperament !== 'idealist')
  return leaving.map((c) => ({ contact: c, words: VOICE.idealist.leave }))
}

export const roleLabel = (role) => ROLES[role].label
