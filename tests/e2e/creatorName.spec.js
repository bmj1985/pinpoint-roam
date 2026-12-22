import { database, expect, expectFits, openNewChallenge, test } from '../support/game'

const HOUR = 3_600_000
const settings = { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: true, scoring: 5 }
const result = (name) => ({ name, startedAt: 1, finishedAt: 2, total: 4000, rounds: [{ lat: 41, lng: -84, distanceKm: 140, score: 4000 }] })
const base = { settings, locations: [{ panoId: '40,-83', lat: 40, lng: -83 }] }
const TITLE = 'Busy Monday Speed Round (SPEED COUNTS!)'

test.use({
  data: {
    challenges: {
      BUSY2: { ...base, name: TITLE, createdBy: 'luke', creatorName: 'Luke Brown', closesAt: Date.now() + HOUR },
      NAME2: { ...base, createdBy: 'luke', creatorName: 'Luke Brown', closesAt: Date.now() + 2 * HOUR },
      PAST2: { ...base, name: 'Old one', createdBy: 'luke', closesAt: Date.now() - HOUR, results: { luke: result('Luke Brown'), me: result('Test Player') } },
      GNE22: { ...base, name: 'Nobody knows', createdBy: 'gone', closesAt: Date.now() - HOUR, results: { me: result('Test Player') } },
    },
    myChallenges: { me: Object.fromEntries(['BUSY2', 'NAME2', 'NEW22'].map((c) => [c, Date.now() + HOUR]).concat(['PAST2', 'GNE22'].map((c) => [c, Date.now() - HOUR]))) },
  },
})

for (const [size, viewport] of [['a phone', { width: 360, height: 740 }], ['a computer', { width: 1280, height: 800 }]]) {
  test.describe(size, () => {
    test.use({ viewport })
    test('the open list and the start page name the creator beside the title', async ({ page }) => {
      await page.goto('/challenge')
      await expect(page.getByText(`${TITLE} · Created by Luke B.`)).toBeVisible()
      await expect(page.getByText('New one · Created by you')).toBeVisible()
      await expect(page.getByText('no time limit · Created by Luke B.')).toBeVisible()
      await expectFits(page)
      await page.getByRole('button', { name: `Play: ${TITLE}` }).click()
      await expect(page.getByRole('heading', { name: TITLE })).toBeVisible()
      await expect(page.getByText('Created by Luke B.')).toBeVisible()
      await expectFits(page)
    })
    test('so do Past challenges and the leaderboard, and one with no known creator says nothing', async ({ page }) => {
      await page.goto('/past')
      await expect(page.getByText('Old one · Created by Luke B.')).toBeVisible()
      await expect(page.getByText('Nobody knows')).toBeVisible()
      await expect(page.getByText('Created by')).toHaveCount(1)
      await page.getByText('Old one').click()
      await expect(page.getByText('Final standings')).toBeVisible()
      await expect(page.getByText('Old one · Created by Luke B.')).toBeVisible()
      await expectFits(page)
    })
  })
}

test('a new challenge saves its creator’s name', async ({ page }) => {
  await page.goto('/challenge')
  await openNewChallenge(page)
  await page.getByRole('button', { name: 'Create challenge' }).click()
  await expect(page.getByText('Challenge ready!')).toBeVisible()
  const code = new URL(page.url()).pathname.split('/').at(-1)
  expect((await database(page)).data.challenges[code]).toMatchObject({ createdBy: 'me', creatorName: 'Test Player' })
})
