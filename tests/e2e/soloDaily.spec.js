import { answer, database, expect, expectFits, guess, path, test } from '../support/game.js'
import { dailyCode, dayIn, dayStarts, nextDay, previousDay } from '../../src/lib/daily.js'

const today = dayIn()
const code = dailyCode(today)
const PLACE = { panoId: '40,-83', lat: 40, lng: -83 }
const round = { lat: 41, lng: -84, distanceKm: 140, score: 4000 }
const played = (day, total) => ({ [dailyCode(day)]: { day, startedAt: 1, finishedAt: 2, total, rounds: Array(5).fill({ ...round, score: total / 5 }) } })
const soloDaily = { [code]: { createdBy: 'luke', opensAt: dayStarts(today), locations: Array(5).fill(PLACE), ready: true }, [dailyCode(nextDay(today))]: { ready: true } }
const card = (page) => page.getByRole('group', { name: 'Your daily' })
const button = (page, name) => page.getByRole('button', { name, exact: true })
const mine = async (page) => (await database(page)).data.soloResults?.me?.[code]

test.use({ data: { soloDaily, soloResults: { me: { ...played(previousDay(today), 10000), ...played(previousDay(previousDay(today)), 12000) } } } })

test('the whole daily, then your own numbers and no leaderboard', async ({ page, counted }) => {
  await page.goto('/single')
  await expect(card(page)).toContainText('Your average is 11,000. Can you beat it?')
  await card(page).getByRole('button', { name: 'Play your daily' }).click()
  for (let i = 1; i <= 5; i++) {
    await expect(page.getByText(`Round ${i} / 5`)).toBeVisible()
    await guess(page, await answer(page))
    await button(page, i < 5 ? 'Next round' : 'See summary').click()
  }
  await expect(page.getByText('New personal best! 13,000 more than your last one.')).toBeVisible()
  await expect(page.getByText('🔥 3')).toBeVisible()
  await expect(button(page, 'Share my result')).toBeVisible()
  await expect(button(page, 'Play again')).toHaveCount(0)
  await expect.poll(() => mine(page)).toMatchObject({ total: 25000, finishedAt: expect.any(Number) })
  expect(counted).toMatchObject({ games: 1, finished: 1 })
  await button(page, 'Home').click()
  await expect(page).toHaveURL('/single')
  await expect(card(page)).toContainText('25,000')
  await expect(card(page).getByRole('button', { name: 'Play your daily' })).toHaveCount(0)
  await card(page).getByRole('button', { name: 'See your result' }).click()
  await expect(page.getByText('New personal best!')).toBeVisible()
})

test('leave part way and carry on, even after a reload', async ({ page }) => {
  await page.goto('/single')
  await card(page).getByRole('button', { name: 'Play your daily' }).click()
  await guess(page, await answer(page))
  await button(page, 'Next round').click()
  await expect(page.getByText('Round 2 / 5')).toBeVisible()
  expect(path(page)).toBe('/play/DAILY/2')
  await expect.poll(() => mine(page)).toMatchObject({ roundStartedAt: expect.any(Number) }) // saved before the reload
  await page.reload()
  await expect(page.getByText('Round 2 / 5')).toBeVisible()
  await expect(page.getByText('Score 5,000')).toBeVisible()
  page.once('dialog', (d) => (expect(d.message()).toContain('carry on'), d.accept()))
  await page.getByTitle('Exit game').click()
  await card(page).getByRole('button', { name: 'Carry on' }).click()
  await expect(page.getByText('Round 2 / 5')).toBeVisible()
})

test('an old address for a daily not started goes to the Single player tab', async ({ page }) => {
  await page.goto('/play/DAILY/3')
  await expect(page).toHaveURL('/single')
  await expect(card(page)).toBeVisible()
  expect(await mine(page)).toBeUndefined()
})

test.describe('signed out', () => {
  test.use({ as: 'signed-out' })
  test('it asks for a sign-in, and the rest of single player still works', async ({ page }) => {
    await page.goto('/single')
    await expect(card(page).getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start game' })).toBeEnabled()
  })
})

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 320, height: 640 }, data: { soloDaily, soloResults: { me: { ...played(today, 9000), ...played(previousDay(today), 10000) } } } })
  test('the card and the result fit', async ({ page }) => {
    await page.goto('/single')
    await expect(card(page)).toContainText('9,000')
    await expectFits(page)
    await card(page).getByRole('button', { name: 'See your result' }).click()
    await expect(page.getByText('10,000 is the average to beat tomorrow.')).toBeVisible()
    await expectFits(page)
  })
})

test.describe("your own midnight", () => {
  const DAY = '2027-01-12'
  const EVE = previousDay(DAY)
  const places = (day) => ({ [dailyCode(day)]: { createdBy: 'luke', opensAt: dayStarts(day), locations: Array(5).fill(PLACE), ready: true } })
  test.use({ timezoneId: 'America/Denver', data: { soloDaily: { ...places(EVE), ...places(DAY) }, soloResults: { me: played(EVE, 10000) } } })
  test('ends the day, not midnight in Chicago', async ({ page }) => {
    await page.clock.install({ time: new Date(`${DAY}T06:59:55Z`) })
    await page.clock.resume()
    await page.goto('/single')
    await expect(card(page)).toContainText('Today: 10,000')
    await expect(card(page)).toContainText('Next one in 0m')
    await expect(card(page).getByRole('button', { name: 'Play your daily' })).toBeVisible({ timeout: 10_000 })
    await expect(card(page)).toContainText('23h 59m left')
    await expect(card(page)).toContainText('🔥 1')
  })

  test.describe('not finished', () => {
    const EVE_CODE = dailyCode(EVE)
    const saved = (rounds) => ({ soloDaily: { ...places(EVE), ...places(DAY) }, soloResults: { me: { [EVE_CODE]: { day: EVE, startedAt: 1, total: 4000 * rounds, rounds: Array(rounds).fill(round) } } } })
    const open = async (page, time) => {
      await page.clock.install({ time: new Date(time) })
      await page.clock.resume()
      await page.goto('/single')
      await card(page).getByRole('button', { name: 'Carry on' }).click()
    }
    test.describe('part way', () => {
      test.use({ data: saved(1) })
      test('midnight ends it, even in the middle of a round', async ({ page }) => {
        await open(page, `${DAY}T06:59:50Z`)
        await button(page, 'Next round').click()
        await expect(page.getByText('Round 2 / 5')).toBeVisible()
        await expect(page.getByText("It's past midnight, so yesterday's daily is over.")).toBeVisible({ timeout: 15_000 })
        await expect(page).toHaveURL('/single')
        await expect(card(page).getByRole('button', { name: 'Play your daily' })).toBeVisible()
      })
    })
    test.describe('the last guess made just before midnight', () => {
      test.use({ data: saved(4) })
      test('it counts, though the summary is opened after', async ({ page }) => {
        await open(page, `${DAY}T06:59:45Z`)
        await button(page, 'Next round').click()
        await guess(page, await answer(page))
        await expect(button(page, 'See summary')).toBeVisible()
        await page.clock.fastForward(20_000)
        await button(page, 'See summary').click()
        await expect(page.getByText('21,000').first()).toBeVisible()
        await expect.poll(async () => (await database(page)).data.soloResults.me[EVE_CODE]).toMatchObject({ total: 21000, finishedAt: expect.any(Number) })
      })
    })
  })
})
