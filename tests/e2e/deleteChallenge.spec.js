import { database, expect, expectFits, path, test } from '../support/game.js'

const HOUR = 3_600_000
const PLACE = { panoId: '40,-83', lat: 40, lng: -83 }
const settings = { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 5 }
const done = (name, total) => ({ name, startedAt: 1, finishedAt: 2, total, rounds: [{ lat: 41, lng: -84, distanceKm: 140, score: total }] })
const challenge = (name, hours, results, createdBy = 'me') => ({ name, createdBy, closesAt: Date.now() + hours * HOUR, settings, locations: [PLACE], results })
const me = done('Test Player', 4000)
const luke = done('Luke Smith', 3000)

test.use({ data: { challenges: {
  SQ222: challenge('Just me', 4, { me }),
  SHR22: challenge('Shared', 5, { me, luke }),
  THR22: challenge('By Luke', 6, { me, luke }, 'luke'),
  PST22: challenge('Past just me', -2, { me }),
  PSH22: challenge('Past shared', -3, { me, luke }),
} } })

const button = (page, name) => page.getByRole('button', { name, exact: true })
const dialog = (page) => page.getByRole('dialog')
const row = (page, name) => page.getByRole('listitem').filter({ hasText: name })

test('Delete shows on challenges only you have played, Hide once others have, and neither on other people’s', async ({ page }) => {
  await page.goto('/')
  await expect(button(page, 'Delete New one')).toBeVisible()
  await expect(button(page, 'Delete Just me')).toBeVisible()
  await expect(button(page, 'Hide Shared')).toBeVisible()
  await expect(button(page, 'Delete Shared')).toHaveCount(0)
  await expect(row(page, 'By Luke')).toBeVisible()
  await expect(row(page, 'By Luke').getByRole('button')).toHaveCount(1)
})

test('deleting asks first, then the challenge is gone for good', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Delete Just me').click()
  await expect(dialog(page)).toContainText('Your own result goes too')
  await button(page, 'Cancel').click()
  await expect(dialog(page)).toBeHidden()
  expect((await database(page)).data.challenges.SQ222).toBeTruthy()

  await button(page, 'Delete Just me').click()
  await button(page, 'Delete challenge').click()
  await expect(row(page, 'Just me')).toHaveCount(0)
  // Its place on the list goes just after the challenge itself.
  await expect.poll(async () => (await database(page)).data.myChallenges.me.SQ222).toBeUndefined()
  const { data } = await database(page)
  expect(data.challenges.SQ222).toBeUndefined()
  expect(data.challenges.SHR22).toBeTruthy()
  await page.getByLabel('Challenge code').fill('SQ222')
  await button(page, 'Open').click()
  await expect(page.getByText("There's no challenge with the code SQ222.")).toBeVisible()
})

test('says so if it fails', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Delete New one').click()
  await page.evaluate(() => sessionStorage.setItem('test:refuse-writes', 'yes'))
  await button(page, 'Delete challenge').click()
  await expect(page.getByRole('alert')).toContainText("couldn't be deleted")
  await expect(button(page, 'Delete challenge')).toBeEnabled()
})

test('someone starting while the question is up keeps it', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Delete New one').click()
  await page.evaluate(() => {
    const db = JSON.parse(sessionStorage.getItem('test:database'))
    db.data.challenges.NEW22.results = { luke: { name: 'Luke', total: 0 } }
    sessionStorage.setItem('test:database', JSON.stringify(db))
  })
  await button(page, 'Delete challenge').click()
  await expect(page.getByRole('alert')).toContainText('Someone else has started it')
  expect((await database(page)).data.challenges.NEW22).toBeTruthy()
})

test('hiding takes it off your lists only, and can be undone', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Hide Shared').click()
  await expect(row(page, 'Shared')).toHaveCount(0)
  await expect(page.getByRole('status')).toContainText('Shared is hidden')
  let { data } = await database(page)
  expect(data.hiddenChallenges.me).toEqual({ SHR22: true })
  expect(data.challenges.SHR22.results).toEqual({ me, luke })
  await button(page, 'Undo').click()
  await expect(row(page, 'Shared')).toBeVisible()

  await button(page, 'Hide Shared').click()
  await expect(row(page, 'Shared')).toHaveCount(0)
  await page.reload()
  await expect(row(page, 'Just me')).toBeVisible()
  await expect(row(page, 'Shared')).toHaveCount(0)
  await page.goto('/c/SHR22')
  await expect(page.getByText('Leaderboard', { exact: true })).toBeVisible()
})

test('hidden challenges can be brought back later: open ones from Home, closed ones from Past challenges', async ({ page }) => {
  const anyHidden = page.getByRole('button', { name: /hidden challenges/i })
  await page.goto('/')
  await expect(row(page, 'Shared')).toBeVisible()
  await expect(anyHidden).toHaveCount(0)
  await page.goto('/past')
  await button(page, 'Hide Past shared').click()
  await expect(row(page, 'Past shared')).toHaveCount(0)

  await page.goto('/')
  await button(page, 'Hide Shared').click()
  await button(page, 'Show hidden challenges (1)').click()
  await expect(row(page, /^Shared/)).toContainText('Closes in 4h 59m')
  await expect(row(page, 'Past shared')).toHaveCount(0)

  await page.goto('/past')
  await button(page, 'Show hidden challenges (1)').click()
  await expect(row(page, 'Past shared')).toContainText('Closed')
  await expect(row(page, /^Shared/)).toHaveCount(0)
  await button(page, 'Unhide Past shared').click()
  await expect(button(page, 'Hide Past shared')).toBeVisible()
  await expect(anyHidden).toHaveCount(0)

  await page.goto('/')
  await button(page, 'Show hidden challenges (1)').click()
  await button(page, 'Unhide Shared').click()
  await expect(button(page, 'Hide Shared')).toBeVisible()
  await expect(anyHidden).toHaveCount(0)
  expect(Object.keys((await database(page)).data.hiddenChallenges.me)).toEqual([])
})

test('Home has no hidden link when everything hidden has closed', async ({ page }) => {
  await page.goto('/past')
  await button(page, 'Hide Past shared').click()
  await expect(button(page, 'Show hidden challenges (1)')).toBeVisible()
  await page.goto('/')
  await expect(row(page, 'Shared')).toBeVisible()
  await page.waitForTimeout(300) // long enough for the hidden one to have been read
  await expect(page.getByRole('button', { name: /hidden challenges/i })).toHaveCount(0)
})

test('bringing one back says so if it fails, and puts it on your list if it was missing there', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Hide Shared').click()
  await expect(row(page, 'Shared')).toHaveCount(0)
  await page.evaluate(() => {
    const db = JSON.parse(sessionStorage.getItem('test:database'))
    delete db.data.myChallenges.me.SHR22
    sessionStorage.setItem('test:database', JSON.stringify(db))
  })
  await page.reload()
  await button(page, 'Show hidden challenges (1)').click()
  await page.evaluate(() => sessionStorage.setItem('test:refuse-writes', 'yes'))
  await button(page, 'Unhide Shared').click()
  await expect(page.getByRole('alert')).toContainText("Couldn't bring it back")
  await page.evaluate(() => sessionStorage.removeItem('test:refuse-writes'))
  await button(page, 'Unhide Shared').click()
  await expect(button(page, 'Hide Shared')).toBeVisible()
})

test('Past challenges has them too, and a hidden one still counts in All-time', async ({ page }) => {
  await page.goto('/past')
  await button(page, 'Delete Past just me').click()
  await button(page, 'Delete challenge').click()
  await expect(row(page, 'Past just me')).toHaveCount(0)
  await button(page, 'Hide Past shared').click()
  await expect(row(page, 'Past shared')).toHaveCount(0)
  await page.getByRole('tab', { name: 'All-time' }).click()
  await button(page, 'My challenges').click()
  await expect(page.getByRole('row', { name: /Luke S\./ })).toContainText('1 of 20 games')
})

test('someone looking at it when it goes is told, back on the menu', async ({ page }) => {
  await page.goto('/c/NEW22')
  await expect(button(page, 'Start')).toBeVisible()
  await page.evaluate(async () => {
    const { set } = await import('/tests/support/database.js')
    await set('challenges/NEW22', null)
  })
  await expect(page.getByText('This challenge was deleted.')).toBeVisible()
  expect(path(page)).toBe('/')
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 320, height: 640 } })
  test('both lists fit', async ({ page }) => {
    await page.goto('/')
    await expect(button(page, 'Hide Shared')).toBeVisible()
    await expectFits(page)
    await button(page, 'Hide Shared').click()
    await button(page, 'Show hidden challenges (1)').click()
    await expect(button(page, 'Unhide Shared')).toBeVisible()
    await expectFits(page)
    await page.goto('/past')
    await expect(button(page, 'Hide Past shared')).toBeVisible()
    await expectFits(page)
  })
})
