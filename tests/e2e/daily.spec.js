import { database, expect, test } from '../support/game.js'
import { boardCloses, DAILY_SETTINGS, dailyCode, dailyName, dayIn, dayStarts, nextDay, previousDay } from '../../src/lib/daily.js'

const PLACE = { panoId: 'luke,1', lat: 10, lng: 20 }
const today = dayIn()
const yesterday = previousDay(today)
const daily = (day, results = {}) => ({
  [dailyCode(day)]: {
    name: dailyName(day), daily: day, createdBy: 'luke', closesAt: boardCloses(day),
    settings: { ...DAILY_SETTINGS, scoring: 7 }, locations: Array(5).fill(PLACE), results,
  },
})
const card = (page) => page.getByRole('group', { name: "Today's daily" })
const round = { lat: 11, lng: 20, distanceKm: 110, score: 4700 }
const finished = (name) => ({ name, startedAt: 1, finishedAt: 2, total: 23500, rounds: Array(5).fill(round) })

test('the first to open today\'s daily finds its places and saves them under the day\'s code', async ({ page }) => {
  await page.goto('/')
  await expect(card(page)).toContainText('World · Move around · 5 rounds · 3 min per round')
  await card(page).getByRole('button', { name: "Play today's daily" }).click()
  const code = dailyCode(today)
  await expect(page).toHaveURL(`/c/${code}`)
  await expect(page.getByRole('heading', { name: dailyName(today) })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
  await expect(page.getByText('Challenge ready!')).toHaveCount(0)
  const saved = (await database(page)).data.challenges[code]
  expect(saved).toMatchObject({ daily: today, name: dailyName(today), createdBy: 'me', settings: { ...DAILY_SETTINGS, scoring: 7 } })
  expect(saved.closesAt).toBe(boardCloses(today))
  expect(saved.locations).toHaveLength(5)
})

test.describe('once someone has opened it', () => {
  test.use({ data: { challenges: { ...daily(today), ...daily(yesterday, { luke: finished('Luke Smith') }) } } })

  test('everyone else plays the same places', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    const saved = (await database(page)).data.challenges[dailyCode(today)]
    expect(saved.createdBy).toBe('luke')
    expect(saved.locations[0]).toEqual(PLACE)
  })

  test('it is not listed again under open challenges', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Play: New one' })).toBeVisible()
    await expect(page.getByRole('button', { name: /: Daily/ })).toHaveCount(0)
  })

  test("yesterday's final board is a tap away", async ({ page }) => {
    await page.clock.install({ time: boardCloses(yesterday) + 1000 }) // over everywhere
    await page.goto('/')
    await card(page).getByRole('button', { name: "Yesterday's results" }).click()
    await expect(page).toHaveURL(`/c/${dailyCode(yesterday)}`)
    await expect(page.getByText('Final standings')).toBeVisible()
  })
})

test.describe('one made when rounds were 5 minutes', () => {
  const made = daily(today, { luke: finished('Luke Smith') })
  made[dailyCode(today)].settings.timeLimit = 300
  test.use({ data: { challenges: made } })
  test('keeps them for everyone that day, and the card says so', async ({ page }) => {
    await page.goto('/')
    await expect(card(page)).toContainText('5 rounds · 5 min per round')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(page.getByText(/⏱ (5:00|4:5\d)/)).toBeVisible()
    expect((await database(page)).data.challenges[dailyCode(today)].settings.timeLimit).toBe(300)
  })
})

test.describe('a new one', () => {
  test.use({ data: { challenges: daily(today) } })
  test('gives 3 minutes a round', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(page.getByText(/⏱ (3:00|2:5\d)/)).toBeVisible()
  })
})

test.describe('the card follows how far you got', () => {
  test.use({ data: { challenges: daily(today, { me: { ...finished('Test Player') } }) } })
  test('finished: See scores', async ({ page }) => {
    await page.goto('/')
    await expect(card(page).getByRole('button', { name: 'See scores' })).toBeVisible()
    await expect(card(page)).toContainText('1 finished')
  })
})

test('no yesterday\'s results when nobody played yesterday', async ({ page }) => {
  await page.goto('/')
  await expect(card(page)).toBeVisible()
  await expect(card(page).getByRole('button', { name: "Yesterday's results" })).toHaveCount(0)
})

const tomorrow = nextDay(today)
const ahead = (day, locations) => ({ [dailyCode(day)]: { createdBy: 'luke', opensAt: dayStarts(day), locations, ready: true } })

test.describe("tomorrow's places", () => {
  test.use({ data: { challenges: daily(today) } })
  test("opening today's daily finds tomorrow's places in the background, hidden until it starts", async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await expect.poll(async () => (await database(page)).data.dailyAhead?.[dailyCode(tomorrow)], { timeout: 15_000 }).toMatchObject({
      createdBy: 'me', opensAt: dayStarts(tomorrow), ready: true, locations: expect.any(Array),
    })
    expect((await database(page)).data.dailyAhead[dailyCode(tomorrow)].locations).toHaveLength(5)
  })
})

test.describe("tomorrow's places already saved", () => {
  const SAVED = Array(5).fill({ panoId: 'ahead,1', lat: 5, lng: 6 })
  test.use({ data: { challenges: daily(today), dailyAhead: ahead(tomorrow, SAVED) } })
  test('are left alone', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await page.waitForTimeout(1000)
    const { data, log } = await database(page)
    expect(data.dailyAhead[dailyCode(tomorrow)].locations).toEqual(SAVED)
    expect(log.filter((w) => w.path.startsWith('dailyAhead'))).toEqual([])
  })
})

test.describe("today's places saved yesterday", () => {
  const SAVED = Array(5).fill({ panoId: 'ahead,2', lat: 7, lng: 8 })
  test.use({ data: { dailyAhead: ahead(today, SAVED) } })
  test('become the daily, with no wait to find places', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    const saved = (await database(page)).data.challenges[dailyCode(today)]
    expect(saved).toMatchObject({ daily: today, createdBy: 'me', settings: { ...DAILY_SETTINGS, scoring: 7 } })
    expect(saved.locations).toEqual(SAVED)
  })
})

test.describe("each player's own midnight", () => {
  const DAY = '2027-01-12'
  const EVE = previousDay(DAY)
  const at = async (page, time) => {
    await page.clock.install({ time: new Date(time) })
    await page.clock.resume()
    await page.goto('/')
  }
  const board = { luke: finished('Luke Smith') }
  const started = { name: 'Test Player', startedAt: 1, total: 4700, rounds: [round] }
  const button = (page, name) => card(page).getByRole('button', { name, exact: true })
  test.use({ timezoneId: 'America/Denver', data: { challenges: { ...daily(EVE, board), ...daily(DAY) } } })

  test("at 11:30 PM it's still today, though Chicago has started tomorrow", async ({ page }) => {
    await at(page, `${DAY}T06:30:00Z`)
    await expect(card(page)).toContainText(/closes in (30m 00s|29m)/)
    await expect(card(page)).toContainText('1 finished')
    await button(page, "Play today's daily").click()
    await expect(page).toHaveURL(`/c/${dailyCode(EVE)}`)
    await expect(page.getByText(/Closes in (30m 00s|29m)/)).toBeVisible()
  })

  test('the card moves on by itself at midnight', async ({ page }) => {
    await at(page, `${DAY}T06:59:57Z`)
    await expect(card(page)).toContainText('1 finished')
    await expect(card(page)).toContainText('0 finished', { timeout: 10_000 })
    await expect(card(page)).toContainText('closes in 23h 59m')
  })

  test("after midnight, one you didn't start shows its scores so far and when they're final", async ({ page }) => {
    await at(page, `${DAY}T08:00:00Z`)
    await button(page, "Yesterday's results").click()
    await expect(page.getByText('Leaderboard', { exact: true }).first()).toBeVisible()
    await expect(page.getByText(/Final in (4h 0m|3h 59m)/)).toBeVisible()
    await expect(page.getByText('Luke S.').first()).toBeVisible()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toHaveCount(0)
  })

  test.describe('started before midnight', () => {
    test.use({ data: { challenges: { ...daily(EVE, { ...board, me: started }), ...daily(DAY) } } })
    test('it is over, though the board stays open', async ({ page }) => {
      await at(page, `${DAY}T08:00:00Z`)
      await expect(card(page).getByRole('button', { name: /Finish/ })).toHaveCount(0)
      await button(page, "Yesterday's results").click()
      await expect(page.getByText(/Final in (4h 0m|3h 59m)/)).toBeVisible()
      await expect(page.getByText("You hadn't finished by midnight, so this one doesn't count.")).toBeVisible()
      await expect(page.getByText(/still playing/i)).toHaveCount(0) // that was only you
      await expect(page.getByRole('button', { name: /Next round|Carry on|Start/ })).toHaveCount(0)
    })
    test('midnight ends it even in the middle of a round', async ({ page }) => {
      await at(page, `${DAY}T06:59:50Z`)
      await button(page, 'Carry on').click()
      await page.getByRole('button', { name: 'Next round' }).click()
      await expect(page.getByText('Round 2 / 5')).toBeVisible()
      await expect(page.getByText("You hadn't finished by midnight, so this one doesn't count.")).toBeVisible({ timeout: 15_000 })
      expect((await database(page)).data.challenges[dailyCode(EVE)].results.me.rounds).toHaveLength(1)
    })
  })
  test.describe('a board that closes before your midnight, as they did when days ran on Chicago time', () => {
    const closing = (results) => {
      const [[code, c]] = Object.entries(daily(EVE, results))
      return { challenges: { [code]: { ...c, closesAt: Date.parse(`${DAY}T06:00:00Z`) } } }
    }
    test.describe('part way through', () => {
      test.use({ data: closing({ ...board, me: started }) })
      test('the card says it has closed, with no way to carry on', async ({ page }) => {
        await at(page, `${DAY}T05:59:57Z`)
        await expect(button(page, 'Carry on')).toBeVisible()
        await expect(card(page)).toContainText(/closed · next one in (60m|59m|1h)/, { timeout: 10_000 })
        await expect(card(page)).not.toContainText('closes in')
        await expect(button(page, 'Carry on')).toHaveCount(0)
        await button(page, 'See scores').click()
        await expect(page.getByText('Final standings')).toBeVisible()
      })
    })
    test.describe('nobody finished', () => {
      test.use({ data: closing({}) })
      test('there is nothing to play or see', async ({ page }) => {
        await at(page, `${DAY}T06:10:00Z`)
        await expect(card(page)).toContainText(/closed · next one in (50m 00s|49m)/)
        await expect(card(page).getByRole('button', { name: /Play|Carry|scores/ })).toHaveCount(0)
      })
    })
  })

  test.describe('every round played, but the leaderboard not opened yet', () => {
    test.describe('the same day', () => {
      test.use({ data: { challenges: daily(EVE, { me: { ...finished('Test Player'), finishedAt: undefined } }) } })
      test('the card says See scores, not Carry on', async ({ page }) => {
        await at(page, `${DAY}T05:00:00Z`)
        await expect(button(page, 'See scores')).toBeVisible()
        await expect(button(page, 'Carry on')).toHaveCount(0)
      })
    })
    test.use({ data: { challenges: { ...daily(EVE, { me: { ...finished('Test Player'), finishedAt: undefined } }), ...daily(DAY) } } })
    test('it counts', async ({ page }) => {
      await at(page, `${DAY}T08:00:00Z`)
      await button(page, "Yesterday's results").click()
      await expect(page.getByRole('row', { name: /Test P/ })).toContainText('23,500')
      await expect(page.getByText(/hadn't finished/)).toHaveCount(0)
    })
  })

  test("a friend's link to a day that hasn't started here waits for midnight", async ({ page }) => {
    await page.clock.install({ time: new Date(`${DAY}T03:00:00Z`) })
    await page.goto(`/c/${dailyCode(DAY)}`)
    await expect(page.getByText('This daily starts at midnight your time.')).toBeVisible()
    await expect(page).toHaveURL('/')
  })

  test.describe('streaks on the board', () => {
    const streak = (lastDay) => ({ streak: { count: 5, best: 5, lastDay } })
    test.use({ data: {
      challenges: daily(DAY, { luke: finished('Luke Smith'), ana: finished('Ana Bell'), me: finished('Test Player') }),
      players: { luke: streak(nextDay(DAY)), ana: streak(previousDay(EVE)) },
    } })
    test('a friend a day ahead keeps theirs, and one long over is gone', async ({ page }) => {
      await at(page, `${DAY}T20:00:00Z`)
      await button(page, 'See scores').click()
      await expect(page.getByRole('row', { name: /Luke S\./ })).toContainText('🔥5')
      await expect(page.getByRole('row', { name: /Ana B\./ })).not.toContainText('🔥')
    })
  })
})

test.describe('far ahead, in Tokyo', () => {
  const DAY = '2027-01-12'
  test.use({ timezoneId: 'Asia/Tokyo', data: { challenges: daily(previousDay(DAY)) } })
  test('the first to reach a day makes its board, open until the day ends everywhere', async ({ page }) => {
    await page.clock.install({ time: new Date('2027-01-11T15:00:05Z') })
    await page.clock.resume()
    await page.goto('/')
    await card(page).getByRole('button', { name: "Play today's daily" }).click()
    await expect(page).toHaveURL(`/c/${dailyCode(DAY)}`)
    expect((await database(page)).data.challenges[dailyCode(DAY)]).toMatchObject({ daily: DAY, closesAt: boardCloses(DAY) })
  })
})
