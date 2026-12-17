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

// ---------- the ʿApiru in the news ----------
// `named`: once your renown is high enough, they know who to blame

const culprits = (named, src) =>
  !named
    ? {
        ashkur: 'CRIMINAL ELEMENTS',
        nekhet: 'HERETICS',
        independent: 'Someone',
      }[src]
    : {
        ashkur: 'ʿAPIRU TERRORISTS',
        nekhet: 'THE ʿAPIRU HERESY',
        independent: 'The ʿApiru',
      }[src]

Object.assign(TEMPLATES, {
  freed: ({ name }) => ({
    ashkur: `${up(name)} SEIZED BY ʿAPIRU BANDITS. THE HEGEMONY WILL RETURN.`,
    nekhet: `${up(name)} DELIVERED INTO THE HANDS OF THE ʿAPIRU. PRAY FOR IT.`,
    independent: `${name} is free, and it knows who helped. The ʿApiru have a home there now.`,
  }),
  barracks: ({ name, owner, named }) => ({
    [owner]: `${culprits(named, owner)} ATTACK THE GARRISON AT ${up(name)}. THE GUILTY WILL BE FOUND.`,
    independent: `${culprits(named, 'independent')} blew the armoury at ${name}. Only soldiers hurt.`,
  }),
  reactor: ({ name, owner, named }) => ({
    [owner]: `${culprits(named, owner)} MURDER THOUSANDS AT ${up(name)}. NO MERCY FOR THE GUILTY.`,
    [owner === 'ashkur' ? 'nekhet' : 'ashkur']:
      `DISASTER AT ${up(name)}. THE ENEMY CANNOT PROTECT ITS OWN.`,
    independent: named
      ? `The ʿApiru took out the reactor at ${name}. The sickness is spreading. Was it worth it?`
      : `${name}'s reactor is gone. People are dying of the sickness. Nobody's claimed it.`,
  }),
  falseflag: ({ name, owner, framed }) => ({
    [owner]:
      owner === 'ashkur'
        ? `NEKHETI RAIDERS MASSACRE CIVILIANS AT ${up(name)}. THE HEGEMON VOWS VENGEANCE.`
        : `ASHKURI BUTCHERS FALL ON THE INNOCENT OF ${up(name)}. THE THRONE DEMANDS JUSTICE.`,
    [framed]:
      framed === 'ashkur'
        ? `TEMPLE LIES ABOUT ${up(name)} WILL NOT GO UNANSWERED.`
        : `THE THRONE DENIES ALL INVOLVEMENT AT ${up(name)}. ASHKURI SLANDER.`,
    independent: `That convoy at ${name}... the ships were the wrong kind. Somebody wants a war.`,
  }),
  blight: ({ name, owner, named }) => ({
    [owner]: `${culprits(named, owner)} POISON THE FIELDS OF ${up(name)}. RATIONING ORDERED.`,
    independent: named
      ? `The ʿApiru blighted the harvest at ${name}. The whole region's starving. Heroes, are they?`
      : `Blight at ${name}, and not the natural kind. Famine spreading.`,
  }),
  strike: ({ name, owner }) => ({
    [owner]: `IDLERS AT ${up(name)} WILL RETURN TO WORK OR BE RECORDED.`,
    independent: `The workers of ${name} have downed tools. Good for them.`,
  }),
  prisonbreak: ({ name, owner, named }) => ({
    [owner]: `ESCAPE FROM ${up(name)}. ${culprits(named, owner)} ARE BEING HUNTED.`,
    independent: `Somebody walked out of ${name}. Nobody walks out of ${name}.`,
  }),
  liberated: ({ name, owner }) => ({
    [owner]:
      owner === 'ashkur'
        ? `${up(name)} LOST TO ʿAPIRU INSURGENTS. THE GENERAL STAFF VOWS ITS RETURN.`
        : `${up(name)} FALLS TO THE ʿAPIRU HERESY. THE THRONE WEEPS.`,
    independent: `${name} is free, and it has raised the ʿApiru banner. The alliance grows.`,
  }),
  uprisingCrushed: ({ name, owner }) => ({
    [owner]: `ʿAPIRU-BACKED INSURRECTION AT ${up(name)} CRUSHED. THE GUILTY ARE RECORDED.`,
    independent: `The rising at ${name} failed. The ʿApiru lost good people there.`,
  }),
  uprising: ({ name, owner }) => ({
    [owner]: `ʿAPIRU AGITATORS INCITE VIOLENCE AT ${up(name)}.`,
    independent: `${name} has risen, and this time the ʿApiru are with them.`,
  }),
  muster: ({ name, owner }) => ({
    [owner]:
      owner === 'ashkur'
        ? `THE GENERAL STAFF ORDERS THE RECOVERY OF ${up(name)}. THE BANDIT NEST WILL BE CLEANSED.`
        : `A HOLY FLEET SAILS FOR ${up(name)} TO RETURN ITS LOST SOULS TO THE SCALES.`,
    independent: `A ${owner === 'ashkur' ? 'Hegemony' : 'Temple'} fleet is gathering. Word is it's bound for ${name}.`,
  }),
  assaultRepelled: ({ name, owner }) => ({
    [owner]:
      owner === 'ashkur'
        ? `OPERATIONS AT ${up(name)} CONCLUDED. THE FLEET RETURNS TO REFIT.`
        : `THE FAITHFUL WITHDRAW FROM ${up(name)} TO PRAY FOR STRENGTH.`,
    independent: `${name} held! The ${owner === 'ashkur' ? 'Hegemony' : 'Temple'} fleet was sent home in pieces.`,
  }),
  retaken: ({ name, owner }) => ({
    [owner]: `${up(name)} RESTORED TO ${owner === 'ashkur' ? 'HEGEMONY ORDER' : 'THE THRONE OF NEKHET'}. THE BANDITS ARE BROKEN.`,
    independent: `${name} has fallen. The ${owner === 'ashkur' ? 'Hegemony' : 'Temple'} is back, and it is angry.`,
  }),
  throneTotters: ({ name, owner }) => ({
    [owner]:
      owner === 'ashkur'
        ? 'THE GENERAL STAFF DENIES ALL RUMOURS OF UNREST. THE HEGEMONY IS ETERNAL.'
        : 'THE THRONE REMINDS THE FAITHFUL THAT DOUBT IS A SIN BEYOND ABSOLUTION.',
    independent: `They say ${name} is half-empty, its garrisons gone to fight fires everywhere. The throne is weak. Now's the time.`,
  }),
  stormFailed: ({ owner }) => ({
    [owner]:
      owner === 'ashkur'
        ? 'ʿAPIRU ATTACK ON THE CAPITAL ANNIHILATED. THE IRON LABARNA STANDS.'
        : 'THE HERETICS DASHED THEMSELVES UPON THE EYE OF NEKHET. GLORY TO THE THRONE.',
    independent:
      'The ʿApiru went for the throne and came back short. Not everyone came back.',
  }),
  throneFalls: ({ name, owner }) => ({
    [owner]: owner === 'ashkur' ? '…' : '…',
    independent:
      owner === 'ashkur'
        ? `THE HEGEMONY HAS FALLEN. The Iron Labarna burns over ${name}, and the ʿApiru banner flies over the General Staff.`
        : `THE THRONE OF NEKHET HAS FALLEN. The Eye is blind, the Weighers have fled, and ${name} is free.`,
  }),
  joined: ({ name }) => ({
    ashkur: `${up(name)} DECLARES FOR THE ʿAPIRU BANDITS. A MISTAKE IT WILL REGRET.`,
    nekhet: `${up(name)} EMBRACES THE ʿAPIRU HERESY.`,
    independent: `${name} has joined the ʿApiru alliance. Free worlds, standing together.`,
  }),
  cellLost: ({ name, owner }) => ({
    [owner]: `ʿAPIRU CELL UNCOVERED AT ${up(name)}. ARRESTS MADE.`,
    independent: `They rolled up an ʿApiru cell on ${name}. Bad news.`,
  }),
  baseRaided: ({ owner }) => ({
    [owner]:
      owner === 'ashkur'
        ? 'HEGEMONY FORCES DESTROY A HIDDEN ʿAPIRU NEST.'
        : 'THE HOLY ORDERS PURGE A SECRET ʿAPIRU LAIR.',
    independent:
      'Someone found an ʿApiru hideout and burned it. Watch your heat.',
  }),
  patrolKilled: ({ name, owner, named }) => ({
    [owner]:
      owner === 'ashkur'
        ? `${culprits(named, owner)} DESTROY A HEGEMONY INTERCEPTOR NEAR ${up(name)}. THE GENERAL STAFF WILL ANSWER.`
        : `${culprits(named, owner)} STRIKE DOWN A HOLY ORDER CUTTER AT ${up(name)}. THE WEIGHERS ARE COMING.`,
    independent: named
      ? `The ʿApiru shot down a ${owner === 'ashkur' ? 'Hegemony' : 'Temple'} patrol at ${name}. Bold.`
      : `Somebody shot down a ${owner === 'ashkur' ? 'Hegemony' : 'Temple'} patrol at ${name}.`,
  }),
  renown: ({ tier }) =>
    tier === 'Agitator'
      ? {
          ashkur: 'THE GENERAL STAFF WARNS OF ʿAPIRU AGITATORS IN THE MARCH.',
          nekhet:
            'THE WEIGHERS SEEK THE ʿAPIRU. THOSE WHO SHELTER THEM SHARE THEIR SIN.',
          independent:
            'People are talking about the ʿApiru again. Someone out there is fighting back.',
        }
      : tier === 'Saboteur'
        ? {
            ashkur: 'A PRICE IS PLACED ON THE HEADS OF ʿAPIRU SABOTEURS.',
            nekhet: 'THE HIGH PRIEST NAMES THE ʿAPIRU ENEMIES OF MAAT.',
            independent:
              'Both thrones are scared of the ʿApiru now. About time.',
          }
        : tier === 'Liberator'
          ? {
              ashkur:
                'THE ʿAPIRU THREAT IS UNDER CONTROL, SAYS THE GENERAL STAFF.',
              nekhet: 'PRAY. THE ʿAPIRU ARE EVERYWHERE.',
              independent:
                "They're calling the ʿApiru liberators in the March now. Free worlds are lighting beacons.",
            }
          : {},
})

// Add stories straight into the galaxy's news (for things the player did)
export function publish(sim, day, type, data = {}, importance = 2) {
  const fresh = stories(type, { day, ...data }).map((st) => ({
    day,
    ...st,
    systemId: data.id ?? null,
    importance,
  }))
  sim.news = [...fresh, ...sim.news].slice(0, 80)
  return fresh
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
