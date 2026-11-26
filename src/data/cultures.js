export const CULTURES = {
  ashkuri: {
    id: 'ashkuri',
    label: 'Ashkuri',
    survey: 'HG',
    onsets: [
      ['k', 8], ['t', 7], ['sh', 6], ['h', 5], ['n', 5], ['z', 4], ['m', 4],
      ['d', 4], ['kh', 4], ['r', 3], ['b', 3], ['g', 3], ['s', 3], ['p', 2],
      ['', 3],
    ],
    nuclei: [['a', 10], ['u', 6], ['i', 6], ['e', 2]],
    codas: [
      ['', 10], ['r', 4], ['n', 4], ['sh', 3], ['m', 2], ['k', 2], ['t', 2],
      ['l', 2], ['z', 1],
    ],
    syllables: [[2, 5], [3, 4], [1, 1]],
    endings: {
      chance: 0.45,
      list: [
        ['ash', 4], ['ur', 4], ['um', 3], ['ush', 3], ['iya', 3], ['anda', 3],
        ['assa', 2], ['ishar', 1], ['ezzi', 1],
      ],
    },
    minLen: 4,
    maxLen: 10,
  },

  nekheti: {
    id: 'nekheti',
    label: 'Nekheti',
    survey: 'TN',
    onsets: [
      ['n', 8], ['m', 6], ['t', 6], ['kh', 5], ['s', 5], ['r', 5], ['h', 5],
      ['w', 4], ['b', 3], ['p', 3], ['sh', 3], ['dj', 2], ['f', 2], ['', 2],
    ],
    nuclei: [['e', 9], ['a', 8], ['u', 4], ['o', 3], ['i', 3]],
    codas: [
      ['', 12], ['t', 4], ['n', 4], ['f', 2], ['s', 2], ['kh', 2], ['r', 2],
    ],
    syllables: [[2, 5], [3, 3], [1, 1]],
    endings: {
      chance: 0.5,
      list: [
        ['et', 4], ['enu', 3], ['eret', 2], ['ef', 2], ['ou', 2], ['ames', 1],
        ['iset', 1], ['emhet', 1], ['ankh', 1],
      ],
    },
    minLen: 4,
    maxLen: 10,
  },

  frontier: {
    id: 'frontier',
    label: 'Frontier',
    survey: 'UX',
    onsets: [
      ['l', 5], ['b', 4], ['d', 4], ['m', 4], ['n', 4], ['r', 4], ['t', 4],
      ['g', 3], ['y', 3], ['q', 3], ['sh', 3], ['z', 3], ['ts', 2], ['h', 2],
      ['', 2],
    ],
    nuclei: [['a', 9], ['i', 6], ['o', 5], ['e', 5], ['u', 2]],
    codas: [
      ['', 10], ['l', 3], ['n', 3], ['r', 3], ['m', 2], ['t', 2], ['sh', 2],
      ['th', 2],
    ],
    syllables: [[2, 5], [3, 3], [1, 1]],
    endings: {
      chance: 0.45,
      list: [
        ['el', 4], ['on', 3], ['ath', 3], ['im', 3], ['ra', 2], ['iya', 2],
        ['ot', 2], ['ash', 1],
      ],
    },
    minLen: 4,
    maxLen: 10,
  },
}
