import { database, expect, expectFits, openNewChallenge, path, test } from '../support/game.js'

const refuse = (page, yes) => page.evaluate((v) => sessionStorage.setItem('test:refuse-lists', v), yes ? 'yes' : 'no')

test.use({ viewport: { width: 320, height: 640 } })

test("a new challenge that can't be saved to your list says so, and Try again adds it", async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  await openNewChallenge(page)
  await page.getByLabel('Name').fill('Turbo')
  await refuse(page, true)
  await page.getByRole('button', { name: 'Create challenge' }).click()
  await expect(page.getByText('Challenge ready!')).toBeVisible()
  const code = path(page).split('/')[2]
  const note = page.getByRole('alert')
  await expect(note).toHaveCount(0)
  await page.clock.runFor(20_000)
  await expect(note).toContainText(`Challenge ${code} couldn't be added to your list`)
  await expectFits(page)

  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await expect(note).toContainText(code)
  await expectFits(page)
  // Home tries again by itself. Until that has given up, it could save the challenge before the click.
  await page.clock.runFor(20_000)
  await expect(note).toContainText(code)
  await refuse(page, false)
  await note.getByRole('button', { name: 'Try again' }).click()
  await expect(note).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Play: Turbo' })).toBeVisible()
})

test('one that was never saved to your list is added the next time you open the game', async ({ page }) => {
  await page.goto('/')
  await openNewChallenge(page)
  await page.getByLabel('Name').fill('Turbo')
  await refuse(page, true)
  await page.getByRole('button', { name: 'Create challenge' }).click()
  await expect(page.getByText('Challenge ready!')).toBeVisible()
  const code = path(page).split('/')[2]
  await refuse(page, false)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Play: Turbo' })).toBeVisible()
  expect((await database(page)).data.myChallenges.me[code]).toBeGreaterThan(0)
})
