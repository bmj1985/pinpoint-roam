import { expect, expectFits, test } from '../support/game.js'
import { boardCloses, dailyCode, dayIn, TRACKS } from '../../src/lib/daily.js'

// The rules in plain words: "How to play" on the start card, and each game's own on its start page.
const PLACE = { panoId: 'luke,1', lat: 10, lng: 20 }
const today = dayIn()
const HOUR = 3_600_000
const dialog = (page) => page.getByRole('dialog', { name: 'How to play' })
const basics = (page) => page.getByRole('region', { name: 'How to play' })

for (const path of ['/', '/single']) test(`the start card at ${path} has "How to play", with the basics, every kind of game and fair play`, async ({ page }) => {
  await page.goto(path)
  await page.getByRole('button', { name: 'How to play' }).click()
  await expect(dialog(page)).toBeVisible()
  await expect(dialog(page)).toContainText('place your pin where you think you are, and press Guess')
  for (const name of ['The Daily', 'Hare', 'Tortoise', 'Challenges', 'Your daily', 'Single player']) await expect(dialog(page).getByRole('term').filter({ hasText: name })).toBeVisible()
  await expect(dialog(page)).toContainText('No outside help: work each place out from what you can see.')
  await expect(dialog(page)).toContainText('No searching the web, no other maps or apps')
  await dialog(page).getByRole('button', { name: 'Close' }).click()
  await expect(dialog(page)).toBeHidden()
})

test.describe('signed out', () => {
  test.use({ as: 'signed-out' })
  test('the rules can be read before signing in', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'How to play' }).click()
    await expect(dialog(page)).toContainText('No outside help')
  })
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  test('the window fits, and scrolls inside if it has to', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'How to play' }).click()
    await expect(dialog(page)).toBeVisible()
    await expectFits(page)
    await dialog(page).getByText('Single player', { exact: true }).scrollIntoViewIfNeeded()
    await expect(dialog(page).getByText('Single player', { exact: true })).toBeInViewport()
    await expect(dialog(page).getByRole('button', { name: 'Close' })).toBeInViewport()
  })
})

test.describe("a game's start page", () => {
  const custom = {
    name: 'No move one', createdBy: 'luke', closesAt: Date.now() + 5 * HOUR,
    settings: { region: 'famous', movement: 'none', rounds: 3, timeLimit: 0, speed: false, scoring: 8 }, locations: Array(3).fill(PLACE),
  }
  const old = { ...custom, name: 'Old rules', settings: { region: 'world', movement: 'move', rounds: 3, timeLimit: 0, scoring: 5 } }
  test.use({ data: { challenges: { NMV22: custom, LDR22: old } } })

  for (const [track, lines] of [
    ['daily', ['The main game: the same five places for everyone, once a day.', '5 rounds, each somewhere in the world.', 'You have 3 minutes a round.', 'Only how close your pin is counts, not how fast you guess.']],
    ['hare', ['The quick one: a minute a round, and a faster guess scores more.', 'You have 1 minute a round.', 'After a 10-second free look, the faster you guess, the more you score.']],
    ['tortoise', ['The slow one: three long rounds, with time to explore and get close.', '3 rounds, each somewhere in the world.', 'You have 30 minutes a round.']],
  ]) test(`${TRACKS[track].name} says what it is, and that there's no outside help`, async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: `Play: ${TRACKS[track].name}` }).click()
    await expect(page).toHaveURL(`/c/${dailyCode(today, track)}`)
    for (const line of lines) await expect(basics(page)).toContainText(line)
    await expect(basics(page)).toContainText('You can move along the roads and look around.')
    await expect(basics(page)).toContainText("A round's clock keeps running if you leave")
    await expect(basics(page)).toContainText('It ends at midnight where you are.')
    await expect(basics(page)).toContainText('No outside help: work each place out from what you can see.')
    await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeInViewport({ ratio: 1 })
  })

  test('a challenge says what its own settings mean', async ({ page }) => {
    await page.goto('/c/NMV22')
    await expect(basics(page)).toContainText('Everyone plays the same places, each on their own time.')
    await expect(basics(page)).toContainText('3 rounds, each at a famous landmark.')
    await expect(basics(page)).toContainText("Look all around from one spot: you can't move.")
    await expect(basics(page)).toContainText("There's no time limit.")
    await expect(basics(page)).not.toContainText('midnight')
    await expect(basics(page)).toContainText('No hints from anyone else')
  })

  test('an older challenge still says what the wrong country costs', async ({ page }) => {
    await page.goto('/c/LDR22')
    await expect(page.getByText('The wrong country costs 200 points, and the wrong continent 300 more.')).toBeVisible()
  })

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    test('the Start button still shows without scrolling', async ({ page }) => {
      await page.goto('/')
      await page.getByRole('button', { name: 'Play: Hare' }).click()
      await expect(basics(page)).toBeVisible()
      await expectFits(page)
      await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeInViewport({ ratio: 1 })
    })
  })
})
