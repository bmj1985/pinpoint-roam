import { database, expect, test } from '../support/game.js'
import { boardCloses, DAILY_SETTINGS, dailyCode, dailyName, dayIn, dayStarts, nextDay, previousDay, TRACK_IDS, TRACKS } from '../../src/lib/daily.js'

const PLACE = { panoId: 'luke,1', lat: 10, lng: 20 }
const today = dayIn()
const yesterday = previousDay(today)
const daily = (day, results = {}) => ({
  [dailyCode(day)]: {
    name: dailyName(day), daily: day, createdBy: 'luke', closesAt: boardCloses(day),
    settings: { ...DAILY_SETTINGS, scoring: 7 }, locations: Array(5).fill(PLACE), results,
  },
})
const card = (page) => page.getByRole('group', { name: 'The Daily' })
/** The Daily and the featured games. */
const dailies = (page) => page.getByRole('group', { name: "Today's dailies" })
/** Opens yesterday's board from the ticker, which stops under the pointer. */
async function openYesterday(page) {
  await page.getByRole('complementary', { name: "Yesterday's top 3" }).locator('[data-tape]').hover()
  await page.getByRole('button', { name: "Yesterday's results: The Daily" }).click()
}
const round = { lat: 11, lng: 20, distanceKm: 110, score: 4700 }
const finished = (name) => ({ name, startedAt: 1, finishedAt: 2, total: 23500, rounds: Array(5).fill(round) })

test('the first to open today\'s daily finds its places and saves them under the day\'s code', async ({ page }) => {
  await page.goto('/')
  await expect(card(page)).toContainText('5 rounds × 3 min')
  await card(page).getByRole('button', { name: 'Play: The Daily' }).click()
  const code = dailyCode(today)
  await expect(page).toHaveURL(`/c/${code}`)
  await expect(page.getByRole('heading', { name: dailyName(today) })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
  await expect(page.getByText('Challenge ready!')).toHaveCount(0)
  const saved = (await database(page)).data.challenges[code]
  expect(saved).toMatchObject({ daily: today, name: dailyName(today), createdBy: 'me', settings: { ...DAILY_SETTINGS, scoring: 8 } })
  expect(saved.closesAt).toBe(boardCloses(today))
  expect(saved.locations).toHaveLength(5)
})

test.describe('once someone has opened it', () => {
  test.use({ data: { challenges: { ...daily(today), ...daily(yesterday, { luke: finished('Luke Smith') }) } } })

  test('everyone else plays the same places', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: 'Play: The Daily' }).click()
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
    await openYesterday(page)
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
    await expect(card(page)).toContainText('5 rounds × 5 min')
    await card(page).getByRole('button', { name: 'Play: The Daily' }).click()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(page.getByText(/⏱ (5:00|4:5\d)/)).toBeVisible()
    expect((await database(page)).data.challenges[dailyCode(today)].settings.timeLimit).toBe(300)
  })
})

test.describe('a new one', () => {
  test.use({ data: { challenges: daily(today) } })
  test('gives 3 minutes a round', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: 'Play: The Daily' }).click()
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect(page.getByText(/⏱ (3:00|2:5\d)/)).toBeVisible()
  })
})

test.describe('the card follows how far you got', () => {
  test.use({ data: { challenges: daily(today, { me: { ...finished('Test Player') } }) } })
  test('finished: See scores', async ({ page }) => {
    await page.goto('/')
    await expect(card(page).getByRole('button', { name: 'Scores: The Daily' })).toBeVisible()
    await expect(card(page)).toContainText('1 finished')
  })
})

test('no yesterday\'s results when nobody played yesterday', async ({ page }) => {
  await page.goto('/')
  await expect(card(page)).toBeVisible()
  await expect(page.getByRole('button', { name: /Yesterday's results/ })).toHaveCount(0)
  await expect(page.getByText("Yesterday's top 3")).toHaveCount(0)
})

const tomorrow = nextDay(today)
const ahead = (day, locations) => ({ [dailyCode(day)]: { createdBy: 'luke', opensAt: dayStarts(day), locations, ready: true } })

test.describe("tomorrow's places", () => {
  test.use({ data: { challenges: daily(today) } })
  test("opening today's daily finds tomorrow's places in the background, hidden until it starts", async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: 'Play: The Daily' }).click()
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
    await card(page).getByRole('button', { name: 'Play: The Daily' }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    await page.waitForTimeout(1000)
    const { data, log } = await database(page)
    expect(data.dailyAhead[dailyCode(tomorrow)].locations).toEqual(SAVED)
    expect(log.filter((w) => w.path === `dailyAhead/${dailyCode(tomorrow)}`)).toEqual([])
  })
})

test.describe("today's places saved yesterday", () => {
  const SAVED = Array(5).fill({ panoId: 'ahead,2', lat: 7, lng: 8 })
  test.use({ data: { dailyAhead: ahead(today, SAVED) } })
  test('become the daily, with no wait to find places', async ({ page }) => {
    await page.goto('/')
    await card(page).getByRole('button', { name: 'Play: The Daily' }).click()
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible()
    const saved = (await database(page)).data.challenges[dailyCode(today)]
    expect(saved).toMatchObject({ daily: today, createdBy: 'me', settings: { ...DAILY_SETTINGS, scoring: 8 } })
    expect(saved.locations).toEqual(SAVED)
  })
})

test.describe('the three tracks', () => {
  const row = (page, track) => page.getByRole('group', { name: TRACKS[track].name, exact: true })
  const start = (page) => page.getByRole('button', { name: 'Start', exact: true })

  test('The Daily comes first, with the featured games under it, each with its own settings', async ({ page }) => {
    await page.goto('/')
    const [main, featured] = await Promise.all([card(page), page.getByRole('group', { name: 'Featured games' })].map((box) => box.boundingBox()))
    expect(main.y + main.height).toBeLessThanOrEqual(featured.y)
    await expect(row(page, 'hare')).toContainText('5 rounds × 1 min · speed counts')
    await expect(row(page, 'daily')).toContainText('5 rounds × 3 min')
    await expect(row(page, 'tortoise')).toContainText('3 rounds × 30 min')
  })
  for (const track of ['hare', 'tortoise']) test(`${track} opens as a daily of its own, saved with its settings`, async ({ page }) => {
    const { name, settings } = TRACKS[track]
    await page.goto('/')
    await row(page, track).getByRole('button', { name: `Play: ${name}` }).click()
    await expect(page).toHaveURL(`/c/${dailyCode(today, track)}`)
    await expect(page.getByRole('heading', { name: dailyName(today, track) })).toBeVisible()
    await expect(start(page)).toBeVisible()
    const { data } = await database(page)
    expect(data.challenges[dailyCode(today, track)]).toMatchObject({ daily: today, name: dailyName(today, track), closesAt: boardCloses(today), settings: { ...settings, scoring: track === 'hare' ? 14 : 15 } })
    expect(data.challenges[dailyCode(today, track)].locations).toHaveLength(settings.rounds)
    expect(data.challenges[dailyCode(today)]).toBeUndefined()
  })
  test("opening one finds tomorrow's places for all three", async ({ page }) => {
    await page.goto('/')
    await row(page, 'tortoise').getByRole('button', { name: 'Play: Tortoise' }).click()
    await expect.poll(async () => {
      const ahead = (await database(page)).data.dailyAhead ?? {}
      return TRACK_IDS.map((track) => ahead[dailyCode(nextDay(today), track)]?.locations.length)
    }, { timeout: 20_000 }).toEqual([5, 5, 3])
  })
  test.describe('played on one', () => {
    test.use({ data: { challenges: daily(today, { me: finished('Test Player'), luke: finished('Luke Smith') }) } })
    test('leaves the others to play', async ({ page }) => {
      await page.goto('/')
      await expect(row(page, 'daily').getByRole('button', { name: 'Scores: The Daily' })).toBeVisible()
      await expect(row(page, 'daily')).toContainText('2 finished')
      await expect(row(page, 'hare').getByRole('button', { name: 'Play: Hare' })).toBeVisible()
      await expect(row(page, 'hare')).toContainText('0 finished')
    })
  })
  test.describe('close to midnight', () => {
    test.use({ timezoneId: 'America/Denver' })
    test('Tortoise warns that a full game may not fit', async ({ page }) => {
      await page.clock.install({ time: new Date('2027-01-12T06:00:00Z') }) // 11 PM
      await page.clock.resume()
      await page.goto('/')
      await row(page, 'tortoise').getByRole('button', { name: 'Play: Tortoise' }).click()
      await expect(page.getByText('A full game can take up to 1 h 30 min, and it ends at midnight.')).toBeVisible()
      await page.goto('/')
      await row(page, 'hare').getByRole('button', { name: 'Play: Hare' }).click()
      await expect(start(page)).toBeVisible()
      await expect(page.getByText('A full game can take')).toHaveCount(0)
    })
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
  const button = (page, name) => card(page).getByRole('button', { name: `${name}: The Daily`, exact: true })
  test.use({ timezoneId: 'America/Denver', data: { challenges: { ...daily(EVE, board), ...daily(DAY) } } })

  test("at 11:30 PM it's still today, though Chicago has started tomorrow", async ({ page }) => {
    await at(page, `${DAY}T06:30:00Z`)
    await expect(dailies(page)).toContainText(/(30m 00s|29m \d\ds) left/)
    await expect(card(page)).toContainText('1 finished')
    await button(page, 'Play').click()
    await expect(page).toHaveURL(`/c/${dailyCode(EVE)}`)
    await expect(page.getByText(/Closes in (30m 00s|29m)/)).toBeVisible()
  })

  test('the card moves on by itself at midnight', async ({ page }) => {
    await at(page, `${DAY}T06:59:57Z`)
    await expect(card(page)).toContainText('1 finished')
    await expect(card(page)).toContainText('0 finished', { timeout: 10_000 })
    await expect(dailies(page)).toContainText('23h 59m left')
  })

  test("after midnight, one you didn't start shows its scores so far and when they're final", async ({ page }) => {
    await at(page, `${DAY}T08:00:00Z`)
    await openYesterday(page)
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
      await openYesterday(page)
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
        await expect(card(page)).toContainText('closed · 1 finished', { timeout: 10_000 })
        await expect(button(page, 'Carry on')).toHaveCount(0)
        await button(page, 'Scores').click()
        await expect(page.getByText('Final standings')).toBeVisible()
      })
    })
    test.describe('nobody finished', () => {
      test.use({ data: closing({}) })
      test('there is nothing to play or see', async ({ page }) => {
        await at(page, `${DAY}T06:10:00Z`)
        await expect(card(page)).toContainText('closed · 0 finished')
        await expect(card(page).getByRole('button', { name: /Play|Carry|Scores/ })).toHaveCount(0)
      })
    })
  })

  test.describe('every round played, but the leaderboard not opened yet', () => {
    test.describe('the same day', () => {
      test.use({ data: { challenges: daily(EVE, { me: { ...finished('Test Player'), finishedAt: undefined } }) } })
      test('the card says Scores, not Carry on', async ({ page }) => {
        await at(page, `${DAY}T05:00:00Z`)
        await expect(button(page, 'Scores')).toBeVisible()
        await expect(button(page, 'Carry on')).toHaveCount(0)
      })
    })
    test.use({ data: { challenges: { ...daily(EVE, { me: { ...finished('Test Player'), finishedAt: undefined } }), ...daily(DAY) } } })
    test('it counts', async ({ page }) => {
      await at(page, `${DAY}T08:00:00Z`)
      await openYesterday(page)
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
      await button(page, 'Scores').click()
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
    await card(page).getByRole('button', { name: 'Play: The Daily' }).click()
    await expect(page).toHaveURL(`/c/${dailyCode(DAY)}`)
    expect((await database(page)).data.challenges[dailyCode(DAY)]).toMatchObject({ daily: DAY, closesAt: boardCloses(DAY) })
  })
})
