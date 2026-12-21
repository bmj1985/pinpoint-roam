import { answer, database, expect, expectFits, guess, tab, test } from '../support/game.js'

const HOUR = 3_600_000
const button = (page, name) => page.getByRole('button', { name, exact: true })
const place = { panoId: '40,-83', lat: 40, lng: -83 }
const settings = { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 7 }

/** What was saved, as "from > path", in order. */
const views = async (page) =>
  Object.values((await database(page)).data.pageViews ?? {}).flatMap((day) => Object.values(day.me ?? {})).sort((a, b) => a.at - b.at)
const steps = async (page) => (await views(page)).map((v) => `${v.from} > ${v.path}`)
const expectSteps = (page, list) => expect.poll(() => steps(page)).toEqual(list)

test.describe('a player', () => {
  test.use({ data: { challenges: { LKE22: { name: "Luke's", createdBy: 'luke', closesAt: Date.now() + HOUR, settings, locations: [place] } } } })

  test('each page they open is saved once, with where they came from', async ({ page }) => {
    await page.goto('/?utm=x')
    await expectSteps(page, ['entry > /'])
    await tab(page, 'Single player').click()
    await expectSteps(page, ['entry > /', '/ > /single'])
    await tab(page, 'Challenge').click()
    await expectSteps(page, ['entry > /', '/ > /single', '/single > /'])
    const [first] = await views(page)
    expect(Object.keys(first).sort()).toEqual(['at', 'device', 'from', 'path'])
    expect(first.device).toBe('wide')
  })

  test('finishing a challenge they were invited to, then going home', async ({ page }) => {
    await page.goto('/c/LKE22')
    await expectSteps(page, ['entry > /c/:code'])
    await button(page, 'Start').click()
    await guess(page, await answer(page))
    await button(page, 'See the leaderboard').click()
    await expect(page.getByText('Leaderboard', { exact: true })).toBeVisible()
    await button(page, 'Home').click()
    await expectSteps(page, ['entry > /c/:code', '/c/:code > /c/:code/play', '/c/:code/play > /c/:code/leaderboard', '/c/:code/leaderboard > /'])
    expect((await views(page)).map((v) => v.invited)).toEqual([true, true, true, undefined])
    expect(JSON.stringify((await database(page)).data.pageViews)).not.toContain('LKE22')
  })

  test("finishing one, then home from the daily's card, and on to the daily", async ({ page }) => {
    await page.goto('/c/LKE22')
    await button(page, 'Start').click()
    await guess(page, await answer(page))
    await button(page, 'See the leaderboard').click()
    await button(page, 'Go Home to play').click()
    await button(page, "Play today's daily").click()
    await expect(button(page, 'Start')).toBeVisible()
    await expectSteps(page, ['entry > /c/:code', '/c/:code > /c/:code/play', '/c/:code/play > /c/:code/leaderboard', '/c/:code/leaderboard > /', '/ > /daily'])
    expect((await views(page)).map((v) => v.card)).toEqual([undefined, undefined, undefined, true, undefined]) // apart from an ordinary tap on Home
  })

  test('one they created themselves is not an invitation', async ({ page }) => {
    await page.goto('/c/NEW22')
    await expectSteps(page, ['entry > /c/:code'])
    expect((await views(page))[0].invited).toBeUndefined()
  })

  test('the game carries on if saving is refused, and stops asking', async ({ page }) => {
    await page.addInitScript(() => sessionStorage.setItem('test:refuse-pages', 'yes'))
    await page.goto('/')
    await tab(page, 'Single player').click()
    await expect(page).toHaveURL('/single')
    await expect(button(page, 'Start game')).toBeVisible()
    expect(await steps(page)).toEqual([])
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } })
    test('is saved as a phone', async ({ page }) => {
      await page.goto('/single')
      await expectSteps(page, ['entry > /single'])
      expect((await views(page))[0].device).toBe('phone')
    })
  })
})

test.describe('signed out', () => {
  test.use({ as: 'signed-out' })
  test('nothing is saved until they sign in', async ({ page }) => {
    await page.goto('/')
    await tab(page, 'Single player').click()
    await expect(page).toHaveURL('/single')
    await page.waitForTimeout(300)
    expect(await steps(page)).toEqual([])
    await page.getByRole('button', { name: /Sign in with Google/ }).first().click()
    await expectSteps(page, ['entry > /single'])
  })
})

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now())
/** Counted back from the date, not the clock, so a clock change on the way can't skip a day. */
const day = (ago) => new Date(Date.parse(today) - ago * 86_400_000).toISOString().slice(0, 10)
const view = (path, from, at, extra) => ({ path, from, at, device: 'phone', ...extra })
const invited = { invited: true }
const finished = (at, then) => ({
  a: view('/c/:code', 'entry', at, invited), b: view('/c/:code/play', '/c/:code', at + 1, invited), c: view('/c/:code/leaderboard', '/c/:code/play', at + 2, invited),
  ...(then && { d: view(then, '/c/:code/leaderboard', at + 3) }),
})
const NOW = Date.now()

test.describe('the owner', () => {
  test.use({ as: 'admin', data: { pageViews: {
    [day(1)]: { ana: finished(NOW - 86_400_000, '/'), bo: finished(NOW - 86_400_000, '/single'), cy: finished(NOW - 86_400_000) },
    [day(20)]: { di: finished(NOW - 20 * 86_400_000, '/') },
  } } })
  const section = (page) => page.locator('section', { has: page.getByRole('heading', { name: 'Where players go', level: 2 }) })
  const bar = (page, name) => section(page).getByRole('listitem').filter({ hasText: name })

  test('sees 7 days of pages and what follows a challenge, or 30', async ({ page }) => {
    await page.goto('/admin')
    const home = section(page).getByRole('row', { name: /^Home/ })
    await expect(home).toHaveText(/1\s*1$/)
    await expect(section(page).getByText('Challenges they were invited to (3)')).toBeVisible()
    await expect(bar(page, 'Closed the game')).toContainText('1')
    await expect(section(page)).not.toContainText(/\bana\b/)
    await section(page).getByRole('button', { name: '30 days' }).click()
    await expect(home).toHaveText(/2\s*2$/)
    await expect(section(page).getByText('Challenges they were invited to (4)')).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await expectFits(page)
  })
  test.describe('visits older than 90 days', () => {
    const old = { ana: { a: view('/', 'entry', 1) } }
    test.use({ data: { pageViews: { '2025-12-31': old, [day(90)]: old, [day(89)]: old, [day(0)]: old } } })
    const days = async (page) => Object.keys((await database(page)).data.pageViews).sort()
    test('are removed when the admin page opens, and the last 90 days stay', async ({ page }) => {
      await page.goto('/admin')
      await expect(section(page).getByText('Visits older than 90 days are removed.')).toBeVisible()
      await expect.poll(() => days(page)).toEqual([day(89), day(0)])
    })
    test('the page still works if that fails', async ({ page }) => {
      await page.addInitScript(() => sessionStorage.setItem('test:refuse-writes', 'yes'))
      await page.goto('/admin')
      await expect(section(page).getByRole('row', { name: /^Home/ })).toHaveText(/1\s*1$/)
      expect(await days(page)).toHaveLength(4)
    })
    test.describe('with another account', () => {
      test.use({ as: 'player' })
      test('nothing is removed', async ({ page }) => {
        await page.goto('/admin')
        await expect(page.getByText("This Google account can't see the stats.")).toBeVisible()
        await page.waitForTimeout(200)
        expect(await days(page)).toHaveLength(4)
      })
    })
  })
  test('is not counted', async ({ page }) => {
    await page.goto('/')
    await tab(page, 'Single player').click()
    await expect(page).toHaveURL('/single')
    await page.waitForTimeout(200)
    expect(await steps(page)).toEqual([])
  })
})
