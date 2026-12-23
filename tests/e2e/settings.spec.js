import { answer, database, expect, expectFits, guess, path, startGame, tab, test, useTallFont } from '../support/game.js'
import { dailyCode, dayIn, dayStarts, nextDay, previousDay } from '../../src/lib/daily.js'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const box = (page, name) => page.getByRole('group', { name, exact: true })
const open = async (page, from = '/') => {
  await page.goto(from)
  await button(page, 'Settings').click()
  await expect(page).toHaveURL('/settings')
  await expect(settings(page)).toBeVisible()
}
const settings = (page) => page.getByRole('dialog', { name: 'Settings' })
const shut = async (page) => {
  await button(settings(page), 'Close').click()
  await expect(settings(page)).toHaveCount(0)
}

test('the gear is big enough to tap, and level with the "i"', async ({ page }) => {
  await page.goto('/')
  await expect(button(page, 'Settings')).toBeVisible()
  // Measured in one go: the card moves when the sign-in arrives, which could fall between two measurements.
  const [gear, info] = await page.evaluate(() =>
    ['Settings', 'How scoring works'].map((name) => document.querySelector(`button[aria-label="${name}"]`).getBoundingClientRect().toJSON()))
  expect(Math.min(gear.width, gear.height)).toBeGreaterThanOrEqual(44)
  expect(gear.y + gear.height / 2).toBeCloseTo(info.y + info.height / 2, 0)
})

for (const [address, name] of [['/', 'Challenge'], ['/single', 'Single player']])
  test(`opens over the ${name} tab, and every way of closing goes back to it`, async ({ page }) => {
    const ways = {
      'the ✕': () => shut(page),
      Escape: () => page.keyboard.press('Escape'),
      'a click outside': () => page.mouse.click(5, 5),
      Back: () => page.goBack(),
    }
    await page.goto(address)
    const steps = await page.evaluate(() => history.length)
    for (const [way, close] of Object.entries(ways)) {
      await test.step(way, async () => {
        await button(page, 'Settings').click()
        await expect(settings(page)).toBeVisible()
        await expect(page).toHaveURL('/settings')
        await expect(page.getByRole('tab', { name, includeHidden: true })).toHaveAttribute('aria-selected', 'true')
        await close()
        await expect(settings(page)).toHaveCount(0)
        await expect(page).toHaveURL(address)
        await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true')
        expect(await page.evaluate(() => history.length)).toBe(steps + 1)
      })
    }
  })

test('what was chosen on the start card is still there after closing', async ({ page }) => {
  await page.goto('/single')
  await page.getByLabel('Rounds').selectOption('10')
  await button(page, 'Settings').click()
  await shut(page)
  await expect(page.getByLabel('Rounds')).toHaveValue('10')
})

test('the /settings link opens it over the start screen, and closing stays in the game', async ({ page }) => {
  await page.goto('/settings')
  await expect(settings(page)).toBeVisible()
  await shut(page)
  await expect(page).toHaveURL('/')
  await expect(tab(page, 'Challenge')).toHaveAttribute('aria-selected', 'true')
})

test('dragging from a name to outside the window keeps it open', async ({ page }) => {
  await open(page)
  const at = await page.getByLabel('First name').boundingBox()
  await page.mouse.move(at.x + 20, at.y + at.height / 2)
  await page.mouse.down()
  await page.mouse.move(5, 5)
  await page.mouse.up()
  await expect(settings(page)).toBeVisible()
  await expect(page).toHaveURL('/settings')
})

test('kilometers show everywhere, and are remembered', async ({ page }) => {
  await open(page, '/single')
  await expect(button(page, 'Miles')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Kilometers').click()
  await page.reload()
  await expect(button(page, 'Kilometers')).toHaveAttribute('aria-pressed', 'true')
  await shut(page)

  await button(page, 'How scoring works').click()
  const guide = page.getByRole('dialog')
  await expect(guide.getByText('within about 200 meters').filter({ visible: true })).toBeVisible()
  await expect(guide.getByRole('status').filter({ visible: true })).toHaveText('3,033') // 1,000 km
  await expect(guide.getByText('= 2,000 × √(5 ÷ minutes)').filter({ visible: true })).toBeVisible()
  await expect(guide).not.toContainText(/\bmiles?\b|\bfeet\b/)
  await page.keyboard.press('Escape')

  await startGame(page)
  await guess(page, await answer(page))
  await expect(page.getByText('0 m away')).toBeVisible()
  await page.goto('/c/DNE22')
  await expect(page.getByRole('row', { name: /Luke/ }).first()).toBeVisible()
  await page.getByRole('button', { name: 'R1', exact: true }).or(page.getByRole('tab', { name: 'R1' })).first().click()
  await expect(page.getByText('140 km').first()).toBeVisible()
  await page.goto('/badges')
  await expect(page.getByRole('listitem').filter({ hasText: 'Spot on' })).toContainText('Guess within 200 meters')
})

test.describe('your name', () => {
  test('can be changed, shows how it will look, and goes on the next challenge', async ({ page }) => {
    await open(page)
    const name = box(page, 'Name on leaderboards')
    await expect(name.getByLabel('First name')).toHaveValue('Test')
    await expect(name.getByLabel('Last initial')).toHaveValue('P')
    await expect(button(page, 'Save name')).toBeDisabled()
    await name.getByLabel('First name').fill('Mary Ann')
    await name.getByLabel('Last initial').fill('k')
    await expect(name.getByText('Shows as Mary Ann K.')).toBeVisible()
    await button(page, 'Save name').click()
    await expect(name.getByRole('status')).toHaveText('Saved')
    await shut(page)
    await expect(page.getByText(/Playing as/)).toContainText('Mary Ann K.')
    await page.goto('/c/NEW22')
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    await expect.poll(async () => (await database(page)).data.challenges.NEW22.results?.me?.name).toBe('Mary Ann K.')
  })
  test('can go back to the Google name', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('test:name', sessionStorage.getItem('test:name') ?? 'Zed Z.'))
    await open(page)
    await button(page, 'Use my Google name').click()
    await expect(page.getByLabel('First name')).toHaveValue('Test')
    await expect(page.getByText('Shows as Test P.')).toBeVisible()
    await expect(button(page, 'Use my Google name')).toHaveCount(0)
  })
  test('says what is wrong, or that saving failed', async ({ page }) => {
    await open(page)
    await page.getByLabel('First name').fill('')
    await expect(page.getByText('Enter a first name.')).toBeVisible()
    await expect(button(page, 'Save name')).toBeDisabled()
    await page.evaluate(() => sessionStorage.setItem('test:refuse-name', 'yes'))
    await page.getByLabel('First name').fill('Bob')
    await button(page, 'Save name').click()
    await expect(page.getByRole('alert')).toContainText("couldn't be saved")
  })
})

test.describe('badges and streak', () => {
  test.use({ data: { players: { me: { streak: { count: 3, best: 5, lastDay: previousDay(dayIn()) }, countries: { France: true }, badges: { 'spot-on': 1, 'right-bronze': 1, 'right-silver': 1 } } } } })
  test('are summed up, with the full list a tap away', async ({ page }) => {
    await open(page)
    const mine = box(page, 'Badges and streak')
    await expect(mine).toContainText('🔥 3 days in a row · best 5')
    await expect(mine).toContainText('1 of 212 countries guessed right')
    await expect(mine).toContainText('2 of 11 badges')
    await expect(mine.getByRole('img', { name: 'Right guesses: Silver' })).toBeVisible()
    await expect(mine.getByRole('img')).toHaveCount(2)
    await expect(mine.getByRole('img', { name: 'Spot on' })).toBeVisible()
    await mine.getByRole('link', { name: 'See all badges' }).click()
    await expect(page).toHaveURL('/badges')
    await button(page, 'Back').click()
    await expect(page).toHaveURL('/settings')
    await expect(settings(page)).toBeVisible()
  })
})

test('the account: who is signed in, and Sign out', async ({ page }) => {
  await open(page)
  await expect(box(page, 'Account')).toContainText('Test Player')
  await expect(box(page, 'Account')).toContainText('test@example.com')
  await button(settings(page), 'Sign out').click()
  await expect(button(settings(page), 'Sign in with Google')).toBeVisible()
  await expect(box(page, 'Name on leaderboards')).toHaveCount(0)
})

test.describe('Delete my data', () => {
  const today = dayIn()
  const result = (name) => ({ name, startedAt: 1, finishedAt: 2, total: 1, rounds: [{ score: 1, distanceKm: 1 }] })
  const daily = (day) => ({ name: 'd', daily: day, closesAt: Date.now() + 1000, settings: {}, locations: [], results: { me: result('Test Player'), luke: result('Luke') } })
  test.use({
    data: {
      challenges: {
        [dailyCode(today)]: daily(today),
        MADE2: { name: 'Mine', createdBy: 'me', creatorName: 'Test Player', closesAt: Date.now() + 1000, settings: {}, locations: [], results: { luke: result('Luke') } },
        THRS2: { name: 'Theirs', createdBy: 'luke', creatorName: 'Luke', closesAt: Date.now() + 1000, settings: {}, locations: [], results: { me: result('Test Player') } },
      },
      players: { me: { badges: { 'spot-on': 1 } }, luke: { wins: { ABCDE: true } } },
      singlePlayer: { me: { g: { name: 'Test Player' } }, luke: { g: { name: 'Luke' } } },
      soloResults: { me: { [dailyCode(today)]: { total: 1 } } },
      pageViews: { '2026-12-21': { me: { a: { path: '/' } }, luke: { b: { path: '/' } } } },
      checks: { [dailyCode(today)]: { me: { 0: { startedAt: 1 } }, luke: { 0: { startedAt: 1 } } } },
    },
  })
  const start = async (page) => {
    await open(page)
    await button(page, 'Delete my data').click()
    await expect(page.getByRole('dialog', { name: 'Delete my data' })).toContainText('You can still play afterwards')
  }

  test('removes everything saved under you, and nothing of anyone else', async ({ page }) => {
    await start(page)
    await page.evaluate(() => {
      localStorage.setItem('pinpoint-roam:best', '{"x":1}')
      localStorage.setItem('pinpoint-roam:settings', '{"units":"km"}')
    })
    await button(page, 'Delete everything').click()
    await expect(page.getByRole('status')).toHaveText('Your data has been deleted. Sign back in any time to start again as a new player.')
    await expect(button(settings(page), 'Sign in with Google')).toBeVisible()
    const { data } = await database(page)
    for (const list of ['players', 'singlePlayer', 'soloResults', 'myChallenges']) expect(data[list]?.me).toBeUndefined()
    for (const [code, c] of Object.entries(data.challenges)) expect(c.results?.me, code).toBeUndefined()
    expect(data.challenges.DNE22.results.luke).toBeTruthy()
    expect(data.challenges.MADE2.results.luke).toBeTruthy()
    expect(data.challenges.MADE2.creatorName).toBeUndefined()
    expect(data.challenges.THRS2.creatorName).toBe('Luke')
    expect(data.challenges[dailyCode(today)].results.luke).toBeTruthy()
    for (const c of Object.values(data.checks)) expect(c.me).toBeUndefined()
    expect(data.checks[dailyCode(today)].luke).toBeTruthy()
    for (const [day, views] of Object.entries(data.pageViews)) expect(views.me, day).toBeUndefined()
    expect(data.pageViews['2026-12-21'].luke).toBeTruthy()
    expect(data.players.luke).toBeTruthy()
    expect(data.singlePlayer.luke).toBeTruthy()
    expect(await page.evaluate(() => sessionStorage.getItem('test:account-deleted'))).toBe('yes')
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['pinpoint-roam:settings'])
  })
  test('nothing goes if you cancel, or close Google’s window', async ({ page }) => {
    await start(page)
    await button(page, 'Cancel').click()
    await expect(page.getByRole('dialog', { name: 'Delete my data' })).toBeHidden()
    await expect(settings(page)).toBeVisible()
    await page.evaluate(() => sessionStorage.setItem('test:close-popup', 'yes'))
    await button(page, 'Delete my data').click()
    await button(page, 'Delete everything').click()
    await expect(button(page, 'Delete everything')).toBeEnabled()
    const { data } = await database(page)
    expect(data.players.me).toBeTruthy()
    expect(data.challenges.DNE22.results.me).toBeTruthy()
  })
  test('says so if it fails, and keeps you signed in', async ({ page }) => {
    await start(page)
    await page.evaluate(() => sessionStorage.setItem('test:refuse-writes', 'yes'))
    await button(page, 'Delete everything').click()
    await expect(page.getByRole('alert')).toContainText("Your data couldn't be deleted")
    expect(await page.evaluate(() => sessionStorage.getItem('test:account-deleted'))).toBeNull()
  })
})

test.describe('signed out', () => {
  test.use({ as: 'signed-out' })
  test('the privacy note is there for anyone to read', async ({ page }) => {
    await page.goto('/settings')
    await page.getByText('What we store', { exact: true }).click()
    for (const text of [/Google name, Google profile photo and account ID/, /Scores, guesses/, /Phone or a larger screen/, /Round times and time away/, /Which pages of the game you open/, /email address/])
      await expect(page.getByRole('listitem').filter({ hasText: text }).first()).toBeVisible()
    await expect(page.getByRole('listitem').filter({ hasText: 'Round times and time away' })).toContainText('Used to keep games fair and to fix problems')
    await expect(page.getByRole('listitem').filter({ hasText: 'Single player games' })).toContainText("only you and whoever runs the game see your daily's results")
    await expect(page.locator('details')).not.toContainText(/cheat/i)
    await expect(button(page, 'Delete my data')).toHaveCount(0)
  })
  test('units still work', async ({ page }) => {
    await open(page, '/single')
    await expect(button(settings(page), 'Sign in with Google')).toBeVisible()
    await button(page, 'Kilometers').click()
    await page.reload()
    await expect(button(page, 'Kilometers')).toHaveAttribute('aria-pressed', 'true')
  })
})

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test.describe(`a ${viewport.width}px phone`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })
    test('the window fits', async ({ page }) => {
      await open(page)
      await expect(button(settings(page), 'Sign out')).toBeVisible()
      await expectFits(page)
      const at = await settings(page).boundingBox()
      expect(at.x).toBeGreaterThanOrEqual(0)
      expect(at.x + at.width).toBeLessThanOrEqual(viewport.width)
      expect(at.y).toBeGreaterThanOrEqual(0)
      expect(at.y + at.height).toBeLessThanOrEqual(viewport.height)
      expect(await settings(page).evaluate((d) => [...d.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').length)).toBe(0)
      await button(page, 'Delete my data').scrollIntoViewIfNeeded()
      await expect(button(settings(page), 'Close')).toBeInViewport()
    })
  })
}

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1280, height: 720 } })
  for (const address of ['/', '/single'])
    test(`inside the start card on ${address}, in two columns, all showing without scrolling`, async ({ page }) => {
      await open(page, address)
      await expect(box(page, 'Name on leaderboards')).toBeVisible()
      const card = await page.locator('main > div').boundingBox()
      const at = await settings(page).boundingBox()
      expect(at.width).toBeLessThan(card.width)
      expect(at.width).toBeGreaterThan(card.width * 0.7)
      const [name, badges] = [await box(page, 'Name on leaderboards').boundingBox(), await box(page, 'Badges and streak').boundingBox()]
      expect(name.x + name.width).toBeLessThan(badges.x)
      await expect(button(page, 'Delete my data')).toBeInViewport({ ratio: 1 })
      expect(await settings(page).evaluate((d) => [...d.querySelectorAll('*')].filter((e) => getComputedStyle(e).overflowY === 'auto' && e.scrollHeight > e.clientHeight + 1).length)).toBe(0)
    })
  for (const address of ['/', '/single'])
    test(`How scoring works matches it on ${address}, with both choices showing without scrolling`, async ({ page }) => {
      await page.goto(address)
      await expect(page.locator('main > div')).toHaveCSS('width', '1240px')
      await button(page, 'How scoring works').click()
      const guide = page.getByRole('dialog', { name: 'How scoring works' })
      expect((await guide.boundingBox()).width).toBe(900)
      for (const choice of ['Accuracy only', 'Speed counts']) {
        await button(guide, choice).click()
        const heading = (name) => guide.getByRole('heading', { name }).filter({ visible: true }).boundingBox()
        expect((await heading(/Distance/)).x + 400).toBeLessThan((await heading(/The formula/)).x)
        await expect(guide.getByText('Borders:').filter({ visible: true })).toBeInViewport({ ratio: 1 })
      }
    })
  test.describe('signed out', () => {
    test.use({ as: 'signed-out' })
    test('one column, no wider than the start card, as there is less to show', async ({ page }) => {
      await open(page)
      const card = await page.locator('main > div').boundingBox()
      const at = await settings(page).boundingBox()
      expect(at.width).toBeLessThan(card.width)
      expect(at.width).toBeGreaterThan(card.width * 0.85)
      await shut(page)
      await button(page, 'How scoring works').click()
      expect((await page.getByRole('dialog').boundingBox()).width).toBe(at.width)
    })
  })
})

/** The start card at its shortest, with no challenges in it: the windows over it stay inside it on every side. */
test.describe('with a short start card', () => {
  const badges = Object.fromEntries(['first-win', 'spot-on', 'perfect', 'streak-7', 'streak-30', 'right-bronze', 'countries-bronze', 'wins-bronze', 'close-100-bronze', 'close-10-bronze', 'close-1-bronze'].map((id) => [id, 1])) // all 11
  test.use({ viewport: { width: 1440, height: 790 }, data: { challenges: {}, myChallenges: {}, players: { me: { badges, streak: { count: 3, best: 5, lastDay: previousDay(dayIn()) } } } } })
  for (const address of ['/', '/single'])
    for (const [name, font] of [['How scoring works'], ['Settings'], ['How scoring works', 'tall'], ['Settings', 'tall']])
      test(`${name} stays inside it on ${address}${font ? ', in a taller font, as on Windows' : ''}`, async ({ page }) => {
        if (font) await useTallFont(page)
        await page.goto(address)
        await expect(page.getByText(address === '/' ? /Playing as/ : 'Your daily').first()).toBeVisible()
        await button(page, name).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        // Polled, as the card grows while it loads.
        await expect.poll(() => page.evaluate(() => {
          const [card, at] = ['main > div', 'dialog[open]'].map((s) => document.querySelector(s).getBoundingClientRect())
          return Math.min(at.top - card.top, card.bottom - at.bottom, at.left - card.left, card.right - at.right)
        })).toBeGreaterThanOrEqual(12)
      })
})

test.describe('Your daily', () => {
  const today = dayIn()
  const soloDaily = Object.fromEntries([[dailyCode(today), { createdBy: 'luke', opensAt: dayStarts(today), locations: Array(5).fill({ panoId: '40,-83', lat: 40, lng: -83 }), ready: true }], [dailyCode(nextDay(today)), { ready: true }]])
  const played = (day, total) => ({ [dailyCode(day)]: { day, startedAt: 1, finishedAt: 2, total, rounds: Array(5).fill({ lat: 41, lng: -84, distanceKm: 140, score: total / 5 }) } })
  const mine = (page) => box(settings(page), 'Your daily')
  const card = (page) => page.getByRole('main').getByRole('group', { name: 'Your daily' })
  test.use({ data: { soloDaily, soloResults: { me: played(previousDay(today), 10000) } } })

  test('time and scoring can be changed, and the daily is played by them', async ({ page }) => {
    await open(page, '/single')
    await expect(mine(page)).toContainText('5 min per round · accuracy only')
    await mine(page).getByText('Change', { exact: true }).click()
    await expect(button(mine(page), 'Save')).toBeDisabled()
    await button(mine(page), '2 min').click()
    await mine(page).getByLabel('Scoring').selectOption({ label: 'Speed counts' })
    await button(mine(page), 'Save').click()
    await expect(mine(page).getByRole('status')).toHaveText('Saved')
    await expect(mine(page)).toContainText('2 min per round · speed counts')
    expect((await database(page)).data.players.me.daily).toEqual({ timeLimit: 120, speed: true })
    await shut(page)
    await expect(card(page)).toContainText('World · Move around · 5 rounds · 2 min per round · speed counts')
    await expect(card(page)).not.toContainText('Your average is')
    await expect(card(page)).toContainText('🔥 1')
    await expect(card(page)).toContainText('Average and best are for 2 min per round · speed counts')
    await card(page).getByRole('button', { name: 'Play your daily' }).click()
    await expect(page.getByText('Round 1 / 5')).toBeVisible()
    await expect.poll(async () => (await database(page)).data.soloResults.me[dailyCode(today)]).toMatchObject({ timeLimit: 120, speed: true })
  })
  test('no limit has no scoring choice', async ({ page }) => {
    await open(page)
    await mine(page).getByText('Change', { exact: true }).click()
    await mine(page).getByLabel('Scoring').selectOption({ label: 'Speed counts' })
    await mine(page).getByLabel('No limit').check()
    await expect(mine(page).getByLabel('Scoring')).toHaveCount(0)
    await button(mine(page), 'Save').click()
    await expect(mine(page)).toContainText('no time limit · accuracy only')
    expect((await database(page)).data.players.me.daily).toEqual({ timeLimit: 0, speed: false })
  })
  test('says if it could not be saved', async ({ page }) => {
    await open(page)
    await mine(page).getByText('Change', { exact: true }).click()
    await button(mine(page), '1 min').click()
    await page.evaluate(() => sessionStorage.setItem('test:refuse-writes', 'yes'))
    await button(mine(page), 'Save').click()
    await expect(mine(page).getByRole('alert')).toContainText("couldn't be saved")
  })
  test.describe("once today's is started", () => {
    test.use({ data: { soloDaily, soloResults: { me: { [dailyCode(today)]: { day: today, startedAt: 1, total: 0, roundStartedAt: 1 } } } } })
    test("a change waits for tomorrow's", async ({ page }) => {
      await open(page, '/single')
      await mine(page).getByText('Change', { exact: true }).click()
      await expect(mine(page)).toContainText("You've started today's, so a change applies from tomorrow.")
      await button(mine(page), '2 min').click()
      await button(mine(page), 'Save').click()
      await expect(mine(page).getByRole('status')).toHaveText('Saved')
      await shut(page)
      await expect(card(page)).toContainText('5 min per round')
    })
  })
  test.describe('signed out', () => {
    test.use({ as: 'signed-out' })
    test('there is nothing to change', async ({ page }) => {
      await open(page)
      await expect(mine(page)).toHaveCount(0)
    })
  })
})
