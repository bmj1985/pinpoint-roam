import { database, expect, expectFits, newChallenge, openNewChallenge, path, test } from '../support/game.js'

const HOUR = 3_600_000
const PLACE = { panoId: '40,-83', lat: 40, lng: -83 }
const settings = { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 7 }
const luke = { name: 'Luke Smith', startedAt: 1, finishedAt: 2, total: 3210, rounds: [{ lat: 41, lng: -84, distanceKm: 140, score: 3210 }] }
const challenge = (name, hours, more) => ({ name, createdBy: 'luke', closesAt: Date.now() + hours * HOUR, settings, locations: [PLACE], ...more })

const challenges = {
  LST22: challenge('Open to anyone', 4, { listed: true, results: { luke } }),
  LNK22: challenge('Link only', 4),
  JND22: challenge('Already in it', 5, { listed: true, results: { luke, me: { ...luke, name: 'Test Player' } } }),
  MNE22: challenge('My listed one', 6, { listed: true, createdBy: 'me' }),
  CLS22: challenge('Listed but closed', -1, { listed: true }),
}
/** What the game saves on the list: LNK22 is there as a leftover from a deleted challenge with the same code. */
const listedChallenges = Object.fromEntries(Object.entries(challenges).map(([code, c]) => [code, c.closesAt]))

const everyone = (page) => page.getByRole('group', { name: 'Open to everyone' })
const yours = (page) => page.getByRole('group', { name: 'Your open challenges' })
const listSwitch = (page) => page.getByRole('checkbox', { name: 'List it for everyone' })

test.describe('with listed challenges', () => {
  test.use({ data: { challenges, listedChallenges } })

  test('the list for everyone has only listed, open ones that you are not in yet', async ({ page }) => {
    await page.goto('/')
    await expect(everyone(page).getByRole('listitem')).toHaveCount(1)
    await expect(everyone(page)).toContainText('Open to anyone')
    await expect(everyone(page)).toContainText('1 finished')
    await expect(everyone(page)).not.toContainText('3,210')
    await expect(yours(page)).toContainText('Already in it')
    await expect(yours(page).getByRole('listitem').filter({ hasText: 'My listed one' })).toContainText('Listed for everyone')
    await expect(yours(page).getByRole('listitem').filter({ hasText: 'New one' })).not.toContainText('Listed for everyone')
  })

  test('playing one from the list moves it to your own', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Play: Open to anyone' }).click()
    await expect(page).toHaveURL('/c/LST22')
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(page.getByText('Round 1 / 1')).toBeVisible()
    await page.goto('/')
    await expect(yours(page)).toContainText('Open to anyone')
    await expect(everyone(page)).toHaveCount(0)
  })

  test('a creator lists an older challenge for everyone, and makes it link-only again', async ({ page }) => {
    await page.goto('/')
    const row = yours(page).getByRole('listitem').filter({ hasText: 'New one' })
    await row.getByRole('button', { name: 'List New one for everyone' }).click()
    await expect(row).toContainText('Listed for everyone')
    let { data } = await database(page)
    expect(data.challenges.NEW22.listed).toBe(true)
    expect(data.listedChallenges.NEW22).toBe(data.challenges.NEW22.closesAt)
    await row.getByRole('button', { name: 'Make New one link-only' }).click()
    await expect(row).not.toContainText('Listed for everyone')
    ;({ data } = await database(page))
    expect(data.challenges.NEW22.listed).toBeUndefined()
    expect(data.listedChallenges.NEW22).toBeUndefined()
  })

  test("only the creator can, and it says so if it doesn't save", async ({ page }) => {
    await page.goto('/')
    const joined = yours(page).getByRole('listitem').filter({ hasText: 'Already in it' })
    await expect(joined).toBeVisible()
    await expect(joined.getByRole('button', { name: /link-only|for everyone/ })).toHaveCount(0)
    await page.evaluate(() => sessionStorage.setItem('test:refuse-writes', 'yes'))
    await page.getByRole('button', { name: 'List New one for everyone' }).click()
    await expect(yours(page).getByRole('alert')).toContainText("Couldn't change it. Try again.")
  })

  for (const [size, viewport] of [['phone', { width: 320, height: 568 }], ['computer', { width: 1440, height: 900 }]]) {
    test(`fits on a ${size}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/')
      await expect(everyone(page).getByRole('listitem')).toHaveCount(1)
      await expectFits(page)
      await openNewChallenge(page)
      await expect(listSwitch(page)).toBeVisible()
      await expectFits(page)
    })
  }
})

test('with none listed, the list for everyone stays off the page', async ({ page }) => {
  await page.goto('/')
  await expect(yours(page).getByRole('listitem')).not.toHaveCount(0)
  await expect(everyone(page)).toHaveCount(0)
})

test('a new challenge is link-only unless its creator turns the switch on', async ({ page }) => {
  await page.goto('/')
  await openNewChallenge(page)
  await expect(listSwitch(page)).not.toBeChecked()
  await expect(page.getByText('Only people you send the link or code to can join.')).toBeVisible()
  await page.getByRole('button', { name: 'Create challenge' }).click()
  await expect(page.getByText('Send this code or link to the family.')).toBeVisible()
  const code = path(page).split('/')[2]
  const { data } = await database(page)
  expect(data.challenges[code].listed).toBeUndefined()
  expect(data.listedChallenges).toBeUndefined()
})

test('with the switch on, everyone can find the challenge', async ({ page }) => {
  await page.goto('/')
  await openNewChallenge(page)
  await listSwitch(page).check()
  await expect(page.getByText('Anyone signed in can find and join it on the Challenge tab.')).toBeVisible()
  await expect(page.getByText('Only people you send the link or code to can join.')).toHaveCount(0)
  await page.getByLabel('Name').fill('For all')
  await page.getByRole('button', { name: 'Create challenge' }).click()
  await expect(page.getByText("It's listed for everyone on the Challenge tab.")).toBeVisible()
  const code = path(page).split('/')[2]
  await expect.poll(async () => Object.keys((await database(page)).data.listedChallenges ?? {})).toEqual([code])
  expect((await database(page)).data.challenges[code].listed).toBe(true)
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(yours(page).getByRole('listitem').filter({ hasText: 'For all' })).toContainText('Listed for everyone')
  await expect(newChallenge(page)).toBeVisible()
})
