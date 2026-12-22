import { answer, database, expect, field, guess, openNewChallenge, setMinutes, placePin, tab, test } from '../support/game.js'

const HOUR = 3_600_000
const settings = { rounds: 2, region: 'world', movement: 'none', timeLimit: 60, speed: true, scoring: 5 }
const locations = [{ panoId: '40,-83', lat: 40, lng: -83 }, { panoId: '48,2', lat: 48, lng: 2 }]
const luke = {
  name: 'Luke S', startedAt: 1, finishedAt: 2, total: 6321,
  rounds: [{ lat: 41, lng: -84, distanceKm: 140, distanceScore: 4662, score: 4321, seconds: 25, multiplier: 0.88 }, { timedOut: true, score: 2000 }],
}
const button = (page, name) => page.getByRole('button', { name, exact: true })

test.use({ data: { challenges: {
  PLAY2: { name: 'Race', closesAt: Date.now() + HOUR, settings, locations, results: { luke, mia: { name: 'Mia', startedAt: 3, total: 50 } } },
  // Closed. Zoe played both rounds but never pressed "See the leaderboard"; Abe stopped after one.
  ALL22: {
    closesAt: Date.now() - HOUR, settings: { ...settings, speed: false, timeLimit: 0 }, locations,
    results: {
      luke,
      zoe: { name: 'Zoe', startedAt: 3, total: 9000, rounds: [{ lat: 40, lng: -83, distanceKm: 0, score: 5000 }, { lat: 49, lng: 3, distanceKm: 133, score: 4000 }] },
      abe: { name: 'Abe', startedAt: 4, total: 5000, rounds: [{ lat: 40, lng: -83, distanceKm: 0, score: 5000 }] },
    },
  },
  OLD22: { createdBy: 'me', closesAt: Date.now() + 5 * HOUR, settings: { ...settings, scoring: 2, rounds: 1 }, locations: [locations[0]] },
} } })

test('the open list: only challenges you created or joined, soonest first, with what you can do in each', async ({ page }) => {
  await page.goto('/challenge')
  const list = page.getByRole('group', { name: 'Your open challenges' })
  await expect(list.getByRole('listitem')).toHaveCount(4)
  expect(await list.getByRole('button').allInnerTexts()).toEqual(['See scores', 'List for everyone', 'Delete', 'Play', 'Carry on', 'List for everyone', 'Delete', 'Play'])
  await expect(list).not.toContainText('Race') // Luke's: its link or code opens it
  expect(await list.getByRole('button').last().getAttribute('aria-label')).toBe('Play: World · No move · 1 rounds · 1 min per round · speed counts')
  await expect(list).not.toContainText('Closed one')
  await expect(list).not.toContainText('6,321')
})

test('a whole challenge, with the scores hidden until you finish', async ({ page }) => {
  await page.goto('/c/PLAY2')
  await expect(page.getByRole('heading', { name: 'Race' })).toBeVisible()
  await expect(page.getByText('1 person has finished.')).toBeVisible()
  await expect(page.getByText("Who's playing")).toBeVisible()
  await expect(page.getByText('6,321')).toHaveCount(0)
  await button(page, 'Start').click()

  await expect(page.getByText('Round 1 / 2')).toBeVisible()
  await expect(page.getByTitle('Return to start')).toHaveCount(0)
  await guess(page, await answer(page))
  await expect(page.getByText('Round 1 / 2 · 5,000 points · total 5,000')).toBeVisible()
  await expect(page.getByText('6,321')).toHaveCount(0)
  await button(page, 'Next round').click()
  await expect(page.getByText('Round 2 / 2')).toBeVisible()
  await guess(page, { lat: 48, lng: 100 }) // Mongolia for France, at the right latitude: made with scoring 5, so it keeps its penalties
  await expect(page.getByText(/wrong country − 300 wrong continent/)).toBeVisible()
  await button(page, 'See the leaderboard').click()

  await expect(page.getByText('Leaderboard', { exact: true })).toBeVisible()
  await expect(page.getByText('6,321')).toBeVisible()
  await expect(page.getByText('1 still playing')).toBeVisible()
  const saved = (await database(page)).data.challenges.PLAY2.results
  expect(saved.me).toMatchObject({ name: 'Test Player', rounds: { 0: { score: 5000 }, 1: { countryPenalty: 200, continentPenalty: 300 } } })
  expect(saved.me.finishedAt).toBeGreaterThan(0)
  expect(saved.luke).toEqual(luke)

  await page.getByRole('tab', { name: 'R2', exact: true }).click()
  await expect(page.getByRole('row', { name: /Luke/ })).toContainText('timed out')
  await page.getByText('How your score adds up').click()
  await expect(page.getByRole('columnheader', { name: 'Speed' })).toBeVisible()
  await button(page, 'Home').click()
  await expect(page.getByRole('button', { name: 'See scores: Race' })).toBeVisible()
})

test('whoever played every round is in the final standings, even without opening the leaderboard', async ({ page }) => {
  await page.goto('/c/ALL22')
  await expect(page.getByText('Final standings')).toBeVisible()
  await expect(page.getByRole('row', { name: /Zoe/ })).toContainText('9,000')
  await expect(page.getByRole('row', { name: /Luke/ })).toContainText('6,321')
  await expect(page.getByRole('row', { name: /Abe/ })).toHaveCount(0)
})

test('your last round counts as soon as you guess, before you open the leaderboard', async ({ page }) => {
  await page.goto('/c/PLAY2')
  await button(page, 'Start').click()
  await guess(page, await answer(page))
  await button(page, 'Next round').click()
  await guess(page, await answer(page))
  await expect(button(page, 'See the leaderboard')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByTitle('Leave game').click()
  const race = page.getByRole('listitem').filter({ hasText: 'Race' })
  await expect(race).toContainText('2 finished')
  await button(page, 'Carry on: Race').click()
  await button(page, 'See the leaderboard').click()
  await expect(page.getByRole('row', { name: /Test/ })).toBeVisible()
})

test('leaving partway keeps your rounds', async ({ page }) => {
  await page.goto('/c/PLAY2')
  await button(page, 'Start').click()
  await guess(page, await answer(page))
  await button(page, 'Next round').click()
  await expect(page.getByText('Round 2 / 2')).toBeVisible()
  page.once('dialog', (d) => (expect(d.message()).toMatch(/clock keeps running.*scores 0/s), d.accept()))
  await page.getByTitle('Leave game').click()
  await expect(page).toHaveURL('/')
  await button(page, 'Carry on: Race').click()
  await expect(page.getByText('Round 2 / 2')).toBeVisible()
  await expect(page.getByText('Score 5,000')).toBeVisible()
})

test('leaving from a round result keeps that round', async ({ page }) => {
  await page.goto('/c/PLAY2')
  await button(page, 'Start').click()
  await guess(page, await answer(page))
  await expect(button(page, 'Next round')).toBeVisible()
  page.once('dialog', (d) => (expect(d.message()).not.toContain('clock'), d.accept())) // no clock runs here
  await page.getByTitle('Leave game').click()
  await expect(page).toHaveURL('/')
  await button(page, 'Carry on: Race').click()
  await expect(page.getByText('Round 1 / 2 · 5,000 points · total 5,000')).toBeVisible()
  await button(page, 'Next round').click()
  await expect(page.getByText('Round 2 / 2')).toBeVisible()
})

test.describe('time', () => {
  test.beforeEach(({ page }) => page.clock.install())
  test('at the buzzer, a pin that is down counts (an older challenge keeps half)', async ({ page }) => {
    await page.goto('/c/PLAY2')
    await button(page, 'Start').click()
    await expect(page.getByText(/Free look/)).toBeVisible()
    await placePin(page, { lat: 40, lng: -83 })
    await page.clock.fastForward(71_000)
    await expect(page.getByText('2,500 points · total 2,500')).toBeVisible()
  })
  test('a challenge that closes while you play shows the final standings', async ({ page }) => {
    await page.goto('/c/MDW22')
    await expect(page.getByText('Round 2 / 2')).toBeVisible()
    await page.clock.fastForward(4 * HOUR)
    await expect(page.getByText('Final standings')).toBeVisible()
    await expect(page.getByText('Nobody finished this challenge.')).toBeVisible()
  })
})

test('an older challenge explains and uses its own rules', async ({ page }) => {
  await page.goto('/c/OLD22')
  await expect(page.getByText('The right country or continent earns a bonus.')).toBeVisible()
  await button(page, 'Start').click()
  await guess(page, await answer(page))
  await expect(page.getByText('5,200 points')).toBeVisible()
})

test('joining a challenge by its code puts it on your list', async ({ page }) => {
  await page.goto('/')
  const list = page.getByRole('group', { name: 'Your open challenges' })
  await expect(list.getByRole('listitem')).toHaveCount(4)
  await page.getByLabel('Challenge code').fill('PLAY2')
  await button(page, 'Open').click()
  await button(page, 'Start').click()
  await expect(page.getByText('Round 1 / 2')).toBeVisible()
  const { data } = await database(page)
  expect(data.myChallenges.me.PLAY2).toBe(data.challenges.PLAY2.closesAt)
  await page.goBack()
  await expect(list.getByRole('listitem')).toHaveCount(5)
  await expect(button(page, 'Carry on: Race')).toBeVisible()
})

test.describe('with nothing on your list', () => {
  test.use({ data: { myChallenges: {} } })
  test('it says how to join one', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('group', { name: 'Your open challenges' })).toContainText('None right now. Open one with its link or code, or start one below.')
  })
})

test('a code opens any challenge, however it is typed', async ({ page }) => {
  await page.goto('/challenge')
  await expect(button(page, 'Open')).toBeDisabled()
  await page.getByLabel('Challenge code').fill('sht22')
  await button(page, 'Open').click()
  await expect(page.getByText('Final standings')).toBeVisible()
  await expect(page).toHaveURL('/c/SHT22')
})

test('creating: 5 minutes, speed, open for 3 days, then play it yourself', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/challenge')
  await openNewChallenge(page)
  await expect(page.getByPlaceholder('e.g. Luke is the n00b of all nubs')).toHaveAttribute('maxlength', '40')
  await field(page, 'Region').selectOption('Europe')
  await field(page, 'Movement').selectOption('No move')
  await field(page, 'Rounds').selectOption('3')
  await setMinutes(page, 5)
  await field(page, 'Scoring').selectOption('Speed counts')
  await field(page, 'Open for').selectOption('Custom…')
  await field(page, 'Days').selectOption('3 days')
  await button(page, 'Create challenge').click()
  await expect(page.getByText(/It closes in (3d 0h|2d 23h)/)).toBeVisible()
  await button(page, 'Copy link').click()
  await expect(button(page, 'Copied!')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())

  const { challenges } = (await database(page)).data
  const made = challenges[new URL(page.url()).pathname.split('/')[2]]
  expect(made.settings).toEqual({ rounds: 3, region: 'europe', movement: 'none', timeLimit: 300, speed: true, scoring: 7 })
  expect(made.locations).toHaveLength(3)
  expect(made).not.toHaveProperty('name')
  await button(page, 'Play it myself').click()
  await expect(page.getByRole('heading', { name: 'Challenge' })).toBeVisible()
  await button(page, 'Start').click()
  await expect(page.getByText('Round 1 / 3')).toBeVisible()
})

test('a name is shown as plain text', async ({ page }) => {
  await page.goto('/challenge')
  await openNewChallenge(page)
  await page.getByLabel('Name').fill('<b>Bold</b> 🎉')
  await button(page, 'Create challenge').click()
  await expect(page.getByText('<b>Bold</b> 🎉')).toBeVisible()
})

test('your settings stay put while you look at the other tab', async ({ page }) => {
  await page.goto('/single')
  await field(page, 'Region').selectOption('Asia')
  await tab(page, 'Challenge').click()
  await tab(page, 'Single player').click()
  await expect(field(page, 'Region')).toHaveValue('asia')
})

test('leaving mid-round is saved for the owner, and nobody is stopped', async ({ page }) => {
  await page.goto('/c/NEW22')
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByTestId('street-view')).toBeVisible()
  const see = (state) => page.evaluate((s) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s })
    document.dispatchEvent(new Event('visibilitychange'))
  }, state)
  await see('hidden')
  await page.waitForTimeout(1200)
  await see('visible')
  await guess(page)
  await expect.poll(async () => (await database(page)).data.checks?.NEW22.me[0]).toMatchObject({ away: 1, awaySeconds: 1, guessedAt: expect.any(Number), startedAt: expect.any(Number) })
  expect(await page.evaluate(() => localStorage.getItem('pinpoint-roam:away'))).toBeNull()
})

test("a challenge's first screen gets the maps ready without using a map or Street View load", async ({ page }) => {
  const outlines = page.waitForRequest(/\/geo\/countries\.json/) // the grey countries, part of the same preparation
  await page.goto('/c/NEW22')
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
  await outlines
  expect(await page.evaluate(() => [window.testMaps.maps, window.testMaps.viewers])).toEqual([0, 0])
})
