import { database, expect, expectFits, newChallenge, openNewChallenge, path, setMinutes, tab, test } from '../support/game.js'

const leaderboard = (page) => page.getByText('Leaderboard', { exact: true })
const onChallengeTab = async (page) => {
  await expect(page).toHaveURL('/')
  await expect(tab(page, 'Challenge')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Your open challenges')).toBeVisible()
}

test('the game opens on Challenge, with Single player on the right-hand tab', async ({ page }) => {
  await page.goto('/')
  await onChallengeTab(page)
  await expect(page.getByRole('tab')).toHaveText(['Challenge', 'Single player'])
})

test('the tabs change the address, without adding steps for the Back button', async ({ page }) => {
  await page.goto('/')
  const steps = await page.evaluate(() => history.length)
  await tab(page, 'Single player').click()
  await expect(page).toHaveURL('/single')
  await expect(tab(page, 'Single player')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible()
  await tab(page, 'Challenge').click()
  await onChallengeTab(page)
  expect(await page.evaluate(() => history.length)).toBe(steps)
})

test('"Playing as" shows your first name and last initial', async ({ page }) => {
  await page.goto('/')
  // "T" is the stand-in for a photo.
  await expect(page.locator('span', { hasText: 'Playing as' }).first()).toHaveText(/^\s*Playing as\s*T\s*Test P\.$/)
})

test('"Home" on a leaderboard returns to the Challenge tab', async ({ page }) => {
  await page.goto('/challenge')
  await page.getByRole('button', { name: 'See scores: Finished one' }).click()
  await expect(leaderboard(page)).toBeVisible()
  await expect(page).toHaveURL('/c/DNE22')
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await onChallengeTab(page)
})

test("the browser's Back and Forward buttons move between the Challenge tab and a leaderboard", async ({ page }) => {
  await page.goto('/challenge')
  await page.getByRole('button', { name: 'See scores: Finished one' }).click()
  await expect(leaderboard(page)).toBeVisible()
  await page.goBack()
  await onChallengeTab(page)
  await page.goForward()
  await expect(leaderboard(page)).toBeVisible()
})

test.describe('opening an address directly', () => {
  test('/single shows single player, and an old /challenge link the Challenge tab', async ({ page }) => {
    await page.goto('/single')
    await expect(tab(page, 'Single player')).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('button', { name: 'Start game' })).toBeVisible()
    await page.goto('/challenge')
    await onChallengeTab(page)
  })
  test('a shared link opens the challenge, and "Home" goes to the Challenge tab', async ({ page }) => {
    await page.goto('/c/DNE22')
    await expect(leaderboard(page)).toBeVisible()
    await page.getByRole('button', { name: 'Home', exact: true }).click()
    await onChallengeTab(page)
  })
  test('Badges on a challenge you haven\'t started opens your badges, and Back returns to the challenge', async ({ page }) => {
    const title = page.getByRole('heading', { name: 'New one' })
    await page.goto('/c/NEW22')
    await expect(title).toBeVisible()
    await page.getByRole('link', { name: 'Badges' }).click()
    await expect(page).toHaveURL('/badges')
    await expect(page.getByRole('heading', { name: 'Badges' })).toBeVisible()
    await expect(title).toHaveCount(0)
    await page.getByRole('button', { name: 'Back', exact: true }).click()
    await expect(page).toHaveURL('/c/NEW22')
    await expect(title).toBeVisible()
    await page.getByRole('button', { name: 'Home', exact: true }).click()
    await onChallengeTab(page)
  })
  test('an old ?c= link still works', async ({ page }) => {
    await page.goto('/?c=dne22')
    await expect(leaderboard(page)).toBeVisible()
    await expect(page).toHaveURL('/c/DNE22')
  })
  test('a closed challenge shows its final standings', async ({ page }) => {
    await page.goto('/c/SHT22')
    await expect(page.getByText('Final standings')).toBeVisible()
  })
  test('a wrong code says so on the Challenge tab', async ({ page }) => {
    await page.goto('/c/WRNG2')
    await expect(page.getByText("There's no challenge with the code WRNG2.")).toBeVisible()
    await onChallengeTab(page)
  })
  test('/admin shows the stats page', async ({ page }) => {
    await page.goto('/admin')
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('luke is n00b')
    await expect(page).toHaveURL('/admin')
  })
})

test.describe('signed out', () => {
  test.use({ as: 'signed-out' })
  test('a shared link waits for you to sign in, then opens', async ({ page }) => {
    await page.goto('/c/NEW22')
    await expect(page.getByText('Sign in with Google to open challenge NEW22.')).toBeVisible()
    await expect(page).toHaveURL('/c/NEW22')
    await page.getByRole('button', { name: 'Sign in with Google' }).click()
    await expect(page.getByRole('heading', { name: 'New one' })).toBeVisible()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL('/')
  })
  test('the Challenge tab asks for a sign-in and shows nothing else', async ({ page }) => {
    await page.goto('/challenge')
    await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
    await expect(page.getByText('Only the name and profile photo from your Google account are shared.')).toBeVisible()
    await expect(page.getByText('Your open challenges')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Create challenge' })).toHaveCount(0)
    await expect(newChallenge(page)).toHaveCount(0)
  })
})

test('a reload carries on with the round being played in a challenge', async ({ page }) => {
  await page.goto('/c/MDW22')
  await expect(page.getByText('Round 2 / 2')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Round 2 / 2')).toBeVisible()
  await expect(page.getByText('Score 4,000')).toBeVisible()
  await expect(page.getByText(/⏱ [34]:/)).toBeVisible() // a minute of the five had gone
})

test('the new challenge form stays closed until its button is pressed, and keeps its choices when closed again', async ({ page }) => {
  await page.goto('/')
  const create = page.getByRole('button', { name: 'Create challenge' })
  await expect(newChallenge(page)).toBeVisible()
  await expect(newChallenge(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(create).toHaveCount(0)
  await expect(page.getByLabel('Region')).toHaveCount(0)
  await expect(page.getByLabel('Challenge code')).toBeVisible()

  await newChallenge(page).click()
  await expect(newChallenge(page)).toHaveAttribute('aria-expanded', 'true')
  await expect(create).toBeVisible()
  await page.getByLabel('Name').fill('Friday Night')
  await page.getByLabel('Rounds').selectOption('10')

  await newChallenge(page).click()
  await expect(newChallenge(page)).toHaveAttribute('aria-expanded', 'false')
  await expect(create).toHaveCount(0)

  await newChallenge(page).press('Enter')
  await expect(page.getByLabel('Name')).toHaveValue('Friday Night')
  await expect(page.getByLabel('Rounds')).toHaveValue('10')
})

test('creating a named challenge gives it its own address and link', async ({ page }) => {
  await page.goto('/challenge')
  await openNewChallenge(page)
  await page.getByLabel('Name').fill('Friday  Night ')
  await page.getByRole('button', { name: 'Create challenge' }).click()
  await expect(page.getByText('Challenge ready!')).toBeVisible()
  await expect(page.getByText('Friday Night', { exact: true })).toBeVisible()
  const code = path(page).split('/')[2]
  await expect(page.locator('input[readonly]')).toHaveValue(new RegExp(`/c/${code}$`))
  const saved = (await database(page)).data.challenges[code]
  expect(saved).toMatchObject({ name: 'Friday Night', createdBy: 'me', settings: { scoring: 7 } })
  await page.getByRole('button', { name: 'Home', exact: true }).click()
  await onChallengeTab(page)
  await expect(page.getByRole('button', { name: 'Play: Friday Night' })).toBeVisible()
})

test('"Open for" offers only times long enough to play every round', async ({ page }) => {
  await page.goto('/challenge')
  await openNewChallenge(page)
  const openFor = page.getByLabel('Open for')
  const choices = (texts) => expect(openFor.locator('option')).toHaveText(texts)
  await choices(['1 hour', '3 hours', '6 hours', '12 hours', '24 hours', 'Custom…'])
  await openFor.selectOption('1 hour')
  await setMinutes(page, 60)
  await choices(['6 hours', '12 hours', '24 hours', 'Custom…'])
  await expect(openFor).toHaveValue('6')
  await page.getByLabel('Rounds').selectOption('10')
  await expect(openFor).toHaveValue('12')
  await page.getByRole('button', { name: 'Create challenge' }).click()
  await expect(page.getByText('Challenge ready!')).toBeVisible()
  const saved = (await database(page)).data.challenges[path(page).split('/')[2]]
  expect(saved.settings).toMatchObject({ rounds: 10, timeLimit: 3600 })
  expect(saved.closesAt - Date.now()).toBeGreaterThan(11.9 * 3_600_000)
})

test('10 rounds of 180 minutes can only be open for days', async ({ page }) => {
  await page.goto('/challenge')
  await openNewChallenge(page)
  await page.getByLabel('Rounds').selectOption('10')
  await setMinutes(page, 180)
  await expect(page.getByLabel('Open for').locator('option')).toHaveText(['Custom…'])
  await expect(page.getByLabel('Days')).toHaveValue('2')
})

test('a new challenge starts at 5 minutes a round', async ({ page }) => {
  await page.goto('/challenge')
  await openNewChallenge(page)
  await expect(page.getByRole('checkbox', { name: 'No limit' })).not.toBeChecked()
  await expect(page.getByRole('spinbutton', { name: 'Minutes per round' })).toHaveValue('5')
})

test('"Open for" says how long a challenge must stay open', async ({ page }) => {
  await page.goto('/challenge')
  await openNewChallenge(page)
  await setMinutes(page, 90)
  await expect(page.getByText('Open for at least 7 h 30 min, so everyone can play every round.')).toBeVisible()
  await expect(page.getByLabel('Open for').locator('option')).toHaveText(['12 hours', '24 hours', 'Custom…'])
  await setMinutes(page, 10)
  await expect(page.getByText(/Open for at least/)).toBeHidden() // 50 minutes: every choice is long enough
})

test.describe('round tabs on the leaderboard', () => {
  const place = { panoId: '40,-83', lat: 40, lng: -83 }
  const played = (name, total, scores) => ({
    name, startedAt: 1, finishedAt: 2, total,
    rounds: scores.map((score) => (score == null ? { timedOut: true, score: 0 } : { lat: 41, lng: -84, distanceKm: 140, score })),
  })
  test.use({
    data: {
      challenges: {
        RND22: {
          name: 'Two rounds', closesAt: Date.now() + 3_600_000,
          settings: { rounds: 2, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 6 },
          locations: [place, place],
          results: {
            ana: played('Ana', 7312, [4812, 2500]),
            me: played('Test Player', 7000, [3000, 4000]),
            luke: played('Luke', 1000, [null, 1000]),
          },
        },
      },
    },
  })
  const rows = (page) => page.getByRole('row')
  const roundTab = (page, name) => page.getByRole('tab', { name, exact: true })

  test('opens on Final, ranked by total', async ({ page }) => {
    await page.goto('/c/RND22')
    await expect(roundTab(page, 'Final')).toHaveAttribute('aria-selected', 'true')
    await expect(rows(page)).toHaveText([/🏆.*Ana.*7,312/, /2\..*Test.*7,000/, /3\..*Luke.*1,000/])
    await expect(page.getByText('Nobody finished this challenge.')).toHaveCount(0)
    await expect(page.getByText('Final place in brackets.')).toHaveCount(0)
  })

  test('Final shows no distance, just the total', async ({ page }) => {
    await page.goto('/c/RND22')
    await expect(page.getByRole('row')).toHaveCount(3)
    await expect(page.getByTestId('distance')).toHaveCount(0)
    await expect(page.getByText(/median miss|total over all rounds/)).toHaveCount(0)
  })

  test("a round tab ranks by that round's score, with each final place in brackets", async ({ page }) => {
    await page.goto('/c/RND22')
    await roundTab(page, 'R2').click()
    await expect(roundTab(page, 'R2')).toHaveAttribute('aria-selected', 'true')
    await expect(rows(page)).toHaveText([/🏆.*Test.*4,000.*\(2nd\)/, /2\..*Ana.*2,500.*\(1st\)/, /3\..*Luke.*1,000.*\(3rd\)/])
    await roundTab(page, 'R1').click()
    await expect(rows(page)).toHaveText([/🏆.*Ana.*4,812.*\(1st\)/, /2\..*Test.*3,000.*\(2nd\)/, /3\..*Luke.*timed out.*0.*\(3rd\)/])
    await roundTab(page, 'Final').click()
    await expect(rows(page).first()).toHaveText(/🏆.*Ana.*7,312/)
    await expect(rows(page).first()).not.toHaveText(/\(1st\)/)
  })

  const pins = (page) => page.evaluate(() => window.testPins().sort())
  /** How far left the leftmost pin on the map is, in pixels across the page. */
  const pinsLeftEdge = (page) => page.evaluate(() => {
    const shown = [...window.testMaps.pins].filter((p) => p.map)
    const left = document.querySelector('[data-testid=map]').getBoundingClientRect().left
    return shown.length ? left + Math.min(...shown.map((p) => window.testMap.screen(p.position).x)) : -1
  })

  test("Final's map shows every answer, your guesses and each round's winner", async ({ page }) => {
    await page.goto('/c/RND22')
    await expect.poll(() => pins(page)).toEqual([
      'Round 1', "Round 1: Ana's guess, the winner", 'Round 1: your guess',
      'Round 2', 'Round 2: your guess, the winner',
    ])
    await roundTab(page, 'R1').click()
    await expect.poll(() => pins(page)).toEqual(['Ana', 'Round 1', 'Test Player'])
    // Quick taps leave only the last tab's pins.
    await roundTab(page, 'Final').click()
    await roundTab(page, 'R2').click()
    await page.waitForTimeout(300)
    expect(await pins(page)).toEqual(['Ana', 'Luke', 'Round 2', 'Test Player'])
  })

  test('on a wide screen the leaderboard sits on the left, and the map keeps its points to the right of it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/c/RND22')
    await expect(rows(page)).toHaveCount(3)
    const card = await page.getByText('Leaderboard', { exact: true }).locator('xpath=ancestor::section').boundingBox()
    expect(card.x).toBeLessThan(60)
    // Every pin is to the right of the card, and the map got there without animation.
    await expect.poll(() => pinsLeftEdge(page)).toBeGreaterThan(card.x + card.width)
    expect(await page.evaluate(() => window.testMaps.animated ?? [])).toEqual([])
  })

  test('the tabs fit on a small phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.goto('/c/RND22')
    await roundTab(page, 'R1').click()
    await expectFits(page)
    await expect(roundTab(page, 'Final')).toBeInViewport()
  })
})

test.describe('the leaderboard on a phone', () => {
  const place = { panoId: '40,-83', lat: 40, lng: -83 }
  const played = (name, distanceKm, score) => ({
    name, startedAt: 1, finishedAt: 2, total: score,
    rounds: [{ lat: 41, lng: -84, distanceKm, score }],
  })
  test.use({
    data: {
      challenges: {
        LNG22: {
          name: 'Sunday Smackdown', closesAt: Date.now() + 3_600_000,
          settings: { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 6 },
          locations: [place],
          results: {
            luke: played('lukedjohnson7', 0.214, 4999),
            seth: played('Seth', 5020, 406),
            me: played('Test Player', 1020, 3003),
            chris: played('Chris', 15324, 2),
            rachael: { name: 'Rachael Smith', startedAt: 3 },
          },
        },
        // Many players: from ten the header closes up.
        ...Object.fromEntries([['NNE22', 9], ['TEN22', 10], ['TWL22', 12]].map(([code, n]) => [code, {
          name: 'Big game', closesAt: Date.now() + 3_600_000,
          settings: { rounds: 1, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 6 },
          locations: [place],
          results: Object.fromEntries(Array.from({ length: n }, (_, i) =>
            [i ? `p${i}` : 'me', played(i ? `Player ${i}` : 'Test Player', 100 * (i + 1), 4900 - 100 * i)])),
        }])),
        WLD22: {
          name: 'Round the world', closesAt: Date.now() + 3_600_000,
          settings: { rounds: 2, region: 'world', movement: 'move', timeLimit: 0, speed: false, scoring: 6 },
          locations: [{ panoId: '52,0', lat: 52, lng: 0 }, { panoId: '-34,151', lat: -34, lng: 151 }],
          results: {
            me: { name: 'Test Player', startedAt: 1, finishedAt: 2, total: 3000, rounds: [
              { lat: 13, lng: 100, distanceKm: 9000, score: 1000 }, { lat: 34, lng: -118, distanceKm: 12000, score: 2000 }] },
          },
        },
      },
    },
  })

  /** For each row: whether its dot sits beside the name, and how many lines its distance takes. */
  const layout = (page) => page.getByRole('row').evaluateAll((rows) => rows.map((row) => {
    const dot = row.querySelector('[data-testid=dot]').getBoundingClientRect()
    const name = row.querySelector('[data-testid=dot] ~ * .truncate, [data-testid=dot] + * .truncate').getBoundingClientRect()
    const cell = row.querySelector('[data-testid=distance]')
    const range = document.createRange()
    range.selectNodeContents(cell)
    const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size
    return { text: cell.textContent.trim(), sameLine: Math.abs((dot.top + dot.bottom) / 2 - (name.top + name.bottom) / 2) < 6, lines }
  }))

  // Panning and reading pins doesn't work on a phone, so the leaderboard shows on its own.
  for (const [size, viewport] of [['upright', { width: 390, height: 844 }], ['small', { width: 320, height: 568 }], ['on its side', { width: 844, height: 390 }]]) {
    test(`${size}: only the leaderboard shows, with no map behind it`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/c/LNG22')
      await expect(page.getByRole('row')).toHaveCount(4)
      await page.getByRole('tab', { name: 'R1', exact: true }).click()
      await expect(page.getByRole('row')).toHaveCount(4)
      await expect(page.getByTestId('map')).toHaveCount(0)
      await expect(page.getByRole('group', { name: 'Map type' })).toHaveCount(0)
      expect(await page.evaluate(() => [window.testMaps.maps, window.testMaps.pins?.size ?? 0])).toEqual([0, 0])
      // The card fills the width, and the page scrolls to its end.
      const card = await page.getByText('Leaderboard', { exact: true }).locator('xpath=ancestor::section').boundingBox()
      expect(card.width).toBeGreaterThan(Math.min(viewport.width, 460) - 2)
      await page.getByRole('button', { name: 'Home', exact: true }).scrollIntoViewIfNeeded()
      await expect(page.getByRole('button', { name: 'Home', exact: true })).toBeInViewport({ ratio: 0.95 }) // less a part pixel
      await expectFits(page)
    })
  }

  test('names show the last name\'s initial, so players with the same first name differ', async ({ page }) => {
    await page.goto('/c/LNG22')
    await expect(page.getByRole('row').locator('.truncate')).toHaveText(['lukedjohnson7', 'Test P.', 'Seth', 'Chris'])
  })

  const showButton = (page, name) => page.getByRole('group', { name: 'Show' }).getByRole('button', { name, exact: true })
  /** The titles of the pins shown, and whether each sits inside the map's box on screen. */
  const pinsOnScreen = (page) => page.evaluate(() => {
    const box = document.querySelector('[data-testid=map]').getBoundingClientRect()
    return [...window.testMaps.pins].filter((p) => p.map).map((p) => {
      const { x, y } = window.testMap.screen(p.position)
      return { title: p.title, inside: x >= 0 && y >= 0 && x <= box.width && y <= box.height }
    }).sort((a, b) => a.title.localeCompare(b.title))
  })

  for (const [size, viewport] of [['upright', { width: 390, height: 844 }], ['small', { width: 320, height: 568 }], ['on its side', { width: 844, height: 390 }]]) {
    test(`${size}: the Map switch shows the round's pins on a full-screen map, with whose pin is whose`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/c/LNG22')
      await expect(showButton(page, 'Leaderboard')).toHaveAttribute('aria-pressed', 'true')
      await showButton(page, 'Map').click()
      await expect(showButton(page, 'Map')).toHaveAttribute('aria-pressed', 'true')
      // The map fills the width and most of the height, with no leaderboard over it.
      const map = await page.getByTestId('map').boundingBox()
      expect(map.width).toBeGreaterThan(viewport.width - 2)
      expect(map.height).toBeGreaterThan(viewport.height * 0.5)
      await expect(page.getByRole('table')).toBeHidden()
      // Final first: every answer, with your guess and each round's winner.
      await expect.poll(() => pinsOnScreen(page)).toEqual([
        { title: 'Round 1', inside: true }, { title: "Round 1: lukedjohnson7's guess, the winner", inside: true }, { title: 'Round 1: your guess', inside: true },
      ])
      await expect(page.getByTestId('pin-key').locator('.truncate')).toHaveText(['Test P.', 'lukedjohnson7'])
      // Map / Satellite at the bottom centre of the map, clear of the key below.
      const sw = await page.getByRole('group', { name: 'Map type' }).boundingBox()
      expect(Math.abs(sw.x + sw.width / 2 - viewport.width / 2)).toBeLessThanOrEqual(1)
      expect(map.y + map.height - (sw.y + sw.height)).toBeGreaterThanOrEqual(4)
      expect(map.y + map.height - (sw.y + sw.height)).toBeLessThanOrEqual(30)
      // A round: every player's pin, and a key of them in leaderboard order.
      await page.getByRole('tab', { name: 'R1', exact: true }).click()
      await expect.poll(() => pinsOnScreen(page)).toEqual(
        ['Chris', 'lukedjohnson7', 'Round 1', 'Seth', 'Test Player'].map((title) => ({ title, inside: true })),
      )
      await expect(page.getByTestId('pin-key').locator('.truncate')).toHaveText(['lukedjohnson7', 'Test P.', 'Seth', 'Chris'])
      expect(await page.evaluate(() => window.testMaps.animated ?? [])).toEqual([])
      await expectFits(page)
      // Back to the leaderboard, on the same round.
      await showButton(page, 'Leaderboard').click()
      await expect(page.getByRole('table')).toBeVisible()
      await expect(page.getByTestId('map')).toBeHidden()
      await expect(page.getByRole('tab', { name: 'R1', exact: true })).toHaveAttribute('aria-selected', 'true')
    })
  }

  test('the phone map fills its height even with pins round the world, and can\'t be zoomed out past that', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/c/WLD22')
    await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Map', exact: true }).click()
    const map = await page.getByTestId('map').boundingBox()
    const fill = Math.log2(map.height / 256)
    await expect.poll(() => page.evaluate(() => window.testMap.getZoom())).toBeGreaterThanOrEqual(fill)
    expect(await page.evaluate(() => window.testMap.minZoom)).toBeGreaterThanOrEqual(fill)
    expect(await page.evaluate(() => window.testMaps.animated ?? [])).toEqual([])
    // Back on a wide screen the whole world fits again.
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect.poll(() => page.evaluate(() => window.testMap.minZoom)).toBe(1)
  })

  test('a tablet has no Leaderboard / Map switch: the map is always behind', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 })
    await page.goto('/c/LNG22')
    await expect(page.getByRole('row')).toHaveCount(4)
    await expect(page.getByRole('group', { name: 'Show' })).toHaveCount(0)
  })

  for (const [size, viewport] of [['upright', { width: 390, height: 844 }], ['a wide screen', { width: 1440, height: 900 }]]) {
    test(`${size}: the still-playing names sit centred under their heading, like the rest of the card`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/c/LNG22')
      const names = page.getByTestId('still-playing')
      await expect(names).toContainText('Rachael S.')
      const heading = await page.getByText('Still playing:').boundingBox()
      const badges = await names.locator(':scope > *').evaluateAll((els) => {
        const r = els.map((e) => e.getBoundingClientRect())
        return { left: Math.min(...r.map((b) => b.left)), right: Math.max(...r.map((b) => b.right)) }
      })
      expect(Math.abs((badges.left + badges.right) / 2 - (heading.x + heading.width / 2))).toBeLessThan(2)
    })
  }

  for (const [size, viewport] of [['upright', { width: 390, height: 844 }], ['a wide screen', { width: 1440, height: 900 }]]) {
    test(`${size}: Home has room above it, clear of Share this challenge`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/c/LNG22')
      const share = await page.getByText('Share this challenge').boundingBox()
      const back = await page.getByRole('button', { name: 'Home', exact: true }).boundingBox()
      expect(back.y - (share.y + share.height)).toBeGreaterThanOrEqual(12)
    })
  }

  for (const [list, viewport] of [['a short list', { width: 390, height: 844 }], ['a list longer than the screen', { width: 390, height: 360 }]]) {
    test(`on a phone the buttons sit at the very bottom of the screen, under ${list}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/c/LNG22')
      for (const name of ['Share my result', 'Home']) {
        const box = await page.getByRole('button', { name, exact: true }).boundingBox()
        const below = viewport.height - (box.y + box.height)
        expect(below).toBeGreaterThanOrEqual(8)
        expect(below).toBeLessThanOrEqual(16)
      }
    })
  }

  test('on a phone the switch stays at the top on both views, with room under it', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/c/LNG22')
    // The switch stays at the top, where it is on the Map view too, with room under it,
    // and the info button beside it.
    const toggle = await page.getByRole('group', { name: 'Show' }).boundingBox()
    const name = await page.getByText('Sunday Smackdown').boundingBox()
    expect(toggle.y).toBeLessThanOrEqual(16)
    expect(name.y - (toggle.y + toggle.height)).toBeGreaterThanOrEqual(28)
    expect(name.y - (toggle.y + toggle.height)).toBeLessThanOrEqual(40)
    const info = await page.getByRole('button', { name: 'How scoring works' }).boundingBox()
    expect(Math.abs(info.y + info.height / 2 - (toggle.y + toggle.height / 2))).toBeLessThanOrEqual(2)
    await page.getByRole('group', { name: 'Show' }).getByRole('button', { name: 'Map', exact: true }).click()
    const onMap = await page.getByRole('group', { name: 'Show' }).boundingBox()
    // On the Map view too, the round tabs have room above and below them.
    const tabs = await page.getByRole('tablist', { name: 'Leaderboard for' }).boundingBox()
    const mapBox = await page.getByTestId('map').boundingBox()
    expect(tabs.y - (onMap.y + onMap.height)).toBeGreaterThanOrEqual(14)
    expect(mapBox.y - (tabs.y + tabs.height)).toBeGreaterThanOrEqual(12)
    expect(onMap.y).toBeCloseTo(toggle.y, 0)
    expect(onMap.x).toBeCloseTo(toggle.x, 0)
  })

  test('on a phone the gap under the switch shrinks once there are 10 players', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const gap = async (code) => {
      await page.goto(`/c/${code}`)
      const name = await page.getByText('Big game').boundingBox()
      const toggle = await page.getByRole('group', { name: 'Show' }).boundingBox()
      return name.y - (toggle.y + toggle.height)
    }
    expect(await gap('NNE22')).toBeGreaterThanOrEqual(28)
    const small = await gap('TEN22')
    expect(small).toBeGreaterThanOrEqual(8)
    expect(small).toBeLessThanOrEqual(16)
  })

  for (const width of [320, 360, 390, 430]) {
    test(`on a ${width}px phone, Share my result and Home sit side by side, with no Rematch`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/c/LNG22')
      const [share, menu] = await Promise.all(['Share my result', 'Home'].map(
        (name) => page.getByRole('button', { name, exact: true }).boundingBox()))
      expect(menu.y).toBeCloseTo(share.y, 0)
      expect(menu.height).toBeCloseTo(share.height, 0)
      expect(share.height).toBeLessThan(50) // the words stay on one line
      expect(menu.x).toBeGreaterThan(share.x + share.width)
      // Together they sit in the middle, clear of the screen's edges.
      expect(share.x).toBeGreaterThanOrEqual(12)
      expect(Math.abs((share.x + menu.x + menu.width) / 2 - width / 2)).toBeLessThanOrEqual(1)
      await expect(page.getByRole('button', { name: 'Rematch' })).toHaveCount(0)
    })
  }

  test('a tablet keeps the map behind the leaderboard', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 })
    await page.goto('/c/LNG22')
    await expect(page.getByRole('row')).toHaveCount(4)
    await expect(page.getByTestId('map')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Map type' })).toBeVisible()
  })

  test('widening the window past a phone brings the map and its pins back', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/c/LNG22')
    await expect(page.getByRole('row')).toHaveCount(4)
    await expect(page.getByTestId('map')).toHaveCount(0)
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(page.getByTestId('map')).toBeVisible()
    await expect.poll(() => page.evaluate(() => window.testPins().length)).toBeGreaterThan(0)
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByTestId('map')).toBeHidden()
    await expect(page.getByRole('group', { name: 'Map type' })).toHaveCount(0)
  })

  for (const [size, viewport] of [['upright', { width: 390, height: 844 }], ['small', { width: 320, height: 568 }]]) {
    test(`${size}: long names keep their dot beside them, and distances stay on one line`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/c/LNG22')
      await page.getByRole('tab', { name: 'R1', exact: true }).click()
      await expect(page.getByRole('row')).toHaveCount(4)
      expect(await layout(page)).toEqual([
        { text: '702 ft', sameLine: true, lines: 1 },
        { text: '634 mi', sameLine: true, lines: 1 },
        { text: '3,119 mi', sameLine: true, lines: 1 },
        { text: '9,522 mi', sameLine: true, lines: 1 },
      ])
      // Short names show whole; a long one shortens but keeps a few letters.
      const shown = await page.getByRole('row').locator('.truncate').evaluateAll((els) => els.map((e) => e.clientWidth >= e.scrollWidth))
      expect(shown.slice(2)).toEqual([true, true]) // Seth, Chris
      expect(await page.getByRole('row').first().locator('.truncate').evaluate((e) => e.clientWidth)).toBeGreaterThan(40)
      await expectFits(page)
      await expect(page.getByRole('row').first()).toContainText('4,999')
      await expect(page.getByRole('row').first()).toBeInViewport({ ratio: 1 })

    })
  }
})
