import { clock, database, expect, expectFits, guess, lookupsSettled, pano, path, placePin, startGame, tab, test } from '../support/game.js'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const total = async (page) => (await page.getByText(/total [\d,]+/).innerText()).match(/total ([\d,]+)/)[1]
const onStartScreen = async (page) => {
  await expect(page).toHaveURL('/single')
  await expect(button(page, 'Start game')).toBeVisible()
}
const paused = (page) => page.getByRole('group', { name: 'Paused games' })
const savedGames = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pinpoint-roam:game:')))

/** Moves the round's start back, as if that much time had passed while the page was closed. */
const letTimePass = (page, seconds) =>
  page.evaluate((ms) => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('pinpoint-roam:game:'))
    const game = JSON.parse(localStorage[key])
    game.rounds.at(-1).startedAt -= ms
    localStorage[key] = JSON.stringify(game)
  }, seconds * 1000)

test.beforeEach(async ({ page }) => {
  await page.goto('/single')
})

test('the address follows the round, with one map and one Street View viewer for the whole game', async ({ page }) => {
  await startGame(page)
  await expect(page).toHaveURL(/\/play\/[A-Z2-9]{5}\/1$/)
  const code = path(page).split('/')[2]
  await guess(page)
  await button(page, 'Next round').click()
  await expect(page).toHaveURL(`/play/${code}/2`)
  await guess(page)
  await button(page, 'Next round').click()
  await expect(page).toHaveURL(`/play/${code}/3`)
  await guess(page)
  await button(page, 'See summary').click()
  await expect(button(page, 'Play again')).toBeVisible()
  expect(await page.evaluate(() => window.testMaps)).toMatchObject({ maps: 1, viewers: 1 })
  await button(page, 'Home').click()
  await onStartScreen(page)
})

test('a reload in round 2 carries on: same place, earlier score kept, clock still running', async ({ page }) => {
  await startGame(page, { minutes: '5' })
  await guess(page)
  const scored = await total(page)
  await button(page, 'Next round').click()
  await expect(page).toHaveURL(/\/2$/)
  const address = page.url()
  const place = await pano(page)
  await letTimePass(page, 100)
  await page.reload()
  await expect(page.getByText('Round 2 / 3')).toBeVisible()
  await expect(page).toHaveURL(address)
  await expect(page.getByText(`Score ${scored}`)).toBeVisible()
  expect(await pano(page)).toBe(place)
  const left = await clock(page)
  expect(left).toBeLessThanOrEqual(200)
  expect(left).toBeGreaterThan(180)
})

test('a round whose time ran out while the page was closed scores 0', async ({ page }) => {
  await startGame(page, { minutes: '1' })
  await letTimePass(page, 61)
  await page.reload()
  await expect(page.getByText('Time ran out')).toBeVisible()
  expect(await total(page)).toBe('0')
})

test("a reload on a round's result shows it again, and the game goes on", async ({ page }) => {
  await startGame(page)
  await guess(page)
  const scored = await total(page)
  await page.reload()
  expect(await total(page)).toBe(scored)
  await button(page, 'Next round').click()
  await expect(page.getByText('Round 2 / 3')).toBeVisible()
})

test("a finished game is counted and saved once, even with reloads, and isn't kept in the browser", async ({ page, counted }) => {
  await startGame(page)
  await expect.poll(async () => (await database(page)).log.filter((w) => w.path.startsWith('singlePlayer')).length).toBe(1) // its record has been started
  for (const last of [false, false, true]) {
    await expect(page.getByTestId('street-view')).toBeVisible() // the round is saved before the reload
    await page.reload()
    await expect(page.getByTestId('street-view')).toBeVisible()
    await guess(page)
    await page.reload()
    await button(page, last ? 'See summary' : 'Next round').click()
  }
  await expect(button(page, 'Play again')).toBeVisible()
  expect(await savedGames(page)).toEqual([])
  await expect.poll(() => counted.finished).toBe(1)
  expect(counted).toMatchObject({ games: 1, 'rounds-move-accuracy': 3, 'length-3': 1 })

  await expect.poll(async () => (await database(page)).log.some((w) => 'finishedAt' in w.values)).toBe(true)
  const { data, log } = await database(page)
  const [record, ...others] = Object.values(data.singlePlayer.me)
  expect(others).toEqual([])
  expect(record).toMatchObject({ name: 'Test Player', rounds: 3, played: 3 })
  expect(record.finishedAt).toBeGreaterThan(0)
  expect(log.filter((w) => 'finishedAt' in w.values)).toHaveLength(1)
  expect(log.filter((w) => 'startedAt' in w.values)).toHaveLength(1)

  await page.reload()
  await onStartScreen(page)
})

test('"Play again" starts a new game with its own code', async ({ page }) => {
  await startGame(page)
  for (let i = 0; i < 3; i++) {
    await guess(page)
    await page.getByRole('button', { name: /Next round|See summary/ }).click()
  }
  const before = path(page)
  await button(page, 'Play again').click()
  await expect(page).toHaveURL(/\/1$/)
  expect(path(page).split('/')[2]).not.toBe(before.split('/')[2])
  await expect(page.getByText('Round 1 / 3')).toBeVisible()
})

test('clicking again before the first pin has appeared moves that pin, instead of leaving a second one behind', async ({ page }) => {
  const PARIS = { lat: 48.8, lng: 2.3 }
  const guessPins = (page) => page.evaluate(() => [...(window.testMaps.pins ?? [])].filter((p) => p.map && p.title === 'Your guess').map((p) => p.position))
  await startGame(page)
  // The first pin of a visit waits for Google's marker library to download.
  await page.evaluate(() => (window.testMaps.slow = { marker: 400 }))
  await placePin(page, { lat: 40, lng: -100 })
  await page.evaluate((p) => (window.testMaps.pin = p), PARIS)
  await page.getByTestId('map').click()
  await page.waitForTimeout(1200)
  expect(await guessPins(page)).toEqual([PARIS])
  await page.evaluate(() => (window.testMaps.pin = { lat: 52.5, lng: 13.4 })) // and it still moves afterwards
  await page.getByTestId('map').click()
  await expect.poll(() => guessPins(page)).toEqual([{ lat: 52.5, lng: 13.4 }])
})

test('result and summary maps jump straight to both pins, clear of the card, with no animated zoom or pan', async ({ page }) => {
  /** Whether every pin on the map is in view above the card. */
  const pinsInView = (page) => page.evaluate(() => {
    const map = document.querySelector('[data-testid=map]').getBoundingClientRect()
    const cardTop = document.querySelector('section').getBoundingClientRect().top
    const shown = [...window.testMaps.pins].filter((p) => p.map)
    return shown.length > 1 && shown.every((p) => {
      const { x, y } = window.testMap.screen(p.position)
      return x >= 0 && x <= map.width && y >= 0 && map.top + y <= cardTop
    })
  })
  await startGame(page)
  for (const pin of [{ lat: -33, lng: 151 }, { lat: 60, lng: 25 }, { lat: 41, lng: -84 }]) {
    await page.evaluate(() => (window.testMaps.animated = []))
    await guess(page, pin)
    await expect(page.getByText(/ points · total /)).toBeVisible()
    await expect.poll(() => pinsInView(page)).toBe(true)
    expect(await page.evaluate(() => window.testMaps.animated)).toEqual([])
    await page.getByRole('button', { name: /Next round|See summary/ }).click()
  }
  await expect(button(page, 'Play again')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.testPins())).toEqual(['Round 1', 'Round 2', 'Round 3'])
  await page.waitForTimeout(200)
  expect(await page.evaluate(() => window.testMaps.animated)).toEqual([])
})

test.describe("when the next place can't be found", () => {
  const noPhotos = (page, none) => page.evaluate((none) => (window.testMaps.noPhotos = none), none)
  const sorry = (page) => page.getByText('Could not find a Street View location. Please try again.')

  test('"Try again" carries on with the same game once places can be found', async ({ page }) => {
    await startGame(page)
    await lookupsSettled(page) // round 2's place is found
    await noPhotos(page, true)
    await guess(page)
    await button(page, 'Next round').click() // round 2's place was found during round 1
    await guess(page)
    const scored = await total(page)
    await button(page, 'Next round').click()
    await expect(sorry(page)).toBeVisible()
    await button(page, 'Try again').click()
    await expect(sorry(page)).toBeVisible() // still nothing: the game is still there
    expect(await savedGames(page)).toHaveLength(1)
    await noPhotos(page, false)
    await button(page, 'Try again').click()
    await expect(page.getByText('Round 3 / 3')).toBeVisible()
    await expect(page.getByText(`Score ${scored}`)).toBeVisible()
  })

  test('"Home" asks first, and pauses the game', async ({ page }) => {
    await startGame(page)
    await lookupsSettled(page)
    await noPhotos(page, true)
    await guess(page)
    await button(page, 'Next round').click()
    await guess(page)
    await button(page, 'Next round').click()
    await expect(sorry(page)).toBeVisible()
    page.once('dialog', (d) => d.dismiss())
    await button(page, 'Home').click()
    await expect(sorry(page)).toBeVisible()
    expect(await savedGames(page)).toHaveLength(1)
    page.once('dialog', (d) => d.accept())
    await button(page, 'Home').click()
    await onStartScreen(page)
    await expect(paused(page)).toContainText('2 of 3 rounds played')
  })

  test('after "Play again", the finished game stays put and "Try again" starts the new one', async ({ page }) => {
    await startGame(page)
    for (let i = 0; i < 3; i++) {
      await guess(page)
      await lookupsSettled(page)
      if (i === 2) await noPhotos(page, true) // before the summary looks for the next game's first place
      await page.getByRole('button', { name: /Next round|See summary/ }).click()
    }
    const score = await page.getByText(/[\d,]+ \/ 15,000/).innerText()
    await button(page, 'Play again').click()
    await expect(sorry(page)).toBeVisible()
    await expect(page.getByText(score)).toBeVisible()
    await noPhotos(page, false)
    await button(page, 'Try again').click()
    await expect(page.getByText('Round 1 / 3')).toBeVisible()
  })
})

const exit = async (page) => {
  page.once('dialog', (d) => d.accept())
  await page.getByTitle('Exit game').click()
  await onStartScreen(page)
}

test('Back asks before leaving a game; leaving pauses it, and Forward carries on', async ({ page }) => {
  await startGame(page)
  const address = page.url()
  page.once('dialog', (d) => d.dismiss())
  await page.evaluate(() => history.back())
  await expect(page).toHaveURL(address)
  await expect(page.getByText('Round 1 / 3')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.evaluate(() => history.back())
  await onStartScreen(page)
  await expect(paused(page)).toContainText('Round 1 of 3')
  await page.evaluate(() => history.forward())
  await expect(page).toHaveURL(address)
  await expect(page.getByText('Round 1 / 3')).toBeVisible()
})

test('Exit stops the clock, and "Carry on" starts it again at the same place', async ({ page }) => {
  await page.clock.install()
  await startGame(page, { minutes: '5' })
  const place = await pano(page)
  await page.clock.fastForward(100_000)
  await expect.poll(() => clock(page)).toBeLessThanOrEqual(200)
  await exit(page)
  await expect(paused(page)).toContainText(/Round 1 of 3 · 0 points · 3:(20|1\d) left/)
  await page.clock.fastForward(3_600_000)
  await page.reload()
  await paused(page).getByRole('button', { name: 'Carry on' }).click()
  await expect(page.getByText('Round 1 / 3')).toBeVisible()
  expect(await pano(page)).toBe(place)
  expect(await clock(page)).toBeGreaterThan(180)
  expect(await clock(page)).toBeLessThanOrEqual(200)
})

test('a paused game waits while you play another, and can be deleted, after asking', async ({ page }) => {
  await startGame(page)
  await exit(page)
  await startGame(page, { rounds: '5' })
  await exit(page)
  await expect(paused(page).getByRole('listitem')).toHaveCount(2)
  const first = paused(page).getByRole('listitem').first()
  await expect(first).toContainText('5 rounds') // the latest first
  page.once('dialog', (d) => d.dismiss())
  await first.getByRole('button', { name: 'Delete' }).click()
  await expect(paused(page).getByRole('listitem')).toHaveCount(2)
  page.once('dialog', (d) => d.accept())
  await first.getByRole('button', { name: 'Delete' }).click()
  await expect(paused(page).getByRole('listitem')).toHaveCount(1)
  expect(await savedGames(page)).toHaveLength(1)
})

test('the Exit button on the round result pauses the game, after asking', async ({ page }) => {
  await startGame(page)
  await guess(page)
  await expect(button(page, 'Next round')).toBeVisible()
  page.once('dialog', (d) => d.dismiss())
  await page.getByTitle('Exit game').click()
  await expect(button(page, 'Next round')).toBeVisible()
  await exit(page)
  await expect(paused(page)).toContainText('1 of 3 rounds played')
  await paused(page).getByRole('button', { name: 'Carry on' }).click()
  await expect(button(page, 'Next round')).toBeVisible()
})

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 320, height: 640 } })
  test('the paused games fit', async ({ page }) => {
    await startGame(page, { minutes: '5' })
    await exit(page)
    await expect(paused(page)).toBeVisible()
    await expectFits(page)
  })
})

test.describe("an address with no saved game goes to the start screen", () => {
  for (const address of ['/play/ABCDE/2', '/play']) {
    test(address, async ({ page }) => {
      await page.goto(address)
      await onStartScreen(page)
      await expect(tab(page, 'Single player')).toHaveAttribute('aria-selected', 'true')
    })
  }
})
