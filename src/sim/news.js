// Three news sources, none of them neutral:
//   ashkur      The Hegemony Bulletin: every battle a victory, every rebel a criminal
//   nekhet      Temple Proclamations: crusades are mercy, purges are cleansing
//   independent March Whispers: rumour, gossip, trade tips, and usually the truth
//
// Each template returns the stories each source chooses to run (sources may stay silent).

export const SOURCES = {
  ashkur: { name: 'The Hegemony Bulletin', short: 'BULLETIN' },
  nekhet: { name: 'Temple Proclamations', short: 'PROCLAMATIONS' },
  independent: { name: 'March Whispers', short: 'WHISPERS' },
}

const up = (s) => s.toUpperCase()

const TEMPLATES = {
  tension: () => ({
    ashkur:
      'THE GENERAL STAFF NOTES TEMPLE PROVOCATIONS ON THE BORDER. THE HEGEMONY IS READY.',
    nekhet: 'THE THRONE WARNS THE IRON HERETICS: MAAT WILL NOT BE MOCKED.',
    independent:
      'Both thrones are massing ships on the border. Trouble is coming.',
  }),
  war: () => ({
    ashkur:
      'THE HEGEMON DECLARES WAR ON THE TEMPLE TYRANNY. VICTORY IS CERTAIN.',
    nekhet:
      'THE THRONE CALLS THE FAITHFUL TO HOLY WAR AGAINST THE MASKED HERETICS.',
    independent:
      'War again. Weapons and medicine will sell high near the border. Stay alive.',
  }),
  truce: () => ({
    ashkur: 'HAVING TAUGHT THE TEMPLE A LESSON, THE HEGEMON GRANTS A TRUCE.',
    nekhet: 'IN ITS MERCY, THE THRONE PERMITS THE ASHKURI TO WITHDRAW.',
    independent: 'A truce. Nobody won. Both sides will be back.',
  }),
  peace: () => ({
    independent: 'The border has gone quiet. Enjoy it while it lasts.',
  }),
  conquest: ({ name, attacker }) =>
    attacker === 'ashkur'
      ? {
          ashkur: `${up(name)} LIBERATED FROM TEMPLE MISRULE. ITS PEOPLE SWEAR THE OATH.`,
          nekhet: `${up(name)} TEMPORARILY OCCUPIED BY ASHKURI AGGRESSORS. PRAY FOR ITS FAITHFUL.`,
          independent: `${name} has fallen to Ashkur. The masks are moving in.`,
        }
      : {
          nekhet: `${up(name)} RETURNED TO THE LIGHT OF THE THRONE.`,
          ashkur: `TACTICAL REPOSITIONING AT ${up(name)}. THE GENERAL STAFF IS UNCONCERNED.`,
          independent: `${name} has fallen to Nekhet. The Weighers will follow.`,
        },
  repelled: ({ name, attacker }) =>
    attacker === 'ashkur'
      ? {
          nekhet: `THE FAITHFUL OF ${up(name)} HURL BACK THE IRON HORDE.`,
          ashkur: `PROBING ACTION AT ${up(name)} CONCLUDED SUCCESSFULLY.`,
          independent: `Ashkur hit ${name} and bounced off. Expensive day for the Hegemony.`,
        }
      : {
          ashkur: `TEMPLE ASSAULT ON ${up(name)} SHATTERED. GLORY TO THE HEGEMON.`,
          nekhet: `THE SIEGE OF ${up(name)} CONTINUES ACCORDING TO DIVINE PLAN.`,
          independent: `Nekhet tried for ${name} and failed. The Holy Orders are licking their wounds.`,
        },
  rebellion: ({ name, owner }) =>
    owner === 'ashkur'
      ? {
          ashkur: `CRIMINAL DISTURBANCES IN ${up(name)}. ORDER WILL BE RESTORED.`,
          nekhet: `THE OPPRESSED OF ${up(name)} RISE AGAINST THE MASKED.`,
          independent: `${name} is in open revolt against Ashkur. Guns sell well there now.`,
        }
      : {
          nekhet: `HERETICAL AGITATORS IN ${up(name)} WILL BE WEIGHED.`,
          ashkur: `THE PEOPLE OF ${up(name)} THROW OFF THE TEMPLE YOKE.`,
          independent: `${name} has risen against the Temple. Brave, or mad.`,
        },
  breakaway: ({ name, owner }) => ({
    [owner]:
      owner === 'ashkur'
        ? `${up(name)} STRUCK FROM THE ROLLS OF THE HEGEMONY. ITS OATHS ARE VOID.`
        : `${up(name)} HAS FALLEN INTO DARKNESS. THE THRONE WILL RECLAIM IT.`,
    [owner === 'ashkur' ? 'nekhet' : 'ashkur']:
      owner === 'ashkur'
        ? `${up(name)} BREAKS ITS CHAINS. THE HEGEMONY BLEEDS.`
        : `${up(name)} ESCAPES THE TEMPLE. ITS PRIESTS FLEE.`,
    independent: `${name} is free. No throne, no masters. For now.`,
  }),
  crushed: ({ name, owner }) => ({
    [owner]:
      owner === 'ashkur'
        ? `ORDER RESTORED IN ${up(name)}. THE GUILTY HAVE BEEN RECORDED.`
        : `${up(name)} REPENTS. THE WEIGHERS ARE SATISFIED.`,
    independent: `The rising on ${name} is over. Don't ask what happened to the rebels.`,
  }),
  annexed: ({ name }) => ({
    ashkur: `${up(name)} WELCOMED INTO THE PROTECTION OF THE HEGEMONY.`,
    nekhet: `ASHKUR SWALLOWS ${up(name)}. THE MASKED HUNGER KNOWS NO END.`,
    independent: `Ashkur has annexed ${name}. One less free world.`,
  }),
  seized: ({ name }) => ({
    nekhet: `${up(name)} TAKEN UNDER THE PROTECTION OF THE THRONE.`,
    ashkur: `TEMPLE LANDGRAB AT ${up(name)}. THE HEGEMONY TAKES NOTE.`,
    independent: `Nekhet has taken ${name}. The Holy Orders are already building shrines.`,
  }),
  crusade: ({ name }) => ({
    nekhet: `THE HIGH PRIEST PREACHES A CRUSADE AGAINST THE HERESY OF ${up(name)}.`,
    ashkur: `TEMPLE FANATICS DESCEND ON ${up(name)}.`,
    independent: `Crusade against ${name}. Incense and weapons up, Disc Scriptures through the roof.`,
  }),
  crusadeWon: ({ name }) => ({
    nekhet: `${up(name)} CLEANSED. ITS PEOPLE ENTER THE HOUSES OF CORRECTION.`,
    independent: `${name} has fallen to the crusade. It's a penal world now.`,
  }),
  crusadeFailed: ({ name }) => ({
    nekhet: `THE CRUSADE AT ${up(name)} IS CONCLUDED. ITS LESSONS ARE RECORDED.`,
    independent: `${name} held out against the Holy Orders. Good for them.`,
  }),
  purge: ({ name }) => ({
    nekhet: `THE WEIGHERS BEGIN THEIR SACRED WORK IN ${up(name)}.`,
    independent: `Weigher purge on ${name}. Keep your hold clean if you go.`,
  }),
  famine: ({ name, owner }) => ({
    ...(owner === 'ashkur'
      ? {
          ashkur: `RATIONING INTRODUCED IN ${up(name)}. CITIZENS REMAIN LOYAL.`,
        }
      : {}),
    ...(owner === 'nekhet'
      ? {
          nekhet: `THE FAITHFUL OF ${up(name)} ARE TESTED. PRAYER WILL SUSTAIN THEM.`,
        }
      : {}),
    ...(owner === 'ashkur'
      ? {
          nekhet: `FAMINE STALKS ASHKURI ${up(name)}. SUCH IS THE PRICE OF GODLESSNESS.`,
        }
      : {}),
    ...(owner === 'nekhet'
      ? {
          ashkur: `TEMPLE MISMANAGEMENT STARVES ${up(name)}. THE HEGEMONY WOULD FEED ITS PEOPLE.`,
        }
      : {}),
    independent: [
      `${name} is starving. Grain fetches a fortune there, and it'd save lives.`,
      `Harvest failed on ${name}. Anyone with food in their hold could name their price.`,
      `Bread queues on ${name}. A grain run there would be remembered.`,
    ],
  }),
  plague: ({ name, owner }) => ({
    ...(owner === 'nekhet'
      ? {
          nekhet: `A TRIAL OF FAITH IN ${up(name)}. ABSOLUTION WRITS AVAILABLE.`,
        }
      : {}),
    ...(owner === 'ashkur'
      ? {
          ashkur: `QUARANTINE AT ${up(name)}. THE GENERAL STAFF HAS THE MATTER IN HAND.`,
        }
      : {}),
    independent: [
      `Plague on ${name}. Medicine is worth its weight in gold there.`,
      `Fever on ${name}. They're paying anything for medicine.`,
      `${name} is under quarantine. Bring medicine, mask up, get paid.`,
    ],
  }),
  boom: ({ name }) => ({
    independent: [
      `${name} is booming. Cheap exports, hungry markets.`,
      `Money is flowing on ${name}. Good time to trade there.`,
      `Busy docks at ${name}. They're selling cheap and buying everything.`,
    ],
  }),
}

// Build the stories for one event. Returns [{ source, text }]
// A template may offer several wordings; the choice is fixed by system and day.
export function stories(type, data = {}) {
  const t = TEMPLATES[type]
  if (!t) return []
  const pick = (v) =>
    Array.isArray(v) ? v[((data.id ?? 0) + (data.day ?? 0)) % v.length] : v
  return Object.entries(t(data)).map(([source, text]) => ({
    source,
    text: pick(text),
  }))
}
