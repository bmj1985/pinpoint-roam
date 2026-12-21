import { answer, database, expect, expectFits, guess, pano, path, placePin, startGame, tab, test } from '../support/game.js'
import { dailyCode, dayIn, previousDay } from '../../src/lib/daily.js'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const box = (page, name) => page.getByRole('group', { name, exact: true })
const open = async (page, from = '/') => {
  await page.goto(from)
  await button(page, 'Settings').click()
  await expect(page).toHaveURL('/settings')
}

test('opens from both tabs, and goes back to the one it came from', async ({ page }) => {
  await open(page, '/single')
  await button(page, 'Back to menu').click()
  await expect(tab(page, 'Single player')).toHaveAttribute('aria-selected', 'true')
  expect(path(page)).toBe('/single')
  await page.goto('/settings')
  await button(page, 'Back to menu').click()
  expect(path(page)).toBe('/')
})

test('kilometers show everywhere, and are remembered', async ({ page }) => {
  await open(page, '/single')
  await expect(button(page, 'Miles')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Kilometers').click()
  await page.reload()
  await expect(button(page, 'Kilometers')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Back to menu').click()

  await button(page, 'How scoring works').click()
  const guide = page.getByRole('dialog')
  await expect(guide.getByRole('row', { name: 'Spot on (within about 200 meters) 5,000' })).toBeVisible()
  await expect(guide.getByRole('row', { name: '1,000 km away 3,033' })).toBeVisible()
  await expect(guide.getByText('−km ÷ 2,000').filter({ visible: true })).toBeVisible()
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
    await button(page, 'Back to menu').click()
    await expect(page.getByText(/Playing as/)).toContainText('Mary Ann K.')
    await page.goto('/c/NEW22')
    await page.getByRole('button', { name: /^(Start|Play)/ }).click()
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
  test.use({ data: { players: { me: { streak: { count: 3, best: 5, lastDay: previousDay(dayIn()) }, countries: { France: true }, badges: { 'spot-on': 1 } } } } })
  test('are summed up, with the full list a tap away', async ({ page }) => {
    await open(page)
    const mine = box(page, 'Badges and streak')
    await expect(mine).toContainText('🔥 3 days in a row · best 5')
    await expect(mine).toContainText('1 of 212 countries played')
    await expect(mine).toContainText('1 of 11 badges')
    await expect(mine.getByRole('img', { name: 'Spot on' })).toBeVisible()
    await mine.getByRole('link', { name: 'See all badges' }).click()
    await expect(page).toHaveURL('/badges')
    await button(page, 'Back').click()
    await expect(page).toHaveURL('/settings')
  })
})

test('the account: who is signed in, and Sign out', async ({ page }) => {
  await open(page)
  await expect(box(page, 'Account')).toContainText('Test Player')
  await expect(box(page, 'Account')).toContainText('test@example.com')
  await button(page, 'Sign out').click()
  await expect(button(page, 'Sign in with Google')).toBeVisible()
  await expect(box(page, 'Name on leaderboards')).toHaveCount(0)
})

test.describe('Delete my data', () => {
  const today = dayIn()
  const result = (name) => ({ name, startedAt: 1, finishedAt: 2, total: 1, rounds: [{ score: 1, distanceKm: 1 }] })
  const daily = (day) => ({ name: 'd', daily: day, closesAt: Date.now() + 1000, settings: {}, locations: [], results: { me: result('Test Player'), luke: result('Luke') } })
  test.use({
    data: {
      challenges: { [dailyCode(today)]: daily(today) },
      players: { me: { badges: { 'spot-on': 1 } }, luke: { wins: { ABCDE: true } } },
      singlePlayer: { me: { g: { name: 'Test Player' } }, luke: { g: { name: 'Luke' } } },
      soloResults: { me: { [dailyCode(today)]: { total: 1 } } },
    },
  })
  const start = async (page) => {
    await open(page)
    await button(page, 'Delete my data').click()
    await expect(page.getByRole('dialog')).toContainText('This can’t be undone')
  }

  test('removes everything saved under you, and nothing of anyone else', async ({ page }) => {
    await start(page)
    await page.evaluate(() => {
      localStorage.setItem('pinpoint-roam:best', '{"x":1}')
      localStorage.setItem('pinpoint-roam:settings', '{"units":"km"}')
    })
    await button(page, 'Delete everything').click()
    await expect(page.getByRole('status')).toHaveText('Your data has been deleted.')
    await expect(button(page, 'Sign in with Google')).toBeVisible()
    const { data } = await database(page)
    for (const list of ['players', 'singlePlayer', 'soloResults', 'myChallenges']) expect(data[list]?.me).toBeUndefined()
    for (const [code, c] of Object.entries(data.challenges)) expect(c.results?.me, code).toBeUndefined()
    expect(data.challenges.DNE22.results.luke).toBeTruthy()
    expect(data.challenges[dailyCode(today)].results.luke).toBeTruthy()
    expect(data.players.luke).toBeTruthy()
    expect(data.singlePlayer.luke).toBeTruthy()
    expect(await page.evaluate(() => sessionStorage.getItem('test:account-deleted'))).toBe('yes')
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['pinpoint-roam:settings'])
  })
  test('nothing goes if you cancel, or close Google’s window', async ({ page }) => {
    await start(page)
    await button(page, 'Cancel').click()
    await expect(page.getByRole('dialog')).toBeHidden()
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
    for (const text of [/Google name, photo and account ID/, /Scores, guesses/, /Phone or a larger screen/, /email address/])
      await expect(page.getByRole('listitem').filter({ hasText: text }).first()).toBeVisible()
    await expect(button(page, 'Delete my data')).toHaveCount(0)
  })
  test('units and motion still work', async ({ page }) => {
    await open(page, '/single')
    await expect(button(page, 'Sign in with Google')).toBeVisible()
    await button(page, 'Kilometers').click()
    await page.getByRole('checkbox', { name: 'Reduce motion' }).check()
    await page.reload()
    await expect(button(page, 'Kilometers')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByRole('checkbox', { name: 'Reduce motion' })).toBeChecked()
  })
})

test.describe('Reduce motion', () => {
  const zoom = (page) => page.evaluate(() => window.testMap.getZoom())
  const google = (page) => page.evaluate(() => [window.testMap.zoomControl, window.testMap.disableDoubleClickZoom])
  const cover = (page) => page.getByTestId('step-cover')
  const step = (page) => page.evaluate(() => window.testViewer.setPano('41,-83'))

  test('off: Google’s own zoom buttons, and steps as Google draws them', async ({ page }) => {
    await page.goto('/single')
    await startGame(page)
    await step(page)
    await expect(cover(page)).toHaveCount(0)
    await page.getByTitle('Click to enlarge the map').click()
    expect(await google(page)).toEqual([true, false])
    await expect(button(page, 'Zoom the map in')).toBeHidden()
  })

  test('on: the map zooms in jumps, by button and by wheel', async ({ page }) => {
    await open(page, '/single')
    await page.getByRole('checkbox', { name: 'Reduce motion' }).check()
    await button(page, 'Back to menu').click()
    await startGame(page)
    await placePin(page, { lat: 40, lng: -83 })
    expect(await google(page)).toEqual([false, true])
    const before = Math.round(await zoom(page))
    await button(page, 'Zoom the map in').click()
    expect(await zoom(page)).toBe(before + 1)
    await button(page, 'Zoom the map out').click()
    expect(await zoom(page)).toBe(before)
    await page.getByTestId('map').hover()
    await page.mouse.wheel(0, -120)
    await expect.poll(() => zoom(page)).toBe(before + 1)
    expect(await page.evaluate(() => window.testMaps.animated ?? [])).toEqual([])
  })

  test('on: a step in Street View is covered while Google glides, then shown', async ({ page }) => {
    await open(page, '/single')
    await page.getByRole('checkbox', { name: 'Reduce motion' }).check()
    await button(page, 'Back to menu').click()
    await startGame(page)
    await expect(cover(page)).toHaveCount(0)
    await step(page)
    await expect(cover(page)).toHaveCount(1)
    await expect(cover(page)).toHaveCount(0)
    expect(await pano(page)).toBe('41,-83')
  })

  test.describe('on a device set to reduce motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })
    test('starts switched on', async ({ page }) => {
      await page.goto('/settings')
      await expect(page.getByRole('checkbox', { name: 'Reduce motion' })).toBeChecked()
    })
  })
})

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test.describe(`a ${viewport.width}px phone`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })
    test('the page fits', async ({ page }) => {
      await open(page)
      await expect(button(page, 'Sign out')).toBeVisible()
      await expectFits(page)
    })
  })
}
