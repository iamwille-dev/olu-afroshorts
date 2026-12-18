// Private development fixtures. Script and direction require native editorial review.
function script(lines: [string, string, string][]) {
  return lines.map(([ig, en, direction], i) => ({
    id: String(i + 1),
    ig,
    en,
    direction,
  }))
}

export const packs = [
  {
    id: 'mother',
    title: 'A mother’s concern',
    role: 'Mother',
    description: 'Your daughter is home late. You’re worried she hasn’t eaten.',
    rateKobo: 20000,
    lines: script([
      ['Ị lọtala?', 'You’re home?', 'Let your relief show first.'],
      [
        'Gịnị mere i ji lọta n’abalị?',
        'Why did you come home so late?',
        'Stay calm. Give her a chance to explain.',
      ],
      [
        'Ị riela nri taa?',
        'Have you eaten today?',
        'Ask gently, as if you already suspect the answer.',
      ],
      [
        'Bịa nọdụ ala.',
        'Come and sit down.',
        'Offer her a seat with a small nod.',
      ],
      [
        'Aga m ewetara gị nri.',
        'I’ll bring you some food.',
        'Let the worry soften into a smile.',
      ],
    ]),
  },
  {
    id: 'friend',
    title: 'An old friend',
    role: 'Friend',
    description:
      'A familiar face steps off a bus. You haven’t seen each other in years.',
    rateKobo: 20000,
    lines: script([
      ['Ọ bụ gị?', 'Is that you?', 'Pause as you recognize your friend.'],
      ['Ọ dịla anya!', 'It’s been so long!', 'Break into a wide smile.'],
      ['Kedu ka ị mere?', 'How are you?', 'Ask with genuine curiosity.'],
      [
        'Obi dị m ụtọ ịhụ gị.',
        'I’m happy to see you.',
        'Slow down and meet their eyes.',
      ],
    ]),
  },
  {
    id: 'bus',
    title: 'The last bus',
    role: 'Passenger',
    description:
      'You arrive at the motor park just as the last bus starts to move.',
    rateKobo: 20000,
    lines: script([
      ['Biko, chere m!', 'Please wait for me!', 'Call out with urgency.'],
      ['Unu na-aga Enugwu?', 'Are you going to Enugu?', 'Catch your breath.'],
      ['Oche ọ ka dị?', 'Is there a seat left?', 'Look hopeful.'],
      ['Ego ole ka ọ bụ?', 'How much is it?', 'Reach for your fare.'],
      [
        'A ga m anọdụ ebe a?',
        'Can I sit here?',
        'Ask another passenger quietly.',
      ],
      ['Daalụ nke ukwuu.', 'Thank you very much.', 'Settle in and relax.'],
    ]),
  },
]

export type Pack = Omit<(typeof packs)[number], 'lines'> & {
  language?: string
  languageName?: string
  lines: {
    id: string
    en: string
    ig?: string
    translation?: string
    direction: string
  }[]
}
