import { database, expect, expectFits, test } from '../support/game.js'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const settings = (page) => page.getByRole('dialog', { name: 'Settings' })
const form = (page) => page.getByRole('dialog', { name: 'Send feedback' })
const open = async (page) => {
  await page.goto('/settings')
  await button(settings(page), 'Send feedback').click()
  await expect(form(page)).toBeVisible()
}

test('a bug report from Settings', async ({ page }) => {
  await open(page)
  await expect(button(form(page), 'Send')).toBeDisabled()
  await form(page).getByLabel('What went wrong?').fill('The map is blank')
  await button(form(page), 'Send').click()
  await expect(form(page).getByRole('status')).toContainText('Your bug report was sent')
  const { r1 } = (await database(page)).data.feedback.me
  expect(r1).toMatchObject({ kind: 'bug', text: 'The map is blank', name: 'Test Player', size: '1280x720' })
  expect(r1.browser).toContain('Mozilla')
  await button(form(page), 'Done').click()
  await expect(form(page)).toBeHidden()
  await expect(settings(page)).toBeVisible()
  await expect(page).toHaveURL('/settings')
})

test('then a feature request, which has no browser details', async ({ page }) => {
  await open(page)
  await form(page).getByLabel('What went wrong?').fill('Blank')
  await button(form(page), 'Send').click()
  await button(form(page), 'Send another').click()
  await button(form(page), 'Suggest a feature').click()
  await expect(form(page).getByLabel('What would you like to see?')).toHaveValue('')
  await form(page).getByLabel('What would you like to see?').fill('More badges')
  await button(form(page), 'Send').click()
  await expect(form(page).getByRole('status')).toContainText('Your feature request was sent')
  expect(Object.keys((await database(page)).data.feedback.me.r2).sort()).toEqual(['at', 'kind', 'name', 'text'])
})

test('Escape closes only the form, and keeps what was typed', async ({ page }) => {
  await open(page)
  await form(page).getByLabel('What went wrong?').fill('Half a thought')
  await page.keyboard.press('Escape')
  await expect(form(page)).toBeHidden()
  await expect(settings(page)).toBeVisible()
  await button(settings(page), 'Send feedback').click()
  await expect(form(page).getByLabel('What went wrong?')).toHaveValue('Half a thought')
})

test('says if it could not be sent, and keeps the words', async ({ page }) => {
  await open(page)
  await page.evaluate(() => sessionStorage.setItem('test:refuse-writes', 'yes'))
  await form(page).getByLabel('What went wrong?').fill('The map is blank')
  await button(form(page), 'Send').click()
  await expect(form(page).getByRole('alert')).toContainText("couldn't be sent")
  await expect(form(page).getByLabel('What went wrong?')).toHaveValue('The map is blank')
})

test('the privacy note covers it, and Delete my data removes it', async ({ page }) => {
  await open(page)
  await form(page).getByLabel('What went wrong?').fill('Blank')
  await button(form(page), 'Send').click()
  await button(form(page), 'Done').click()
  await page.getByText('What we store', { exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Bug reports and feature requests' })).toBeVisible()
  await button(page, 'Delete my data').click()
  await button(page, 'Delete everything').click()
  await expect(button(settings(page), 'Sign in with Google')).toBeVisible()
  expect((await database(page)).data.feedback?.me).toBeUndefined()
})

test.describe('the owner', () => {
  test.use({ as: 'admin' })
  test('is sent to the test site instead', async ({ page }) => {
    await open(page)
    await expect(form(page).getByRole('link', { name: 'Open the test site' })).toHaveAttribute('href', 'https://pinpoint-roam-test.firebaseapp.com')
    await expect(button(form(page), 'Send')).toHaveCount(0)
    expect((await database(page)).data.feedback).toBeUndefined()
  })
})

test.describe('signed out', () => {
  test.use({ as: 'signed-out' })
  test('asks to sign in first', async ({ page }) => {
    await open(page)
    await expect(button(form(page), 'Send')).toHaveCount(0)
    await button(form(page), 'Sign in with Google').click()
    await expect(button(form(page), 'Send')).toBeVisible()
  })
})

for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }])
  test.describe(`a ${viewport.width}px phone`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true })
    test('it fits', async ({ page }) => {
      await page.goto('/settings')
      await expect(button(settings(page), 'Send feedback')).toBeInViewport({ ratio: 1 })
      await expect(button(settings(page), 'Close')).toBeInViewport({ ratio: 1 })
      await button(settings(page), 'Send feedback').click()
      await expect(button(form(page), 'Send')).toBeInViewport({ ratio: 1 })
      await expectFits(page)
      expect(await form(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0)
    })
  })

test.describe('on the admin page', () => {
  test.use({ as: 'admin', data: { feedback: {
    ana: { r1: { kind: 'bug', text: 'The map is blank\nafter round 2', name: 'Ana Lee', at: Date.now() - 2000, browser: 'Mozilla/5.0 (iPhone)', size: '390x844' }, r2: { kind: 'idea', text: 'Old idea', name: 'Ana Lee', at: Date.now() - 9000, done: 1 } },
    bo: { r1: { kind: 'idea', text: `<b>Long</b> ${'w'.repeat(200)}`, name: 'Bo Kim', at: Date.now() - 1000 } },
  } } })
  const list = (page) => page.locator('section', { has: page.getByRole('heading', { name: /^Feedback/ }) })
  const items = (page) => list(page).getByRole('listitem')

  test('the owner reads them, newest first, and marks them done', async ({ page }) => {
    await page.goto('/admin')
    await expect(items(page)).toHaveCount(2)
    await expect(items(page).first()).toContainText('<b>Long</b>')
    await expect(items(page).first()).toContainText('Feature request')
    await expect(items(page).last()).toContainText('Ana Lee')
    await expect(items(page).last()).toContainText('390x844')
    await expect(list(page).getByRole('heading')).toHaveText('Feedback (2 open)')
    await items(page).last().getByRole('button', { name: 'Mark done' }).click()
    await expect(items(page)).toHaveCount(1)
    expect((await database(page)).data.feedback.ana.r1.done).toBeGreaterThan(1)
    await list(page).getByLabel('Show done').check()
    await expect(items(page)).toHaveCount(3)
    await items(page).filter({ hasText: 'Old idea' }).getByRole('button', { name: 'Open again' }).click()
    await expect(list(page).getByRole('heading')).toHaveText('Feedback (2 open)')
    expect((await database(page)).data.feedback.ana.r2.done).toBeUndefined()
  })
  test('says if marking one failed', async ({ page }) => {
    await page.goto('/admin')
    await page.evaluate(() => sessionStorage.setItem('test:refuse-writes', 'yes'))
    await items(page).first().getByRole('button', { name: 'Mark done' }).click()
    await expect(list(page).getByRole('alert')).toContainText("couldn't be saved")
    await expect(items(page)).toHaveCount(2)
  })
  test('fits a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/admin')
    await expect(items(page)).toHaveCount(2)
    await expectFits(page)
  })
})
