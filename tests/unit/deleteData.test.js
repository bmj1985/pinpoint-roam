import { expect, test } from 'vitest'
import { dailyCode, TRACK_IDS } from '../../src/lib/daily'
import { pathsOf } from '../../src/lib/deleteData'

test('challenges they created lose their name', () => {
  expect(pathsOf('me', ['ABCDE', 'FGHJK'], '2026-12-20', ['FGHJK']).filter((p) => p.endsWith('creatorName'))).toEqual(['challenges/FGHJK/creatorName'])
})

test("a player's data: six lists of their own, their page views, and their result and checks in each challenge and every daily so far", () => {
  expect(pathsOf('me', ['ABCDE', 'ABCDE'], '2026-12-21')).toEqual([
    'players/me', 'myChallenges/me', 'hiddenChallenges/me', 'singlePlayer/me', 'soloResults/me', 'feedback/me',
    'pageViews/2026-12-21/me',
    'challenges/ABCDE/results/me',
    'checks/ABCDE/me',
    `challenges/${dailyCode('2026-12-20')}/results/me`,
    `checks/${dailyCode('2026-12-20')}/me`,
    `challenges/${dailyCode('2026-12-21')}/results/me`,
    `checks/${dailyCode('2026-12-21')}/me`,
  ])
})

test('their results on every daily track go too', () => {
  const paths = pathsOf('me', [], '2026-12-24')
  for (const track of TRACK_IDS) expect(paths).toContain(`challenges/${dailyCode('2026-12-24', track)}/results/me`)
})
