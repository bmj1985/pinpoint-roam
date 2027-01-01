import { describe, expect, test } from 'vitest'
import { resultText, roundMark } from '../../src/lib/shareResult'

const round = (score, extra = {}) => ({ lat: 1, lng: 1, distanceKm: 10, score, ...extra })
const player = (id, name, rounds) => ({ id, name, rounds, total: rounds.reduce((s, r) => s + r.score, 0) })
const me = player('me', 'Brandon Johnson', [round(4812), round(3100), round(0, { timedOut: true })])
const luke = player('luke', 'Luke Smith', [round(2000), round(4999), round(900)])
const ann = player('ann', 'Ann Lee', [round(4000), round(200), round(4000)])
const link = 'https://lukeisn00b.web.app/c/ABCDE'

describe('the text you share after a challenge', () => {
  test('your place, your total, a line a round with 🏆 for a round you won, and the link', () => {
    expect(resultText({ standings: [me, luke, ann], uid: 'me', name: 'Saturday fun', closed: false, link })).toBe([
      'luke is n00b: Saturday fun',
      '2nd of 3 so far, 7,912 points',
      'R1 🟩 4,812 🏆',
      'R2 🟨 3,100',
      'R3 ⬛ timed out',
      `Can you beat it? ${link}`,
    ].join('\n'))
  })
  test('a closed challenge gives the final place, and no dare', () => {
    expect(resultText({ standings: [me, luke, ann], uid: 'ann', name: '', closed: true, link }).split('\n')).toEqual([
      'luke is n00b challenge',
      '1st of 3, 8,200 points 🏆',
      'R1 🟩 4,000',
      'R2 🟧 200',
      'R3 🟩 4,000 🏆',
      `See the leaderboard: ${link}`,
    ])
  })
  test('a long game gives its rounds as squares, ten to a line', () => {
    const rounds = Array.from({ length: 12 }, (_, i) => round(i < 10 ? 4500 : 0))
    expect(resultText({ standings: [player('me', 'Me', rounds)], uid: 'me', name: '', closed: false, link }).split('\n').slice(2, -1)).toEqual(['🟩'.repeat(10), '⬛⬛'])
  })
  test('alone so far', () => {
    expect(resultText({ standings: [ann], uid: 'ann', name: '', closed: false, link }).split('\n').slice(1, 2)).toEqual([
      '1st of 1 so far, 8,200 points 🏆',
    ])
  })
  test('a shared place is shown as a tie', () => {
    const twin = { ...me, id: 'twin', name: 'Twin' }
    expect(resultText({ standings: [me, twin], uid: 'twin', name: '', closed: true, link }).split('\n')[1]).toBe(
      'Tied 1st of 2, 7,912 points 🏆')
  })
  test('nothing to share before you finish', () => {
    expect(resultText({ standings: [luke], uid: 'me', name: '', closed: false, link })).toBe('')
  })
  test('gives away no places or distances', () => {
    const text = resultText({ standings: [me, luke, ann], uid: 'me', name: '', closed: false, link })
    expect(text).not.toMatch(/km|°|lat|\b10\b/)
  })
})

describe('a round\'s square', () => {
  test.each([
    [round(5000), '🟩'], [round(4000), '🟩'], [round(3999), '🟨'], [round(2000), '🟨'],
    [round(1999), '🟧'], [round(1), '🟧'], [round(0), '⬛'], [round(0, { timedOut: true }), '⬛'], [undefined, '⬛'],
  ])('%j: %s', (r, mark) => expect(roundMark(r)).toBe(mark))
})
